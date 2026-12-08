/**
 * 2026-11-30 生产实拍失败 2 第三轮根因回归测试：第二轮重推后默认页冷启动
 * 5/5 通过，但 ?chain=ton 3 次 0 次出满 6 区块、TON 高度仅 2/5。核实：
 * TON 适配器此前根本不走 tonapi.io——toncenterGet 只挑 toncenter，
 * tonapi 只用于交易详情与 Jetton；6 个区块查询并行突发 + 同节点重试，
 * 在共享 Workers 出口 IP 上被 toncenter 1 req/s 限流打满 429。本文件
 * 锁定第三轮修法：
 * 1) 区块/高度按源交替尝试：偶数次 toncenter、奇数次 TonAPI
 *    （区块 /v2/blockchain/blocks/{元组 id}，高度 /v2/blockchain/masterchain-head）。
 * 2) 同一宿主的调用以 ≥1.05s 间隔串行（模块级节流队列，两宿主各一条）：
 *    6 个并行区块查询不再突发。
 * 3) toncenter 返回 ok:false（区块不存在）是终态，不向 TonAPI 兜底。
 * 4) ton 首页冷渲染扇出：健康 ≤36；toncenter 区块全 429 时 TonAPI 兜底
 *    仍出 6 区块，≤42（Workers 上限 50）。健康用例按第四轮生产首页建模
 *    （bulkBlocks：一次 v3 /blocks 取 10 块，实测 29 次）；429 用例保留
 *    非批量路径，验 TonAPI 兜底（单块查询/详情页仍走该路径）。
 * 全部为 hermetic 单元测试：上游 fetch 均以 vi.stubGlobal 模拟，不访问真实网络。
 * 注意：节流队列为模块级状态——多调用的测试会真实等待 ~1.05s/次，
 * 已按实际耗时放宽 timeout；各测试用不同区块高度避免 queryChain20 的
 * 30s 内存缓存互相干扰；扇出测试用 vi.resetModules + 动态 import 拿
 * 新模块（新鲜节流状态），避免缓存与队列互相干扰。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { getLatestHeight20, queryChain20 } from "@/lib/chains";
import { CHAIN_METAS, type BlockInfo20 } from "@/lib/chains/types";

afterEach(() => {
  vi.unstubAllGlobals();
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

/** toncenter v3 /blocks 批量响应：最新 10 块（与高度 mock 的最新高度
 * 108770000 对齐，seqno 108770000–108769991；v3 自带 tx_count）。 */
function toncenterV3Blocks(): unknown {
  return Array.from({ length: 10 }, (_, i) => ({
    seqno: 108770000 - i,
    gen_utime: "1796000000",
    tx_count: 3,
    workchain: -1,
    shard: "-9223372036854775808",
    root_hash: "aa".repeat(32),
    file_hash: "bb".repeat(32),
    version: 18,
  }));
}

function seqnoFromToncenterUrl(url: string): number {
  const m = url.match(/seqno=(\d+)/);
  return m ? Number(m[1]) : NaN;
}

function seqnoFromTonapiUrl(url: string): number {
  const m = decodeURIComponent(url).match(/\(-1,8000000000000000,(\d+)\)/);
  return m ? Number(m[1]) : NaN;
}

