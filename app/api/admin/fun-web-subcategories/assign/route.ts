import { guard, ok, fail, parseBody, audit, revalidatePlatformDetail } from "../../_lib";
import { revalidateFunWebList } from "../route";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/fun-web-subcategories/assign — 指派某平台的所属子类目（全量替换）。
 * body：{ platform_id, subcategory_ids: string[] }。
 * 仅 Fun Web 平台（category='fun-web'、未软删除）可挂子类目；子类目 id 须存在。
 * 供后台平台编辑表单与 F 组集成（ESLive / G 组两家 VPN 落盘后在此指派）使用。
 * 改动记审计，并失效 Fun Web 列表页与该平台详情页缓存。
 */
export async function POST(req: Request) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const platformId = typeof body.platform_id === "string" ? body.platform_id.trim() : "";
  if (!platformId) return fail("VALIDATION", "platform_id 为必填", 400);
  const subIds = Array.isArray(body.subcategory_ids)
    ? [...new Set(body.subcategory_ids.filter((x): x is string => typeof x === "string" && x.trim() !== ""))]
    : null;
  if (subIds === null) return fail("VALIDATION", "subcategory_ids 须为数组", 400);
  const { db, user } = g;
  const platform = await db
    .prepare("SELECT id, slug, name, category FROM platforms WHERE id = ? AND deleted_at IS NULL")
    .bind(platformId)
    .first<{ id: string; slug: string; name: string; category: string }>();
  if (!platform) return fail("NOT_FOUND", "平台不存在或已删除", 404);
  if (platform.category !== "fun-web") {
    return fail("VALIDATION", "仅 Fun Web 平台可挂子类目", 400);
  }
  if (subIds.length > 0) {
    const placeholders = subIds.map(() => "?").join(",");
    const { results } = await db
      .prepare(`SELECT id FROM fun_web_subcategories WHERE id IN (${placeholders})`)
      .bind(...subIds)
      .all<{ id: string }>();
    const found = new Set((results ?? []).map((r) => r.id));
    const missing = subIds.filter((s) => !found.has(s));
    if (missing.length > 0) return fail("NOT_FOUND", `子类目不存在：${missing.join("、")}`, 404);
  }
  const before = await db
    .prepare("SELECT subcategory_id FROM platform_subcategory WHERE platform_id = ? ORDER BY subcategory_id")
    .bind(platformId)
    .all<{ subcategory_id: string }>();
  const beforeIds = (before.results ?? []).map((r) => r.subcategory_id);
  await db.prepare("DELETE FROM platform_subcategory WHERE platform_id = ?").bind(platformId).run();
  for (const subId of subIds) {
    await db
      .prepare("INSERT OR IGNORE INTO platform_subcategory (platform_id, subcategory_id) VALUES (?, ?)")
      .bind(platformId, subId)
      .run();
  }
  await audit(
    db,
    user,
    "fun_web_subcategory.assign",
    "platform_subcategory",
    platformId,
    { platform_id: platformId, subcategory_ids: beforeIds },
    { platform_id: platformId, subcategory_ids: subIds },
    req,
  );
  revalidateFunWebList();
  revalidatePlatformDetail(platform.slug);
  return ok({ platform_id: platformId, subcategory_ids: subIds });
}
