/**
 * JB8.ai — 分类页平台排序（P1 A-2，2026-11-30）。
 *
 * 用户已定排序口径：评分 → sort_order → 评价数。
 * 旧实现是评分 → 评价数 → sort_order（reviewCount 在 sortOrder 之前），
 * 与已定口径不一致，本轮修正。纯函数：页面与测试共用；评分 null 视为最低。
 */
export type PlatformSortKey = "rating" | "clicks" | "latest" | "name" | "composite";

/** 合法排序键（总览页与分类页共用；非法值一律回落默认 rating，不 404）。 */
export const PLATFORM_SORT_KEYS: readonly PlatformSortKey[] = [
  "rating",
  "clicks",
  "latest",
  "name",
  "composite",
];

/**
 * 解析 URL 的 ?sort= 参数（W-A/W-1）：白名单校验，未知 / 缺失值回落 "rating"。
 * 排序口径本身不变（rating：评分 → sort_order → 评价数，用户已定）。
 */
export function parseSortParam(value: string | undefined | null): PlatformSortKey {
  if (value === "clicks" || value === "latest" || value === "name" || value === "composite") return value;
  return "rating";
}

/** 评分筛选阈值选项（W-A/W-1）：?minRating= 只认这三个值。 */
export const MIN_RATING_OPTIONS: readonly number[] = [4.5, 4, 3];

/**
 * 解析 URL 的 ?minRating= 参数（W-A/W-1）：白名单校验，非法 / 缺失值回落
 * null（未筛选）。阈值只做“真实评分 ≥ 该值”的过滤，不编数。
 */
export function parseMinRatingParam(value: string | undefined | null): number | null {
  if (value === "4.5" || value === "4" || value === "3") return Number(value);
  return null;
}

export interface SortablePlatform {
  rating: number | null;
  reviewCount: number;
  clicks: number;
  sortOrder: number;
  updatedAt: string | null;
  name: string;
  /** 六维综合分（无评测时为 null/undefined，排最后；仅 composite 排序用）。 */
  composite?: number | null;
}

export function sortPlatformItems<T extends SortablePlatform>(
  items: T[],
  sort: PlatformSortKey,
): T[] {
  const arr = [...items];
  if (sort === "name") {
    arr.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sort === "composite") {
    // 六维综合分：综合分降序 → sort_order → 评价数；无评测（null）排最后。
    arr.sort(
      (a, b) =>
        (b.composite ?? -1) - (a.composite ?? -1) ||
        a.sortOrder - b.sortOrder ||
        b.reviewCount - a.reviewCount,
    );
  } else if (sort === "clicks") {
    arr.sort((a, b) => b.clicks - a.clicks || a.sortOrder - b.sortOrder);
  } else if (sort === "latest") {
    arr.sort((a, b) => {
      const ta = a.updatedAt ? Date.parse(a.updatedAt) : 0;
      const tb = b.updatedAt ? Date.parse(b.updatedAt) : 0;
      return tb - ta || a.sortOrder - b.sortOrder;
    });
  } else {
    // 默认 rating：评分 → sort_order → 评价数（用户已定口径）。
    arr.sort(
      (a, b) =>
        (b.rating ?? -1) - (a.rating ?? -1) ||
        a.sortOrder - b.sortOrder ||
        b.reviewCount - a.reviewCount,
    );
  }
  return arr;
}
