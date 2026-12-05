import { guard, ok, fail, parseBody, asStr, asInt, asBool, isHttpUrl, nowIso, audit, revalidateHome} from '../../_lib';

export const dynamic = "force-dynamic";

/** PATCH /api/admin/communities/[slug] — 编辑社区入口（链接/启用/排序/图标）。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const g = await guard("communities", "write");
  if ("res" in g) return g.res;
  const { slug } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM communities WHERE slug = ?").bind(slug).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "社区不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.name !== undefined) {
    if (!asStr(body.name)) return fail("VALIDATION", "名称不能为空", 400);
    patch.name = asStr(body.name);
  }
  if (body.url !== undefined) {
    const url = asStr(body.url);
    if (url && !isHttpUrl(url)) return fail("VALIDATION", "链接须为 http(s) URL，留空表示未配置", 400);
    patch.url = url || null;
  }
  if (body.enabled !== undefined) patch.enabled = asBool(body.enabled) ? 1 : 0;
  if (body.sort_order !== undefined) patch.sort_order = asInt(body.sort_order, 0);
  if (body.icon !== undefined) patch.icon = asStr(body.icon);
  if (body.note !== undefined) patch.note = asStr(body.note);
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  if (patch.enabled === 1 && (patch.url ?? before.url) == null) {
    return fail("VALIDATION", "启用前须先配置官方社区链接", 400);
  }
  patch.updated_at = nowIso();
  await db.prepare(`UPDATE communities SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE slug = ?`).bind(...Object.values(patch), slug).run();
  const after = await db.prepare("SELECT * FROM communities WHERE slug = ?").bind(slug).first<Record<string, unknown>>();
  await audit(db, user, "community.update", "communities", slug, before, after, req);
  revalidateHome();
  return ok(after);
}
