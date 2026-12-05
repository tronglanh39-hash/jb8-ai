/**
 * 行情韧性定向测试（2026-12-04，根因调查报告第 1–4 项）。
 * fetch 全 mock，不访问真实网络；每个用例 vi.resetModules 后动态 import，
 * 避免 30 秒服务端内存缓存串扰。
 * 覆盖：空快照不缓存、stale 回退（实时全空 / 10 秒竞速超时 / 超 5 分钟
 * 不再复用）、主路 4 秒超时后走引擎、逐源失败观测（HTTP 状态/超时/网络）。
 */
import { describe, expect, it, vi, afterEach } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.useRealTimers();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const geckoRows = (price = 58000) =>
  jsonResponse([
    { id: "bitcoin", current_price: price, price_change_percentage_24h: 1, total_volume: 1, sparkline_in_7d: { price: [1, 2] } },
    { id: "ethereum", current_price: 1650, price_change_percentage_24h: 1, total_volume: 1 },
    { id: "solana", current_price: 67, price_change_percentage_24h: 1, total_volume: 1 },
    { id: "tron", current_price: 0.3, price_change_percentage_24h: 1, total_volume: 1 },
    { id: "binancecoin", current_price: 537, price_change_percentage_24h: 1, total_volume: 1 },
    { id: "the-open-network", current_price: 0.91, price_change_percentage_24h: 1, total_volume: 1 },
  ]);

const paprikaPrice = (price: number) =>
  jsonResponse({ quotes: { USD: { price, percent_change_24h: 1, volume_24h: 100 } } });

async function loadMarket() {
  return import("@/lib/market");
}

describe("行情韧性：空快照不缓存（2026-12-04）", () => {
  it("全源失败的空快照不落缓存：下次取数仍走上游，恢复后立即有价", async () => {
    const { getMarketSnapshotForCoins, DEFAULT_COINS } = await loadMarket();
    const seen: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        throw new Error("network down");
      }),
    );
    const empty = await getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    expect(empty.source).toBe("none");
    expect(empty.items.every((c) => c.price === null)).toBe(true);
    // 观测：空快照挂失败明细（主路 CoinGecko 网络失败）。
    expect(empty.failures?.some((f) => f.source === "coingecko" && f.kind === "network")).toBe(true);

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        seen.push(url);
        if (url.includes("coingecko")) return geckoRows();
        throw new Error("network down");
      }),
    );
    const recovered = await getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    expect(recovered.source).toBe("coingecko");
    expect(recovered.items[0].price).toBe(58000);
    // 若空快照被缓存，第二次调用会在 TTL 内直接返回空快照、不会再问上游。
    expect(seen.filter((u) => u.includes("coins/markets")).length).toBe(2);
  });

  it("TTL 内失败仍返回内存缓存的好快照（不标记 stale）", async () => {
    const { getMarketSnapshotForCoins, DEFAULT_COINS } = await loadMarket();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) return geckoRows();
        throw new Error("network down");
      }),
    );
    const first = await getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    expect(first.items[0].price).toBe(58000);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const second = await getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    expect(second.items[0].price).toBe(58000);
    expect(second.stale).toBeUndefined();
  });
});

describe("行情韧性：stale 回退（2026-12-04）", () => {
  it("TTL 过期后实时取数全空，返回 5 分钟内的上次好快照并标记 stale", async () => {
    vi.useFakeTimers();
    const { getMarketSnapshotForCoins, DEFAULT_COINS } = await loadMarket();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) return geckoRows();
        throw new Error("network down");
      }),
    );
    const p1 = getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    await vi.advanceTimersByTimeAsync(100);
    const snap1 = await p1;
    expect(snap1.items[0].price).toBe(58000);

    await vi.advanceTimersByTimeAsync(31_000);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const p2 = getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    await vi.advanceTimersByTimeAsync(100);
    const snap2 = await p2;
    expect(snap2.stale).toBe(true);
    expect(snap2.items[0].price).toBe(58000);
    expect(snap2.updatedAt).toBe(snap1.updatedAt);
    expect(snap2.failures?.some((f) => f.source === "coingecko")).toBe(true);
  });

  it("10 秒总超时返回上次好快照并标记 stale（上游挂起不响应）", async () => {
    vi.useFakeTimers();
    const { getMarketSnapshotForCoins, DEFAULT_COINS } = await loadMarket();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) return geckoRows();
        throw new Error("network down");
      }),
    );
    const p1 = getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    await vi.advanceTimersByTimeAsync(100);
    const snap1 = await p1;
    expect(snap1.items[0].price).toBe(58000);

    await vi.advanceTimersByTimeAsync(31_000);
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    );
    const p2 = getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    await vi.advanceTimersByTimeAsync(10_000);
    const snap2 = await p2;
    expect(snap2.stale).toBe(true);
    expect(snap2.items[0].price).toBe(58000);
    expect(snap2.updatedAt).toBe(snap1.updatedAt);
  });

  it("上次好快照超 5 分钟不再复用，返回空快照（不藏旧价）", async () => {
    vi.useFakeTimers();
    const { getMarketSnapshotForCoins, DEFAULT_COINS } = await loadMarket();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) return geckoRows();
        throw new Error("network down");
      }),
    );
    const p1 = getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    await vi.advanceTimersByTimeAsync(100);
    const snap1 = await p1;
    expect(snap1.items[0].price).toBe(58000);

    await vi.advanceTimersByTimeAsync(6 * 60_000);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    const p2 = getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    await vi.advanceTimersByTimeAsync(100);
    const snap2 = await p2;
    expect(snap2.stale).toBeUndefined();
    expect(snap2.source).toBe("none");
    expect(snap2.items.every((c) => c.price === null)).toBe(true);
  });
});

