/**
 * GET /api/evaluation/[slug] — 已发布详情全文（只读已发布数据）。
 * ?module=betting|cex|dex（默认 betting）。?locale=10 语种之一（无效/缺省回退 zh-CN），
 * 非中文时 intro / 受限标签 / 受限备注 / 各维 evidence 走 evaluation_translations 译文回退。
 * 草稿 slug 返回 404。
 */
import { NextResponse } from "next/server";
import { getDbOrNull, getPublishedDetail, type ModuleId } from "@/lib/evaluation";
import { normalizeLocale } from "@/lib/i18n";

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
  const locale = normalizeLocale(sp.get("locale"));
  const detail = await getPublishedDetail(db, moduleId, slug, locale);
  if (!detail) {
    return NextResponse.json(
      { ok: false, error: { code: "NOT_FOUND", message: "评测不存在或未发布" } },
      { status: 404 },
    );
  }
  return NextResponse.json({ ok: true, data: detail });
}
