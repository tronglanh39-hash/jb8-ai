/**
 * JB8.ai 多链浏览器（V3.8 P0-4，D 组）测试。
 * 全部为 hermetic 单元测试：上游 fetch 均以 vi.stubGlobal 模拟，不访问真实网络。
 * 真实链上接通情况见 docs/CHAIN_STATUS_V3.8.md（curl 实测记录），不在此重复。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { CHAIN_IDS20, CHAIN_METAS, USDT_CONTRACTS20, detectQuery20, isChainId20 } from "@/lib/chains/types";
import { blake2b } from "@/lib/chains/blake2b";
import { blake2_128, decodeSystemAccount, ss58DecodeToPubkey, ss58EncodeFromPubkey, twox128 } from "@/lib/chains/substrate";
import { getPrices, getVolumes } from "@/lib/chains/price";
import { directionOfMulti } from "@/lib/chains/common";
import { queryChain20, getLatestHeight20 } from "@/lib/chains";
import { createEvmAdapter20 } from "@/lib/chains/evm";
import { DEFAULT_ENDPOINTS } from "@/lib/chains/config";
import { createBlockcypherAdapter, createMempoolAdapter } from "@/lib/chains/utxo";
import { polkadotAdapter } from "@/lib/chains/polkadot";
import { decodeTrc20TransferData, tronAdapter20, tronHexToBase58 } from "@/lib/chains/wrapped";
import { ChainError } from "@/lib/blockchain/types";

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Kraken OHLC 小时线 mock（2026-12-04 A1）：两根线——收盘时间恰为 24h 前
 * 的那根收盘价为 refClose，当刻收盘价为 lastClose。fromKraken 取收盘
 * 时间最接近 24h 前的线，故 Kraken 涨跌幅 = (lastClose - refClose) / refClose。
 * mock 按 URL 中的 OHLC 区分（须在 Kraken Ticker 分支之前判断）。
 */
function krakenOhlcResponse(refClose: number, lastClose: number): unknown {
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
}

describe("21 链注册表（计划称 20 条，实际清单为 21 条，见 docs/CHAIN_STATUS_V3.8.md）", () => {
  it("共 21 条链，分三批：6 / 5 / 10", () => {
    expect(CHAIN_IDS20).toHaveLength(21);
    expect(new Set(CHAIN_IDS20).size).toBe(21);
    const batches = CHAIN_IDS20.map((id) => CHAIN_METAS[id].batch);
    expect(batches.filter((b) => b === 1)).toHaveLength(6);
    expect(batches.filter((b) => b === 2)).toHaveLength(5);
    expect(batches.filter((b) => b === 3)).toHaveLength(10);
  });
  it("每条链都有名称、符号、数据源、示例地址与 Token 支持说明", () => {
    for (const id of CHAIN_IDS20) {
      const m = CHAIN_METAS[id];
      expect(m.name.length).toBeGreaterThan(0);
      expect(m.symbol.length).toBeGreaterThan(0);
      expect(m.source.length).toBeGreaterThan(0);
      expect(m.exampleAddress.length).toBeGreaterThan(0);
      expect(["full", "partial", "none"]).toContain(m.tokenSupport);
      expect(m.tokenSupportNote.length).toBeGreaterThan(0);
      expect(isChainId20(id)).toBe(true);
    }
    expect(isChainId20("unknown-chain")).toBe(false);
  });
  it("USDT 三条链合约地址各不相同", () => {
    const values = Object.values(USDT_CONTRACTS20).map((v) => v.toLowerCase());
    expect(new Set(values).size).toBe(values.length);
    expect(USDT_CONTRACTS20.eth).toBe("0xdAC17F958D2ee523a2206206994597C13D831ec7");
    expect(USDT_CONTRACTS20.tron).toBe("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t");
    expect(USDT_CONTRACTS20.bsc).toBe("0x55d398326f99059fF775485246999027B3197955");
  });
});

describe("detectQuery20 输入识别", () => {
  it("BTC / LTC / DOGE / TRON 地址按前缀区分", () => {
    expect(detectQuery20("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa")).toEqual({ chain: "btc", type: "address" });
    expect(detectQuery20("LYhttvnKawAv6RcHQ4eBkNtifuiEA99PFe")).toEqual({ chain: "litecoin", type: "address" });
    expect(detectQuery20("DQyfNhuqN9mseL9YmgW8Sh7GNDjUn6oC1R")).toEqual({ chain: "dogecoin", type: "address" });
    expect(detectQuery20("T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb")).toEqual({ chain: "tron", type: "address" });
  });
  it("0x 40 位地址无法区分 EVM 链，只返回类型（由结果页选链）", () => {
    expect(detectQuery20("0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045")).toEqual({ type: "address" });
  });
  it("TON / Cosmos / Cardano / Stellar / XRP / NEAR 地址", () => {
    expect(detectQuery20("EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c")).toEqual({ chain: "ton", type: "address" });
    expect(detectQuery20("cosmos1hsk6jryyqjfhp5dhc55tc9jtckygx0eph6dd02")).toEqual({ chain: "cosmos", type: "address" });
    expect(detectQuery20("addr1q92vx998ze8f33r40xe09x2g9ryrjkx0xff80dr5tdjk7qjlcm6syyknm87ntldaxg2nqvvdp6fry4g9y4phkeue0nmsegchle")).toEqual({ chain: "cardano", type: "address" });
    expect(detectQuery20("GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H")).toEqual({ chain: "stellar", type: "address" });
    expect(detectQuery20("r9cZA1mLK5R5Am25ArfXFmqgNwjZgnfk59")).toEqual({ chain: "xrp", type: "address" });
    expect(detectQuery20("poolv1.near")).toEqual({ chain: "near", type: "address" });
    expect(detectQuery20("near")).toEqual({ chain: "near", type: "address" });
  });
  it("Polkadot SS58 地址（47–48 字符）", () => {
    expect(detectQuery20("16P6nQ6oigiaVm3GwvSLsNgDhmVpy23YRU5TiRPeQGShjRsi")).toEqual({ chain: "polkadot", type: "address" });
  });
  it("Solana 地址与签名、区块高度、交易哈希", () => {
    expect(detectQuery20("4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM")).toEqual({ chain: "solana", type: "address" });
    expect(detectQuery20("123456")).toEqual({ type: "block" });
    expect(detectQuery20("a".repeat(64))).toEqual({ type: "tx" });
  });
  it("Aptos 短地址 0x1", () => {
    expect(detectQuery20("0x1")).toEqual({ chain: "aptos", type: "address" });
  });
  it("无法识别的输入返回 null", () => {
    expect(detectQuery20("hello world")).toBeNull();
    expect(detectQuery20("")).toBeNull();
  });
});

