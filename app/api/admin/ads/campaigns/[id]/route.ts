import { guard, ok, fail, parseBody, asStr, asInt, nowIso, audit, revalidateHome} from '../../../_lib';

export const dynamic = "force-dynamic";

const STATUSES = ["draft", "active", "paused", "ended", "archived"];

/** PATCH /api/admin/ads/campaigns/[id] — 编辑活动（含排期/定向/上下线）。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM ad_campaigns WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "活动不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.name !== undefined) {
    if (!asStr(body.name)) return fail("VALIDATION", "活动名称不能为空", 400);
    patch.name = asStr(body.name);
  }
  if (body.creative_id !== undefined) {
    const creative = await db.prepare("SELECT id, slot_id, status FROM ad_creatives WHERE id = ?").bind(asStr(body.creative_id)).first<{ id: string; slot_id: string; status: string }>();
    if (!creative) return fail("VALIDATION", "素材不存在", 404);
    patch.creative_id = asStr(body.creative_id);
  }
  if (body.status !== undefined) {
    if (!STATUSES.includes(asStr(body.status))) return fail("VALIDATION", "status 非法", 400);
    patch.status = asStr(body.status);
  }
  // 注意：country / locale 在 D1 里是 NOT NULL DEFAULT ''，device 有 CHECK 约束，
  // 空串须原样保存，绝不能写 NULL（否则 UPDATE 报 NOT NULL 约束错 500）；
  // 只有 starts_at / ends_at 可为空。
  for (const f of ["starts_at", "ends_at"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]) || null;
  }
  for (const f of ["locale", "country"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]);
  }
  if (body.device !== undefined) patch.device = asStr(body.device) || "all";
  for (const f of ["priority", "weight"] as const) {
    if (body[f] !== undefined) patch[f] = asInt(body[f], 0);
  }
  for (const f of ["max_impressions", "max_clicks", "freq_cap_per_day"] as const) {
    if (body[f] !== undefined) patch[f] = body[f] === null || body[f] === "" ? null : asInt(body[f]);
  }
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  // 设为 active 时校验素材已审核通过。
  const targetStatus = String(patch.status ?? before.status);
  if (targetStatus === "active") {
    const creativeId = String(patch.creative_id ?? before.creative_id);
    const creative = await db.prepare("SELECT status FROM ad_creatives WHERE id = ?").bind(creativeId).first<{ status: string }>();
    if (!creative || creative.status !== "approved") return fail("VALIDATION", "素材尚未审核通过，不能将活动设为 active", 400);
  }
  patch.updated_at = nowIso();
  await db.prepare(`UPDATE ad_campaigns SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...Object.values(patch), id).run();
  const after = await db.prepare("SELECT * FROM ad_campaigns WHERE id = ?").bind(id).first<Record<string, unknown>>();
  await audit(db, user, "ad_campaign.update", "ad_campaigns", id, before, after, req);
  revalidateHome();
  return ok(after);
}

/** DELETE /api/admin/ads/campaigns/[id] — 删除活动（事件统计保留在 ad_events 中）。 */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM ad_campaigns WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "活动不存在", 404);
  await db.prepare("DELETE FROM ad_campaigns WHERE id = ?").bind(id).run();
  await audit(db, user, "ad_campaign.delete", "ad_campaigns", id, before, null, req);
  revalidateHome();
  return ok({ id, deleted: true });
}
