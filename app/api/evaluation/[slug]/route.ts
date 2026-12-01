/**
 * GET /api/evaluation/[slug] — 已发布详情全文（只读已发布数据）。
 * ?module=betting|cex|dex（默认 betting）。草稿 slug 返回 404。
 */
import { NextResponse } from "next/server";
import { getDbOrNull, getPublishedDetail, type ModuleId } from "@/lib/evaluation";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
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
    return NextResponse.json(
      { ok: false, error: { code: "NOT_FOUND", message: "评测不存在或未发布" } },
      { status: 404 },
    );
  }
  const detail = await getPublishedDetail(db, moduleId, slug);
  if (!detail) {
    return NextResponse.json(
      { ok: false, error: { code: "NOT_FOUND", message: "评测不存在或未发布" } },
      { status: 404 },
    );
  }
  return NextResponse.json({ ok: true, data: detail });
}
