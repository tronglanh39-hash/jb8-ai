import { guard, ok, fail, pageParams, pageResult, parseBody, asStr, isHttpUrl, newId, nowIso, audit, revalidateHome} from '../../_lib';
import { ADVERTISER_JOIN, ADVERTISER_NAME_EXPR, resolveCreativeAdvertiser } from "@/lib/advertisers";
import { isSafeImageUrl } from "@/lib/uploads";

export const dynamic = "force-dynamic";

const STATUSES = ["draft", "approved", "rejected"];

/** 素材列表查询（新库：JOIN 广告主行取解析名与状态；旧库回退见下方 catch）。 */
const LIST_SELECT = `SELECT c.*, s.code AS slot_code, s.name AS slot_name,
       ${ADVERTISER_NAME_EXPR} AS advertiser_name, a.status AS advertiser_status
  FROM ad_creatives c LEFT JOIN ad_slots s ON s.id = c.slot_id ${ADVERTISER_JOIN}`;
const LIST_SELECT_LEGACY = `SELECT c.*, s.code AS slot_code, s.name AS slot_name,
       c.advertiser AS advertiser_name, NULL AS advertiser_status
  FROM ad_creatives c LEFT JOIN ad_slots s ON s.id = c.slot_id`;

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
  if (q) { conds.push("(c.title LIKE ? OR c.advertiser LIKE ? OR a.name LIKE ?)"); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  // 旧库回退口径（未应用 migration-031）：无 advertisers 表，q 只匹配标题与文本。
  const legacyConds = conds.map((c) => c.replace(" OR a.name LIKE ?", ""));
  const legacyWhere = legacyConds.length ? `WHERE ${legacyConds.join(" AND ")}` : "";
  const legacyArgs = q ? [...args.slice(0, -1)] : args;
  try {
    const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM ad_creatives c ${ADVERTISER_JOIN} ${where}`).bind(...args).first<{ n: number }>();
    const { results } = await g.db
      .prepare(`${LIST_SELECT} ${where} ORDER BY c.updated_at DESC LIMIT ? OFFSET ?`)
      .bind(...args, limit, offset).all<Record<string, unknown>>();
    return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
  } catch {
    // 旧库（未应用 migration-031）：无 advertisers 表，回退纯文本口径。
    const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM ad_creatives c ${legacyWhere}`).bind(...legacyArgs).first<{ n: number }>();
    const { results } = await g.db
      .prepare(`${LIST_SELECT_LEGACY} ${legacyWhere} ORDER BY c.updated_at DESC LIMIT ? OFFSET ?`)
      .bind(...legacyArgs, limit, offset).all<Record<string, unknown>>();
    return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
  }
}

/** POST /api/admin/ads/creatives — 新增素材（默认 draft，须审核通过才可投放）。
 * 接受 advertiser_id：须为已建广告主，展示文本 advertiser 自动取广告主标准名
 * （双写）；只传 advertiser 文本时按名自动关联已建广告主行，无同名行时
 * 保持纯文本、advertiser_id 为 null（旧接口兼容）。 */
export async function POST(req: Request) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  if (!asStr(body.slot_id)) return fail("VALIDATION", "slot_id 为必填", 400);
  if (!asStr(body.title)) return fail("VALIDATION", "标题为必填", 400);
  if (!isHttpUrl(asStr(body.target_url))) return fail("VALIDATION", "目标链接须为 http(s) URL", 400);
  if (asStr(body.image_url) && !isSafeImageUrl(asStr(body.image_url))) return fail("VALIDATION", "图片链接须为 http(s) URL 或本站上传图片", 400);
  const status = asStr(body.status) || "draft";
  if (!STATUSES.includes(status)) return fail("VALIDATION", "status 须为 draft/approved/rejected", 400);
  const { db, user } = g;
  const slot = await db.prepare("SELECT id FROM ad_slots WHERE id = ?").bind(asStr(body.slot_id)).first();
  if (!slot) return fail("VALIDATION", "广告位不存在", 400);
  let adv: { advertiserId: string | null; advertiserText: string };
  try {
    const resolved = await resolveCreativeAdvertiser(db, {
      advertiserId: body.advertiser_id,
      advertiserText: asStr(body.advertiser),
    });
    if (resolved.error) return fail("VALIDATION", resolved.error, 400);
    adv = resolved;
  } catch {
    // 旧库（未应用 migration-031）：无 advertisers 表，纯文本口径。
    adv = { advertiserId: null, advertiserText: asStr(body.advertiser) };
  }
  const id = newId("cr");
  const now = nowIso();
  try {
    await db.prepare(
      `INSERT INTO ad_creatives (id, slot_id, advertiser, advertiser_id, title, body, image_url, image_data, target_url, locale, status, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    ).bind(id, asStr(body.slot_id), adv.advertiserText, adv.advertiserId, asStr(body.title), asStr(body.body), asStr(body.image_url), asStr(body.image_data), asStr(body.target_url), asStr(body.locale) || "zh-CN", status, now, now).run();
  } catch {
    // 旧库（未应用 migration-031）：无 advertiser_id 列，回退旧 INSERT。
    await db.prepare(
      `INSERT INTO ad_creatives (id, slot_id, advertiser, title, body, image_url, image_data, target_url, locale, status, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    ).bind(id, asStr(body.slot_id), adv.advertiserText, asStr(body.title), asStr(body.body), asStr(body.image_url), asStr(body.image_data), asStr(body.target_url), asStr(body.locale) || "zh-CN", status, now, now).run();
  }
  await audit(db, user, "ad_creative.create", "ad_creatives", id, null, { title: asStr(body.title), status, advertiser_id: adv.advertiserId, advertiser: adv.advertiserText }, req);
  revalidateHome();
  return ok({ id, slot_id: asStr(body.slot_id), title: asStr(body.title), status, version: 1, advertiser_id: adv.advertiserId, advertiser: adv.advertiserText, created_at: now, updated_at: now }, 201);
}
