/**
 * 六维“最新动态”文案（服务端页组装后传入组件；客户端组件不直接读字典）。
 * pick 由调用页传入（t(dict, path, fallback)）；缺 key 时英文兜底。
 * 渠道名只用文字徽章，不引品牌 Logo（UPDATES_PLAN.md §6.3）。
 */
import type { UpdateChannel } from "@/lib/evaluation-updates";

export interface UpdatesLabels {
  title: string;
  official: string;
  hot: string;
  viewAll: string;
  loadMore: string;
  loadError: string;
  empty: string;
  pinned: string;
  brandTitle: string;
  filterChannel: string;
  filterKind: string;
  filterBrand: string;
  filterAll: string;
  viewOriginal: string;
  channelX: string;
  channelTelegram: string;
  channelYoutube: string;
  channelBlog: string;
  channelDiscord: string;
  channelMedium: string;
  channelReddit: string;
  channelOther: string;
  timeJustNow: string;
  timeMinutesAgo: string;
  timeHoursAgo: string;
  timeDaysAgo: string;
  /** 研报日报徽章（updates.researchDaily），如“日报 · 昨日回顾” / "Daily recap"。 */
  researchDaily: string;
  /** 研报日报覆盖日（updates.researchDailyAsOf，{date} 为覆盖日），如“截至 {date} 收盘”。 */
  researchDailyAsOf: string;
}

export function buildUpdatesLabels(
  pick: (path: string, fallback: string) => string,
  locale?: string,
): UpdatesLabels {
  const p = (key: string, fallback: string) => pick(`updates.${key}`, fallback);
  // 词典键 updates.researchDaily / updates.researchDailyAsOf 尚未入
  // 10 语种词典（词典文件正由另一 lane 认领中），先用 locale 感知
  // fallback：中文显示中文、英文及其他语种显示英文；词典补键后
  // pick 直接取词典值，fallback 不再生效。
  const isZh = (locale ?? "").toLowerCase().startsWith("zh");
  return {
    title: p("title", "Latest Updates"),
    official: p("official", "Official"),
    hot: p("hot", "Hot post"),
    viewAll: p("viewAll", "View all"),
    loadMore: p("loadMore", "Load more"),
    loadError: p("loadError", "Failed to load, please retry"),
    empty: p("empty", "No updates yet"),
    pinned: p("pinned", "Pinned"),
    brandTitle: p("brandTitle", "Latest Updates"),
    filterChannel: p("filterChannel", "Channel"),
    filterKind: p("filterKind", "Type"),
    filterBrand: p("filterBrand", "Brand"),
    filterAll: p("filterAll", "All"),
    viewOriginal: p("viewOriginal", "View original"),
    channelX: p("channelX", "X"),
    channelTelegram: p("channelTelegram", "Telegram"),
    channelYoutube: p("channelYoutube", "YouTube"),
    channelBlog: p("channelBlog", "Blog"),
    channelDiscord: p("channelDiscord", "Discord"),
    channelMedium: p("channelMedium", "Medium"),
    channelReddit: p("channelReddit", "Reddit"),
    channelOther: p("channelOther", "Other"),
    timeJustNow: p("timeJustNow", "Just now"),
    timeMinutesAgo: p("timeMinutesAgo", "{n} min ago"),
    timeHoursAgo: p("timeHoursAgo", "{n} h ago"),
    timeDaysAgo: p("timeDaysAgo", "{n} d ago"),
    researchDaily: p("researchDaily", isZh ? "日报 · 昨日回顾" : "Daily recap"),
    researchDailyAsOf: p("researchDailyAsOf", isZh ? "截至 {date} 收盘" : "Data as of {date}"),
  };
}

/** 渠道文字徽章名。 */
export function channelLabel(channel: UpdateChannel, labels: UpdatesLabels): string {
  switch (channel) {
    case "x":
      return labels.channelX;
    case "telegram":
      return labels.channelTelegram;
    case "youtube":
      return labels.channelYoutube;
    case "blog":
      return labels.channelBlog;
    case "discord":
      return labels.channelDiscord;
    case "medium":
      return labels.channelMedium;
    case "reddit":
      return labels.channelReddit;
    case "other":
      return labels.channelOther;
  }
}

/**
 * 研报日报覆盖日 = 发布日 − 1 天（日报回顾的是前一日行情，如 12-04 早晨
 * 发布的日报覆盖 12-03 收盘）。按 UTC 日期算，与读者时区无关；
 * 非法日期返回 null。
 */
export function researchDailyCoveredDate(publishedAt: string): Date | null {
  const ms = Date.parse(publishedAt);
  if (Number.isNaN(ms)) return null;
  const d = new Date(ms);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - 1));
}

/**
 * 研报日报覆盖日文案（labels.researchDailyAsOf 的 {date} 换成覆盖日，
 * 按读者 locale 格式化：en → "Dec 3"，zh → "12月3日"）。
 * 非法日期返回 ""（调用方不渲染）。
 */
export function formatResearchDailyAsOf(
  publishedAt: string,
  locale: string,
  labels: UpdatesLabels,
): string {
  const covered = researchDailyCoveredDate(publishedAt);
  if (!covered) return "";
  let dateStr: string;
  try {
    dateStr = covered.toLocaleDateString(locale, {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  } catch {
    return "";
  }
  return labels.researchDailyAsOf.replace("{date}", dateStr);
}

/**
 * “刚刚”阈值：发布时间距今 <60 秒（未来时间含时钟偏差亦算）。
 * 相对时间文案与实时流“刚刚”徽章共用同一口径（都按 publishedAt），
 * 不许一处按发布时间、一处按推送到达时刻——否则滞后入库的条目会
 * 同时显“18 分钟前”与“刚刚”徽章（2026-12-15 首页实测）。
 */
export const JUST_NOW_THRESHOLD_MS = 60_000;

/** 发布时间是否落在“刚刚”阈值内（非法日期为 false）。 */
export function isJustNowPublished(
  publishedAt: string,
  nowMs: number = Date.now(),
): boolean {
  const ms = Date.parse(publishedAt);
  if (Number.isNaN(ms)) return false;
  return nowMs - ms < JUST_NOW_THRESHOLD_MS;
}

/**
 * 相对时间：x 分钟前 / x 小时前 / x 天前；超过 7 天显示绝对日期（按 UTC
 * 日期算，显式 timeZone: "UTC" 使服务端与浏览器两端一致；此前未指定
 * 时区，UTC 16:00–24:00 发布的条目两端日期可差一天，致水合不一致）。
 * 未来时间（时钟偏差）按“刚刚”处理。
 */
export function formatUpdateTime(
  publishedAt: string,
  locale: string,
  labels: UpdatesLabels,
  nowMs: number = Date.now(),
): string {
  const ms = Date.parse(publishedAt);
  if (Number.isNaN(ms)) return publishedAt;
  const diff = nowMs - ms;
  if (diff < JUST_NOW_THRESHOLD_MS) return labels.timeJustNow;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return labels.timeMinutesAgo.replace("{n}", String(minutes));
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return labels.timeHoursAgo.replace("{n}", String(hours));
  const days = Math.floor(hours / 24);
  if (days < 7) return labels.timeDaysAgo.replace("{n}", String(days));
  try {
    return new Date(ms).toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
  } catch {
    return publishedAt;
  }
}
