/**
 * 交易所资产看板 lane（2026-12-02）：DefiLlama 提炼逻辑 + 采集 + 读路径。
 * fetch 全 mock，不访问真实网络；D1 用内存 stub，不碰真实库。
 */
import { describe, expect, it } from "vitest";
import {
  cleanTotalAssets,
  collectCexReserves,
  dedupeDailyPoints,
  deriveChange24h,
  deriveNetInflow,
  fetchTvl,
  getLatestCexReserves,
  pick30dBaseDay,
  refineExchange,
  type CexReserveRow,
  type ProtocolPayload,
  type ProtocolsRow,
} from "@/lib/cex-reserves";
import type { D1Like } from "@/lib/d1";

/** 最小内存 D1 stub：只实现本 lane 用到的 prepare/bind/first/all/run/batch。 */
class StubDb implements D1Like {
  snapshots = new Map<string, Record<string, unknown>>();
  runs: Record<string, unknown>[] = [];

  prepare(sql: string) {
    const stmt: {
      sql: string;
      args: unknown[];
      bind(...args: unknown[]): typeof stmt;
      first<T>(): Promise<T | null>;
      all<T>(): Promise<{ results: T[] }>;
      run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
    } = {
      sql,
      args: [],
      bind(...args: unknown[]) {
        stmt.args = args;
        return stmt;
      },
      first: async <T>(): Promise<T | null> => {
        if (sql.includes("MAX(snapshot_date)")) {
          const dates = [...this.snapshots.values()].map((r) => r.snapshot_date as string);
          const d = dates.length > 0 ? dates.sort().at(-1)! : null;
          return { d } as unknown as T;
        }
        return null;
      },
      all: async <T>(): Promise<{ results: T[] }> => {
        if (sql.includes("FROM cex_reserves_snapshots WHERE snapshot_date")) {
          const date = stmt.args[0] as string;
          const rows = [...this.snapshots.values()].filter((r) => r.snapshot_date === date);
          rows.sort((a, b) => {
            if (a.status !== b.status) return a.status === "ok" ? -1 : 1;
            const av = a.total_assets_usd as number | null;
            const bv = b.total_assets_usd as number | null;
            if (av === null && bv === null) return 0;
            if (av === null) return 1;
            if (bv === null) return -1;
            return bv - av;
          });
          return { results: rows as unknown as T[] };
        }
        return { results: [] };
      },
      run: async (): Promise<{ success: boolean; meta?: { changes?: number } }> => {
        if (sql.includes("INSERT INTO cex_reserves_snapshots")) {
          const a = stmt.args;
          const key = `${a[0]}|${a[16]}`;
          this.snapshots.set(key, {
            slug: a[0],
            name: a[1],
            status: a[2],
            total_assets_usd: a[3],
            change_24h_usd: a[4],
            change_24h_pct: a[5],
            net_inflow_24h_usd: a[6],
            net_inflow_30d_usd: a[7],
            btc_amount: a[8],
            btc_usd: a[9],
            eth_amount: a[10],
            eth_usd: a[11],
            usdt_amount: a[12],
            usdt_usd: a[13],
            usdc_amount: a[14],
            usdc_usd: a[15],
            snapshot_date: a[16],
            source_url: a[17],
            por_url: a[18],
            fetched_at: a[19],
          });
          return { success: true, meta: { changes: 1 } };
        }
        if (sql.includes("INSERT INTO evaluation_collection_runs")) {
          this.runs.push({ batch: stmt.args[0], status: stmt.args[1], items: stmt.args[2] });
          return { success: true, meta: { changes: 1 } };
        }
        return { success: true };
      },
    };
    return stmt;
  }

  async batch(statements: unknown[]): Promise<unknown[]> {
    const out: unknown[] = [];
    for (const s of statements as { run(): Promise<unknown> }[]) out.push(await s.run());
    return out;
  }
}

const FETCHED_AT = "2026-12-02T03:00:00.000Z";

/** 只抛指定错误的 D1 stub：模拟 D1 7500 限额 / 表不存在等读失败。 */
class ThrowingDb extends StubDb {
  constructor(private readonly thrown: unknown) {
    super();
  }
  override prepare(): never {
    throw this.thrown;
  }
}

