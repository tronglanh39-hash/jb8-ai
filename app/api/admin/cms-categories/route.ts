/**
 * 资讯频道管理 API（2026-12-02，migration-077）。
 * GET /api/admin/cms-categories — 频道列表（十语种名称 + 使用计数）。
 * POST /api/admin/cms-categories — 新建频道（slug 唯一；名称至少填英文，英文为回退语言）。
 * 权限：articles（与文章管理同一权限，operator 可用）。
 * 表未应用（077 未部署）时返回 CATEGORY_TABLE_MISSING 明确提示，而不是裸 500。
 */
import {
  asBool,
  asInt,
  asStr,
  audit,
  fail,
  guard,
  nowIso,
  ok,
  parseBody,
} from "../_lib";
import {
  isCategorySlug,
  listCategoriesAdmin,
  parseCategoryLabels,
  type ArticleChannel,
} from "@/lib/cms-categories";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  try {
    const items = await listCategoriesAdmin(g.db);
    return ok({ items });
  } catch {
    // 077 未应用时表不存在：给明确提示而不是裸 500。
    return fail("CATEGORY_TABLE_MISSING", "频道表尚未建立，请先应用 database/migration-077-cms-categories-20261202.sql", 500);
  }
}

export async function POST(req: Request) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const { db, user } = g;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const slug = asStr(body.slug);
  if (!isCategorySlug(slug)) {
    return fail("VALIDATION", "slug 须为小写字母、数字或连字符（如 crypto-casino）", 400);
  }
  const { labels, error } = parseCategoryLabels(body.labels);
  if (error) return fail("VALIDATION", error, 400);
  const dup = await db.prepare("SELECT slug FROM cms_categories WHERE slug = ?").bind(slug).first();
  if (dup) return fail("CONFLICT", `频道已存在：${slug}`, 409);
  const sortOrder = asInt(body.sort_order, 0);
  const isActive = body.is_active === undefined ? true : asBool(body.is_active, true);
  const isPublic = body.is_public === undefined ? true : asBool(body.is_public, true);
  const now = nowIso();
  try {
    await db
      .prepare(
        "INSERT INTO cms_categories (slug, labels_json, sort_order, is_active, is_public, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(slug, JSON.stringify(labels), sortOrder, isActive ? 1 : 0, isPublic ? 1 : 0, now, now)
      .run();
  } catch {
    return fail("CONFLICT", `频道已存在：${slug}`, 409);
  }
  const created: ArticleChannel | null =
    (await listCategoriesAdmin(db)).find((c) => c.slug === slug) ?? null;
  await audit(db, user, "cms_category.create", "cms_categories", slug, null, created, req);
  return ok(created, 201);
}
