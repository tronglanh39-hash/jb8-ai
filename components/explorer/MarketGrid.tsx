/**
 * 浏览器行情区（2026-12-01 浏览器改版，P2-C 扩展）。
 *
 * 与主页 PriceBoard 同款内容的 2 列卡片网格（一排两个）：简称（币图标在前）、
 * 全名、价格、24h 涨跌、24h 成交量；无 sparkline（浏览器页的批量报价无
 * sparkline 数据，不编）。数据全部由挂载页传入（复用页内 batchPrices，
 * 不新增上游调用），本组件不取数、不编数；无报价显示 noQuote，无成交量
 * 时隐藏该字段（与主页 PriceBoard 同规则：成交量源存在、只是本次未返回，
 * 属取数缺口而非“不支持”）。
 */
import CoinIcon from "./CoinIcon";

export interface MarketGridItem {
  id: string;
  symbol: string;
  name: string;
  /** 原生币美元价；null = 无报价。 */
  priceUsd: number | null;
  /** 原生币 24h 涨跌幅（%）；null = 源未提供。 */
  change24h: number | null;
  /** 24h 成交额（美元）；null = 源未提供（该卡隐藏成交量字段）。 */
  volume24h: number | null;
}

export interface MarketGridLabels {
  /** 行情区标题，如 "Live Prices"（与主页 home.prices 同款）。 */
  title: string;
  /** 24h 成交额，如 "24h volume"。 */
  volume24h: string;
  /** 无报价，如 "No quote"。 */
  noQuote: string;
}

/** 价格格式：与主页 PriceBoard.formatPrice 同规则（≥1000 两位小数；≥1 两到四位；<1 四到六位）。 */
function formatPrice(value: number, locale: string): string {
  const fmt = (min: number, max: number): string =>
    new Intl.NumberFormat(locale, { minimumFractionDigits: min, maximumFractionDigits: max }).format(value);
  if (value >= 1000) return fmt(2, 2);
  if (value >= 1) return fmt(2, 4);
  return fmt(4, 6);
}

/** 成交量格式：与主页 PriceBoard.formatVolume 同规则（$x.xxB / M / K）。 */
function formatVolume(value: number, locale: string): string {
  const num = (v: number): string =>
    new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
  if (value >= 1e9) return `$${num(value / 1e9)}B`;
  if (value >= 1e6) return `$${num(value / 1e6)}M`;
  if (value >= 1e3) return `$${num(value / 1e3)}K`;
  return `$${num(value)}`;
}

function formatChange(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export default function MarketGrid({
  items,
  labels,
  locale = "en",
}: {
  items: MarketGridItem[];
  labels: MarketGridLabels;
  locale?: string;
}) {
  if (items.length === 0) return null;
  return (
    <section aria-label={labels.title} className="mt-8 min-w-0">
      <h2 className="text-xl font-semibold text-slate-100">{labels.title}</h2>
      <div className="mt-4 grid min-w-0 grid-cols-2 gap-3">
        {items.map((item) => {
          const up = item.change24h === null ? null : item.change24h >= 0;
          return (
            <article key={item.id} className="card flex min-w-0 flex-col gap-1 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-2">
                  <CoinIcon symbol={item.symbol} size={24} />
                  <span className="truncate text-sm font-semibold text-slate-100">{item.symbol}</span>
                </span>
                {item.change24h !== null ? (
                  <span className={`shrink-0 text-xs font-semibold ${up ? "text-emerald-400" : "text-red-400"}`}>
                    {formatChange(item.change24h)}
                  </span>
                ) : null}
              </div>
              <p className="min-w-0 truncate text-xs font-normal text-slate-400">{item.name}</p>
              <p className="min-w-0 truncate text-lg font-bold tabular-nums text-slate-100" dir="ltr">
                {item.priceUsd !== null ? `$${formatPrice(item.priceUsd, locale)}` : labels.noQuote}
              </p>
              {/* 无成交量数据时隐藏该字段，不显示“—”（与主页 PriceBoard 同规则）。 */}
              {item.volume24h !== null ? (
                <span className="mt-auto min-w-0 text-xs leading-tight text-slate-400">
                  <span className="block text-[10px]">{labels.volume24h}</span>
                  <span className="block whitespace-nowrap tabular-nums">{formatVolume(item.volume24h, locale)}</span>
                </span>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}
