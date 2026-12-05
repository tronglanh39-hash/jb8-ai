import { guard, ok, fail, parseBody, asStr, asBool, isUniqueViolation, nowIso, audit, revalidateHome} from '../../../_lib';

export const dynamic = "force-dynamic";

/** PATCH /api/admin/ads/slots/[id] — 编辑广告位。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM ad_slots WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "广告位不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.code !== undefined) {
    const code = asStr(body.code).toUpperCase();
    if (!code) return fail("VALIDATION", "code 不能为空", 400);
    const dup = await db.prepare("SELECT id FROM ad_slots WHERE code = ? AND id != ?").bind(code, id).first();
    if (dup) return fail("CONFLICT", `广告位 code 已存在：${code}`, 409);
    patch.code = code;
  }
  if (body.name !== undefined) {
    if (!asStr(body.name)) return fail("VALIDATION", "名称不能为空", 400);
    patch.name = asStr(body.name);
  }
  if (body.placement !== undefined) patch.placement = asStr(body.placement);
  if (body.device !== undefined) {
    if (!["all", "desktop", "mobile"].includes(asStr(body.device))) return fail("VALIDATION", "device 须为 all/desktop/mobile", 400);
    patch.device = asStr(body.device);
  }
  if (body.sizes !== undefined) {
    const sizes = Array.isArray(body.sizes) ? body.sizes.filter((x): x is string => typeof x === "string") : [];
    patch.sizes = JSON.stringify(sizes);
  }
  if (body.active !== undefined) patch.active = asBool(body.active) ? 1 : 0;
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_at = nowIso();
  try {
    await db.prepare(`UPDATE ad_slots SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...Object.values(patch), id).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", "广告位 code 冲突", 409);
    throw e;
  }
  const after = await db.prepare("SELECT * FROM ad_slots WHERE id = ?").bind(id).first<Record<string, unknown>>();
  await audit(db, user, "ad_slot.update", "ad_slots", id, before, after, req);
  revalidateHome();
  return ok(after);
}

/** DELETE /api/admin/ads/slots/[id] — 有活动引用时拒绝删除，提示关联。 */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM ad_slots WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "广告位不存在", 404);
  const n = await db.prepare("SELECT COUNT(*) AS n FROM ad_campaigns WHERE slot_id = ?").bind(id).first<{ n: number }>();
  if ((n?.n ?? 0) > 0) return fail("CONFLICT", `该广告位仍被 ${n?.n} 个广告活动引用，须先删除或迁移这些活动`, 409);
  const c = await db.prepare("SELECT COUNT(*) AS n FROM ad_creatives WHERE slot_id = ?").bind(id).first<{ n: number }>();
  if ((c?.n ?? 0) > 0) return fail("CONFLICT", `该广告位仍有 ${c?.n} 个素材，须先删除这些素材`, 409);
  await db.prepare("DELETE FROM ad_slots WHERE id = ?").bind(id).run();
  await audit(db, user, "ad_slot.delete", "ad_slots", id, before, null, req);
  revalidateHome();
  return ok({ id, deleted: true });
}
