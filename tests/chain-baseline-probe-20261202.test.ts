/**
 * 临时基线探测（2026-12-02 NEAR 恢复 + 21 链复验 lane）：对 21 链逐链实测
 * height / address / block / tx 四类查询，全部走真实上游，不 mock。
 * 结果写入 scratch/chain-baseline-20261202.json（before：NEAR 仍走 v1）。
 * 用完即删，不进回归套件。
 */
import { describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { getLatestHeight20, queryChain20, type ChainId20, type QueryResult20, type TxInfo20 } from "../lib/chains/index";

/** 显式类型谓词：queryChain20 返回联合类型，in 运算符收窄在 next build
 * 的 tsc 下不可靠（/tmp/cfbuild-411e4ccd.log：TS2339 status/blockHeight
 * 不存在于 TxInfo20 | BlockInfo20），改谓词强制收窄。 */
function isTxInfo20(v: QueryResult20): v is TxInfo20 {
  return "status" in v && "blockHeight" in v;
}

const OUT = "/home/hatch/workspace/.jarvis/idea-executions/be9a31c7-bd3d-4600-ac00-7346fa6ce2f1/scratch/chain-baseline-20261202.json";

const FIXTURES: Record<ChainId20, string> = {
  btc: "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa",
  eth: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  tron: "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb",
  bsc: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  solana: "4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM",
  ton: "EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c",
  arbitrum: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  optimism: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  polygon: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  base: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  avalanche: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  cosmos: "cosmos1hsk6jryyqjfhp5dhc55tc9jtckygx0eph6dd02",
  sui: "0x2",
  aptos: "0x1",
  near: "poolv1.near",
  polkadot: "16P6nQ6oigiaVm3GwvSLsNgDhmVpy23YRU5TiRPeQGShjRsi",
  litecoin: "LYhttvnKawAv6RcHQ4eBkNtifuiEA99PFe",
  dogecoin: "DQyfNhuqN9mseL9YmgW8Sh7GNDjUn6oC1R",
  xrp: "r9cZA1mLK5R5Am25ArfXFmqgNwjZgnfk59",
  cardano: "addr1q92vx998ze8f33r40xe09x2g9ryrjkx0xff80dr5tdjk7qjlcm6syyknm87ntldaxg2nqvvdp6fry4g9y4phkeue0nmsegchle",
  stellar: "GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H",
};

const CHAINS = Object.keys(FIXTURES) as ChainId20[];

interface ProbeEntry {
  chain: ChainId20;
  height: { ok: boolean; value: number | null; ms: number; error: string | null };
  address: { ok: boolean; balance: string | null; txCount: number | null; txs: number; source: string | null; ms: number; error: string | null; notes: string[] | null };
  block: { ok: boolean; hash: string | null; txCount: number | null; ms: number; error: string | null; skipped: string | null };
  tx: { ok: boolean; status: string | null; blockHeight: number | null; ms: number; error: string | null; skipped: string | null };
}

const results: ProbeEntry[] = [];

describe("21 链基线实测（before：NEAR v1）", () => {
  for (const chain of CHAINS) {
    it(
      chain,
      async () => {
        const entry: ProbeEntry = {
          chain,
          height: { ok: false, value: null, ms: 0, error: null },
          address: { ok: false, balance: null, txCount: null, txs: 0, source: null, ms: 0, error: null, notes: null },
          block: { ok: false, hash: null, txCount: null, ms: 0, error: null, skipped: null },
          tx: { ok: false, status: null, blockHeight: null, ms: 0, error: null, skipped: null },
        };
        // height
        let t0 = Date.now();
        try {
          const h = await getLatestHeight20(chain);
          entry.height = { ok: true, value: h, ms: Date.now() - t0, error: null };
        } catch (e) {
          entry.height = { ok: false, value: null, ms: Date.now() - t0, error: e instanceof Error ? e.message : String(e) };
        }
        // address
        t0 = Date.now();
        let firstTxHash: string | null = null;
        try {
          const a = await queryChain20(chain, "address", FIXTURES[chain]);
          if (a && typeof a === "object" && "balance" in a) {
            entry.address = {
              ok: true,
              balance: a.balance,
              txCount: a.txCount ?? null,
              txs: a.txs?.length ?? 0,
              source: a.source ?? null,
              ms: Date.now() - t0,
              error: null,
              notes: a.notes ?? null,
            };
            firstTxHash = a.txs?.[0]?.hash ?? null;
          } else {
            entry.address = { ok: false, balance: null, txCount: null, txs: 0, source: null, ms: Date.now() - t0, error: "unexpected shape", notes: null };
          }
        } catch (e) {
          entry.address = { ok: false, balance: null, txCount: null, txs: 0, source: null, ms: Date.now() - t0, error: e instanceof Error ? e.message : String(e), notes: null };
        }
        // block (latest height)
        if (entry.height.value !== null) {
          t0 = Date.now();
          try {
            const b = await queryChain20(chain, "block", String(entry.height.value));
            if (b && typeof b === "object" && "height" in b) {
              entry.block = { ok: true, hash: b.hash ?? null, txCount: b.txCount ?? null, ms: Date.now() - t0, error: null, skipped: null };
            } else {
              entry.block = { ok: false, hash: null, txCount: null, ms: Date.now() - t0, error: "unexpected shape", skipped: null };
            }
          } catch (e) {
            entry.block = { ok: false, hash: null, txCount: null, ms: Date.now() - t0, error: e instanceof Error ? e.message : String(e), skipped: null };
          }
        } else {
          entry.block.skipped = "no height";
        }
        // tx (hash from address result)
        if (firstTxHash) {
          t0 = Date.now();
          try {
            const tx = await queryChain20(chain, "tx", firstTxHash);
            if (tx && typeof tx === "object" && isTxInfo20(tx)) {
              entry.tx = { ok: true, status: tx.status, blockHeight: tx.blockHeight, ms: Date.now() - t0, error: null, skipped: null };
            } else {
              entry.tx = { ok: false, status: null, blockHeight: null, ms: Date.now() - t0, error: "unexpected shape", skipped: null };
            }
          } catch (e) {
            entry.tx = { ok: false, status: null, blockHeight: null, ms: Date.now() - t0, error: e instanceof Error ? e.message : String(e), skipped: null };
          }
        } else {
          entry.tx.skipped = "no tx hash from address result";
        }
        results.push(entry);
        console.log(
          `[probe] ${chain} height=${entry.height.ok ? entry.height.value : "FAIL"} address=${entry.address.ok ? `bal=${entry.address.balance} txs=${entry.address.txs} txCount=${entry.address.txCount}` : "FAIL:" + entry.address.error} block=${entry.block.ok ? `hash=${(entry.block.hash ?? "").slice(0, 12)} txCount=${entry.block.txCount}` : "FAIL:" + (entry.block.error ?? entry.block.skipped)} tx=${entry.tx.ok ? `status=${entry.tx.status} block=${entry.tx.blockHeight}` : "FAIL:" + (entry.tx.error ?? entry.tx.skipped)}`,
        );
        expect(true).toBe(true);
      },
      240_000,
    );
  }

  it("写出基线 JSON", () => {
    mkdirSync("/home/hatch/workspace/.jarvis/idea-executions/be9a31c7-bd3d-4600-ac00-7346fa6ce2f1/scratch", { recursive: true });
    const summary = {
      generatedAt: new Date().toISOString(),
      note: "Real upstream calls only via repo adapters (vitest, no D1 binding -> DEFAULT_ENDPOINTS). VM egress may differ from Workers egress (publicnode.com occasionally challenged from this VM). NEAR still on v1 (before).",
      results,
    };
    writeFileSync(OUT, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
    console.log(`baseline written: ${results.length} chains`);
    expect(results.length).toBe(21);
  });
});
