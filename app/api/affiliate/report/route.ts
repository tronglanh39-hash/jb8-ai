/**
 * GET /api/affiliate/report?from=YYYY-MM-DD&to=YYYY-MM-DD&platform=<slug>&source=<utm_source>&format=csv
 * Affiliate 报表（管理员，权限 affiliate）：按平台 / 来源 / 日期聚合
 * 点击、注册、转化与各佣金状态（pending/confirmed/settled/rejected）。
 * 点击绝不被当作注册/收入：注册与转化只在合作方回传后才有数。
 * format=csv 时导出 CSV。
 */
import { NextResponse } from "next/server";
import { apiFail } from "@/lib/api-errors";
import { affiliateReportToCsv, getAffiliateReport } from "@/lib/affiliate";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin("affiliate");
  if ("error" in auth) {
    return apiFail(auth.status === 401 ? "UNAUTHENTICATED" : "FORBIDDEN", auth.error, auth.status);
  }
  const url = new URL(request.url);
  const from = url.searchParams.get("from") ?? undefined;
  const to = url.searchParams.get("to") ?? undefined;
  const platform = url.searchParams.get("platform") ?? undefined;
  const source = url.searchParams.get("source") ?? undefined;
  const format = url.searchParams.get("format") ?? "";
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  if ((from && !dateRe.test(from)) || (to && !dateRe.test(to))) {
    return apiFail("INVALID_DATE_RANGE", "from/to 须为 YYYY-MM-DD", 400);
  }
  const report = await getAffiliateReport(auth.db, { from, to, platform, source });
  if (format === "csv") {
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(affiliateReportToCsv(report), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="affiliate-report-${stamp}.csv"`,
      },
    });
  }
  return NextResponse.json({ ok: true, filters: { from, to, platform, source }, ...report });
}
