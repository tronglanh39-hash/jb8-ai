/**
 * P2-B 逐链真实分页测试（mock 上游，不访问真实网络）。
 * 断言：翻页后数据变化（第 2 页哈希与第 1 页无交集）、总数口径真实、
 * 每页 10 笔、hasMore 按上游证据判定；Cardano 不再全量取回（请求带
 * limit/offset）；Polkadot 无 key 时如实标注不支持、有 key 时走 Subscan。
 * B5（TRON/BTC/LTC/DOGE/XRP）只复验现有真实分页，不写新分页逻辑。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { queryChain20 } from "@/lib/chains";
import type { AddressInfo20 } from "@/lib/chains/types";
import { createEvmAdapter20 } from "@/lib/chains/evm";
import { cardanoAdapter } from "@/lib/chains/cardano";
import { tonAdapter } from "@/lib/chains/ton";
import { suiAdapter } from "@/lib/chains/sui";
import { aptosAdapter } from "@/lib/chains/aptos";
import { nearAdapter } from "@/lib/chains/near";
import { cosmosAdapter } from "@/lib/chains/cosmos";
import { stellarAdapter } from "@/lib/chains/stellar";
import { polkadotAdapter } from "@/lib/chains/polkadot";
import { solanaAdapter20, tronAdapter20 } from "@/lib/chains/wrapped";
import { createMempoolAdapter, createBlockcypherAdapter } from "@/lib/chains/utxo";
import { xrpAdapter } from "@/lib/chains/xrp";

const savedEnv: Record<string, string | undefined> = {
  ETHERSCAN_API_KEY: process.env.ETHERSCAN_API_KEY,
  BSCSCAN_API_KEY: process.env.BSCSCAN_API_KEY,
  SUBSCAN_API_KEY: process.env.SUBSCAN_API_KEY,
};

afterEach(() => {
  vi.unstubAllGlobals();
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** 第 1 页 11 笔（探针）、第 2 页 5 笔的 Etherscan txlist 行。 */
function evmTxRow(hash: string) {
  return {
    hash,
    blockNumber: "19000000",
    timeStamp: "1700000000",
    from: "0x0000000000000000000000000000000000000001",
    to: "0x0000000000000000000000000000000000000002",
    value: "1000000000000000000",
    gasUsed: "21000",
    gasPrice: "1000000000",
    isError: "0",
  };
}

/** Etherscan V2 真实语义：offset 为每页条数，第 p 页为第 (p-1)*offset+1 笔起。 */
function stubEvmFetch() {
  const all = Array.from({ length: 15 }, (_, i) =>
    evmTxRow(`0xevm-${String(i + 1).padStart(2, "0")}`),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("api.etherscan.io")) {
        const u = new URL(String(url));
        const page = Number(u.searchParams.get("page") ?? "1");
        const offset = Number(u.searchParams.get("offset") ?? "10");
        const start = (page - 1) * offset;
        return jsonResponse({ status: "1", message: "OK", result: all.slice(start, start + offset) });
      }
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      if (body.method === "eth_getBalance") {
        return jsonResponse({ jsonrpc: "2.0", id: 1, result: "0xde0b6b3a7640000" });
      }
      if (body.method === "eth_call") {
        return jsonResponse({ jsonrpc: "2.0", id: 1, result: "0x0000000000000000000000000000000000000000000000000000000000000000" });
      }
      return jsonResponse({});
    }),
  );
}

const ETH_ADDR = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";

describe("B1 EVM：Etherscan V2 真实分页", () => {
  it("第 1 页 10 笔 + hasMore，第 2 页 5 笔且与第 1 页无交集，总数 15", async () => {
    process.env.ETHERSCAN_API_KEY = "test-key-p2b";
    stubEvmFetch();
    const adapter = createEvmAdapter20({ chain: "eth", chainIdNumber: 1, source: "Ethereum public RPC", symbol: "ETH" });
    const p1 = await adapter.getAddress(ETH_ADDR, { page: 1 });
    const p2 = await adapter.getAddress(ETH_ADDR, { page: 2 });
    expect(p1.txs).toHaveLength(10);
    expect(p1.txHasMore).toBe(true);
    expect(p1.txCount).toBeNull();
    expect(p2.txs).toHaveLength(5);
    expect(p2.txHasMore).toBe(false);
    expect(p2.txCount).toBe(15);
    const h1 = new Set(p1.txs.map((t) => t.hash));
    expect(p2.txs.every((t) => !h1.has(t.hash))).toBe(true);
    expect(p2.txs[0].hash).toBe("0xevm-11");
    // 第 2 页首笔必须是第 11 笔（offset 错位会漏掉它，见 fetchTxListFromExplorer 注记）。
    expect(p1.txs[9].hash).toBe("0xevm-10");
  });

  it("扫描模式一次返回两页合并（15 笔），无 key 时走 notSupported 不静默空白", async () => {
    process.env.ETHERSCAN_API_KEY = "test-key-p2b";
    stubEvmFetch();
    const adapter = createEvmAdapter20({ chain: "eth", chainIdNumber: 1, source: "Ethereum public RPC", symbol: "ETH" });
    const scanned = await adapter.getAddress(ETH_ADDR, { pages: 2 });
    expect(scanned.txs).toHaveLength(15);
    expect(scanned.txHasMore).toBe(false);

    delete process.env.ETHERSCAN_API_KEY;
    delete process.env.BSCSCAN_API_KEY;
    const noKey = await adapter.getAddress(ETH_ADDR, { page: 1 });
    expect(noKey.txs).toHaveLength(0);
    expect(noKey.notSupported).toContain("tx-list");
    expect(noKey.txHasMore).toBe(false);
  });

  it("queryChain20 入口：第 2 页与第 1 页数据不同", async () => {
    process.env.ETHERSCAN_API_KEY = "test-key-p2b";
    stubEvmFetch();
    const p1 = (await queryChain20("eth", "address", ETH_ADDR, { page: 1 })) as AddressInfo20;
    const p2 = (await queryChain20("eth", "address", ETH_ADDR, { page: 2 })) as AddressInfo20;
    expect(p1.txs).toHaveLength(10);
    expect(p2.txs).toHaveLength(5);
    expect(p2.txs[0].hash).not.toBe(p1.txs[0].hash);
  });
});

