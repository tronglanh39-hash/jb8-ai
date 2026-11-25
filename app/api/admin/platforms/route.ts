import {
  guard, ok, fail, pageParams, pageResult, parseBody, asStr, asInt, asBool,
  isHttpUrl, isSlug, isUniqueViolation, shiftPlatformSort, nextPlatformSort,
  newId, nowIso, audit,
} from '../_lib';

export const dynamic = "force-dynamic";

const SELECT =
  "id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, backup_url, brand_color, logo_path, logo_kind, logo_source, featured, sort_order, active, deleted_at, created_at, updated_at";

/** GET /api/admin/platforms — 列表：?q 搜索、?category/?status/?deleted 筛选、分页。 */
export async function GET(req: Request) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const q = asStr(sp.get("q"));
  const category = asStr(sp.get("category"));
  const status = asStr(sp.get("status")); // active | inactive
  const deleted = asStr(sp.get("deleted")); // 1 = 仅看已删除
  const conds: string[] = [];
  const args: unknown[] = [];
  if (deleted === "1") conds.push("deleted_at IS NOT NULL");
  else conds.push("deleted_at IS NULL");
  if (category) { conds.push("category = ?"); args.push(category); }
  if (status === "active") conds.push("active = 1");
  if (status === "inactive") conds.push("active = 0");
  if (q) {
    conds.push("(name LIKE ? OR slug LIKE ? OR tagline LIKE ?)");
    args.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM platforms ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT ${SELECT} FROM platforms ${where} ORDER BY category, sort_order LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}

function validate(body: Record<string, unknown>): string | null {
  if (!isSlug(asStr(body.slug))) return "slug 须为小写字母、数字或连字符";
  if (!asStr(body.name)) return "名称为必填";
  if (!asStr(body.category)) return "分类为必填";
  if (!isHttpUrl(asStr(body.official_url))) return "官方链接须为 http(s) URL";
  if (asStr(body.affiliate_url) && !isHttpUrl(asStr(body.affiliate_url))) return "推广链接须为 http(s) URL";
  if (asStr(body.backup_url) && !isHttpUrl(asStr(body.backup_url))) return "备用链接须为 http(s) URL";
  if (asStr(body.brand_color) && !/^#[0-9A-Fa-f]{6}$/.test(asStr(body.brand_color))) return "品牌色须为 #RRGGBB";
  return null;
}

/** POST /api/admin/platforms — 新增平台（排序冲突自动顺移同分类其他项）。 */
export async function POST(req: Request) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const err = validate(body);
  if (err) return fail("VALIDATION", err, 400);
  const { db, user } = g;
  const category = asStr(body.category);
  const cat = await db.prepare("SELECT slug FROM platform_categories WHERE slug = ?").bind(category).first();
  if (!cat) return fail("VALIDATION", `分类不存在：${category}`, 400);
  const slug = asStr(body.slug);
  const dup = await db.prepare("SELECT id FROM platforms WHERE slug = ? AND deleted_at IS NULL").bind(slug).first();
  if (dup) return fail("CONFLICT", `slug 已存在：${slug}`, 409);
  let sortOrder = asInt(body.sort_order, 0);
  if (sortOrder <= 0) sortOrder = await nextPlatformSort(db, category);
  else await shiftPlatformSort(db, category, sortOrder);
  const id = newId("plat");
  const now = nowIso();
  const row = {
    id, slug, name: asStr(body.name), brand_name: asStr(body.brand_name) || asStr(body.name),
    category, tagline: asStr(body.tagline), description: asStr(body.description),
    official_url: asStr(body.official_url), affiliate_url: asStr(body.affiliate_url),
    backup_url: asStr(body.backup_url), brand_color: asStr(body.brand_color) || "#7C5CFF",
    logo_path: asStr(body.logo_path) || `/platforms/${slug}.svg`,
    logo_kind: asStr(body.logo_kind) === "official" ? "official" : "jb8",
    logo_source: asStr(body.logo_source),
    featured: asBool(body.featured) ? 1 : 0, sort_order: sortOrder,
    active: body.active === undefined ? 1 : asBool(body.active) ? 1 : 0,
  };
  try {
    await db.prepare(
      `INSERT INTO platforms (id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, backup_url, brand_color, logo_path, logo_kind, logo_source, featured, sort_order, active, created_by, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(row.id, row.slug, row.name, row.brand_name, row.category, row.tagline, row.description, row.official_url, row.affiliate_url, row.backup_url, row.brand_color, row.logo_path, row.logo_kind, row.logo_source, row.featured, row.sort_order, row.active, user.id, user.id, now, now).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", "slug 或排序冲突，请重试", 409);
    throw e;
  }
  await audit(db, user, "platform.create", "platforms", id, null, row, req);
  return ok({ ...row, deleted_at: null, created_at: now, updated_at: now }, 201);
}
