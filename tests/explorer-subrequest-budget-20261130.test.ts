/**
 * 2026-11-30 生产实拍失败 2 根因回归测试：Explorer 首页冷渲染子请求扇出
 * 超 Workers 单次调用上限 50（实测约 86+ 次）→“最新区块”整栏失败 +
 * 全链价格暂无 + TON 链墙无卡片。修法：首页高度/区块 maxAttempts=1、
 * 报价 lazyPerCoin 分层取价。本文件锁定三件事：
 * 1) lazyPerCoin：批量源全覆盖时不问逐币源；缺价币种只问 Kraken；
 *    Kraken 缺价才问 CoinPaprika（默认并行 5 源行为不变，见 chains.test.ts）。
 * 2) maxAttempts=1：首选节点失败即停，不再故障转移（默认行为不变）。
 * 3) 首页取数模式总扇出：21 高度 + 6 区块 + 1 批报价 ≤ 40 次（上限 50）。
 * 全部为 hermetic 单元测试：上游 fetch 均以 vi.stubGlobal 模拟，不访问真实网络。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { getPrices } from "@/lib/chains/price";
import { getLatestHeight20, listEnabledChains20, queryChain20 } from "@/lib/chains";
import { CHAIN_METAS } from "@/lib/chains/types";

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("lazyPerCoin 分层取价（首页批量取数专用）", () => {
  it("批量源全覆盖时不问 Kraken / CoinPaprika，整批 2 次子请求", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 60000, usd_24h_change: 1 }, ethereum: { usd: 3000, usd_24h_change: 2 } });
        }
        if (url.includes("binance")) {
          return jsonResponse([
            { symbol: "BTCUSDT", lastPrice: "60000", priceChangePercent: "1", quoteVolume: "300" },
            { symbol: "ETHUSDT", lastPrice: "3000", priceChangePercent: "2", quoteVolume: "400" },
          ]);
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const res = await getPrices(["bitcoin", "ethereum"], { lazyPerCoin: true });
    expect(res.prices.bitcoin?.usd).toBeCloseTo(60000);
    expect(res.prices.ethereum?.usd).toBeCloseTo(3000);
    expect(seen.some((u) => u.includes("kraken"))).toBe(false);
    expect(seen.some((u) => u.includes("coinpaprika"))).toBe(false);
    expect(seen).toHaveLength(2);
  });

  it("批量源缺价的币种只问 Kraken（不问已覆盖币种的逐币源），仍缺才问 CoinPaprika", async () => {
    const krakenUrls: string[] = [];
    const paprikaUrls: string[] = [];
    // OHLC 小时线 mock：两根线——收盘时间恰为 24h 前的那根收盘价为 refClose，
    // 当刻收盘价为 lastClose（与 tests/chains.test.ts 的 krakenOhlcResponse 同口径）。
    const ohlcResponse = (refClose: number, lastClose: number): unknown => {
      const nowSec = Math.floor(Date.now() / 1000);
      const target = nowSec - 24 * 3600;
      const candleAt = (closeTime: number, close: number): [number, string, string, string, string, string, string, number] => [
        closeTime - 3600,
        String(close),
        String(close),
        String(close),
        String(close),
        "0",
        "0",
        0,
      ];
      return {
        error: [],
        result: {
          XXBTZUSD: [candleAt(target, refClose), candleAt(nowSec, lastClose)],
          last: nowSec,
        },
      };
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 60000, usd_24h_change: 1 } });
        }
        if (url.includes("binance")) {
          return jsonResponse([{ symbol: "BTCUSDT", lastPrice: "60000", priceChangePercent: "1", quoteVolume: "300" }]);
        }
        if (url.includes("kraken")) {
          krakenUrls.push(url);
          if (url.includes("OHLC")) {
            // ETH/SOL 均为 Live Prices 6 币，OHLC 仍取：24h 前基准 2900，最新 3000。
            return jsonResponse(ohlcResponse(2900, 3000));
          }
          // 2026-12-04 预算修复：Ticker 一次批量问 ETHUSD+SOLUSD；响应只含
          // ETH 行（SOL 模拟 Kraken 缺价，走 Paprika 补位分支）。
          return jsonResponse({ error: [], result: { ETHUSD: { c: ["3000", "1"], o: "2900" } } });
        }
        if (url.includes("coinpaprika")) {
          paprikaUrls.push(url);
          return jsonResponse({ quotes: { USD: { price: 150, percent_change_24h: 1, volume_24h: 50 } } });
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    // bitcoin 批量源已覆盖；ethereum 只缺 Kraken 补；solana 批量源与 Kraken 均缺，Paprika 补。
    const res = await getPrices(["bitcoin", "ethereum", "solana"], { lazyPerCoin: true });
    expect(res.prices.bitcoin?.usd).toBeCloseTo(60000);
    expect(res.prices.ethereum?.usd).toBeCloseTo(3000);
    expect(res.sources.ethereum).toBe("kraken");
    // ETH 为 Live Prices 6 币，Kraken OHLC 仍取，涨跌幅 = (3000-2900)/2900。
    expect(res.prices.ethereum?.change24h).toBeCloseTo((100 / 2900) * 100, 4);
    expect(res.prices.solana?.usd).toBeCloseTo(150);
    expect(res.sources.solana).toBe("coinpaprika");
    // Kraken 只被问了缺价币种（ETHUSD、SOLUSD），已覆盖的 BTC 不问；
    // 2026-12-04 预算修复：Ticker 一次批量（1 次出 ETH+SOL 两币价），
    // OHLC 只取 Live Prices 6 币（ETH 与 SOL 均在其中，各 1 次）。
    expect(krakenUrls).toHaveLength(3);
    expect(krakenUrls.filter((u) => u.includes("Ticker")).length).toBe(1);
    expect(krakenUrls.filter((u) => u.includes("OHLC")).length).toBe(2);
    expect(krakenUrls.some((u) => u.includes("ETHUSD"))).toBe(true);
    expect(krakenUrls.some((u) => u.includes("SOLUSD"))).toBe(true);
    expect(krakenUrls.some((u) => u.includes("XBTUSD"))).toBe(false);
    expect(paprikaUrls).toHaveLength(1);
    expect(paprikaUrls[0]).toContain("sol-solana");
  });
});

describe("maxAttempts=1（首页批量取数专用）", () => {
  it("EVM 高度：首选节点失败即停，不再试其余节点", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls += 1;
        throw new Error("down");
      }),
    );
    await expect(getLatestHeight20("eth", { maxAttempts: 1 })).rejects.toMatchObject({ code: "UPSTREAM_ERROR" });
    expect(calls).toBe(1);
  });

  it("默认不传 maxAttempts 时保持全部节点故障转移（ETH 3 个节点全试）", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls += 1;
        throw new Error("down");
      }),
    );
    await expect(getLatestHeight20("eth")).rejects.toMatchObject({ code: "UPSTREAM_ERROR" });
    expect(calls).toBe(3);
  });
});

describe("首页取数模式总扇出（21 高度 + 6 区块 + 1 批报价）", () => {
  it("批量报价源健康时冷渲染 ≤ 40 次子请求（Workers 上限 50）", async () => {
    const calls: string[] = [];
    const metas = Object.values(CHAIN_METAS);
    const uniqueIds = [...new Set(metas.map((m) => m.coingeckoId))];
    const geckoObj: Record<string, { usd: number; usd_24h_change: number }> = {};
    const binanceRows: { symbol: string; lastPrice: string; priceChangePercent: string; quoteVolume: string }[] = [];
    for (const id of uniqueIds) {
      const meta = metas.find((m) => m.coingeckoId === id)!;
      geckoObj[id] = { usd: 100, usd_24h_change: 1 };
      binanceRows.push({ symbol: meta.binanceSymbol, lastPrice: "100", priceChangePercent: "1", quoteVolume: "100" });
    }
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push(url);
        const body = typeof init?.body === "string" ? init.body : "";
        let method = "";
        try {
          method = (JSON.parse(body).method as string) ?? "";
        } catch {
          method = "";
        }
        // JSON-RPC：EVM / Solana / Polkadot / NEAR / XRP（按 method 区分）。
        if (method === "eth_blockNumber") return jsonResponse({ jsonrpc: "2.0", id: 1, result: "0x10d4f" });
        if (method === "eth_getBlockByNumber") {
          return jsonResponse({
            jsonrpc: "2.0",
            id: 1,
            result: {
              number: "0x10d4f",
              hash: "0xabc",
              timestamp: "0x67300000",
              transactions: [],
              miner: "0x0000000000000000000000000000000000000000",
            },
          });
        }
        if (method === "getSlot") return jsonResponse({ jsonrpc: "2.0", id: 1, result: 123456 });
        if (method === "chain_getHeader") return jsonResponse({ jsonrpc: "2.0", id: 1, result: { number: "0x7b" } });
        if (method === "block") return jsonResponse({ jsonrpc: "2.0", id: 1, result: { header: { height: 123, hash: "abc" } } });
        if (method === "ledger") return jsonResponse({ result: { ledger_index: 123 } });
        // REST：按 host/路径区分。
        if (url.includes("trongrid")) return jsonResponse({ block_header: { raw_data: { number: 123 } } });
        if (url.includes("tronscan")) return jsonResponse({ data: [{ number: 123 }] });
        // 2026-12-08 错字段修复：DOGE 链尖高度读 best_block_height（blocks 为总数）。
        if (url.includes("blockchair.com/dogecoin")) return jsonResponse({ data: { blocks: 124, best_block_height: 123 } });
        if (url.includes("blockchair.com/bitcoin")) return jsonResponse({ data: { blocks: 900000 } });
        if (url.includes("blockchain.info")) return jsonResponse({ height: 900000 });
        if (url.includes("/blocks/tip/height")) return new Response("900000", { status: 200 });
        if (url.includes("toncenter")) return jsonResponse({ ok: true, result: { last: { seqno: 123 } } });
        if (url.includes("sui.io")) return jsonResponse({ data: { checkpoint: { sequenceNumber: 123 } } });
        if (url.includes("aptoslabs")) return jsonResponse({ block_height: "123" });
        if (url.includes("koios")) return jsonResponse([{ block_height: 123 }]);
        if (url.includes("horizon.stellar")) return jsonResponse({ _embedded: { records: [{ sequence: 123 }] } });
        if (url.includes("cosmos")) return jsonResponse({ block: { header: { height: "123" } } });
        if (url.includes("blockcypher")) return jsonResponse({ height: 123 });
        if (url.includes("coingecko")) return jsonResponse(geckoObj);
        if (url.includes("binance")) return jsonResponse(binanceRows);
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );

    const enabled = await listEnabledChains20();
    expect(enabled).toHaveLength(21);
    // 高度：与 page.tsx 相同模式（maxAttempts=1）。
    const heights = new Map<string, number | null>();
    await Promise.all(
      enabled.map(async (meta) => {
        try {
          heights.set(meta.id, await getLatestHeight20(meta.id, { maxAttempts: 1 }));
        } catch {
          heights.set(meta.id, null);
        }
      }),
    );
    expect([...heights.values()].every((h) => typeof h === "number")).toBe(true);
    // 区块：与 page.tsx 相同模式（ETH，6 个，maxAttempts=1）。
    const homeHeight = heights.get("eth") ?? null;
    expect(homeHeight).not.toBeNull();
    const blocks = await Promise.all(
      Array.from({ length: 6 }, (_, i) => (homeHeight as number) - i).map(async (h) => {
        try {
          return await queryChain20("eth", "block", String(h), { maxAttempts: 1 });
        } catch {
          return null;
        }
      }),
    );
    expect(blocks.filter(Boolean)).toHaveLength(6);
    // 报价：与 page.tsx 相同模式（lazyPerCoin）。
    const prices = await getPrices(enabled.map((m) => m.coingeckoId), { lazyPerCoin: true });
    expect(uniqueIds.every((id) => prices.prices[id] !== null)).toBe(true);

    // 高度约 25 次（BTC 一轮 3 路、TRON/DOGE 各 2 路、其余 1 路）+
    // 区块 6 次 + 报价 2 次（批量源全覆盖，逐币源不问）= 约 33 次。
    expect(calls.length).toBeLessThanOrEqual(40);
  });
});
