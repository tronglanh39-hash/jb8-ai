/**
 * 交易所资产看板 — DefiLlama CEX Transparency（2026-12-02 立项，2026-12-04 瘦身）。
 *
 * 数据源：DefiLlama 免费公开 API（免 key）。
 *
 * 【Worker 轻采集（现行，2026-12-04 瘦身）】
 * 唯一写入路径 POST /api/cron/cex-reserves 调 collectCexReserves：
 * - 每家只拉 GET /tvl/{slug}（约 18 字节纯数字；实测 == 清洁储备金，即
 *   currentChainTvls 剔 OwnTokens 求和 == tvl 序列最后一点，2026-12-04 核实）。
 * - 24h 变化由 D1 上一快照推导（仅当上一快照日期 == 今日 − 1 天，否则 null）。
 * - 快照日期 = 抓取当日 UTC 日期（/tvl 为现值端点，其值对应最新数据点）。
 * - 净流入（24h/30d）与 BTC/ETH/USDT/USDC 持仓记 null：代币级数据只在
 *   /protocol/{slug} 全量响应（单家约 48MB）里，无轻量端点；Worker 免费计划
 *   CPU 10ms 上限内无法取得（全量解析与流式抽取均超限；Range 不支持）。
 *   展示层已按 null 处理（该节点不渲染、绝不显示 $0；30D 显示待首次采集）。
 * 详见检查点 ~/workspace/data-files/cex-reserves-slim-20261204/PROGRESS.md。
 *
 * 【全量提炼（VM 侧直写复用，不在 Worker 内跑）】
 * refineExchange（/protocols 行 + /protocol/{slug} 完整响应 → 一行快照）
 * 保留导出，供 VM 侧直写脚本复用；完整快照（含 30D 净流入）须走 VM 侧。
 * 全量响应约 48MB/家，Worker 内必 1102，禁止在 Worker 内调用。
 *
 * 口径（实测确认，见 data-files/explorer-rework-20261202/data-sources.md）：
 * - 总资产 = currentChainTvls 求和并剔除含 'OwnTokens' 的键（= Clean reserves；
 *   Binance 自有代币约 $20B，不剔除会高估约 $20B）。与 tvl 序列最后一点
 *   及 /tvl/{slug} 三者一致（2026-12-04 实测均为 $102,241,180,871.47）。
 * - 同一天可能出现午夜点 + 日内更新点两个点，按 UTC 日去重只留最后一点，
 *   否则当日会被算成近两倍。
 * - /protocol 响应里的 change_1d / change_7d / change_1m 为 null，不可直接读；
 *   24h 变化取去重后 tvl 序列最后两日相减（全量路径）；轻采集取 D1 上一快照推导。
 * - 净流入（24h）为价格中性推导值：(今日各代币量 - 昨日各代币量) × 最新价
 *   求和；新披露钱包上线会被误读为流入、价格波动不计入流入，页面须注明。
 * - 数据是日快照，不是实时；页面显示的“更新于”必须是数据本身的快照日期
 *  （tvl 最后一点的 UTC 日期），不是抓取时间。
 * - Coinbase、Kraken 无覆盖：页面显示“暂无公开链上储备数据”，不许编数。
 *
 * 采集：POST /api/cron/cex-reserves（Bearer CRON_SECRET），每小时 1 次；
 * 运行记录复用 evaluation_collection_runs（071，platform_slug='cex-reserves'）。
 * 读路径：getLatestCexReserves 读最新 snapshot_date 的全部行；表未建时
 * 返回 null（不 500），调用方回退旧概览卡。
 */
import type { D1Like } from "./d1";

export const DEFILLAMA_API = "https://api.llama.fi";

/** DefiLlama 上有链上储备数据的目标交易所（slug 已逐一实测核对）。 */
export interface CexTarget {
  slug: string;
  name: string;
  /** 官方 PoR 页（已逐一 curl 跟随跳转核实；无法核实的为 null，只挂 DefiLlama 来源）。 */
  porUrl: string | null;
}

