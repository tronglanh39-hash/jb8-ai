import {
  guard, ok, fail, parseBody, asStr, asInt, asBool,
  isHttpUrl, isSlug, isUniqueViolation, shiftPlatformSort,
  nowIso, audit, revalidateHome, revalidatePlatformDetail,
  getPlatformAdminRow } from '../../_lib';

export const dynamic = "force-dynamic";

/** GET /api/admin/platforms/[id] — 详情，附带被引用计数（Affiliate 事件、翻译）。 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const row = await getPlatformAdminRow(g.db, id);
  if (!row) return fail("NOT_FOUND", "平台不存在", 404);
  const aff = await g.db.prepare("SELECT COUNT(*) AS n FROM affiliate_events WHERE platform_slug = ?").bind(String(row.slug)).first<{ n: number }>();
  const tr = await g.db.prepare("SELECT COUNT(*) AS n FROM platform_translations WHERE platform_id = ?").bind(id).first<{ n: number }>();
  return ok({ ...row, references: { affiliateEvents: aff?.n ?? 0, translations: tr?.n ?? 0 } });
}

/** PATCH /api/admin/platforms/[id] — 编辑（平台替换 = 改 slug/名称/链接/分类）。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await getPlatformAdminRow(db, id);
  if (!before) return fail("NOT_FOUND", "平台不存在", 404);
  if (before.deleted_at) return fail("VALIDATION", "已删除的平台请先恢复再编辑", 400);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.slug !== undefined) {
    if (!isSlug(asStr(body.slug))) return fail("VALIDATION", "slug 须为小写字母、数字或连字符", 400);
    const dup = await db.prepare("SELECT id FROM platforms WHERE slug = ? AND id != ? AND deleted_at IS NULL").bind(asStr(body.slug), id).first();
    if (dup) return fail("CONFLICT", `slug 已存在：${asStr(body.slug)}`, 409);
    patch.slug = asStr(body.slug);
  }
  if (body.name !== undefined) {
    if (!asStr(body.name)) return fail("VALIDATION", "名称不能为空", 400);
    patch.name = asStr(body.name);
  }
  if (body.category !== undefined) {
    const cat = await db.prepare("SELECT slug FROM platform_categories WHERE slug = ?").bind(asStr(body.category)).first();
    if (!cat) return fail("VALIDATION", `分类不存在：${asStr(body.category)}`, 400);
    patch.category = asStr(body.category);
  }
  for (const f of ["brand_name", "tagline", "description", "logo_source"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]);
  }
  /**
   * Logo（B 组 migration-015；用户定夺：官方为准、二次设计并行，用户提供第三种）：
   * logo_path 须为 http(s) URL 或以 / 开头的站内路径（本站无文件直传、无 R2）；
   * logo_kind 只接受 jb8（二次设计）/ official（官方）/ user（用户提供），
   * 拒绝其他值，不再静默归一；kind=official 或 user 时 logo_source 必填
   * （官方：Brand Kit 页面或资源出处；用户提供：图片来源说明），须如实记录，
   * 不可把二次设计标成官方、不可把用户提供的图标成官方或二次设计。
   * logo_path 变化时把旧地址记入 logo_path_prev 供回滚
   * （旧库无该列时跳过记录，主更新不受影响）。
   */
  if (body.logo_path !== undefined) {
    const v = asStr(body.logo_path);
    if (v && !isHttpUrl(v) && !v.startsWith("/")) return fail("VALIDATION", "Logo 地址须为 http(s) URL 或以 / 开头的站内路径", 400);
    patch.logo_path = v;
    if ("logo_path_prev" in before && v !== String(before.logo_path ?? "")) {
      patch.logo_path_prev = String(before.logo_path ?? "");
    }
  }
  if (body.logo_kind !== undefined) {
    const k = asStr(body.logo_kind);
    if (k !== "jb8" && k !== "official" && k !== "user") return fail("VALIDATION", "logo_kind 须为 jb8（二次设计）、official（官方）或 user（用户提供）", 400);
    patch.logo_kind = k;
  }
  if (body.logo_kind !== undefined || body.logo_source !== undefined) {
    const kind = String(patch.logo_kind ?? before.logo_kind ?? "jb8");
    const source = body.logo_source !== undefined ? asStr(body.logo_source) : String(before.logo_source ?? "");
    if (kind === "official" && !source) return fail("VALIDATION", "官方 Logo 须填写来源（如 Brand Kit 页面或资源出处），不可留空", 400);
    if (kind === "user" && !source) return fail("VALIDATION", "用户提供的 Logo 须填写来源（如用户上传文件说明），不可留空", 400);
  }
  // 成人内容标记（migration-015）：前台 18+ 徽章与成人合规区以此为准；
  // 旧库无该列时跳过（before 里无 is_adult 键），主更新不受影响。
  if (body.is_adult !== undefined && "is_adult" in before) {
    patch.is_adult = asBool(body.is_adult) ? 1 : 0;
  }
  for (const f of ["official_url", "affiliate_url", "backup_url"] as const) {
    if (body[f] !== undefined) {
      if (asStr(body[f]) && !isHttpUrl(asStr(body[f]))) return fail("VALIDATION", `${f} 须为 http(s) URL`, 400);
      // 官方链接可留空（官网未核实的平台，如 ESLive，留空不编造）。
      patch[f] = asStr(body[f]);
    }
  }
  if (body.brand_color !== undefined) {
    if (asStr(body.brand_color) && !/^#[0-9A-Fa-f]{6}$/.test(asStr(body.brand_color))) return fail("VALIDATION", "品牌色须为 #RRGGBB", 400);
    patch.brand_color = asStr(body.brand_color);
  }
  // 品牌色核实标记（F3 C6，migration-029）：1 = 已从官方 Logo 资产核实，
  // 0 = 未核实（暂用值）；旧库无该列时跳过（before 里无键），主更新不受影响。
  if (body.brand_color_verified !== undefined && "brand_color_verified" in before) {
    patch.brand_color_verified = asBool(body.brand_color_verified) ? 1 : 0;
  }
  if (body.featured !== undefined) patch.featured = asBool(body.featured) ? 1 : 0;
  if (body.active !== undefined) patch.active = asBool(body.active) ? 1 : 0;
  // 排序：换分类或改 sort_order 时，先顺移目标分类的冲突项。
  const newCategory = String(patch.category ?? before.category);
  const newSort = body.sort_order !== undefined ? asInt(body.sort_order, 0) : Number(before.sort_order);
  if (body.sort_order !== undefined || body.category !== undefined) {
    if (newSort <= 0) return fail("VALIDATION", "sort_order 须为正整数", 400);
    if (newSort !== Number(before.sort_order) || newCategory !== before.category) {
      await shiftPlatformSort(db, newCategory, newSort, id);
    }
    patch.sort_order = newSort;
  }
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_by = user.id;
  patch.updated_at = nowIso();
  const sets = Object.keys(patch).map((k) => `${k} = ?`).join(", ");
  try {
    await db.prepare(`UPDATE platforms SET ${sets} WHERE id = ?`).bind(...Object.values(patch), id).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", "slug 或排序冲突，请重试", 409);
    throw e;
  }
  const after = await getPlatformAdminRow(db, id);
  await audit(db, user, "platform.update", "platforms", id, before, after, req);
  revalidateHome();
  if (after?.slug) revalidatePlatformDetail(String(after.slug));
  return ok(after);
}

/** DELETE /api/admin/platforms/[id] — 软删除（deleted_at）。 */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT id, slug, name FROM platforms WHERE id = ? AND deleted_at IS NULL").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "平台不存在或已删除", 404);
  await db.prepare("UPDATE platforms SET deleted_at = ?, active = 0, updated_at = ? WHERE id = ?").bind(nowIso(), nowIso(), id).run();
  await audit(db, user, "platform.delete", "platforms", id, before, { deleted_at: nowIso() }, req);
  revalidateHome();
  return ok({ id, deleted: true });
}
