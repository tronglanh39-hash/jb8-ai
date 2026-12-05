/**
 * JB8.ai — SEO 竞品情报：关键词目标行（列表 / 生成）。
 * GET 列表（engine/locale/enabled/keyword 筛选 + 分页）；POST 生成目标行。
 * 写操作一律 guard("seo") + 记审计。
 */
import {
  guard, ok, fail, pageParams, pageResult, parseBody, asStr, audit, nowIso,
} from "../../_lib";
import { generateTargets } from "@/lib/seo/targets";

export const dynamic = "force-dynamic";

const SELECT =
  "id, keyword_id, keyword_text, engine, country, locale, device, depth, frequency, provider_id, fallback_provider_id, enabled, engine_support_note, last_checked_at, last_position, created_at, updated_at";

/** GET /api/admin/seo/keyword-targets — ?engine、?locale、?enabled、?keyword、分页。 */
export async function GET(req: Request) {
  const g = await guard("seo");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const conds: string[] = [];
  const args: unknown[] = [];
  for (const key of ["engine", "locale"] as const) {
    const v = asStr(sp.get(key));
    if (v) {
      conds.push(`${key} = ?`);
      args.push(v);
    }
  }
  const enabled = asStr(sp.get("enabled"));
  if (enabled === "0" || enabled === "1") {
    conds.push("enabled = ?");
    args.push(Number(enabled));
  }
  const keyword = asStr(sp.get("keyword"));
  if (keyword) {
    conds.push("keyword_text LIKE ?");
    args.push(`%${keyword}%`);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db
    .prepare(`SELECT COUNT(*) AS n FROM seo_keyword_targets ${where}`)
    .bind(...args)
    .first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT ${SELECT} FROM seo_keyword_targets ${where} ORDER BY locale, engine, keyword_text LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}

/**
 * POST /api/admin/seo/keyword-targets — 生成目标行。
 * body { keyword_id? }：无则全量生成（全部 status='active' 的关键词），
 * 有则只生成该关键词的目标行。返回 { created, skipped }。
 */
export async function POST(req: Request) {
  const g = await guard("seo", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const { db, user } = g;
  const keywordId = asStr(body.keyword_id);
  if (keywordId) {
    const kw = await db
      .prepare("SELECT id, status FROM cms_article_keywords WHERE id = ?")
      .bind(keywordId)
      .first<{ id: string; status: string }>();
    if (!kw) return fail("NOT_FOUND", "关键词不存在", 404);
    if (kw.status !== "active") return fail("VALIDATION", "仅为 active 状态的关键词生成目标", 400);
  }
  const result = await generateTargets(db, keywordId ? { keywordId } : undefined);
  await audit(
    db,
    user,
    "seo.keyword_targets.generate",
    "seo_keyword_targets",
    keywordId || "all",
    null,
    { created: result.created, skipped: result.skipped, at: nowIso() },
    req,
  );
  return ok(result);
}
