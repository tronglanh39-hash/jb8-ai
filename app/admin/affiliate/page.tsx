import { PageHead, Section, StatusPill, Table } from "../ui";

/**
 * Affiliate（需求书第 9、12 节）。
 * 每个平台支持官方链接、主推广链接、渠道链接、地区 / 语言专属链接及活动链接；
 * UTM 参数和点击 ID 区分来源。真实注册 / 充值 / 佣金仅在合作方回传或
 * 提供报表时记录——不把点击量伪装成转化，不伪造佣金收入。
 */
const LINKS = [
  { platform: "Binance", slug: "binance", kind: "主推广链接", utm: "utm_source=telegram&utm_medium=affiliate&utm_campaign=launch", clicks: "—", conversions: "—" },
  { platform: "OKX", slug: "okx", kind: "渠道链接", utm: "utm_source=tiktok&utm_medium=affiliate&utm_campaign=launch", clicks: "—", conversions: "—" },
  { platform: "Bybit", slug: "bybit", kind: "地区 / 语言专属链接", utm: "utm_source=x&utm_medium=affiliate&utm_campaign=launch&locale=zh-CN", clicks: "—", conversions: "—" },
  { platform: "BC.GAME", slug: "bc-game", kind: "活动链接", utm: "utm_source=youtube&utm_medium=affiliate&utm_campaign=promo", clicks: "—", conversions: "—" },
];

export default function AdminAffiliatePage() {
  return (
    <div>
      <PageHead
        title="Affiliate"
        intro="管理推广链接、渠道、点击追踪与回传记录。点击经 /api/affiliate/click?slug=&source= 跳转并生成 click_id；转化仅合作方回传时记录。"
      />
      <Section title="推广链接表（UTM 示例）">
        <Table
          headers={["平台", "Slug", "链接类型", "UTM 示例", "点击", "转化（仅回传）", "状态"]}
          rows={LINKS.map((l) => [
            l.platform,
            <code key="slug" className="text-xs text-sky-300">{l.slug}</code>,
            l.kind,
            <code key="utm" className="text-xs text-zinc-300">{l.utm}</code>,
            l.clicks,
            l.conversions,
            <StatusPill key="st" text="待接真实数据" />,
          ])}
        />
      </Section>
      <div className="mt-6 rounded-xl border border-amber-500/40 bg-amber-500/10 p-5 text-sm text-amber-200">
        <p className="font-semibold">转化仅合作方回传时记录</p>
        <p className="mt-1">
          点击量 ≠ 转化。真实注册 / 充值 / 佣金只有在合作方回传或提供报表时才记入
          click_events / 回传记录；未回传前转化一律显示为“—”，绝不伪造佣金收入。
          链接结构与统计口径见 docs/AFFILIATE.md。
        </p>
      </div>
      <p className="mt-4 text-sm text-zinc-400">
        接 Supabase 后：推广链接来自 platform_links 表，点击来自 click_events
        表；来源渠道包括 Telegram、TikTok、X、YouTube、自然搜索等。
      </p>
    </div>
  );
}
