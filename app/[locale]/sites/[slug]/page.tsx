"use client";

import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { use, useState } from "react";
import AdSlot from "@/components/AdSlot";
import { SITE_CATEGORIES, SITES, type Site } from "@/lib/data/sites";

// 趣站详情页。
// 本文件为 Client Component：收藏 / 点赞按钮是同文件内的 'use client' 子组件，
// 用 useState 做本地交互（未接后端，仅演示计数）；
// 评论列表为占位，提示需登录后评论；外链有安全提示横幅。
// 注意：因本页为 Client Component，不导出 generateStaticParams，
// 趣站 URL 仍由 app/sitemap.ts 收录。

function FavoriteButton({ initial = 0 }: { initial?: number }) {
  const [saved, setSaved] = useState(false);
  const [count, setCount] = useState(initial);
  return (
    <button
      type="button"
      onClick={() => {
        setSaved((v) => !v);
        setCount((c) => (saved ? c - 1 : c + 1));
      }}
      aria-pressed={saved}
      className={`btn-ghost px-4 py-1.5 text-sm ${saved ? "border-[#7cc4ff] text-white" : ""}`}
    >
      {saved ? "已收藏" : "收藏"} · {count}
    </button>
  );
}

function LikeButton({ initial = 0 }: { initial?: number }) {
  const [liked, setLiked] = useState(false);
  const [count, setCount] = useState(initial);
  return (
    <button
      type="button"
      onClick={() => {
        setLiked((v) => !v);
        setCount((c) => (liked ? c - 1 : c + 1));
      }}
      aria-pressed={liked}
      className={`btn-ghost px-4 py-1.5 text-sm ${liked ? "border-[#7cc4ff] text-white" : ""}`}
    >
      {liked ? "已点赞" : "点赞"} · {count}
    </button>
  );
}

export default function SiteDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = use(params);
  // useParams 兜底：若父级未传 params Promise，仍可从路由取参。
  const routeParams = useParams() as { locale?: string; slug?: string };
  const loc = locale ?? routeParams.locale ?? "zh-CN";
  const key = slug ?? routeParams.slug ?? "";

  const sites: Site[] = SITES;
  const site = sites.find((s) => s.slug === key);
  if (!site) notFound();
  const categoryName =
    SITE_CATEGORIES.find((c) => c.slug === site.category)?.name ??
    site.category;

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      {/* 外链安全提示横幅 */}
      <div
        role="alert"
        className="rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm leading-relaxed text-amber-200"
      >
        外链安全提示：本站趣站链接指向第三方网站，请先核对域名、警惕钓鱼页面与恶意链接；切勿在陌生站点输入助记词、私钥或大额转账。发现可疑链接请举报。
      </div>

      <article className="card mt-6">
        <p className="chip">{categoryName}</p>
        <h1 className="mt-3 text-2xl font-bold text-slate-100 sm:text-3xl">
          {site.title}
        </h1>
        <p className="mt-4 leading-relaxed text-slate-300">{site.summary}</p>
        <p className="mt-4 text-xs text-slate-500">
          {`${site.views} 浏览 · ${site.likes} 点赞`}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <FavoriteButton initial={0} />
          <LikeButton initial={site.likes ?? 0} />
          {site.url ? (
            <a
              href={site.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary"
            >
              访问外链 →
            </a>
          ) : null}
        </div>
      </article>

      <div className="mt-6">
        <AdSlot slot="D" locale={loc} />
      </div>

      <section className="card mt-6" aria-label="评论">
        <h2 className="text-lg font-semibold text-slate-100">评论</h2>
        <p className="mt-3 text-sm text-slate-400">
          暂无评论。评论需登录后发表，内容经审核后展示。
        </p>
        <Link
          href={`/${loc}/login`}
          className="btn-primary mt-4 px-4 py-1.5 text-sm"
        >
          登录后评论
        </Link>
      </section>
    </div>
  );
}
