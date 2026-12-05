/**
 * 平台动向 label builder（服务端安全模块，无 use client 指令）。
 * buildPlatformUpdatesLabels 是纯函数（只调 pick 回调拼纯对象，无 hook、
 * 无浏览器 API、无 JSX），但之前住在带 use client 指令的
 * PlatformUpdatesSection.tsx 里；详情页 page.tsx（Server Component）
 * 在服务端调用它时拿到 client reference → TypeError → 本地 500
 * （部署阻塞 2 号）。故迁到本模块；组件与页面都从这里 import。
 * 既定模式与 labels.ts / updates-labels.ts / history-labels.ts 一致。
 */
export interface PlatformUpdatesLabels {
  title: string;
  majorEvents: string;
  latestUpdates: string;
  viewMore: string;
  live: string;
  paused: string;
  lastCollected: string;
  collectFailed: string;
  /** 右列 0 条时的空态标题（只呈现，不改行为）。 */
  empty: string;
  /** 右列 0 条时的空态说明（只呈现，不改行为）。 */
  emptyHint: string;
  eventType: Record<string, string>;
}

/**
 * platform.updates.* 词典组：十语言字典均已实译齐 key（2026-12-02 核实：
 * zh-CN/zh-TW/en/ko/ja/ar/th/es/fr/ru 各 21 个叶子 key，含 eventType 10 项，
 * 无英文回退值）；builder 的英文 fallback 仅作缺 key 时的安全网，正常不触发。
 * live / paused / lastCollected / collectFailed 由 Lane C 的实时层使用。
 */
export function buildPlatformUpdatesLabels(
  pick: (path: string, fallback: string) => string,
): PlatformUpdatesLabels {
  const p = (key: string, fallback: string) => pick(`platform.updates.${key}`, fallback);
  const eventTypeFallback: Record<string, string> = {
    listing: "Listing",
    delisting: "Delisting",
    partnership: "Partnership",
    product_launch: "Product launch",
    security_incident: "Security incident",
    regulatory: "Regulatory",
    funding: "Funding",
    rebrand: "Rebrand",
    maintenance: "Maintenance",
    other: "Other",
  };
  const eventType: Record<string, string> = {};
  for (const [type, fallback] of Object.entries(eventTypeFallback)) {
    eventType[type] = pick(`platform.updates.eventType.${type}`, fallback);
  }
  return {
    title: p("title", "Platform updates"),
    majorEvents: p("majorEvents", "Major events"),
    latestUpdates: p("latestUpdates", "Latest updates"),
    viewMore: p("viewMore", "Load more"),
    live: p("live", "Live updates"),
    paused: p("paused", "Paused"),
    lastCollected: p("lastCollected", "Updated {time}"),
    collectFailed: p("collectFailed", "The latest collection failed; showing the previous content."),
    empty: p("empty", "No recent updates yet"),
    emptyHint: p(
      "emptyHint",
      "This platform hasn't posted anything new recently. New updates will appear here as soon as they're published.",
    ),
    eventType,
  };
}

/** 事件类型展示名（未知类型回退 "Other"，不显示枚举原值）。 */
export function majorEventTypeLabel(
  eventType: string,
  labels: PlatformUpdatesLabels,
): string {
  return labels.eventType[eventType] ?? labels.eventType.other ?? "Other";
}
