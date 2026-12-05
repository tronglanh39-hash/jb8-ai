import { guard, ok, fail, parseBody, asStr, asInt, asBool, isSlug, isUniqueViolation, nowIso, audit } from '../_lib';
import { isValidLocalizedText } from '@/lib/categories';

export const dynamic = "force-dynamic";

/** GET /api/admin/platform-categories — 分类列表（附各分类平台数）。 */
export async function GET() {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const { results } = await g.db
    .prepare(`SELECT c.slug, c.name, c.description, c.sort_order, c.active, c.created_at, c.updated_at,
       (SELECT COUNT(*) FROM platforms p WHERE p.category = c.slug AND p.deleted_at IS NULL) AS platform_count
       FROM platform_categories c ORDER BY c.sort_order`)
    .all<Record<string, unknown>>();
  return ok({ items: results });
}

/** POST /api/admin/platform-categories — 新增分类。 */
export async function POST(req: Request) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const slug = asStr(body.slug);
  if (!isSlug(slug)) return fail("VALIDATION", "slug 须为小写字母、数字或连字符", 400);
  // F1（N03）：名称不得为空；九语言 JSON 对象须至少含一个非空语言值。
  if (!isValidLocalizedText(body.name)) return fail("VALIDATION", "名称为必填（九语言名至少填一种语言）", 400);
  const { db, user } = g;
  const sortOrder = body.sort_order !== undefined ? asInt(body.sort_order, 0) : ((await db.prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM platform_categories").first<{ m: number }>())?.m ?? 0) + 1;
  try {
    await db.prepare("INSERT INTO platform_categories (slug, name, description, sort_order, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(slug, asStr(body.name), asStr(body.description), sortOrder, asBool(body.active, true) ? 1 : 0, nowIso(), nowIso()).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", `分类 slug 已存在：${slug}`, 409);
    throw e;
  }
  await audit(db, user, "platform_category.create", "platform_categories", slug, null, { slug, name: asStr(body.name) }, req);
  return ok({ slug, name: asStr(body.name), description: asStr(body.description), sort_order: sortOrder, active: 1 }, 201);
}
