/**
 * 2026-11-30 生产实拍失败 2 第二轮根因回归测试：第一轮修完扇出总量后，
 * 价格与 TON 卡片好了，但“最新区块”冷启动仍不稳定（staging 7 次抓取：
 * 2 次整栏失败、2 次只出 1–3 个区块）。根因已变，不再是扇出超限——
 * 实时 Worker 日志：ethereum.publicnode.com 的 eth_getBlockByNumber 同一
 * 渲染内 6 次全部 429；1rpc.io/avax/c 额度耗尽（code -32001）；TON 高度
 * 7 次仅 2 次有值。本文件锁定第二轮修法：
 * 1) 区块 maxAttempts=2：首选节点 429 时顺序试下一个节点（EVM / BTC /
 *    DOGE / TON 各按自家回退语义），健康时仍为首选单次。
 * 2) Avalanche 首选不再是 1rpc：代码默认值 + D1 旧行读时改写均为 drpc。
 * 3) 首页链与 TON 高度 maxAttempts=2（各至多 +1 次）；冷渲染扇出健康
 *    ≤ 36、首选端点限流时 ≤ 42（Workers 上限 50），区块 6/6 仍出。
 * （第三轮补充：TON 高度的第 2 次尝试由“同节点 1 秒退避重试”改为
 * TonAPI masterchain-head 兜底——同节点重试在 staging 仍只有 2/5 成功率；
 * 下方 TON 高度 describe 已按新语义更新，其余锁定不变。）
 * 全部为 hermetic 单元测试：上游 fetch 均以 vi.stubGlobal 模拟，不访问真实网络。
 * 注意：queryChain20 有 30s 内存缓存、getPrices 有 60s 内存缓存——各测试
 * 用不同区块高度、两组扇出测试用 vi.resetModules + 动态 import 拿新模块，
 * 避免缓存互相干扰。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { DEFAULT_ENDPOINTS, sanitizeUrls } from "@/lib/chains/config";
import { getLatestHeight20, queryChain20 } from "@/lib/chains";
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

function rpcBlockResult(heightHex: string): unknown {
  return {
    jsonrpc: "2.0",
    id: 1,
    result: {
      number: heightHex,
      hash: "0xabc",
      timestamp: "0x67300000",
      transactions: ["0x01", "0x02"],
      miner: "0x0000000000000000000000000000000000000000",
    },
  };
}

describe("区块 maxAttempts=2：首选节点 429 时顺序故障转移", () => {
  it("EVM 区块：publicnode 429 → drpc 成功，只多花 1 次子请求", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        seen.push(url);
        const body = typeof init?.body === "string" ? init.body : "";
        let method = "";
        try {
          method = (JSON.parse(body).method as string) ?? "";
        } catch {
          method = "";
        }
        if (method === "eth_getBlockByNumber" && url.includes("ethereum.publicnode.com")) {
          return new Response("rate limited", { status: 429 });
        }
        if (method === "eth_getBlockByNumber") return jsonResponse(rpcBlockResult("0x10d4f"));
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const block = await queryChain20("eth", "block", "900101", { maxAttempts: 2 });
    expect(block).toMatchObject({ height: 68943, txCount: 2 });
    expect(seen.filter((u) => u.includes("ethereum.publicnode.com"))).toHaveLength(1);
    expect(seen.filter((u) => u.includes("eth.drpc.org"))).toHaveLength(1);
    expect(seen).toHaveLength(2);
  });

  it("EVM 区块 maxAttempts=1 时首选失败即停，不试 drpc", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls += 1;
        return new Response("rate limited", { status: 429 });
      }),
    );
    await expect(queryChain20("eth", "block", "900102", { maxAttempts: 1 })).rejects.toMatchObject({
      code: "UPSTREAM_HTTP",
    });
    expect(calls).toBe(1);
  });

  it("BTC 区块 maxAttempts=2：Blockstream 失败 → Blockchair，只试 2 个源、内层 Esplora 不烧第 2 个 base", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("blockstream.info")) return new Response("err", { status: 500 });
        if (url.includes("api.blockchair.com/bitcoin/dashboards/block/")) {
          return jsonResponse({
            data: {
              900103: {
                block: {
                  id: "0000000000000000000abc",
                  height: 900103,
                  time: "2026-11-30 10:00:00",
                  transaction_count: 3210,
                  size: 1000000,
                },
              },
            },
          });
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const block = await queryChain20("btc", "block", "900103", { maxAttempts: 2 });
    expect(block).toMatchObject({
      height: 900103,
      hash: "0000000000000000000abc",
      txCount: 3210,
      source: "Blockchair",
    });
    expect(seen.some((u) => u.includes("mempool.space"))).toBe(false);
    expect(seen.some((u) => u.includes("btcscan.org"))).toBe(false);
    expect(seen.some((u) => u.includes("blockchain.info"))).toBe(false);
    expect(seen).toHaveLength(2);
  });

  it("BTC 区块 maxAttempts=1 时只试 Blockstream，不走 Blockchair", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        return new Response("err", { status: 500 });
      }),
    );
    await expect(queryChain20("btc", "block", "900104", { maxAttempts: 1 })).rejects.toMatchObject({
      code: "UPSTREAM_HTTP",
    });
    expect(seen.some((u) => u.includes("blockchair"))).toBe(false);
    expect(seen).toHaveLength(1);
  });

  it("BTC 区块默认不传 maxAttempts 时保持三源全试（Blockstream → Blockchair → blockchain.info）", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("blockstream.info")) return new Response("err", { status: 500 });
        if (url.includes("mempool.space")) return new Response("err", { status: 500 });
        if (url.includes("btcscan.org")) return new Response("err", { status: 500 });
        if (url.includes("api.blockchair.com/bitcoin/dashboards/block/")) return new Response("err", { status: 500 });
        if (url.includes("blockchain.info/block-height/")) {
          return jsonResponse({ blocks: [{ hash: "0000000000000000000def" }] });
        }
        if (url.includes("blockchain.info/rawblock/")) {
          return jsonResponse({ height: 900105, time: 1796000000, n_tx: 3000, size: 900000 });
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const block = await queryChain20("btc", "block", "900105");
    expect(block).toMatchObject({ height: 900105, txCount: 3000 });
    expect(seen.some((u) => u.includes("blockchain.info"))).toBe(true);
  });

  it("DOGE 区块 maxAttempts=2：BlockCypher 429 → Blockchair 兜底", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("blockcypher")) return new Response("rate limited", { status: 429 });
        if (url.includes("api.blockchair.com/dogecoin/dashboards/block/")) {
          // 注意：真实 DOGE 响应形态与 BTC 不同（2026-11-30 实测）：
          // id 为数字高度、hash 字段才是哈希、无 height 字段。
          return jsonResponse({
            data: {
              900106: {
                block: {
                  id: 900106,
                  hash: "doge000000000000000000abc",
                  time: "2026-11-30 10:00:00",
                  transaction_count: 55,
                  size: 50000,
                },
              },
            },
          });
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const block = await queryChain20("dogecoin", "block", "900106", { maxAttempts: 2 });
    expect(block).toMatchObject({
      height: 900106,
      hash: "doge000000000000000000abc",
      txCount: 55,
      source: "Blockchair",
    });
    expect(seen).toHaveLength(2);
  });

  it("DOGE 区块 maxAttempts=1 时 BlockCypher 失败即停，不走 Blockchair", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        return new Response("rate limited", { status: 429 });
      }),
    );
    await expect(queryChain20("dogecoin", "block", "900107", { maxAttempts: 1 })).rejects.toMatchObject({
      code: "UPSTREAM_HTTP",
    });
    expect(seen.some((u) => u.includes("blockchair"))).toBe(false);
    expect(seen).toHaveLength(1);
  });
});

describe("TON 高度 maxAttempts=2：toncenter 429 后走 TonAPI 兜底（第三轮改语义）", () => {
  it("第 1 次 toncenter 429、第 2 次 TonAPI masterchain-head 成功，返回高度且只发 2 次请求", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("toncenter")) return new Response("rate limited", { status: 429 });
        if (url.includes("tonapi.io/v2/blockchain/masterchain-head")) {
          return jsonResponse({
            seqno: 108765000,
            shard: "8000000000000000",
            workchain_id: -1,
            gen_utime: 1796000000,
          });
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const height = await getLatestHeight20("ton", { maxAttempts: 2 });
    expect(height).toBe(108765000);
    expect(seen.filter((u) => u.includes("toncenter"))).toHaveLength(1);
    expect(seen.filter((u) => u.includes("tonapi"))).toHaveLength(1);
    expect(seen).toHaveLength(2);
  }, 15000);

  it("maxAttempts=1 时 429 即停，不重试", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls += 1;
        return new Response("rate limited", { status: 429 });
      }),
    );
    await expect(getLatestHeight20("ton", { maxAttempts: 1 })).rejects.toMatchObject({
      code: "UPSTREAM_HTTP",
    });
    expect(calls).toBe(1);
  });
});

describe("Avalanche 首选不再是 1rpc（额度已耗尽）", () => {
  it("代码默认值首位为 drpc，1rpc 退到末位", () => {
    expect(DEFAULT_ENDPOINTS.avalanche[0]).toBe("https://avalanche.drpc.org");
    expect(DEFAULT_ENDPOINTS.avalanche[DEFAULT_ENDPOINTS.avalanche.length - 1]).toBe("https://1rpc.io/avax/c");
  });

  it("D1 旧行读时改写：含 1rpc 首位的 avalanche 列表首位变 drpc", () => {
    const rewritten = sanitizeUrls("avalanche", [
      "https://1rpc.io/avax/c",
      "https://avalanche.drpc.org",
      "https://api.avax.network/ext/bc/C/rpc",
    ]);
    expect(rewritten[0]).toBe("https://avalanche.drpc.org");
    expect(rewritten).not.toContain("https://1rpc.io/avax/c");
    expect(rewritten).toHaveLength(2);
  });

  it("tronscan 旧主机改写仍在（回归）", () => {
    const rewritten = sanitizeUrls("tron", [
      "https://api.tronscan.org",
      "https://apilist.tronscanapi.com",
    ]);
    expect(rewritten).toContain("https://apilist.tronscanapi.com");
    expect(rewritten).not.toContain("https://api.tronscan.org");
  });

  it("Avalanche 高度 maxAttempts=1 只问 drpc，不问 1rpc", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("avalanche.drpc.org")) {
          return jsonResponse({ jsonrpc: "2.0", id: 1, result: "0x100" });
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const height = await getLatestHeight20("avalanche", { maxAttempts: 1 });
    expect(height).toBe(256);
    expect(seen).toHaveLength(1);
    expect(seen.some((u) => u.includes("1rpc.io"))).toBe(false);
  });
});

/**
 * 首页取数模式总扇出（第二轮：高度首页链 + TON 为 maxAttempts=2，
 * 区块 maxAttempts=2，报价 lazyPerCoin）。mock 与第一轮测试同构，
 * 只在 eth_getBlockByNumber 的首选节点行为上分两种情形。
 */
