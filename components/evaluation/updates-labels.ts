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
}

export function buildUpdatesLabels(
  pick: (path: string, fallback: string) => string,
): UpdatesLabels {
  const p = (key: string, fallback: string) => pick(`updates.${key}`, fallback);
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
 * 相对时间：x 分钟前 / x 小时前 / x 天前；超过 7 天显示绝对日期（用户本地时区）。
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
  if (diff < 60_000) return labels.timeJustNow;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 60) return labels.timeMinutesAgo.replace("{n}", String(minutes));
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return labels.timeHoursAgo.replace("{n}", String(hours));
  const days = Math.floor(hours / 24);
  if (days < 7) return labels.timeDaysAgo.replace("{n}", String(days));
  try {
    return new Date(ms).toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return publishedAt;
  }
}
