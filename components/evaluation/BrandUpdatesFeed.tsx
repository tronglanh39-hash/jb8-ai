/**
 * 分品牌动态流（详情页六维文章区内，作为 updatesFeed prop 传入 EvaluationArticle；
 * 位置：视频与分享之后、方法与免责之前）。
 * 服务端取数后作 prop 传入（items 由详情页一次取好，不再二次请求）；
 * 默认展示最近 5 条 + “查看全部”跳 hub ?tab=updates&brand=<slug>；
 * 无已发布动态时不渲染（详情页在传入前已判断；此处再兜底返回 null）。
 */
import Link from "next/link";
import type { UpdateItem } from "@/lib/evaluation-updates";
import UpdateCard from "./UpdateCard";
import type { UpdatesLabels } from "./updates-labels";

const BRAND_FEED_LIMIT = 5;

export default function BrandUpdatesFeed({
  items,
  locale,
  labels,
  viewAllHref,
}: {
  items: UpdateItem[];
  locale: string;
  labels: UpdatesLabels;
  /** hub 全站流（已按该品牌筛选）：`/${locale}/evaluation?module=<module>&tab=updates&brand=<slug>`。 */
  viewAllHref: string;
}) {
  if (items.length === 0) return null;
  const shown = items.slice(0, BRAND_FEED_LIMIT);
  return (
    <section aria-label={labels.brandTitle} className="mt-10">
      <h2 className="text-xl font-semibold text-slate-100">{labels.brandTitle}</h2>
      <div className="mt-4 flex flex-col gap-4">
        {shown.map((item) => (
          <UpdateCard key={item.id} item={item} locale={locale} labels={labels} compact />
        ))}
      </div>
      <div className="mt-4 flex justify-center">
        <Link
          href={viewAllHref}
          className="inline-flex min-h-9 items-center rounded-full border border-white/15 px-4 py-1.5 text-xs text-slate-200 hover:border-white/30"
        >
          {labels.viewAll}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>
        </Link>
      </div>
    </section>
  );
}