function fanoutMock(blocks429: boolean) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    const body = typeof init?.body === "string" ? init.body : "";
    let method = "";
    try {
      method = (JSON.parse(body).method as string) ?? "";
    } catch {
      method = "";
    }
    if (method === "eth_blockNumber") return jsonResponse({ jsonrpc: "2.0", id: 1, result: "0x10d4f" });
    if (method === "eth_getBlockByNumber") {
      if (blocks429 && url.includes("ethereum.publicnode.com")) {
        return new Response("rate limited", { status: 429 });
      }
      return jsonResponse(rpcBlockResult("0x10d4f"));
    }
    if (method === "getSlot") return jsonResponse({ jsonrpc: "2.0", id: 1, result: 123456 });
    if (method === "chain_getHeader") return jsonResponse({ jsonrpc: "2.0", id: 1, result: { number: "0x7b" } });
    if (method === "block") return jsonResponse({ jsonrpc: "2.0", id: 1, result: { header: { height: 123, hash: "abc" } } });
    if (method === "ledger") return jsonResponse({ result: { ledger_index: 123 } });
    if (url.includes("trongrid")) return jsonResponse({ block_header: { raw_data: { number: 123 } } });
    if (url.includes("tronscan")) return jsonResponse({ data: [{ number: 123 }] });
    if (url.includes("blockchair.com/dogecoin")) return jsonResponse({ data: { blocks: 123 } });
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
    if (url.includes("coingecko")) {
      const obj: Record<string, { usd: number; usd_24h_change: number }> = {};
      for (const m of Object.values(CHAIN_METAS)) obj[m.coingeckoId] = { usd: 100, usd_24h_change: 1 };
      return jsonResponse(obj);
    }
    if (url.includes("coinlore")) {
      return jsonResponse({
        data: Object.values(CHAIN_METAS).map((m) => ({
          symbol: m.symbol,
          price_usd: "100",
          percent_change_24h: "1",
          volume24: 100,
        })),
      });
    }
    if (url.includes("binance")) {
      return jsonResponse(
        Object.values(CHAIN_METAS).map((m) => ({
          symbol: m.binanceSymbol,
          lastPrice: "100",
          priceChangePercent: "1",
          quoteVolume: "100",
        })),
      );
    }
    throw new Error(`unexpected fetch: ${url}`);
  });
}

