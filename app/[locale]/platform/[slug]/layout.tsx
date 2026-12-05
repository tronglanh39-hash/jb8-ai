import { notFound } from "next/navigation";

import { getPlatform } from "@/lib/content";
import { asLocale } from "../../layout";

// 平台详情路由布局（2026-12-02 CoinEx 软 404 修复）：
// app/[locale]/platform/[slug]/loading.tsx 把详情页包进 Suspense 边界，
// 文档响应先以 HTTP 200 流出骨架屏，页内 notFound() 只能把 404 界面
// 经 RSC flight 载荷送达、改不了已发出的状态码（软 404）。
// 本布局在 Suspense 边界之外先查平台是否存在，不存在直接 notFound()，
// 此时仍在首屏渲染阶段，Next 返回真 HTTP 404；已存在时原样渲染
// children，骨架屏行为不受影响。页内 page.tsx 的 notFound() 保留作
// 兜底（布局与页面两次查询之间数据变化时仍能 404）。
export default async function PlatformSlugLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = asLocale(rawLocale);
  const platform = await getPlatform(locale, slug).catch(() => null);
  if (!platform) notFound();
  return <>{children}</>;
}
