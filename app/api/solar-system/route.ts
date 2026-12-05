/**
 * GET /api/solar-system — 太阳系星轨服务端取数（只读，不暴露任何密钥）。
 * - 无参数：{ ok, chains }（21 链天体注册表 + D1 browser_chains 状态）。
 * - ?chain=<id>：{ ok, dashboard }（行情 + 高度 + 最近区块；未接通字段
 *   一律为 null/空数组并标 DEMO，绝不编数；DEMO 数值由 mulberry32 按
 *   链 + 日期种子生成，同一天内稳定）。
 */
import { NextResponse } from "next/server";
import { getChainAdapter20, getLatestHeight20, listChains20 } from "@/lib/chains";
import { CHAIN_METAS } from "@/lib/chains/types";
import {
  getMarketSnapshotForCoins,
  getUnifiedMarketSnapshot,
  isUnifiedSubset,
  projectMarketSnapshot,
  type MarketCoin,
} from "@/lib/market";
import {
  buildSolarChains,
  formatCompact,
  getSolarChain,
  mulberry32,
} from "@/lib/solar-system";
import type { ChainDashboard, SolarChainListItem } from "@/lib/solar-system";

export const dynamic = "force-dynamic";

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    p.then(
      (v) => v as T | null,
      () => null as T | null,
    ),
    new Promise<T | null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