describe("dedupeDailyPoints", () => {
  it("同一天午夜点 + 日内更新点只留最后一点", () => {
    const points = [
      { date: 1795996800, totalLiquidityUSD: 108805314371 }, // 2026-11-30
      { date: 1796083200, totalLiquidityUSD: 107856965338 }, // 2026-12-01
      { date: 1796169600, totalLiquidityUSD: 107485498556 }, // 2026-12-02 00:00
      { date: 1796179199, totalLiquidityUSD: 107554957242 }, // 2026-12-02 02:39:59
    ];
    const out = dedupeDailyPoints(points);
    expect(out).toHaveLength(3);
    expect(out[2]).toEqual({ date: 1796179199, totalLiquidityUSD: 107554957242 });
    expect(out[0].date).toBe(1795996800);
  });

  it("无序输入仍按时间升序返回", () => {
    const out = dedupeDailyPoints([
      { date: 1796083200, v: 2 },
      { date: 1795996800, v: 1 },
    ]);
    expect(out.map((p) => p.v)).toEqual([1, 2]);
  });
});

describe("cleanTotalAssets", () => {
  it("剔除含 OwnTokens 的键", () => {
    expect(
      cleanTotalAssets({
        Bitcoin: 37930000000,
        Ethereum: 40000000000,
        Tron: 29624957242.84,
        "Binance-OwnTokens": 20621635177,
        "Op_Bnb-OwnTokens": 33954334,
        OwnTokens: 20655589511,
      }),
    ).toBeCloseTo(107554957242.84, 2);
  });

  it("无有效值为 null", () => {
    expect(cleanTotalAssets(null)).toBeNull();
    expect(cleanTotalAssets({})).toBeNull();
    expect(cleanTotalAssets({ "Binance-OwnTokens": 100 })).toBeNull();
  });
});

describe("deriveNetInflow", () => {
  it("价格中性：量变 × 最新价求和", () => {
    // BTC +10 @ $100k，ETH -5 @ $3k，USDT +1,000,000 @ $1 → +$1,000,000 - $15,000 + $1,000,000
    const inflow = deriveNetInflow(
      { BTC: 110, ETH: 95, USDT: 2000000 },
      { BTC: 100, ETH: 100, USDT: 1000000 },
      { BTC: 11000000, ETH: 285000, USDT: 2000000 },
    );
    expect(inflow).toBeCloseTo(1000000 - 15000 + 1000000, 2);
  });

  it("缺价的币种跳过；全无价返回 null", () => {
    expect(deriveNetInflow({ BTC: 110 }, { BTC: 100 }, {})).toBeNull();
    expect(deriveNetInflow({}, {}, {})).toBeNull();
  });
});

const binanceProtocolsRow: ProtocolsRow = {
  slug: "binance-cex",
  name: "Binance CEX",
  category: "CEX",
  tvl: 107554957242.84,
  change_1d: -0.4072721959327339,
};

describe("pick30dBaseDay", () => {
  const LATEST = 1796179199; // 2026-12-02
  it("取最新日约 30 天前的一天（目标日当天优先）", () => {
    const day = pick30dBaseDay(
      [{ date: 1793587199 }, { date: 1796083200 }, { date: LATEST }],
      LATEST,
    );
    expect(day?.date).toBe(1793587199);
  });

  it("目标日之后的天不取，取目标日之前最近的一天", () => {
    const day = pick30dBaseDay(
      [{ date: 1793500799 }, { date: 1793673599 }, { date: LATEST }],
      LATEST,
    );
    expect(day?.date).toBe(1793500799);
  });

  it("序列不足 25 天时返回 undefined（不编 30D）", () => {
    expect(pick30dBaseDay([{ date: 1796083200 }, { date: LATEST }], LATEST)).toBeUndefined();
  });

  it("最近可取日超过 45 天时返回 undefined（不断档硬算）", () => {
    expect(pick30dBaseDay([{ date: 1791000000 }, { date: LATEST }], LATEST)).toBeUndefined();
  });
});