export const CEX_TARGETS: CexTarget[] = [
  { slug: "binance-cex", name: "Binance", porUrl: "https://www.binance.com/en/proof-of-reserves" },
  { slug: "okx", name: "OKX", porUrl: "https://www.okx.com/proof-of-reserves" },
  { slug: "bybit", name: "Bybit", porUrl: null },
  { slug: "bitget", name: "Bitget", porUrl: "https://www.bitget.com/promotion/proof-of-reserves" },
  { slug: "gate", name: "Gate.io", porUrl: null },
];

/** DefiLlama 上无覆盖的交易所：不公布钱包地址，只做周期性第三方鉴证。 */
export const CEX_UNAVAILABLE: CexTarget[] = [
  { slug: "coinbase", name: "Coinbase", porUrl: null },
  { slug: "kraken", name: "Kraken", porUrl: "https://www.kraken.com/proof-of-reserves" },
];

export interface TvlPoint {
  date: number;
  totalLiquidityUSD: number;
}

export interface TokenDay {
  date: number;
  tokens: Record<string, number>;
}

export interface ProtocolPayload {
  name?: string;
  tvl?: TvlPoint[];
  currentChainTvls?: Record<string, number>;
  tokens?: TokenDay[];
  tokensInUsd?: TokenDay[];
  change_1d?: number | null;
}

export interface ProtocolsRow {
  slug?: string;
  name?: string;
  category?: string;
  tvl?: number | null;
  change_1d?: number | null;
}

/** 一行快照（与 cex_reserves_snapshots 表列一一对应）。 */
export interface CexReserveRow {
  slug: string;
  name: string;
  status: "ok" | "unavailable";
  totalAssetsUsd: number | null;
  change24hUsd: number | null;
  change24hPct: number | null;
  netInflow24hUsd: number | null;
  /** 30D 净流入（美元，价格中性推导）；列不存在或未采集到时为 null，不编数。 */
  netInflow30dUsd: number | null;
  btcAmount: number | null;
  btcUsd: number | null;
  ethAmount: number | null;
  ethUsd: number | null;
  usdtAmount: number | null;
  usdtUsd: number | null;
  usdcAmount: number | null;
  usdcUsd: number | null;
  /** DefiLlama 数据点本身的 UTC 日期（YYYY-MM-DD），不是抓取时间。 */
  snapshotDate: string;
  sourceUrl: string | null;
  porUrl: string | null;
  fetchedAt: string;
}

export interface CexReservesSnapshot {
  snapshotDate: string;
  fetchedAt: string | null;
  rows: CexReserveRow[];
}

