"use client";

import { useEffect, useRef, useState } from "react";
import type { ContentAd } from "@/lib/content";
import type { AdSlotId } from "./AdSlot";

// 广告位交互内核（Client Component）：只负责渲染与统计。
// 点击 POST /api/ads/click，曝光经 IntersectionObserver 记录一次
// POST /api/ads/impression；请求失败均静默，不影响页面。
// 图片用占位渐变块 + 文字，不用外部图片。

function postSilent(path: string, body: Record<string, unknown>) {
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
}: {
  ad: ContentAd;
  slot: AdSlotId;
  locale?: string;
}) {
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
  const cta = "了解更多";

  return (
    <aside
      ref={ref}
      aria-label="广告"
      className="w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]"
    >
      <div className="flex items-center justify-between px-4 pt-3">
        <span className="text-[11px] font-medium tracking-wide text-slate-500">
          Sponsored / 广告
        </span>
        {ad.advertiser ? (
          <span className="truncate text-[11px] text-slate-500">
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
        {/* 占位渐变块 + 文字，不加载外部图片。 */}
        <div className="mt-2 flex min-h-24 items-center justify-center rounded-xl bg-gradient-to-r from-[#1b1440] via-[#14264d] to-[#0d2f3f] px-4 py-6 text-center">
          <span className="text-base font-semibold text-slate-100">
            {ad.title}
          </span>
        </div>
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
