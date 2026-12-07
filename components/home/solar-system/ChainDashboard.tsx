/**
 * 链信息看板（点星体后打开；OKLink 内容结构 + 深色发光美学）。
 *
 * 结构（图一 OKLink）：顶部链统计（价格/24H 涨跌/市值/总交易数/Gas/
 * 实时 TPS）→ 区块列表 → 大额交易列表（有真实数据才渲染该节）。
 * 美学（图二深色 Network Statistics）：深黑底 + 五张彩色渐变微光
 * KPI 卡 + 双图表（翠绿面积折线、紫罗兰柱状）。五张卡内容按任务
 * 文字版（TOTAL BLOCKS / TRANSACTIONS / ACTIVE USERS / 24H VOLUME /
 * NETWORK TPS），不是图二的 TOTAL POINTS。
 *
 * 数据铁律：未接通字段一律标 DEMO；区块/大额交易无真实数据不渲染。
 * 展示铁律（2026-12-04 DEMO 展示修复）：DEMO 字段不显示编造数值
 * （一律 "—"），旧算力标签不再出现（改名 NETWORK TPS），面板含
 * DEMO KPI 时 "Live" 降级为 "Demo data"，DEMO 图表弱化显示。
 * Live 倒计时 20 秒，切后台暂停。
 */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  fetchChainDashboard,
  formatCompact,
  formatInt,
  formatPct,
  formatUsd,
  type ChainDashboard as ChainDashboardData,
  type KpiCard,
  type SolarChainListItem,
} from "@/lib/solar-system";

export type SolarDict = Record<string, string>;

const CARD_ACCENTS = [
  { bar: "#6A4FE0", glow: "rgba(106,79,224,0.28)" },
  { bar: "#10B981", glow: "rgba(16,185,129,0.24)" },
  { bar: "#E6007A", glow: "rgba(230,0,122,0.24)" },
  { bar: "#D4AF37", glow: "rgba(212,175,55,0.26)" },
  { bar: "#E5484D", glow: "rgba(229,72,77,0.24)" },
];

function fmtAge(ageSec: number): string {
  if (!Number.isFinite(ageSec) || ageSec < 0) return "—";
  if (ageSec < 60) return `${ageSec}s`;
  if (ageSec < 3600) return `${Math.floor(ageSec / 60)}m`;
  return `${Math.floor(ageSec / 3600)}h`;
}

function fmtClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function shortHash(h: string | null): string {
  if (!h) return "—";
  return h.length > 14 ? `${h.slice(0, 8)}…${h.slice(-6)}` : h;
}

