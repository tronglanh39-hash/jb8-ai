/**
 * JB8.ai BTC 数据源 B 轮根治（2026-11-28）测试。
 * 全部为 hermetic 单元测试：上游 fetch 均以 vi.stubGlobal 模拟，不访问真实网络。
 * 真实多源实测记录见 docs/BTC_SOURCES_B_ROUND.md（本机 curl 实测，非 Workers 出口）。
 *
 * 覆盖：
 * - Esplora 三源回退顺序（Blockstream 429 → mempool.space；前两源 429 → btcscan.org）
 * - 三源全败 → Blockchair 430 → blockchain.info 接管（余额口径 107.73 BTC）
 * - 每源超时（fetchJsonWithTimeout 机制 + 适配器级 4s 超时后换源，真实计时）
 * - queryChain20 30s 内存缓存命中不重复请求上游
 * - 来源标注：tx / block 查询也写清 Esplora 三源内实际命中的 host
 * - 分页修正：/txs/chain/<last_txid>（旧 /txs?after= 实测被上游忽略）
 * - Blockchair Key：有 key 时拼 ?key=，无 key 时不拼、照常 keyless 参与回退
 * - 创世 coinbase 口径注释存在（57.72 vs 107.73 BTC）
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { queryChain20 } from "@/lib/chains";
import { createMempoolAdapter } from "@/lib/chains/utxo";
import { DEFAULT_ENDPOINTS } from "@/lib/chains/config";
import { DEFAULT_RPC_URLS } from "@/lib/blockchain/config";
import { fetchJsonWithTimeout } from "@/lib/blockchain/http";

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.BLOCKCHAIR_API_KEY;
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const GENESIS = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";
const OTHER = "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2";
const GENESIS_TX = "4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b";
const GENESIS_BLOCK_HASH = "000000000019d6689c085ae165831e934ff763ae46a2a6c172b3f1b60a8ce26f";

/** Esplora 口径：创世地址 funded 5772159695 sats（不含不可花费的创世 coinbase）。 */
const esploraAddress = {
  address: GENESIS,
  chain_stats: { funded_txo_sum: 5772159695, spent_txo_sum: 0, tx_count: 67605 },
  mempool_stats: { funded_txo_sum: 0, spent_txo_sum: 0, tx_count: 0 },
};

const esploraTx = {
  txid: GENESIS_TX,
  status: { confirmed: true, block_height: 0, block_time: 1231006505 },
  fee: 0,
  vin: [{ prevout: null }],
  vout: [{ scriptpubkey_address: GENESIS, value: 5000000000 }],
};

const esploraBlock = {
  id: GENESIS_BLOCK_HASH,
  height: 0,
  timestamp: 1231006505,
  tx_count: 1,
  size: 285,
  weight: 1140,
  merkle_root: "4a5e1e4baab89f3a32518a88c31bc87f618f76673e2cc77ab2127b7afdeda33b",
};

/** blockchain.info 口径：final_balance 含创世 coinbase，107.73 BTC。 */
const blockchainInfoAddress = {
  address: GENESIS,
  final_balance: 10773195983,
  n_tx: 67623,
  total_received: 10773195983,
  total_sent: 0,
  txs: [],
};

