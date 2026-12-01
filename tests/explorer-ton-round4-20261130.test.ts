/**
 * 2026-11-30 生产实拍失败 2 第四轮根因回归测试：第三轮重推后 ?chain=ton
 * 仍 0/5 出满 6 区块、TON 高度仅 2/9。先诊断（临时 Worker 从 Workers
 * 出口实测 21 轮，见 lib/chains/ton.ts 文件头），再修复：
 * 1) tonFetchJson 每次失败记 console.warn（源、kind、状态/错误、耗时），
 *    只记源与状态，不记用户数据——TON 取数路径不再静默。
 * 2) 高度三源循环 [v2 getMasterchainInfo, TonAPI masterchain-head,
 *    v3 /masterchainInfo]（v2 与 v3 桶部分独立）；顺序保持 v2 → TonAPI
 *    → v3，TonAPI 仍为第二次尝试，第三轮测试的锁定行为不变。
 * 3) 区块批量路径：首页 ?chain=ton 传 bulkBlocks 时，6 个并行 getBlock
 *    共享一次 v3 /blocks 调用取最新 6 块（in-flight 去重 + 区块缓存
 *    cap 32）；批量未命中时单块兜底封顶 1 次 toncenter v2；批量重试
 *    封顶 4 次。非批量查询保持第三轮 [v2, TonAPI] 交替。
 * 4) 高度缓存 30s（仅 allowStaleHeight，首页）：缓存命中时 0 上游调用；
 *    用户主动查询不传，仍实时。
 * 5) 429 退避 1000ms → 500ms。
 * 6) 可选 API Key 透传：TONCENTER_API_KEY → X-API-Key（v2/v3），
 *    TONAPI_API_KEY → Authorization: Bearer；无 Key 时匿名。
 * 7) ton 首页冷渲染扇出：健康 ≤30（高度 25 + 批量区块 1 + 报价 3）；
 *    高度第 3 次成功、区块全败的最坏情况 ≤44（高度 27 + 区块 10 +
 *    报价 3），Workers 上限 50。
 * 全部为 hermetic 单元测试：上游 fetch 均以 vi.stubGlobal 模拟，不访问真实网络。
 * 注意：节流队列与缓存为模块级状态——缓存/批量测试用 vi.resetModules +
 * 动态 import 拿新模块；各测试用不同区块高度避免 queryChain20 的 30s
 * 入口缓存互相干扰。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { getLatestHeight20, queryChain20 } from "@/lib/chains";
import { CHAIN_METAS, type BlockInfo20 } from "@/lib/chains/types";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function toncenterBlockHeader(seqno: number): unknown {
  return {
    ok: true,
    result: {
      id: { seqno, workchain: -1, shard: "-9223372036854775808" },
      gen_utime: 1796000000,
      version: 18,
    },
  };
}

function tonapiBlock(seqno: number): unknown {
  return {
    seqno,
    shard: "8000000000000000",
    workchain_id: -1,
    gen_utime: 1796000000,
    tx_quantity: 3,
    root_hash: "aa".repeat(32),
    file_hash: "bb".repeat(32),
    version: 18,
  };
}

/** toncenter v3 /blocks 响应（最新 6 块，seqno 自 topSeqno 递减）。 */
function toncenterV3Blocks(topSeqno: number): unknown {
  return {
    blocks: Array.from({ length: 6 }, (_, i) => ({
      seqno: topSeqno - i,
      gen_utime: String(1796000000 - i * 5),
      tx_count: 3 + i,
      workchain: -1,
      shard: "8000000000000000",
      root_hash: "aa".repeat(32),
      file_hash: "bb".repeat(32),
      version: 18,
    })),
    count: 6,
  };
}

function seqnoFromToncenterUrl(url: string): number {
  const m = url.match(/seqno=(\d+)/);
  return m ? Number(m[1]) : NaN;
}

function seqnoFromTonapiUrl(url: string): number {
  const m = decodeURIComponent(url).match(/\(-1,8000000000000000,(\d+)\)/);
  return m ? Number(m[1]) : NaN;
}

/** 新鲜模块（新鲜节流队列/高度缓存/区块缓存/批量 in-flight）。 */
async function freshChains() {
  vi.resetModules();
  return import("@/lib/chains");
}

describe("TON 取数失败记日志（第四轮可观测性）", () => {
  it("高度 v2 429 时记一条 console.warn，含源 + kind + 429，不含用户数据", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("toncenter")) return new Response("rate limited", { status: 429 });
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    await expect(getLatestHeight20("ton", { maxAttempts: 1 })).rejects.toMatchObject({
      code: "UPSTREAM_HTTP",
    });
    const tonWarns = warnSpy.mock.calls
      .map((c) => String(c[0]))
      .filter((msg) => msg.includes("TON") && msg.includes("height"));
    expect(tonWarns).toHaveLength(1);
    expect(tonWarns[0]).toContain("TON Center");
    expect(tonWarns[0]).toContain("429");
    expect(tonWarns[0]).not.toContain("getAddressInformation");
    expect(tonWarns[0]).not.toContain("getTransactions");
  }, 15000);
});