describe("Substrate 工具（Polkadot）", () => {
  it("Twox128('System') 与实测一致", () => {
    expect(twox128("System").toString("hex")).toBe("26aa394eea5630e07c48ae0c9558cef7");
  });
  it("blake2_128('') = 摘要长度 16 的 Blake2b（与 hashlib 一致）", () => {
    // python hashlib.blake2b(b'', digest_size=16).hexdigest()
    expect(blake2_128(Buffer.alloc(0)).toString("hex")).toBe("cae66941d9efbd404e4d88758ea67670");
  });
  it("blake2_128(实测账户公钥) = 存储键中间段（state_getKeysPaged 实测）", () => {
    const pubkey = Buffer.from("ee080855f606cce66bdfffb8a73c54a440fa4a4ea1f9a487b7e2dadedaac205b", "hex");
    expect(blake2_128(pubkey).toString("hex")).toBe("000c143d12a73a70464df3694fdcc75a");
  });
  it("blake2b 64 字节摘要空输入与 hashlib 一致", () => {
    expect(blake2b(Buffer.alloc(0), 64).toString("hex").slice(0, 32)).toBe("786a02f742015903c6c6fd852552d272");
  });
  it("SS58 编解码往返：示例地址对应实测账户公钥", () => {
    const pubkey = Buffer.from("ee080855f606cce66bdfffb8a73c54a440fa4a4ea1f9a487b7e2dadedaac205b", "hex");
    expect(ss58EncodeFromPubkey(pubkey)).toBe("16P6nQ6oigiaVm3GwvSLsNgDhmVpy23YRU5TiRPeQGShjRsi");
    expect(ss58DecodeToPubkey("16P6nQ6oigiaVm3GwvSLsNgDhmVpy23YRU5TiRPeQGShjRsi").toString("hex")).toBe(
      "ee080855f606cce66bdfffb8a73c54a440fa4a4ea1f9a487b7e2dadedaac205b",
    );
  });
  it("SS58 校验和错误抛错", () => {
    expect(() => ss58DecodeToPubkey("16P6nQ6oigiaVm3GwvSLsNgDhmVpy23YRU5TiRPeQGShjRsj")).toThrow();
  });
  it("System Account SCALE 解码：实测存储值 free=25602365886 planck", () => {
    const hex =
      "0x01000000010000000100000000000000be1905f605000000000000000000000080ea5da92e00000000000000000000000000000000000000000000000000000000000000000000000000000000000080";
    const decoded = decodeSystemAccount(hex);
    expect(decoded.nonce).toBe(1);
    expect(decoded.free).toBe(BigInt("25602365886"));
  });
});

