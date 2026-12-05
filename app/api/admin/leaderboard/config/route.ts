/**
 * GET /api/admin/leaderboard/config — 读榜单配置（单行 id='default'）。
 * POST /api/admin/leaderboard/config — 改榜单配置：
 *   { enabled?, limit_count? (1–20), default_range? (today|week|month),
 *     sort_rule? (clicks|growth), position? (right|bottom|hidden) }
 * 写操作 requireAdmin + writeAudit（leaderboard.config.update）。
 */
import { guard, ok, fail, parseBody, asBool, asInt, asStr, audit, nowIso } from "../../_lib";

export const dynamic = "force-dynamic";

function rowToConfig(row: Record<string, unknown>) {
  return {
    enabled: row.enabled === 1,
    limit_count: row.limit_count,
    default_range: row.default_range,
    sort_rule: row.sort_rule,
    position: row.position,
    updated_at: row.updated_at,
  };
}

export async function GET() {
  const g = await guard();
  if ("res" in g) return g.res;
  const row = await g.db
    .prepare("SELECT * FROM leaderboard_config WHERE id = 'default' LIMIT 1")
    .first<Record<string, unknown>>();
  if (!row) {
    return ok({
      enabled: true,
      limit_count: 10,
      default_range: "week",
      sort_rule: "clicks",
      position: "right",
      updated_at: null,
    });
  }
  return ok(rowToConfig(row));
}

export async function POST(req: Request) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const { db, user } = g;
  const before = await db
    .prepare("SELECT * FROM leaderboard_config WHERE id = 'default' LIMIT 1")
    .first<Record<string, unknown>>();
  const enabled = body.enabled === undefined ? undefined : asBool(body.enabled, true);
  const limitCount = body.limit_count === undefined ? undefined : Math.min(20, Math.max(1, asInt(body.limit_count, 10)));
  const defaultRange = asStr(body.default_range);
  const sortRule = asStr(body.sort_rule);
  const position = asStr(body.position);
  if (defaultRange && !["today", "week", "month"].includes(defaultRange)) {
    return fail("VALIDATION", "default_range 须为 today、week 或 month", 400);
  }
  if (sortRule && !["clicks", "growth"].includes(sortRule)) {
    return fail("VALIDATION", "sort_rule 须为 clicks 或 growth", 400);
  }
  if (position && !["right", "bottom", "hidden"].includes(position)) {
    return fail("VALIDATION", "position 须为 right、bottom 或 hidden", 400);
  }
  const next = {
    enabled: enabled === undefined ? (before ? before.enabled === 1 : true) : enabled,
    limit_count: limitCount ?? (typeof before?.limit_count === "number" ? before.limit_count : 10),
    default_range: defaultRange || (typeof before?.default_range === "string" ? before.default_range : "week"),
    sort_rule: sortRule || (typeof before?.sort_rule === "string" ? before.sort_rule : "clicks"),
    position: position || (typeof before?.position === "string" ? before.position : "right"),
  };
  await db
    .prepare(
      `INSERT INTO leaderboard_config (id, enabled, limit_count, default_range, sort_rule, position, updated_at)
       VALUES ('default', ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET enabled = excluded.enabled, limit_count = excluded.limit_count,
         default_range = excluded.default_range, sort_rule = excluded.sort_rule,
         position = excluded.position, updated_at = excluded.updated_at`,
    )
    .bind(
      next.enabled ? 1 : 0,
      next.limit_count,
      next.default_range,
      next.sort_rule,
      next.position,
      nowIso(),
    )
    .run();
  const after = await db
    .prepare("SELECT * FROM leaderboard_config WHERE id = 'default' LIMIT 1")
    .first<Record<string, unknown>>();
  await audit(db, user, "leaderboard.config.update", "leaderboard_config", "default", before ?? null, after ?? next, req);
  return ok(after ? rowToConfig(after) : next);
}