const binanceProtocol: ProtocolPayload = {
  tvl: [
    { date: 1795996800, totalLiquidityUSD: 108805314371 },
    { date: 1796083200, totalLiquidityUSD: 107856965338 },
    { date: 1796169600, totalLiquidityUSD: 107485498556 },
    { date: 1796179199, totalLiquidityUSD: 107554957242 },
  ],
  currentChainTvls: {
    Bitcoin: 37930000000,
    Ethereum: 40000000000,
    Tron: 29624957242.84,
    "Binance-OwnTokens": 20621635177,
    OwnTokens: 20655589511,
  },
  tokens: [
    { date: 1796083200, tokens: { BTC: 630000, ETH: 290000, USDT: 32000000000, USDC: 5500000000 } },
    { date: 1796179199, tokens: { BTC: 640340.41278, ETH: 292421.81914, USDT: 32431152464.00359, USDC: 5580589846.73279 } },
  ],
  tokensInUsd: [
    { date: 1796083200, tokens: { BTC: 37000000000, ETH: 957000000, USDT: 32000000000, USDC: 5500000000 } },
    { date: 1796179199, tokens: { BTC: 37994906995.8641, ETH: 965000000, USDT: 32394674486.26545, USDC: 5564613222.75609 } },
  ],
  change_1d: null,
};

describe("refineExchange", () => {
  it("Binance 真实量级：总资产剔自有代币、变化取去重后两日、持仓取最新日", () => {
    const row = refineExchange(
      { slug: "binance-cex", name: "Binance", porUrl: "https://www.binance.com/en/proof-of-reserves" },
      binanceProtocolsRow,
      binanceProtocol,
      FETCHED_AT,
    );
    expect(row).not.toBeNull();
    expect(row!.totalAssetsUsd).toBeCloseTo(107554957242.84, 2);
    // 变化 = 12-02 最后点 - 12-01 点（去重后），不是日内午夜点
    expect(row!.change24hUsd).toBeCloseTo(107554957242 - 107856965338, 2);
    expect(row!.change24hPct).toBeCloseTo(((107554957242 - 107856965338) / 107856965338) * 100, 4);
    expect(row!.snapshotDate).toBe("2026-12-02");
    expect(row!.btcAmount).toBeCloseTo(640340.41278, 2);
    expect(row!.btcUsd).toBeCloseTo(37994906995.8641, 2);
    expect(row!.usdtUsd).toBeCloseTo(32394674486.26545, 2);
    expect(row!.usdcAmount).toBeCloseTo(5580589846.73279, 2);
    // 净流入为正（四币均增持），量级在 $10 亿附近
    expect(row!.netInflow24hUsd).not.toBeNull();
    expect(row!.netInflow24hUsd!).toBeGreaterThan(1_000_000_000);
    expect(row!.netInflow24hUsd!).toBeLessThan(1_200_000_000);
    // 代币序列只有 2 天，不足 25 天：30D 为 null，不编数
    expect(row!.netInflow30dUsd).toBeNull();
    expect(row!.sourceUrl).toBe("https://defillama.com/cex/binance-cex");
  });

  it("30D 净流入：31 天序列时用约 30 天前基准日同法推导", () => {
    const row = refineExchange(
      { slug: "binance-cex", name: "Binance", porUrl: "https://www.binance.com/en/proof-of-reserves" },
      binanceProtocolsRow,
      {
        ...binanceProtocol,
        tokens: [
          { date: 1793587199, tokens: { BTC: 600000, ETH: 280000, USDT: 30000000000, USDC: 5000000000 } },
          ...(binanceProtocol.tokens ?? []),
        ],
        tokensInUsd: [
          { date: 1793587199, tokens: { BTC: 35400000000, ETH: 924000000, USDT: 30000000000, USDC: 5000000000 } },
          ...(binanceProtocol.tokensInUsd ?? []),
        ],
      },
      FETCHED_AT,
    );
    expect(row!.netInflow30dUsd).not.toBeNull();
    expect(row!.netInflow30dUsd!).toBeGreaterThan(5_000_000_000);
    expect(row!.netInflow30dUsd!).toBeLessThan(5_800_000_000);
  });

  it("总资产取不到时返回 null（不写空行）", () => {
    const row = refineExchange(
      { slug: "okx", name: "OKX", porUrl: null },
      { slug: "okx", category: "CEX", tvl: null },
      { tvl: [], currentChainTvls: {}, tokens: [], tokensInUsd: [] },
      FETCHED_AT,
    );
    expect(row).toBeNull();
  });

  it("tvl 序列不足两日时变化退到 /protocols change_1d（只有百分比）", () => {
    const row = refineExchange(
      { slug: "okx", name: "OKX", porUrl: null },
      { slug: "okx", category: "CEX", tvl: 100, change_1d: 0.53 },
      { tvl: [{ date: 1796179199, totalLiquidityUSD: 100 }], currentChainTvls: { Ethereum: 100 } },
      FETCHED_AT,
    );
    expect(row!.change24hUsd).toBeNull();
    expect(row!.change24hPct).toBeCloseTo(0.53, 6);
  });
});

