import { NextResponse } from "next/server";
import { normalizeLocale } from "@/lib/i18n";
import { getDb } from "@/lib/d1";

// 趣社区下架 D-14（2026-12-05，阶段 2）：旧资讯文章页改向至 /articles。
// 按 slug 查统一表 cms_articles → 跳到对应文章页；查不到则跳资讯首页。真实 301。
// 旧目标 /community/official-{id} 是断链（D-09：[id] 页不解析 official- 前缀，落 404），已改向。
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
      if (row) return NextResponse.redirect(new URL(`/${locale}/articles/${slug}`, req.url), 301);
    } catch {
      // D1 不可用或统一表缺失时仍重定向到资讯首页，不 500。
    }
  }
  return NextResponse.redirect(new URL(`/${locale}/articles`, req.url), 301);
}
