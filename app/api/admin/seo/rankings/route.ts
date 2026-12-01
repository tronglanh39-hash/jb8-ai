/**
 * JB8.ai — SEO 排名总表 API（Lane C）。
 * 每目标最新 last_position + 最近快照时间；缺数据返回 null，不编造 0。
 * 依据：设计 §7.7、SEO_IMPL_SPEC_20261201.md §3.1（Step 4）。
 */
import { asStr, guard, ok, pageParams, pageResult } from "../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard("seo");
  if ("res" in g) return g.res;
  const { db } = g;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const engine = asStr(sp.get("engine"));
  const locale = asStr(sp.get("locale"));
  const keyword = asStr(sp.get("keyword"));

  const where: string[] = [];
  const args: unknown[] = [];
  if (engine) {
    where.push("engine = ?");
    args.push(engine);
  }
  if (locale) {
    where.push("locale = ?");
    args.push(locale);
  }
  if (keyword) {
    where.push("keyword_text LIKE ?");
    args.push(`%${keyword}%`);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const totalRow = await db
    .prepare(`SELECT COUNT(*) AS c FROM seo_keyword_targets ${whereSql}`)
    .bind(...args)
    .first<{ c: number }>();
  const rows = await db
    .prepare(
      `SELECT id, keyword_id, keyword_text, engine, country, locale, device, depth, frequency, provider_id, enabled, engine_support_note, last_checked_at, last_position FROM seo_keyword_targets ${whereSql} ORDER BY keyword_text, engine LIMIT ? OFFSET ?`,
    )
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();

  // 分引擎统计（按筛选后的全部目标聚合，不只当前页）：
  // 平均排名只对有 last_position 的目标算；无数据返回 null，不编造 0。
  const all = await db
    .prepare(`SELECT engine, last_position FROM seo_keyword_targets ${whereSql}`)
    .bind(...args)
    .all<{ engine: string; last_position: number | null }>();
  const byEngineMap = new Map<string, { engine: string; targets: number; ranked: number; top10: number; positionSum: number }>();
  for (const r of all.results) {
    const e = byEngineMap.get(r.engine) ?? { engine: r.engine, targets: 0, ranked: 0, top10: 0, positionSum: 0 };
    e.targets += 1;
    if (r.last_position !== null && r.last_position !== undefined) {
      e.ranked += 1;
      e.positionSum += r.last_position;
      if (r.last_position <= 10) e.top10 += 1;
    }
    byEngineMap.set(r.engine, e);
  }
  const stats = {
    by_engine: [...byEngineMap.values()]
      .map((e) => ({
        engine: e.engine,
        targets: e.targets,
        ranked: e.ranked,
        top10: e.top10,
        top10_share: e.ranked > 0 ? Math.round((e.top10 / e.ranked) * 1000) / 10 : null,
        avg_position: e.ranked > 0 ? Math.round((e.positionSum / e.ranked) * 10) / 10 : null,
      }))
      .sort((a, b) => a.engine.localeCompare(b.engine)),
  };

  return ok({ ...pageResult(rows.results, totalRow?.c ?? 0, page, limit), stats });
}
