/**
 * JB8.ai — 纯文字 Logo chip（Logo 重制轮，2026-11-30）。
 *
 * 拿不到可用官方 Logo 的品牌（manifest status="text_chip"）不渲染 <img>，
 * 改渲染品牌色底 + 系统字体品牌名的 chip：明确不是官方标志，不临摹、不 AI
 * 生成假标志。颜色取自 manifest 条目的 chipBg/chipFg（品牌色；未核实品牌色
 * 时用白色底 + 黑色字）。
 *
 * 字号按容器尺寸（size）与品牌名长度自适应：长名（Sportsbet.io 13 字）在
 * 跑马灯小容器里降一档，避免 chip 宽于卡片（修复轮 4 的白瓷砖连带教训）。
 */
import { getLogoTextChip } from "@/lib/logo-manifest";

export type LogoTextChipSize = "xs" | "sm" | "md" | "lg";

const FONT_CLASSES: Record<
  LogoTextChipSize,
  { base: string; long: string; short: string }
> = {
  // 首页奖励卡 / 详情页奖励卡小字标：行高约 32px。
  xs: {
    base: "px-2 py-0.5 text-xs leading-4",
    long: "px-2 py-0.5 text-[11px] leading-4",
    short: "px-2 py-0.5 text-xs leading-4",
  },
  // 跑马灯：卡片内容宽 112px，chip 须 ≤96px（修复轮 4 上限）。
  sm: {
    base: "px-2 py-1 text-sm leading-5",
    long: "px-2 py-1 text-xs leading-5",
    short: "px-2 py-1 text-base leading-6",
  },
  // 分类卡 / 品牌页：Logo 区 h-20。
  md: {
    base: "px-3 py-1.5 text-base leading-6",
    long: "px-3 py-1.5 text-sm leading-6",
    short: "px-3 py-1.5 text-lg leading-7",
  },
  // 详情页主 Logo：max-h-16 区。
  lg: {
    base: "px-4 py-2 text-xl leading-8",
    long: "px-4 py-2 text-lg leading-7",
    short: "px-4 py-2 text-2xl leading-8",
  },
};

function fontClass(size: LogoTextChipSize, nameLength: number): string {
  const c = FONT_CLASSES[size];
  if (nameLength >= 12) return c.long;
  if (nameLength <= 4) return c.short;
  return c.base;
}

export default function LogoTextChip({
  slug,
  name,
  size,
}: {
  slug: string;
  name: string;
  size: LogoTextChipSize;
}) {
  const chip = getLogoTextChip(slug);
  if (!chip) return null;
  return (
    <span
      style={{ backgroundColor: chip.background, color: chip.color }}
      className={`inline-flex max-w-full shrink-0 items-center justify-center rounded-lg font-bold whitespace-nowrap ${fontClass(size, name.length)}`}
    >
      {name}
    </span>
  );
}
