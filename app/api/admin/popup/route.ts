/**
 * GET /api/admin/popup — 弹窗广告单条记录 + 去重统计（F 组后台页用）。
 * PUT / PATCH /api/admin/popup — 新建/编辑唯一一条弹窗广告（V3.8 第 3 节：只配一条，
 * enabled=1 最多一条由固定 id='popup' 保证）。写接口 requireAdmin('ads') + 审计。
 * PATCH 语义（F2，G4，2026-11-28）：只更新传入字段，未传字段保留原值；
 * 旧的全量替换曾导致漏传字段被清空（B 组实测踩中 image_url/utm 被清空）。
 * DELETE /api/admin/popup?locale=xx — 删除指定语言的弹窗广告（F 组 2026-11-26：
 * 此前后台只有停用、无删除）；统计历史（popup_events）保留。
 */
import { guard, ok, fail, parseBody, audit } from "../_lib";
import { deletePopupAd, getPopupAd, getPopupStatsTotal, mergePopupInput, popupProvidedFields, upsertPopupAd, validatePopupInput } from "@/lib/popup";

export const dynamic = "force-dynamic";

/** GET /api/admin/popup — 未配置返回 { ad: null, stats }，不编造示例广告。?locale=xx 取对应语言行（默认 zh-CN；req 可省，兼容无参调用）。 */
export async function GET(req?: Request) {
  const g = await guard("ads");
  if ("res" in g) return g.res;
  const locale = req ? new URL(req.url).searchParams.get("locale") ?? "zh-CN" : "zh-CN";
  const ad = await getPopupAd(g.db, locale);
  const stats = await getPopupStatsTotal(g.db);
  return ok({ ad, stats });
}

/**
 * PUT / PATCH /api/admin/popup — PATCH 语义：只更新传入字段，未传保留原值。
 * 无原记录时按新建走全量校验（标题必填）。返回 updated_fields 供后台页核对。
 */
async function upsert(req: Request) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const locale = typeof body.locale === "string" && body.locale.trim() ? body.locale.trim() : "zh-CN";
  const before = await getPopupAd(g.db, locale);
  const merged = mergePopupInput(before, body);
  const v = validatePopupInput(merged);
  if ("error" in v) return fail("VALIDATION", v.error, 400);
  const ad = await upsertPopupAd(g.db, v.value);
  await audit(g.db, g.user, "popup_ad.update", "popup_ad", "popup", before, ad, req);
  return ok({ ad, updated_fields: popupProvidedFields(body), patched: Boolean(before) });
}

export async function PUT(req: Request) {
  return upsert(req);
}

export async function PATCH(req: Request) {
  return upsert(req);
}

/** DELETE /api/admin/popup?locale=xx — 删除该语言的弹窗广告；无记录时 404。 */
export async function DELETE(req: Request) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const locale = new URL(req.url).searchParams.get("locale") ?? "zh-CN";
  const before = await getPopupAd(g.db, locale);
  if (!before) return fail("NOT_FOUND", "该语言未配置弹窗广告", 404);
  await deletePopupAd(g.db, locale);
  await audit(g.db, g.user, "popup_ad.delete", "popup_ad", "popup", before, null, req);
  return ok({ deleted: true, locale });
}
