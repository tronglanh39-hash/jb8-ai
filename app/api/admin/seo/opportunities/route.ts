/**
 * GET /api/admin/seo/opportunities — 机会列表（按评分倒序 + gap_type/status 筛选）。
 */
import { guard, ok, pageParams, pageResult, asStr } from "../../_lib";

export const dynamic = "force-dynamic";

const SELECT =
  "id, keyword_target_id, gap_type, title, outline_json, score, status, topic_id, created_from, created_at, updated_at";
const GAP_TYPES = ["unanswered_question", "missing_data", "missing_regional_guide", "incomplete_review"] as const;
const STATUSES = ["new", "adopted", "dropped"] as const;

export async function GET(req: Request) {
  const g = await guard("seo");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const conds: string[] = [];
  const args: unknown[] = [];
  const gapType = asStr(sp.get("gap_type"));
  if (gapType && (GAP_TYPES as readonly string[]).includes(gapType)) {
    conds.push("gap_type = ?");
    args.push(gapType);
  }
  const status = asStr(sp.get("status"));
  if (status && (STATUSES as readonly string[]).includes(status)) {
    conds.push("status = ?");
    args.push(status);
  }
  const q = asStr(sp.get("q"));
  if (q) {
    conds.push("title LIKE ?");
    args.push(`%${q}%`);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db
    .prepare(`SELECT COUNT(*) AS n FROM seo_opportunities ${where}`)
    .bind(...args)
    .first<{ n: number }>();
  const { results } = await g.db
    .prepare(
      `SELECT ${SELECT} FROM seo_opportunities ${where} ORDER BY score DESC, created_at DESC LIMIT ? OFFSET ?`,
    )
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}
