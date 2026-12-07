"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getLogoDims } from "@/lib/logo-dims";
import { logoNeedsLightChip, logoNeedsTextChip, resolveLogoPath } from "@/lib/logo-manifest";
import LogoTextChip from "@/components/LogoTextChip";

// JB8 Web3 Partners 单排轨道（2026-12-01 首页卡顿修复 home-lag，静态化）。
//  此前是 CSS 跑马灯 60 秒一圈无缝循环（列表渲染两份）：点击瞬间卡片仍在
//  移动，mousedown 与 mouseup 常落在两张不同卡片上，点击丢失或点错
//  （云端浏览器复现：Binance 两次点不开，Phemex 点中 Jupiter）。
//  现默认静止：单份列表横向滚动（手指滑动 / 箭头按钮），卡片只在用户主动
//  操作时移动，点按时位置稳定；滚动贴合卡片边界（scroll-snap，见
//  globals.css 的 .logo-track），不留半截卡片在边缘。
//  平台品牌牌：按平台自带的 logo_path 渲染（G 组 2026-11-27：此前硬编码
//  `/platforms/{slug}.svg`，XNXX 的官方 Logo 是 .png（/platforms/xnxx.png），
//  硬编码导致 XNXX 与后续 PNG 官方 Logo 无法显示；无 logo_path 时回退 .svg）。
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
}: {
  platform: TrackPlatform;
  locale: string;
  lit: boolean;
  onLight: (slug: string) => void;
  /** 首屏可见的前几张传 true：立即加载，不走 lazy。 */
  eager?: boolean;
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
      // 2026-12-03 换色 B 视觉修复 ②：卡片 w-36 改 w-44——内容宽由约 110px
      // 增至约 142px，最长展示名“Cwallet（1000X）”实测需 126px 不再截断
      // （1280 与 390 均复现）；全卡统一加宽，条带节奏不变。
      className={`flex w-44 shrink-0 snap-start flex-col items-center gap-2 rounded-2xl border bg-white/[0.04] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#7cc4ff]/40 active:scale-[0.96] ${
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
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  // 箭头可用态：跟随滚动位置（到头禁用），挂载/尺寸变化时重算。
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      setCanPrev(el.scrollLeft > 4);
      setCanNext(el.scrollLeft < max - 4);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  if (platforms.length === 0) return null;

  function light(slug: string) {
    setLitSlug(slug);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setLitSlug(null), 1500);
  }

  /** 箭头滚动一屏（80% 视口宽）；RTL 下方向取反（内容自右向左排）。 */
  function scrollByPage(dir: 1 | -1) {
    const el = trackRef.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === "rtl";
    el.scrollBy({ left: (rtl ? -dir : dir) * el.clientWidth * 0.8, behavior: "smooth" });
  }

  return (
    <section aria-label={title} className="w-full min-w-0">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold text-slate-100">{title}</h2>
        <div className="flex items-center gap-2">
          {subtitle ? <p className="text-xs text-slate-400">{subtitle}</p> : null}
          <div className="flex shrink-0 gap-1.5" role="group" aria-label={title}>
            <button
              type="button"
              onClick={() => scrollByPage(-1)}
              disabled={!canPrev}
              aria-label="Scroll partners backward"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-slate-200 transition hover:border-[#7cc4ff]/50 hover:text-white disabled:cursor-default disabled:opacity-30 sm:h-9 sm:w-9"
            >
              <span aria-hidden="true" className="dir-arrow text-lg leading-none"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="inline-block align-[-1px]"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg></span>
            </button>
            <button
              type="button"
              onClick={() => scrollByPage(1)}
              disabled={!canNext}
              aria-label="Scroll partners forward"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-slate-200 transition hover:border-[#7cc4ff]/50 hover:text-white disabled:cursor-default disabled:opacity-30 sm:h-9 sm:w-9"
            >
              <span aria-hidden="true" className="dir-arrow text-lg leading-none"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></span>
            </button>
          </div>
        </div>
      </div>
      {/* 静态轨道：全端横向滚动（手指滑动 / 箭头），不再自动跑马灯；
          卡片只在用户主动操作时移动，点按时位置稳定，不点错。 */}
      <div
        ref={trackRef}
        className="logo-track h-scroll w-full min-w-0 overflow-x-auto"
      >
        <div className="track-inner flex w-max gap-3 pe-3">
          {platforms.map((p, i) => (
            <PartnerCard key={p.slug} platform={p} locale={locale} lit={litSlug === p.slug} onLight={light} eager={i < 8} />
          ))}
        </div>
      </div>
    </section>
  );
}