describe("TON 区块按源交替：toncenter 429 → TonAPI 成功", () => {
  it("maxAttempts=2：toncenter 429 后 TonAPI 出块，source 为 TonAPI、txCount 为真实值", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("toncenter")) return new Response("rate limited", { status: 429 });
        if (url.includes("tonapi.io/v2/blockchain/blocks/")) {
          return jsonResponse(tonapiBlock(seqnoFromTonapiUrl(url)));
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const block = await queryChain20("ton", "block", "900201", { maxAttempts: 2 });
    expect(block).toMatchObject({ height: 900201, txCount: 3, source: "TonAPI" });
    expect((block as BlockInfo20).timestamp).toBeTruthy();
    expect(seen.filter((u) => u.includes("toncenter"))).toHaveLength(1);
    expect(seen.filter((u) => u.includes("tonapi"))).toHaveLength(1);
    expect(seen).toHaveLength(2);
  }, 15000);

  it("maxAttempts=2：两源都 429 时抛错，只发 2 次请求", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        return new Response("rate limited", { status: 429 });
      }),
    );
    await expect(queryChain20("ton", "block", "900202", { maxAttempts: 2 })).rejects.toMatchObject({
      code: "UPSTREAM_HTTP",
    });
    expect(seen).toHaveLength(2);
  }, 15000);

  it("maxAttempts=1：toncenter 429 即停，不走 TonAPI", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        return new Response("rate limited", { status: 429 });
      }),
    );
    await expect(queryChain20("ton", "block", "900203", { maxAttempts: 1 })).rejects.toMatchObject({
      code: "UPSTREAM_HTTP",
    });
    expect(seen.some((u) => u.includes("tonapi"))).toBe(false);
    expect(seen).toHaveLength(1);
  });

  it("默认不传 maxAttempts：toncenter 429 → TonAPI 429 → toncenter 成功（3 次交替）", async () => {
    const seen: string[] = [];
    let toncenterCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("toncenter")) {
          toncenterCalls += 1;
          if (toncenterCalls === 1) return new Response("rate limited", { status: 429 });
          return jsonResponse(toncenterBlockHeader(seqnoFromToncenterUrl(url)));
        }
        if (url.includes("tonapi")) return new Response("rate limited", { status: 429 });
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const block = await queryChain20("ton", "block", "900204");
    expect(block).toMatchObject({ height: 900204, source: "TON Center" });
    expect(seen.filter((u) => u.includes("toncenter"))).toHaveLength(2);
    expect(seen.filter((u) => u.includes("tonapi"))).toHaveLength(1);
    expect(seen).toHaveLength(3);
  }, 15000);

  it("toncenter 返回 ok:false（区块不存在）是终态，不兜底 TonAPI", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("toncenter")) return jsonResponse({ ok: false, result: null });
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    await expect(queryChain20("ton", "block", "900205", { maxAttempts: 2 })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect(seen.some((u) => u.includes("tonapi"))).toBe(false);
    expect(seen).toHaveLength(1);
  });
});

describe("TON 区块节流串行：6 个并行查询不再突发", () => {
  it("6 个并行 getBlock 全部成功，且 toncenter 调用起始间隔 ≥900ms", async () => {
    const starts: number[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("toncenter")) {
          starts.push(Date.now());
          return jsonResponse(toncenterBlockHeader(seqnoFromToncenterUrl(url)));
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const heights = [900210, 900211, 900212, 900213, 900214, 900215];
    const blocks = await Promise.all(
      heights.map((h) => queryChain20("ton", "block", String(h), { maxAttempts: 1 })),
    );
    expect(blocks.map((b) => (b as BlockInfo20).height)).toEqual(heights);
    expect(starts).toHaveLength(6);
    const sorted = [...starts].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      // 节流间隔 1050ms，留 150ms 计时抖动余量。
      expect(sorted[i] - sorted[i - 1]).toBeGreaterThanOrEqual(900);
    }
  }, 20000);
});

describe("TON 高度 TonAPI 兜底（非 429 失败也兜底）", () => {
  it("toncenter 抛错（超时）→ TonAPI masterchain-head 成功", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("toncenter")) throw new Error("fetch failed");
        if (url.includes("tonapi.io/v2/blockchain/masterchain-head")) {
          return jsonResponse({ seqno: 108765001, shard: "8000000000000000", workchain_id: -1 });
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const height = await getLatestHeight20("ton", { maxAttempts: 2 });
    expect(height).toBe(108765001);
    expect(seen).toHaveLength(2);
  }, 15000);

  it("toncenter 挂起不返回时首轮 5s 即超时兜底（而非等满 8s），总耗时 < 7s", async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        seen.push(url);
        if (url.includes("toncenter")) {
          // 挂起且响应 abort 信号（模拟真实 fetch 超时）。
          await new Promise<void>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError")),
            );
          });
          throw new Error("unreachable");
        }
        if (url.includes("tonapi.io/v2/blockchain/masterchain-head")) {
          return jsonResponse({ seqno: 108765002, shard: "8000000000000000", workchain_id: -1 });
        }
        throw new Error(`unexpected fetch: ${url}`);
      }),
    );
    const started = Date.now();
    const height = await getLatestHeight20("ton", { maxAttempts: 2 });
    const elapsed = Date.now() - started;
    expect(height).toBe(108765002);
    expect(seen).toHaveLength(2);
    // 首轮超时若仍为 8s，总耗时约 8s；收紧为 5s 后应 < 7s。
    expect(elapsed).toBeLessThan(7000);
  }, 15000);
});

