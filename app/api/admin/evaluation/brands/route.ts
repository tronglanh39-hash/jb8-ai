/**
 * GET /api/admin/evaluation/brands — 品牌列表（某模块全部品牌，含草稿）。
 * ?module=betting（默认）| ?grade=A|… | ?status=draft|published。
 * BitStarz / Kings.game 显示“待上架（草稿）”（platforms 表无该 slug）。
 */
import { guard, ok, fail, asStr } from "../../_lib";
import { getEvaluationModule, type ModuleId } from "@/lib/evaluation";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard();
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const moduleId = (asStr(sp.get("module")) || "betting") as ModuleId;
  if (moduleId !== "betting" && moduleId !== "cex" && moduleId !== "dex") {
    return fail("VALIDATION", "module 须为 betting / cex / dex", 400);
  }
  const moduleDef = await getEvaluationModule(g.db, moduleId);
  if (!moduleDef) return fail("NOT_FOUND", "模块不存在（迁移 063 未应用）", 404);
  const grade = asStr(sp.get("grade"));
  const status = asStr(sp.get("status"));
  const conds = ["m.module = ?"];
  const args: unknown[] = [moduleId];
  if (grade) {
    conds.push("m.grade = ?");
    args.push(grade);
  }
  if (status === "draft" || status === "published") {
    conds.push("m.status = ?");
    args.push(status);
  }
  const { results } = await g.db
    .prepare(
      `SELECT m.platform_slug AS slug, m.composite AS composite, m.grade AS grade,
        m.fund_risk AS fund_risk, m.fund_ref_score AS fund_ref_score,
        m.market_share AS market_share, m.status AS status, m.review_date AS review_date,
        m.published_version AS published_version, m.published_at AS published_at,
        p.name AS platform_name, p.slug AS platform_slug
       FROM evaluation_meta m
       LEFT JOIN platforms p ON p.slug = m.platform_slug
       WHERE ${conds.join(" AND ")}
       ORDER BY m.composite DESC`,
    )
    .bind(...args)
    .all<Record<string, unknown>>();
  const items = results.map((r) => ({
    slug: r.slug as string,
    name: (r.platform_name as string | null) ?? (r.slug as string),
    onSite: r.platform_slug !== null,
    composite: r.composite === null ? null : Number(r.composite),
    grade: (r.grade as string | null) ?? null,
    fundRisk: (r.fund_risk as string | null) ?? null,
    fundRefScore: r.fund_ref_score === null ? null : Number(r.fund_ref_score),
    marketShare: (r.market_share as string | null) ?? null,
    status: r.status as string,
    reviewDate: r.review_date as string,
    publishedVersion: Number(r.published_version ?? 0),
    publishedAt: (r.published_at as string | null) ?? null,
  }));
  return ok({ items, module: moduleId, dimensions: moduleDef.dimensions });
}