function daySeed(chainId: string): number {
  const day = new Date().toISOString().slice(0, 10);
  let h = 2166136261;
  const s = `${chainId}:${day}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const chainId = url.searchParams.get("chain");
  if (!chainId) {
    let statuses = new Map<string, string>();
    try {
      const rows = await listChains20();
      statuses = new Map(rows.map((r) => [r.meta.id, r.status]));
    } catch {
      statuses = new Map();
    }
    const chains: SolarChainListItem[] = buildSolarChains().map((c) => ({
      ...c,
      status: (statuses.get(c.id) ?? "active") === "disabled" ? ("disabled" as const) : ("active" as const),
    }));
    return NextResponse.json({ ok: true, chains });
  }

  const meta = getSolarChain(chainId);
  if (!meta) {
    return NextResponse.json({ ok: false, error: `未知链：${chainId}` }, { status: 404 });
  }

  const height = await withTimeout(getLatestHeight20(chainId as never), 8000);
  const dashboard = await buildDashboard(meta, height);
  return NextResponse.json(
    { ok: true, dashboard },
    { headers: { "Cache-Control": "public, s-maxage=20" } },
  );
}

/**
 * 面板价取数（B6 价格源统一，2026-12-05）：币种落在统一清单内时走统一
 * 快照投影——与首页 / 浏览器页同一份快照、同一缓存键、同一“源选择”
 * 结果，消灭双缓存双源约 0.5% 价差；清单外币种（未来新增链未同步静态
 * 表时）回退单币调用，不扩统一清单。超时 8 秒与旧口径一致；统一快照
 * 超时返回 null（与首页同口径，面板显示“—”，不另取单币）。
 */
export async function getSolarChainMarket(
  coingeckoId: string,
  symbol: string,
  name: string,
): Promise<MarketCoin | null> {
  const def = { id: coingeckoId, symbol, name };
  if (isUnifiedSubset([def])) {
    const unified = await withTimeout(getUnifiedMarketSnapshot(), 8000);
    if (unified) return projectMarketSnapshot(unified, [def]).items[0] ?? null;
    return null;
  }
  const single = await withTimeout(getMarketSnapshotForCoins([def]), 8000);
  return single?.items?.[0] ?? null;
}

async function buildDashboard(
  meta: NonNullable<ReturnType<typeof getSolarChain>>,
  height: number | null,
): Promise<ChainDashboard> {
  // CoinGecko id 按 CHAIN_METAS 取（与注册表同源）。
  const coingeckoId = CHAIN_METAS[meta.id]?.coingeckoId ?? meta.id;
  const c = await getSolarChainMarket(coingeckoId, meta.symbol, meta.name);
  const priceUsd = c?.price ?? null;
  const change24h = c?.change24h ?? null;
  const marketCapUsd = c?.marketCap ?? null;
  const volume24h = c?.volume24h ?? null;
  const sparkline = Array.isArray(c?.sparkline)
    ? (c.sparkline as number[]).filter((n) => Number.isFinite(n))
    : [];

  // 最近 3 个区块（真实返回才有；超时/失败即空数组，看板不渲染该节）。
  const blocks: ChainDashboard["blocks"] = [];
  if (typeof height === "number" && Number.isFinite(height) && height > 0) {
    try {
      const adapter = getChainAdapter20(meta.id);
      const settled = await Promise.allSettled(
        [height, height - 1, height - 2].map((h) => withTimeout(adapter.getBlock(h), 6000)),
      );
      const now = Date.now();
      for (const r of settled) {
        if (r.status !== "fulfilled" || !r.value) continue;
        const b = r.value;
        const extra = (b.extra ?? {}) as Record<string, string | number | null>;
        const str = (v: unknown): string =>
          typeof v === "string" && v ? v : typeof v === "number" ? String(v) : "—";
        const gasRaw = extra.gas ?? extra.gasUsed ?? extra.gasPrice ?? null;
        const gasGwei =
          typeof gasRaw === "number"
            ? gasRaw
            : typeof gasRaw === "string" && gasRaw.trim() !== "" && Number.isFinite(Number(gasRaw))
              ? Number(gasRaw)
              : -1;
        const t = b.timestamp ? Date.parse(b.timestamp) : NaN;
        blocks.push({
          height: b.height,
          hash: b.hash,
          ageSec: Number.isFinite(t) ? Math.max(0, Math.round((now - t) / 1000)) : -1,
          txCount: typeof b.txCount === "number" ? b.txCount : -1,
          reward: str(extra.reward ?? extra.blockReward ?? null),
          validator: str(extra.producer ?? extra.validator ?? extra.miner ?? null),
          gasGwei,
          demo: false,
        });
      }
    } catch {
      // 区块取数失败即空数组，不编数。
    }
  }

  // DEMO 数值（未接真实 API 的字段）：按链 + 日期种子，同一天内稳定。
  const rand = mulberry32(daySeed(meta.id));
  const tierScale =
    meta.role === "sun" ? 40 : meta.role === "planet" ? 8 : meta.role === "moon" ? 0.8 : 0.15;
  const totalTxns = Math.round((2e8 + rand() * 8e8) * tierScale);
  const activeUsers = Math.round((8e3 + rand() * 4e5) * Math.min(tierScale, 8));
  const tps = Math.round((2 + rand() * 120) * Math.min(tierScale, 4) * 10) / 10;
  const gasAvgGwei =
    meta.id === "btc" || meta.id === "solana" || meta.id === "sui" || meta.id === "aptos"
      ? null
      : Math.round((0.1 + rand() * 40) * 100) / 100;
  const volumeDemo = volume24h === null ? Math.round((5e6 + rand() * 5e8) * tierScale) : null;

  // 图表序列：有价格 sparkline 时用其采样（仍标 DEMO，因它反映币价而非
  // 链上活跃度/成交量）；无 sparkline 时用种子随机游走（同样标 DEMO）。
  const activitySeries = sampleSeries(sparkline, 24, rand, 60);
  const volumeSeries = sampleSeries(sparkline, 24, rand, 400);

  // KPI 数值一律紧缩格式（4.83B / $3.72B / 430 TPS）：看板列宽固定
  // 300px、2 列卡片内容宽仅约 106px，完整千分位整数（4,828,113,428）
  // 即使 2 列也会被截断；精确值见下方区块列表（#formatInt）。
  // 本地化：副标题不以中文直出——subKey 供客户端走词典渲染（缺译文
  // 回退英文 sub）；Gas 均值走 gasGwei + kpiSubGas 模板。
  const kpi: ChainDashboard["kpi"] = [
    {
      label: "TOTAL BLOCKS",
      value: typeof height === "number" ? formatCompact(height) : "—",
      sub: "Latest block height",
      subKey: "totalBlocks",
      gasGwei: null,
      changePct: null,
      demo: typeof height !== "number",
    },
    {
      label: "TRANSACTIONS",
      value: formatCompact(totalTxns),
      sub: "Total transactions",
      subKey: "transactions",
      gasGwei: null,
      changePct: null,
      demo: true,
    },
    {
      label: "ACTIVE USERS",
      value: formatCompact(activeUsers),
      sub: "Active addresses",
      subKey: "activeUsers",
      gasGwei: null,
      changePct: null,
      demo: true,
    },
    {
      label: "24H VOLUME",
      value:
        volume24h !== null
          ? `$${formatCompact(volume24h)}`
          : volumeDemo !== null
            ? `$${formatCompact(volumeDemo)}`
            : "—",
      sub: "24h trading volume",
      subKey: "volume24h",
      gasGwei: null,
      changePct: change24h,
      demo: volume24h === null,
    },
    {
      label: "HASH RATE",
      value: `${formatCompact(tps)} TPS`,
      sub: gasAvgGwei !== null ? `Gas ${gasAvgGwei} Gwei` : "TPS & Gas",
      subKey: "hashRate",
      gasGwei: gasAvgGwei,
      changePct: null,
      demo: true,
    },
  ];

  return {
    chainId: meta.id,
    name: meta.name,
    ticker: meta.ticker,
    brandColor: meta.brandColor,
    logoUrl: meta.logoUrl,
    priceUsd,
    priceDemo: priceUsd === null,
    change24h,
    changeDemo: change24h === null,
    marketCapUsd,
    marketCapDemo: marketCapUsd === null,
    totalTxns,
    totalTxnsDemo: true,
    gasAvgGwei,
    gasDemo: true,
    tps,
    tpsDemo: true,
    latestHeight: typeof height === "number" ? height : 0,
    heightLive: typeof height === "number",
    kpi,
    activitySeries,
    activityDemo: true,
    volumeSeries,
    volumeDemo: true,
    blocks,
    blocksDemo: blocks.length === 0,
    largeTxs: [],
    largeTxsDemo: true,
    updatedAt: new Date().toISOString(),
  };
}

/** 把价格序列采样为 n 个点（不足时用种子随机游走补齐，仍标 DEMO）。 */
function sampleSeries(
  sparkline: number[],
  n: number,
  rand: () => number,
  base: number,
): { t: string; v: number }[] {
  const now = Date.now();
  const pts: { t: string; v: number }[] = [];
  if (sparkline.length >= 4) {
    const step = (sparkline.length - 1) / (n - 1);
    for (let i = 0; i < n; i++) {
      const v = sparkline[Math.min(sparkline.length - 1, Math.round(i * step))];
      pts.push({ t: new Date(now - (n - 1 - i) * 3600_000).toISOString(), v });
    }
    return pts;
  }
  let v = base * (0.7 + rand() * 0.6);
  for (let i = 0; i < n; i++) {
    v = Math.max(base * 0.2, v + (rand() - 0.48) * base * 0.12);
    pts.push({ t: new Date(now - (n - 1 - i) * 3600_000).toISOString(), v });
  }
  return pts;
}
