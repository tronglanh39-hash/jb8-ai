/**
 * GET /api/admin/community/bans?kind=user|ip — 封禁记录列表。
 * POST — 新建封禁：{kind:'user', user_id, reason, expires_at?} 或
 * {kind:'ip', ip, reason, expires_at?, scope?:'write'|'all'}。
 * 封禁用户为主、IP 为辅；IP 封禁默认只封写操作；IP 只存 SHA-256 哈希；
 * 封禁用户时立即吊销其全部登录会话并通知用户；全部操作记审计。
 */
import { guard, ok, fail, parseBody, asStr, audit, pageParams, pageResult, newId } from "../../_lib";
import { revokeAllUserSessions } from "@/lib/user-auth";
import { notifyUserTemplated } from "@/lib/notify";
import { sha256Hex } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard("communities");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const kind = asStr(sp.get("kind")) || "user";
  if (kind === "ip") {
    const totalRow = await g.db.prepare("SELECT COUNT(*) AS n FROM ip_bans").bind().first<{ n: number }>();
    const { results } = await g.db
      .prepare("SELECT id, ip_hash, reason, expires_at, scope, created_by, created_at, revoked_at, revoked_by FROM ip_bans ORDER BY created_at DESC LIMIT ? OFFSET ?")
      .bind(limit, offset)
      .all<Record<string, unknown>>();
    return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
  }
  const totalRow = await g.db.prepare("SELECT COUNT(*) AS n FROM user_bans").bind().first<{ n: number }>();
  const { results } = await g.db
    .prepare("SELECT id, user_id, reason, expires_at, created_by, created_at, revoked_at, revoked_by FROM user_bans ORDER BY created_at DESC LIMIT ? OFFSET ?")
    .bind(limit, offset)
    .all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}

export async function POST(req: Request) {
  const g = await guard("communities", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const kind = asStr(body.kind) || "user";
  const reason = asStr(body.reason);
  if (!reason) return fail("VALIDATION", "封禁须填写原因", 400);
  const expiresAt = asStr(body.expires_at) || null;
  if (expiresAt && Number.isNaN(new Date(expiresAt).getTime())) return fail("VALIDATION", "expires_at 须为有效时间", 400);
  if (kind === "ip") {
    const ip = asStr(body.ip);
    if (!ip) return fail("VALIDATION", "请填写要封禁的 IP", 400);
    const scope = asStr(body.scope) === "all" ? "all" : "write";
    const ipHash = await sha256Hex(ip);
    const id = newId("ipban");
    await g.db
      .prepare("INSERT INTO ip_bans (id, ip_hash, reason, expires_at, scope, created_by) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(id, ipHash, reason, expiresAt, scope, g.user.id)
      .run();
    await audit(g.db, g.user, "community.ip_ban.create", "ip_ban", id, null, { reason, expiresAt, scope }, req);
    return ok({ id, kind: "ip", scope, expiresAt }, 201);
  }
  if (kind !== "user") return fail("VALIDATION", "kind 须为 user 或 ip", 400);
  const userId = asStr(body.user_id);
  if (!userId) return fail("VALIDATION", "请填写要封禁的用户 ID", 400);
  const target = await g.db.prepare("SELECT id FROM users WHERE id = ?").bind(userId).first();
  if (!target) return fail("NOT_FOUND", "用户不存在", 404);
  const id = newId("ban");
  await g.db
    .prepare("INSERT INTO user_bans (id, user_id, reason, expires_at, created_by) VALUES (?, ?, ?, ?, ?)")
    .bind(id, userId, reason, expiresAt, g.user.id)
    .run();
  const revokedSessions = await revokeAllUserSessions(g.db, userId);
  // F2 G7：封禁通知按用户语言生成（zh/en 模板，其余语言回退英文并标注）。
  await notifyUserTemplated(g.db, userId, "ban", "ban", {
    reason,
    expires_zh: expiresAt ? `到期时间：${expiresAt}。` : "永久封禁。",
    expires_en: expiresAt ? `Expires at ${expiresAt}. ` : "Permanent ban. ",
  });
  await audit(g.db, g.user, "community.user_ban.create", "user_ban", id, null, { userId, reason, expiresAt, revokedSessions }, req);
  return ok({ id, kind: "user", userId, expiresAt, revokedSessions }, 201);
}
