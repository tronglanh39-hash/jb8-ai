/**
 * SEO 原创检测 — GET /api/admin/seo/originality/[article_id]
 * 按文章聚合历次检测：按 locale 分组最新一次 + 历史列表。
 * 每项含检测行 id（供人工复核）与 details_json 解析后的 details。
 */
import { guard, ok, fail } from "../../../_lib";
import type { SeoRiskLevel } from "@/lib/seo/types";
import { RISK_ORDER, maxRisk } from "@/lib/seo/types";

export const dynamic = "force-dynamic";

interface CheckRow {
  id: string;
  article_id: string;
  locale: string;
  check_type: string;
  score: number;
  risk_level: SeoRiskLevel;
  details_json: string;
  checked_at: string;
  checked_by: string;
  passed: number;
}

interface ReportGroup {
  locale: string;
  checked_at: string;
  overall_risk: SeoRiskLevel;
  passed: number;
  items: Array<{
    id: string;
    check_type: string;
    score: number;
    risk_level: SeoRiskLevel;
    details: Record<string, unknown>;
    checked_by: string;
    passed: number;
  }>;
}

function parseDetails(json: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(json);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function groupRows(rows: CheckRow[]): ReportGroup[] {
  const groups = new Map<string, ReportGroup>();
  for (const row of rows) {
    const key = `${row.locale}\u0000${row.checked_at}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        locale: row.locale,
        checked_at: row.checked_at,
        overall_risk: "low",
        passed: 0,
        items: [],
      };
      groups.set(key, group);
    }
    group.items.push({
      id: row.id,
      check_type: row.check_type,
      score: row.score,
      risk_level: row.risk_level,
      details: parseDetails(row.details_json),
      checked_by: row.checked_by,
      passed: row.passed,
    });
    group.overall_risk = maxRisk(group.overall_risk, row.risk_level);
    if (row.check_type === "competitor_text") {
      const overall = parseDetails(row.details_json).overall_risk;
      if (typeof overall === "string" && overall in RISK_ORDER) {
        group.overall_risk = overall as SeoRiskLevel;
      }
      group.passed = row.passed;
    }
  }
  return [...groups.values()].sort((a, b) => (a.checked_at < b.checked_at ? 1 : -1));
}

export async function GET(_req: Request, ctx: { params: Promise<{ article_id: string }> }) {
  const g = await guard("seo");
  if ("res" in g) return g.res;
  const { article_id } = await ctx.params;
  let rows: CheckRow[];
  try {
    const res = await g.db
      .prepare(
        "SELECT id, article_id, locale, check_type, score, risk_level, details_json, checked_at, checked_by, passed " +
          "FROM seo_originality_checks WHERE article_id = ? ORDER BY checked_at DESC, check_type ASC",
      )
      .bind(article_id)
      .all<CheckRow>();
    rows = res.results;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e ?? "");
    if (/no such table/i.test(msg)) {
      return fail("VALIDATION", "原创检测未就绪：请先应用 migration-061", 400);
    }
    throw e;
  }
  const history = groupRows(rows);
  const latestByLocale: Record<string, ReportGroup> = {};
  for (const group of history) {
    if (!latestByLocale[group.locale]) latestByLocale[group.locale] = group;
  }
  return ok({ article_id, latest: latestByLocale, history, total: history.length });
}