describe("B2 Cardano：Koios 服务端 limit/offset 分页", () => {
  const ADDR = "addr1q92vx998ze8f33r40xe09x2g9ryrjkx0xff80dr5tdjk7qjlcm6syyknm87ntldaxg2nqvvdp6fry4g9y4phkeue0nmsegchle";
  const seenUrls: string[] = [];
  function stubKoios() {
    seenUrls.length = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seenUrls.push(String(url));
        if (String(url).includes("/address_txs")) {
          const u = new URL(String(url));
          const limit = Number(u.searchParams.get("limit") ?? "11");
          const offset = Number(u.searchParams.get("offset") ?? "0");
          const rows = Array.from({ length: 25 }, (_, i) => ({
            tx_hash: `cardano-tx-${String(i + 1).padStart(2, "0")}`,
            block_height: 10000000 + i,
            block_time: 1700000000 + i,
          }));
          return jsonResponse(rows.slice(offset, offset + limit));
        }
        if (String(url).includes("/address_info")) {
          return jsonResponse([{ address: ADDR, balance: "1000000", utxo_set: [] }]);
        }
        return jsonResponse({});
      }),
    );
  }

  it("第 2 页请求带 offset=10&limit=11，数据与第 1 页不同；第 3 页 5 笔无更多", async () => {
    stubKoios();
    const p1 = await cardanoAdapter.getAddress(ADDR, { page: 1 });
    const p2 = await cardanoAdapter.getAddress(ADDR, { page: 2 });
    const p3 = await cardanoAdapter.getAddress(ADDR, { page: 3 });
    expect(p1.txs).toHaveLength(10);
    expect(p1.txHasMore).toBe(true);
    expect(p1.txCount).toBeNull();
    expect(p2.txs).toHaveLength(10);
    expect(p2.txs[0].hash).toBe("cardano-tx-11");
    expect(p2.txHasMore).toBe(true);
    expect(p3.txs).toHaveLength(5);
    expect(p3.txHasMore).toBe(false);
    const txsUrl = seenUrls.find((u) => u.includes("/address_txs") && u.includes("offset=10"));
    expect(txsUrl).toContain("limit=11");
    // 不再全量取回：第 1 页请求只取 11 行（limit=11），不是无限制全量。
    expect(seenUrls.filter((u) => u.includes("/address_txs")).every((u) => u.includes("limit="))).toBe(true);
  });

  it("扫描模式一次返回两页合并 20 笔", async () => {
    stubKoios();
    const scanned = await cardanoAdapter.getAddress(ADDR, { pages: 2 });
    expect(scanned.txs).toHaveLength(20);
    expect(scanned.txHasMore).toBe(true);
  });
});

describe("B3a TON：lt/hash 游标逐页走", () => {
  const ADDR = "EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c";
  const TOTAL = 25;
  function tonTx(i: number) {
    return {
      utime: 1700000000 + i,
      transaction_id: { lt: String(1000 + i), hash: `ton-hash-${i}` },
      in_msg: { value: "1000000000", source: ADDR, destination: ADDR },
      out_msgs: [],
    };
  }
  function stubTon() {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("getAddressInformation")) {
          return jsonResponse({ ok: true, result: { balance: "1000000000" } });
        }
        if (String(url).includes("getTransactions")) {
          const u = new URL(String(url));
          const limit = Number(u.searchParams.get("limit") ?? "10");
          const hash = u.searchParams.get("hash");
          let start = 0;
          if (hash) {
            const idx = Number(hash.replace("ton-hash-", ""));
            start = Number.isFinite(idx) ? idx : 0;
          }
          const rows = Array.from({ length: TOTAL }, (_, i) => tonTx(i)).slice(start, start + limit);
          return jsonResponse({ ok: true, result: rows });
        }
        if (String(url).includes("jettons")) return jsonResponse({ balances: [] });
        return jsonResponse({});
      }),
    );
  }

  it("第 1/2/3 页依次推进，翻页后数据变化，末页无更多", async () => {
    stubTon();
    const p1 = await tonAdapter.getAddress(ADDR, { page: 1 });
    const p2 = await tonAdapter.getAddress(ADDR, { page: 2 });
    const p3 = await tonAdapter.getAddress(ADDR, { page: 3 });
    expect(p1.txs).toHaveLength(10);
    expect(p1.txHasMore).toBe(true);
    expect(p1.txs[0].hash).toBe("ton-hash-0");
    expect(p2.txs).toHaveLength(10);
    expect(p2.txs[0].hash).toBe("ton-hash-10");
    expect(p2.txHasMore).toBe(true);
    expect(p3.txs).toHaveLength(5);
    expect(p3.txs[0].hash).toBe("ton-hash-20");
    expect(p3.txHasMore).toBe(false);
    expect(p3.txCount).toBeNull();
  });
});

