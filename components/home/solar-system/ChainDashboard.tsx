/**
 * 链信息看板（点星体后打开；OKLink 内容结构 + 深色发光美学）。
 *
 * 结构：顶部链统计（价格/24H 涨跌/市值/总交易数/Gas/实时 TPS，
 * 2026-12-09 起 DEMO 项整节隐藏，只留真实字段）→ 区块列表。
 * 美学（深色 Network Statistics）：深黑底 + 彩色渐变微光 KPI 卡。
 * KPI 卡内容按任务文字版（TOTAL BLOCKS / 24H VOLUME 为真实项；
 * TRANSACTIONS / ACTIVE USERS / NETWORK TPS 为 DEMO，已隐藏）。
 *
 * 数据铁律：未接通字段一律标 DEMO；区块无真实数据不渲染。
 * 展示铁律（2026-12-09 CTO 方案 A：DEMO 节隐藏）：DEMO KPI 卡
 * （TRANSACTIONS / ACTIVE USERS / NETWORK TPS）与两张 DEMO 图表、
 * 大额交易节整节隐藏，只留真实字段（价格/24H 量/高度/区块）；
 * 2026-12-04 展示修复（DEMO 数值不显示、改名 NETWORK TPS）随
 * DEMO 卡隐藏而失效；取数层（route.ts）不动，待接真实源后恢复。
 * Live 倒计时 20 秒，切后台暂停。
 */
"use client";

import { useEffect, useRef, useState } from "react";
import {
  fetchChainDashboard,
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

function shortHash(h: string | null): string {
  if (!h) return "—";
  return h.length > 14 ? `${h.slice(0, 8)}…${h.slice(-6)}` : h;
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
   *  API 字段（label/sub），永不回退中文。2026-12-09：DEMO 卡已整节
   *  隐藏，hashRate 卡的 Gas 均值分支随之删除（kpiSubGas 词条同步删除）。 */
  const kpiSub = (k: KpiCard): string => {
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
  /** 2026-12-09 DEMO 隐藏：只渲染非 DEMO KPI 卡（TOTAL BLOCKS 与
   *  24H VOLUME）；TRANSACTIONS / ACTIVE USERS / NETWORK TPS 已过滤。
   *  可见卡一律真实，Live 指示恒为绿灯；20 秒倒计时保留（价格与高度
   *  确实在刷新）。 */
  const visibleKpi = data ? data.kpi.filter((k) => !k.demo) : [];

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
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          <span className="font-medium text-emerald-400">{t("live", "Live")}</span>
          <span>
            {t("nextUpdateIn", "Next update in {seconds}s").replace("{seconds}", String(secondsLeft))}
          </span>
        </span>
      </div>

      {/* 真实 KPI 卡（2026-12-09 DEMO 隐藏：只渲染非 DEMO 卡——TOTAL BLOCKS
          与 24H VOLUME；TRANSACTIONS / ACTIVE USERS / NETWORK TPS 已过滤）：
          看板列宽固定 300px（父级 lg:grid-cols-[minmax(0,1fr)_300px]），
          任何视口下都只排 2 列；视口断点（sm:3 / lg:5）曾让桌面端 5 列挤进
          300px 面板，卡片只剩约 47px 宽，数值截成“4..”。 */}
      <div className="grid grid-cols-2 gap-2 px-4 pt-3">
        {loading || !data ? (
          Array.from({ length: 2 }).map((_, i) => (
            <div key={i} className="h-[86px] animate-pulse rounded-xl border border-white/10 bg-white/5" />
          ))
        ) : (
          visibleKpi.map((k, i) => {
            const accent = CARD_ACCENTS[i % CARD_ACCENTS.length];
            return (
              <div
                key={k.label}
                className="relative min-w-0 overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-transparent p-3"
                style={{ boxShadow: `0 0 24px ${accent.glow}` }}
              >
                <span className="absolute inset-x-0 top-0 h-[2px]" style={{ background: accent.bar }} />
                <div className="truncate text-[10px] font-semibold tracking-[0.14em] text-white/50" title={t(k.subKey, k.label)}>{t(k.subKey, k.label)}</div>
                {/* 2026-12-09：可见卡一律真实，直接显示数值（DEMO 卡已在
                    visibleKpi 过滤，不再走到 "—" 分支）。 */}
                <div className="mt-1 truncate text-[19px] leading-6 font-bold tabular-nums text-white" title={k.value}>
                  {k.value}
                </div>
                {/* 副标题行：flex-wrap + break-words，副标题过长自然换行。 */}
                <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1">
                  {/* 副标题截断修复（2026-12-05）：去掉 truncate，允许自然换行
                      （break-words 防长单词溢出），悬停 title 见全文。390px
                      副标题列宽约 86px 时 "24h trading volume" 折 2 行完整可读；
                      桌面 300px 面板列宽约 57px 时最多 3 行（十语言副标题均
                      ≤ 30 字符，见 tests/solar-system.test.ts 断言）。 */}
                  <span className="min-w-0 text-[11px] leading-snug break-words text-white/40" title={kpiSub(k)}>{kpiSub(k)}</span>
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