describe("行情报价：CoinGecko 主 + Binance 备", () => {
  it("CoinGecko 成功时用 CoinGecko", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ bitcoin: { usd: 60000, usd_24h_change: 1.5 } }),
      ),
    );
    const res = await getPrices(["bitcoin"]);
    expect(res.source).toBe("coingecko");
    // CoinGecko simple/price 无成交量字段 → volume24h 为 null（成交量由
    // /api/market 的 /coins/markets 主路映射 total_volume，见 tests/market.test.ts）。
    expect(res.prices.bitcoin).toEqual({ usd: 60000, change24h: 1.5, volume24h: null });
  });
  it("CoinGecko 失败时用 Binance 补（api.binance.com 失败 → data-api.binance.vision 成功）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) throw new Error("network down");
        if (url.includes("api.binance.com")) return new Response("restricted", { status: 451 });
        return jsonResponse([{ symbol: "ETHUSDT", lastPrice: "1900", priceChangePercent: "-1.0", quoteVolume: "1234567" }]);
      }),
    );
    const res = await getPrices(["ethereum"]);
    expect(res.source).toBe("binance");
    // Binance quoteVolume 为单所 USDT 成交额 ≈ USD 成交额。
    expect(res.prices.ethereum).toEqual({ usd: 1900, change24h: -1, volume24h: 1234567 });
  });
  it("两源都失败时返回 null（前端显示“暂无报价”），不编造", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const res = await getPrices(["litecoin"]);
    expect(res.prices.litecoin).toBeNull();
  });
  it("CoinGecko 与 Binance 都失败时用 CoinPaprika 兜底（2026-11-25 质量审计：Workers 出口前两者均不可用）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 67.5, percent_change_24h: 2.5, volume_24h: 1000 } } });
        }
        throw new Error("network down");
      }),
    );
    const res = await getPrices(["solana"]);
    expect(res.source).toBe("coinpaprika");
    // CoinPaprika volume_24h 为全市场 USD 成交额，须带回（B 组 2026-11-25 成交量修复）。
    expect(res.prices.solana).toEqual({ usd: 67.5, change24h: 2.5, volume24h: 1000 });
  });
  it("CoinGecko 部分缺价时 CoinPaprika 补位，source 记 mixed（P1 E-6：多源取中位数）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) {
          return jsonResponse({ tron: { usd: 0.3, usd_24h_change: 0.5 } });
        }
        if (url.includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 0.05, percent_change_24h: -1, volume_24h: 500 } } });
        }
        throw new Error("network down");
      }),
    );
    const res = await getPrices(["tron", "dogecoin"]);
    expect(res.source).toBe("mixed");
    // TRON：CoinGecko 0.3 与 CoinPaprika 0.05 的中位数（偶数个取均值）；
    // 涨跌幅同样取中位数；成交量不取中位数（口径不同），取首个可用源。
    expect(res.prices.tron).toEqual({ usd: 0.175, change24h: -0.25, volume24h: 500 });
    expect(res.sources.tron).toBe("mixed");
    // DOGE 只有 CoinPaprika 给价 → 单源值不变。
    expect(res.prices.dogecoin).toEqual({ usd: 0.05, change24h: -1, volume24h: 500 });
    expect(res.sources.dogecoin).toBe("coinpaprika");
  });
  it("P1 E-6：三源报价取中位数（最高/最低源不决定价格）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 60000, usd_24h_change: 1 } });
        }
        if (url.includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 61000, percent_change_24h: 2, volume_24h: 100 } } });
        }
        if (url.includes("OHLC")) {
          // Kraken 涨跌幅走 OHLC 小时线：24h 前基准 58000，最新 59000 → +1.72%。
          return jsonResponse(krakenOhlcResponse(58000, 59000));
        }
        if (url.includes("kraken")) {
          return jsonResponse({ error: [], result: { XBTUSD: { c: ["59000", "1"], o: "58000" } } });
        }
        throw new Error("network down");
      }),
    );
    // 注意：getPrices 有 60s 内存缓存，同一 id 组合在同一文件内会互相
    // 命中；本用例用 ["bitcoin", "litecoin"] 组合与前面的 ["bitcoin"] 用例隔离。
    const res = await getPrices(["bitcoin", "litecoin"]);
    // 中位数 60000（CoinGecko 值）；涨跌幅中位数为 Kraken 值 (59000-58000)/58000；
    // source 记 mixed；成交量取首个可用源（Paprika 100）。
    expect(res.prices.bitcoin?.usd).toBeCloseTo(60000);
    expect(res.prices.bitcoin?.change24h).toBeCloseTo((100 / 58), 4);
    expect(res.prices.bitcoin?.volume24h).toBe(100);
    expect(res.source).toBe("mixed");
    expect(res.sources.bitcoin).toBe("coingecko");
  });
  it("P1 E-6：断开任一源后价格仍返回（单源故障自动回退）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) throw new Error("gecko down");
        if (url.includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 0.29, percent_change_24h: 0.5, volume_24h: 10 } } });
        }
        if (url.includes("OHLC")) {
          return jsonResponse(krakenOhlcResponse(0.3, 0.31));
        }
        if (url.includes("kraken")) {
          return jsonResponse({ error: [], result: { TRXUSD: { c: ["0.31", "1"], o: "0.30" } } });
        }
        throw new Error("network down");
      }),
    );
    const res = await getPrices(["tron"]);
    // 两源均值 (0.29+0.31)/2 = 0.30；CoinGecko 故障不影响返回。
    expect(res.prices.tron?.usd).toBeCloseTo(0.3);
    expect(res.source).toBe("mixed");
    expect(res.sources.tron).toBe("mixed");
  });
  it("TON 不走 CoinPaprika（其 TON 条目错标为 GRAM，不可靠），只走 CoinGecko/Binance", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coinpaprika")) throw new Error("must not call paprika for TON");
        if (url.includes("coingecko")) {
          return jsonResponse({ "the-open-network": { usd: 0.91, usd_24h_change: 0.1 } });
        }
        throw new Error("network down");
      }),
    );
    const res = await getPrices(["the-open-network"]);
    expect(res.source).toBe("coingecko");
    expect(res.prices["the-open-network"]).toEqual({ usd: 0.91, change24h: 0.1, volume24h: null });
  });
  it("CoinGecko 与 CoinPaprika 都失败时用 Kraken 兜底", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("OHLC")) {
          // Kraken 涨跌幅走 OHLC 小时线：24h 前基准 0.85，最新 0.9。
          return jsonResponse(krakenOhlcResponse(0.85, 0.9));
        }
        if (url.includes("kraken")) {
          return jsonResponse({ error: [], result: { XRPUSD: { c: ["0.9", "1"], o: "0.85" } } });
        }
        throw new Error("network down");
      }),
    );
    const res = await getPrices(["ripple"]);
    expect(res.source).toBe("kraken");
    expect(res.prices.ripple?.usd).toBeCloseTo(0.9);
    expect(res.prices.ripple?.change24h).toBeCloseTo(((0.9 - 0.85) / 0.85) * 100);
    // 该 mock 未给 v/p 字段 → 成交量为 null（前台隐藏该字段，不显示“—”）。
    expect(res.prices.ripple?.volume24h).toBeNull();
  });
  it("Kraken 成交量 = 24h 基础币成交量 v[1] × 24h VWAP p[1]（B 组 2026-11-25 成交量修复）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("OHLC")) {
          return jsonResponse(krakenOhlcResponse(19, 20));
        }
        if (url.includes("kraken")) {
          return jsonResponse({ error: [], result: { AVAXUSD: { c: ["20", "1"], o: "19", v: ["1000", "2000"], p: ["19.5", "19.8"] } } });
        }
        throw new Error("network down");
      }),
    );
    const res = await getPrices(["avalanche-2"]);
    expect(res.source).toBe("kraken");
    expect(res.prices["avalanche-2"]?.usd).toBeCloseTo(20);
    expect(res.prices["avalanche-2"]?.volume24h).toBeCloseTo(2000 * 19.8);
  });
  it("Kraken p 缺失时成交量退化为 v[1] × 最新价", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("OHLC")) {
          return jsonResponse(krakenOhlcResponse(0.4, 0.5));
        }
        if (url.includes("kraken")) {
          return jsonResponse({ error: [], result: { XLMUSD: { c: ["0.5", "1"], o: "0.4", v: ["100", "300"] } } });
        }
        throw new Error("network down");
      }),
    );
    const res = await getPrices(["stellar"]);
    expect(res.source).toBe("kraken");
    expect(res.prices.stellar?.volume24h).toBeCloseTo(300 * 0.5);
  });
  it("Kraken 也失败时用 Binance 兜底（CoinLore 已于 2026-12-04 踢出，不再请求）", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("binance")) {
          return jsonResponse([{ symbol: "ADAUSDT", lastPrice: "0.14", priceChangePercent: "-2.0", quoteVolume: "12345" }]);
        }
        throw new Error("network down");
      }),
    );
    const res = await getPrices(["cardano"]);
    expect(res.source).toBe("binance");
    // Binance quoteVolume 为单所 USDT 成交额 ≈ USD 成交额。
    expect(res.prices.cardano).toEqual({ usd: 0.14, change24h: -2, volume24h: 12345 });
    expect(seen.some((u) => u.includes("coinlore"))).toBe(false);
  });
  it("离群剔除：冻结源报价偏离共识 >3% 时不计入中位数（2026-12-04 CoinLore 冻结案）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) {
          return jsonResponse({ sui: { usd: 0.66, usd_24h_change: -1.2 } });
        }
        if (url.includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 0.659, percent_change_24h: -1.3, volume_24h: 100 } } });
        }
        if (url.includes("OHLC")) {
          return jsonResponse(krakenOhlcResponse(0.6952, 0.73));
        }
        if (url.includes("kraken")) {
          // 冻结离群值：价格 +10.6%、涨跌约 +5.0%（活源约 -1.2%）。
          // Kraken 涨跌幅走 OHLC 小时线：24h 前基准 0.6952，最新 0.73 → +5.0%。
          return jsonResponse({ error: [], result: { SUIUSD: { c: ["0.73", "1"], o: "0.6952" } } });
        }
        throw new Error("network down");
      }),
    );
    // 缓存隔离：本文件内 ["sui"] 组合首次出现（且无 SUI 适配器用例会复用该缓存）。
    const res = await getPrices(["sui"]);
    // 三源共识中位数 0.66；0.73 偏离 +10.6% 被剔除，剩余两源中位数 (0.659+0.66)/2。
    expect(res.prices.sui?.usd).toBeCloseTo(0.6595);
    // 涨跌幅：-1.3 / -1.2 / +5.0，共识 -1.2；+5.0 偏离 6.2 个百分点被剔除，剩余中位数 -1.25。
    expect(res.prices.sui?.change24h).toBeCloseTo(-1.25);
    expect(res.prices.sui?.volume24h).toBe(100);
    expect(res.sources.sui).toBe("mixed");
  });
  it("离群剔除：涨跌幅离群值单独剔除，价格不受影响", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) {
          return jsonResponse({ near: { usd: 3.55, usd_24h_change: -1.08 } });
        }
        if (url.includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 3.54, percent_change_24h: -1.1, volume_24h: 200 } } });
        }
        if (url.includes("OHLC")) {
          return jsonResponse(krakenOhlcResponse(3.3905, 3.56));
        }
        if (url.includes("kraken")) {
          // Kraken 涨跌幅走 OHLC 小时线：24h 前基准 3.3905，最新 3.56 → +5.0%。
          return jsonResponse({ error: [], result: { NEARUSD: { c: ["3.56", "1"], o: "3.3905" } } });
        }
        throw new Error("network down");
      }),
    );
    // 缓存隔离：本文件内 ["near"] 组合首次出现。
    const res = await getPrices(["near"]);
    // 价格三源 3.54/3.55/3.56 均在 3% 内，全保留，中位数 3.55。
    expect(res.prices.near?.usd).toBeCloseTo(3.55);
    // 涨跌幅：-1.1 / -1.08 / +5.0，共识 -1.08；+5.0 偏离 6.08 个百分点被剔除，剩余中位数 -1.09。
    expect(res.prices.near?.change24h).toBeCloseTo(-1.09);
  });
  it("离群剔除：仅 2 源时无法判定离群值，保持旧行为（取均值）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) {
          return jsonResponse({ cosmos: { usd: 1.13, usd_24h_change: 1 } });
        }
        if (url.includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 1.21, percent_change_24h: 2, volume_24h: 300 } } });
        }
        throw new Error("network down");
      }),
    );
    // 缓存隔离：本文件内 ["cosmos"] 组合首次出现。
    const res = await getPrices(["cosmos"]);
    // 两源相差 7% 仍取均值（不剔除）：无法判定哪边是离群值。
    expect(res.prices.cosmos?.usd).toBeCloseTo(1.17);
  });
  it("A1：Kraken 单源 24h 涨跌走 OHLC 小时线，不用当日开盘价 o", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("OHLC")) {
          // 24h 前基准 90，最新 100 → +11.11%。Ticker 的 o=95 是当日开盘价，
          // 旧算法会算出 +5.26%，新算法须忽略 o。
          return jsonResponse(krakenOhlcResponse(90, 100));
        }
        if (url.includes("kraken")) {
          return jsonResponse({ error: [], result: { LTCUSD: { c: ["100", "1"], o: "95", v: ["1000", "2000"], p: ["99", "99"] } } });
        }
        throw new Error("network down");
      }),
    );
    // 缓存隔离：本文件内 ["litecoin"] 组合首次出现。
    const res = await getPrices(["litecoin"]);
    expect(res.source).toBe("kraken");
    expect(res.prices.litecoin?.usd).toBeCloseTo(100);
    expect(res.prices.litecoin?.change24h).toBeCloseTo(((100 - 90) / 90) * 100, 4);
    expect(res.prices.litecoin?.volume24h).toBeCloseTo(2000 * 99);
    // Kraken 量为单所口径。
    expect(res.volumeScopes.litecoin).toBe("exchange");
  });
  it("A1：Kraken OHLC 取不到时 change24h 置 null，不拿开盘价冒充", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("OHLC")) throw new Error("kraken OHLC down");
        if (url.includes("kraken")) {
          return jsonResponse({ error: [], result: { POLUSD: { c: ["2.5", "1"], o: "2.0" } } });
        }
        throw new Error("network down");
      }),
    );
    // 缓存隔离：本文件内 ["polygon-ecosystem-token"] 组合首次出现。
    const res = await getPrices(["polygon-ecosystem-token"]);
    expect(res.source).toBe("kraken");
    expect(res.prices["polygon-ecosystem-token"]?.usd).toBeCloseTo(2.5);
    // 旧算法会用 o=2.0 算出 +25%；新算法 OHLC 取不到即 null，前台显示“暂无”。
    expect(res.prices["polygon-ecosystem-token"]?.change24h).toBeNull();
  });
  it("A2：2 源涨跌幅分歧 >3 个百分点时取真 24h 口径源的值，不取均值", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) {
          return jsonResponse({ dogecoin: { usd: 0.2, usd_24h_change: -12 } });
        }
        if (url.includes("OHLC")) {
          // Kraken 涨跌幅约 -0.99%（最新 0.21，24h 前基准 0.2121），与 CoinGecko -12% 分歧 11 个百分点。
          return jsonResponse(krakenOhlcResponse(0.2121, 0.21));
        }
        if (url.includes("kraken")) {
          return jsonResponse({ error: [], result: { DOGEUSD: { c: ["0.21", "1"], o: "0.212", v: ["100", "200"], p: ["0.21", "0.21"] } } });
        }
        throw new Error("network down");
      }),
    );
    // 缓存隔离：本文件内 ["dogecoin"] 组合首次出现。
    const res = await getPrices(["dogecoin"]);
    // 价格仍取均值（口径一致）；涨跌幅不取均值（旧算法会给出 -6.5%，谁都没报过）。
    expect(res.prices.dogecoin?.usd).toBeCloseTo(0.205);
    expect(res.prices.dogecoin?.change24h).toBeCloseTo(-12);
    expect(res.source).toBe("mixed");
    // CoinGecko 无量字段，量来自 Kraken 单所。
    expect(res.volumeScopes.dogecoin).toBe("exchange");
  });
  it("A2：2 源均为真 24h 口径且分歧 >3 个百分点时 change24h 置 null", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) {
          return jsonResponse({ optimism: { usd: 1.0, usd_24h_change: -12 } });
        }
        if (url.includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 1.02, percent_change_24h: -1, volume_24h: 500 } } });
        }
        throw new Error("network down");
      }),
    );
    // 缓存隔离：本文件内 ["optimism"] 组合首次出现。
    const res = await getPrices(["optimism"]);
    // 两源均为真 24h 口径，分歧 11 个百分点，无法判定谁冻结 → null，不猜。
    expect(res.prices.optimism?.usd).toBeCloseTo(1.01);
    expect(res.prices.optimism?.change24h).toBeNull();
    // 量来自 Paprika，全市场口径。
    expect(res.volumeScopes.optimism).toBe("market");
  });
  it("A2：2 源涨跌幅分歧 ≤3 个百分点时仍取均值", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) {
          return jsonResponse({ arbitrum: { usd: 1.0, usd_24h_change: 1 } });
        }
        if (url.includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 1.02, percent_change_24h: 2, volume_24h: 500 } } });
        }
        throw new Error("network down");
      }),
    );
    // 缓存隔离：本文件内 ["arbitrum"] 组合首次出现。
    const res = await getPrices(["arbitrum"]);
    // 分歧 1 个百分点，未触发保护，涨跌幅取均值 1.5。
    expect(res.prices.arbitrum?.change24h).toBeCloseTo(1.5);
  });
  it("首页 24h 涨跌幅 Binance 补位：Kraken OHLC 失败 + Binance 重试成功 → change24h 补上，价格/量/来源口径不动", async () => {
    let binanceCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("OHLC")) throw new Error("kraken OHLC down");
        if (url.includes("kraken")) {
          return jsonResponse({ error: [], result: { APTUSD: { c: ["10", "1"], o: "9", v: ["100", "200"], p: ["10", "10"] } } });
        }
        if (url.includes("binance")) {
          binanceCalls += 1;
          // 主路 fromBinance 两次 host 尝试均失败，重试（补位）时成功。
          if (binanceCalls <= 2) throw new Error("binance down");
          return jsonResponse([{ symbol: "APTUSDT", lastPrice: "10.1", priceChangePercent: "-3.5", quoteVolume: "999" }]);
        }
        throw new Error("network down");
      }),
    );
    // 缓存隔离：本文件内 ["aptos"] 组合首次出现。
    const res = await getPrices(["aptos"]);
    expect(res.source).toBe("kraken");
    expect(res.prices.aptos?.usd).toBeCloseTo(10);
    expect(res.prices.aptos?.change24h).toBeCloseTo(-3.5);
    // 价格仍走 Kraken，成交量仍为 Kraken 单所量，来源口径不变。
    expect(res.prices.aptos?.volume24h).toBeCloseTo(2000);
    expect(res.sources.aptos).toBe("kraken");
    expect(res.volumeScopes.aptos).toBe("exchange");
  });
  it("首页 24h 涨跌幅 Binance 补位：Binance 也失败 → change24h 仍 null，不编数", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("OHLC")) throw new Error("kraken OHLC down");
        if (url.includes("kraken")) {
          return jsonResponse({ error: [], result: { DOTUSD: { c: ["5", "1"], o: "4.5", v: ["10", "20"], p: ["5", "5"] } } });
        }
        throw new Error("network down");
      }),
    );
    // 缓存隔离：本文件内 ["polkadot"] 组合首次出现。
    const res = await getPrices(["polkadot"]);
    expect(res.source).toBe("kraken");
    expect(res.prices.polkadot?.usd).toBeCloseTo(5);
    expect(res.prices.polkadot?.change24h).toBeNull();
  });
  it("首页 24h 涨跌幅 Binance 补位：Kraken OHLC 成功 → 不走 Binance 补位（不额外调 Binance）", async () => {
    let binanceCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("OHLC")) {
          return jsonResponse(krakenOhlcResponse(90, 100));
        }
        if (url.includes("kraken")) {
          return jsonResponse({
            error: [],
            result: {
              APTUSD: { c: ["100", "1"], o: "95" },
              DOTUSD: { c: ["100", "1"], o: "95" },
            },
          });
        }
        if (url.includes("binance")) {
          binanceCalls += 1;
          throw new Error("binance down");
        }
        throw new Error("network down");
      }),
    );
    // 缓存隔离：本文件内 ["aptos", "polkadot"] 组合首次出现。
    const res = await getPrices(["aptos", "polkadot"]);
    expect(res.prices.aptos?.change24h).toBeCloseTo(((100 - 90) / 90) * 100, 4);
    expect(res.prices.polkadot?.change24h).toBeCloseTo(((100 - 90) / 90) * 100, 4);
    // 主路 fromBinance 仅两次 host 尝试，补位未再调 Binance。
    expect(binanceCalls).toBe(2);
  });
  it("getVolumes 穷举取量：首源量为 null 时继续问下一源（B 组第二批）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 58000, percent_change_24h: 1, volume_24h: null } } });
        }
        if (url.includes("kraken")) {
          // 2026-12-04 预算修复：Kraken Ticker 一次批量问两对，响应须按
          // 实际键名分行（BTC→XXBTZUSD、TON→TONUSD），旧 ANYUSD 单行
          // 靠“取第一个值”已不再成立。
          const row = { c: ["20", "1"], o: "19", v: ["1000", "2000"], p: ["19.5", "19.8"] };
          return jsonResponse({ error: [], result: { XXBTZUSD: row, TONUSD: row } });
        }
        throw new Error("network down");
      }),
    );
    // Paprika 有价无量 → Kraken v[1]×p[1] 补量；TON 亦先走 Paprika（2026-12-05
    // 已映射），本桩量为 null 故同样落到 Kraken。
    // 两处量均来自 Kraken 单所，口径 scope 均为 "exchange"（2026-12-04 A2）。
    const volumes = await getVolumes(["bitcoin", "the-open-network"]);
    expect(volumes.bitcoin.volume).toBeCloseTo(2000 * 19.8);
    expect(volumes.bitcoin.scope).toBe("exchange");
    expect(volumes["the-open-network"].volume).toBeCloseTo(2000 * 19.8);
    expect(volumes["the-open-network"].scope).toBe("exchange");
  });
  it("getVolumes 全源无量时返回 null，不编造", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const volumes = await getVolumes(["bitcoin"]);
    expect(volumes.bitcoin.volume).toBeNull();
    expect(volumes.bitcoin.scope).toBeNull();
  });
  it("getVolumes：Paprika 有量时口径为全市场 market", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 58000, percent_change_24h: 1, volume_24h: 84000000000 } } });
        }
        throw new Error("network down");
      }),
    );
    const volumes = await getVolumes(["bitcoin"]);
    expect(volumes.bitcoin.volume).toBe(84000000000);
    expect(volumes.bitcoin.scope).toBe("market");
  });
});

