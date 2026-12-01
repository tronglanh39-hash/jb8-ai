/**
 * JB8.ai — SEO 位移事件 API（Lane C）。
 * 对筛选出的目标逐个调 detectMovements，合并按 captured_at 倒序。
 * 依据：设计 §7.7 / §10、SEO_IMPL_SPEC_20261201.md §3.1（Step 4）。
 */
import { detectMovements } from "@/lib/seo/snapshots";
import type { SeoMovement } from "@/lib/seo/types";
import { asStr, guard, ok, pageParams, pageResult } from "../../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard("seo");
  if ("res" in g) return g.res;
  const { db } = g;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const targetId = asStr(sp.get("target_id"));
  const engine = asStr(sp.get("engine"));
  const locale = asStr(sp.get("locale"));
  const keyword = asStr(sp.get("keyword"));

  const where: string[] = [];
  const args: unknown[] = [];
  if (targetId) {
    where.push("id = ?");
    args.push(targetId);
  }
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

  // 扫描上限：避免无筛选时全表逐个查快照拖垮接口。
  const targets = await db
    .prepare(`SELECT id FROM seo_keyword_targets ${whereSql} ORDER BY keyword_text, engine LIMIT 200`)
    .bind(...args)
    .all<{ id: string }>();

  const merged: SeoMovement[] = [];
  for (const t of targets.results) {
    merged.push(...(await detectMovements(db, t.id)));
  }
  merged.sort((a, b) => {
    if (a.captured_at !== b.captured_at) return b.captured_at.localeCompare(a.captured_at);
    if (a.threshold !== b.threshold) return a.threshold - b.threshold;
    return a.keyword_text.localeCompare(b.keyword_text);
  });

  const total = merged.length;
  return ok(pageResult(merged.slice(offset, offset + limit), total, page, limit));
}