describe("TON 高度三源循环（第四轮）", () => {
  it("v2 429 → TonAPI 429 → v3 200，maxAttempts=3 出高度", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("toncenter.com/api/v3/masterchainInfo")) {
          return jsonResponse({ seqno: 108780000, last_known_block_id: { seqno: 108780000 } });
        }
        if (url.includes("toncenter")) return new Response("rate limited", { status: 429 });
        if (url.includes("tonapi.io/v2/blockchain/masterchain-head")) {
          return new Response("rate limited", { status: 429 });
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const height = await getLatestHeight20("ton", { maxAttempts: 3 });
    expect(height).toBe(108780000);
    expect(seen.filter((u) => u.includes("/api/v2/getMasterchainInfo"))).toHaveLength(1);
    expect(seen.filter((u) => u.includes("tonapi"))).toHaveLength(1);
    expect(seen.filter((u) => u.includes("/api/v3/masterchainInfo"))).toHaveLength(1);
    expect(seen).toHaveLength(3);
  }, 15000);
});

describe("TON 高度缓存 30s（仅 allowStaleHeight，第四轮）", () => {
  it("缓存命中 0 上游调用；不传 flag 不缓存；过期后重新取数", async () => {
    const chains = await freshChains();
    let fetchCount = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        fetchCount += 1;
        if (url.includes("toncenter")) {
          return jsonResponse({ ok: true, result: { last: { seqno: 108780001 } } });
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const now0 = Date.now();
    let now = now0;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    expect(await chains.getLatestHeight20("ton", { maxAttempts: 1, allowStaleHeight: true })).toBe(108780001);
    expect(fetchCount).toBe(1);
    now = now0 + 1000;
    expect(await chains.getLatestHeight20("ton", { maxAttempts: 1, allowStaleHeight: true })).toBe(108780001);
    expect(fetchCount).toBe(1);
    expect(await chains.getLatestHeight20("ton", { maxAttempts: 1 })).toBe(108780001);
    expect(fetchCount).toBe(2);
    now = now0 + 31000;
    expect(await chains.getLatestHeight20("ton", { maxAttempts: 1, allowStaleHeight: true })).toBe(108780001);
    expect(fetchCount).toBe(3);
  }, 15000);
});

describe("TON 区块批量路径（第四轮）", () => {
  it("6 个并行 getBlock(bulkBlocks) 只发 1 次 v3 /blocks，6 块全回且带真实 txCount/hash", async () => {
    const chains = await freshChains();
    const v3Calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("toncenter.com/api/v3/blocks")) {
          v3Calls.push(url);
          return jsonResponse(toncenterV3Blocks(108780005));
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const heights = [108780005, 108780004, 108780003, 108780002, 108780001, 108780000];
    const blocks = await Promise.all(
      heights.map((h) => chains.queryChain20("ton", "block", String(h), { maxAttempts: 6, bulkBlocks: true })),
    );
    expect(blocks.map((b) => (b as BlockInfo20).height)).toEqual(heights);
    expect(blocks.map((b) => (b as BlockInfo20).txCount)).toEqual([3, 4, 5, 6, 7, 8]);
    expect((blocks[0] as BlockInfo20).hash).toBe("aa".repeat(32));
    expect(blocks.every((b) => (b as BlockInfo20).source === "TON Center")).toBe(true);
    expect(v3Calls).toHaveLength(1);
    // 批量取最新 10 块（覆盖 v2 高度与 v3 窗口的 tip 偏差），不是 6 块。
    expect(v3Calls[0]).toContain("limit=10");
  }, 20000);

  it("v3 /blocks 429 一次后成功：重试 1 次，6 块全回", async () => {
    const chains = await freshChains();
    let v3Calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("toncenter.com/api/v3/blocks")) {
          v3Calls += 1;
          if (v3Calls === 1) return new Response("rate limited", { status: 429 });
          return jsonResponse(toncenterV3Blocks(108780015));
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const heights = [108780015, 108780014, 108780013, 108780012, 108780011, 108780010];
    const blocks = await Promise.all(
      heights.map((h) => chains.queryChain20("ton", "block", String(h), { maxAttempts: 6, bulkBlocks: true })),
    );
    expect(blocks.map((b) => (b as BlockInfo20).height)).toEqual(heights);
    expect(v3Calls).toBe(2);
  }, 20000);

  it("批量未命中（tip 前进）时单块兜底各 1 次 v2，6 块全回", async () => {
    const chains = await freshChains();
    const v3Calls: string[] = [];
    const v2Calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("toncenter.com/api/v3/blocks")) {
          v3Calls.push(url);
          // tip 已前进到 108780010，请求高度 108780000..108779995 全不在批量内。
          return jsonResponse(toncenterV3Blocks(108780010));
        }
        if (url.includes("toncenter") && url.includes("getBlockHeader")) {
          v2Calls.push(url);
          return jsonResponse(toncenterBlockHeader(seqnoFromToncenterUrl(url)));
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const heights = [108780000, 108779999, 108779998, 108779997, 108779996, 108779995];
    const blocks = await Promise.all(
      heights.map((h) => chains.queryChain20("ton", "block", String(h), { maxAttempts: 6, bulkBlocks: true })),
    );
    expect(blocks.map((b) => (b as BlockInfo20).height)).toEqual(heights);
    expect(blocks.every((b) => (b as BlockInfo20).source === "TON Center")).toBe(true);
    expect(blocks.every((b) => (b as BlockInfo20).txCount === null)).toBe(true);
    expect(v3Calls).toHaveLength(1);
    expect(v2Calls).toHaveLength(6);
  }, 30000);

  it("区块缓存：第二次取相邻高度 0 上游调用（批量结果已缓存）", async () => {
    const chains = await freshChains();
    let fetchCount = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        fetchCount += 1;
        if (url.includes("toncenter.com/api/v3/blocks")) {
          return jsonResponse(toncenterV3Blocks(108780025));
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const first = await chains.queryChain20("ton", "block", "108780025", { maxAttempts: 6, bulkBlocks: true });
    expect((first as BlockInfo20).height).toBe(108780025);
    expect(fetchCount).toBe(1);
    const second = await chains.queryChain20("ton", "block", "108780024", { maxAttempts: 6, bulkBlocks: true });
    expect((second as BlockInfo20).height).toBe(108780024);
    expect(fetchCount).toBe(1);
  }, 20000);
});

describe("TON 可选 API Key 透传（第四轮，无 Key 时匿名）", () => {
  it("TONAPI_API_KEY 置位时 TonAPI 调用带 Authorization: Bearer", async () => {
    const seen: { url: string; headers: Record<string, string> }[] = [];
    const prev = process.env.TONAPI_API_KEY;
    process.env.TONAPI_API_KEY = "test-tonapi-key";
    try {
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string, init?: RequestInit) => {
          seen.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
          if (url.includes("toncenter")) return new Response("rate limited", { status: 429 });
          if (url.includes("tonapi.io/v2/blockchain/blocks/")) {
            return jsonResponse(tonapiBlock(seqnoFromTonapiUrl(url)));
          }
          throw new Error(`unexpected fetch: ${url}`);
        }),
      );
      const block = await queryChain20("ton", "block", "900301", { maxAttempts: 2 });
      expect((block as BlockInfo20).source).toBe("TonAPI");
      const tonapiCall = seen.find((s) => s.url.includes("tonapi"));
      expect(tonapiCall?.headers["Authorization"]).toBe("Bearer test-tonapi-key");
      const toncenterCall = seen.find((s) => s.url.includes("toncenter"));
      expect(toncenterCall?.headers["X-API-Key"]).toBeUndefined();
    } finally {
      if (prev === undefined) delete process.env.TONAPI_API_KEY;
      else process.env.TONAPI_API_KEY = prev;
    }
  }, 15000);

  it("TONCENTER_API_KEY 置位时 v3 批量调用带 X-API-Key", async () => {
    const chains = await freshChains();
    const seen: { url: string; headers: Record<string, string> }[] = [];
    const prev = process.env.TONCENTER_API_KEY;
    process.env.TONCENTER_API_KEY = "test-toncenter-key";
    try {
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string, init?: RequestInit) => {
          seen.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
          if (url.includes("toncenter.com/api/v3/blocks")) {
            return jsonResponse(toncenterV3Blocks(108780035));
          }
          throw new Error(`unexpected fetch: ${url}`);
        }),
      );
      const block = await chains.queryChain20("ton", "block", "108780035", { maxAttempts: 6, bulkBlocks: true });
      expect((block as BlockInfo20).height).toBe(108780035);
      const v3Call = seen.find((s) => s.url.includes("/api/v3/blocks"));
      expect(v3Call?.headers["X-API-Key"]).toBe("test-toncenter-key");
    } finally {
      if (prev === undefined) delete process.env.TONCENTER_API_KEY;
      else process.env.TONCENTER_API_KEY = prev;
    }
  }, 15000);
});

