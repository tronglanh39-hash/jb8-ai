/**
 * 浏览器行情区（2026-12-01 浏览器改版，P2-C 扩展）。
 *
 * 与主页 PriceBoard 同款内容的 2 列卡片网格（一排两个）：简称（币图标在前）、
 * 全名、价格、24h 涨跌、24h 成交量；无 sparkline（浏览器页的批量报价无
 * sparkline 数据，不编）。数据全部由挂载页传入（与主页同一快照函数，
 * 见 lib/market.ts getMarketSnapshotForCoins，不新增上游调用），本组件
 * 不取数、不编数；无报价显示 noQuote，无成交量时隐藏该字段（与主页
 * PriceBoard 同规则：成交量源存在、只是本次未返回，属取数缺口而非“不支持”）。
 * 2026-12-02 行情统一：卡片改走共用组件 components/market/MarketCoinCard
 * （与主页同一张卡片），本文件只剩外壳（标题 + 2 列网格）与空态规则。
 * 2026-12-03 视觉修复打包 lane ⑨⑩：6 张卡全部首屏可见，图标一律 eager
 * （此前 lazy 致首屏 5 个空白、数秒后才出现）；桌面 3 列（移动 2 列），
 * 6 币排 3×2（此前桌面恒 2 列）。
 */
import MarketCoinCard from "@/components/market/MarketCoinCard";
import StaleNote from "@/components/market/StaleNote";
import type { VolumeScope } from "@/lib/chains/price";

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
  /** 24h 成交额口径（2026-12-04 A2）：单所时卡片标“单所”；不传则不标注。 */
  volumeScope?: VolumeScope | null;
}

export interface MarketGridLabels {
  /** 行情区标题，如 "Live Prices"（与主页 home.prices 同款）。 */
  title: string;
  /** 24h 成交额，如 "24h volume"。 */
  volume24h: string;
  /** 无报价，如 "No quote"。 */
  noQuote: string;
  /**
   * 旧价提示模板（2026-12-05 stale 提示接线），含 {time} 占位，如
   * "行情延迟 · 数据截至 {time}"；未传时用英文默认值兜底（向后兼容）。
   */
  stale?: string;
}

export default function MarketGrid({
  items,
  labels,
  locale = "en",
  stale = false,
  updatedAt,
}: {
  items: MarketGridItem[];
  labels: MarketGridLabels;
  locale?: string;
  /** 旧价复用标记：为真时本区价格是 5 分钟内的上次好快照，标题下提示“行情延迟”。 */
  stale?: boolean;
  /** 快照时间（stale 时为原快照时间），进提示文案的 {time}。 */
  updatedAt?: string;
}) {
  if (items.length === 0) return null;
  return (
    <section aria-label={labels.title} className="mt-8 min-w-0">
      <h2 className="text-xl font-semibold text-slate-100">{labels.title}</h2>
      {/* 旧价提示走客户端组件 StaleNote：时间须在浏览器本地时区渲染，
          与首页 PriceBoard 同口径（服务端渲染会走 Worker 的 UTC，
          2026-12-05 小修复 lane 任务二）。 */}
      <StaleNote
        stale={stale}
        template={labels.stale ?? "Delayed quotes · data as of {time}"}
        updatedAt={updatedAt}
        locale={locale}
      />
      <div className="mt-4 grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3">
        {items.map((item) => (
          <MarketCoinCard
            key={item.id}
            coin={{
              id: item.id,
              symbol: item.symbol,
              name: item.name,
              price: item.priceUsd,
              change24h: item.change24h,
              volume24h: item.volume24h,
              volumeScope: item.volumeScope,
            }}
            locale={locale}
            noQuote={labels.noQuote}
            volumeLabel={labels.volume24h}
            eager
          />
        ))}
      </div>
    </section>
  );
}
