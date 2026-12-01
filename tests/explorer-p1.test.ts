/**
 * JB8.ai 区块链浏览器 P1 轮（E-1–E-7、L-3 explorer 部分）测试。
 * 全部为 hermetic 单元测试：上游 fetch 均以 vi.stubGlobal 模拟，不访问真实网络。
 * 实测链上依据见 docs/CHAIN_API.md（P1 一节）与各用例内注释。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { getPrices } from "@/lib/chains/price";
import { queryChain20 } from "@/lib/chains";
import {
  CHAIN_METAS,
  incompatibleReasonKind,
  matchChainsForQuery,
  type AddressInfo20,
  type TokenBalance,
  type TxSummary,
} from "@/lib/chains/types";
import { analyzeAddressRisks } from "@/lib/chains/risks";

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const TJT1 = "TJt1bMiG7WiB7rUCTxVmgy7dVwMi96oyoQ";
const TJT1_HEX = "4161bd875ef084e550723a76655c30215e6d8d075e";
const OTHER_HEX = "41" + "aa".repeat(20);

function baseInfo(overrides: Partial<AddressInfo20> = {}): AddressInfo20 {
  return {
    chain: "tron",
    address: TJT1,
    balance: "0.30005",
    balanceRaw: "300050",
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
    ...overrides,
  };
}

function token(overrides: Partial<TokenBalance>): TokenBalance {
  return {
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
    ...overrides,
  };
}

function tx(overrides: Partial<TxSummary>): TxSummary {
  return {
    hash: "00".repeat(32),
    blockHeight: 88310000,
    timestamp: new Date(1795612017000).toISOString(),
    from: null,
    to: null,
    amount: null,
    amountRaw: null,
    fee: null,
    status: "confirmed",
    isTokenTransfer: false,
    tokenSymbol: null,
    isTransfer: true,
    ...overrides,
  };
}

describe("P1 E-1：地址/哈希格式只显示兼容链", () => {
  it("TRON 地址只亮 TRON", () => {
    expect(matchChainsForQuery(TJT1, "address")).toEqual(["tron"]);
  });
  it("BTC 创世地址只亮 BTC", () => {
    expect(matchChainsForQuery("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa", "address")).toEqual(["btc"]);
  });
  it("0x42 地址亮 7 条 EVM 链", () => {
    expect(matchChainsForQuery("0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", "address")).toEqual([
      "eth", "bsc", "arbitrum", "optimism", "polygon", "base", "avalanche",
    ]);
  });
  it("0x66 地址只亮 Sui", () => {
    expect(
      matchChainsForQuery("0x0000000000000000000000000000000000000000000000000000000000000002", "address"),
    ).toEqual(["sui"]);
  });
  it("64 位哈希的交易查询亮 20 条链（Polkadot 不支持按哈希查交易）", () => {
    const chains = matchChainsForQuery("a".repeat(64), "tx");
    expect(chains).toHaveLength(20);
    expect(chains).not.toContain("polkadot");
    expect(chains).toContain("tron");
  });
  it("区块高度亮全部 21 条链", () => {
    expect(matchChainsForQuery("88312593", "block")).toHaveLength(21);
  });
  it("Token 合约 0x42 亮 7 条 EVM 链；TRON 合约只亮 TRON", () => {
    expect(matchChainsForQuery("0xdAC17F958D2ee523a2206206994597C13D831ec7", "token")).toEqual([
      "eth", "bsc", "arbitrum", "optimism", "polygon", "base", "avalanche",
    ]);
    expect(matchChainsForQuery("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t", "token")).toEqual(["tron"]);
  });
  it("不兼容原因分类：地址格式 / 交易查询 / Token 查询", () => {
    expect(incompatibleReasonKind("btc", "address")).toBe("format");
    expect(incompatibleReasonKind("polkadot", "tx")).toBe("tx");
    expect(incompatibleReasonKind("tron", "tx")).toBeNull();
    expect(incompatibleReasonKind("btc", "token")).toBe("token");
    expect(incompatibleReasonKind("tron", "token")).toBeNull();
    expect(incompatibleReasonKind("btc", "block")).toBeNull();
  });
});

describe("P1 E-2：对外浏览器品牌名与跳转一致", () => {
  it("TRON 对外浏览器为 Tronscan（tronscan.org），数据源仍为 TronGrid", () => {
    expect(CHAIN_METAS.tron.explorerName).toBe("Tronscan");
    expect(CHAIN_METAS.tron.explorerUrl).toBe("https://tronscan.org");
    expect(CHAIN_METAS.tron.source).toBe("TronGrid");
  });
  it("ETH 对外浏览器为 Etherscan", () => {
    expect(CHAIN_METAS.eth.explorerName).toBe("Etherscan");
  });
});

describe("P1 E-4：疑似垃圾币/投毒启发式标记", () => {
  // 实测依据（2026-11-30，TronGrid 直查 TJt1 地址）：@SBQB 原值 888888
  // 无报价；最新 10 笔原生交易中有 3 笔 1 sun（0.000001 TRX）入账，
  // 发送方 TEojks…LA、TY2Ygn…LA、TXidHh…SM（两尾同为 LA）。
  const dustSenders = [
    "TEojksHJN6kn88deEHRS9CMBSBoB2jd6LA",
    "TY2YgndN8jAUBVpEX9zhjadHsMGPu4C1LA",
    "TXidHhh7YDnrnJT9ysaJkesuWv4GCoReSM",
  ];
  const dustTxs = dustSenders.map((from, i) =>
    tx({ hash: `dust${i}`.padEnd(64, "0"), from, to: TJT1, amount: "0.000001", amountRaw: "1", direction: "in" }),
  );

  it("问题地址：可疑代币 + 微额多笔 + 发送方相似 → 标记", () => {
    const risk = analyzeAddressRisks(baseInfo({ tokens: [token({})], txs: dustTxs }));
    expect(risk?.flagged).toBe(true);
    expect(risk?.signals.map((s) => s.key)).toEqual(["spamToken", "dust", "similarSenders"]);
    expect(risk?.spamTokens).toEqual(["@SBQB"]);
    expect(risk?.dustCount).toBe(3);
  });
  it("只有 1 个无报价大额代币、无微额入账 → 不标记（不误标正常空投）", () => {
    expect(analyzeAddressRisks(baseInfo({ tokens: [token({})] }))).toBeNull();
  });
  it("只有微额多笔、无可疑代币且发送方互不相似 → 不标记", () => {
    // 发送方首尾均不相似（仅 dust 一个信号，不满足“两信号”与强信号）。
    const senders = [
      "TAa" + "1".repeat(29) + "x1",
      "TBb" + "2".repeat(29) + "y2",
      "TCc" + "3".repeat(29) + "z3",
    ];
    const txs = senders.map((from, i) =>
      tx({ hash: `dustx${i}`.padEnd(64, "0"), from, to: TJT1, amount: "0.000001", amountRaw: "1", direction: "in" }),
    );
    expect(analyzeAddressRisks(baseInfo({ txs }))).toBeNull();
  });
  it("有报价的 USDT + TRX → 不标记", () => {
    expect(
      analyzeAddressRisks(
        baseInfo({
          tokens: [
            token({
              contractAddress: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t",
              name: "Tether USD",
              symbol: "USDT",
              decimals: 6,
              balance: "3040.00001",
              balanceRaw: "3040000010",
              priceUsd: 1,
              valueUsd: 3040.00001,
              coingeckoId: "tether",
            }),
          ],
        }),
      ),
    ).toBeNull();
  });
  it("≥5 笔微额入账（单一极强信号）→ 标记", () => {
    const five = Array.from({ length: 5 }, (_, i) =>
      tx({
        hash: `dust5-${i}`.padEnd(64, "0"),
        from: `T${String.fromCharCode(65 + i)}${"x".repeat(30)}${i}${i}`,
        to: TJT1,
        amount: "0.000001",
        amountRaw: "1",
        direction: "in",
      }),
    );
    expect(analyzeAddressRisks(baseInfo({ txs: five }))?.flagged).toBe(true);
  });
});

describe("P1 E-3：TRC-10 / TRC-20 金额、符号、精度与链上一致", () => {
  it("TRC-10 按链上精度换算并显示真实简称；元数据缺失的 TRC-20 不猜精度、不回退 TRX", async () => {
    const usdtHex = "41a614f803b6fd780986a42c78ec9c7f77e6ded13c";
    const trc20Data =
      "a9059cbb" +
      "000000000000000000000000" + "bb".repeat(20) +
      "000000000000000000000000000000000000000000000000000000001dcd6500";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("/v1/accounts/") && u.includes("/transactions/trc20")) {
          return jsonResponse({ data: [], meta: {}, success: true });
        }
        if (u.includes("/v1/accounts/") && u.includes("/transactions")) {
          return jsonResponse({
            data: [
              {
                txID: "a1".padEnd(64, "0"),
                blockNumber: 88311378,
                block_timestamp: 1795612017000,
                ret: [{ contractRet: "SUCCESS", fee: 100000 }],
                raw_data: {
                  contract: [
                    {
                      type: "TransferAssetContract",
                      parameter: { value: { amount: 500000000, asset_name: "1005190", owner_address: OTHER_HEX, to_address: TJT1_HEX } },
                    },
                  ],
                },
              },
              {
                txID: "a2".padEnd(64, "0"),
                blockNumber: 88311379,
                block_timestamp: 1795612017000,
                ret: [{ contractRet: "SUCCESS", fee: 100000 }],
                raw_data: {
                  contract: [
                    {
                      type: "TriggerSmartContract",
                      parameter: { value: { owner_address: TJT1_HEX, contract_address: usdtHex, data: trc20Data } },
                    },
                  ],
                },
              },
            ],
            meta: {},
            success: true,
          });
        }
        // TRC-20 元数据接口返回空（模拟 429/取不到）：未知代币不猜精度。
        if (u.includes("/v1/trc20/info")) {
          return jsonResponse({ data: [], success: true });
        }
        if (u.includes("/v1/assets/1005190")) {
          return jsonResponse({
            data: [{ id: 1005190, abbr: "ha138com", name: "DuGame", precision: 6 }],
            success: true,
          });
        }
        if (u.includes("/v1/accounts/")) {
          return jsonResponse({
            data: [
              {
                address: TJT1_HEX,
                balance: 300050,
                trc20: [
                  { TFpXLmXcxhY4xoCLQK9ZK2L5T5XnjHC2ge: "888888" },
                  { TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t: "1000000" },
                ],
              },
            ],
            success: true,
          });
        }
        if (u.includes("tronscan")) {
          return jsonResponse({ total: 2, data: [] });
        }
        if (u.includes("coingecko")) {
          return jsonResponse({ tron: { usd: 0.3, usd_24h_change: 0 }, tether: { usd: 1, usd_24h_change: 0 } });
        }
        throw new Error(`unexpected fetch: ${u}`);
      }),
    );
    const info = await queryChain20("tron", "address", TJT1, { page: 1 });
    if (!("txs" in info)) throw new Error("期望地址结果");
    // TRC-10：500000000 原值 / 精度 6 = 500 ha138com（链上实测）。
    const trc10 = info.txs.find((t) => t.txType === "TRC-10 Transfer");
    expect(trc10).toBeDefined();
    expect(trc10?.amount).toBe("500");
    expect(trc10?.tokenSymbol).toBe("ha138com");
    expect(trc10?.tokenContract).toBe("1005190");
    expect(trc10?.isTokenTransfer).toBe(true);
    expect(trc10?.direction).toBe("in");
    // TRC-20（USDT）：元数据缺失时已知稳定币精度 6 兜底 → 金额 500，
    // 但符号缺失（null），前端不再回退显示 TRX。
    const trc20 = info.txs.find((t) => t.txType === "TRC-20 Transfer");
    expect(trc20).toBeDefined();
    expect(trc20?.amount).toBe("500");
    expect(trc20?.tokenSymbol).toBeNull();
    expect(trc20?.tokenContract).toBe("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t");
    // 持仓：@SBQB 元数据缺失且非已知稳定币 → 精度 null、余额显示原值。
    const sbqb = info.tokens.find((t) => t.contractAddress === "TFpXLmXcxhY4xoCLQK9ZK2L5T5XnjHC2ge");
    expect(sbqb?.decimals).toBeNull();
    expect(sbqb?.balance).toBe("888888");
    // 持仓：USDT 已知稳定币精度兜底 → 1 USDT。
    const usdt = info.tokens.find((t) => t.contractAddress === "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t");
    expect(usdt?.decimals).toBe(6);
    expect(usdt?.balance).toBe("1");
    // getPrices 缓存隔离：本文件内 TRON 报价组合为 ["tether","tron"]。
    expect(info.priceUsd).toBeCloseTo(0.3);
  });
});

describe("P1 E-5：累计加载更多", () => {
  function nativeTx(hash: string, i: number): Record<string, unknown> {
    return {
      txID: hash,
      blockNumber: 88311378 + i,
      block_timestamp: 1795612017000 + i * 1000,
      ret: [{ contractRet: "SUCCESS", fee: 100000 }],
      raw_data: {
        contract: [
          {
            type: "TransferContract",
            parameter: { value: { amount: 1000000, owner_address: OTHER_HEX, to_address: TJT1_HEX } },
          },
        ],
      },
    };
  }

  it("无筛选累计加载：第 1..2 页合并为 13 笔（原单页只返回当页）", async () => {
    const p1 = Array.from({ length: 10 }, (_, i) => nativeTx(`p1-${i}`.padEnd(64, "0"), i));
    const p2 = Array.from({ length: 3 }, (_, i) => nativeTx(`p2-${i}`.padEnd(64, "0"), 10 + i));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("/v1/accounts/") && u.includes("/transactions/trc20")) {
          return jsonResponse({ data: [], meta: {}, success: true });
        }
        if (u.includes("/v1/accounts/") && u.includes("/transactions")) {
          // fingerprint 游标：第 1 次（无 fp）返回第 1 页 + fp，第 2 次返回第 2 页。
          return u.includes("fingerprint")
            ? jsonResponse({ data: p2, meta: {}, success: true })
            : jsonResponse({ data: p1, meta: { fingerprint: "fp1" }, success: true });
        }
        if (u.includes("/v1/trc20/info")) {
          return jsonResponse({ data: [], success: true });
        }
        if (u.includes("/v1/accounts/")) {
          return jsonResponse({ data: [{ address: TJT1_HEX, balance: 300050, trc20: [] }], success: true });
        }
        if (u.includes("tronscan")) {
          return jsonResponse({ total: 13, data: [] });
        }
        if (u.includes("coingecko")) {
          return jsonResponse({ tron: { usd: 0.3, usd_24h_change: 0 } });
        }
        throw new Error(`unexpected fetch: ${u}`);
      }),
    );
    const info = await queryChain20("tron", "address", TJT1, { page: 2, cumulativePages: 2 });
    if (!("txs" in info)) throw new Error("期望地址结果");
    expect(info.txs).toHaveLength(13);
    expect(info.txs[0].hash).toMatch(/^p1-0/);
    expect(info.txs[12].hash).toMatch(/^p2-2/);
    expect(info.txCount).toBe(13);
    expect(info.txHasMore).toBe(false);
  });

  it("带筛选累计加载：一次全窗口扫描、切累计 20 笔；不传 cumulativePages 时仍为单页 10 笔", async () => {
    const s1 = Array.from({ length: 10 }, (_, i) => nativeTx(`s1-${i}`.padEnd(64, "0"), i));
    const s2 = Array.from({ length: 10 }, (_, i) => nativeTx(`s2-${i}`.padEnd(64, "0"), 10 + i));
    const mockFetch = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.includes("/v1/accounts/") && u.includes("/transactions/trc20")) {
        return jsonResponse({ data: [], meta: {}, success: true });
      }
      if (u.includes("/v1/accounts/") && u.includes("/transactions")) {
        if (u.includes("fingerprint=f1")) return jsonResponse({ data: s2, meta: { fingerprint: "f2" }, success: true });
        if (u.includes("fingerprint=f2")) return jsonResponse({ data: [], meta: {}, success: true });
        return jsonResponse({ data: s1, meta: { fingerprint: "f1" }, success: true });
      }
      if (u.includes("/v1/trc20/info")) {
        return jsonResponse({ data: [], success: true });
      }
      if (u.includes("/v1/accounts/")) {
        return jsonResponse({ data: [{ address: TJT1_HEX, balance: 300050, trc20: [] }], success: true });
      }
      if (u.includes("tronscan")) {
        return jsonResponse({ total: 361, data: [] });
      }
      if (u.includes("coingecko")) {
        return jsonResponse({ tron: { usd: 0.3, usd_24h_change: 0 } });
      }
      throw new Error(`unexpected fetch: ${u}`);
    });
    vi.stubGlobal("fetch", mockFetch);
    const cum = await queryChain20("tron", "address", TJT1, { page: 2, cumulativePages: 2, status: "confirmed" });
    if (!("txs" in cum)) throw new Error("期望地址结果");
    expect(cum.txs).toHaveLength(20);
    expect(cum.txCount).toBe(20);
    expect(cum.txHasMore).toBe(false);
    const single = await queryChain20("tron", "address", TJT1, { page: 2, status: "confirmed" });
    if (!("txs" in single)) throw new Error("期望地址结果");
    expect(single.txs).toHaveLength(10);
    expect(single.txs[0].hash).toMatch(/^s2-0/);
  });
});

describe("P1 E-6：价格中位数（本文件内补充）", () => {
  it("断开 CoinGecko 后其余源仍返回中位数", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) throw new Error("gecko down");
        if (url.includes("coinpaprika")) {
          return jsonResponse({ quotes: { USD: { price: 0.29, percent_change_24h: 0.5, volume_24h: 10 } } });
        }
        if (url.includes("kraken")) {
          return jsonResponse({ error: [], result: { TRXUSD: { c: ["0.31", "1"], o: "0.30" } } });
        }
        throw new Error("network down");
      }),
    );
    // 缓存隔离：本文件内该组合首次出现（E-3 用例走 ["tether","tron"]）。
    const res = await getPrices(["tron", "dogecoin"]);
    expect(res.prices.tron?.usd).toBeCloseTo(0.3);
    expect(res.source).toBe("mixed");
  });
});
