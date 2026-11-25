import Link from "next/link";
import { ADMIN_MENU } from "@/lib/admin";

/**
 * 后台总览（需求书第 12 节「总览：流量、用户、点击、广告、收入概览」）。
 * 全部数字均为演示占位：真实统计未接入之前不展示任何看似真实的
 * 收入 / 转化数字。接 Supabase 后改为 analytics_events /
 * ad_impressions / ad_clicks / click_events 聚合查询。
 */

const CARDS = [
  { label: "流量（PV）", value: "—", note: "待接真实统计", href: "/admin/seo" },
  { label: "注册用户", value: "—", note: "待接真实统计", href: "/admin/users" },
  { label: "Affiliate 点击", value: "—", note: "待接真实统计", href: "/admin/affiliate" },
  { label: "广告曝光 / 点击", value: "—", note: "待接真实统计", href: "/admin/ads" },
  { label: "广告收入", value: "—", note: "待接真实统计，不伪造收入", href: "/admin/ads" },
  { label: "Affiliate 佣金", value: "—", note: "仅合作方回传时记录，不伪造", href: "/admin/affiliate" },
];

export default function AdminOverviewPage() {
  return (
    <div>
      <h2 className="text-xl font-bold">总览</h2>
      <p className="mt-1 text-sm text-zinc-400">
        以下全部为演示数据 / 待接真实统计。广告收入与 Affiliate
        佣金在真实数据链路（Supabase）接入前一律显示为“—”，不伪造为真实收入。
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CARDS.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className="rounded-xl border border-zinc-800 bg-[#111a30] p-5 hover:border-zinc-600"
          >
            <p className="text-sm text-zinc-400">{card.label}</p>
            <p className="mt-2 text-3xl font-bold">{card.value}</p>
            <p className="mt-2 inline-block rounded bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300">
              演示数据 / {card.note}
            </p>
          </Link>
        ))}
      </div>

      <div className="mt-8 rounded-xl border border-zinc-800 bg-[#111a30] p-5">
        <h3 className="font-semibold">快捷入口</h3>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {ADMIN_MENU.filter((item) => item.slug !== "overview").map((item) => (
            <li key={item.slug}>
              <Link href={item.href} className="block rounded-lg bg-zinc-800/60 px-3 py-2 text-sm hover:bg-zinc-800">
                {item.label} <span className="text-zinc-500">— {item.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-6 rounded-xl border border-zinc-800 bg-[#111a30] p-5 text-sm text-zinc-400">
        <h3 className="font-semibold text-zinc-100">待接入的真实统计来源</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>流量：analytics_events 聚合（见 lib/analytics.ts）。</li>
          <li>广告曝光 / 点击 / CTR：ad_impressions、ad_clicks 聚合（见 lib/ads.ts、docs/ADS.md）。</li>
          <li>Affiliate 点击：click_events；注册 / 充值 / 佣金仅合作方回传时记录（见 docs/AFFILIATE.md）。</li>
          <li>用户：Supabase Auth + profiles 表。</li>
        </ul>
      </div>
    </div>
  );
}
