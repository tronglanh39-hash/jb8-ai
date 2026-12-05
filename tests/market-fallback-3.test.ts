/**
 * 浏览器页价格兜底缺口修复测试（market-fallback-3，2026-12-05）。
 *
 * 根因：capStaleExplorerPrices 把任何超过 5 分钟的价格快照一律置 null，
 * 包括已标 stale、落在 R2 30 分钟窗内的兜底快照——坏相位超 5 分钟后
 * 浏览器页恒全空（2026-12-05 13:04 / 13:09 / 13:19 三轮 live 观测：
 * 首页同期有 R2 旧价，浏览器页 Live Prices 全 “No quote”、21 链卡
 * Price 全 “Not available”）。修法：已标 stale 的兜底价 30 分钟窗内
 * 保留（与 R2 全局兜底同口径，前台据此提示“行情延迟”）；未标 stale
 * 却超 5 分钟的仍置 null（冻结护栏不变）；超 30 分钟一律置 null。
 *
 * 纯函数测试：capStaleExplorerPrices 不取数、不访问网络、不碰 unstable_cache。
 */
import { describe, expect, it } from "vitest";
import {
  capStaleExplorerPrices,
  EXPLORER_PRICES_MAX_AGE_MS,
  type ExplorerHomeData,
} from "@/lib/explorer-home-cache";
import { GLOBAL_SNAPSHOT_MAX_AGE_MS } from "@/lib/market";

const NOW = Date.parse("2026-12-05T10:00:00.000Z");

function fixture(fetchedAt: string | null, stale?: boolean): ExplorerHomeData {
  return {
    heights: { eth: 12345678, btc: 870000 },
    blocks: [],
    blocksFailed: false,
    prices:
      fetchedAt === null
        ? null
        : {
            prices: { bitcoin: { usd: 52000, change24h: -1.1, volume24h: 1e9 } },
            volumeScopes: {},
            source: "kraken",
            sources: { bitcoin: "kraken" },
            fetchedAt,
            ...(stale === undefined ? {} : { stale }),
          },
    market: { bitcoin: { marketCap: 1e12, circulatingSupply: 19e6 } },
  };
}

describe("capStaleExplorerPrices 兜底价保留（market-fallback-3）", () => {
  it("R2 兜底窗常量为 30 分钟（与 globalSnapshotFallback 同口径）", () => {
    expect(GLOBAL_SNAPSHOT_MAX_AGE_MS).toBe(30 * 60 * 1000);
    expect(EXPLORER_PRICES_MAX_AGE_MS).toBe(5 * 60 * 1000);
  });

  it("已标 stale、6 分钟前 → 保留（兜底价不被 5 分钟上限丢弃）", () => {
    const data = fixture("2026-12-05T09:54:00.000Z", true); // 6 分钟前
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).not.toBeNull();
    expect(out.prices?.stale).toBe(true);
    expect(out.prices?.prices.bitcoin).toEqual({ usd: 52000, change24h: -1.1, volume24h: 1e9 });
    expect(out.market).toEqual({ bitcoin: { marketCap: 1e12, circulatingSupply: 19e6 } });
  });

  it("已标 stale、29 分钟前 → 保留", () => {
    const data = fixture("2026-12-05T09:31:00.000Z", true); // 29 分钟前
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).not.toBeNull();
    expect(out.prices?.stale).toBe(true);
    expect(out.prices?.prices.bitcoin).toEqual({ usd: 52000, change24h: -1.1, volume24h: 1e9 });
  });

  it("已标 stale、恰好 30 分钟 → 保留（边界含内，与 R2 读口径一致）", () => {
    const data = fixture("2026-12-05T09:30:00.000Z", true); // 正好 30 分钟
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).not.toBeNull();
    expect(out.prices?.stale).toBe(true);
  });

  it("已标 stale、31 分钟前 → 置 null（R2 窗外）", () => {
    const data = fixture("2026-12-05T09:29:00.000Z", true); // 31 分钟前
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).toBeNull();
    expect(out.market).toEqual({});
  });

  it("未标 stale、6 分钟前 → 置 null（冻结护栏不变）", () => {
    const data = fixture("2026-12-05T09:54:00.000Z"); // 6 分钟前，无 stale 标记
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).toBeNull();
    expect(out.market).toEqual({});
  });

  it("已标 stale、4 分钟前 → 保留且保持 stale", () => {
    const data = fixture("2026-12-05T09:56:00.000Z", true); // 4 分钟前
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).not.toBeNull();
    expect(out.prices?.stale).toBe(true);
    expect(out.prices?.prices.bitcoin).toEqual({ usd: 52000, change24h: -1.1, volume24h: 1e9 });
  });

  it("已标 stale、超 30 分钟时高度/区块保留，只丢价格段", () => {
    const data = fixture("2026-12-05T09:00:00.000Z", true); // 1 小时前
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).toBeNull();
    expect(out.market).toEqual({});
    expect(out.heights).toEqual({ eth: 12345678, btc: 870000 });
    expect(out.blocks).toEqual([]);
    expect(out.blocksFailed).toBe(false);
  });
});