describe("B3a SUI：GraphQL after 游标 + pageInfo", () => {
  const ADDR = "0x0000000000000000000000000000000000000000000000000000000000000002";
  const TOTAL = 25;
  function suiNode(i: number) {
    return {
      digest: `sui-digest-${String(i).padStart(2, "0")}`,
      sender: { address: ADDR },
      effects: { status: "Success", timestamp: "2024-01-01T00:00:00Z" },
    };
  }
  function stubSui() {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        const after: string | undefined = body.variables?.after;
        let start = 0;
        let endCursor: string | null = null;
        let hasNextPage = false;
        if (after === "c1") {
          start = 10;
          endCursor = "c2";
          hasNextPage = true;
        } else if (after === "c2") {
          start = 20;
          endCursor = null;
          hasNextPage = false;
        } else {
          start = 0;
          endCursor = "c1";
          hasNextPage = true;
        }
        const nodes = Array.from({ length: TOTAL }, (_, i) => suiNode(i)).slice(start, start + 10);
        return jsonResponse({
          data: {
            address: {
              balance: { totalBalance: "1000000000" },
              balances: { nodes: [] },
              transactions: { pageInfo: { hasNextPage, endCursor }, nodes },
            },
          },
        });
      }),
    );
  }

  it("第 2 页用 after=c1 取回后 10 笔，第 3 页 5 笔且 hasNextPage=false", async () => {
    stubSui();
    const p1 = await suiAdapter.getAddress(ADDR, { page: 1 });
    const p2 = await suiAdapter.getAddress(ADDR, { page: 2 });
    const p3 = await suiAdapter.getAddress(ADDR, { page: 3 });
    expect(p1.txs).toHaveLength(10);
    expect(p1.txHasMore).toBe(true);
    expect(p1.txs[0].hash).toBe("sui-digest-00");
    expect(p2.txs).toHaveLength(10);
    expect(p2.txs[0].hash).toBe("sui-digest-10");
    expect(p2.txHasMore).toBe(true);
    expect(p3.txs).toHaveLength(5);
    expect(p3.txs[0].hash).toBe("sui-digest-20");
    expect(p3.txHasMore).toBe(false);
  });
});

describe("B4 Sui 检查点交易数：transactions(first: 50) edges 计数", () => {
  function stubCheckpoint(edgeCount: number, hasNextPage: boolean) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        // B4 探针结论：字段是 transactions（不是 transactionBlocks），
        // first 上限 50（不是 100），无 totalCount 字段。
        expect(String(body.query)).toContain("transactions(first: 50)");
        expect(String(body.query)).not.toContain("transactionBlocks");
        expect(String(body.query)).not.toContain("totalCount");
        const edges = Array.from({ length: edgeCount }, (_, i) => ({
          node: { digest: `sui-checkpoint-digest-${i}` },
        }));
        return jsonResponse({
          data: {
            checkpoint: {
              sequenceNumber: 351051277,
              digest: "checkpoint-digest",
              timestamp: "2024-01-01T00:00:00Z",
              transactions: { edges, pageInfo: { hasNextPage } },
            },
          },
        });
      }),
    );
  }

  it("hasNextPage=false 时 edges 长度即总数（41 笔，探针实测区间 39–44）", async () => {
    stubCheckpoint(41, false);
    const block = await suiAdapter.getBlock(351051277);
    expect(block.height).toBe(351051277);
    expect(block.txCount).toBe(41);
  });

  it("hasNextPage=true（>50 笔）时绝不把 50 当总数，txCount 为 null 并注记", async () => {
    stubCheckpoint(50, true);
    const block = await suiAdapter.getBlock(351051277);
    expect(block.txCount).toBeNull();
    expect(block.notes?.some((n) => n.includes("超过 50 笔"))).toBe(true);
  });
});

describe("B3a Aptos：sequence number 游标分页", () => {
  const ADDR = "0x1";
  const TOTAL = 25;
  function aptosTx(seq: number) {
    return {
      hash: `0xaptos-${String(seq).padStart(2, "0")}`,
      sender: ADDR,
      success: true,
      version: String(1000 + seq),
      sequence_number: String(seq),
      timestamp: "1700000000000000",
      gas_used: "10",
      gas_unit_price: "100",
      payload: { function: "0x1::coin::transfer", arguments: [ADDR, "100000000"] },
    };
  }
  function stubAptos() {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/transactions")) {
          const u = new URL(String(url));
          const limit = Number(u.searchParams.get("limit") ?? "10");
          const start = u.searchParams.get("start");
          // 最新在前：seq 24 → 0；start=S 表示取 seq <= S 的段。
          const all = Array.from({ length: TOTAL }, (_, i) => aptosTx(TOTAL - 1 - i));
          const rows = start === null ? all : all.filter((t) => Number(t.sequence_number) <= Number(start));
          return jsonResponse(rows.slice(0, limit));
        }
        if (String(url).includes("/resources")) {
          return jsonResponse([
            { type: "0x1::coin::CoinStore<0x1::aptos_coin::AptosCoin>", data: { coin: { value: "100000000" } } },
          ]);
        }
        return jsonResponse({});
      }),
    );
  }

  it("第 1/2/3 页按 sequence 递减推进，数据不重复", async () => {
    stubAptos();
    const p1 = await aptosAdapter.getAddress(ADDR, { page: 1 });
    const p2 = await aptosAdapter.getAddress(ADDR, { page: 2 });
    const p3 = await aptosAdapter.getAddress(ADDR, { page: 3 });
    expect(p1.txs).toHaveLength(10);
    expect(p1.txHasMore).toBe(true);
    expect(p1.txs[0].hash).toBe("0xaptos-24");
    expect(p2.txs).toHaveLength(10);
    expect(p2.txs[0].hash).toBe("0xaptos-14");
    expect(p2.txHasMore).toBe(true);
    expect(p3.txs).toHaveLength(5);
    expect(p3.txs[0].hash).toBe("0xaptos-04");
    expect(p3.txHasMore).toBe(false);
    const h1 = new Set(p1.txs.map((t) => t.hash));
    expect(p2.txs.every((t) => !h1.has(t.hash))).toBe(true);
  });
});

