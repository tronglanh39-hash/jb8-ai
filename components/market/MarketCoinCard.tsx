"use client";

import CoinIcon from "@/components/explorer/CoinIcon";
import { formatChange, formatPrice, formatVolume } from "./format";
import type { VolumeScope } from "@/lib/chains/price";

/**
 * 行情币种卡片（2026-12-02 行情统一：主页 PriceBoard 与浏览器 MarketGrid
 * 共用的唯一卡片组件——此前两处各抄一份卡片（PriceBoard 无图标、
 * MarketGrid 有图标），现两处都带币图标、同格式、同规则。
 * 交互逻辑各页保持原样：主页的搜索/排序/收起与浏览器页的批量报价规则
 * 都在各自外壳里，本卡片只负责呈现一行币种。
 * 呈现规则（两处原有、现统一）：
 *  - 第一行：币图标 + 代号 + 24h 涨跌（有值才显示）；
 *  - 第二行：全名（truncate，极长名安全网）；
 *  - 第三行：价格（无报价显示 noQuote 文案，绝不编造）；
 *  - 末行：24h 成交量（无数据时隐藏该字段，不显示“—”）+ 迷你走势线
 *    （仅主页传 sparkline，浏览器页的批量报价无走势线数据，不编）。
 *    成交量口径（2026-12-04 A2）：单所量（Kraken / Binance）在标签后
 *    标“单所”（中文页）/“single exchange”（其他语种）；全市场量不标
 *    （默认口径）。不传 volumeScope 时不标（旧数据兼容）。
 */

export interface MarketCoinCardData {
  id: string;
  symbol: string;
  name: string;
  price: number | null;
  change24h: number | null;
  volume24h: number | null;
  /**
   * 24h 成交额口径（2026-12-04 A2）：全市场 "market" 或单所 "exchange"；
   * 不传/为 null 时不标注（旧数据兼容）。
   */
  volumeScope?: VolumeScope | null;
  /** 迷你走势线（抽稀后的价格序列）；不传则不渲染（浏览器页无此数据）。 */
  sparkline?: number[];
}

function Sparkline({ values, up }: { values: number[]; up: boolean | null }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const w = 96;
  const h = 28;
  const points = values
    .map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 3 - ((v - min) / range) * (h - 6)).toFixed(1)}`)
    .join(" ");
  const color = up === null ? "#94a3b8" : up ? "#34d399" : "#f87171";
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export default function MarketCoinCard({
  coin,
  locale,
  noQuote,
  volumeLabel,
  flash,
  interactive = false,
  eager = false,
}: {
  coin: MarketCoinCardData;
  locale: string;
  /** 无报价文案（如 "No quote"）。 */
  noQuote: string;
  /** 24h 成交量标签（如 "24h volume"）。 */
  volumeLabel: string;
  /** 涨跌闪（主页轮询时价格变化才传；浏览器页不传）。 */
  flash?: "up" | "down";
  /** 主页卡片：悬停边框（浏览器页静态卡片不传，保持原样）。 */
  interactive?: boolean;
  /** 首屏可见的卡片传 true：币图标立即加载（2026-12-03 视觉修复打包 lane ⑨）。 */
  eager?: boolean;
}) {
  const up = coin.change24h === null ? null : coin.change24h >= 0;
  return (
    <article
      className={`card flex min-w-0 flex-col gap-1 p-4 ${
        interactive ? "transition hover:border-[#7cc4ff]/40" : ""
      } ${flash === "up" ? "price-flash-up" : flash === "down" ? "price-flash-down" : ""}`}
    >
      {/* 2026-11-30 修复轮 2（手机适配）：币种名改到第二行整行显示。
          此前名字挤在第一行（代号 + 名字 + 涨跌幅），390px 两列
          卡片内容宽仅约 141px，"Ethereum" 被截成 "Ether..."。
          第一行只留图标 + 代号 + 涨跌幅（一定放得下），名字独占第二行、
          全卡宽可用，truncate 只作极长名的安全网；各卡片统一
          多一行，价格行基线仍对齐。 */}
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <CoinIcon symbol={coin.symbol} size={24} eager={eager} />
          <span className="truncate text-sm font-semibold text-slate-100">{coin.symbol}</span>
        </span>
        {coin.change24h !== null ? (
          <span className={`shrink-0 text-xs font-semibold ${up ? "text-emerald-400" : "text-red-400"}`}>
            {formatChange(coin.change24h)}
          </span>
        ) : null}
      </div>
      <p className="min-w-0 truncate text-xs font-normal text-slate-400">{coin.name}</p>
      <p className="min-w-0 truncate text-lg font-bold tabular-nums text-slate-100" dir="ltr">
        {coin.price !== null ? `$${formatPrice(coin.price, locale)}` : noQuote}
      </p>
      <div className="mt-auto flex flex-wrap items-end justify-between gap-2">
        {/* 无成交量数据时隐藏该字段，不显示“—”（两处原有规则）。 */}
        {coin.volume24h !== null ? (
          <span className="min-w-0 text-xs leading-tight text-slate-400">
            <span className="block text-[10px]">
              {volumeLabel}
              {/* 单所量标口径（2026-12-04 A2）：中文页“单所”，其他语种英文兜底。
                  未走词典：locales/*.json 正由文章页修复 lane 持有，避冲突；
                  后续可改为 market.volumeSingleExchange 词典键。 */}
              {coin.volumeScope === "exchange" ? ` · ${locale.startsWith("zh") ? "单所" : "single exchange"}` : null}
            </span>
            <span className="block whitespace-nowrap tabular-nums">{formatVolume(coin.volume24h, locale)}</span>
          </span>
        ) : null}
        {coin.sparkline ? (
          <span className="ms-auto shrink-0">
            <Sparkline values={coin.sparkline} up={up} />
          </span>
        ) : null}
      </div>
    </article>
  );
}
