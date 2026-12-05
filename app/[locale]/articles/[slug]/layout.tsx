import { notFound } from "next/navigation";

import { getDb } from "@/lib/d1";
import { getPublishedCmsArticleBySlug } from "@/lib/cms-store";
import { TOP5_SLUG } from "@/lib/top5-casinos";
import { asLocale } from "../../layout";

// 文章详情路由布局（2026-12-03 文章软 404 修复）：
// 原先 app/[locale]/articles/loading.tsx 把详情页包进 Suspense 边界，
// 文档响应先以 HTTP 200 流出骨架屏，页内 notFound() 只能把 404 界面
// 经 RSC flight 载荷送达、改不了已发出的状态码（软 404；上线验收发现
// /zh-CN/articles/top5-casinos-2026 返回 200 + “Page not found”）。
// 按 Next 文档，父级 loading.js 会把嵌套的 layout.js 也包进 Suspense，
// 因此只在 [slug] 加 layout 是不够的——本次同时删掉了
// app/[locale]/articles/loading.tsx，列表骨架改由列表页内的
// <Suspense> 提供（见 app/[locale]/articles/page.tsx）。
// 此后 [slug] 路由上不再有任何 loading 边界：本布局在流式输出开始
// 之前先查文章是否存在，不存在直接 notFound()，Next 返回真 HTTP 404；
// 已存在时原样渲染 children。页内 page.tsx 的 notFound() 保留作
// 兜底（布局与页面两次查询之间数据变化时仍能 404）。
// 判定口径与 page.tsx 逐项一致：通用分支只认已发布文章行；专题页
// TOP5_SLUG 在生产环境还要求有已发布翻译（无翻译时 page.tsx 也 404），
// 非生产环境用 mock 兜底渲染、布局不拦截；已发布但无任何语言翻译的
// 通用文章仍按 page.tsx 渲染“内容待发布”占位，布局不拦截。
const ALLOW_TOP5_MOCK = process.env.NODE_ENV !== "production";

export default async function ArticleSlugLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = asLocale(rawLocale);
  const db = getDb();
  const found = db ? await getPublishedCmsArticleBySlug(db, slug, locale).catch(() => null) : null;
  if (slug === TOP5_SLUG) {
    if (!ALLOW_TOP5_MOCK && !found?.translation) notFound();
  } else if (!found) {
    notFound();
  }
  return <>{children}</>;
}
