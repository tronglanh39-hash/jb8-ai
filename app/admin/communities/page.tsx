import { COMMUNITIES } from "@/lib/data/communities";
import { PageHead, Section, StatusPill, Table } from "../ui";

/**
 * 社区生态（需求书第 6、12 节）：底部八大社区入口。
 * 数据来自 lib/data/communities.ts（数据负责人）：8 个社区的 url
 * 目前均为 null、enabled 均为 false——未配置链接时不展示为已开通；
 * 点亮仅代表界面选中，不代表已关注。
 * 接 Supabase 后改为读 community_links 表。
 */
export default function AdminCommunitiesPage() {
  return (
    <div>
      <PageHead
        title="社区生态"
        intro="管理八个社交入口的账号链接、图标、排序与启用状态。点击后跳转后台配置的官方社区链接；未配置链接时不展示为已开通。"
      />
      <Section title="八大社区入口">
        <Table
          headers={["社区", "Slug", "排序", "启用", "链接状态"]}
          rows={COMMUNITIES.map((c) => [
            c.name,
            <code key="slug" className="text-xs text-sky-300">{c.slug}</code>,
            String(c.sortOrder),
            <StatusPill key="en" text={c.enabled ? "启用" : "停用"} />,
            <StatusPill key="st" text={c.url ? "已配置" : "待配置链接"} />,
          ])}
        />
      </Section>
      <p className="mt-4 text-sm text-zinc-400">
        接 Supabase 后：社区链接来自 community_links 表；官方社区链接由用户提供后填入，未配置前保持“待配置链接”。
      </p>
    </div>
  );
}
