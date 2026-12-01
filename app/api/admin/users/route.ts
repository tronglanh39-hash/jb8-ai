import { guard, guardSuperAdmin, ok, fail, pageParams, pageResult, parseBody, asStr, isEmail, strongPassword, newId, nowIso, audit } from '../_lib';
import { isMissingColumnError } from "@/lib/d1";
import { hashPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ROLES = ["super_admin", "operator", "ad_operator", "editor", "analyst"];

/**
 * GET /api/admin/users — ?kind=admin（默认，仅 super_admin）管理员账号；
 * ?kind=user（任意登录管理员）前台注册用户只读列表。
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const kind = asStr(sp.get("kind")) || "admin";
  const { page, limit, offset } = pageParams(sp);
  const q = asStr(sp.get("q"));
  if (kind === "user") {
    const g = await guard();
    if ("res" in g) return g.res;
    const conds: string[] = [];
    const args: unknown[] = [];
    if (q) { conds.push("(email LIKE ? OR display_name LIKE ?)"); args.push(`%${q}%`, `%${q}%`); }
    if (asStr(sp.get("status"))) { conds.push("status = ?"); args.push(asStr(sp.get("status"))); }
    const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
    const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM users ${where}`).bind(...args).first<{ n: number }>();
    const { results } = await g.db.prepare(`SELECT id, provider, provider_id, email, display_name, status, created_at, updated_at FROM users ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`).bind(...args, limit, offset).all<Record<string, unknown>>();
    // 概览统计（全量，不随搜索/状态筛选）：近 30 天每日新增、渠道分布、状态分布。
    const safeAll = async <T,>(sql: string, ...a: unknown[]): Promise<T[]> => {
      try {
        const r = await g.db.prepare(sql).bind(...a).all<T>();
        return r.results;
      } catch {
        return [];
      }
    };
    const dayLabels: string[] = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      dayLabels.push(d.toISOString().slice(0, 10));
    }
    const dailyRows = await safeAll<{ day: string; n: number }>(
      "SELECT date(created_at) AS day, COUNT(*) AS n FROM users WHERE date(created_at) >= ? GROUP BY day",
      dayLabels[0],
    );
    const dailyMap = new Map(dailyRows.map((r) => [String(r.day), r.n]));
    const stats = {
      daily: dayLabels.map((date) => ({ date, n: dailyMap.get(date) ?? 0 })),
      byProvider: await safeAll<{ provider: string; n: number }>("SELECT provider, COUNT(*) AS n FROM users GROUP BY provider ORDER BY n DESC"),
      byStatus: await safeAll<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM users GROUP BY status ORDER BY n DESC"),
    };
    return ok({ ...pageResult(results, totalRow?.n ?? 0, page, limit), stats });
  }
  const g = await guardSuperAdmin();
  if ("res" in g) return g.res;
  const conds: string[] = [];
  const args: unknown[] = [];
  if (q) { conds.push("(email LIKE ? OR display_name LIKE ?)"); args.push(`%${q}%`, `%${q}%`); }
  if (asStr(sp.get("role"))) { conds.push("role = ?"); args.push(asStr(sp.get("role"))); }
  if (asStr(sp.get("status"))) { conds.push("status = ?"); args.push(asStr(sp.get("status"))); }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM admin_users ${where}`).bind(...args).first<{ n: number }>();
  // MFA 列（migration-042）未应用的旧库回退到无该列的查询，mfa_enabled 视为 false。
  let results: Record<string, unknown>[];
  try {
    ({ results } = await g.db.prepare(`SELECT id, email, display_name, role, status, created_at, updated_at, last_login_at, mfa_enabled FROM admin_users ${where} ORDER BY created_at LIMIT ? OFFSET ?`).bind(...args, limit, offset).all<Record<string, unknown>>());
  } catch (e) {
    if (!isMissingColumnError(e)) throw e;
    ({ results } = await g.db.prepare(`SELECT id, email, display_name, role, status, created_at, updated_at, last_login_at FROM admin_users ${where} ORDER BY created_at LIMIT ? OFFSET ?`).bind(...args, limit, offset).all<Record<string, unknown>>());
    results = results.map((r) => ({ ...r, mfa_enabled: 0 }));
  }
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}

/** POST /api/admin/users — 新建管理员账号（仅 super_admin）。 */
export async function POST(req: Request) {
  const g = await guardSuperAdmin();
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const email = asStr(body.email).toLowerCase();
  const displayName = asStr(body.display_name);
  const password = typeof body.password === "string" ? body.password : "";
  const role = asStr(body.role) || "operator";
  if (!isEmail(email)) return fail("VALIDATION", "邮箱格式不正确", 400);
  if (!displayName) return fail("VALIDATION", "显示名称为必填", 400);
  if (!ROLES.includes(role)) return fail("VALIDATION", "role 非法", 400);
  if (!strongPassword(password)) return fail("VALIDATION", "密码至少 8 位且须同时包含字母与数字", 400);
  const { db, user } = g;
  const dup = await db.prepare("SELECT id FROM admin_users WHERE email = ?").bind(email).first();
  if (dup) return fail("CONFLICT", `管理员邮箱已存在：${email}`, 409);
  const { hash, salt } = await hashPassword(password);
  const id = newId("admin");
  const now = nowIso();
  await db.prepare("INSERT INTO admin_users (id, email, display_name, password_hash, password_salt, role, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)")
    .bind(id, email, displayName, hash, salt, role, now, now).run();
  await audit(db, user, "admin_user.create", "admin_users", id, null, { email, role }, req);
  return ok({ id, email, display_name: displayName, role, status: "active", created_at: now, last_login_at: null }, 201);
}
