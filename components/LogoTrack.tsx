"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { getLogoDims } from "@/lib/logo-dims";
import { logoNeedsLightChip, logoNeedsTextChip, resolveLogoPath } from "@/lib/logo-manifest";
import LogoTextChip from "@/components/LogoTextChip";

// JB8 Web3 Partners 单排轮播（A 组，V3.7 §3.3 / §2.3 全站动效规范）。
//  - 31 家平台 Logo 一排横向轮播：列表渲染两份，CSS marquee 60 秒一圈无缝循环；
//  - 悬停暂停（.logo-track:hover .track-inner，见 globals.css；键盘 Tab 进
//    轨道时 :focus-within 同样暂停）；
//  - 点击点亮：描边高亮 1.5 秒后跳转平台详情页；
//  - H5 / RTL：marquee 关闭，容器横向滑动（.h-scroll，iOS 惯性滚动，见 rtl.css）；
//  - 尊重 prefers-reduced-motion（动画关闭，改为横向滑动）。
// 平台品牌牌：按平台自带的 logo_path 渲染（G 组 2026-11-27：此前硬编码
// `/platforms/{slug}.svg`，XNXX 的官方 Logo 是 .png（/platforms/xnxx.png），
// 硬编码导致 XNXX 与后续 PNG 官方 Logo 无法显示；无 logo_path 时回退 .svg）。
// B 组 2026-11-25：去掉卡片的辉光阴影（hover/lit 的 box-shadow 发光在真机上
// 与品牌牌的细线装饰叠加，糊成彩色光晕）；点亮只留描边。品牌牌本身加一层
// 极淡的底衬圆角，加载中/局部渲染时不露碎片。首卡左缘裁切已由 rtl.css 的
// 桌面淡出遮罩处理（移动端滑动到头时首卡完整可见），此处不另加 padding。

export type TrackPlatform = {
  slug: string;
  name: string;
  category: string;
  /** 站内 Logo 地址（DB 的 logo_path；缺省时回退 `/platforms/{slug}.svg`）。 */
  logoPath?: string;
};

