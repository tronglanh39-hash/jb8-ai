/**
 * GET /api/ads/report?from=YYYY-MM-DD&to=YYYY-MM-DD&slot=B&campaign=<id>&format=csv
 * 广告报表（管理员，权限 ads）：按活动 / 广告位 / 日期聚合曝光、点击、
 * 独立用户（COUNT DISTINCT ip_hash）、CTR。format=csv 时导出 CSV。
 * 无 D1 绑定时回落内存统计（recordedFrom: "memory"，uniqueUsers 为 0）。
 */
import { NextResponse } from "next/server";
import { apiFail } from "@/lib/api-errors";
import { adReportToCsv, getAdReport } from "@/lib/ads";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/lib/d1";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireAdmin("ads");
  if ("error" in auth) {
    return apiFail(auth.status === 401 ? "UNAUTHENTICATED" : "FORBIDDEN", auth.error, auth.status);
  }
  const url = new URL(request.url);
  const from = url.searchParams.get("from") ?? undefined;
  const to = url.searchParams.get("to") ?? undefined;
  const slot = url.searchParams.get("slot") ?? undefined;
  const campaign = url.searchParams.get("campaign") ?? undefined;
  const format = url.searchParams.get("format") ?? "";
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  if ((from && !dateRe.test(from)) || (to && !dateRe.test(to))) {
    return apiFail("INVALID_DATE_RANGE", "from/to 须为 YYYY-MM-DD", 400);
  }
  if (slot && !["A", "B", "C", "D", "E", "F"].includes(slot)) {
    return apiFail("INVALID_SLOT", "slot 须为 A–F 之一", 400);
  }
  const report = await getAdReport(getDb(), { from, to, slot, campaign });
  if (format === "csv") {
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(adReportToCsv(report), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="ads-report-${stamp}.csv"`,
      },
    });
  }
  return NextResponse.json({ ok: true, filters: { from, to, slot, campaign }, ...report });
}
