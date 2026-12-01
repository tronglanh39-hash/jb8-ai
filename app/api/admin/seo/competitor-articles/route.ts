/**
 * JB8.ai — SEO 竞品文章列表 API（Lane C）。
 * GET 文章列表（domain_id / keyword / topic 筛选）。依据：设计 §7.4。
 * 只含结构化字段，不存、不返整页正文。
 */
import { asStr, guard, ok, pageParams, pageResult } from "../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard("seo");
  if ("res" in g) return g.res;
  const { db } = g;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const domainId = asStr(sp.get("domain_id"));
  const keyword = asStr(sp.get("keyword"));
  const topic = asStr(sp.get("topic"));

  const where: string[] = [];
  const args: unknown[] = [];
  if (domainId) {
    where.push("a.domain_id = ?");
    args.push(domainId);
  }
  if (keyword) {
    where.push("a.first_seen_keyword LIKE ?");
    args.push(`%${keyword}%`);
  }
  if (topic) {
    where.push("a.topics_json LIKE ?");
    args.push(`%${topic}%`);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const totalRow = await db
    .prepare(`SELECT COUNT(*) AS c FROM seo_competitor_articles a ${whereSql}`)
    .bind(...args)
    .first<{ c: number }>();
  const rows = await db
    .prepare(
      `SELECT a.id, a.domain_id, d.domain, a.url, a.title, a.description, a.word_count, a.first_seen_keyword, a.fetched_at, a.content_hash, a.created_at FROM seo_competitor_articles a LEFT JOIN seo_competitor_domains d ON d.id = a.domain_id ${whereSql} ORDER BY a.fetched_at DESC, a.created_at DESC LIMIT ? OFFSET ?`,
    )
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  return ok(pageResult(rows.results, totalRow?.c ?? 0, page, limit));
}