describe("BTC Esplora 三源回退顺序（mock）", () => {
  it("默认端点为 Blockstream → mempool.space → btcscan.org（新旧两套配置一致，不含被 429 的 emzy）", () => {
    expect(DEFAULT_ENDPOINTS.btc).toEqual([
      "https://blockstream.info/api",
      "https://mempool.space/api",
      "https://btcscan.org/api",
    ]);
    expect(DEFAULT_RPC_URLS.btc).toEqual(DEFAULT_ENDPOINTS.btc);
    for (const u of DEFAULT_ENDPOINTS.btc) expect(u).not.toContain("emzy");
  });

  it("Blockstream 429 → mempool.space 接管地址查询，notes 写清实际 host", async () => {
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    const fetchMock = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.includes("blockstream.info")) {
        return new Response("rate limited", { status: 429 });
      }
      if (u.includes("mempool.space/api/address/") && u.endsWith("/txs")) return jsonResponse([]);
      if (u.includes("mempool.space/api/address/")) return jsonResponse(esploraAddress);
      if (u.includes("coingecko")) {
        return jsonResponse({ bitcoin: { usd: 60000, usd_24h_change: 0 } });
      }
      return jsonResponse({});
    });
    vi.stubGlobal("fetch", fetchMock);
    const info = await adapter.getAddress(GENESIS);
    expect(info.balance).toBe("57.72159695");
    expect(info.txCount).toBe(67605);
    expect(info.source).toBe("Blockstream");
    expect(info.notes?.join(" ")).toContain("mempool.space");
  });

  it("Blockstream 与 mempool.space 均 429 → btcscan.org 接管", async () => {
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        seen.push(u);
        if (u.includes("blockstream.info") || u.includes("mempool.space")) {
          return new Response("rate limited", { status: 429 });
        }
        if (u.includes("btcscan.org/api/address/") && u.endsWith("/txs")) return jsonResponse([]);
        if (u.includes("btcscan.org/api/address/")) return jsonResponse(esploraAddress);
        if (u.includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 60000, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    const info = await adapter.getAddress(GENESIS);
    expect(info.balance).toBe("57.72159695");
    expect(info.notes?.join(" ")).toContain("btcscan.org");
    expect(seen.some((u) => u.includes("btcscan.org"))).toBe(true);
  });

  it("Esplora 三源全败 + Blockchair 430 → blockchain.info 接管（107.73 BTC 口径 + 口径说明）", async () => {
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("blockstream.info") || u.includes("mempool.space") || u.includes("btcscan.org")) {
          return new Response("rate limited", { status: 429 });
        }
        if (u.includes("blockchair.com")) {
          return new Response(JSON.stringify({ data: null }), {
            status: 430,
            headers: { "content-type": "application/json" },
          });
        }
        if (u.includes("blockchain.info/rawaddr")) return jsonResponse(blockchainInfoAddress);
        if (u.includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 60000, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    const info = await adapter.getAddress(GENESIS);
    expect(info.source).toBe("blockchain.info");
    expect(info.balance).toBe("107.73195983");
    expect(info.notes?.join(" ")).toContain("coinbase");
  });

  it("交易详情：Blockstream 429 → mempool.space 接管，notes 写清实际 host", async () => {
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("blockstream.info")) {
          return new Response("rate limited", { status: 429 });
        }
        if (u.includes("mempool.space/api/tx/")) return jsonResponse(esploraTx);
        return jsonResponse({});
      }),
    );
    const tx = await adapter.getTx(GENESIS_TX);
    expect(tx.hash).toBe(GENESIS_TX);
    expect(tx.amount).toBe("50");
    expect(tx.fee).toBe("0");
    expect(tx.blockHeight).toBe(0);
    expect(tx.notes?.join(" ")).toContain("mempool.space");
  });

  it("区块查询：Blockstream 429 → mempool.space 接管（block-height + block），notes 写清实际 host", async () => {
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("blockstream.info")) {
          return new Response("rate limited", { status: 429 });
        }
        if (u.includes("mempool.space/api/block-height/")) {
          return new Response(GENESIS_BLOCK_HASH, { status: 200 });
        }
        if (u.includes("mempool.space/api/block/")) return jsonResponse(esploraBlock);
        return jsonResponse({});
      }),
    );
    const block = await adapter.getBlock(0);
    expect(block.height).toBe(0);
    expect(block.hash).toBe(GENESIS_BLOCK_HASH);
    expect(block.txCount).toBe(1);
    expect(block.notes?.join(" ")).toContain("mempool.space");
  });
});

