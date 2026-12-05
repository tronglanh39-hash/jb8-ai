/**
 * GET /api/admin/community/levels — 等级 V1–V10 配置。
 * POST — 更新某一级：{level, min_points?, name?, badge?, perks?}，记审计。
 */
import { guard, ok, fail, parseBody, asStr, asInt, audit, nowIso } from "../../_lib";
import { getLevelConfigs } from "@/lib/user-points";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guard("communities");
  if ("res" in g) return g.res;
  return ok({ items: await getLevelConfigs(g.db) });
}

export async function POST(req: Request) {
  const g = await guard("communities", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const level = asInt(body.level, 0);
  if (level < 1 || level > 10) return fail("VALIDATION", "level 须为 1–10", 400);
  const before = (await getLevelConfigs(g.db)).find((l) => l.level === level);
  if (!before) return fail("NOT_FOUND", "等级不存在", 404);
  const minPoints = body.min_points === undefined ? before.minPoints : asInt(body.min_points, -1);
  if (minPoints < 0) return fail("VALIDATION", "min_points 不能为负", 400);
  if (level > 1 && minPoints === 0) return fail("VALIDATION", "V2 及以上阈值须大于 0", 400);
  const name = body.name === undefined ? before.name : asStr(body.name);
  const badge = body.badge === undefined ? before.badge : asStr(body.badge);
  let perksRaw = JSON.stringify(before.perks);
  if (body.perks !== undefined) {
    if (typeof body.perks !== "object" || body.perks === null || Array.isArray(body.perks)) {
      return fail("VALIDATION", "perks 须为对象", 400);
    }
    perksRaw = JSON.stringify(body.perks);
  }
  if (!name) return fail("VALIDATION", "等级名称不能为空", 400);
  await g.db
    .prepare("UPDATE level_config SET min_points = ?, name = ?, badge = ?, perks = ?, updated_at = ? WHERE level = ?")
    .bind(minPoints, name, badge, perksRaw, nowIso(), level)
    .run();
  await audit(g.db, g.user, "community.level_config.update", "level_config", String(level), before, { level, minPoints, name, badge, perks: JSON.parse(perksRaw) }, req);
  return ok({ level, minPoints, name, badge, perks: JSON.parse(perksRaw) });
}
