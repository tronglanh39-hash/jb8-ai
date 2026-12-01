"use client";

/**
 * 分享行：Telegram / X / 复制链接 / 去社区讨论 / 写评价（接详情页评价区 #reviews）。
 * 复制状态只由点击事件驱动（无 effect）。不用 emoji 做 UI 元素。
 */
import { useState } from "react";

export default function ShareRow({
  url,
  title,
  communityHref,
  reviewsHref,
  labels,
}: {
  url: string;
  title: string;
  communityHref: string;
  reviewsHref: string;
  labels: {
    telegram: string;
    x: string;
    copyLink: string;
    copied: string;
    discuss: string;
    writeReview: string;
  };
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = url;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        // 复制失败时不阻塞页面。
      }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };
  const tg = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`;
  const x = `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`;
  const chip =
    "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:border-white/30";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <a href={tg} target="_blank" rel="noopener noreferrer" className={chip}>
        {labels.telegram}
      </a>
      <a href={x} target="_blank" rel="noopener noreferrer" className={chip}>
        {labels.x}
      </a>
      <button type="button" onClick={copy} className={chip}>
        {copied ? labels.copied : labels.copyLink}
      </button>
      <a href={communityHref} className={chip}>
        {labels.discuss}
      </a>
      <a href={reviewsHref} className={chip}>
        {labels.writeReview}
      </a>
    </div>
  );
}
