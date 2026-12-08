/**
 * 兜底数据源定向测试（2026-12-02 NEAR 恢复 + 21 链复验 lane）。
 * 全部 hermetic：上游 fetch 以 vi.stubGlobal 模拟，不访问真实网络。
 * 每个用例先让主源失败、再断言备用源接手；备用源形态均取自当日 curl 实测。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { createEvmAdapter20 } from "@/lib/chains/evm";
import { createDogechainAdapter, createDogecoinAdapter, createLitecoinAdapter } from "@/lib/chains/utxo";
import { tonAdapter } from "@/lib/chains/ton";
import { xrpAdapter } from "@/lib/chains/xrp";

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function blockscoutTx(i: number): Record<string, unknown> {
  return {
    hash: `0xbs${String(i).padStart(2, "0")}`,
    block_number: 26523222 - i,
    status: "ok",
    timestamp: "2026-11-29T20:11:35.000000Z",
    value: "500000000000000",
    fee: { value: "3086745636880" },
    from: { hash: "0x7e2dE15693687bB6303A38cAB9d52eDb5871951f" },
    to: { hash: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045" },
  };
}

describe("EVM Blockscout 回退（仅 eth）", () => {
  function stubEth(blockscoutItems: unknown[], nextPageParams: Record<string, unknown> | null) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const u = String(url);
        if (u.includes("eth.blockscout.com")) {
          return jsonResponse({ items: blockscoutItems, next_page_params: nextPageParams });
        }
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        if (body.method === "eth_getBalance") {
          return jsonResponse({ jsonrpc: "2.0", id: 1, result: "0x1bc16d674ec80000" });
        }
        if (body.method === "eth_call") {
          return jsonResponse({ jsonrpc: "2.0", id: 1, result: "0x" });
        }
        return new Response("{}", { status: 404 });
      }),
    );
  }

  it("无 Etherscan key 时走 Blockscout：第 1 页 10 笔、hasMore 真、来源标注", async () => {
    delete process.env.ETHERSCAN_API_KEY;
    delete process.env.BSCSCAN_API_KEY;
    stubEth(Array.from({ length: 12 }, (_, i) => blockscoutTx(i)), { block_number: 1, index: 1 });
    const adapter = createEvmAdapter20({ chain: "eth", chainIdNumber: 1, source: "Ethereum public RPC", symbol: "ETH" });
    const a = await adapter.getAddress("0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", { page: 1 });
    expect(a.balance).toBe("2");
    expect(a.txs).toHaveLength(10);
    expect(a.txs[0]?.hash).toBe("0xbs00");
    expect(a.txs[0]?.blockHeight).toBe(26523222);
    expect(a.txs[0]?.amount).toBe("0.0005");
    expect(a.txHasMore).toBe(true);
    expect(a.source).toContain("Blockscout");
    expect(a.notes?.some((n) => n.includes("Blockscout"))).toBe(true);
  });

  it("Blockscout 游标取尽时 txCount 为真实总数", async () => {
    delete process.env.ETHERSCAN_API_KEY;
    delete process.env.BSCSCAN_API_KEY;
    stubEth(Array.from({ length: 3 }, (_, i) => blockscoutTx(i)), null);
    const adapter = createEvmAdapter20({ chain: "eth", chainIdNumber: 1, source: "Ethereum public RPC", symbol: "ETH" });
    const a = await adapter.getAddress("0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", { page: 1 });
    expect(a.txs).toHaveLength(3);
    expect(a.txHasMore).toBe(false);
    expect(a.txCount).toBe(3);
  });
});

describe("LTC 复合适配器（Litecoinspace + BlockCypher）", () => {
  function stubLtc() {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("litecoinspace.org")) return new Response("{}", { status: 500 });
        if (u.includes("api.blockcypher.com/v1/ltc/main/addrs/")) {
          return jsonResponse({
            address: "LYhttvnKawAv6RcHQ4eBkNtifuiEA99PFe",
            final_balance: 26295799647,
            n_tx: 158009,
            txs: [
              {
                hash: "ltc-tx-1",
                block_height: 3222915,
                confirmed: "2026-12-02T00:00:00Z",
                inputs: [{ addresses: ["LYhttvnKawAv6RcHQ4eBkNtifuiEA99PFe"] }],
                outputs: [{ addresses: ["LYhttvnKawAv6RcHQ4eBkNtifuiEA99PFe"], value: 100000 }],
                fees: 1000,
              },
            ],
          });
        }
        if (u.includes("api.blockcypher.com/v1/ltc/main")) {
          return jsonResponse({ height: 3222920 });
        }
        if (u.includes("api.blockchair.com/litecoin/stats")) {
          // 2026-12-08 错字段修复：blocks 为区块总数（比链尖高 1），链尖
          // 高度读 best_block_height；两值故意错开，防测试读错字段仍过。
          return jsonResponse({ data: { blocks: 3222921, best_block_height: 3222920 } });
        }
        return new Response("{}", { status: 404 });
      }),
    );
  }

  it("主源 500 时 BlockCypher 兜底余额与交易列表", async () => {
    stubLtc();
    const a = await createLitecoinAdapter().getAddress("LYhttvnKawAv6RcHQ4eBkNtifuiEA99PFe", { page: 1 });
    expect(a.balance).toBe("262.95799647");
    expect(a.txCount).toBe(158009);
    expect(a.txs).toHaveLength(1);
    expect(a.txs[0]?.hash).toBe("ltc-tx-1");
    expect(a.source).toContain("BlockCypher");
  });

  it("主源 500 时最新高度由 BlockCypher/Blockchair 竞速接手", async () => {
    stubLtc();
    const h = await createLitecoinAdapter().getLatestHeight();
    expect(h).toBe(3222920);
  });

  it("Blockchair 竞速腿读 best_block_height 而非 blocks（2026-12-08 错字段修复）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("litecoinspace.org")) return new Response("{}", { status: 500 });
        if (u.includes("api.blockcypher.com/v1/ltc/main")) {
          return new Response("{}", { status: 500 });
        }
        if (u.includes("api.blockchair.com/litecoin/stats")) {
          // blocks（总数）与 best_block_height（链尖）故意错开：读错即失败。
          return jsonResponse({ data: { blocks: 3222921, best_block_height: 3222920 } });
        }
        return new Response("{}", { status: 404 });
      }),
    );
    const h = await createLitecoinAdapter().getLatestHeight();
    expect(h).toBe(3222920);
  });
});

describe("DOGE 复合适配器（BlockCypher + dogechain.info）", () => {
  function dogeTx(i: number): Record<string, unknown> {
    return { block: 6481288 - i, hash: `doge-tx-${i}`, time: 1796181791, value: "10000.03600000" };
  }

  function stubDoge() {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("api.blockcypher.com")) return new Response("{}", { status: 500 });
        if (u.includes("dogechain.info/api/v1/address/balance/")) {
          return jsonResponse({ balance: "130071.56629019", confirmed: "130071.56629019", success: 1 });
        }
        if (u.includes("dogechain.info/api/v1/address/transactions/")) {
          return jsonResponse({ transactions: Array.from({ length: 10 }, (_, i) => dogeTx(i)) });
        }
        return new Response("{}", { status: 404 });
      }),
    );
  }

  it("主源 500 时 dogechain 兜底余额与交易列表（无对手方，如实置 null）", async () => {
    stubDoge();
    const a = await createDogecoinAdapter().getAddress("DQyfNhuqN9mseL9YmgW8Sh7GNDjUn6oC1R", { page: 1 });
    expect(a.balance).toBe("130071.56629019");
    expect(a.txs).toHaveLength(10);
    expect(a.txs[0]?.from).toBeNull();
    expect(a.txs[0]?.to).toBeNull();
    expect(a.txs[0]?.blockHeight).toBe(6481288);
    expect(a.txCount).toBeNull();
    expect(a.source).toContain("dogechain.info");
  });

  it("交易详情无兜底时抛主源错误（不掩盖为 dogechain 的 NOT_SUPPORTED）", async () => {
    stubDoge();
    await expect(createDogecoinAdapter().getTx("doge-tx-0")).rejects.toThrow();
    await expect(createDogecoinAdapter().getTx("doge-tx-0")).rejects.toThrow(/BlockCypher|上游请求失败/);
  });

  it("最新高度读 Blockchair best_block_height 而非 blocks（2026-12-08 错字段修复）", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("api.blockcypher.com")) return new Response("{}", { status: 500 });
        if (u.includes("api.blockchair.com/dogecoin/stats")) {
          // blocks（总数 6,631,411）与 best_block_height（链尖 6,489,371）
          // 取自 2026-12-08 实测；读错字段即高估约 14.2 万。
          return jsonResponse({ data: { blocks: 6631411, best_block_height: 6489371 } });
        }
        return new Response("{}", { status: 404 });
      }),
    );
    const h = await createDogecoinAdapter().getLatestHeight();
    expect(h).toBe(6489371);
  });

  it("dogechain 兜底高度同样读 best_block_height；缺失时抛错不编造", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("api.blockchair.com/dogecoin/stats")) {
          return jsonResponse({ data: { blocks: 6631411, best_block_height: 6489371 } });
        }
        return new Response("{}", { status: 404 });
      }),
    );
    expect(await createDogechainAdapter().getLatestHeight()).toBe(6489371);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("api.blockchair.com/dogecoin/stats")) {
          return jsonResponse({ data: { blocks: 6631411 } });
        }
        return new Response("{}", { status: 404 });
      }),
    );
    await expect(createDogechainAdapter().getLatestHeight()).rejects.toThrow(/未返回最新区块高度/);
  });
});

describe("TON 区块笔数 TonAPI 补位", () => {
  it("toncenter 成功但 txCount 为 null 时用 TonAPI 的 tx_quantity 补位", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.includes("toncenter.com")) {
          return jsonResponse({
            ok: true,
            result: {
              id: { workchain: -1, shard: "8000000000000000", seqno: 123456 },
              gen_utime: 1760000000,
              version: "1",
            },
          });
        }
        if (u.includes("tonapi.io")) {
          return jsonResponse({
            seqno: 123456,
            gen_utime: 1760000000,
            tx_quantity: 42,
            workchain_id: -1,
            shard: "8000000000000000",
            version: "1",
          });
        }
        return new Response("{}", { status: 404 });
      }),
    );
    const b = await tonAdapter.getBlock(123456);
    expect(b.txCount).toBe(42);
    expect(b.notes?.some((n) => n.includes("TonAPI 补位"))).toBe(true);
  });
});

describe("XRP 第二 RPC（xrplcluster.com）", () => {
  it("s2 失败时 xrplcluster 接手余额查询", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const u = String(url);
        if (u.includes("s2.ripple.com")) throw new Error("s2 down");
        if (u.includes("xrplcluster.com")) {
          const body = init?.body ? JSON.parse(String(init.body)) : {};
          if (body.method === "account_info") {
            return jsonResponse({
              result: { account_data: { Account: "r9cZA1mLK5R5Am25ArfXFmqgNwjZgnfk59", Balance: "1000000", OwnerCount: 0 }, ledger_index: 123 },
            });
          }
          if (body.method === "account_lines") return jsonResponse({ result: { lines: [] } });
          if (body.method === "account_tx") return jsonResponse({ result: { transactions: [] } });
          return jsonResponse({ result: {} });
        }
        return new Response("{}", { status: 404 });
      }),
    );
    const a = await xrpAdapter.getAddress("r9cZA1mLK5R5Am25ArfXFmqgNwjZgnfk59", { page: 1 });
    expect(a.balance).toBe("1");
    expect(a.txs).toHaveLength(0);
  });
});