function PartnerCard({
  platform,
  locale,
  lit,
  onLight,
  eager,
  decorative,
}: {
  platform: TrackPlatform;
  locale: string;
  lit: boolean;
  onLight: (slug: string) => void;
  /** 首屏可见的前几张传 true：立即加载，不走 lazy。 */
  eager?: boolean;
  /** 跑马灯第二份复制列表传 true：仅视觉复制，链接移出 Tab 顺序
   *  （父级已有 aria-hidden="true" 屏蔽读屏；tabIndex={-1} 再屏蔽键盘，
   *  否则读屏/键盘会遇到 43 个重复链接）。 */
  decorative?: boolean;
}) {
  // Logo 替换轮 B 组：manifest 内 ready 品牌走新 PNG（D1 logo_path 不动）；
  // 黑字新 PNG（surface="light"）在深底卡片上垫白底瓷砖，否则隐形。
  const logoSrc = resolveLogoPath(platform.slug, platform.logoPath);
  const logoDims = getLogoDims(logoSrc);
  const lightChip = logoNeedsLightChip(platform.slug, platform.logoPath);
  const textChip = logoNeedsTextChip(platform.slug);
  return (
    <Link
      href={`/${locale}/platform/${platform.slug}`}
      onClick={() => onLight(platform.slug)}
      aria-label={platform.name}
      tabIndex={decorative ? -1 : undefined}
      className={`flex w-36 shrink-0 snap-start flex-col items-center gap-2 rounded-2xl border bg-white/[0.04] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#7cc4ff]/40 active:scale-[0.96] ${
        lit ? "border-[#7cc4ff]" : "border-white/10"
      }`}
    >
      {/* 2026-11-30 修复轮 2（字体基线对齐）：Logo 区统一定高 h-12。
          此前 img 高度随长宽比在 9–48px 间浮动（Cloudbet 宽字标仅 9px、
          方形标 48px），下面的名字被顶到不同高度，同一行名字基线
          散开达 48px（实测 390px/1280px 均复现）。定高容器内 img 垂直
          居中，名字一律从同一 y 起，基线严格对齐。 */}
      {/* 2026-11-30 修复轮 3（白瓷砖改细条——观感版）：瓷砖改由带留白的外层
          容器承载（span bg-white + px-3 py-1.5），img 在里面小一圈
          （max-h-8 + max-w-40、无 bg-white），字形四周有白边、瓷砖读作
          细条。h-12 定高容器与名字基线对齐不动；深色 Logo 样式不变。 */}
      {/* 2026-11-30 修复轮 4（手机跑马灯白瓷砖连带）：轮 3 的瓷砖仍比卡片宽——
          实测 390px/1280px 相同：卡片 w-36=144px、内容区仅 112px，而瓷砖
          宽达 184px（img max-w-40=160px + span px-3=24px），两侧各溢出
          20px；卡片间距仅 12px，相邻白瓷砖互相重叠达 28px（白边间距为
          负），视觉上连成一条白带。修法：瓷砖上限 max-w-24（96px），img
          上限 max-w-20（80px）+ span 改 px-2 py-1——瓷砖两侧各留 ≥8px
          深色卡边，相邻白边间距 ≥28px；瓷砖绝不溢出卡片。仅改跑马灯
          （LogoTrack），分类/品牌/详情页不动；h-12 与名字基线不动，
          边缘淡出不动。 */}
      <div className="flex h-12 items-center justify-center">
        {/* 2026-11-30 Logo 重制轮（纯文字 chip）：拿不到可用官方 Logo 的品牌
            不渲染 <img>，改渲染品牌色底 + 系统字体品牌名的 chip。 */}
        {textChip ? (
          <LogoTextChip slug={platform.slug} name={platform.name} size="sm" />
        ) : (
          <span
            className={
              lightChip
                ? "inline-flex max-w-24 items-center justify-center rounded-lg bg-white px-2 py-1"
                : "inline-flex items-center justify-center"
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoSrc}
              alt=""
              width={logoDims.width}
              height={logoDims.height}
              className={
                lightChip
                  ? "max-h-8 w-auto max-w-20"
                  : "max-h-12 w-auto max-w-full rounded-lg bg-white/[0.03]"
              }
              loading={eager ? "eager" : "lazy"}
              fetchPriority={eager ? "high" : "auto"}
              decoding="async"
              draggable={false}
            />
          </span>
        )}
      </div>
      <span className="w-full truncate text-center text-sm font-medium text-slate-100">
        {platform.name}
      </span>
    </Link>
  );
}

export default function LogoTrack({
  title,
  subtitle,
  platforms,
  locale,
}: {
  title: string;
  subtitle?: string;
  platforms: TrackPlatform[];
  locale: string;
}) {
  const [litSlug, setLitSlug] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (platforms.length === 0) return null;

  function light(slug: string) {
    setLitSlug(slug);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setLitSlug(null), 1500);
  }

  return (
    <section aria-label={title} className="w-full min-w-0">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold text-slate-100">{title}</h2>
        {subtitle ? <p className="text-xs text-slate-400">{subtitle}</p> : null}
      </div>
      {/* 桌面：overflow-hidden + marquee 动画；移动端/RTL：.h-scroll 横向拖动（rtl.css）。 */}
      <div className="logo-track h-scroll w-full min-w-0 overflow-x-auto md:overflow-hidden">
        <div className="track-inner flex w-max gap-3 pe-3">
          <div className="flex gap-3">
            {platforms.map((p, i) => (
              <PartnerCard key={p.slug} platform={p} locale={locale} lit={litSlug === p.slug} onLight={light} eager={i < 8} />
            ))}
          </div>
          {/* 第二份复制列表：marquee 位移 -50% 时无缝衔接；仅视觉复制，读屏与键盘跳过
              （aria-hidden + 复制卡片 tabIndex={-1}，见 PartnerCard decorative）。 */}
          <div className="flex gap-3" aria-hidden="true">
            {platforms.map((p) => (
              <PartnerCard
                key={`${p.slug}-dup`}
                platform={p}
                locale={locale}
                lit={litSlug === p.slug}
                onLight={light}
                decorative
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