describe("queryChain20 入口校验", () => {
  it("不支持的链 → 400", async () => {
    await expect(queryChain20("unknown", "address", "abc")).rejects.toMatchObject({
      code: "INVALID_INPUT",
      status: 400,
    });
  });
  it("空查询 → 400", async () => {
    await expect(queryChain20("btc", "address", "   ")).rejects.toMatchObject({
      code: "INVALID_INPUT",
      status: 400,
    });
  });
  it("非法区块高度 → 400", async () => {
    await expect(queryChain20("btc", "block", "-5")).rejects.toMatchObject({
      code: "INVALID_INPUT",
      status: 400,
    });
  });
});

describe("EVM 适配器（mock RPC）", () => {
  it("余额 + 主流 Token 余额（无 Etherscan key 时 tx-list 标注不支持）", async () => {
    const adapter = createEvmAdapter20({ chain: "eth", chainIdNumber: 1, source: "Ethereum public RPC", symbol: "ETH" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        if (body.method === "eth_getBalance") {
          return jsonResponse({ jsonrpc: "2.0", id: 1, result: "0xde0b6b3a7640000" });
        }
        if (body.method === "eth_call") {
          // balanceOf：USDT 有余额，其余为 0
          const to = (body.params?.[0]?.to as string | undefined) ?? "";
          if (to.toLowerCase() === "0xdac17f958d2ee523a2206206994597c13d831ec7") {
            return jsonResponse({ jsonrpc: "2.0", id: 1, result: "0x0000000000000000000000000000000000000000000000000000000005f5e100" });
          }
          return jsonResponse({ jsonrpc: "2.0", id: 1, result: "0x0000000000000000000000000000000000000000000000000000000000000000" });
        }
        if (String(url).includes("coingecko")) {
          return jsonResponse({ ethereum: { usd: 2000, usd_24h_change: 0.5 }, tether: { usd: 1, usd_24h_change: 0 } });
        }
        return jsonResponse({ jsonrpc: "2.0", id: 1, result: null });
      }),
    );
    const info = await adapter.getAddress("0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045");
    expect(info.balance).toBe("1");
    expect(info.symbol).toBe("ETH");
    expect(info.notSupported).toContain("tx-list");
    expect(info.tokens).toHaveLength(1);
    expect(info.tokens[0].symbol).toBe("USDT");
    expect(info.tokens[0].balance).toBe("100");
    expect(info.priceUsd).toBe(2000);
    expect(info.totalValueUsd).toBe(2100);
  });

  it("getBlock：笔数取 transactions 数组长度，不再多发计数 RPC（2026-11-30 缺陷修复 §1）", async () => {
    const adapter = createEvmAdapter20({ chain: "eth", chainIdNumber: 1, source: "Ethereum public RPC", symbol: "ETH" });
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (body.method === "eth_getBlockByNumber") {
        return jsonResponse({
          jsonrpc: "2.0",
          id: 1,
          result: {
            number: "0x64",
            hash: `0x${"ab".repeat(32)}`,
            timestamp: "0x692f0000",
            miner: `0x${"00".repeat(20)}`,
            transactions: ["0xaaa", "0xbbb", "0xccc"],
          },
        });
      }
      return jsonResponse({ jsonrpc: "2.0", id: 1, result: null });
    });
    vi.stubGlobal("fetch", fetchMock);
    const block = await adapter.getBlock(100);
    expect(block.height).toBe(100);
    expect(block.txCount).toBe(3);
    expect(block.hash).toBe(`0x${"ab".repeat(32)}`);
    // 整个 getBlock 只发 1 次 RPC：不再调用 eth_getBlockTransactionCountByNumber
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("getBlock：transactions 缺失时回退计数接口（行为不变）", async () => {
    const adapter = createEvmAdapter20({ chain: "eth", chainIdNumber: 1, source: "Ethereum public RPC", symbol: "ETH" });
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (body.method === "eth_getBlockByNumber") {
        return jsonResponse({
          jsonrpc: "2.0",
          id: 1,
          result: { number: "0x64", hash: `0x${"ab".repeat(32)}`, timestamp: "0x692f0000" },
        });
      }
      if (body.method === "eth_getBlockTransactionCountByNumber") {
        return jsonResponse({ jsonrpc: "2.0", id: 1, result: "0x2a" });
      }
      return jsonResponse({ jsonrpc: "2.0", id: 1, result: null });
    });
    vi.stubGlobal("fetch", fetchMock);
    const block = await adapter.getBlock(100);
    expect(block.txCount).toBe(42);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("Mempool 适配器（mock Blockstream）", () => {
  it("BTC 地址余额与交易映射", async () => {
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/address/") && String(url).endsWith("/txs")) {
          return jsonResponse([
            {
              txid: "a".repeat(64),
              status: { confirmed: true, block_height: 900000, block_time: 1700000000 },
              fee: 1000,
              vin: [{ prevout: { scriptpubkey_address: "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa", value: 5000000 } }],
              vout: [{ scriptpubkey_address: "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2", value: 4000000 }],
            },
          ]);
        }
        if (String(url).includes("/address/")) {
          return jsonResponse({
            address: "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa",
            chain_stats: { funded_txo_sum: 5772015277, spent_txo_sum: 0, tx_count: 67595 },
            mempool_stats: { funded_txo_sum: 0, spent_txo_sum: 0, tx_count: 0 },
          });
        }
        if (String(url).includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 60000, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    const info = await adapter.getAddress("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa");
    expect(info.balance).toBe("57.72015277");
    expect(info.txCount).toBe(67595);
    expect(info.txs).toHaveLength(1);
    expect(info.txs[0].status).toBe("confirmed");
    expect(info.txs[0].fee).toBe("0.00001");
    expect(info.totalValueUsd).toBeCloseTo(57.72015277 * 60000, 2);
  });
});

describe("Polkadot 适配器（mock RPC）", () => {
  it("SS58 地址余额来自 System Account 存储（实测存储值）", async () => {
    const storageHex =
      "0x01000000010000000100000000000000be1905f605000000000000000000000080ea5da92e00000000000000000000000000000000000000000000000000000000000000000000000000000000000080";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        if (body.method === "state_getStorage") {
          return jsonResponse({ jsonrpc: "2.0", id: 1, result: storageHex });
        }
        if (String(url).includes("coingecko")) {
          return jsonResponse({ polkadot: { usd: 5, usd_24h_change: 0 } });
        }
        return jsonResponse({ jsonrpc: "2.0", id: 1, result: null });
      }),
    );
    const info = await polkadotAdapter.getAddress("16P6nQ6oigiaVm3GwvSLsNgDhmVpy23YRU5TiRPeQGShjRsi");
    expect(info.balance).toBe("2.5602365886");
    expect(info.symbol).toBe("DOT");
    expect(info.txCount).toBe(1);
    expect(info.notSupported).toContain("tx-list");
    expect(info.totalValueUsd).toBeCloseTo(2.5602365886 * 5, 6);
  });
  it("SS58 校验失败 → 400", async () => {
    await expect(polkadotAdapter.getAddress("not-an-ss58-address")).rejects.toBeInstanceOf(ChainError);
  });
});

