"use client";

import { useEffect, useRef, useState } from "react";
import type { ContentAd } from "@/lib/content";
import type { AdSlotId } from "./AdSlot";
import { IS_STAGING_BUILD } from "@/lib/staging";

// 广告位交互内核（Client Component）：只负责渲染与统计。
// 点击 POST /api/ads/click，曝光经 IntersectionObserver 记录一次
// POST /api/ads/impression；请求失败均静默，不影响页面。
// 图片用占位渐变块 + 文字，不用外部图片。
// 界面文案（CTA / aria-label / Sponsored 标注）复用字典 common.ad、
// common.sponsored、popup.learnMore：服务端外壳 components/AdSlot.tsx
// 应经 labels 传入字典值（待总协调人补一行，见下方 props 注释）；
// 未传入时用英文兜底，永不在非中文页显示中文“了解更多 / 广告”。
// 广告标题/正文本身来自 D1 投放（后台广告系统按语言管理），不在此处写死。

export interface AdSlotLabels {
  /** common.ad */
  ad: string;
  /** common.sponsored */
  sponsored: string;
  /** popup.learnMore */
  learnMore: string;
}

const FALLBACK_LABELS: AdSlotLabels = {
  ad: "Ad",
  sponsored: "Sponsored",
  learnMore: "Learn more",
};

function postSilent(path: string, body: Record<string, unknown>) {
  // Staging 只读展示（Logo 替换轮 B 组）：广告曝光/点击不上报。
  if (IS_STAGING_BUILD) return;
  fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {
    // 统计请求失败时静默，不打断用户操作。
  });
}

export default function AdSlotClient({
  ad,
  slot,
  locale,
  labels,
  variant = "card",
}: {
  ad: ContentAd;
  slot: AdSlotId;
  locale?: string;
  /** 字典值（common.ad / common.sponsored / popup.learnMore），由服务端外壳传入。 */
  labels?: AdSlotLabels;
  /** 渲染形态：card（默认大卡片）/ strip（约 50px 细长条，slot G 专用）。 */
  variant?: "card" | "strip";
}) {
  const L = labels ?? FALLBACK_LABELS;
  const ref = useRef<HTMLElement | null>(null);
  const [impressionSent, setImpressionSent] = useState(false);

  // 曝光：进入视口时记录一次。
  useEffect(() => {
    if (impressionSent) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setImpressionSent(true);
          postSilent("/api/ads/impression", { slot, locale });
          observer.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [impressionSent, slot, locale]);

  const href = ad.targetUrl;
  const cta = L.learnMore;

  // 细长条（slot G，约 50px）：赞助标注 + 一行标题 + 了解更多；无广告时
  // 服务端外壳已返回 null，此处不留空白。只用共享 token，不写死色值。
  if (variant === "strip") {
    return (
      <aside
        ref={ref}
        aria-label={L.ad}
        className="flex h-[50px] w-full min-w-0 items-center gap-3 overflow-hidden rounded-xl border border-line bg-surface px-4"
      >
        <span className="shrink-0 text-[11px] font-medium tracking-wide text-text-faint">
          {L.sponsored}
        </span>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer sponsored"
          onClick={() => postSilent("/api/ads/click", { slot, locale })}
          className="flex min-w-0 flex-1 items-center gap-3"
        >
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-text">
            {ad.title}
          </span>
          <span className="shrink-0 rounded-full border border-brand/40 px-3 py-1 text-xs font-semibold text-brand">
            {cta}
          </span>
        </a>
      </aside>
    );
  }

  return (
    <aside
      ref={ref}
      aria-label={L.ad}
      className="w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]"
    >
      <div className="flex items-center justify-between px-4 pt-3">
        <span className="text-[11px] font-medium tracking-wide text-slate-400">
          {L.sponsored}
        </span>
        {ad.advertiser ? (
          <span className="truncate text-[11px] text-slate-400">
            {ad.advertiser}
          </span>
        ) : null}
      </div>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer sponsored"
        onClick={() => postSilent("/api/ads/click", { slot, locale })}
        className="block px-4 pb-4"
      >
        {/* Creative image when the campaign provides one; otherwise the
            placeholder gradient block with the ad title. */}
        {ad.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={ad.imageUrl}
            alt={ad.title}
            loading="lazy"
            className="mt-2 w-full rounded-xl object-cover"
          />
        ) : (
          <div className="mt-2 flex min-h-24 items-center justify-center rounded-xl bg-gradient-to-r from-[#1b1440] via-[#14264d] to-[#0d2f3f] px-4 py-6 text-center">
            <span className="text-base font-semibold text-slate-100">
              {ad.title}
            </span>
          </div>
        )}
        {ad.imageUrl ? (
          <p className="mt-3 text-base font-semibold text-slate-100">
            {ad.title}
          </p>
        ) : null}
        {ad.body ? (
          <p className="mt-3 line-clamp-2 text-sm text-slate-400">{ad.body}</p>
        ) : null}
        <span className="mt-3 inline-flex rounded-full border border-[#7cc4ff]/40 px-4 py-1.5 text-sm text-[#7cc4ff]">
          {cta}
        </span>
      </a>
    </aside>
  );
}