describe("B3b NEAR：NearBlocks v3 固定窗口 + 本地切片分页", () => {
  const ADDR = "poolv1.near";
  const TOTAL = 25;
  function stubNear() {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        if (body.method === "query") {
          return jsonResponse({ jsonrpc: "2.0", id: "jb8", result: { amount: "1000000000000000000000000", locked: "0", storage_usage: 100 } });
        }
        if (String(url).includes("nearblocks")) {
          // v3 口径（2026-12-02 实测）：GET /v3/accounts/{account}/txns 忽略
          // page/per_page/cursor 等一切分页参数，每次固定返回最新 25 笔，
          // 响应体为 { data: [...], meta: { next_page } }；适配器本地切片。
          // 旧 mock 按 v1 口径返回 { txns: [...] } 且按 URL 参数切片，
          // 适配器读不到 res.data 导致各页 txs 全为 0。
          const rows = Array.from({ length: TOTAL }, (_, i) => ({
            transaction_hash: `near-hash-${String(i + 1).padStart(2, "0")}`,
            signer_account_id: ADDR,
            receiver_account_id: "receiver.near",
            block_timestamp: "1700000000000000000",
            block: { block_height: String(224492710 - i), block_hash: "abc", block_timestamp: "1700000000000000000" },
            actions: [{ action: "Transfer", deposit: "1000" }],
            outcomes_agg: { transaction_fee: "100" },
          }));
          return jsonResponse({ data: rows, meta: { next_page: "Y3Vyc29y" } });
        }
        return jsonResponse({});
      }),
    );
  }

  it("第 2 页取回后 10 笔且与第 1 页不同，第 3 页 5 笔无更多", async () => {
    stubNear();
    const p1 = await nearAdapter.getAddress(ADDR, { page: 1 });
    const p2 = await nearAdapter.getAddress(ADDR, { page: 2 });
    const p3 = await nearAdapter.getAddress(ADDR, { page: 3 });
    expect(p1.txs).toHaveLength(10);
    expect(p1.txHasMore).toBe(true);
    expect(p2.txs).toHaveLength(10);
    expect(p2.txs[0].hash).toBe("near-hash-11");
    expect(p2.txHasMore).toBe(true);
    expect(p3.txs).toHaveLength(5);
    expect(p3.txHasMore).toBe(false);
  });
});

