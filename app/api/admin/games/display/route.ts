/**
 * /api/admin/games/display — 游戏展示配置（fun-removal 阶段 3，迁移 089）。
 * 通用 key/value 配置（game_display_config 表），不另建一套配置系统。
 * GET 返回全部键值；POST upsert 单条（key 必填，value 为空表示不启用该项）。
 * 常用键：hero_game_slug、hot_limit、lobby_title。
 */
import { guard, ok, fail, parseBody, asStr, nowIso, audit } from "../../_lib";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guard("games");
  if ("res" in g) return g.res;
  const { results } = await g.db
    .prepare("SELECT key, value, updated_by, updated_at FROM game_display_config ORDER BY key ASC")
    .all<Record<string, unknown>>();
  return ok({ items: results });
}

export async function POST(req: Request) {
  const g = await guard("games", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const key = asStr(body.key);
  if (!key) return fail("VALIDATION", "配置键为必填", 400);
  if (!/^[a-z0-9][a-z0-9_]*$/.test(key)) return fail("VALIDATION", "配置键须为小写字母、数字或下划线", 400);
  const value = asStr(body.value);
  const { db, user } = g;
  const now = nowIso();
  const before = await db.prepare("SELECT key, value FROM game_display_config WHERE key = ?").bind(key).first<Record<string, unknown>>();
  await db.prepare(
    "INSERT INTO game_display_config (key, value, updated_by, updated_at) VALUES (?, ?, ?, ?) " +
      "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at",
  ).bind(key, value, user.id, now).run();
  await audit(db, user, "game_display.upsert", "game_display_config", key, before ?? null, { key, value }, req);
  return ok({ key, value, updated_at: now });
}