/**
 * ton 首页取数模式总扇出（第三轮，home chain = ton）。mock 与第二轮测试
 * 同构，只把 TON 部分换成按源交替：toncenter 高度/区块头 + TonAPI 区块/
 * masterchain-head（按 URL 解析 seqno 返回真实形态）。
 */
function fanoutMockTon(blocks429: boolean) {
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
    if (url.includes("/api/v3/blocks")) {
      // 第四轮批量路径：v3 /blocks 一次返回最新 10 块（自带 tx_count）。
      // 须在通用 toncenter 分支之前拦截，否则会落到 getMasterchainInfo
      // 形态的回包。429 时与 getBlockHeader 同步 429。
      if (blocks429) return new Response("rate limited", { status: 429 });
      return jsonResponse({ blocks: toncenterV3Blocks() });
    }
    // 2026-12-08 错字段修复：DOGE 链尖高度读 best_block_height（blocks 为总数）。
    if (url.includes("blockchair.com/dogecoin")) return jsonResponse({ data: { blocks: 124, best_block_height: 123 } });
    if (url.includes("blockchair.com/bitcoin")) return jsonResponse({ data: { blocks: 900000 } });
    if (url.includes("blockchain.info")) return jsonResponse({ height: 900000 });
    if (url.includes("/blocks/tip/height")) return new Response("900000", { status: 200 });
    if (url.includes("toncenter")) {
      if (url.includes("getBlockHeader")) {
        if (blocks429) return new Response("rate limited", { status: 429 });
        return jsonResponse(toncenterBlockHeader(seqnoFromToncenterUrl(url)));
      }
      return jsonResponse({ ok: true, result: { last: { seqno: 108770000 } } });
    }
    if (url.includes("tonapi.io/v2/blockchain/blocks/")) {
      return jsonResponse(tonapiBlock(seqnoFromTonapiUrl(url)));
    }
    if (url.includes("tonapi.io/v2/blockchain/masterchain-head")) {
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

async function runTonHomePage(blocks429: boolean, useBulk = false) {
  vi.resetModules();
  const chains = await import("@/lib/chains");
  const { getPrices } = await import("@/lib/chains/price");
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (...args: Parameters<typeof fetch>) => {
      calls.push(String(args[0]));
      return (fanoutMockTon(blocks429) as (...a: Parameters<typeof fetch>) => Promise<Response>)(...args);
    }),
  );
  const enabled = await chains.listEnabledChains20();
  expect(enabled).toHaveLength(21);
  const heights = new Map<string, number | null>();
  await Promise.all(
    enabled.map(async (meta) => {
      try {
        // 与 page.tsx 相同模式：首页链（ton）与 TON 为 maxAttempts=2，其余 1。
        const attempts = meta.id === "ton" ? 2 : 1;
        heights.set(meta.id, await chains.getLatestHeight20(meta.id, { maxAttempts: attempts as 1 | 2 }));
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
        // 生产首页（lib/explorer-home-cache.ts）TON 区块传 bulkBlocks：
        // 6 个并行 getBlock 共享一次 v3 /blocks 调用（v3 自带 tx_count，
        // 不再逐块调 TonAPI 补笔数）。429 用例不传 bulkBlocks，保留
        // 非批量路径，验 TonAPI 兜底（单块查询/详情页仍走该路径）。
        return await chains.queryChain20("ton", "block", String(h), {
          maxAttempts: 2,
          ...(useBulk ? { bulkBlocks: true } : {}),
        });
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

describe("ton 首页取数模式总扇出（第三轮）", () => {
  it("toncenter 健康时冷渲染 ≤ 36 次子请求（高度 25 + 批量区块 1 + 报价 2）", async () => {
    // 健康用例按第四轮生产首页建模（bulkBlocks）：实测 29 次。
    // 旧模型（6 次单块 + 6 次 TonAPI 补笔数 = 40 次）已过期——生产首页
    // 自第四轮起走 v3 批量取块，单块补笔数只发生在非批量查询。
    const total = await runTonHomePage(false, true);
    expect(total).toBeLessThanOrEqual(36);
  }, 30000);

  it("toncenter 区块查询 429 时 TonAPI 兜底仍出 6 个区块，冷渲染 ≤ 42 次（高度 25 + 区块 12 + 报价 2）", async () => {
    const total = await runTonHomePage(true);
    expect(total).toBeLessThanOrEqual(42);
  }, 30000);
});