describe("B3b Cosmos：LCD query + pagination 分页", () => {
  const ADDR = "cosmos1hsk6jryyqjfhp5dhc55tc9jtckygx0eph6dd02";
  const TOTAL = 25;
  const seenUrls: string[] = [];
  // B6：接收方（transfer.recipient）mock 行——3 笔新行 + 1 笔与发送方
  // 重复的 cosmos-hash-05（验合并去重）；高度取发送方区间内值以验排序。
  const RECV_TOTAL = 4;
  function recvRow(hash: string, height: number) {
    return {
      txhash: hash,
      height: String(height),
      timestamp: "2024-01-01T00:00:00Z",
      code: 0,
      tx: {
        body: {
          messages: [
            {
              "@type": "/cosmos.bank.v1beta1.MsgSend",
              from_address: "cosmos1sender",
              to_address: ADDR,
              amount: [{ denom: "uatom", amount: "1000" }],
            },
          ],
        },
        auth_info: { fee: { amount: [{ denom: "uatom", amount: "10" }] } },
      },
    };
  }
  function stubCosmos() {
    seenUrls.length = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seenUrls.push(String(url));
        if (String(url).includes("/cosmos/tx/v1beta1/txs?")) {
          const u = new URL(String(url));
          // B6：接收方走 SDK 0.50 的 limit/page 参数（pagination.limit 被节点忽略），
          // 总数在顶层 total。发送方保持原 pagination.limit/offset 口径。
          if (String(url).includes("transfer.recipient")) {
            const limit = Number(u.searchParams.get("limit") ?? "11");
            const page = Number(u.searchParams.get("page") ?? "1");
            const rows = [
              recvRow("cosmos-recv-hash-01", 1023),
              recvRow("cosmos-recv-hash-02", 1013),
              recvRow("cosmos-recv-hash-03", 1003),
              recvRow("cosmos-hash-05", 1020),
            ];
            return jsonResponse({
              tx_responses: rows.slice((page - 1) * limit, page * limit),
              total: String(RECV_TOTAL),
              pagination: null,
            });
          }
          const limit = Number(u.searchParams.get("pagination.limit") ?? "11");
          const offset = Number(u.searchParams.get("pagination.offset") ?? "0");
          // 高度降序：LCD 默认最新在前，hash-01 最高（1024），hash-25 最低（1000）。
          const rows = Array.from({ length: TOTAL }, (_, i) => ({
            txhash: `cosmos-hash-${String(i + 1).padStart(2, "0")}`,
            height: String(1024 - i),
            timestamp: "2024-01-01T00:00:00Z",
            code: 0,
            tx: {
              body: {
                messages: [
                  {
                    "@type": "/cosmos.bank.v1beta1.MsgSend",
                    from_address: ADDR,
                    to_address: "cosmos1receiver",
                    amount: [{ denom: "uatom", amount: "1000" }],
                  },
                ],
              },
              auth_info: { fee: { amount: [{ denom: "uatom", amount: "10" }] } },
            },
          }));
          return jsonResponse({ tx_responses: rows.slice(offset, offset + limit), pagination: { total: String(TOTAL) } });
        }
        if (String(url).includes("/cosmos/bank/v1beta1/balances/")) {
          return jsonResponse({ balances: [{ denom: "uatom", amount: "1000000" }] });
        }
        return jsonResponse({});
      }),
    );
  }

  it("第 1 页走 query 形式、发送+接收合并去重、合并总数未知为 null；第 2 页数据不同；第 3 页 5 笔无更多", async () => {
    stubCosmos();
    const p1 = await cosmosAdapter.getAddress(ADDR, { page: 1 });
    const p2 = await cosmosAdapter.getAddress(ADDR, { page: 2 });
    const p3 = await cosmosAdapter.getAddress(ADDR, { page: 3 });
    expect(p1.txs).toHaveLength(10);
    // B6：发送方总数 25 与接收方总数 4 无法直接相加（重叠未知），合并后总数
    // 保持 null，不编造；只有一路为 0 时才取另一路总数。
    expect(p1.txCount).toBeNull();
    expect(p1.txHasMore).toBe(true);
    expect(p1.notSupported).toBeUndefined();
    // B6：接收方行已合并进列表，重复哈希只出现一次。
    expect(p1.txs.some((t) => t.hash === "cosmos-recv-hash-01")).toBe(true);
    expect(new Set(p1.txs.map((t) => t.hash)).size).toBe(p1.txs.length);
    expect(p1.notes?.some((n) => n.includes("transfer.recipient"))).toBe(true);
    expect(p2.txs).toHaveLength(10);
    expect(p2.txs[0].hash).toBe("cosmos-hash-11");
    expect(p3.txs).toHaveLength(5);
    expect(p3.txHasMore).toBe(false);
    expect(seenUrls.some((u) => u.includes("/cosmos/tx/v1beta1/txs?query="))).toBe(true);
    // B6：接收方用 transfer.recipient（不用 message.recipient）+ limit/page
    // 分页 + ORDER_BY_DESC，绝不用 message.recipient / message.action。
    const recvUrls = seenUrls.filter((u) => u.includes("transfer.recipient"));
    expect(recvUrls.length).toBeGreaterThan(0);
    expect(recvUrls.every((u) => u.includes("order_by=ORDER_BY_DESC"))).toBe(true);
    expect(
      recvUrls.every((u) => {
        const params = new URL(u).searchParams;
        return params.get("limit") !== null && params.get("pagination.limit") === null;
      }),
    ).toBe(true);
    expect(seenUrls.some((u) => u.includes("message.recipient"))).toBe(false);
    expect(seenUrls.some((u) => u.includes("message.action"))).toBe(false);
  });

  it("接收方（transfer.recipient）查询失败时仅展示发送方，总数为发送方总数", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("transfer.recipient")) {
          return jsonResponse({}, 500);
        }
        if (String(url).includes("/cosmos/tx/v1beta1/txs?")) {
          const u = new URL(String(url));
          const limit = Number(u.searchParams.get("pagination.limit") ?? "11");
          const offset = Number(u.searchParams.get("pagination.offset") ?? "0");
          const rows = Array.from({ length: TOTAL }, (_, i) => ({
            txhash: `cosmos-hash-${String(i + 1).padStart(2, "0")}`,
            height: String(1024 - i),
            timestamp: "2024-01-01T00:00:00Z",
            code: 0,
            tx: {
              body: {
                messages: [
                  {
                    "@type": "/cosmos.bank.v1beta1.MsgSend",
                    from_address: ADDR,
                    to_address: "cosmos1receiver",
                    amount: [{ denom: "uatom", amount: "1000" }],
                  },
                ],
              },
              auth_info: { fee: { amount: [{ denom: "uatom", amount: "10" }] } },
            },
          }));
          return jsonResponse({ tx_responses: rows.slice(offset, offset + limit), pagination: { total: String(TOTAL) } });
        }
        if (String(url).includes("/cosmos/bank/v1beta1/balances/")) {
          return jsonResponse({ balances: [{ denom: "uatom", amount: "1000000" }] });
        }
        return jsonResponse({});
      }),
    );
    const info = await cosmosAdapter.getAddress(ADDR, { page: 1 });
    expect(info.txs).toHaveLength(10);
    expect(info.txCount).toBe(25);
    expect(info.notSupported).toBeUndefined();
    expect(info.notes?.some((n) => n.includes("接收方") && n.includes("仅展示发送方"))).toBe(true);
  });

  it("query 与 events 均失败时如实标注 tx-list 不支持", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/cosmos/bank/v1beta1/balances/")) {
          return jsonResponse({ balances: [{ denom: "uatom", amount: "1000000" }] });
        }
        return jsonResponse({}, 500);
      }),
    );
    const info = await cosmosAdapter.getAddress(ADDR, { page: 1 });
    expect(info.txs).toHaveLength(0);
    expect(info.notSupported).toContain("tx-list");
  });
});

