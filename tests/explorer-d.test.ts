/**
 * JB8.ai 区块链浏览器 D 组（2026-11-25 OKLink 化）测试。
 * 全部为 hermetic 单元测试：上游 fetch 均以 vi.stubGlobal 模拟，不访问真实网络。
 * 真实链上接通情况见 D 组汇报（curl + 实测记录），不在此重复。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { getPrices, priceSourceLabel } from "@/lib/chains/price";
import { attachPrices, directionOfForChain, tronHexToBase58 } from "@/lib/chains/common";
import { queryChain20, getLatestHeight20 } from "@/lib/chains";
import { tronAdapter20 } from "@/lib/chains/wrapped";
import type { AddressInfo20 } from "@/lib/chains/types";

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("报价引擎：USDT / USDC 稳定币备用报价（D 组）", () => {
  it("CoinGecko 失败时 Kraken 补 USDT（USDTUSD 返回键名为 USDTZUSD，解析不依赖键名）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("kraken")) {
          return jsonResponse({
            error: [],
            result: { USDTZUSD: { c: ["0.9988", "1"], o: "0.9990", v: ["100", "200"], p: ["0.999", "0.999"] } },
          });
        }
        throw new Error("network down");
      }),
    );
    const res = await getPrices(["tether"]);
    expect(res.source).toBe("kraken");
    expect(res.sources.tether).toBe("kraken");
    expect(res.prices.tether?.usd).toBeCloseTo(0.9988);
    expect(priceSourceLabel(res.source)).toBe("Kraken");
  });

  it("CoinGecko 与 CoinPaprika 失败时 Kraken 补 USDC", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("kraken")) {
          return jsonResponse({
            error: [],
            result: { USDCUSD: { c: ["0.9998", "1"], o: "1.0" } },
          });
        }
        throw new Error("network down");
      }),
    );
    const res = await getPrices(["usd-coin"]);
    expect(res.source).toBe("kraken");
    expect(res.prices["usd-coin"]?.usd).toBeCloseTo(0.9998);
  });

  it("CoinPaprika 补 USDT（usdt-tether），source 记 coinpaprika", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 0.9985, percent_change_24h: 0.01, volume_24h: 1000 } } });
        }
        throw new Error("network down");
      }),
    );
    // 注意：getPrices 有 60s 内存缓存，同一 id 组合在同一文件内会互相
    // 命中；本用例用 ["tether", "usd-coin"] 组合与 Kraken 用例隔离。
    const res = await getPrices(["tether", "usd-coin"]);
    expect(res.source).toBe("coinpaprika");
    expect(res.prices.tether).toEqual({ usd: 0.9985, change24h: 0.01, volume24h: 1000 });
  });

  it("CoinLore 按 symbol 补 USDT", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("coinlore")) {
          return jsonResponse({
            data: [
              { symbol: "USDT", price_usd: "0.9977", percent_change_24h: "0", volume24: 100 },
              { symbol: "USDC", price_usd: "1.00", percent_change_24h: "0", volume24: 200 },
            ],
          });
        }
        throw new Error("network down");
      }),
    );
    // 缓存隔离：用 ["tether", "bitcoin"] 组合（bitcoin 在本 mock 中无价）。
    const res = await getPrices(["tether", "bitcoin"]);
    expect(res.source).toBe("coinlore");
    expect(res.prices.tether?.usd).toBeCloseTo(0.9977);
    expect(res.prices["usd-coin"]).toBeUndefined();
  });

  it("Binance 补 USDT（USDTUSDT 交易对，稳定币不在 CHAIN_METAS 里）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("binance")) {
          return jsonResponse([{ symbol: "USDTUSDT", lastPrice: "0.999", priceChangePercent: "0", quoteVolume: "500" }]);
        }
        throw new Error("network down");
      }),
    );
    // 缓存隔离：用 ["tether", "ethereum"] 组合（ethereum 在本 mock 中无价）。
    const res = await getPrices(["tether", "ethereum"]);
    expect(res.source).toBe("binance");
    expect(res.prices.tether?.usd).toBeCloseTo(0.999);
  });

  it("priceSourceLabel：mixed 与 none 的处理", () => {
    expect(priceSourceLabel("mixed")).toBe("Multiple sources");
    expect(priceSourceLabel("none")).toBeNull();
    expect(priceSourceLabel("coinpaprika")).toBe("CoinPaprika");
    expect(priceSourceLabel(null)).toBeNull();
  });
});

describe("attachPrices：部分总估值（D 组）", () => {
  it("无报价的空投币不再让整个总估值落空；未计入的币列入 excludedFromTotal", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("coingecko")) {
          return jsonResponse({
            tron: { usd: 0.3, usd_24h_change: -1 },
            "usd-coin": { usd: 1, usd_24h_change: 0 },
          });
        }
        throw new Error("network down");
      }),
    );
    const base: AddressInfo20 = {
      chain: "tron",
      address: "TJt1bMiG7WiB7rUCTxVmgy7dVwMi96oyoQ",
      balance: "0.300047",
      balanceRaw: "300047",
      symbol: "TRX",
      txCount: null,
      txs: [],
      tokens: [
        {
          contractAddress: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t",
          name: "Tether USD",
          symbol: "USDT",
          decimals: 6,
          balance: "919.00001",
          balanceRaw: "919000010",
          standard: "TRC-20",
          priceUsd: null,
          valueUsd: null,
          share: null,
          coingeckoId: "tether",
        },
        {
          contractAddress: "TFpXLmXcxhY4xoCLQK9ZK2L5T5XnjHC2ge",
          name: "Telegram @SBQB",
          symbol: "@SBQB",
          decimals: 2,
          balance: "8888.88",
          balanceRaw: "888888",
          standard: "TRC-20",
          priceUsd: null,
          valueUsd: null,
          share: null,
          coingeckoId: null,
        },
      ],
      totalValueUsd: null,
      priceUsd: null,
      priceSource: null,
      txHasMore: false,
      source: "TronGrid",
      fetchedAt: new Date().toISOString(),
    };
    // 注意：本用例的 USDT 走 tether（CoinGecko mock 未给 tether 价），
    // 故用 usd-coin 映射验证“已报价代币计入、未报价代币排除”的规则：
    // 把 USDT 的 coingeckoId 换成 usd-coin（同为 1 美元稳定币）。
    base.tokens[0].coingeckoId = "usd-coin";
    const info = await attachPrices("tron", base);
    // 总估值 = TRX 0.300047×0.3 + USDT 919.00001×1（@SBQB 不计入）。
    expect(info.totalValueUsd).toBeCloseTo(0.300047 * 0.3 + 919.00001, 4);
    expect(info.excludedFromTotal).toEqual(["@SBQB"]);
    expect(info.tokens[0].valueUsd).toBeCloseTo(919.00001, 4);
    expect(info.tokens[0].priceSource).toBe("coingecko");
    expect(info.tokens[1].valueUsd).toBeNull();
    expect(info.priceSources).toEqual(["coingecko"]);
    // 24h 涨跌按估值加权：TRX -1%、USDT 0%。
    expect(info.totalChange24h).toBeCloseTo(
      ((0.300047 * 0.3 * -1 + 919.00001 * 0) / (0.300047 * 0.3 + 919.00001)),
      6,
    );
  });

  it("没有任何资产有报价时总估值为 null，不编造", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const base: AddressInfo20 = {
      chain: "tron",
      address: "TJt1bMiG7WiB7rUCTxVmgy7dVwMi96oyoQ",
      balance: "0.300047",
      balanceRaw: "300047",
      symbol: "TRX",
      txCount: null,
      txs: [],
      tokens: [],
      totalValueUsd: null,
      priceUsd: null,
      priceSource: null,
      txHasMore: false,
      source: "TronGrid",
      fetchedAt: new Date().toISOString(),
    };
    const info = await attachPrices("tron", base);
    expect(info.totalValueUsd).toBeNull();
    expect(info.priceUsd).toBeNull();
    expect(info.priceSources).toEqual([]);
  });
});

describe("TRON 方向判定：十六进制地址归一化（D 组，复现 A5b）", () => {
  const TJT1 = "TJt1bMiG7WiB7rUCTxVmgy7dVwMi96oyoQ";
  const TJT1_HEX = "4161bd875ef084e550723a76655c30215e6d8d075e";

  it("directionOfForChain：TRON hex 地址与 Base58 查询地址比对成功", () => {
    expect(tronHexToBase58(TJT1_HEX)).toBe(TJT1);
    expect(directionOfForChain("tron", TJT1_HEX, "41" + "aa".repeat(20), TJT1)).toBe("out");
    expect(directionOfForChain("tron", "41" + "aa".repeat(20), TJT1_HEX, TJT1)).toBe("in");
    expect(directionOfForChain("tron", TJT1_HEX, TJT1_HEX, TJT1)).toBe("self");
    expect(directionOfForChain("tron", "41" + "aa".repeat(20), "41" + "bb".repeat(20), TJT1)).toBe("unknown");
    // 非 TRON 链行为不变。
    expect(directionOfForChain("btc", "a", "b", "c")).toBe("unknown");
  });

  it("queryChain20：TRON 第 1 页 10 笔不再全是 unknown；TRC-20 转账解出接收方与金额", async () => {
    const otherHex = "41" + "aa".repeat(20);
    const otherB58 = tronHexToBase58(otherHex) as string;
    const recipientHex = "41" + "bb".repeat(20);
    const recipientB58 = tronHexToBase58(recipientHex) as string;
    const usdtHex = "41a614f803b6fd780986a42c78ec9c7f77e6ded13c";
    const trc20Data =
      "a9059cbb" +
      "000000000000000000000000" + "bb".repeat(20) +
      "00000000000000000000000000000000000000000000000000000000a4fc5400";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("/v1/accounts/") && u.includes("/transactions/trc20")) {
          return jsonResponse({
            data: [
              {
                transaction_id: "d4b3260878730000000000000000000000000000000000000000000000000000",
                block_number: 88310000,
                block_timestamp: 1795612017000,
                from: "TZ3ju3HumAZDt3nj69YpHepBpnshm4sWQ",
                to: TJT1,
                value: "230000000",
                type: "Transfer",
                token_info: { symbol: "USDT", decimals: 6, address: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t" },
              },
            ],
            meta: {},
            success: true,
          });
        }
        if (u.includes("/v1/accounts/") && u.includes("/transactions")) {
          return jsonResponse({
            data: [
              {
                txID: "8cc5063e563c0000000000000000000000000000000000000000000000000000",
                blockNumber: 88311378,
                block_timestamp: 1795612017000,
                ret: [{ contractRet: "SUCCESS", fee: 100000 }],
                raw_data: {
                  contract: [
                    {
                      type: "TransferContract",
                      parameter: { value: { amount: 2, owner_address: otherHex, to_address: TJT1_HEX } },
                    },
                  ],
                },
              },
              {
                txID: "89e07f9f97cd0000000000000000000000000000000000000000000000000000",
                blockNumber: 88303275,
                block_timestamp: 1795612017000,
                ret: [{ contractRet: "SUCCESS", fee: 0 }],
                raw_data: {
                  contract: [
                    {
                      type: "FreezeBalanceContract",
                      parameter: { value: { owner_address: TJT1_HEX, receiver_address: TJT1_HEX, frozen_balance: 7607000000 } },
                    },
                  ],
                },
              },
              {
                txID: "172099351a620000000000000000000000000000000000000000000000000000",
                blockNumber: 88302702,
                block_timestamp: 1795612017000,
                ret: [{ contractRet: "SUCCESS", fee: 100000 }],
                raw_data: {
                  contract: [
                    {
                      type: "TriggerSmartContract",
                      parameter: {
                        value: { owner_address: TJT1_HEX, contract_address: usdtHex, data: trc20Data },
                      },
                    },
                  ],
                },
              },
            ],
            meta: {},
            success: true,
          });
        }
        if (u.includes("/v1/trc20/info")) {
          return jsonResponse({
            data: [
              { contract_address: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t", name: "Tether USD", symbol: "USDT", decimals: "6" },
              { contract_address: "TFpXLmXcxhY4xoCLQK9ZK2L5T5XnjHC2ge", name: "Telegram @SBQB", symbol: "@SBQB", decimals: "2" },
            ],
            success: true,
          });
        }
        if (u.includes("/v1/accounts/")) {
          return jsonResponse({
            data: [
              {
                address: TJT1_HEX,
                balance: 300047,
                trc20: [
                  { TFpXLmXcxhY4xoCLQK9ZK2L5T5XnjHC2ge: "888888" },
                  { TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t: "919000010" },
                ],
              },
            ],
            success: true,
          });
        }
        if (u.includes("tronscan")) {
          return jsonResponse({ total: 361, data: [] });
        }
        if (u.includes("coingecko")) {
          return jsonResponse({ tron: { usd: 0.3, usd_24h_change: -1 }, tether: { usd: 1, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    const info = await queryChain20("tron", "address", TJT1, { page: 1 });
    if (!("txs" in info)) throw new Error("期望地址结果");
    // 总估值不再因 @SBQB 无报价而落空。
    expect(info.totalValueUsd).toBeCloseTo(0.300047 * 0.3 + 919.00001, 4);
    expect(info.excludedFromTotal).toEqual(["@SBQB"]);
    expect(info.txCount).toBe(361);
    expect(info.tokenTxCount).toBe(361);
    // 原生交易：展示地址已是 Base58，方向正确。
    expect(info.txs).toHaveLength(3);
    expect(info.txs[0].from).toBe(otherB58);
    expect(info.txs[0].to).toBe(TJT1);
    expect(info.txs[0].direction).toBe("in");
    // 质押类不转移资产：不显示 In/Out（isTransfer=false）。
    expect(info.txs[1].isTransfer).toBe(false);
    expect(info.txs[1].txType).toBe("FreezeBalance");
    expect(info.txs[1].amount).toBe("7607");
    // TRC-20 transfer 解出真实接收方与金额。
    expect(info.txs[2].isTokenTransfer).toBe(true);
    expect(info.txs[2].tokenSymbol).toBe("USDT");
    expect(info.txs[2].to).toBe(recipientB58);
    expect(info.txs[2].amount).toBe("2768");
    expect(info.txs[2].direction).toBe("out");
    // 代币转账页签独立拉取。
    expect(info.tokenTxs).toHaveLength(1);
    expect(info.tokenTxs?.[0].direction).toBe("in");
    expect(info.tokenTxs?.[0].amount).toBe("230");
    expect(info.tokenTxs?.[0].tokenSymbol).toBe("USDT");
  });

  it("TRON 地址不存在 → 404（旧适配器行为保留）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/v1/accounts/")) {
          return jsonResponse({ data: [], success: true });
        }
        return jsonResponse({});
      }),
    );
    await expect(tronAdapter20.getAddress("TJt1bMiG7WiB7rUCTxVmgy7dVwMi96oyoQ")).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    });
  });
});

describe("结果页筛选（queryChain20，mock BTC）", () => {
  const GENESIS = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";
  const txA = {
    txid: "a".repeat(64),
    status: { confirmed: true, block_height: 900000, block_time: 1795600000 },
    fee: 1000,
    vin: [{ prevout: { scriptpubkey_address: "bc1qsender00000000000000000000000000000001", value: 5000000 } }],
    vout: [{ scriptpubkey_address: GENESIS, value: 4000000 }],
  };
  const txB = {
    txid: "b".repeat(64),
    status: { confirmed: false, block_height: undefined, block_time: undefined },
    fee: 2000,
    vin: [{ prevout: { scriptpubkey_address: GENESIS, value: 3000000 } }],
    vout: [{ scriptpubkey_address: "bc1qreceiver0000000000000000000000000000002", value: 2000000 }],
  };
  function mockFetch() {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/address/") && String(url).endsWith("/txs")) {
          return jsonResponse([txA, txB]);
        }
        if (String(url).includes("/address/")) {
          return jsonResponse({
            address: GENESIS,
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
  }

  it("按发送方子串筛选", async () => {
    mockFetch();
    const info = await queryChain20("btc", "address", GENESIS, { page: 1, from: "bc1qsender" });
    if (!("txs" in info)) throw new Error("期望地址结果");
    expect(info.txs).toHaveLength(1);
    expect(info.txs[0].hash).toBe("a".repeat(64));
  });

  it("按状态筛选（仅待确认）", async () => {
    mockFetch();
    const info = await queryChain20("btc", "address", GENESIS, { page: 1, status: "pending" });
    if (!("txs" in info)) throw new Error("期望地址结果");
    expect(info.txs).toHaveLength(1);
    expect(info.txs[0].hash).toBe("b".repeat(64));
  });

  it("按金额下限筛选（输出总额口径）", async () => {
    mockFetch();
    const info = await queryChain20("btc", "address", GENESIS, { page: 1, minAmount: 0.03 });
    if (!("txs" in info)) throw new Error("期望地址结果");
    expect(info.txs).toHaveLength(1);
    expect(info.txs[0].hash).toBe("a".repeat(64));
  });

  it("无筛选时两笔都在", async () => {
    mockFetch();
    const info = await queryChain20("btc", "address", GENESIS, { page: 1 });
    if (!("txs" in info)) throw new Error("期望地址结果");
    expect(info.txs).toHaveLength(2);
  });
});

describe("CSV 导出路由 /api/blockchain/export（D 组）", () => {
  it("导出当前页交易为 CSV：表头 + Base58 地址 + In/Out", async () => {
    const { GET } = await import("@/app/api/blockchain/export/route");
    const TJZ3 = "TJZ3ju3HumAZDt3nj69YpHepBpnshm4sWQ";
    const TJZ3_HEX = "415e276afe979a40e70828108e76d7b338d31f6862";
    const otherHex = "41" + "aa".repeat(20);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("tronscan")) throw new Error("rate limited");
        if (u.includes("/v1/accounts/") && u.includes("/transactions/trc20")) {
          return jsonResponse({ data: [], meta: {}, success: true });
        }
        if (u.includes("/v1/accounts/") && u.includes("/transactions")) {
          return jsonResponse({
            data: [
              {
                txID: "6c1b3a6fb2ad0000000000000000000000000000000000000000000000000000",
                blockNumber: 88310000,
                block_timestamp: 1795612017000,
                ret: [{ contractRet: "SUCCESS", fee: 100000 }],
                raw_data: {
                  contract: [
                    {
                      type: "TransferContract",
                      parameter: { value: { amount: 1000000, owner_address: otherHex, to_address: TJZ3_HEX } },
                    },
                  ],
                },
              },
            ],
            meta: {},
            success: true,
          });
        }
        if (u.includes("/v1/trc20/info")) {
          return jsonResponse({
            data: [{ contract_address: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t", name: "Tether USD", symbol: "USDT", decimals: "6" }],
            success: true,
          });
        }
        if (u.includes("/v1/accounts/")) {
          return jsonResponse({
            data: [{ address: TJZ3_HEX, balance: 119033783, trc20: [{ TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t: "3262598313" }] }],
            success: true,
          });
        }
        if (u.includes("coingecko")) {
          return jsonResponse({ tron: { usd: 0.3, usd_24h_change: -1 }, tether: { usd: 1, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    const res = await GET(
      new Request(`http://localhost/api/blockchain/export?chain=tron&q=${TJZ3}&tab=txs&page=1`),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/csv");
    expect(res.headers.get("Content-Disposition")).toContain(".csv");
    const body = await res.text();
    const lines = body.trim().split("\r\n");
    expect(lines[0]).toBe("hash,type,block,time,from,to,direction,amount,token,fee,status");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("6c1b3a6fb2ad");
    expect(lines[1]).toContain(",In,");
    expect(lines[1]).toContain(TJZ3);
    expect(lines[1]).not.toContain("415e276a");
  });

  it("tab 参数非法 → 400", async () => {
    const { GET } = await import("@/app/api/blockchain/export/route");
    const res = await GET(
      new Request("http://localhost/api/blockchain/export?chain=tron&q=TJt1bMiG7WiB7rUCTxVmgy7dVwMi96oyoQ&tab=bogus&page=1"),
    );
    expect(res.status).toBe(400);
  });
});

describe("最新高度：TRON / DOGE 并行竞速 + 重试（D 组，复现 A5c）", () => {
  it("TRON：首次双源全败时 1.2s 后重试，TronGrid 第二次成功", async () => {
    let nowblockCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("getnowblock")) {
          nowblockCalls += 1;
          if (nowblockCalls === 1) throw new Error("fetch failed");
          return jsonResponse({ block_header: { raw_data: { number: 88316791 } } });
        }
        if (String(url).includes("tronscan")) {
          return jsonResponse({ Error: "request rate exceeded the allowed_rps(3)" });
        }
        return jsonResponse({});
      }),
    );
    await expect(getLatestHeight20("tron")).resolves.toBe(88316791);
    expect(nowblockCalls).toBe(2);
  });

  it("DOGE：BlockCypher 429 时 Blockchair 并行胜出（不再顺序等 8s）", async () => {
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
          return jsonResponse({ data: { blocks: 6472493 } });
        }
        return jsonResponse({});
      }),
    );
    await expect(getLatestHeight20("dogecoin")).resolves.toBe(6472493);
  });
});
