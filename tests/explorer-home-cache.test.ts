/**
 * Explorer 价格快照 5 分钟年龄上限测试（修法 A，2026-12-04）。
 *
 * 根因 D：Explorer 快照在 unstable_cache 里冻结约 3 小时未刷新（再验证
 * 走 DO 队列被 10 秒超时掐断）。护栏：取到缓存数据后检查 prices.fetchedAt，
 * 超过 5 分钟即把 prices 置 null、market 置 {}，页内按既有“暂无报价”空态
 * 显示，不展示过期价格；只动价格段，高度/区块不动；超龄不内联重取。
 *
 * 纯函数测试：capStaleExplorerPrices 不取数、不访问网络、不碰 unstable_cache。
 */
import { describe, expect, it } from "vitest";
import {
  capStaleExplorerPrices,
  EXPLORER_PRICES_MAX_AGE_MS,
  type ExplorerHomeData,
} from "@/lib/explorer-home-cache";

const NOW = Date.parse("2026-12-04T10:00:00.000Z");

function fixture(fetchedAt: string | null): ExplorerHomeData {
  return {
    heights: { eth: 12345678, btc: 870000 },
    blocks: [
      {
        height: 12345678,
        hash: "0xabc",
        timestamp: "2026-12-04T09:59:00.000Z",
        txCount: 100,
        producer: null,
        source: "etherscan",
        fetchedAt: "2026-12-04T09:59:30.000Z",
      },
    ],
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
          },
    market: { bitcoin: { marketCap: 1e12, circulatingSupply: 19e6 } },
  };
}

describe("capStaleExplorerPrices（Explorer 价格 5 分钟年龄上限）", () => {
  it("年龄上限常量为 5 分钟", () => {
    expect(EXPLORER_PRICES_MAX_AGE_MS).toBe(5 * 60 * 1000);
  });

  it("fetchedAt 超过 5 分钟 → prices 置 null、market 置 {}", () => {
    const data = fixture("2026-12-04T09:54:00.000Z"); // 6 分钟前
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).toBeNull();
    expect(out.market).toEqual({});
  });

  it("fetchedAt 在 5 分钟内 → 价格保留", () => {
    const data = fixture("2026-12-04T09:56:00.000Z"); // 4 分钟前
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).not.toBeNull();
    expect(out.prices?.prices.bitcoin).toEqual({ usd: 52000, change24h: -1.1, volume24h: 1e9 });
    expect(out.market).toEqual({ bitcoin: { marketCap: 1e12, circulatingSupply: 19e6 } });
  });

  it("fetchedAt 恰好 5 分钟 → 保留（边界含内）", () => {
    const data = fixture("2026-12-04T09:55:00.000Z"); // 正好 5 分钟
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).not.toBeNull();
  });

  it("超龄时高度/区块原样保留，只丢价格段", () => {
    const data = fixture("2026-12-04T09:00:00.000Z"); // 1 小时前
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).toBeNull();
    expect(out.heights).toEqual({ eth: 12345678, btc: 870000 });
    expect(out.blocks).toHaveLength(1);
    expect(out.blocksFailed).toBe(false);
  });

  it("prices 本已是 null → 原样返回", () => {
    const data = fixture(null);
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).toBeNull();
    expect(out.market).toEqual({ bitcoin: { marketCap: 1e12, circulatingSupply: 19e6 } });
  });

  it("fetchedAt 无法解析 → 保留价格（不因护栏误伤）", () => {
    const data = fixture("not-a-date");
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).not.toBeNull();
  });
});

describe("capStaleExplorerPrices 服务时重标 stale（2026-12-05 全局兜底跟进）", () => {
  it("fetchedAt 4 分钟前 → 价格保留，但标 stale（30 秒–5 分钟窗口）", () => {
    const data = fixture("2026-12-04T09:56:00.000Z"); // 4 分钟前
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).not.toBeNull();
    expect(out.prices?.stale).toBe(true);
    expect(out.prices?.prices.bitcoin).toEqual({ usd: 52000, change24h: -1.1, volume24h: 1e9 });
    expect(out.market).toEqual({ bitcoin: { marketCap: 1e12, circulatingSupply: 19e6 } });
  });

  it("fetchedAt 20 秒前 → 不标 stale", () => {
    const data = fixture("2026-12-04T09:59:40.000Z"); // 20 秒前
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).not.toBeNull();
    expect(out.prices?.stale).toBeFalsy();
  });

  it("fetchedAt 恰好 30 秒 → 不标 stale（边界含内）", () => {
    const data = fixture("2026-12-04T09:59:30.000Z"); // 正好 30 秒
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices).not.toBeNull();
    expect(out.prices?.stale).toBeFalsy();
  });

  it("fetchedAt 31 秒前 → 标 stale", () => {
    const data = fixture("2026-12-04T09:59:29.000Z"); // 31 秒前
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices?.stale).toBe(true);
  });

  it("重标时高度/区块/market 原样保留，只改 stale 标记", () => {
    const data = fixture("2026-12-04T09:58:00.000Z"); // 2 分钟前
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices?.stale).toBe(true);
    expect(out.heights).toEqual({ eth: 12345678, btc: 870000 });
    expect(out.blocks).toHaveLength(1);
    expect(out.market).toEqual({ bitcoin: { marketCap: 1e12, circulatingSupply: 19e6 } });
  });

  it("本已 stale 的条目 → 保持 stale，不重复改写", () => {
    const data = fixture("2026-12-04T09:58:00.000Z");
    if (data.prices) data.prices.stale = true;
    const out = capStaleExplorerPrices(data, NOW);
    expect(out.prices?.stale).toBe(true);
    expect(out.prices).toBe(data.prices);
  });
});