describe("TRON 交易/区块（mock /wallet + Tronscan）", () => {
  it("tronHexToBase58：独立 Python 实现校验向量", () => {
    // python hashlib 双 SHA-256 + Base58Check 独立算出：
    // 41 + aa*20 -> TRXcKoEvHr6Y38VMcDYGBEYKznvH3XUX4g
    expect(tronHexToBase58("41" + "aa".repeat(20))).toBe("TRXcKoEvHr6Y38VMcDYGBEYKznvH3XUX4g");
    expect(tronHexToBase58("0x" + "aa".repeat(20))).toBeNull(); // 缺 41 前缀
    expect(tronHexToBase58("not-hex")).toBeNull();
  });
  it("decodeTrc20TransferData：a9059cbb 解出接收方与金额", () => {
    const data =
      "a9059cbb" +
      "000000000000000000000000" + "aa".repeat(20) +
      "00000000000000000000000000000000000000000000000000000000000f4240";
    const decoded = decodeTrc20TransferData(data);
    expect(decoded.to).toBe("TRXcKoEvHr6Y38VMcDYGBEYKznvH3XUX4g");
    expect(decoded.amountRaw).toBe("1000000");
    expect(decodeTrc20TransferData("deadbeef").to).toBeNull();
  });
  it("交易详情：/wallet/gettransactionbyid + 回执（TransferContract）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("gettransactionbyid")) {
          return jsonResponse({
            txID: "abc123",
            raw_data: {
              timestamp: 1795612017000,
              contract: [
                {
                  type: "TransferContract",
                  parameter: {
                    value: {
                      amount: 1000000,
                      owner_address: "41" + "aa".repeat(20),
                      to_address: "41" + "bb".repeat(20),
                    },
                  },
                },
              ],
            },
          });
        }
        if (String(url).includes("gettransactioninfobyid")) {
          return jsonResponse({ id: "abc123", blockNumber: 88312593, fee: 100000, receipt: { result: "SUCCESS" } });
        }
        if (String(url).includes("coingecko")) {
          return jsonResponse({ tron: { usd: 0.3, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    const tx = await tronAdapter20.getTx("abc123");
    expect(tx.hash).toBe("abc123");
    expect(tx.status).toBe("confirmed");
    expect(tx.blockHeight).toBe(88312593);
    expect(tx.amount).toBe("1");
    expect(tx.fee).toBe("0.1");
    expect(tx.from).toBe("TRXcKoEvHr6Y38VMcDYGBEYKznvH3XUX4g");
    expect(tx.isTokenTransfer).toBe(false);
  });
  it("区块详情：/wallet/getblockbynum", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("getblockbynum")) {
          return jsonResponse({
            blockID: "000000000052a1b2c3",
            block_header: { raw_data: { number: 88312593, timestamp: 1795612017000 } },
            transactions: [{}, {}],
          });
        }
        return jsonResponse({});
      }),
    );
    const block = await tronAdapter20.getBlock("88312593");
    expect(block.height).toBe(88312593);
    expect(block.hash).toBe("000000000052a1b2c3");
    expect(block.txCount).toBe(2);
  });
  it("交易详情：TronGrid 失败时换 Tronscan", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("trongrid")) {
          throw new Error("fetch failed");
        }
        if (String(url).includes("transaction-info")) {
          return jsonResponse({
            hash: "abc123",
            block: 88312593,
            timestamp: 1795612017000,
            from: "TFrom",
            to: "TTo",
            amount: "2.5",
            fee: "0.1",
            confirmed: true,
          });
        }
        return jsonResponse({});
      }),
    );
    const tx = await tronAdapter20.getTx("abc123");
    expect(tx.source).toBe("Tronscan");
    expect(tx.blockHeight).toBe(88312593);
    expect(tx.amount).toBe("2.5");
  });
});

