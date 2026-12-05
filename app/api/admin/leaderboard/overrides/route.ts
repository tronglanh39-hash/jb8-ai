/**
 * 榜单手动干预（B 组，F 组后台页调用）。
 * GET /api/admin/leaderboard/overrides — 列出全部手动干预（附平台名）。
 * POST — 新增/修改一条：{ platform_slug, action: pin|hide|exclude, sort_order?, reason? }
 * DELETE ?platform_slug=… — 删除一条干预（恢复自动排名）。
 * 写操作 requireAdmin("ads") + writeAudit。
 */
import { guard, ok, fail, parseBody, asInt, asStr, audit, nowIso } from "../../_lib";

export const dynamic = "force-dynamic";

const ACTIONS = ["pin", "hide", "exclude"] as const;

export async function GET() {
  const g = await guard();
  if ("res" in g) return g.res;
  const { results } = await g.db
    .prepare(
      `SELECT o.platform_slug, o.action, o.sort_order, o.reason, o.updated_by, o.updated_at,
              p.name AS platform_name
         FROM leaderboard_overrides o LEFT JOIN platforms p ON p.slug = o.platform_slug
        ORDER BY o.sort_order ASC, o.platform_slug ASC`,
    )
    .all<Record<string, unknown>>();
  return ok({ items: results });
}

export async function POST(req: Request) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const slug = asStr(body.platform_slug);
  const action = asStr(body.action);
  if (!slug) return fail("VALIDATION", "platform_slug 为必填", 400);
  if (!(ACTIONS as readonly string[]).includes(action)) {
    return fail("VALIDATION", "action 须为 pin、hide 或 exclude", 400);
  }
  const { db, user } = g;
  const platform = await db
    .prepare("SELECT slug, name FROM platforms WHERE slug = ? AND deleted_at IS NULL")
    .bind(slug)
    .first<{ slug: string; name: string }>();
  if (!platform) return fail("NOT_FOUND", "平台不存在", 404);
  const before = await db
    .prepare("SELECT * FROM leaderboard_overrides WHERE platform_slug = ?")
    .bind(slug)
    .first<Record<string, unknown>>();
  const sortOrder = body.sort_order === undefined ? (typeof before?.sort_order === "number" ? before.sort_order : 0) : asInt(body.sort_order, 0);
  const reason = asStr(body.reason);
  await db
    .prepare(
      `INSERT INTO leaderboard_overrides (platform_slug, action, sort_order, reason, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(platform_slug) DO UPDATE SET action = excluded.action, sort_order = excluded.sort_order,
         reason = excluded.reason, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    )
    .bind(slug, action, sortOrder, reason, user.email, nowIso())
    .run();
  const after = await db
    .prepare("SELECT * FROM leaderboard_overrides WHERE platform_slug = ?")
    .bind(slug)
    .first<Record<string, unknown>>();
  await audit(db, user, "leaderboard.override.upsert", "leaderboard_overrides", slug, before ?? null, after ?? null, req);
  return ok(after);
}

export async function DELETE(req: Request) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  let slug = sp.get("platform_slug") ?? "";
  if (!slug) {
    const body = await parseBody(req);
    slug = body ? asStr(body.platform_slug) : "";
  }
  if (!slug) return fail("VALIDATION", "platform_slug 为必填", 400);
  const { db, user } = g;
  const before = await db
    .prepare("SELECT * FROM leaderboard_overrides WHERE platform_slug = ?")
    .bind(slug)
    .first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "该平台没有手动干预记录", 404);
  await db.prepare("DELETE FROM leaderboard_overrides WHERE platform_slug = ?").bind(slug).run();
  await audit(db, user, "leaderboard.override.delete", "leaderboard_overrides", slug, before, null, req);
  return ok({ deleted: slug });
}
