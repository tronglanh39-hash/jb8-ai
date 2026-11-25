import { notFound } from "next/navigation";
import SiteDetail from "@/components/SiteDetail";
import { getSite, SITE_CATEGORIES } from "@/lib/content";
import { asLocale } from "../../layout";

// 趣站详情页（Server Component，force-dynamic：趣站内容从 D1 实时读，
// 后台审核/上下架改动无需重新部署即可同步；未审核通过或不存在则 notFound）。
// 收藏/点赞等交互在 components/SiteDetail.tsx（Client Component）内。

export const dynamic = "force-dynamic";

export default async function SiteDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: rawLocale, slug } = await params;
  const locale = asLocale(rawLocale);

  const site = await getSite(locale, slug);
  if (!site) notFound();
  const categoryName =
    SITE_CATEGORIES.find((c) => c.slug === site.category)?.name ??
    site.category;

  return <SiteDetail site={site} categoryName={categoryName} locale={locale} />;
}
