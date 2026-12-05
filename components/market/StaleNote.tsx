"use client";

/**
 * 旧价提示（客户端渲染，2026-12-05 小修复 lane 任务二）。
 *
 * formatStaleNote 用 toLocaleTimeString(locale) 格式化快照时间，必须在
 * 浏览器本地时区跑才与首页 PriceBoard 同口径。此前 MarketGrid 是服务端
 * 组件，提示在 Cloudflare Worker（UTC）渲染：同一快照首页显示本地时间
 * 16:09:34、浏览器页显示 UTC 时间 08:09:34（生产 #15 实测 2026-12-05
 * 16:21–16:26 当场证实）。本组件只负责这一行提示的渲染，不碰取数、
 * 缓存与卡片网格；MarketGrid 本体保持服务端组件。
 *
 * 水合门控（React #418 修复，2026-12-05）：首帧直接渲染本地时间会与
 * 服务端 UTC 首帧不一致致水合失败；mounted 前两端同为 null，rAF 后
 * 才渲染本地时间（HeroVisual 同款模式）。
 */
import { useEffect, useState } from "react";
import { formatStaleNote } from "@/lib/market-stale";

export default function StaleNote({
  stale,
  template,
  updatedAt,
  locale,
}: {
  /** 旧价复用标记：为真时本区价格是 5 分钟内的上次好快照。 */
  stale?: boolean;
  /** 旧价提示模板，含 {time} 占位，如 "行情延迟 · 数据截至 {time}"。 */
  template: string;
  /** 快照时间（stale 时为原快照时间），进提示文案的 {time}。 */
  updatedAt?: string;
  locale: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  if (!mounted) return null;
  const note = formatStaleNote(stale, template, updatedAt, locale);
  if (!note) return null;
  return (
    <p role="status" className="mt-1 text-xs text-amber-300/90">
      {note}
    </p>
  );
}
