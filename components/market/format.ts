/**
 * 行情数字格式（2026-12-02 行情统一：主页 PriceBoard 与浏览器 MarketGrid
 * 共用同一份格式规则——此前两处各抄一份，规则相同但各自维护）。
 *
 * 价格：≥1000 两位小数；≥1 两到四位；<1 四到六位。
 * 成交量：$x.xxB / M / K。
 * 涨跌幅：+x.xx% / -x.xx%。
 */
export function formatPrice(value: number, locale: string): string {
  const fmt = (min: number, max: number): string =>
    new Intl.NumberFormat(locale, { minimumFractionDigits: min, maximumFractionDigits: max }).format(value);
  if (value >= 1000) return fmt(2, 2);
  if (value >= 1) return fmt(2, 4);
  return fmt(4, 6);
}

export function formatVolume(value: number, locale: string): string {
  const num = (v: number): string =>
    new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
  if (value >= 1e9) return `$${num(value / 1e9)}B`;
  if (value >= 1e6) return `$${num(value / 1e6)}M`;
  if (value >= 1e3) return `$${num(value / 1e3)}K`;
  return `$${num(value)}`;
}

export function formatChange(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}
