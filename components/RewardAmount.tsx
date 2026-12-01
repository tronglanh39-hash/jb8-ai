/**
 * 奖励结构化金额渲染（P1 L-1）。
 *
 * 优先渲染结构化金额（migration-045 的 amount/currency/qualifier，
 * lib/rewards.ts formatRewardAmount 按 locale 用 Intl 格式化，
 * 数字千分位与货币符号随语言走）；无结构化值时回退 badge 原文。
 * 文本用 dir="auto" 包裹：阿拉伯语等 RTL 页面里金额中的拉丁代码
 * （5,100 USDT）与品牌名保持 LTR，不被镜像错。
 */
import { formatRewardAmount, type RewardAmountTemplates } from "@/lib/rewards";

export default function RewardAmount({
  amount,
  currency,
  qualifier,
  locale,
  templates,
  fallback,
  className,
  style,
  testId,
}: {
  amount?: number | null;
  currency?: string | null;
  qualifier?: string | null;
  locale: string;
  templates: RewardAmountTemplates;
  /** 无结构化值时的回退文案（旧 badge 原文）；不传时无值不渲染。 */
  fallback?: string | null;
  className?: string;
  /** 透传行内样式（如详情页徽章的字号 clamp）。 */
  style?: React.CSSProperties;
  testId?: string;
}) {
  const text =
    formatRewardAmount({ amount, currency, qualifier }, locale, templates) ??
    (fallback ? fallback : null);
  if (!text) return null;
  return (
    <span dir="auto" className={className} style={style} data-testid={testId}>
      {text}
    </span>
  );
}
