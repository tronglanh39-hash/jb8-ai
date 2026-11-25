import { PageHead, Section, StatusPill, Table } from "../ui";

/**
 * 趣站资讯（需求书第 10、12 节）。
 * 投稿流程：用户提交 → 后台审核 → 通过后展示；禁止未经审核自动公开。
 * 外链安全：恶意链接检查、钓鱼提示、XSS 防护、评论审核和举报处理。
 */
const SITES = [
  { title: "示例趣站：Web3 工具导航", category: "工具", status: "已发布", views: "—", likes: "—" },
  { title: "示例趣站：链上数据看板", category: "数据", status: "已发布", views: "—", likes: "—" },
  { title: "示例投稿：待审核的趣站分享", category: "投稿", status: "待审核", views: "—", likes: "—" },
];

const SUBMISSIONS = [
  { title: "示例投稿：待审核的趣站分享", author: "演示用户", submittedAt: "—", status: "pending_review" },
];

const NEWS = [
  { title: "示例资讯：平台公告（占位）", source: "待填写来源", status: "草稿" },
];

export default function AdminSitesPage() {
  return (
    <div>
      <PageHead
        title="趣站资讯"
        intro="管理趣站分类、内容、投稿审核、评论举报与资讯文章发布。投稿必须经后台审核通过后才展示；资讯须保存来源、作者与发布时间，不编造新闻。"
      />
      <Section title="趣站内容">
        <Table
          headers={["标题", "分类", "审核状态", "浏览", "点赞"]}
          rows={SITES.map((s) => [
            s.title,
            s.category,
            <StatusPill key="st" text={s.status} />,
            s.views,
            s.likes,
          ])}
        />
      </Section>
      <Section title="投稿审核队列">
        <Table
          headers={["投稿标题", "作者", "提交时间", "审核状态"]}
          rows={SUBMISSIONS.map((s) => [
            s.title,
            s.author,
            s.submittedAt,
            <StatusPill key="st" text={s.status === "pending_review" ? "待审核" : s.status} />,
          ])}
        />
      </Section>
      <p className="mt-4 text-sm text-zinc-400">
        投稿接口：POST /api/sites/submit，返回 status: pending_review；审核通过前不公开。
      </p>
      <Section title="资讯文章（示例）">
        <Table
          headers={["标题", "来源", "状态"]}
          rows={NEWS.map((n) => [n.title, n.source, <StatusPill key="st" text={n.status} />])}
        />
      </Section>
      <p className="mt-4 text-sm text-zinc-400">
        接 Supabase 后：趣站与资讯来自 site_categories、site_submissions、
        site_comments、news_articles、announcements 表；浏览 / 收藏 / 点赞 /
        评论与举报处理同步接入真实统计。
      </p>
    </div>
  );
}