describe("B3b Stellar：Horizon cursor 分页（仅 payment 操作）", () => {
  const ADDR = "GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H";
  const TOTAL = 25;
  function stubStellar() {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/operations?")) {
          const u = new URL(String(url));
          const limit = Number(u.searchParams.get("limit") ?? "20");
          const cursor = u.searchParams.get("cursor");
          let start = 0;
          if (cursor) {
            const idx = Number(cursor.replace("pt", ""));
            start = Number.isFinite(idx) ? idx + 1 : 0;
          }
          const records = Array.from({ length: TOTAL }, (_, i) => ({
            id: `op${i}`,
            paging_token: `pt${i}`,
            type: i % 5 === 4 ? "create_account" : "payment",
            from: ADDR,
            to: "GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
            amount: "10",
            asset_type: "native",
            transaction_hash: `stellar-tx-${String(i).padStart(2, "0")}`,
            created_at: "2024-01-01T00:00:00Z",
          }));
          return jsonResponse({ _embedded: { records: records.slice(start, start + limit) } });
        }
        if (String(url).includes("/accounts/")) {
          return jsonResponse({ id: ADDR, sequence: "1", balances: [{ asset_type: "native", balance: "100" }] });
        }
        return jsonResponse({});
      }),
    );
  }

  it("第 1 页 10 笔 payment，第 2 页推进且不重复，第 3 页收尾无更多", async () => {
    stubStellar();
    const p1 = await stellarAdapter.getAddress(ADDR, { page: 1 });
    const p2 = await stellarAdapter.getAddress(ADDR, { page: 2 });
    const p3 = await stellarAdapter.getAddress(ADDR, { page: 3 });
    // 25 条原始操作含 5 条 create_account → payment 共 20 笔：10 + 10 + 0。
    expect(p1.txs).toHaveLength(10);
    expect(p1.txHasMore).toBe(true);
    expect(p1.txs.every((t) => t.hash.startsWith("stellar-tx-"))).toBe(true);
    expect(p2.txs).toHaveLength(10);
    expect(p2.txHasMore).toBe(false);
    const h1 = new Set(p1.txs.map((t) => t.hash));
    expect(p2.txs.every((t) => !h1.has(t.hash))).toBe(true);
    expect(p3.txs).toHaveLength(0);
    expect(p3.txHasMore).toBe(false);
  });
});

describe("B3b Solana：getSignaturesForAddress before 游标分页", () => {
  const ADDR = "4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM";
  const TOTAL = 25;
  function stubSolana() {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        if (body.method === "getBalance") {
          return jsonResponse({ jsonrpc: "2.0", id: 1, result: { context: { slot: 1 }, value: 1000000000 } });
        }
        if (body.method === "getSignaturesForAddress") {
          const opts = body.params?.[1] ?? {};
          const limit = Number(opts.limit ?? 10);
          const before: string | undefined = opts.before;
          let start = 0;
          if (before) {
            const idx = Number(before.replace("sig-", ""));
            start = Number.isFinite(idx) ? idx + 1 : 0;
          }
          const rows = Array.from({ length: TOTAL }, (_, i) => ({
            signature: `sig-${i}`,
            slot: 300000000 + i,
            blockTime: 1700000000 + i,
          }));
          return jsonResponse({ jsonrpc: "2.0", id: 1, result: rows.slice(start, start + limit) });
        }
        if (body.method === "getTokenAccountsByOwner") {
          return jsonResponse({ jsonrpc: "2.0", id: 1, result: { value: [] } });
        }
        return jsonResponse({});
      }),
    );
  }

  it("第 1/2/3 页依次推进，翻页后签名变化，末页无更多", async () => {
    stubSolana();
    const p1 = await solanaAdapter20.getAddress(ADDR, { page: 1 });
    const p2 = await solanaAdapter20.getAddress(ADDR, { page: 2 });
    const p3 = await solanaAdapter20.getAddress(ADDR, { page: 3 });
    expect(p1.txs).toHaveLength(10);
    expect(p1.txHasMore).toBe(true);
    expect(p1.txs[0].hash).toBe("sig-0");
    expect(p2.txs).toHaveLength(10);
    expect(p2.txs[0].hash).toBe("sig-10");
    expect(p2.txHasMore).toBe(true);
    expect(p3.txs).toHaveLength(5);
    expect(p3.txs[0].hash).toBe("sig-20");
    expect(p3.txHasMore).toBe(false);
  });
});

describe("B4 Polkadot：Subscan 交易列表（有 key / 无 key）", () => {
  const ADDR = "16P6nQ6oigiaVm3GwvSLsNgDhmVpy23YRU5TiRPeQGShjRsi";
  const storageHex =
    "0x01000000010000000100000000000000be1905f605000000000000000000000080ea5da92e00000000000000000000000000000000000000000000000000000000000000000000000000000000000080";
  const TOTAL = 25;
  function stubPolkadot(withKey: boolean) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).includes("polkadot.api.subscan.io")) {
          const body = init?.body ? JSON.parse(String(init.body)) : {};
          const page = Number(body.page ?? 0);
          const row = Number(body.row ?? 10);
          const transfers = Array.from({ length: TOTAL }, (_, i) => ({
            hash: `dot-hash-${String(i + 1).padStart(2, "0")}`,
            block_num: 1000 + i,
            block_timestamp: 1700000000 + i,
            from: ADDR,
            to: "16P6nQ6oigiaVm3GwvSLsNgDhmVpy23YRU5TiRPeQGShjRsi",
            amount: "10000000000",
          }));
          return jsonResponse({ data: { count: TOTAL, transfers: transfers.slice(page * row, page * row + row) } });
        }
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        if (body.method === "state_getStorage") {
          return jsonResponse({ jsonrpc: "2.0", id: 1, result: storageHex });
        }
        return jsonResponse({});
      }),
    );
    if (!withKey) delete process.env.SUBSCAN_API_KEY;
  }

  it("无 key：余额正常，tx-list 如实标注不支持，不编数", async () => {
    stubPolkadot(false);
    const info = await polkadotAdapter.getAddress(ADDR, { page: 1 });
    expect(info.balance).toBe("2.5602365886");
    expect(info.txs).toHaveLength(0);
    expect(info.notSupported).toContain("tx-list");
    expect(info.notSupported).toContain("tx-lookup");
    expect(info.txHasMore).toBe(false);
  });

  it("有 key：第 1 页 10 笔、总数 25；第 2 页数据不同且 tx-list 不再标注不支持", async () => {
    process.env.SUBSCAN_API_KEY = "test-subscan-key";
    stubPolkadot(true);
    const p1 = await polkadotAdapter.getAddress(ADDR, { page: 1 });
    const p2 = await polkadotAdapter.getAddress(ADDR, { page: 2 });
    expect(p1.txs).toHaveLength(10);
    expect(p1.txCount).toBe(25);
    expect(p1.txHasMore).toBe(true);
    expect(p1.notSupported).not.toContain("tx-list");
    expect(p1.notSupported).toContain("tx-lookup");
    expect(p2.txs).toHaveLength(10);
    expect(p2.txs[0].hash).toBe("dot-hash-11");
    expect(p2.txHasMore).toBe(true);
    const h1 = new Set(p1.txs.map((t) => t.hash));
    expect(p2.txs.every((t) => !h1.has(t.hash))).toBe(true);
  });
});

