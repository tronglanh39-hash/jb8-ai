import {
  guard, ok, fail, pageParams, pageResult, parseBody, asStr,
  isSlug, isUniqueViolation, newId, nowIso, audit,
} from '../_lib';

export const dynamic = "force-dynamic";

const STATUSES = ["draft", "published", "archived"];
const SELECT = "id, slug, title, body, category, cover_color, status, published_at, deleted_at, created_at, updated_at";

/** GET /api/admin/articles — 资讯文章列表：?q、?category、?status、?deleted、分页。 */
export async function GET(req: Request) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const q = asStr(sp.get("q"));
  const category = asStr(sp.get("category"));
  const status = asStr(sp.get("status"));
  const deleted = asStr(sp.get("deleted"));
  const conds: string[] = [deleted === "1" ? "deleted_at IS NOT NULL" : "deleted_at IS NULL"];
  const args: unknown[] = [];
  if (category) { conds.push("category = ?"); args.push(category); }
  if (status) { conds.push("status = ?"); args.push(status); }
  if (q) { conds.push("(title LIKE ? OR slug LIKE ?)"); args.push(`%${q}%`, `%${q}%`); }
  const where = `WHERE ${conds.join(" AND ")}`;
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM articles ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT ${SELECT} FROM articles ${where} ORDER BY updated_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset).all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}

/** POST /api/admin/articles — 新增文章（发布时写 published_at）。 */
export async function POST(req: Request) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const slug = asStr(body.slug);
  if (!isSlug(slug)) return fail("VALIDATION", "slug 须为小写字母、数字或连字符", 400);
  if (!asStr(body.title)) return fail("VALIDATION", "标题为必填", 400);
  const status = asStr(body.status) || "draft";
  if (!STATUSES.includes(status)) return fail("VALIDATION", "status 须为 draft/published/archived", 400);
  const { db, user } = g;
  const dup = await db.prepare("SELECT id FROM articles WHERE slug = ? AND deleted_at IS NULL").bind(slug).first();
  if (dup) return fail("CONFLICT", `slug 已存在：${slug}`, 409);
  const id = newId("art");
  const now = nowIso();
  try {
    await db.prepare(
      `INSERT INTO articles (id, slug, title, body, category, cover_color, status, published_at, created_by, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, slug, asStr(body.title), asStr(body.body), asStr(body.category) || "announcements", asStr(body.cover_color) || "#7C5CFF", status, status === "published" ? now : null, user.id, user.id, now, now).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", `slug 已存在：${slug}`, 409);
    throw e;
  }
  await audit(db, user, "article.create", "articles", id, null, { slug, title: asStr(body.title), status }, req);
  return ok({ id, slug, title: asStr(body.title), status, created_at: now, updated_at: now }, 201);
}
