/**
 * SEO 原创检测 — POST /api/admin/seo/originality/[article_id]/review
 * 人工复核：通过/驳回写入 cms_article_reviews（reviewer=user.id），记审计。
 * high/block 只能驳回，不得人工放行；驳回（rejected）须填理由。
 * 注：此路由与同级 [article_id] 共用参数名 article_id（Next.js 要求同一层动态段同名），
 * 但本路由路径段实际传的是检测记录 id（check id），故以 article_id: check_id 别名读取。
 */
import { guard, ok, fail, parseBody, asStr, newId, nowIso, audit } from "../../../../_lib";
import { maxRisk, type SeoRiskLevel } from "@/lib/seo/types";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ article_id: string }> }) {
  const g = await guard("seo", "write");
  if ("res" in g) return g.res;
  const { article_id: check_id } = await ctx.params;
  const { db, user } = g;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const verdict = asStr(body.verdict);
  if (verdict !== "approved" && verdict !== "rejected") {
    return fail("VALIDATION", "verdict 须为 approved/rejected", 400);
  }
  const comment = asStr(body.comment);
  if (verdict === "rejected" && !comment) {
    return fail("VALIDATION", "驳回须填写理由", 400);
  }
  let check: { id: string; article_id: string; locale: string } | null;
  try {
    check = await db
      .prepare("SELECT id, article_id, locale FROM seo_originality_checks WHERE id = ?")
      .bind(check_id)
      .first<{ id: string; article_id: string; locale: string }>();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e ?? "");
    if (/no such table/i.test(msg)) {
      return fail("VALIDATION", "原创检测未就绪：请先应用 migration-061", 400);
    }
    throw e;
  }
  if (!check) return fail("NOT_FOUND", "检测记录不存在", 404);
  // 该文章该语言最新一次检测的总体风险（五项最高者）。
  const { results: latestRows } = await db
    .prepare(
      "SELECT risk_level FROM seo_originality_checks WHERE article_id = ? AND locale = ? AND checked_at = " +
        "(SELECT MAX(checked_at) FROM seo_originality_checks WHERE article_id = ? AND locale = ?)",
    )
    .bind(check.article_id, check.locale, check.article_id, check.locale)
    .all<{ risk_level: SeoRiskLevel }>();
  const overall = latestRows.reduce<SeoRiskLevel>(
    (acc, row) => maxRisk(acc, row.risk_level),
    "low",
  );
  if ((overall === "high" || overall === "block") && verdict === "approved") {
    return fail("VALIDATION", "high/block 只能驳回，不得人工放行", 400);
  }
  const now = nowIso();
  const reviewId = newId("cmsrev");
  await db
    .prepare(
      "INSERT INTO cms_article_reviews (id, article_id, reviewer, verdict, comment, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(reviewId, check.article_id, user.id, verdict, comment, now)
    .run();
  await audit(
    db,
    user,
    `seo.originality_review_${verdict}`,
    "cms_article_reviews",
    reviewId,
    null,
    { article_id: check.article_id, locale: check.locale, check_id, verdict, comment },
    req,
  );
  return ok({ id: reviewId, article_id: check.article_id, verdict, overall_risk: overall });
}
