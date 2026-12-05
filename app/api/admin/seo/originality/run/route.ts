/**
 * SEO 原创检测 — POST /api/admin/seo/originality/run
 * 触发一次检测（guard("seo")，记审计）。
 */
import { guard, ok, fail, parseBody, asStr, audit } from "../../../_lib";
import { runOriginalityCheck } from "@/lib/seo/originality";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const g = await guard("seo", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const articleId = asStr(body.article_id);
  const locale = asStr(body.locale);
  if (!articleId || !locale) return fail("VALIDATION", "article_id 与 locale 为必填", 400);
  try {
    const report = await runOriginalityCheck(g.db, articleId, locale);
    await audit(
      g.db,
      g.user,
      "seo.originality_run",
      "seo_originality_checks",
      articleId,
      null,
      { locale, overall_risk: report.overall_risk, checked_at: report.checked_at },
      req,
    );
    return ok(report);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e ?? "");
    if (/no such table/i.test(msg)) {
      return fail("VALIDATION", "原创检测未就绪：请先应用 migration-061", 400);
    }
    throw e;
  }
}
