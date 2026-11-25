"use client";

import Link from "next/link";

// 横向循环 Logo 轨道（Client Component）。
// 两份相同列表无缝滚动（第二份 aria-hidden）；桌面悬停放大 + 悬停暂停
// （暂停由 globals.css 的 .logo-track:hover 规则实现）；
// 移动端外层 overflow-x-auto 可手指滑动，此时动画关闭（见 globals.css）；
// prefers-reduced-motion 时动画关闭（见 globals.css）。
// 平台品牌牌：引用 public/platforms/{slug}.svg（JB8.ai 二次设计：
// 首字母标 + 文字字标 + 品牌主色点缀，统一圆角容器；不复制官方图形商标）。

export type TrackPlatform = {
  slug: string;
  name: string;
  category: string;
};

function TrackList({
  platforms,
  locale,
  hidden,
}: {
  platforms: TrackPlatform[];
  locale: string;
  hidden?: boolean;
}) {
  return (
    <div
      className="flex shrink-0 items-center gap-3 pr-3"
      aria-hidden={hidden || undefined}
    >
      {platforms.map((p) => (
        <Link
          key={p.slug}
          href={`/${locale}/platform/${p.slug}`}
          tabIndex={hidden ? -1 : undefined}
          className="flex h-14 shrink-0 items-center overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] transition duration-300 hover:scale-110 hover:border-[#7cc4ff]/50 hover:shadow-[0_0_24px_rgb(124_196_255/0.25)]"
          aria-label={p.name}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/platforms/${p.slug}.svg`}
            alt={p.name}
            className="h-14 w-auto"
            loading="lazy"
          />
        </Link>
      ))}
    </div>
  );
}

export default function LogoTrack({
  title,
  platforms,
  locale,
  reverse,
}: {
  title: string;
  platforms: TrackPlatform[];
  locale: string;
  reverse?: boolean;
}) {
  if (platforms.length === 0) return null;

  return (
    <section aria-label={title} className="w-full min-w-0">
      <h2 className="mb-3 text-lg font-semibold text-slate-100">{title}</h2>
      <div
        className={`logo-track w-full overflow-x-auto md:overflow-hidden ${reverse ? "reverse" : ""}`}
      >
        <div className="track-inner flex w-max">
          <TrackList platforms={platforms} locale={locale} />
          <TrackList platforms={platforms} locale={locale} hidden />
        </div>
      </div>
    </section>
  );
}
