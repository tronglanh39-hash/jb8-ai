/** 发帖页：未登录提示登录；已登录显示发帖表单。 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/d1";
import { getDictionary } from "@/lib/i18n";
import { getSiteTexts } from "@/lib/site-config";
import { getPostableCommunityCategories, isCommunityLocale } from "@/lib/community";
import { getSessionUser } from "@/lib/user-auth";
import { asLocale } from "../../layout";
import PostForm from "../_components/PostForm";
import { buildCommunityLabels } from "../_components/errorText";
import { pageSeo, seoDict } from "@/lib/seo";

export const dynamic = "force-dynamic";

/** 发帖页元数据（P0-1）：不参与索引；趣社区仅中英文，标题取双语（与页内一致）。 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  const dict = (await getDictionary(locale)) as unknown as Record<string, unknown>;
  return pageSeo({
    locale,
    path: "/community/new",
    title: `${(dict.community as Record<string, string>).newPostTitle ?? "New post"} | JB8.ai`,
    description: seoDict(dict, "seo", "communityDesc", "Fun Community posts and discussions."),
    indexable: false,
  });
}

export default async function NewPostPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ fallback?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  if (!isCommunityLocale(locale)) redirect("/en/community/new?fallback=1");
  const sp = await searchParams;
  const labels = buildCommunityLabels(await getDictionary(locale), locale);
  const db = getDb();
  const user = db ? await getSessionUser(db) : null;
  // C-1：访客点「发帖」直接跳登录，并带回跳（登录后回到发帖页）。
  if (!user) {
    redirect(`/${locale}/login?next=${encodeURIComponent(`/${locale}/community/new`)}`);
  }
  // 发帖表单分类按后台 community_categories 表渲染（G7）：仅启用且非 home。
  const postableCategories = db
    ? (await getPostableCommunityCategories(db)).map((c) => ({ slug: c.slug, zh: c.nameZh, en: c.nameEn, ru: c.nameRu }))
    : undefined;
  // 文案接线（2026-11-26）：community.post_placeholder → 发帖表单正文框
  // 的 placeholder（PostForm 客户端组件，经 props 传入；标题框 / 标签框
  // 的提示各有其文，不归这条管）。
  const texts = await getSiteTexts(getDb(), locale);
  const postPlaceholder =
    texts.get("community:post_placeholder") ?? labels.postBodyPh;
  return (
    <div className="mx-auto w-full max-w-3xl min-w-0 px-4 py-8 sm:px-6">
      {sp.fallback === "1" && (
        <p className="mb-4 rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-sm text-amber-200">{labels.fallback}</p>
      )}
      <h1 className="text-2xl font-bold text-slate-100 sm:text-3xl">{labels.newPostTitle}</h1>
      <div className="mt-6">
        <PostForm locale={locale} postPlaceholder={postPlaceholder} labels={labels} categories={postableCategories} />
      </div>
    </div>
  );
}
