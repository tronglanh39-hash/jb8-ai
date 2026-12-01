import { NextResponse } from "next/server";
import { normalizeLocale } from "@/lib/i18n";
import { getDb } from "@/lib/d1";

// V3.8 P0-3：旧资讯文章页已并入趣社区（旧文章转为官方置顶帖）。
// 按 slug 查统一表 cms_articles → 跳到对应官方帖；查不到则跳趣社区首页。真实 301。
// 用 Route Handler 发真实 301：page.tsx + permanentRedirect 在流式上下文里
// 只会返回 200 + meta refresh（见 Next 16 文档），不满足“301 跳转”的要求。
export async function GET(
  req: Request,
  { params }: { params: Promise<{ locale: string; slug: string }> },
) {
  const { locale: rawLocale, slug } = await params;
  const locale = normalizeLocale(rawLocale);
  const db = getDb();
  if (db) {
    try {
      const row = await db
        .prepare("SELECT id FROM cms_articles WHERE slug = ? AND status = 'published' AND deleted_at IS NULL")
        .bind(slug)
        .first<{ id: string }>();
      if (row) return NextResponse.redirect(new URL(`/${locale}/community/official-${row.id}`, req.url), 301);
    } catch {
      // D1 不可用或统一表缺失时仍重定向到趣社区首页，不 500。
    }
  }
  return NextResponse.redirect(new URL(`/${locale}/community`, req.url), 301);
}
