"use client";

/**
 * 趣社区置顶横幅广告（客户端）。
 * 未配置时父级不渲染本组件（不占位）；曝光需进入可视区域才上报，
 * 点击经 /api/community/banner 记录后跳转（广告统计口径：ad_events 去重）。
 */
import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import {
  DEFAULT_COMMUNITY_LABELS_EN,
  type CommunityLabels,
} from "./errorText";

export interface BannerData {
  title: string;
  body: string;
  imageUrl: string;
  targetUrl: string;
}

export default function BannerAd({
  banner,
  labels,
}: {
  banner: BannerData;
  /** 服务端父级从字典 community 组取词后传入；未传时用英文兜底。 */
  labels?: Partial<CommunityLabels>;
}) {
  const L = { ...DEFAULT_COMMUNITY_LABELS_EN, ...labels };
  const ref = useRef<HTMLDivElement>(null);
  const [closed, setClosed] = useState(false);
  const reported = useRef(false);
  /** 页面 locale（路由 [locale] 段）：事件上报时带上，与展示用 locale 一致，
   *  服务端据此选活动，事件才归属到展示的活动；缺省时服务端回退浏览器语言。 */
  const params = useParams();
  const pageLocale = typeof params?.locale === "string" ? params.locale : undefined;

  useEffect(() => {
    const el = ref.current;
    if (!el || reported.current) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !reported.current) {
          reported.current = true;
          void fetch("/api/community/banner", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ type: "impression", locale: pageLocale }),
          }).catch(() => undefined);
          obs.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [pageLocale]);

  if (closed) return null;
  const inner = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={banner.imageUrl} alt={banner.title || L.adImageAlt} className="h-24 w-full rounded-lg object-cover sm:h-32" />
      {(banner.title || banner.body) && (
        <div className="mt-2 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {banner.title && <p className="truncate text-sm font-semibold text-slate-100">{banner.title}</p>}
            {banner.body && <p className="mt-0.5 line-clamp-1 text-xs text-slate-400">{banner.body}</p>}
          </div>
          <span className="shrink-0 rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-400">{L.adBadge}</span>
        </div>
      )}
    </>
  );
  return (
    <div ref={ref} className="card relative">
      <button
        type="button"
        aria-label={L.adClose}
        onClick={() => setClosed(true)}
        className="absolute right-2 top-2 z-10 flex min-h-8 min-w-8 items-center justify-center rounded-full bg-black/50 px-2 py-0.5 text-xs text-slate-300 hover:text-white"
      >
        ✕
      </button>
      {banner.targetUrl ? (
        <a
          href={banner.targetUrl}
          target="_blank"
          rel="sponsored noopener noreferrer"
          onClick={() => {
            void fetch("/api/community/banner", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ type: "click", locale: pageLocale }),
              keepalive: true,
            }).catch(() => undefined);
          }}
        >
          {inner}
        </a>
      ) : (
        inner
      )}
    </div>
  );
}
