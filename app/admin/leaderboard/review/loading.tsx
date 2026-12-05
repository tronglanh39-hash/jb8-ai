import { PageHead, Section, Skeleton, SkeletonTable } from "../../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

/**
 * 榜单审核加载态（服务端组件导航期间的骨架）。
 * 与 page.tsx 的版式对齐：PageHead + 四个区（白名单 / 送审表单 / 审核队列 / 审计记录）。
 * app/admin 下首个 loading.tsx；无 Suspense 时由 Next.js 在路由段加载期间自动展示。
 */
export default function AdminLeaderboardReviewLoading() {
  const t = getAdminDict(resolveAdminLocale()).leaderboardReview;
  return (
    <div>
      <PageHead
        title={t.pageTitle}
        intro={t.intro}
        source="D1 · leaderboard_whitelist / leaderboard_reviews（migration-053）/ audit_logs（全部改动记审计）"
      />
      <Section title={t.whitelistTitle}>
        <SkeletonTable rows={3} cols={3} />
      </Section>
      <Section title={t.submitTitle}>
        <div className="space-y-2 bg-[#111a30] p-4" aria-label={t.loadingAria}>
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10 w-1/3" />
        </div>
      </Section>
      <Section title={t.queueShortTitle}>
        <SkeletonTable rows={5} cols={6} />
      </Section>
      <Section title={t.auditTitle}>
        <SkeletonTable rows={5} cols={4} />
      </Section>
    </div>
  );
}
