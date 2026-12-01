import { guard, ok, pageParams, pageResult, asStr } from '../_lib';

export const dynamic = "force-dynamic";

/** GET /api/admin/translations — 翻译任务列表 + 术语表（语言 SEO 页用）。 */
export async function GET(req: Request) {
  const g = await guard("translations");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const status = asStr(sp.get("status"));
  const target = asStr(sp.get("target_locale"));
  const conds: string[] = [];
  const args: unknown[] = [];
  if (status) { conds.push("status = ?"); args.push(status); }
  if (target) { conds.push("target_locale = ?"); args.push(target); }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM translation_jobs ${where}`).bind(...args).first<{ n: number }>();
  const { results: jobs } = await g.db
    .prepare(`SELECT id, entity, entity_id, field, source_locale, target_locale, source_text, translated_text, status, provider, error, created_at, updated_at FROM translation_jobs ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset).all<Record<string, unknown>>();
  const { results: glossary } = await g.db.prepare("SELECT term, protected, note FROM glossary ORDER BY term LIMIT 200").all<Record<string, unknown>>();
  // 概览统计（全量，不随状态/语言筛选）：按状态、按目标语言分组。
  const safeAll = async <T,>(sql: string): Promise<T[]> => {
    try {
      const r = await g.db.prepare(sql).all<T>();
      return r.results;
    } catch {
      return [];
    }
  };
  const stats = {
    byStatus: await safeAll<{ status: string; n: number }>("SELECT status, COUNT(*) AS n FROM translation_jobs GROUP BY status ORDER BY n DESC"),
    byLocale: await safeAll<{ target_locale: string; n: number }>("SELECT target_locale, COUNT(*) AS n FROM translation_jobs GROUP BY target_locale ORDER BY n DESC"),
  };
  return ok({ ...pageResult(jobs, totalRow?.n ?? 0, page, limit), glossary, stats });
}
