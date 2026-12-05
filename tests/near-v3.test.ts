/**
 * NEAR NearBlocks v3 定向测试（2026-12-02 NEAR 恢复 lane）。
 * 全部 hermetic：上游 fetch 以 vi.stubGlobal 模拟，不访问真实网络。
 * 真实 v3 形态见当日 curl 实测：/v3/accounts/{account}/txns 固定返回最新
 * 25 笔（分页参数均被忽略），/v3/txns/{hash} 含 block.block_height。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { nearAdapter } from "@/lib/chains/near";

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function v3Txn(i: number): Record<string, unknown> {
  return {
    transaction_hash: `hash${String(i).padStart(2, "0")}`,
    signer_account_id: "poolv1.near",
    receiver_account_id: "someone.near",
    block_timestamp: "1760000000000000000",
    block: {
      block_height: String(224492710 - i),
      block_hash: "abc",
      block_timestamp: "1760000000000000000",
    },
    actions: [{ action: "FunctionCall", method: "ping", deposit: "0" }],
    actions_agg: { deposit: "1000000000000000000000000" },
    outcomes_agg: { transaction_fee: "123456789000000000000" },
    outcomes: { status: true },
  };
}

const V3_LIST = {
  data: Array.from({ length: 25 }, (_, i) => v3Txn(i)),
  meta: { next_page: "Y3Vyc29y" },
};

const V3_DETAIL = {
  data: {
    transaction_hash: "7yNpaZHj6xg6FGaSRC7ApkzVNA2PGKAPMYwfVFAUaivZ",
    signer_account_id: "poolv1.near",
    receiver_account_id: "poolv1.near",
    block_timestamp: "1760000000000000000",
    block: { block_height: "224492710", block_hash: "abc", block_timestamp: "1760000000000000000" },
    actions: [{ action: "FunctionCall", method: "create_staking_pool", deposit: "0" }],
    actions_agg: { deposit: "3000000000000000000000000000" },
    outcomes_agg: { transaction_fee: "123456789000000000000" },
    outcomes: { status: true },
  },
};

function stubNearFetch(opts?: { list?: unknown; detail?: unknown; listStatus?: number }) {
  const called: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL) => {
      const u = String(url);
      called.push(u);
      if (u.includes("rpc.mainnet.near.org")) {
        return jsonResponse({
          result: { amount: "50566669172332263955988973", locked: "0", storage_usage: 100 },
        });
      }
      if (u.includes("/v3/accounts/")) {
        return jsonResponse(opts?.list ?? V3_LIST, opts?.listStatus ?? 200);
      }
      if (u.includes("/v3/txns/")) {
        return jsonResponse(opts?.detail ?? V3_DETAIL);
      }
      return new Response("{}", { status: 404 });
    }),
  );
  return called;
}

describe("NEAR NearBlocks v3", () => {
  it("第 1 页取 10 笔、hasMore 为真、区块高度为数字、余额正确", async () => {
    const called = stubNearFetch();
    const a = await nearAdapter.getAddress("poolv1.near", { page: 1 });
    expect(a.balance).toBe("50.566669172332263955988973");
    expect(a.txs).toHaveLength(10);
    expect(a.txs[0]?.hash).toBe("hash00");
    expect(a.txs[0]?.blockHeight).toBe(224492710);
    expect(a.txs[0]?.amount).toBe("1");
    expect(a.txHasMore).toBe(true);
    expect(a.txCount).toBeNull();
    // 只发一次列表请求、不发 page=2 探针；不走已退役的 v1。
    expect(called.filter((u) => u.includes("/v3/accounts/"))).toHaveLength(1);
    expect(called.some((u) => u.includes("nearblocks.io/v1"))).toBe(false);
    expect(called.some((u) => u.includes("page=2"))).toBe(false);
  });

  it("第 3 页取 5 笔、hasMore 为假，并附注仅展示最近 25 笔", async () => {
    stubNearFetch();
    const a = await nearAdapter.getAddress("poolv1.near", { page: 3 });
    expect(a.txs).toHaveLength(5);
    expect(a.txs[0]?.hash).toBe("hash20");
    expect(a.txHasMore).toBe(false);
    expect(a.notes?.some((n) => n.includes("仅返回最近 25 笔"))).toBe(true);
  });

  it("扫描模式 pages=2 取 20 笔", async () => {
    stubNearFetch();
    const a = await nearAdapter.getAddress("poolv1.near", { pages: 2 });
    expect(a.txs).toHaveLength(20);
    expect(a.txHasMore).toBe(true);
  });

  it("交易详情含区块高度（v3 新增字段，v1 没有）", async () => {
    stubNearFetch();
    const t = await nearAdapter.getTx("7yNpaZHj6xg6FGaSRC7ApkzVNA2PGKAPMYwfVFAUaivZ");
    expect(t.blockHeight).toBe(224492710);
    expect(t.status).toBe("confirmed");
    expect(t.amount).toBe("3000");
    expect(t.notes).toBeUndefined();
  });

  it("outcomes.status=false 映射为 failed", async () => {
    const failed = structuredClone(V3_DETAIL);
    (failed.data.outcomes as { status: boolean }).status = false;
    stubNearFetch({ detail: failed });
    const t = await nearAdapter.getTx("7yNpaZHj6xg6FGaSRC7ApkzVNA2PGKAPMYwfVFAUaivZ");
    expect(t.status).toBe("failed");
    expect(t.blockHeight).toBe(224492710);
  });

  it("v3 列表失败时余额仍返回、只留附注（不丢整个地址查询）", async () => {
    stubNearFetch({ listStatus: 500 });
    const a = await nearAdapter.getAddress("poolv1.near", { page: 1 });
    expect(a.balance).toBe("50.566669172332263955988973");
    expect(a.txs).toHaveLength(0);
    expect(a.notes?.some((n) => n.includes("最近交易列表暂不可用"))).toBe(true);
  });

  it("next_page 为空时不附 25 笔附注；空窗口返回空列表", async () => {
    stubNearFetch({ list: { data: [], meta: { next_page: null } } });
    const a = await nearAdapter.getAddress("poolv1.near", { page: 1 });
    expect(a.txs).toHaveLength(0);
    expect(a.txHasMore).toBe(false);
    expect(a.notes?.some((n) => n.includes("仅返回最近 25 笔"))).toBe(false);
  });
});