describe("B5 验证包：TRON / BTC / DOGE / XRP 现有真实分页复验", () => {
  it("TRON：fingerprint 走到第 2 页，数据变化；第 3 页 5 笔无更多", async () => {
    const ADDR = "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb";
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/v1/accounts/") && String(url).includes("/transactions/trc20")) {
          return jsonResponse({ data: [], meta: {}, success: true });
        }
        if (String(url).includes("/v1/accounts/") && String(url).includes("/transactions")) {
          const u = new URL(String(url));
          const fp = u.searchParams.get("fingerprint");
          const start = fp === "fp1" ? 10 : fp === "fp2" ? 20 : 0;
          const rows = Array.from({ length: 25 }, (_, i) => ({
            txID: `tron-tx-${String(i + 1).padStart(2, "0")}`,
            blockNumber: 1000 + i,
            block_timestamp: 1700000000000 + i,
            ret: [{ contractRet: "SUCCESS", fee: 100 }],
            raw_data: {
              contract: [
                {
                  type: "TransferContract",
                  parameter: {
                    value: {
                      owner_address: "41" + "11".repeat(20),
                      to_address: "41" + "22".repeat(20),
                      amount: 1000000,
                    },
                  },
                },
              ],
            },
          }));
          const slice = rows.slice(start, start + 10);
          const nextFp = start + 10 < 25 ? `fp${start / 10 + 1}` : undefined;
          return jsonResponse({ data: slice, meta: nextFp ? { fingerprint: nextFp } : {}, success: true });
        }
        if (String(url).includes("/v1/accounts/")) {
          return jsonResponse({ data: [{ address: ADDR, balance: 1000000, trc20: [] }], success: true });
        }
        if (String(url).includes("tronscan")) {
          return jsonResponse({ total: 25 });
        }
        return jsonResponse({});
      }),
    );
    const p1 = await tronAdapter20.getAddress(ADDR, { page: 1 });
    const p2 = await tronAdapter20.getAddress(ADDR, { page: 2 });
    const p3 = await tronAdapter20.getAddress(ADDR, { page: 3 });
    expect(p1.txs).toHaveLength(10);
    expect(p1.txHasMore).toBe(true);
    expect(p2.txs).toHaveLength(10);
    expect(p2.txs[0].hash).toBe("tron-tx-11");
    expect(p2.txHasMore).toBe(true);
    expect(p3.txs).toHaveLength(5);
    expect(p3.txHasMore).toBe(false);
    expect(p1.txCount).toBe(25);
  });

  it("BTC：Esplora /txs/chain 游标走到第 2 页（tx25..34），总数 35", async () => {
    const ADDR = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";
    const TOTAL = 35;
    const mempoolTx = (i: number) => ({
      txid: `btc-tx-${String(i).padStart(2, "0")}`,
      status: { confirmed: true, block_height: 900000 + i, block_time: 1700000000 + i },
      fee: 1000,
      vin: [{ prevout: { scriptpubkey_address: ADDR, value: 5000000 } }],
      vout: [{ scriptpubkey_address: "1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2", value: 4000000 }],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/txs/chain/")) {
          const rows = Array.from({ length: TOTAL }, (_, i) => mempoolTx(i));
          return jsonResponse(rows.slice(25));
        }
        if (String(url).includes("/txs")) {
          const rows = Array.from({ length: TOTAL }, (_, i) => mempoolTx(i));
          return jsonResponse(rows.slice(0, 25));
        }
        if (String(url).includes("/address/")) {
          return jsonResponse({
            address: ADDR,
            chain_stats: { funded_txo_sum: 5772015277, spent_txo_sum: 0, tx_count: TOTAL },
            mempool_stats: { funded_txo_sum: 0, spent_txo_sum: 0, tx_count: 0 },
          });
        }
        return jsonResponse({});
      }),
    );
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    const p1 = await adapter.getAddress(ADDR, { page: 1 });
    const p2 = await adapter.getAddress(ADDR, { page: 2 });
    expect(p1.txs).toHaveLength(10);
    expect(p1.txCount).toBe(TOTAL);
    expect(p2.txs).toHaveLength(10);
    expect(p2.txs[0].hash).toBe("btc-tx-25");
    expect(p2.txHasMore).toBe(false);
    expect(p2.txs.every((t) => !p1.txs.some((a) => a.hash === t.hash))).toBe(true);
  });

  it("DOGE：BlockCypher before 游标，第 2 页 10 笔，第 4 页 5 笔无更多", async () => {
    const ADDR = "DQyfNhuqN9mseL9YmgW8Sh7GNDjUn6oC1R";
    const TOTAL = 35;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/addrs/")) {
          const txs = Array.from({ length: TOTAL }, (_, i) => ({
            hash: `doge-tx-${String(i + 1).padStart(2, "0")}`,
            block_height: 1000 + i,
            confirmed: "2024-01-01T00:00:00Z",
            fees: 100,
            inputs: [{ addresses: [ADDR] }],
            outputs: [{ addresses: ["DReceiver"], value: 1000 }],
          }));
          return jsonResponse({ address: ADDR, final_balance: 100000, n_tx: TOTAL, txs });
        }
        return jsonResponse({});
      }),
    );
    const adapter = createBlockcypherAdapter("dogecoin", "BlockCypher", "DOGE");
    const p1 = await adapter.getAddress(ADDR, { page: 1 });
    const p2 = await adapter.getAddress(ADDR, { page: 2 });
    const p4 = await adapter.getAddress(ADDR, { page: 4 });
    expect(p1.txs).toHaveLength(10);
    expect(p1.txCount).toBe(TOTAL);
    expect(p2.txs).toHaveLength(10);
    expect(p2.txs[0].hash).toBe("doge-tx-11");
    expect(p2.txHasMore).toBe(true);
    expect(p4.txs).toHaveLength(5);
    expect(p4.txHasMore).toBe(false);
  });

  it("XRP：rippled marker，第 2 页取回后 10 笔，第 3 页 5 笔且 marker 消失", async () => {
    const ADDR = "r9cZA1mLK5R5Am25ArfXFmqgNwjZgnfk59";
    const TOTAL = 25;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        const method = body.method as string | undefined;
        if (method === "account_info") {
          return jsonResponse({ result: { account_data: { Account: ADDR, Balance: "1000000" } } });
        }
        if (method === "account_lines") {
          return jsonResponse({ result: { lines: [] } });
        }
        if (method === "account_tx") {
          const limit = Number(body.params?.[0]?.limit ?? 10);
          const txs = Array.from({ length: TOTAL }, (_, i) => ({
            tx: {
              hash: `xrp-hash-${String(i + 1).padStart(2, "0")}`,
              Account: ADDR,
              Destination: "rDestination",
              Amount: "1000",
              Fee: "10",
              date: 700000000 + i,
              ledger_index: 1000 + i,
            },
            meta: { TransactionResult: "tesSUCCESS" },
            validated: true,
          }));
          const slice = txs.slice(0, limit);
          return jsonResponse({
            result: {
              transactions: slice,
              ...(slice.length < TOTAL ? { marker: "xrp-marker" } : {}),
            },
          });
        }
        return jsonResponse({ result: {} });
      }),
    );
    const p1 = await xrpAdapter.getAddress(ADDR, { page: 1 });
    const p2 = await xrpAdapter.getAddress(ADDR, { page: 2 });
    const p3 = await xrpAdapter.getAddress(ADDR, { page: 3 });
    expect(p1.txs).toHaveLength(10);
    expect(p1.txHasMore).toBe(true);
    expect(p2.txs).toHaveLength(10);
    expect(p2.txs[0].hash).toBe("xrp-hash-11");
    expect(p2.txHasMore).toBe(true);
    expect(p3.txs).toHaveLength(5);
    expect(p3.txHasMore).toBe(false);
  });
});