describe("BTC 每源超时（mock）", () => {
  it("fetchJsonWithTimeout：挂起的上游在 timeoutMs 后 abort，报 TIMEOUT", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        await new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        });
      }),
    );
    await expect(
      fetchJsonWithTimeout("https://example.invalid/x", { timeoutMs: 50 }),
    ).rejects.toMatchObject({ code: "TIMEOUT" });
  });

  it("适配器级：Blockstream 地址查询挂起 4s 超时后换 mempool.space（真实计时）", async () => {
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const u = String(url);
        if (u.includes("blockstream.info/api/address/") && !u.includes("/txs")) {
          // 只挂起地址查询本身；交易列表直接 429，避免两次 4s 等待。
          await new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError")),
            );
          });
          throw new Error("unreachable");
        }
        if (u.includes("blockstream.info")) {
          return new Response("rate limited", { status: 429 });
        }
        if (u.includes("mempool.space/api/address/") && u.endsWith("/txs")) return jsonResponse([]);
        if (u.includes("mempool.space/api/address/")) return jsonResponse(esploraAddress);
        if (u.includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 60000, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    const started = Date.now();
    const info = await adapter.getAddress(GENESIS);
    const elapsed = Date.now() - started;
    expect(info.balance).toBe("57.72159695");
    expect(info.notes?.join(" ")).toContain("mempool.space");
    // 单源上限 4s：挂起的 Blockstream 应在约 4s 时超时，而不是等满 8s 默认超时。
    expect(elapsed).toBeGreaterThanOrEqual(3500);
    expect(elapsed).toBeLessThan(8000);
  }, 15000);
});

describe("BTC 缓存：queryChain20 30s 内存缓存命中不重复请求上游", () => {
  it("同一地址连续两次查询，第二次不产生新的上游 fetch", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const u = String(url);
      if (u.includes("/address/") && u.endsWith("/txs")) return jsonResponse([]);
      if (u.includes("/address/")) {
        return jsonResponse({
          address: OTHER,
          chain_stats: { funded_txo_sum: 100000000, spent_txo_sum: 0, tx_count: 5 },
          mempool_stats: { funded_txo_sum: 0, spent_txo_sum: 0, tx_count: 0 },
        });
      }
      if (u.includes("coingecko")) {
        return jsonResponse({ bitcoin: { usd: 60000, usd_24h_change: 0 } });
      }
      return jsonResponse({});
    });
    vi.stubGlobal("fetch", fetchMock);
    const first = await queryChain20("btc", "address", OTHER, { page: 1 });
    const callsAfterFirst = fetchMock.mock.calls.length;
    expect(callsAfterFirst).toBeGreaterThan(0);
    if (first.chain !== "btc" || !("balance" in first)) throw new Error("期望地址结果");
    expect(first.balance).toBe("1");
    const second = await queryChain20("btc", "address", OTHER, { page: 1 });
    expect(second).toEqual(first);
    expect(fetchMock.mock.calls.length).toBe(callsAfterFirst);
  });
});

