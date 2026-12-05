import {
  guard, ok, fail, pageParams, pageResult, parseBody, asStr, asInt, asBool,
  isHttpUrl, isSlug, isUniqueViolation, newId, nowIso, audit,
} from '../_lib';

export const dynamic = "force-dynamic";

const SELECT =
  "id, slug, title, summary, url, category, cover_color, logo_path, views, likes, featured, status, sort_order, source, submitter, review_note, reviewed_by, link_status, link_checked_at, deleted_at, created_at, updated_at";

/** GET /api/admin/fun-sites — 列表：?q、?category、?status、?deleted、分页。 */
export async function GET(req: Request) {
  const g = await guard("fun_sites");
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
  if (q) { conds.push("(title LIKE ? OR slug LIKE ? OR summary LIKE ?)"); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const where = `WHERE ${conds.join(" AND ")}`;
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM fun_sites ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT ${SELECT} FROM fun_sites ${where} ORDER BY sort_order, created_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset).all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}

/** POST /api/admin/fun-sites — 管理员新增趣站（默认 pending，须审核后才公开）。 */
export async function POST(req: Request) {
  const g = await guard("fun_sites", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const slug = asStr(body.slug);
  if (!isSlug(slug)) return fail("VALIDATION", "slug 须为小写字母、数字或连字符", 400);
  if (!asStr(body.title)) return fail("VALIDATION", "标题为必填", 400);
  if (!isHttpUrl(asStr(body.url))) return fail("VALIDATION", "链接须为 http(s) URL", 400);
  if (!asStr(body.category)) return fail("VALIDATION", "分类为必填", 400);
  const { db, user } = g;
  const dup = await db.prepare("SELECT id FROM fun_sites WHERE slug = ? AND deleted_at IS NULL").bind(slug).first();
  if (dup) return fail("CONFLICT", `slug 已存在：${slug}`, 409);
  const id = newId("fun");
  const now = nowIso();
  const row = {
    id, slug, title: asStr(body.title), summary: asStr(body.summary), url: asStr(body.url),
    category: asStr(body.category), cover_color: asStr(body.cover_color) || "#7C5CFF",
    logo_path: asStr(body.logo_path), featured: asBool(body.featured) ? 1 : 0,
    status: "pending", sort_order: asInt(body.sort_order, 0), source: "admin",
  };
  try {
    await db.prepare(
      `INSERT INTO fun_sites (id, slug, title, summary, url, category, cover_color, logo_path, featured, status, sort_order, source, created_by, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(row.id, row.slug, row.title, row.summary, row.url, row.category, row.cover_color, row.logo_path, row.featured, row.status, row.sort_order, row.source, user.id, user.id, now, now).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", `slug 已存在：${slug}`, 409);
    throw e;
  }
  await audit(db, user, "fun_site.create", "fun_sites", id, null, row, req);
  return ok({ ...row, views: 0, likes: 0, created_at: now, updated_at: now }, 201);
}
