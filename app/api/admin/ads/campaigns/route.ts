import { guard, ok, fail, pageParams, pageResult, parseBody, asStr, asInt, newId, nowIso, audit, revalidateHome} from '../../_lib';

export const dynamic = "force-dynamic";

const STATUSES = ["draft", "active", "paused", "ended", "archived"];

/** GET /api/admin/ads/campaigns — 活动列表：?q、?slot_id、?status、分页，附曝光/点击。 */
export async function GET(req: Request) {
  const g = await guard("ads");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const q = asStr(sp.get("q"));
  const slotId = asStr(sp.get("slot_id"));
  const status = asStr(sp.get("status"));
  const conds: string[] = [];
  const args: unknown[] = [];
  if (slotId) { conds.push("c.slot_id = ?"); args.push(slotId); }
  if (status) { conds.push("c.status = ?"); args.push(status); }
  if (q) { conds.push("c.name LIKE ?"); args.push(`%${q}%`); }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM ad_campaigns c ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT c.*, s.code AS slot_code, cr.title AS creative_title,
       (SELECT COUNT(*) FROM ad_events e WHERE e.campaign_id = c.id AND e.event_type = 'impression') AS impressions,
       (SELECT COUNT(*) FROM ad_events e WHERE e.campaign_id = c.id AND e.event_type = 'click') AS clicks
       FROM ad_campaigns c LEFT JOIN ad_slots s ON s.id = c.slot_id LEFT JOIN ad_creatives cr ON cr.id = c.creative_id
       ${where} ORDER BY c.updated_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset).all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}

/** POST /api/admin/ads/campaigns — 新增活动（素材须已审核通过才可设为 active）。 */
export async function POST(req: Request) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  if (!asStr(body.name)) return fail("VALIDATION", "活动名称为必填", 400);
  if (!asStr(body.slot_id)) return fail("VALIDATION", "slot_id 为必填", 400);
  if (!asStr(body.creative_id)) return fail("VALIDATION", "creative_id 为必填", 400);
  const status = asStr(body.status) || "draft";
  if (!STATUSES.includes(status)) return fail("VALIDATION", "status 须为 draft/active/paused/ended/archived", 400);
  const { db, user } = g;
  const slot = await db.prepare("SELECT id FROM ad_slots WHERE id = ?").bind(asStr(body.slot_id)).first();
  if (!slot) return fail("VALIDATION", "广告位不存在", 400);
  const creative = await db.prepare("SELECT id, slot_id, status FROM ad_creatives WHERE id = ?").bind(asStr(body.creative_id)).first<{ id: string; slot_id: string; status: string }>();
  if (!creative) return fail("VALIDATION", "素材不存在", 400);
  if (creative.slot_id !== asStr(body.slot_id)) return fail("VALIDATION", "素材所属广告位与活动广告位不一致", 400);
  if (status === "active" && creative.status !== "approved") return fail("VALIDATION", "素材尚未审核通过，不能将活动设为 active", 400);
  const id = newId("camp");
  const now = nowIso();
  await db.prepare(
    `INSERT INTO ad_campaigns (id, name, slot_id, creative_id, status, starts_at, ends_at, priority, weight, device, locale, country, max_impressions, max_clicks, freq_cap_per_day, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(
    id, asStr(body.name), asStr(body.slot_id), asStr(body.creative_id), status,
    asStr(body.starts_at) || null, asStr(body.ends_at) || null,
    asInt(body.priority, 0), Math.max(1, asInt(body.weight, 1)),
    asStr(body.device) || "all", asStr(body.locale), asStr(body.country),
    body.max_impressions !== undefined && body.max_impressions !== null ? asInt(body.max_impressions) : null,
    body.max_clicks !== undefined && body.max_clicks !== null ? asInt(body.max_clicks) : null,
    body.freq_cap_per_day !== undefined && body.freq_cap_per_day !== null ? asInt(body.freq_cap_per_day) : null,
    user.id, now, now,
  ).run();
  await audit(db, user, "ad_campaign.create", "ad_campaigns", id, null, { name: asStr(body.name), status }, req);
  revalidateHome();
  return ok({ id, name: asStr(body.name), status, created_at: now, updated_at: now }, 201);
}
