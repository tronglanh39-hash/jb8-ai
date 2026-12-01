/**
 * W-A/W-1：总览页与分类页搜索 / 筛选 / 排序 + 筛选进 URL。
 * 覆盖 URL 参数解析（白名单回落）、加权搜索的标签匹配与整串别名加分、
 * 排序口径（评分 → sort_order → 评价数，用户已定，不变）、以及
 * 分类筛选 → 搜索 → 排序的组合管线（页面逻辑的纯函数等价物）。
 * 不碰 PlatformCard 渲染与评分渲染（W-B/W-D 的包）。
 */
import { describe, expect, it } from "vitest";
import {
  MIN_RATING_OPTIONS,
  parseMinRatingParam,
  parseSortParam,
  sortPlatformItems,
  type SortablePlatform,
} from "@/lib/platform-sort";
import {
  filterPlatforms,
  searchPlatforms,
  type SearchablePlatform,
} from "@/lib/search";

const FIXTURES: SearchablePlatform[] = [
  { slug: "binance", name: "Binance", category: "cex", tagline: "Global crypto exchange", description: "Spot and derivatives trading." },
  { slug: "okx", name: "OKX", category: "cex", tagline: "Crypto exchange and Web3 wallet", description: "Spot and derivatives trading plus Web3 wallet." },
  { slug: "uniswap", name: "Uniswap", category: "dex", tagline: "AMM DEX", description: "Token swaps and liquidity provision." },
  { slug: "1inch", name: "1inch", category: "dex", tagline: "DEX aggregator", description: "Pools liquidity across DEXs for better swap routes." },
  { slug: "stake", name: "Stake", category: "casino", tagline: "Crypto entertainment", description: "Games and sports betting." },
];

const TAG_MAP = new Map<string, readonly string[]>([
  ["binance", ["Spot", "Derivatives"]],
  ["okx", ["Spot", "Web3 Wallet"]],
  ["uniswap", ["DeFi", "AMM"]],
  ["1inch", ["DeFi", "Aggregator"]],
  ["stake", ["Slots", "Sportsbook"]],
]);

const CATEGORY_LABEL: Record<string, string> = {
  cex: "Crypto CEX",
  dex: "Chain DEX",
  casino: "Crypto Casino",
};

const opts = {
  categoryLabel: (p: SearchablePlatform) => CATEGORY_LABEL[p.category] ?? p.category,
  tagNamesBySlug: TAG_MAP,
};

describe("URL 参数解析（白名单回落，不 404）", () => {
  it("parseSortParam：合法键直通，非法/缺失回落 rating", () => {
    expect(parseSortParam("rating")).toBe("rating");
    expect(parseSortParam("clicks")).toBe("clicks");
    expect(parseSortParam("latest")).toBe("latest");
    expect(parseSortParam("name")).toBe("name");
    expect(parseSortParam("popular")).toBe("rating");
    expect(parseSortParam("")).toBe("rating");
    expect(parseSortParam(undefined)).toBe("rating");
    expect(parseSortParam(null)).toBe("rating");
  });

  it("parseMinRatingParam：只认 4.5/4/3，其余回落 null（未筛选）", () => {
    expect(MIN_RATING_OPTIONS).toEqual([4.5, 4, 3]);
    expect(parseMinRatingParam("4.5")).toBe(4.5);
    expect(parseMinRatingParam("4")).toBe(4);
    expect(parseMinRatingParam("3")).toBe(3);
    expect(parseMinRatingParam("5")).toBeNull();
    expect(parseMinRatingParam("4.0")).toBeNull();
    expect(parseMinRatingParam("abc")).toBeNull();
    expect(parseMinRatingParam(undefined)).toBeNull();
    expect(parseMinRatingParam(null)).toBeNull();
  });
});

describe("加权搜索：标签匹配（W-A 新增）", () => {
  it("搜标签词命中带该标签的平台，不命中无关平台", () => {
    expect(filterPlatforms(FIXTURES, "defi", opts).map((p) => p.slug)).toEqual([
      "1inch",
      "uniswap",
    ]);
    expect(filterPlatforms(FIXTURES, "sportsbook", opts).map((p) => p.slug)).toEqual([
      "stake",
    ]);
  });

  it("不传 tagNamesBySlug 时标签词搜不到（不静默回退到简介匹配）", () => {
    const noTagOpts = {
      categoryLabel: (p: SearchablePlatform) => CATEGORY_LABEL[p.category] ?? p.category,
    };
    expect(filterPlatforms(FIXTURES, "sportsbook", noTagOpts)).toHaveLength(0);
  });

  it("标签子串命中：搜 spot 命中带 Spot 标签的平台", () => {
    const slugs = filterPlatforms(FIXTURES, "spot", opts).map((p) => p.slug);
    expect(slugs).toContain("binance");
    expect(slugs).toContain("okx");
    expect(slugs).not.toContain("stake");
  });
});