describe("E 组修复：UTXO 方向判定与无关交易过滤（mock，复现线上问题 2）", () => {
  const GENESIS = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";
  // 线上实测交易 9cc9edd1… 的简化版：4 个输入（无创世地址），2 个输出，
  // 创世地址在 vout[1]（收 254112 sats），vout[0] 是另一地址。
  const tx9cc9 = {
    txid: "9cc9edd11f8ae17d41c3d3762625c8a36368a4a60be3952962aabe1d75904259",
    status: { confirmed: true, block_height: 977016, block_time: 1795330145 },
    fee: 1881,
    vin: [
      { prevout: { scriptpubkey_address: "bc1qw2h67940cyduthceg4q9edq3q66qdq4rv2gxn8", value: 156940 } },
      { prevout: { scriptpubkey_address: "bc1qw2h67940cyduthceg4q9edq3q66qdq4rv2gxn8", value: 43310 } },
      { prevout: { scriptpubkey_address: "bc1qmv6zv2pupesv74vs8c9h00e0y9q44y5ndpqxum", value: 25795 } },
      { prevout: { scriptpubkey_address: "bc1qw3e7dulptxz7v8v6mxvevqt0nd558uqemczcyj", value: 36688 } },
    ],
    vout: [
      { scriptpubkey_address: "bc1qq6dxc4scgafr6myc73he4nh6w7hy6fuyj6tum4", value: 6740 },
      { scriptpubkey_address: GENESIS, value: 254112 },
    ],
  };
  const unrelatedTx = {
    txid: "f".repeat(64),
    status: { confirmed: true, block_height: 977015, block_time: 1795330000 },
    fee: 500,
    vin: [{ prevout: { scriptpubkey_address: "bc1qotherinput0000000000000000000000000000", value: 100000 } }],
    vout: [{ scriptpubkey_address: "bc1qotheroutput000000000000000000000000000", value: 99000 }],
  };

  it("directionOfMulti：按全部输入/输出判定（in/out/self/unknown）", () => {
    expect(directionOfMulti(["a", "b"], ["c", GENESIS], GENESIS)).toBe("in");
    expect(directionOfMulti([GENESIS, "b"], ["c"], GENESIS)).toBe("out");
    expect(directionOfMulti([GENESIS], [GENESIS], GENESIS)).toBe("self");
    expect(directionOfMulti(["a"], ["c"], GENESIS)).toBe("unknown");
  });

  it("Mempool 适配器：记录全部输入/输出地址，from/to 仍为第 1 个", async () => {
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/address/") && String(url).endsWith("/txs")) {
          return jsonResponse([tx9cc9]);
        }
        if (String(url).includes("/address/")) {
          return jsonResponse({
            address: GENESIS,
            chain_stats: { funded_txo_sum: 5772026550, spent_txo_sum: 0, tx_count: 67596 },
            mempool_stats: { funded_txo_sum: 0, spent_txo_sum: 0, tx_count: 0 },
          });
        }
        if (String(url).includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 58000, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    const info = await adapter.getAddress(GENESIS);
    expect(info.txs).toHaveLength(1);
    expect(info.txs[0].inputAddresses).toHaveLength(4);
    expect(info.txs[0].outputAddresses).toEqual([
      "bc1qq6dxc4scgafr6myc73he4nh6w7hy6fuyj6tum4",
      GENESIS,
    ]);
    expect(info.txs[0].from).toBe("bc1qw2h67940cyduthceg4q9edq3q66qdq4rv2gxn8");
    expect(info.txs[0].to).toBe("bc1qq6dxc4scgafr6myc73he4nh6w7hy6fuyj6tum4");
  });

  it("queryChain20：9cc9 类交易判为转入，与被查地址无关的交易被过滤", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/address/") && String(url).endsWith("/txs")) {
          return jsonResponse([tx9cc9, unrelatedTx]);
        }
        if (String(url).includes("/address/")) {
          return jsonResponse({
            address: GENESIS,
            chain_stats: { funded_txo_sum: 5772026550, spent_txo_sum: 0, tx_count: 67596 },
            mempool_stats: { funded_txo_sum: 0, spent_txo_sum: 0, tx_count: 0 },
          });
        }
        if (String(url).includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 58000, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    const info = await queryChain20("btc", "address", GENESIS, { page: 1 });
    if (info.chain !== "btc" || !("txs" in info)) throw new Error("期望地址结果");
    expect(info.txs).toHaveLength(1);
    expect(info.txs[0].hash).toBe(tx9cc9.txid);
    expect(info.txs[0].direction).toBe("in");
  });

  it("BlockCypher 适配器（DOGE）：同样记录全部输入/输出地址", async () => {
    const adapter = createBlockcypherAdapter("dogecoin", "BlockCypher", "DOGE");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/addrs/")) {
          return jsonResponse({
            address: "DQyfNhuqN9mseL9YmgW8Sh7GNDjUn6oC1R",
            final_balance: 1902339883524,
            n_tx: 2,
            txs: [
              {
                hash: "d".repeat(64),
                block_height: 6472000,
                confirmed: "2026-11-25T00:00:00Z",
                fees: 1000,
                inputs: [{ addresses: ["DInput11111111111111111111111111"] }],
                outputs: [
                  { addresses: ["DOutput1111111111111111111111111"], value: 100 },
                  { addresses: ["DQyfNhuqN9mseL9YmgW8Sh7GNDjUn6oC1R"], value: 200 },
                ],
              },
            ],
          });
        }
        if (String(url).includes("coingecko")) {
          return jsonResponse({ dogecoin: { usd: 0.05, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    const info = await adapter.getAddress("DQyfNhuqN9mseL9YmgW8Sh7GNDjUn6oC1R");
    expect(info.txs).toHaveLength(1);
    expect(info.txs[0].outputAddresses).toContain("DQyfNhuqN9mseL9YmgW8Sh7GNDjUn6oC1R");
    expect(info.txs[0].inputAddresses).toEqual(["DInput11111111111111111111111111"]);
  });
});

describe("E 组修复：TRON / DOGE 最新高度（mock，复现线上问题 3）", () => {
  it("TRON：TronGrid 成功时直接返回，不等 Tronscan 429", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("getnowblock")) {
          return jsonResponse({ block_header: { raw_data: { number: 88316791 } } });
        }
        if (String(url).includes("tronscan")) {
          return jsonResponse({ Error: "request rate exceeded the allowed_rps(3)" });
        }
        return jsonResponse({});
      }),
    );
    await expect(getLatestHeight20("tron")).resolves.toBe(88316791);
  });

  it("TRON：TronGrid 失败时换 Tronscan（并行竞速）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("trongrid")) throw new Error("fetch failed");
        if (String(url).includes("tronscan")) {
          return jsonResponse({ data: [{ number: 88316792 }] });
        }
        return jsonResponse({});
      }),
    );
    await expect(getLatestHeight20("tron")).resolves.toBe(88316792);
  });

  it("TRON：双源均失败时抛 502，不编造高度", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("fetch failed");
      }),
    );
    await expect(getLatestHeight20("tron")).rejects.toMatchObject({ code: "UPSTREAM_ERROR" });
  });

  it("DOGE：BlockCypher 主源成功时直接返回", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("blockcypher")) {
          return jsonResponse({ height: 6472490, hash: "00".repeat(32) });
        }
        return jsonResponse({});
      }),
    );
    await expect(getLatestHeight20("dogecoin")).resolves.toBe(6472490);
  });

  it("DOGE：BlockCypher 429 时换 Blockchair 备用源", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("blockcypher")) {
          return new Response(JSON.stringify({ error: "rate limit" }), {
            status: 429,
            headers: { "content-type": "application/json" },
          });
        }
        if (String(url).includes("blockchair")) {
          // 2026-12-08 错字段修复：链尖高度读 best_block_height，blocks
          // 为区块总数（实测比链尖高约 14.2 万），两值故意错开。
          return jsonResponse({ data: { blocks: 6614533, best_block_height: 6472493 } });
        }
        return jsonResponse({});
      }),
    );
    await expect(getLatestHeight20("dogecoin")).resolves.toBe(6472493);
  });

  it("DOGE：双源均失败时抛 502，不编造高度", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("fetch failed");
      }),
    );
    await expect(getLatestHeight20("dogecoin")).rejects.toMatchObject({ code: "UPSTREAM_ERROR" });
  });
});

