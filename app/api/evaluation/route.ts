/**
 * GET /api/evaluation — 已发布排行榜（只读已发布数据）。
 * ?module=betting|cex|dex（默认 betting）；?sort=composite|dim:<key>|fundRef；
 * ?grade=A|…；?fundRisk=中低|…；?q=品牌名搜索；分页 PAGE_SIZE=10（冻结契约），
 * total 为 D1 真实计数（已知），hasMore 由总数比较得出。
 * 未发布模块返回空列表 + status: "pending"。迁移未应用时同样返回空态，不 500。
 */
import { NextResponse } from "next/server";
import {
  getDbOrNull,
  getEvaluationModule,
  listPublishedRanking,
  type ModuleId,
} from "@/lib/evaluation";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 10;

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const moduleId = (sp.get("module") ?? "betting") as ModuleId;
  if (moduleId !== "betting" && moduleId !== "cex" && moduleId !== "dex") {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION", message: "module 须为 betting / cex / dex" } },
      { status: 400 },
    );
  }
  const db = getDbOrNull();
  if (!db) {
    return NextResponse.json({
      ok: true,
      data: { items: [], total: 0, page: 1, limit: PAGE_SIZE, pages: 1, hasMore: false, module: moduleId, status: "pending", dimensions: [], gradeScale: [] },
    });
  }
  const moduleDef = await getEvaluationModule(db, moduleId);
  const rows = await listPublishedRanking(db, moduleId);
  const sort = sp.get("sort") ?? "composite";
  const grade = sp.get("grade") ?? "";
  const fundRisk = sp.get("fundRisk") ?? "";
  const q = (sp.get("q") ?? "").trim().toLowerCase();

  let items = rows;
  if (grade) items = items.filter((r) => r.grade === grade);
  if (fundRisk) items = items.filter((r) => r.fundRisk === fundRisk);
  if (q) items = items.filter((r) => r.name.toLowerCase().includes(q) || r.slug.includes(q));

  if (sort === "fundRef") {
    items = [...items].sort(
      (a, b) => (b.fundRefScore ?? -1) - (a.fundRefScore ?? -1) || b.composite - a.composite,
    );
  } else if (sort.startsWith("dim:")) {
    const key = sort.slice(4);
    const dimKeys = new Set((moduleDef?.dimensions ?? []).map((d) => d.key));
    if (dimKeys.has(key)) {
      const { results } = await db
        .prepare("SELECT platform_slug, score FROM evaluation_scores WHERE module = ? AND dimension_key = ?")
        .bind(moduleId, key)
        .all<{ platform_slug: string; score: number }>();
      const bySlug = new Map(results.map((r) => [r.platform_slug, Number(r.score)]));
      items = [...items].sort(
        (a, b) => (bySlug.get(b.slug) ?? -1) - (bySlug.get(a.slug) ?? -1) || b.composite - a.composite,
      );
    }
  } else {
    items = [...items].sort((a, b) => b.composite - a.composite);
  }

  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit") ?? PAGE_SIZE) || PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number(sp.get("page") ?? "1") || 1));
  const pageItems = items.slice((page - 1) * limit, page * limit);
  return NextResponse.json({
    ok: true,
    data: {
      items: pageItems,
      total,
      page,
      limit,
      pages,
      hasMore: page < pages,
      module: moduleId,
      status: total > 0 ? "active" : "pending",
      dimensions: moduleDef?.dimensions ?? [],
      gradeScale: moduleDef?.gradeScale ?? [],
    },
  });
}
