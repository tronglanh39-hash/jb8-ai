import { getAdForSlot, type ContentAd } from "@/lib/content";
import type { Locale } from "@/lib/i18n";
import AdSlotClient from "./AdSlotClient";

// 广告位（Server Component 外壳 + Client 交互内核）。
// 广告内容由 lib/content.ts 从 D1 读投放（ad_campaigns 关联已审核创意，
// 按优先级/权重/时间窗/语言取一条）；无 D1 绑定时回退静态示例广告，
// D1 有库但无有效投放时返回 null，不留空白容器、不编造广告。
// 无有效广告时返回 null；不固定定位、不遮挡内容。
// 曝光 / 点击统计仍走 /api/ads/*（见 AdSlotClient），请求失败静默。

export type AdSlotId = "A" | "B" | "C" | "D" | "E";

export default async function AdSlot({
  slot,
  locale,
}: {
  slot: AdSlotId;
  locale?: string;
}) {
  const ad: ContentAd | null = await getAdForSlot(
    slot,
    (locale ?? "zh-CN") as Locale,
  );
  if (!ad) return null;
  return <AdSlotClient ad={ad} slot={slot} locale={locale} />;
}