describe("BTC 多源回退（mock，复现 Workers 出口 Blockstream 限流/超时）", () => {
  const GENESIS_BTC = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";
  const OTHER_BTC = "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2";
  const TX_HASH = "a".repeat(64);

  const blockchairAddress = {
    data: {
      [GENESIS_BTC]: {
        address: { balance: 10773075189, transaction_count: 67615 },
        transactions: [
          {
            block_id: 977535,
            hash: TX_HASH,
            time: "2026-11-25 12:00:00",
            input_total: 5000000,
            output_total: 4000000,
            fee: 1000,
            inputs: [{ address: GENESIS_BTC, value: 5000000 }],
            outputs: [{ address: OTHER_BTC, value: 4000000 }],
          },
        ],
      },
    },
  };

  const blockchainInfoAddress = {
    address: GENESIS_BTC,
    final_balance: 10773075189,
    n_tx: 67615,
    total_received: 10773075189,
    total_sent: 0,
    txs: [
      {
        hash: TX_HASH,
        ver: 2,
        vin_sz: 1,
        vout_sz: 1,
        size: 200,
        weight: 800,
        fee: 1000,
        time: 1795330000,
        block_height: 977535,
        inputs: [
          {
            sequence: 4294967295,
            witness: "",
            script: "",
            index: 0,
            prev_out: { addr: GENESIS_BTC, value: 5000000, n: 0, script: "", spent: true, tx_index: 1, type: 0 },
          },
        ],
        out: [
          {
            type: 0,
            spent: false,
            value: 4000000,
            n: 0,
            tx_index: 2,
            script: "",
            addr: OTHER_BTC,
          },
        ],
      },
    ],
  };

  it("Blockstream 超时 → Blockchair 接管地址查询（余额/交易映射正确）", async () => {
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("blockstream.info")) throw new Error("fetch failed");
        if (String(url).includes("api.blockchair.com/bitcoin/dashboards/address")) {
          return jsonResponse(blockchairAddress);
        }
        if (String(url).includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 58000, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    const info = await adapter.getAddress(GENESIS_BTC);
    expect(info.source).toBe("Blockchair");
    expect(info.balance).toBe("107.73075189");
    expect(info.txCount).toBe(67615);
    expect(info.txs).toHaveLength(1);
    expect(info.txs[0].hash).toBe(TX_HASH);
    expect(info.txs[0].from).toBe(GENESIS_BTC);
    expect(info.txs[0].to).toBe(OTHER_BTC);
    expect(info.txs[0].amount).toBe("0.04");
    expect(info.notes?.join(" ")).toContain("Blockchair");
  });

  it("Blockstream 与 Blockchair 均失败 → blockchain.info 接管", async () => {
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("blockstream.info")) throw new Error("fetch failed");
        if (String(url).includes("blockchair.com")) {
          return new Response(JSON.stringify({ data: null }), {
            status: 430,
            headers: { "content-type": "application/json" },
          });
        }
        if (String(url).includes("blockchain.info/rawaddr")) {
          return jsonResponse(blockchainInfoAddress);
        }
        if (String(url).includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 58000, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    const info = await adapter.getAddress(GENESIS_BTC);
    expect(info.source).toBe("blockchain.info");
    expect(info.balance).toBe("107.73075189");
    expect(info.txCount).toBe(67615);
    expect(info.txs).toHaveLength(1);
    expect(info.txs[0].hash).toBe(TX_HASH);
    expect(info.txs[0].blockHeight).toBe(977535);
    expect(info.txs[0].timestamp).toBe("2026-11-22T06:46:40.000Z");
  });

  it("三源全失败 → 抛 502，不编造数据", async () => {
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 58000, usd_24h_change: 0 } });
        }
        throw new Error("fetch failed");
      }),
    );
    await expect(adapter.getAddress(GENESIS_BTC)).rejects.toMatchObject({
      code: "UPSTREAM_ERROR",
    });
  });

  it("Blockstream 地址 404 → 直接返回 NOT_FOUND，不触发回退", async () => {
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(String(url));
        // B 轮：Esplora base 已扩为三源，404 是确定性错误，三源都 404、
        // 且不触发 Blockchair / blockchain.info 回退（见 http.ts isDeterministicError）。
        if (
          String(url).includes("blockstream.info") ||
          String(url).includes("mempool.space") ||
          String(url).includes("btcscan.org")
        ) {
          return new Response("not found", { status: 404 });
        }
        if (String(url).includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 58000, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    await expect(adapter.getAddress(GENESIS_BTC)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(seen.some((u) => u.includes("blockchair") || u.includes("blockchain.info"))).toBe(false);
  });

  it("交易详情：Blockstream 失败 → Blockchair 接管", async () => {
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("blockstream.info")) throw new Error("fetch failed");
        if (String(url).includes("api.blockchair.com/bitcoin/dashboards/transaction")) {
          return jsonResponse({
            data: {
              [TX_HASH]: {
                transaction: {
                  block_id: 977535,
                  hash: TX_HASH,
                  time: "2026-11-25 12:00:00",
                  input_total: 5000000,
                  output_total: 4000000,
                  fee: 1000,
                },
                inputs: [{ address: GENESIS_BTC, value: 5000000 }],
                outputs: [{ address: OTHER_BTC, value: 4000000 }],
              },
            },
          });
        }
        return jsonResponse({});
      }),
    );
    const tx = await adapter.getTx(TX_HASH);
    expect(tx.source).toBe("Blockchair");
    expect(tx.hash).toBe(TX_HASH);
    expect(tx.blockHeight).toBe(977535);
    expect(tx.amount).toBe("0.04");
    expect(tx.feeRaw).toBe("1000");
  });

  it("区块查询：Blockstream 失败 → blockchain.info 接管（block-height + rawblock）", async () => {
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        // B 轮：Esplora base 已扩为三源，本用例前提是三源全败，才轮到 blockchain.info。
        if (
          String(url).includes("blockstream.info") ||
          String(url).includes("mempool.space") ||
          String(url).includes("btcscan.org")
        ) {
          throw new Error("fetch failed");
        }
        if (String(url).includes("blockchair.com")) throw new Error("fetch failed");
        if (String(url).includes("blockchain.info/block-height")) {
          return jsonResponse({ blocks: [{ hash: "c".repeat(64), height: 977535 }] });
        }
        if (String(url).includes("blockchain.info/rawblock")) {
          return jsonResponse({
            hash: "c".repeat(64),
            height: 977535,
            time: 1795330000,
            n_tx: 3000,
            size: 1000000,
          });
        }
        return jsonResponse({});
      }),
    );
    const block = await adapter.getBlock(977535);
    expect(block.source).toBe("blockchain.info");
    expect(block.height).toBe(977535);
    expect(block.hash).toBe("c".repeat(64));
    expect(block.txCount).toBe(3000);
  });

  it("最新高度：Blockstream 失败 → Blockchair stats 竞速接管", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("blockstream.info")) throw new Error("fetch failed");
        if (String(url).includes("blockchair.com/bitcoin/stats")) {
          return jsonResponse({ data: { blocks: 977535 } });
        }
        if (String(url).includes("blockchain.info/latestblock")) {
          return jsonResponse({ height: 977535 });
        }
        return jsonResponse({});
      }),
    );
    await expect(getLatestHeight20("btc")).resolves.toBe(977535);
  });
});

describe("集成修复：默认端点不得含已知失效主机（线上实测回归）", () => {
  it("ETH 默认列表不含 llamaprc（525 已死）与 ankr（需 API key），含 drpc 与 1rpc", () => {
    const eth = DEFAULT_ENDPOINTS.eth;
    expect(eth).toContain("https://eth.drpc.org");
    expect(eth).toContain("https://1rpc.io/eth");
    for (const u of eth) {
      expect(u).not.toContain("llamarpc");
      expect(u).not.toContain("ankr.com");
    }
  });

  it("全部默认端点不含 ankr 公开端点", () => {
    for (const [chain, urls] of Object.entries(DEFAULT_ENDPOINTS)) {
      for (const u of urls) {
        expect(u, chain).not.toContain("ankr.com");
      }
    }
  });
});