async function runHomePage(blocks429: boolean) {
  vi.resetModules();
  const chains = await import("@/lib/chains");
  const { getPrices } = await import("@/lib/chains/price");
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (...args: Parameters<typeof fetch>) => {
      calls.push(String(args[0]));
      return (fanoutMock(blocks429) as (...a: Parameters<typeof fetch>) => Promise<Response>)(...args);
    }),
  );
  const enabled = await chains.listEnabledChains20();
  expect(enabled).toHaveLength(21);
  const heights = new Map<string, number | null>();
  await Promise.all(
    enabled.map(async (meta) => {
      try {
        // 与 page.tsx 相同模式：首页链（eth）与 TON 为 maxAttempts=2，其余 1。
        const attempts = meta.id === "eth" || meta.id === "ton" ? 2 : 1;
        heights.set(meta.id, await chains.getLatestHeight20(meta.id, { maxAttempts: attempts as 1 | 2 }));
      } catch {
        heights.set(meta.id, null);
      }
    }),
  );
  expect([...heights.values()].every((h) => typeof h === "number")).toBe(true);
  const homeHeight = heights.get("eth") ?? null;
  expect(homeHeight).not.toBeNull();
  const blocks = await Promise.all(
    Array.from({ length: 6 }, (_, i) => (homeHeight as number) - i).map(async (h) => {
      try {
        return await chains.queryChain20("eth", "block", String(h), { maxAttempts: 2 });
      } catch {
        return null;
      }
    }),
  );
  expect(blocks.filter(Boolean)).toHaveLength(6);
  const prices = await getPrices(enabled.map((m) => m.coingeckoId), { lazyPerCoin: true });
  const uniqueIds = [...new Set(enabled.map((m) => m.coingeckoId))];
  expect(uniqueIds.every((id) => prices.prices[id] !== null)).toBe(true);
  return calls.length;
}

describe("首页取数模式总扇出（第二轮）", () => {
  it("首选端点健康时冷渲染 ≤ 36 次子请求（高度 25 + 区块 6 + 报价 3）", async () => {
    const total = await runHomePage(false);
    expect(total).toBeLessThanOrEqual(36);
  });

  it("publicnode 区块查询 429 时故障转移仍出 6 个区块，冷渲染 ≤ 42 次（高度 25 + 区块 12 + 报价 3）", async () => {
    const total = await runHomePage(true);
    expect(total).toBeLessThanOrEqual(42);
  });
});
