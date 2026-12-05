import {
  guard, ok, fail, pageParams, pageResult, parseBody, asStr, asInt, asBool,
  isHttpUrl, isSlug, isUniqueViolation, shiftPlatformSort, nextPlatformSort,
  newId, nowIso, audit, revalidateHome} from '../_lib';
import { applyPlatformDisplayOverrides } from "../../_lib/display-overrides";

export const dynamic = "force-dynamic";

const SELECT =
  "id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, backup_url, brand_color, brand_color_verified, logo_path, logo_kind, logo_source, is_adult, featured, sort_order, active, deleted_at, created_at, updated_at";
const SELECT_NO_COLOR = SELECT.replace(", brand_color_verified", "");
const SELECT_LEGACY = SELECT_NO_COLOR.replace(", is_adult", "");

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
  // 旧库（未应用 migration-015/029）无 is_adult / brand_color_verified 列时逐级回退。
  let results: Record<string, unknown>[];
  try {
    ({ results } = await g.db
      .prepare(`SELECT ${SELECT} FROM platforms ${where} ORDER BY category, sort_order LIMIT ? OFFSET ?`)
      .bind(...args, limit, offset)
      .all<Record<string, unknown>>());
  } catch {
    try {
      ({ results } = await g.db
        .prepare(`SELECT ${SELECT_NO_COLOR} FROM platforms ${where} ORDER BY category, sort_order LIMIT ? OFFSET ?`)
        .bind(...args, limit, offset)
        .all<Record<string, unknown>>());
    } catch {
      ({ results } = await g.db
        .prepare(`SELECT ${SELECT_LEGACY} FROM platforms ${where} ORDER BY category, sort_order LIMIT ? OFFSET ?`)
        .bind(...args, limit, offset)
        .all<Record<string, unknown>>());
    }
  }
  // 后台列表与前台一致：手动锁定值优先显示，并带 manualCounts 标记。
  await applyPlatformDisplayOverrides(g.db, results);
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}

function validate(body: Record<string, unknown>): string | null {
  if (!isSlug(asStr(body.slug))) return "slug 须为小写字母、数字或连字符";
  if (!asStr(body.name)) return "名称为必填";
  if (!asStr(body.category)) return "分类为必填";
  // 官方链接可留空（官网未核实的平台，如 ESLive，留空不编造）；填了须为 http(s) URL。
  if (asStr(body.official_url) && !isHttpUrl(asStr(body.official_url))) return "官方链接须为 http(s) URL";
  if (asStr(body.affiliate_url) && !isHttpUrl(asStr(body.affiliate_url))) return "推广链接须为 http(s) URL";
  if (asStr(body.backup_url) && !isHttpUrl(asStr(body.backup_url))) return "备用链接须为 http(s) URL";
  if (asStr(body.brand_color) && !/^#[0-9A-Fa-f]{6}$/.test(asStr(body.brand_color))) return "品牌色须为 #RRGGBB";
  // Logo（B 组 migration-015；用户定夺：官方为准、二次设计并行，用户提供第三种）：
  // 地址须为 http(s) URL 或站内路径；kind 接受 jb8/official/user；官方与用户提供
  // 均须填来源（官方：Brand Kit 页面或资源出处；用户提供：图片来源说明），不可留空。
  if (asStr(body.logo_path) && !isHttpUrl(asStr(body.logo_path)) && !asStr(body.logo_path).startsWith("/")) return "Logo 地址须为 http(s) URL 或以 / 开头的站内路径";
  if (body.logo_kind !== undefined && asStr(body.logo_kind) !== "jb8" && asStr(body.logo_kind) !== "official" && asStr(body.logo_kind) !== "user") return "logo_kind 须为 jb8（二次设计）、official（官方）或 user（用户提供）";
  if (asStr(body.logo_kind) === "official" && !asStr(body.logo_source)) return "官方 Logo 须填写来源（如 Brand Kit 页面或资源出处），不可留空";
  if (asStr(body.logo_kind) === "user" && !asStr(body.logo_source)) return "用户提供的 Logo 须填写来源（如用户上传文件说明），不可留空";
  return null;
}

/** POST /api/admin/platforms — 新增平台（排序冲突自动顺移同分类其他项）。 */
export async function POST(req: Request) {
  const g = await guard("platforms", "write");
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
  const logoKind = asStr(body.logo_kind);
  const row = {
    id, slug, name: asStr(body.name), brand_name: asStr(body.brand_name) || asStr(body.name),
    category, tagline: asStr(body.tagline), description: asStr(body.description),
    official_url: asStr(body.official_url), affiliate_url: asStr(body.affiliate_url),
    backup_url: asStr(body.backup_url), brand_color: asStr(body.brand_color) || "#7C5CFF",
    logo_path: asStr(body.logo_path) || `/platforms/${slug}.svg`,
    logo_kind: logoKind === "official" || logoKind === "user" ? logoKind : "jb8",
    logo_source: asStr(body.logo_source),
    // migration-015：成人内容标记（前台 18+ 徽章与成人合规区以此为准）。
    is_adult: asBool(body.is_adult) ? 1 : 0,
    featured: asBool(body.featured) ? 1 : 0, sort_order: sortOrder,
    active: body.active === undefined ? 1 : asBool(body.active) ? 1 : 0,
  };
  const insert = async (withAdult: boolean) => {
    const cols = withAdult
      ? "id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, backup_url, brand_color, logo_path, logo_kind, logo_source, is_adult, featured, sort_order, active, created_by, updated_by, created_at, updated_at"
      : "id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, backup_url, brand_color, logo_path, logo_kind, logo_source, featured, sort_order, active, created_by, updated_by, created_at, updated_at";
    const vals = withAdult
      ? [row.id, row.slug, row.name, row.brand_name, row.category, row.tagline, row.description, row.official_url, row.affiliate_url, row.backup_url, row.brand_color, row.logo_path, row.logo_kind, row.logo_source, row.is_adult, row.featured, row.sort_order, row.active, user.id, user.id, now, now]
      : [row.id, row.slug, row.name, row.brand_name, row.category, row.tagline, row.description, row.official_url, row.affiliate_url, row.backup_url, row.brand_color, row.logo_path, row.logo_kind, row.logo_source, row.featured, row.sort_order, row.active, user.id, user.id, now, now];
    const marks = vals.map(() => "?").join(", ");
    await db.prepare(`INSERT INTO platforms (${cols}) VALUES (${marks})`).bind(...vals).run();
  };
  try {
    await insert(true);
  } catch (e) {
    // 旧库（未应用 migration-015）无 is_adult 列时退化为不带该列的新增（默认 0）。
    // 两种 SQLite 报错口径都要认：D1 说 "no such column"，本地 node:sqlite 说
    // "table platforms has no column named is_adult"。
    if (e instanceof Error && /no such column|has no column named/i.test(e.message) && /is_adult/i.test(e.message)) {
      try {
        await insert(false);
      } catch (e2) {
        if (isUniqueViolation(e2)) return fail("CONFLICT", "slug 或排序冲突，请重试", 409);
        throw e2;
      }
    } else {
      if (isUniqueViolation(e)) return fail("CONFLICT", "slug 或排序冲突，请重试", 409);
      throw e;
    }
  }
  await audit(db, user, "platform.create", "platforms", id, null, row, req);
  revalidateHome();
  return ok({ ...row, deleted_at: null, created_at: now, updated_at: now }, 201);
}
