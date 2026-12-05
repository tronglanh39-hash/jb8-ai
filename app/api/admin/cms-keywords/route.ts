/**
 * 文章 CMS — 关键词库（keywords）。
 * search_volume_note / difficulty_note 只记定性备注，不编造具体搜索量数字。
 */
import {
  guard, ok, fail, pageParams, pageResult, parseBody, asStr,
  isUniqueViolation, newId, nowIso, audit,
} from "../_lib";
import { getArticleCategorySlugsForValidation } from "@/lib/cms-categories";

export const dynamic = "force-dynamic";

const SELECT = "id, keyword, locale, category, search_volume_note, difficulty_note, status, created_by, created_at, updated_at";
const STATUSES = ["active", "paused", "archived"] as const;

/** GET /api/admin/cms-keywords — ?locale、?category、?status、?q、分页。 */
export async function GET(req: Request) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const conds: string[] = [];
  const args: unknown[] = [];
  for (const [key, param] of [["locale", "locale"], ["category", "category"], ["status", "status"]] as const) {
    const v = asStr(sp.get(param));
    if (v) { conds.push(`${key} = ?`); args.push(v); }
  }
  const q = asStr(sp.get("q"));
  if (q) { conds.push("keyword LIKE ?"); args.push(`%${q}%`); }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM cms_article_keywords ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT ${SELECT} FROM cms_article_keywords ${where} ORDER BY updated_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}

/** POST — 新增关键词（同一语言下 keyword 唯一）。 */
export async function POST(req: Request) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  if (!asStr(body.keyword)) return fail("VALIDATION", "keyword 为必填", 400);
  const status = asStr(body.status) || "active";
  if (!(STATUSES as readonly string[]).includes(status)) {
    return fail("VALIDATION", "status 须为 active/paused/archived", 400);
  }
  const category = asStr(body.category) || "news";
  // 分类允许值读 DB 频道，旧库/无库时回退旧 CMS_CATEGORIES。
  const { db, user } = g;
  const allowedCategories = await getArticleCategorySlugsForValidation(db);
  if (!allowedCategories.includes(category)) {
    return fail("VALIDATION", `category 须为 ${allowedCategories.join("、")}`, 400);
  }
  const id = newId("cmskw");
  const now = nowIso();
  try {
    await db
      .prepare(
        `INSERT INTO cms_article_keywords (id, keyword, locale, category, search_volume_note, difficulty_note, status, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, asStr(body.keyword), asStr(body.locale) || "zh-CN", category, asStr(body.search_volume_note), asStr(body.difficulty_note), status, user.id, now, now)
      .run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", "该语言下关键词已存在", 409);
    throw e;
  }
  await audit(db, user, "cms_keyword.create", "cms_article_keywords", id, null, { keyword: asStr(body.keyword) }, req);
  return ok({ id, keyword: asStr(body.keyword), status, created_at: now }, 201);
}
