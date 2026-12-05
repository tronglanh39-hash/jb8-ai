import { guard, ok, fail, pageParams, pageResult, parseBody, asStr, asBool, isUniqueViolation, newId, nowIso, audit, revalidateHome} from '../../_lib';

export const dynamic = "force-dynamic";

/** GET /api/admin/ads/slots — 广告位列表（附各广告位活动数）。 */
export async function GET(req: Request) {
  const g = await guard("ads");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const totalRow = await g.db.prepare("SELECT COUNT(*) AS n FROM ad_slots").first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT s.*, (SELECT COUNT(*) FROM ad_campaigns c WHERE c.slot_id = s.id) AS campaign_count FROM ad_slots s ORDER BY s.code LIMIT ? OFFSET ?`)
    .bind(limit, offset).all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}

/** POST /api/admin/ads/slots — 新增广告位（code 唯一）。 */
export async function POST(req: Request) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const code = asStr(body.code).toUpperCase();
  if (!code) return fail("VALIDATION", "code 为必填", 400);
  if (!asStr(body.name)) return fail("VALIDATION", "名称为必填", 400);
  const device = asStr(body.device) || "all";
  if (!["all", "desktop", "mobile"].includes(device)) return fail("VALIDATION", "device 须为 all/desktop/mobile", 400);
  let sizes: string[] = [];
  if (Array.isArray(body.sizes)) sizes = body.sizes.filter((x): x is string => typeof x === "string");
  else if (typeof body.sizes === "string" && body.sizes.trim()) {
    try { sizes = JSON.parse(body.sizes) as string[]; } catch { sizes = body.sizes.split(/[,\s]+/).filter(Boolean); }
  }
  const { db, user } = g;
  const id = newId("slot");
  try {
    await db.prepare("INSERT INTO ad_slots (id, code, name, placement, sizes, device, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(id, code, asStr(body.name), asStr(body.placement), JSON.stringify(sizes), device, asBool(body.active, true) ? 1 : 0, nowIso(), nowIso()).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", `广告位 code 已存在：${code}`, 409);
    throw e;
  }
  await audit(db, user, "ad_slot.create", "ad_slots", id, null, { code }, req);
  revalidateHome();
  return ok({ id, code, name: asStr(body.name), placement: asStr(body.placement), sizes: JSON.stringify(sizes), device, active: 1 }, 201);
}
