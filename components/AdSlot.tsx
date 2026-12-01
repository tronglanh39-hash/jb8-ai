import { getAdForSlot, type ContentAd } from "@/lib/content";
import { getDb } from "@/lib/d1";
import { getDictionary, type Locale } from "@/lib/i18n";
import { getSiteTexts } from "@/lib/site-config";
import AdSlotClient, { type AdSlotLabels } from "./AdSlotClient";

// 广告位（Server Component 外壳 + Client 交互内核）。
// 广告内容由 lib/content.ts 从 D1 读投放（ad_campaigns 关联已审核创意，
// 按优先级/权重/时间窗/语言取一条）；无 D1 绑定时回退静态示例广告，
// D1 有库但无有效投放时返回 null，不留空白容器、不编造广告。
// 无有效广告时返回 null；不固定定位、不遮挡内容。
// 曝光 / 点击统计仍走 /api/ads/*（见 AdSlotClient），请求失败静默。
// 界面文案（CTA / aria-label / Sponsored 标注）由本外壳经 labels 把字典值
// （common.ad / common.sponsored / popup.learnMore）传入 AdSlotClient，
// 缺 key 时英文兜底，永不在非中文页显示中文（F 组补 C 组缺口）。

export type AdSlotId = "A" | "B" | "C" | "D" | "E" | "F" | "G";

/** 渲染形态：card（默认大卡片）/ strip（约 50px 细长条，slot G 专用）。 */
export type AdSlotVariant = "card" | "strip";

export default async function AdSlot({
  slot,
  locale,
  variant = "card",
}: {
  slot: AdSlotId;
  locale?: string;
  variant?: AdSlotVariant;
}) {
  const ad: ContentAd | null = await getAdForSlot(
    slot,
    (locale ?? "zh-CN") as Locale,
  );
  if (!ad) return null;
  const dict = await getDictionary((locale ?? "zh-CN") as Locale);
  const pick = (section: string, key: string, fallback: string): string => {
    const v = dict[section]?.[key];
    return typeof v === "string" && v ? v : fallback;
  };
  // 广告标注文案（F 组 2026-11-26，G6）：site_texts 已发布行优先于字典
  //（后台「内容编辑 → 全站文案 → 通用/弹窗广告」），无行时走字典。
  const texts = await getSiteTexts(getDb(), (locale ?? "zh-CN") as Locale);
  const labels: AdSlotLabels = {
    ad: texts.get("common:ad") ?? pick("common", "ad", "Ad"),
    sponsored: texts.get("common:sponsored") ?? pick("common", "sponsored", "Sponsored"),
    learnMore: texts.get("popup:learnMore") ?? pick("popup", "learnMore", "Learn more"),
  };
  return <AdSlotClient ad={ad} slot={slot} locale={locale} labels={labels} variant={variant} />;
}