describe("加权搜索：整串别名加分（W-A 新增）", () => {
  it("搜 okex（OKX 别名）时 OKX 排第一", () => {
    expect(filterPlatforms(FIXTURES, "okex", opts)[0]?.slug).toBe("okx");
  });

  it("搜 1 inch（多词别名）时 1inch 排第一", () => {
    expect(filterPlatforms(FIXTURES, "1 inch", opts)[0]?.slug).toBe("1inch");
  });

  it("精确名仍优先于别名：搜 okx 时 OKX 第一", () => {
    expect(filterPlatforms(FIXTURES, "okx", opts)[0]?.slug).toBe("okx");
  });
});

describe("排序口径不变（评分 → sort_order → 评价数）", () => {
  const items: SortablePlatform[] = [
    { rating: 4.5, reviewCount: 100, clicks: 5, sortOrder: 30, updatedAt: "2026-01-01", name: "B" },
    { rating: 4.5, reviewCount: 3, clicks: 9, sortOrder: 10, updatedAt: "2026-01-03", name: "A" },
    { rating: null, reviewCount: 999, clicks: 99, sortOrder: 5, updatedAt: "2026-01-02", name: "C" },
    { rating: 4.8, reviewCount: 1, clicks: 1, sortOrder: 99, updatedAt: "2026-01-01", name: "D" },
  ];

  it("默认 rating：同分 sort_order 优先于评价数，null 评分最低", () => {
    expect(sortPlatformItems(items, parseSortParam(undefined)).map((p) => p.name)).toEqual([
      "D",
      "A",
      "B",
      "C",
    ]);
  });

  it("非法 sort 参数回落后仍按 rating 口径排", () => {
    expect(sortPlatformItems(items, parseSortParam("bogus")).map((p) => p.name)).toEqual([
      "D",
      "A",
      "B",
      "C",
    ]);
  });

  it("clicks/latest/name 切换生效", () => {
    expect(sortPlatformItems(items, parseSortParam("clicks")).map((p) => p.name)).toEqual([
      "C",
      "A",
      "B",
      "D",
    ]);
    expect(sortPlatformItems(items, parseSortParam("latest")).map((p) => p.name)).toEqual([
      "A",
      "C",
      "B",
      "D",
    ]);
    expect(sortPlatformItems(items, parseSortParam("name")).map((p) => p.name)).toEqual([
      "A",
      "B",
      "C",
      "D",
    ]);
  });

  it("评分筛选：≥4.5 留 4.5 分以上三家并按评分口径排；无评分（null）不入选", () => {
    const min = parseMinRatingParam("4.5")!;
    const kept = items.filter((p) => p.rating !== null && p.rating >= min);
    // C 的 rating 为 null，不入选；A/B 的 4.5 分满足 ≥4.5。
    expect(kept.map((p) => p.name)).toEqual(["B", "A", "D"]);
    expect(sortPlatformItems(kept, "rating").map((p) => p.name)).toEqual([
      "D",
      "A",
      "B",
    ]);
    const min4 = parseMinRatingParam("4")!;
    expect(
      sortPlatformItems(
        items.filter((p) => p.rating !== null && p.rating >= min4),
        "rating",
      ).map((p) => p.name),
    ).toEqual(["D", "A", "B"]);
  });
});

describe("组合管线：分类筛选 → 搜索 → 排序（页面逻辑等价物）", () => {
  it("dex 分类内搜 defi：只剩 dex 平台，按匹配分排", () => {
    const base = FIXTURES.filter((p) => p.category === "dex");
    const ranked = searchPlatforms(base, "defi", opts);
    expect(ranked.map((r) => r.platform.slug)).toEqual(["1inch", "uniswap"]);
  });

  it("cex 分类内搜 spot：两家都在，名称排序可切", () => {
    const base = FIXTURES.filter((p) => p.category === "cex");
    const found = filterPlatforms(base, "spot", opts);
    const sortable: SortablePlatform[] = found.map((p) => ({
      rating: null,
      reviewCount: 0,
      clicks: 0,
      sortOrder: 0,
      updatedAt: null,
      name: p.name,
    }));
    expect(sortPlatformItems(sortable, "name").map((p) => p.name)).toEqual([
      "Binance",
      "OKX",
    ]);
  });

  it("搜不到时返回空数组（页面据此显示空态，不编结果）", () => {
    expect(filterPlatforms(FIXTURES, "zzz-no-such-platform", opts)).toHaveLength(0);
    expect(searchPlatforms(FIXTURES, "   ", opts)).toHaveLength(0);
  });
});