/** 轻采集测试用：UTC 日期（今天 / 昨天 / 前天），避免测试写死日期。 */
function utcDate(offsetDays: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

/** 往 StubDb 预置一行上一快照（snake_case 原始行，供 getLatestCexReserves 读回）。 */
function seedPrevRow(db: StubDb, slug: string, total: number, date: string): void {
  db.snapshots.set(`${slug}|${date}`, {
    slug,
    name: slug,
    status: "ok",
    total_assets_usd: total,
    change_24h_usd: null,
    change_24h_pct: null,
    net_inflow_24h_usd: null,
    net_inflow_30d_usd: null,
    btc_amount: null,
    btc_usd: null,
    eth_amount: null,
    eth_usd: null,
    usdt_amount: null,
    usdt_usd: null,
    usdc_amount: null,
    usdc_usd: null,
    snapshot_date: date,
    source_url: `https://defillama.com/cex/${slug}`,
    por_url: null,
    fetched_at: `${date}T04:50:08.000Z`,
  });
}

describe("fetchTvl", () => {
  it("200 + 纯数字返回该数（约 18 字节）", async () => {
    const fetchImpl = (async () =>
      new Response("102241180871.47", { status: 200 })) as unknown as typeof fetch;
    await expect(fetchTvl(fetchImpl, "binance-cex")).resolves.toBeCloseTo(102241180871.47, 2);
  });
  it("非 200 抛错", async () => {
    const fetchImpl = (async () => new Response("down", { status: 503 })) as unknown as typeof fetch;
    await expect(fetchTvl(fetchImpl, "binance-cex")).rejects.toThrow("503");
  });
  it("非数字 JSON 抛错", async () => {
    const fetchImpl = (async () =>
      new Response(JSON.stringify({ tvl: 1 }), { status: 200 })) as unknown as typeof fetch;
    await expect(fetchTvl(fetchImpl, "binance-cex")).rejects.toThrow("非数字");
  });
});

describe("deriveChange24h", () => {
  it("今日 − 昨日得金额与百分比", () => {
    const { changeUsd, changePct } = deriveChange24h(110, 100);
    expect(changeUsd).toBe(10);
    expect(changePct).toBeCloseTo(10, 10);
  });
  it("昨日缺失返回 null（不编数）", () => {
    expect(deriveChange24h(110, null)).toEqual({ changeUsd: null, changePct: null });
  });
  it("昨日为 0 或负数返回 null", () => {
    expect(deriveChange24h(110, 0)).toEqual({ changeUsd: null, changePct: null });
    expect(deriveChange24h(110, -5)).toEqual({ changeUsd: null, changePct: null });
  });
});

describe("collectCexReserves", () => {
  const tvls: Record<string, number> = {
    "binance-cex": 102241180871.47,
    okx: 25151019519.49,
    bybit: 13283335735.04,
    bitget: 5632704243.98,
    gate: 5288881180,
  };
  const tvlFetch = (failSlug?: string) =>
    (async (url: string) => {
      const slug = url.split("/tvl/")[1];
      if (failSlug && slug === failSlug) return new Response("boom", { status: 500 });
      return new Response(JSON.stringify(tvls[slug] ?? 1000), { status: 200 });
    }) as unknown as typeof fetch;

  it("轻采集全量成功：5 家写入 + 2 家无覆盖行 + 运行记录", async () => {
    const db = new StubDb();
    const yesterday = utcDate(-1);
    // 上一快照（昨日）：总额略低于今日，变化可推导
    seedPrevRow(db, "binance-cex", 107554957242.84, yesterday);
    seedPrevRow(db, "okx", 26000000000, yesterday);
    seedPrevRow(db, "bybit", 13000000000, yesterday);
    seedPrevRow(db, "bitget", 5500000000, yesterday);
    seedPrevRow(db, "gate", 5200000000, yesterday);

    const result = await collectCexReserves(db, tvlFetch());
    expect(result.ok).toBe(true);
    expect(result.updated).toEqual(["binance-cex", "okx", "bybit", "bitget", "gate"]);
    expect(result.failed).toEqual([]);
    expect(result.snapshotDate).toBe(utcDate(0));
    expect(db.snapshots.size).toBe(12); // 昨日 5 行 + 今日 5 家 + 2 家无覆盖行
    const binance = db.snapshots.get(`binance-cex|${utcDate(0)}`);
    expect(binance?.total_assets_usd).toBeCloseTo(102241180871.47, 2);
    expect(binance?.change_24h_usd).toBeCloseTo(102241180871.47 - 107554957242.84, 2);
    expect(binance?.change_24h_pct).toBeCloseTo(
      ((102241180871.47 - 107554957242.84) / 107554957242.84) * 100,
      6,
    );
    // 代币级数据无轻量端点：净流入与持仓记 null（展示层按 null 处理）
    expect(binance?.net_inflow_24h_usd).toBeNull();
    expect(binance?.net_inflow_30d_usd).toBeNull();
    expect(binance?.btc_amount).toBeNull();
    expect(binance?.eth_amount).toBeNull();
    expect(binance?.usdt_amount).toBeNull();
    expect(binance?.usdc_amount).toBeNull();
    const coinbase = db.snapshots.get(`coinbase|${utcDate(0)}`);
    expect(coinbase?.status).toBe("unavailable");
    expect(coinbase?.total_assets_usd).toBeNull();
    const kraken = db.snapshots.get(`kraken|${utcDate(0)}`);
    expect(kraken?.status).toBe("unavailable");
    expect(kraken?.por_url).toBe("https://www.kraken.com/proof-of-reserves");
    expect(db.runs).toHaveLength(1);
    expect(db.runs[0]?.status).toBe("success");
    expect(db.runs[0]?.items).toBe(5);
  });

  it("单家 /tvl 失败不中断整批", async () => {
    const db = new StubDb();
    const result = await collectCexReserves(db, tvlFetch("gate"));
    expect(result.ok).toBe(true);
    expect(result.failed).toEqual(["gate"]);
    expect(result.updated).toHaveLength(4);
    expect(db.snapshots.size).toBe(6); // 4 家 + 2 家无覆盖行
  });

  it("全部 /tvl 失败则整批失败", async () => {
    const db = new StubDb();
    const fetchImpl = (async () => new Response("down", { status: 503 })) as unknown as typeof fetch;
    const result = await collectCexReserves(db, fetchImpl);
    expect(result.ok).toBe(false);
    expect(db.snapshots.size).toBe(0);
    expect(db.runs[0]?.status).toBe("failed");
  });

  it("上一快照不是昨日时 change24h 为 null（不编数），总额仍写", async () => {
    const db = new StubDb();
    const twoDaysAgo = utcDate(-2);
    seedPrevRow(db, "binance-cex", 107554957242.84, twoDaysAgo);
    const result = await collectCexReserves(db, tvlFetch());
    expect(result.ok).toBe(true);
    const binance = db.snapshots.get(`binance-cex|${utcDate(0)}`);
    expect(binance?.total_assets_usd).toBeCloseTo(102241180871.47, 2);
    expect(binance?.change_24h_usd).toBeNull();
    expect(binance?.change_24h_pct).toBeNull();
  });

  it("无上一快照时 change24h 为 null（首跑，不编数）", async () => {
    const db = new StubDb();
    const result = await collectCexReserves(db, tvlFetch());
    expect(result.ok).toBe(true);
    const binance = db.snapshots.get(`binance-cex|${utcDate(0)}`);
    expect(binance?.change_24h_usd).toBeNull();
    expect(binance?.change_24h_pct).toBeNull();
  });
});

describe("getLatestCexReserves", () => {
  it("读最新快照日全部行，总资产降序、无覆盖行最后", async () => {
    const db = new StubDb();
    const rows: CexReserveRow[] = [
      {
        slug: "binance-cex", name: "Binance", status: "ok", totalAssetsUsd: 100, change24hUsd: 1,
        change24hPct: 0.1, netInflow24hUsd: 2, netInflow30dUsd: 3, btcAmount: 1, btcUsd: 10, ethAmount: null, ethUsd: null,
        usdtAmount: null, usdtUsd: null, usdcAmount: null, usdcUsd: null,
        snapshotDate: "2026-12-02", sourceUrl: "https://defillama.com/cex/binance-cex",
        porUrl: null, fetchedAt: FETCHED_AT,
      },
      {
        slug: "okx", name: "OKX", status: "ok", totalAssetsUsd: 50, change24hUsd: 1,
        change24hPct: 0.1, netInflow24hUsd: 2, netInflow30dUsd: 1, btcAmount: 1, btcUsd: 10, ethAmount: null, ethUsd: null,
        usdtAmount: null, usdtUsd: null, usdcAmount: null, usdcUsd: null,
        snapshotDate: "2026-12-02", sourceUrl: "https://defillama.com/cex/okx",
        porUrl: null, fetchedAt: FETCHED_AT,
      },
      {
        slug: "coinbase", name: "Coinbase", status: "unavailable", totalAssetsUsd: null, change24hUsd: null,
        change24hPct: null, netInflow24hUsd: null, netInflow30dUsd: null, btcAmount: null, btcUsd: null, ethAmount: null,
        ethUsd: null, usdtAmount: null, usdtUsd: null, usdcAmount: null, usdcUsd: null,
        snapshotDate: "2026-12-02", sourceUrl: "https://defillama.com/cex/coinbase",
        porUrl: null, fetchedAt: FETCHED_AT,
      },
    ];
    // 直接写 stub 的内存表（与入库同一行结构）
    for (const r of rows) {
      db.snapshots.set(`${r.slug}|${r.snapshotDate}`, {
        slug: r.slug, name: r.name, status: r.status, total_assets_usd: r.totalAssetsUsd,
        change_24h_usd: r.change24hUsd, change_24h_pct: r.change24hPct,
        net_inflow_24h_usd: r.netInflow24hUsd, net_inflow_30d_usd: r.netInflow30dUsd,
        btc_amount: r.btcAmount, btc_usd: r.btcUsd,
        eth_amount: r.ethAmount, eth_usd: r.ethUsd, usdt_amount: r.usdtAmount, usdt_usd: r.usdtUsd,
        usdc_amount: r.usdcAmount, usdc_usd: r.usdcUsd, snapshot_date: r.snapshotDate,
        source_url: r.sourceUrl, por_url: r.porUrl, fetched_at: r.fetchedAt,
      });
    }
    const snap = await getLatestCexReserves(db);
    expect(snap?.snapshotDate).toBe("2026-12-02");
    expect(snap?.rows.map((r) => r.slug)).toEqual(["binance-cex", "okx", "coinbase"]);
    expect(snap?.rows[0]?.netInflow30dUsd).toBe(3);
    expect(snap?.rows[2]?.netInflow30dUsd).toBeNull();
  });

  it("无 DB 返回 null；空库返回 null", async () => {
    expect(await getLatestCexReserves(null)).toBeNull();
    expect(await getLatestCexReserves(new StubDb())).toBeNull();
  });

  it("D1 7500 日读限额错误返回 null（降级旧概览卡，不抛错）", async () => {
    const err = new Error(
      "Your account has exceeded D1's free tier daily row read limit [code: 7500]",
    );
    expect(await getLatestCexReserves(new ThrowingDb(err))).toBeNull();
  });

  it("code 属性为 7500 的错误同样返回 null", async () => {
    const err = Object.assign(new Error("D1_ERROR: row read limit"), { code: 7500 });
    expect(await getLatestCexReserves(new ThrowingDb(err))).toBeNull();
  });

  it("表不存在仍返回 null", async () => {
    const err = new Error("no such table: cex_reserves_snapshots");
    expect(await getLatestCexReserves(new ThrowingDb(err))).toBeNull();
  });

  it("其他错误仍抛错（不放宽）", async () => {
    await expect(getLatestCexReserves(new ThrowingDb(new Error("boom")))).rejects.toThrow("boom");
  });
});