function utcDay(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toISOString().slice(0, 10);
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * 按 UTC 日去重：同一天多个点只留最后一点（日内更新点），返回按时间升序。
 * DefiLlama 同一天常出现午夜点 + 最新点，不去重当日会被算成近两倍。
 */
export function dedupeDailyPoints<T extends { date: number }>(points: readonly T[]): T[] {
  const byDay = new Map<string, T>();
  for (const p of points) {
    if (!isFiniteNumber(p.date)) continue;
    const day = utcDay(p.date);
    const prev = byDay.get(day);
    if (!prev || p.date >= prev.date) byDay.set(day, p);
  }
  return [...byDay.values()].sort((a, b) => a.date - b.date);
}

/**
 * 剔除自有代币后的总资产：currentChainTvls 求和，跳过键名含 'OwnTokens' 的项
 *（Binance-OwnTokens / Op_Bnb-OwnTokens / OwnTokens）。无有效值为 null。
 */
export function cleanTotalAssets(
  currentChainTvls: Record<string, number> | null | undefined,
): number | null {
  if (!currentChainTvls) return null;
  let sum = 0;
  let seen = false;
  for (const [key, value] of Object.entries(currentChainTvls)) {
    if (key.includes("OwnTokens")) continue;
    if (!isFiniteNumber(value)) continue;
    sum += value;
    seen = true;
  }
  return seen ? sum : null;
}

/**
 * 价格中性净流入：(今日各代币量 - 昨日各代币量) × 最新价 求和。
 * 最新价 = 最新一日 tokensInUsd[币种] / tokens[币种]；缺价的币种跳过不计。
 * 没有任何币种能定价时返回 null（不编 0）。
 */
export function deriveNetInflow(
  latest: Record<string, number>,
  prev: Record<string, number>,
  latestUsd: Record<string, number>,
): number | null {
  const symbols = new Set([...Object.keys(latest), ...Object.keys(prev)]);
  let sum = 0;
  let priced = false;
  for (const sym of symbols) {
    const amountNow = latest[sym] ?? 0;
    const amountPrev = prev[sym] ?? 0;
    const usdNow = latestUsd[sym];
    if (!isFiniteNumber(usdNow) || !isFiniteNumber(amountNow) || amountNow === 0) continue;
    const price = usdNow / amountNow;
    if (!Number.isFinite(price)) continue;
    sum += (amountNow - amountPrev) * price;
    priced = true;
  }
  return priced ? sum : null;
}

/**
 * 30D 净流入的基准日：在去重后的代币日序列中，取最新日约 30 天前的一天
 *（25–45 天窗口内离 30 天目标最近的一天）。序列太短（不足 25 天）或
 * 断档（最近可取日超过 45 天）时返回 undefined，调用方记 null（不编数）。
 */
export function pick30dBaseDay<T extends { date: number }>(
  points: readonly T[],
  latestDate: number,
): T | undefined {
  const target = latestDate - 30 * 86400;
  let best: T | undefined;
  for (const p of points) {
    if (p.date > target) continue;
    if (!best || p.date > best.date) best = p;
  }
  if (!best) return undefined;
  const gapDays = (latestDate - best.date) / 86400;
  if (gapDays < 25 || gapDays > 45) return undefined;
  return best;
}

function holding(
  tokens: Record<string, number> | undefined,
  tokensUsd: Record<string, number> | undefined,
  symbol: string,
): { amount: number | null; usd: number | null } {
  const amount = tokens?.[symbol];
  const usd = tokensUsd?.[symbol];
  return {
    amount: isFiniteNumber(amount) ? amount : null,
    usd: isFiniteNumber(usd) ? usd : null,
  };
}

/**
 * 单家提炼：/protocols 行 + /protocol/{slug} 完整响应 → 一行快照。
 * 总资产取不到（tvl 序列与 currentChainTvls 均无有效值）时返回 null，
 * 调用方记该家失败、不写行（保留上次快照，绝不写空行）。
 * 注意：本函数只供 VM 侧直写脚本复用（全量响应约 48MB/家，Worker 内必 1102），
 * Worker 轻采集不调用它；测试保留，口径不变。
 */
export function refineExchange(
  target: CexTarget,
  protocolsRow: ProtocolsRow | undefined,
  protocol: ProtocolPayload,
  fetchedAt: string,
): CexReserveRow | null {
  const tvlDaily = dedupeDailyPoints(protocol.tvl ?? []);
  const latestTvl = tvlDaily.length > 0 ? tvlDaily[tvlDaily.length - 1] : undefined;
  const prevTvl = tvlDaily.length > 1 ? tvlDaily[tvlDaily.length - 2] : undefined;

  const totalAssetsUsd =
    cleanTotalAssets(protocol.currentChainTvls) ??
    (latestTvl && isFiniteNumber(latestTvl.totalLiquidityUSD) ? latestTvl.totalLiquidityUSD : null) ??
    (isFiniteNumber(protocolsRow?.tvl) ? protocolsRow!.tvl! : null);
  if (totalAssetsUsd === null) return null;

  let change24hUsd: number | null = null;
  let change24hPct: number | null = null;
  if (
    latestTvl &&
    prevTvl &&
    isFiniteNumber(latestTvl.totalLiquidityUSD) &&
    isFiniteNumber(prevTvl.totalLiquidityUSD) &&
    prevTvl.totalLiquidityUSD > 0
  ) {
    change24hUsd = latestTvl.totalLiquidityUSD - prevTvl.totalLiquidityUSD;
    change24hPct = (change24hUsd / prevTvl.totalLiquidityUSD) * 100;
  } else if (isFiniteNumber(protocolsRow?.change_1d)) {
    // tvl 序列不足两日时退到 /protocols 的 change_1d（只有百分比，无金额）。
    change24hPct = protocolsRow!.change_1d!;
  }

  const tokenDaily = dedupeDailyPoints(protocol.tokens ?? []);
  const usdDaily = dedupeDailyPoints(protocol.tokensInUsd ?? []);
  const latestTok = tokenDaily.length > 0 ? tokenDaily[tokenDaily.length - 1] : undefined;
  const prevTok = tokenDaily.length > 1 ? tokenDaily[tokenDaily.length - 2] : undefined;
  const latestUsd = usdDaily.length > 0 ? usdDaily[usdDaily.length - 1] : undefined;

  const netInflow24hUsd =
    latestTok && prevTok && latestUsd
      ? deriveNetInflow(latestTok.tokens, prevTok.tokens, latestUsd.tokens)
      : null;

  // 30D 净流入：与 24H 同一价格中性推导，基准日取最新日约 30 天前；
  // 序列太短或断档时为 null（待首次足量采集后出数，不编数）。
  const base30Tok = latestTok ? pick30dBaseDay(tokenDaily, latestTok.date) : undefined;
  const netInflow30dUsd =
    latestTok && base30Tok && latestUsd
      ? deriveNetInflow(latestTok.tokens, base30Tok.tokens, latestUsd.tokens)
      : null;

  const btc = holding(latestTok?.tokens, latestUsd?.tokens, "BTC");
  const eth = holding(latestTok?.tokens, latestUsd?.tokens, "ETH");
  const usdt = holding(latestTok?.tokens, latestUsd?.tokens, "USDT");
  const usdc = holding(latestTok?.tokens, latestUsd?.tokens, "USDC");

  const snapshotDate = latestTvl
    ? utcDay(latestTvl.date)
    : latestTok
      ? utcDay(latestTok.date)
      : fetchedAt.slice(0, 10);

  return {
    slug: target.slug,
    name: target.name,
    status: "ok",
    totalAssetsUsd,
    change24hUsd,
    change24hPct,
    netInflow24hUsd,
    netInflow30dUsd,
    btcAmount: btc.amount,
    btcUsd: btc.usd,
    ethAmount: eth.amount,
    ethUsd: eth.usd,
    usdtAmount: usdt.amount,
    usdtUsd: usdt.usd,
    usdcAmount: usdc.amount,
    usdcUsd: usdc.usd,
    snapshotDate,
    sourceUrl: `https://defillama.com/cex/${target.slug}`,
    porUrl: target.porUrl,
    fetchedAt,
  };
}

function unavailableRow(target: CexTarget, snapshotDate: string, fetchedAt: string): CexReserveRow {
  return {
    slug: target.slug,
    name: target.name,
    status: "unavailable",
    totalAssetsUsd: null,
    change24hUsd: null,
    change24hPct: null,
    netInflow24hUsd: null,
    netInflow30dUsd: null,
    btcAmount: null,
    btcUsd: null,
    ethAmount: null,
    ethUsd: null,
    usdtAmount: null,
    usdtUsd: null,
    usdcAmount: null,
    usdcUsd: null,
    snapshotDate,
    sourceUrl: `https://defillama.com/cex/${target.slug}`,
    porUrl: target.porUrl,
    fetchedAt,
  };
}

const UPSERT_SQL = `INSERT INTO cex_reserves_snapshots
  (slug, name, status, total_assets_usd, change_24h_usd, change_24h_pct,
   net_inflow_24h_usd, net_inflow_30d_usd, btc_amount, btc_usd, eth_amount, eth_usd,
   usdt_amount, usdt_usd, usdc_amount, usdc_usd, snapshot_date,
   source_url, por_url, fetched_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(slug, snapshot_date) DO UPDATE SET
    name = excluded.name, status = excluded.status,
    total_assets_usd = excluded.total_assets_usd,
    change_24h_usd = excluded.change_24h_usd,
    change_24h_pct = excluded.change_24h_pct,
    net_inflow_24h_usd = excluded.net_inflow_24h_usd,
    net_inflow_30d_usd = excluded.net_inflow_30d_usd,
    btc_amount = excluded.btc_amount, btc_usd = excluded.btc_usd,
    eth_amount = excluded.eth_amount, eth_usd = excluded.eth_usd,
    usdt_amount = excluded.usdt_amount, usdt_usd = excluded.usdt_usd,
    usdc_amount = excluded.usdc_amount, usdc_usd = excluded.usdc_usd,
    source_url = excluded.source_url, por_url = excluded.por_url,
    fetched_at = excluded.fetched_at`;

function rowArgs(row: CexReserveRow): unknown[] {
  return [
    row.slug,
    row.name,
    row.status,
    row.totalAssetsUsd,
    row.change24hUsd,
    row.change24hPct,
    row.netInflow24hUsd,
    row.netInflow30dUsd,
    row.btcAmount,
    row.btcUsd,
    row.ethAmount,
    row.ethUsd,
    row.usdtAmount,
    row.usdtUsd,
    row.usdcAmount,
    row.usdcUsd,
    row.snapshotDate,
    row.sourceUrl,
    row.porUrl,
    row.fetchedAt,
  ];
}

export interface CollectResult {
  ok: boolean;
  snapshotDate: string | null;
  updated: string[];
  failed: string[];
  fetchedAt: string;
  error?: string;
}

async function fetchJson(fetchImpl: typeof fetch, url: string): Promise<unknown> {
  const res = await fetchImpl(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`DefiLlama ${res.status} ${url}`);
  return (await res.json()) as unknown;
}

/**
 * 轻量总额：GET /tvl/{slug} 返回纯数字（约 18 字节），实测 == 清洁储备金
 *（currentChainTvls 剔 OwnTokens 求和 == tvl 序列最后一点，2026-12-04 核实）。
 * 非数字 / 非 200 时抛错，调用方记该家失败。
 */
export async function fetchTvl(fetchImpl: typeof fetch, slug: string): Promise<number> {
  const value = await fetchJson(fetchImpl, `${DEFILLAMA_API}/tvl/${slug}`);
  if (!isFiniteNumber(value)) {
    throw new Error(`DefiLlama /tvl/${slug} 非数字：${String(value).slice(0, 80)}`);
  }
  return value;
}

/**
 * 24h 变化：今日总资产 − 昨日总资产；昨日总资产缺失 / 非正时返回 null（不编数）。
 * 调用方只在上一快照日期 == 今日 − 1 天时传入昨日值，否则传 null。
 */
export function deriveChange24h(
  totalToday: number,
  totalYesterday: number | null,
): { changeUsd: number | null; changePct: number | null } {
  if (!isFiniteNumber(totalYesterday) || totalYesterday <= 0) {
    return { changeUsd: null, changePct: null };
  }
  const changeUsd = totalToday - totalYesterday;
  return { changeUsd, changePct: (changeUsd / totalYesterday) * 100 };
}

/**
 * 轻量采集一次（Worker 内可跑，2026-12-04 瘦身）：每家只拉 /tvl/{slug} 取
 * 总资产，24h 变化由 D1 上一快照推导；净流入与持仓记 null（代币级数据无轻量
 * 端点，见文件头注释）。单家 /tvl 失败不中断整批（该家记 failed，保留上次
 * 快照）；全部 5 家失败则整批失败。运行记录写入
 * evaluation_collection_runs（platform_slug='cex-reserves'）。
 */
export async function collectCexReserves(
  db: D1Like,
  fetchImpl: typeof fetch = fetch,
): Promise<CollectResult> {
  const fetchedAt = new Date().toISOString();
  const batch = fetchedAt.slice(0, 10).replaceAll("-", "");
  const updated: string[] = [];
  const failed: string[] = [];
  const snapshotDate = fetchedAt.slice(0, 10);

  const logRun = async (status: "success" | "failed", error?: string) => {
    try {
      await db
        .prepare(
          `INSERT INTO evaluation_collection_runs
             (platform_slug, batch, status, items_published, items_draft, items_skipped, error, run_by)
           VALUES ('cex-reserves', ?, ?, ?, 0, 0, ?, 'agent-cron')`,
        )
        .bind(batch, status, updated.length, error ?? null)
        .run();
    } catch {
      // 运行记录写失败不影响本次采集结果本身。
    }
  };

  // 上一快照（仅用于推导 24h 变化）：读不到时变化记 null，不中断整批。
  // 只有上一快照日期 == 今日 − 1 天时才算真 24h 变化，否则 null（不编数）；
  // 首跑过渡（上一快照为 12-02，距今日 2 天）时 change24h 为 null，次日起恢复。
  const prevBySlug = new Map<string, number>();
  let prevDate: string | null = null;
  try {
    const prev = await getLatestCexReserves(db);
    if (prev) {
      prevDate = prev.snapshotDate;
      for (const r of prev.rows) {
        if (r.status === "ok" && isFiniteNumber(r.totalAssetsUsd)) {
          prevBySlug.set(r.slug, r.totalAssetsUsd);
        }
      }
    }
  } catch {
    // 读上一快照失败不影响本次总额采集，变化记 null。
  }
  const yesterday = utcDay(Date.parse(`${snapshotDate}T00:00:00Z`) / 1000 - 86400);
  const canDeriveChange = prevDate === yesterday;

  const refined: CexReserveRow[] = [];
  for (const target of CEX_TARGETS) {
    try {
      const total = await fetchTvl(fetchImpl, target.slug);
      const prevTotal = canDeriveChange ? (prevBySlug.get(target.slug) ?? null) : null;
      const { changeUsd, changePct } = deriveChange24h(total, prevTotal);
      refined.push({
        slug: target.slug,
        name: target.name,
        status: "ok",
        totalAssetsUsd: total,
        change24hUsd: changeUsd,
        change24hPct: changePct,
        // 代币级数据无轻量端点，Worker 内记 null（见文件头注释）；展示层已按 null 处理。
        netInflow24hUsd: null,
        netInflow30dUsd: null,
        btcAmount: null,
        btcUsd: null,
        ethAmount: null,
        ethUsd: null,
        usdtAmount: null,
        usdtUsd: null,
        usdcAmount: null,
        usdcUsd: null,
        snapshotDate,
        sourceUrl: `https://defillama.com/cex/${target.slug}`,
        porUrl: target.porUrl,
        fetchedAt,
      });
      updated.push(target.slug);
    } catch {
      failed.push(target.slug);
    }
  }

  if (refined.length === 0) {
    await logRun("failed", "全部 5 家 /tvl 拉取失败");
    return { ok: false, snapshotDate: null, updated, failed, fetchedAt, error: "全部 5 家 /tvl 拉取失败" };
  }

  const toWrite: CexReserveRow[] = [
    ...refined,
    ...CEX_UNAVAILABLE.map((t) => unavailableRow(t, snapshotDate, fetchedAt)),
  ];
  try {
    await db.batch(toWrite.map((row) => db.prepare(UPSERT_SQL).bind(...rowArgs(row))));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await logRun("failed", `写库失败：${msg}`);
    return { ok: false, snapshotDate, updated, failed, fetchedAt, error: `写库失败：${msg}` };
  }

  await logRun("success");
  return { ok: true, snapshotDate, updated, failed, fetchedAt };
}

const isMissingTableError = (e: unknown): boolean =>
  /no such table: cex_reserves_snapshots/i.test(e instanceof Error ? e.message : String(e));

/**
 * D1 不可用类错误（7500 日读限额等）：读路径回退 null，让调用方降级
 * 旧概览卡，而不是把错抛回页面致整页打不开。判定取稳妥子集：7500 码
 * （message 含 "7500"，或 error 的 code 属性 === 7500）与限额类文案；
 * 裸 "exceeded" 过宽不取——wrangler 实测文案 "Your account has exceeded
 * D1's free tier daily row read limit" 已被 daily.*limit / row read limit 覆盖。
 */
const isD1UnavailableError = (e: unknown): boolean => {
  const msg = e instanceof Error ? e.message : String(e);
  const code = (e as { code?: unknown } | null)?.code;
  if (code === 7500 || /7500/.test(msg)) return true;
  return /row read limit|daily.*limit/i.test(msg);
};

interface SnapshotDbRow {
  slug: string;
  name: string;
  status: string;
  total_assets_usd: number | null;
  change_24h_usd: number | null;
  change_24h_pct: number | null;
  net_inflow_24h_usd: number | null;
  /** 081 列；旧库无此列时查询回退，字段缺失（optional）。 */
  net_inflow_30d_usd?: number | null;
  btc_amount: number | null;
  btc_usd: number | null;
  eth_amount: number | null;
  eth_usd: number | null;
  usdt_amount: number | null;
  usdt_usd: number | null;
  usdc_amount: number | null;
  usdc_usd: number | null;
  snapshot_date: string;
  source_url: string | null;
  por_url: string | null;
  fetched_at: string;
}

const isMissing30dColumnError = (e: unknown): boolean =>
  /no such column: net_inflow_30d_usd/i.test(e instanceof Error ? e.message : String(e));

/** 读最新快照列（081 的 30D 列；旧库回退用无 30D 列版）。 */
const SELECT_COLUMNS_30D = `slug, name, status, total_assets_usd, change_24h_usd, change_24h_pct,
                net_inflow_24h_usd, net_inflow_30d_usd, btc_amount, btc_usd, eth_amount, eth_usd,
                usdt_amount, usdt_usd, usdc_amount, usdc_usd, snapshot_date,
                source_url, por_url, fetched_at`;
const SELECT_COLUMNS = `slug, name, status, total_assets_usd, change_24h_usd, change_24h_pct,
                net_inflow_24h_usd, btc_amount, btc_usd, eth_amount, eth_usd,
                usdt_amount, usdt_usd, usdc_amount, usdc_usd, snapshot_date,
                source_url, por_url, fetched_at`;

/**
 * 读最新快照：取最大 snapshot_date 的全部行，总资产降序（无数据行在后，
 * 无覆盖行最后）。表未建 / 无 DB / 无行时返回 null，调用方回退旧概览卡。
 * 081 未应用的库（无 net_inflow_30d_usd 列）自动回退无 30D 查询，该字段为 null。
 */
export async function getLatestCexReserves(db: D1Like | null): Promise<CexReservesSnapshot | null> {
  if (!db) return null;
  try {
    const latest = await db
      .prepare(`SELECT MAX(snapshot_date) AS d FROM cex_reserves_snapshots`)
      .first<{ d: string | null }>();
    const snapshotDate = latest?.d;
    if (!snapshotDate) return null;
    let results: SnapshotDbRow[];
    try {
      ({ results } = await db
        .prepare(
          `SELECT ${SELECT_COLUMNS_30D}
           FROM cex_reserves_snapshots WHERE snapshot_date = ?
          ORDER BY status ASC, total_assets_usd IS NULL ASC, total_assets_usd DESC`,
        )
        .bind(snapshotDate)
        .all<SnapshotDbRow>());
    } catch (e) {
      if (!isMissing30dColumnError(e)) throw e;
      ({ results } = await db
        .prepare(
          `SELECT ${SELECT_COLUMNS}
           FROM cex_reserves_snapshots WHERE snapshot_date = ?
          ORDER BY status ASC, total_assets_usd IS NULL ASC, total_assets_usd DESC`,
        )
        .bind(snapshotDate)
        .all<SnapshotDbRow>());
    }
    if (results.length === 0) return null;
    const rows: CexReserveRow[] = results.map((r) => ({
      slug: r.slug,
      name: r.name,
      status: r.status === "unavailable" ? "unavailable" : "ok",
      totalAssetsUsd: r.total_assets_usd,
      change24hUsd: r.change_24h_usd,
      change24hPct: r.change_24h_pct,
      netInflow24hUsd: r.net_inflow_24h_usd,
      netInflow30dUsd: r.net_inflow_30d_usd ?? null,
      btcAmount: r.btc_amount,
      btcUsd: r.btc_usd,
      ethAmount: r.eth_amount,
      ethUsd: r.eth_usd,
      usdtAmount: r.usdt_amount,
      usdtUsd: r.usdt_usd,
      usdcAmount: r.usdc_amount,
      usdcUsd: r.usdc_usd,
      snapshotDate: r.snapshot_date,
      sourceUrl: r.source_url,
      porUrl: r.por_url,
      fetchedAt: r.fetched_at,
    }));
    return {
      snapshotDate,
      fetchedAt: rows[0]?.fetchedAt ?? null,
      rows,
    };
  } catch (e) {
    if (isMissingTableError(e) || isD1UnavailableError(e)) return null;
    throw e;
  }
}
