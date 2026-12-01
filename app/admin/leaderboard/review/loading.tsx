import { PageHead, Section, Skeleton, SkeletonTable } from "../../ui";

/**
 * 榜单审核加载态（服务端组件导航期间的骨架）。
 * 与 page.tsx 的版式对齐：PageHead + 四个区（白名单 / 送审表单 / 审核队列 / 审计记录）。
 * app/admin 下首个 loading.tsx；无 Suspense 时由 Next.js 在路由段加载期间自动展示。
 */
export default function AdminLeaderboardReviewLoading() {
  return (
    <div>
      <PageHead
        title="榜单审核 · Leaderboard Review"
        intro="点击榜单白名单与内容安全审核（W-6）：只有白名单内的分类可进榜单；新上榜 / 改动须送审，未审核通过不展示。榜单卡每卡 4 条要点，优缺点混列（含缺点直写）。"
        source="D1 · leaderboard_whitelist / leaderboard_reviews（migration-053）/ audit_logs（全部改动记审计）"
      />
      <Section title="白名单管理 · Whitelist">
        <SkeletonTable rows={3} cols={3} />
      </Section>
      <Section title="提交送审 · Submit for review">
        <div className="space-y-2 bg-[#111a30] p-4" aria-label="正在加载">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10 w-1/3" />
        </div>
      </Section>
      <Section title="审核队列 · Review queue">
        <SkeletonTable rows={5} cols={6} />
      </Section>
      <Section title="审计记录 · Audit trail">
        <SkeletonTable rows={5} cols={4} />
      </Section>
    </div>
  );
}