describe("B5 验证包：LTC 与 BTC 同源（Mempool 适配器）", () => {
  it("LTC：第 2 页与第 1 页数据不同，总数真实", async () => {
    const ADDR = "LYhttvnKawAv6RcHQ4eBkNtifuiEA99PFe";
    const TOTAL = 35;
    const mempoolTx = (i: number) => ({
      txid: `ltc-tx-${String(i).padStart(2, "0")}`,
      status: { confirmed: true, block_height: 3000000 + i, block_time: 1700000000 + i },
      fee: 1000,
      vin: [{ prevout: { scriptpubkey_address: ADDR, value: 5000000 } }],
      vout: [{ scriptpubkey_address: "LReceiver", value: 4000000 }],
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("/txs/chain/")) {
          return jsonResponse(Array.from({ length: TOTAL }, (_, i) => mempoolTx(i)).slice(25));
        }
        if (String(url).includes("/txs")) {
          return jsonResponse(Array.from({ length: TOTAL }, (_, i) => mempoolTx(i)).slice(0, 25));
        }
        if (String(url).includes("/address/")) {
          return jsonResponse({
            address: ADDR,
            chain_stats: { funded_txo_sum: 100000000, spent_txo_sum: 0, tx_count: TOTAL },
            mempool_stats: { funded_txo_sum: 0, spent_txo_sum: 0, tx_count: 0 },
          });
        }
        return jsonResponse({});
      }),
    );
    const adapter = createMempoolAdapter("litecoin", "Litecoinspace", "LTC");
    const p1 = await adapter.getAddress(ADDR, { page: 1 });
    const p2 = await adapter.getAddress(ADDR, { page: 2 });
    expect(p1.txs).toHaveLength(10);
    expect(p1.txCount).toBe(TOTAL);
    expect(p2.txs).toHaveLength(10);
    expect(p2.txs[0].hash).toBe("ltc-tx-25");
    expect(p2.txs.every((t) => !p1.txs.some((a) => a.hash === t.hash))).toBe(true);
  });
});
