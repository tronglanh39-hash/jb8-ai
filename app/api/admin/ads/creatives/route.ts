import { guard, ok, fail, pageParams, pageResult, parseBody, asStr, isHttpUrl, newId, nowIso, audit } from '../../_lib';

export const dynamic = "force-dynamic";

const STATUSES = ["draft", "approved", "rejected"];

/** GET /api/admin/ads/creatives — 素材列表：?q、?slot_id、?status、分页。 */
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
  if (q) { conds.push("(c.title LIKE ? OR c.advertiser LIKE ?)"); args.push(`%${q}%`, `%${q}%`); }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM ad_creatives c ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT c.*, s.code AS slot_code, s.name AS slot_name FROM ad_creatives c LEFT JOIN ad_slots s ON s.id = c.slot_id ${where} ORDER BY c.updated_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset).all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}

/** POST /api/admin/ads/creatives — 新增素材（默认 draft，须审核通过才可投放）。 */
export async function POST(req: Request) {
  const g = await guard("ads");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  if (!asStr(body.slot_id)) return fail("VALIDATION", "slot_id 为必填", 400);
  if (!asStr(body.title)) return fail("VALIDATION", "标题为必填", 400);
  if (!isHttpUrl(asStr(body.target_url))) return fail("VALIDATION", "目标链接须为 http(s) URL", 400);
  if (asStr(body.image_url) && !isHttpUrl(asStr(body.image_url))) return fail("VALIDATION", "图片链接须为 http(s) URL", 400);
  const status = asStr(body.status) || "draft";
  if (!STATUSES.includes(status)) return fail("VALIDATION", "status 须为 draft/approved/rejected", 400);
  const { db, user } = g;
  const slot = await db.prepare("SELECT id FROM ad_slots WHERE id = ?").bind(asStr(body.slot_id)).first();
  if (!slot) return fail("VALIDATION", "广告位不存在", 400);
  const id = newId("cr");
  const now = nowIso();
  await db.prepare(
    `INSERT INTO ad_creatives (id, slot_id, advertiser, title, body, image_url, image_data, target_url, locale, status, version, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
  ).bind(id, asStr(body.slot_id), asStr(body.advertiser), asStr(body.title), asStr(body.body), asStr(body.image_url), asStr(body.image_data), asStr(body.target_url), asStr(body.locale) || "zh-CN", status, now, now).run();
  await audit(db, user, "ad_creative.create", "ad_creatives", id, null, { title: asStr(body.title), status }, req);
  return ok({ id, slot_id: asStr(body.slot_id), title: asStr(body.title), status, version: 1, created_at: now, updated_at: now }, 201);
}
