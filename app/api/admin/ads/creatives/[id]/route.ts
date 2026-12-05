import { guard, ok, fail, parseBody, asStr, isHttpUrl, nowIso, audit, revalidateHome} from '../../../_lib';
import type { D1Like } from "@/lib/d1";
import { isSafeImageUrl } from "@/lib/uploads";
import { ADVERTISER_JOIN, ADVERTISER_NAME_EXPR, resolveCreativeAdvertiser } from "@/lib/advertisers";

export const dynamic = "force-dynamic";

const STATUSES = ["draft", "approved", "rejected"];

/** 取素材行（含解析后的广告主名与状态；旧库回退纯文本行）。 */
async function getCreativeRow(db: D1Like, id: string) {
  try {
    const row = await db
      .prepare(
        `SELECT c.*, ${ADVERTISER_NAME_EXPR} AS advertiser_name, a.status AS advertiser_status
           FROM ad_creatives c ${ADVERTISER_JOIN} WHERE c.id = ?`,
      )
      .bind(id)
      .first<Record<string, unknown>>();
    if (row) return row;
  } catch {
    // 旧库（未应用 migration-031）：无 advertisers 表。
  }
  return db.prepare("SELECT * FROM ad_creatives WHERE id = ?").bind(id).first<Record<string, unknown>>();
}

/** PATCH /api/admin/ads/creatives/[id] — 编辑素材（改内容后 version +1）。
 * 广告主：可传 advertiser_id 关联/更换（须已建，否则 400），展示文本自动
 * 取广告主标准名双写；只改 advertiser 文本时按名自动关联；advertiser_id
 * 传 null/"" 为解除关联。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM ad_creatives WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "素材不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.slot_id !== undefined) {
    const slot = await db.prepare("SELECT id FROM ad_slots WHERE id = ?").bind(asStr(body.slot_id)).first();
    if (!slot) return fail("VALIDATION", "广告位不存在", 400);
    patch.slot_id = asStr(body.slot_id);
  }
  if (body.title !== undefined) {
    if (!asStr(body.title)) return fail("VALIDATION", "标题不能为空", 400);
    patch.title = asStr(body.title);
  }
  if (body.target_url !== undefined) {
    if (!isHttpUrl(asStr(body.target_url))) return fail("VALIDATION", "目标链接须为 http(s) URL", 400);
    patch.target_url = asStr(body.target_url);
  }
  if (body.image_url !== undefined) {
    if (asStr(body.image_url) && !isSafeImageUrl(asStr(body.image_url))) return fail("VALIDATION", "图片链接须为 http(s) URL 或本站上传图片", 400);
    patch.image_url = asStr(body.image_url);
  }
  if (body.advertiser_id !== undefined || body.advertiser !== undefined) {
    let resolved;
    try {
      resolved = await resolveCreativeAdvertiser(db, {
        advertiserId: body.advertiser_id,
        advertiserText: body.advertiser !== undefined ? asStr(body.advertiser) : undefined,
        currentAdvertiserId: typeof before.advertiser_id === "string" ? before.advertiser_id : null,
        currentAdvertiserText: String(before.advertiser ?? ""),
      });
    } catch {
      // 旧库（未应用 migration-031）：无 advertisers 表，只改文本。
      resolved = { advertiserId: null, advertiserText: body.advertiser !== undefined ? asStr(body.advertiser) : String(before.advertiser ?? "") };
    }
    if (resolved.error) return fail("VALIDATION", resolved.error, 400);
    patch.advertiser = resolved.advertiserText;
    patch.advertiser_id = resolved.advertiserId;
  }
  for (const f of ["body", "image_data", "locale"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]);
  }
  if (body.status !== undefined) {
    if (!STATUSES.includes(asStr(body.status))) return fail("VALIDATION", "status 须为 draft/approved/rejected", 400);
    patch.status = asStr(body.status);
  }
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.version = Number(before.version ?? 1) + 1;
  patch.updated_at = nowIso();
  try {
    await db.prepare(`UPDATE ad_creatives SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...Object.values(patch), id).run();
  } catch {
    // 旧库（未应用 migration-031）：无 advertiser_id 列，去掉该键重试。
    const legacyPatch = { ...patch };
    delete legacyPatch.advertiser_id;
    if (Object.keys(legacyPatch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
    await db.prepare(`UPDATE ad_creatives SET ${Object.keys(legacyPatch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...Object.values(legacyPatch), id).run();
  }
  const after = await getCreativeRow(db, id);
  await audit(db, user, "ad_creative.update", "ad_creatives", id, before, after, req);
  revalidateHome();
  return ok(after);
}

/** DELETE /api/admin/ads/creatives/[id] — 被活动引用时拒绝删除，提示关联。 */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM ad_creatives WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "素材不存在", 404);
  const n = await db.prepare("SELECT COUNT(*) AS n FROM ad_campaigns WHERE creative_id = ?").bind(id).first<{ n: number }>();
  if ((n?.n ?? 0) > 0) return fail("CONFLICT", `该素材仍被 ${n?.n} 个广告活动引用，须先删除或更换这些活动的素材`, 409);
  await db.prepare("DELETE FROM ad_creatives WHERE id = ?").bind(id).run();
  await audit(db, user, "ad_creative.delete", "ad_creatives", id, before, null, req);
  revalidateHome();
  return ok({ id, deleted: true });
}