describe("行情韧性：超时预算（2026-12-04）", () => {
  it("CoinGecko 主路 4 秒超时后走引擎：4.5 秒内已有引擎报价（不等满 8 秒）", async () => {
    vi.useFakeTimers();
    const { getMarketSnapshotForCoins, DEFAULT_COINS } = await loadMarket();
    let done = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: { signal?: AbortSignal }) => {
        if (url.includes("coingecko.com/api/v3/coins/markets")) {
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException("AbortError", "AbortError")),
            );
          });
        }
        if (url.includes("coinpaprika")) return paprikaPrice(58000);
        throw new Error("network down");
      }),
    );
    const p = getMarketSnapshotForCoins(DEFAULT_COINS, { refreshSeconds: 30 });
    p.then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(4500);
    expect(done).toBe(true);
    const snap = await p;
    expect(snap.source).toBe("coinpaprika");
    expect(snap.items.filter((c) => c.price === 58000)).toHaveLength(6);
    expect(snap.failures?.some((f) => f.source === "coingecko" && f.kind === "timeout")).toBe(true);
  });
});

describe("行情韧性：逐源失败观测（2026-12-04）", () => {
  it("getPrices 四源全失败时 failures 逐源记录 HTTP 状态与种类，不含 URL", async () => {
    const { getPrices } = await import("@/lib/chains/price");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coingecko")) return new Response("rate limited", { status: 429 });
        if (url.includes("coinpaprika")) throw new Error("network down");
        if (url.includes("kraken")) return new Response("err", { status: 500 });
        throw new Error("network down");
      }),
    );
    const res = await getPrices(["bitcoin", "ethereum"]);
    expect(res.source).toBe("none");
    expect(res.prices.bitcoin).toBeNull();
    const bySource = (s: string) => res.failures?.filter((f) => f.source === s) ?? [];
    expect(bySource("coingecko").some((f) => f.status === 429 && f.kind === "http")).toBe(true);
    expect(bySource("coinpaprika").some((f) => f.kind === "network" && f.status === null)).toBe(true);
    expect(bySource("kraken").some((f) => f.status === 500 && f.kind === "http")).toBe(true);
    expect(bySource("binance").length).toBeGreaterThan(0);
    expect(res.failures?.length).toBeGreaterThan(0);
    for (const f of res.failures ?? []) {
      expect(typeof f.ms).toBe("number");
      expect(f.ms).toBeGreaterThanOrEqual(0);
      expect(typeof f.at).toBe("string");
      expect("url" in f).toBe(false);
    }
  });

  it("fetchJson 超时记 kind timeout（单源 5 秒）", async () => {
    vi.useFakeTimers();
    const { getPrices } = await import("@/lib/chains/price");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: { signal?: AbortSignal }) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("The operation was aborted.", "AbortError")),
          );
        });
      }),
    );
    const p = getPrices(["bitcoin"]);
    // Binance 两 host 串行各等 5 秒，推进 12 秒让整批跑完。
    await vi.advanceTimersByTimeAsync(12_000);
    const res = await p;
    expect(res.source).toBe("none");
    expect(res.failures?.some((f) => f.kind === "timeout")).toBe(true);
    expect(res.failures?.every((f) => f.kind === "timeout")).toBe(true);
  });
});