describe("BTC 分页修正：/txs/chain/<last_txid>（mock）", () => {
  it("第 2 页走 /txs/chain/ 游标，返回第 2 页交易而非重复第 1 页", async () => {
    const page1 = Array.from({ length: 25 }, (_, i) => ({
      txid: `p1-${String(i).padStart(2, "0")}`.padEnd(64, "a"),
      status: { confirmed: true, block_height: 977800 - i, block_time: 1795800000 - i * 600 },
      fee: 1000,
      vin: [{ prevout: { scriptpubkey_address: OTHER, value: 200000 } }],
      vout: [{ scriptpubkey_address: GENESIS, value: 100000 }],
    }));
    const page2 = Array.from({ length: 25 }, (_, i) => ({
      txid: `p2-${String(i).padStart(2, "0")}`.padEnd(64, "b"),
      status: { confirmed: true, block_height: 977700 - i, block_time: 1795700000 - i * 600 },
      fee: 2000,
      vin: [{ prevout: { scriptpubkey_address: OTHER, value: 300000 } }],
      vout: [{ scriptpubkey_address: GENESIS, value: 200000 }],
    }));
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        seen.push(u);
        if (u.includes("/txs/chain/")) return jsonResponse(page2);
        if (u.endsWith("/txs")) return jsonResponse(page1);
        if (u.includes("/address/")) return jsonResponse(esploraAddress);
        if (u.includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 60000, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    const info = await queryChain20("btc", "address", GENESIS, { page: 2 });
    if (info.chain !== "btc" || !("txs" in info)) throw new Error("期望地址结果");
    expect(info.txs).toHaveLength(10);
    expect(info.txs[0].hash).toBe(page2[0].txid);
    expect(info.txs.every((t) => page2.some((p) => p.txid === t.hash))).toBe(true);
    expect(seen.some((u) => u.includes("/txs/chain/"))).toBe(true);
    // 旧参数 /txs?after= 不得再出现（上游会忽略它，导致第 2 页重复第 1 页）。
    expect(seen.some((u) => u.includes("/txs?after="))).toBe(false);
  });
});

describe("Blockchair Key 占位（mock）", () => {
  it("有 BLOCKCHAIR_API_KEY 时请求拼 ?key=（无 key 时不拼）", async () => {
    process.env.BLOCKCHAIR_API_KEY = "test-key-xyz";
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        seen.push(u);
        if (u.includes("blockstream.info") || u.includes("mempool.space") || u.includes("btcscan.org")) {
          return new Response("rate limited", { status: 429 });
        }
        if (u.includes("blockchair.com/bitcoin/dashboards/address")) {
          return jsonResponse({
            data: {
              [GENESIS]: {
                address: { balance: 10773195983, transaction_count: 67623 },
                transactions: [],
              },
            },
          });
        }
        if (u.includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 60000, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    const info = await adapter.getAddress(GENESIS);
    expect(info.source).toBe("Blockchair");
    expect(info.balance).toBe("107.73195983");
    const bcUrl = seen.find((u) => u.includes("blockchair.com"));
    expect(bcUrl).toContain("key=test-key-xyz");
  });

  it("无 BLOCKCHAIR_API_KEY 时 Blockchair 请求不带 key 参数，照常 keyless 参与回退", async () => {
    delete process.env.BLOCKCHAIR_API_KEY;
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        seen.push(u);
        if (u.includes("blockstream.info") || u.includes("mempool.space") || u.includes("btcscan.org")) {
          return new Response("rate limited", { status: 429 });
        }
        if (u.includes("blockchair.com/bitcoin/dashboards/address")) {
          return jsonResponse({
            data: {
              [GENESIS]: {
                address: { balance: 10773195983, transaction_count: 67623 },
                transactions: [],
              },
            },
          });
        }
        if (u.includes("coingecko")) {
          return jsonResponse({ bitcoin: { usd: 60000, usd_24h_change: 0 } });
        }
        return jsonResponse({});
      }),
    );
    const info = await adapter.getAddress(GENESIS);
    expect(info.source).toBe("Blockchair");
    const bcUrl = seen.find((u) => u.includes("blockchair.com"));
    expect(bcUrl).not.toContain("key=");
  });
});

describe("创世 coinbase 口径注释存在", () => {
  it("utxo.ts 与 CHAIN_API.md 均写明 57.72 / 107.73 BTC 口径差异", () => {
    const utxoSrc = readFileSync(new URL("../lib/chains/utxo.ts", import.meta.url), "utf8");
    expect(utxoSrc).toContain("57.72");
    expect(utxoSrc).toContain("107.73");
    const docSrc = readFileSync(new URL("../docs/CHAIN_API.md", import.meta.url), "utf8");
    expect(docSrc).toContain("57.72");
    expect(docSrc).toContain("107.73");
  });
});