/** 面积折线（SVG 自绘，悬停看数值）。 */
function AreaChart({ series, color }: { series: Array<{ t: string; v: number }>; color: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 600;
  const H = 160;
  const pad = 8;
  const { min, max } = useMemo(() => {
    const vs = series.map((p) => p.v);
    return { min: Math.min(...vs), max: Math.max(...vs) };
  }, [series]);
  const span = max - min || 1;
  const pts = series.map((p, i) => ({
    x: pad + (i / Math.max(1, series.length - 1)) * (W - pad * 2),
    y: H - pad - ((p.v - min) / span) * (H - pad * 2),
    v: p.v,
    t: p.t,
  }));
  const line = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1]?.x ?? 0},${H} L${pts[0]?.x ?? 0},${H} Z`;
  const hp = hover !== null ? pts[hover] : null;
  return (
    <div
      className="relative"
      onMouseMove={(e) => {
        const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
        const frac = (e.clientX - rect.left) / Math.max(1, rect.width);
        setHover(Math.round(frac * (series.length - 1)));
      }}
      onMouseLeave={() => setHover(null)}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[140px] w-full">
        <defs>
          <linearGradient id="solar-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1="0" y1={H * f} x2={W} y2={H * f} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
        ))}
        <path d={area} fill="url(#solar-area)" />
        <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {hp && (
          <g>
            <line x1={hp.x} y1="0" x2={hp.x} y2={H} stroke="rgba(255,255,255,0.25)" strokeWidth="1" />
            <circle cx={hp.x} cy={hp.y} r="4" fill={color} stroke="#04030B" strokeWidth="1.5" />
          </g>
        )}
      </svg>
      {hp && (
        <div className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 rounded-md border border-white/10 bg-black/85 px-2 py-1 text-[11px] whitespace-nowrap text-white">
          {fmtClock(series[hover ?? 0]?.t ?? "")} · {formatCompact(hp.v)}
        </div>
      )}
    </div>
  );
}

/** 柱状图（SVG 自绘，悬停看数值）。 */
function BarsChart({ series, color }: { series: Array<{ t: string; v: number }>; color: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 600;
  const H = 160;
  const max = Math.max(...series.map((p) => p.v), 1);
  const bw = (W / Math.max(1, series.length)) * 0.62;
  const hp = hover !== null ? series[hover] : null;
  return (
    <div
      className="relative"
      onMouseMove={(e) => {
        const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
        const frac = (e.clientX - rect.left) / Math.max(1, rect.width);
        setHover(Math.min(series.length - 1, Math.floor(frac * series.length)));
      }}
      onMouseLeave={() => setHover(null)}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[140px] w-full">
        <defs>
          <linearGradient id="solar-bars" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.95" />
            <stop offset="100%" stopColor={color} stopOpacity="0.45" />
          </linearGradient>
        </defs>
        {series.map((p, i) => {
          const h = Math.max(2, (p.v / max) * (H - 12));
          const x = (i / series.length) * W + (W / series.length - bw) / 2;
          return (
            <rect
              key={i}
              x={x}
              y={H - h}
              width={bw}
              height={h}
              rx="2"
              fill={hover === i ? "#A78BFA" : "url(#solar-bars)"}
            />
          );
        })}
      </svg>
      {hp && hover !== null && (
        <div className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 rounded-md border border-white/10 bg-black/85 px-2 py-1 text-[11px] whitespace-nowrap text-white">
          {fmtClock(hp.t)} · {formatCompact(hp.v)}
        </div>
      )}
    </div>
  );
}

interface DashboardProps {
  chain: SolarChainListItem;
  chains: SolarChainListItem[];
  dict: SolarDict;
  onBack: () => void;
  onSwitch: (id: string) => void;
}

export default function ChainDashboard({ chain, chains, dict, onBack, onSwitch }: DashboardProps) {
  const t = (key: string, fallback: string) => dict[key] ?? fallback;
  /** KPI 副标题本地化：label 与 sub 均按 subKey 走词典，缺译文回退英文
   *  API 字段（label/sub），永不回退中文；Gas 均值走 kpiSubGas 模板。
   *  展示修复：DEMO 卡的 Gas 均值是编造数，不显示，副标题回退通用
   *  "TPS & Gas"（kpiSubHashRate），不拼 kpiSubGas 模板。 */
  const kpiSub = (k: KpiCard): string => {
    if (k.subKey === "hashRate" && k.gasGwei !== null && !k.demo) {
      return t("kpiSubGas", "Gas {gwei} Gwei").replace("{gwei}", String(k.gasGwei));
    }
    const key = `kpiSub${k.subKey.charAt(0).toUpperCase()}${k.subKey.slice(1)}`;
    return t(key, k.sub);
  };
  const [data, setData] = useState<ChainDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(20);
  const [blocksOpen, setBlocksOpen] = useState(true);
  const [swept, setSwept] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const d = await fetchChainDashboard(chain.id);
      if (cancelled) return;
      if (d) {
        setData(d);
        setFailed(false);
        setSecondsLeft(20);
      } else {
        setFailed(true);
      }
      setLoading(false);
    };
    void load();
    const tick = () => {
      if (document.hidden) return; // 切后台暂停倒计时与刷新。
      setSecondsLeft((s) => {
        if (s <= 1) {
          void load();
          return 20;
        }
        return s - 1;
      });
    };
    timerRef.current = setInterval(tick, 1000);
    return () => {
      cancelled = true;
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [chain.id]);

  const change = data?.change24h ?? null;
  const changeCls = change === null ? "text-white/50" : change >= 0 ? "text-emerald-400" : "text-rose-400";
  /** 展示修复：任一 KPI 为 DEMO 时 "Live" 降级（琥珀 "Demo data"），仅全部
   *  KPI 真实时亮绿灯 Live；20 秒倒计时保留（价格与高度确实在刷新）。 */
  const hasDemoKpi = data?.kpi.some((k) => k.demo) ?? false;

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0A0918]/95 shadow-[0_0_40px_rgba(106,79,224,0.12)]">
      {/* 顶部栏（2026-12-05 顶栏加固：纵向排布）：300px 面板下“Back to orbit”
          按钮（~116px）+ logo（36px）只给中间列留 ~90px，价格（11 字符
          ~121px）与最长链名“BNB Smart Chain”（~113px）都装不下；价格
          溢出仅靠 12px 间隙勉强清出 4–6px（live 实测），BTC 上 $100k 即
          滑到按钮之下。改为纵向三行——返回独占一行、身份行全宽、价格行
          全宽，价格与链名不再与按钮抢横向空间；价格本身永不截断。 */}
      <div className="border-b border-white/10 px-4 py-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium text-white/80 transition-colors hover:border-violet-400/60 hover:text-white"
        >
          {<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>}{" "}{t("backToOrbit", "Back to orbit")}
        </button>
        {/* 身份行：logo + 链名全名 + ticker，全宽（~220px），最长链名
            “BNB Smart Chain”+ ticker 约 143px 亦有余量；truncate 仅作
            未来超长链名的兜底，title 悬停见全名。 */}
        <div className="mt-2.5 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={chain.logoUrl} alt="" width={36} height={36} loading="lazy" className="h-9 w-9 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <span className="truncate text-[15px] font-semibold text-white" title={chain.name}>{chain.name}</span>
              <span className="font-mono text-xs tracking-wider text-white/50">{chain.ticker}</span>
            </div>
          </div>
        </div>
        {/* 价格行：全宽 flex-wrap，价格 + 涨跌幅 + DEMO 徽标再无按钮可撞；
            11 字符价（~121px）+ 涨跌幅（~60px）+ DEMO（~45px）约 226px
            < 268px，纵有超长亦换行不断裂；价格永不截断（不加 truncate）。 */}
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
          <span className="text-lg font-bold tabular-nums text-white">
            {data ? formatUsd(data.priceUsd) : "—"}
          </span>
          <span className={`shrink-0 text-xs font-medium whitespace-nowrap tabular-nums ${changeCls}`}>
            {data ? formatPct(change) : ""}
          </span>
          {data?.priceDemo && (
            <span className="rounded border border-amber-400/50 px-1 text-[10px] font-semibold tracking-wider text-amber-300">
              {t("demo", "DEMO")}
            </span>
          )}
        </div>
        <div className="text-[10px] text-white/40">{t("priceRefreshNote", "Prices update every 30s")}</div>
      </div>

      {/* Network Statistics + Live 倒计时 */}
      <div className="flex items-center justify-between px-4 pt-3">
        <span className="text-[13px] font-semibold tracking-wide text-white">{t("networkStatistics", "Network Statistics")}</span>
        <span className="flex items-center gap-1.5 text-[11px] text-white/50">
          <span className="relative flex h-2 w-2">
            <span
              className={`absolute inline-flex h-full w-full animate-ping rounded-full ${hasDemoKpi ? "bg-amber-400" : "bg-emerald-400"} opacity-60`}
            />
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${hasDemoKpi ? "bg-amber-400" : "bg-emerald-400"}`}
            />
          </span>
          <span className={`font-medium ${hasDemoKpi ? "text-amber-300" : "text-emerald-400"}`}>
            {hasDemoKpi ? t("demoData", "Demo data") : t("live", "Live")}
          </span>
          <span>
            {t("nextUpdateIn", "Next update in {seconds}s").replace("{seconds}", String(secondsLeft))}
          </span>
        </span>
      </div>

      {/* 五张 KPI 卡：看板列宽固定 300px（父级 lg:grid-cols-[minmax(0,1fr)_300px]），
          任何视口下都只排 2 列；视口断点（sm:3 / lg:5）曾让桌面端 5 列挤进
          300px 面板，卡片只剩约 47px 宽，数值截成“4..”。 */}
      <div className="grid grid-cols-2 gap-2 px-4 pt-3">
        {loading || !data ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-[86px] animate-pulse rounded-xl border border-white/10 bg-white/5" />
          ))
        ) : (
          data.kpi.map((k, i) => {
            const accent = CARD_ACCENTS[i % CARD_ACCENTS.length];
            return (
              <div
                key={k.label}
                className={`relative min-w-0 overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-transparent p-3 ${i === 4 ? "col-span-2" : ""}`}
                style={{ boxShadow: `0 0 24px ${accent.glow}` }}
              >
                <span className="absolute inset-x-0 top-0 h-[2px]" style={{ background: accent.bar }} />
                <div className="truncate text-[10px] font-semibold tracking-[0.14em] text-white/50" title={t(k.subKey, k.label)}>{t(k.subKey, k.label)}</div>
                {/* 展示修复：DEMO 字段不显示编造数值，一律 "—"（DEMO 徽标保留）。 */}
                <div className="mt-1 truncate text-[19px] leading-6 font-bold tabular-nums text-white" title={k.demo ? "—" : k.value}>
                  {k.demo ? "—" : k.value}
                </div>
                {/* 副标题行：flex-wrap 让 DEMO 徽标在副标题过长时自动换到下一行，
                    副标题独占整行宽度（"Total transactions" 单行完整）；徽标能同行时
                    仍保持原位。桌面 300px 面板下 "transactions" 12 字符单字在 57px
                    列宽内会被 break-words 从中断开（"transactio/ns"），故不用窄列
                    折行，改由徽标换行让位。 */}
                <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1">
                  {/* 副标题截断修复（2026-12-05）：去掉 truncate，允许自然换行
                      （break-words 防长单词溢出），悬停 title 见全文。390px
                      副标题列宽约 86px 时 "Total transactions" 折 2 行完整可读；
                      桌面 300px 面板列宽约 57px 时最多 3 行（十语言副标题均
                      ≤ 30 字符，见 tests/solar-system.test.ts 断言）。 */}
                  <span className="min-w-0 text-[11px] leading-snug break-words text-white/40" title={kpiSub(k)}>{kpiSub(k)}</span>
                  {k.demo && (
                    <span className="shrink-0 rounded border border-amber-400/50 px-1 text-[9px] font-semibold tracking-wider text-amber-300">
                      {t("demo", "DEMO")}
                    </span>
                  )}
                </div>
                {k.changePct !== null && (
                  <div className={`text-[11px] tabular-nums ${k.changePct >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                    {formatPct(k.changePct)}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* 双图表 */}
      <div className="grid gap-2 px-4 pt-3 lg:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-black/40 p-3">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-xs font-semibold text-white/80">{t("networkActivity", "Live Network Activity")}</span>
            {data?.activityDemo ? (
              <span className="flex items-center gap-1 text-[10px] text-amber-300">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> {t("demo", "DEMO")}
              </span>
            ) : (
              <span className="flex items-center gap-1 text-[10px] text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> {t("live", "Live").toUpperCase()}
              </span>
            )}
          </div>
          {data ? (
            <div className={data.activityDemo ? "opacity-50" : undefined}>
              <AreaChart series={data.activitySeries} color="#34D399" />
            </div>
          ) : (
            <div className="h-[140px] animate-pulse rounded-lg bg-white/5" />
          )}
          {data?.activityDemo && (
            <div className="pt-1 text-right text-[10px] text-amber-300/80">{t("demo", "DEMO")} · {t("noData", "No data yet")}</div>
          )}
        </div>
        <div className="rounded-xl border border-white/10 bg-black/40 p-3">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-xs font-semibold text-white/80">{t("volumeTrend", "24h Volume Trend")}</span>
          </div>
          {data ? (
            <div className={data.volumeDemo ? "opacity-50" : undefined}>
              <BarsChart series={data.volumeSeries} color="#8B5CF6" />
            </div>
          ) : (
            <div className="h-[140px] animate-pulse rounded-lg bg-white/5" />
          )}
          {data?.volumeDemo && (
            <div className="pt-1 text-right text-[10px] text-amber-300/80">{t("demo", "DEMO")} · {t("noData", "No data yet")}</div>
          )}
        </div>
      </div>

      {/* 区块列表（仅真实数据时渲染；打开时带紫色激光扫光）。 */}
      {data && data.blocks.length > 0 && (
        <div className="px-4 pt-3 pb-1">
          <button
            type="button"
            onClick={() => {
              setBlocksOpen((v) => !v);
              setSwept(false);
              requestAnimationFrame(() => requestAnimationFrame(() => setSwept(true)));
            }}
            className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-left"
          >
            <span className="text-xs font-semibold text-white/85">
              {t("blocks", "Blocks")} · {data.blocks.length}
            </span>
            <span className="text-xs text-white/50">{blocksOpen ? `${t("collapse", "Collapse")} ↑` : `${t("expand", "Expand")} ↓`}</span>
          </button>
          <div className="relative overflow-hidden">
            <div
              className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet-400 to-transparent transition-transform duration-1000 ease-out ${swept ? "translate-x-full" : "-translate-x-full"}`}
            />
            {blocksOpen && (
              <div className="divide-y divide-white/5">
                {data.blocks.map((b) => (
                  <div key={b.height} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 px-1 py-2">
                    <span className="font-mono text-[13px] font-semibold text-violet-300">#{formatInt(b.height)}</span>
                    <span className="min-w-0">
                      {/* 哈希行截断修复（2026-12-05）：缩略已在位，补 title 见全哈希。 */}
                      <span className="block truncate font-mono text-[11px] text-white/45" title={b.hash ?? undefined}>{shortHash(b.hash)}</span>
                      {/* 元信息行截断修复（2026-12-05）：验证人地址 42 字符原样输出会
                          溢出列宽被面板硬裁；同哈希行用 shortHash 缩略 + title 见全文，
                          自然换行（390px 一行可容，桌面 300px 面板折 2 行均完整）。 */}
                      <span className="block text-[11px] text-white/40" title={b.validator}>
                        {fmtAge(b.ageSec)} · {b.txCount >= 0 ? `${b.txCount} tx` : "—"} · {shortHash(b.validator)}
                      </span>
                    </span>
                    <span className="text-right text-[11px] tabular-nums text-white/60">
                      {b.reward}
                      <span className="block text-white/35">{b.gasGwei >= 0 ? `${b.gasGwei} Gwei` : ""}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 大额交易（仅真实数据时渲染；当前无统一真实来源，恒为空）。 */}
      {data && data.largeTxs.length > 0 && (
        <div className="px-4 pt-2 pb-1">
          <div className="text-xs font-semibold text-white/85">{t("largeTransactions", "Large Transactions")}</div>
          <div className="divide-y divide-white/5">
            {data.largeTxs.map((tx) => (
              <div key={tx.hash} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 px-1 py-2">
                <span className="font-mono text-[12px] text-violet-300">{shortHash(tx.hash)}</span>
                <span className="min-w-0">
                  <span className="block truncate font-mono text-[11px] text-white/45">
                    {shortHash(tx.from)}{" "}<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>{" "}{shortHash(tx.to)}
                  </span>
                  <span className="block text-[11px] text-white/40">{tx.ageMin}m</span>
                </span>
                <span className="text-right font-mono text-[12px] text-white">{tx.amount}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {failed && !data && (
        <div className="px-4 py-4 text-center text-sm text-white/50">
          {t("noData", "No data yet")}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="ml-3 rounded-full border border-white/15 px-3 py-1 text-xs text-white/80"
          >
            {t("retry", "Retry")}
          </button>
        </div>
      )}

      {/* 切链胶囊 */}
      <div className="flex gap-1.5 overflow-x-auto px-4 pt-3 pb-4 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {chains.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onSwitch(c.id)}
            className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs whitespace-nowrap transition-colors ${
              c.id === chain.id
                ? "border-violet-400/70 bg-violet-500/15 text-white"
                : "border-white/10 bg-white/[0.03] text-white/60 hover:border-white/25 hover:text-white"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.logoUrl} alt="" width={16} height={16} loading="lazy" className="h-4 w-4 rounded-full" />
            {c.ticker}
          </button>
        ))}
      </div>
    </div>
  );
}