/**
 * ton 首页取数模式总扇出（第四轮，home chain = ton）。mock 与第三轮测试
 * 同构，只把 TON 部分换成第四轮模式：高度三源循环（v2 / TonAPI / v3，
 * maxAttempts=6 + allowStaleHeight）、区块批量（v3 /blocks 一次取 6 块，
 * maxAttempts=6 + bulkBlocks）。
 */
function fanoutMockTonRound4(mode: "healthy" | "worst") {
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
      return jsonResponse({
        jsonrpc: "2.0",
        id: 1,
        result: {
          number: "0x10d4f",
          hash: "0xabc",
          timestamp: "0x67300000",
          transactions: ["0x01", "0x02"],
          miner: "0x0000000000000000000000000000000000000000",
        },
      });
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
    if (url.includes("toncenter.com/api/v3/blocks")) {
      if (mode === "worst") return new Response("rate limited", { status: 429 });
      return jsonResponse(toncenterV3Blocks(108770000));
    }
    if (url.includes("toncenter.com/api/v3/masterchainInfo")) {
      // 最坏模式：高度第 3 次成功（v2 429 → TonAPI 429 → v3 200），
      // 这样区块阶段仍会跑，才能测到区块全败的扇出上限。
      return jsonResponse({ seqno: 108770000, last_known_block_id: { seqno: 108770000 } });
    }
    if (url.includes("toncenter")) {
      if (url.includes("getBlockHeader")) {
        if (mode === "worst") return new Response("rate limited", { status: 429 });
        return jsonResponse(toncenterBlockHeader(seqnoFromToncenterUrl(url)));
      }
      if (mode === "worst") return new Response("rate limited", { status: 429 });
      return jsonResponse({ ok: true, result: { last: { seqno: 108770000 } } });
    }
    if (url.includes("tonapi.io/v2/blockchain/blocks/")) {
      return jsonResponse(tonapiBlock(seqnoFromTonapiUrl(url)));
    }
    if (url.includes("tonapi.io/v2/blockchain/masterchain-head")) {
      if (mode === "worst") return new Response("rate limited", { status: 429 });
      return jsonResponse({ seqno: 108770000, shard: "8000000000000000", workchain_id: -1 });
    }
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

async function runTonHomePageRound4(mode: "healthy" | "worst") {
  vi.resetModules();
  const chains = await import("@/lib/chains");
  const { getPrices } = await import("@/lib/chains/price");
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (...args: Parameters<typeof fetch>) => {
      calls.push(String(args[0]));
      return (fanoutMockTonRound4(mode) as (...a: Parameters<typeof fetch>) => Promise<Response>)(...args);
    }),
  );
  const enabled = await chains.listEnabledChains20();
  expect(enabled).toHaveLength(21);
  const heights = new Map<string, number | null>();
  await Promise.all(
    enabled.map(async (meta) => {
      try {
        // 与 page.tsx 相同模式（第四轮）：TON maxAttempts=6 + allowStaleHeight，其余 1。
        heights.set(
          meta.id,
          await chains.getLatestHeight20(meta.id, {
            maxAttempts: meta.id === "ton" ? 6 : 1,
            allowStaleHeight: meta.id === "ton",
          }),
        );
      } catch {
        heights.set(meta.id, null);
      }
    }),
  );
  expect([...heights.values()].every((h) => typeof h === "number")).toBe(true);
  const homeHeight = heights.get("ton") ?? null;
  expect(homeHeight).not.toBeNull();
  const blocks = await Promise.all(
    Array.from({ length: 6 }, (_, i) => (homeHeight as number) - i).map(async (h) => {
      try {
        return await chains.queryChain20("ton", "block", String(h), { maxAttempts: 6, bulkBlocks: true });
      } catch {
        return null;
      }
    }),
  );
  const prices = await getPrices(enabled.map((m) => m.coingeckoId), { lazyPerCoin: true });
  const uniqueIds = [...new Set(enabled.map((m) => m.coingeckoId))];
  expect(uniqueIds.every((id) => prices.prices[id] !== null)).toBe(true);
  return { total: calls.length, blocks: blocks.filter(Boolean).length };
}

describe("ton 首页取数模式总扇出（第四轮）", () => {
  it("健康时冷渲染 ≤ 30 次子请求（高度 25 + 批量区块 1 + 报价 3），6 区块全回", async () => {
    const { total, blocks } = await runTonHomePageRound4("healthy");
    expect(blocks).toBe(6);
    expect(total).toBeLessThanOrEqual(30);
  }, 30000);

  it("高度第 3 次成功、区块全败时冷渲染 ≤ 44 次（高度 27 + 区块 10 + 报价 3），0 区块", async () => {
    const { total, blocks } = await runTonHomePageRound4("worst");
    expect(blocks).toBe(0);
    expect(total).toBeLessThanOrEqual(44);
  }, 60000);
});
