"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Err, Field, Pager, SelectField, useErr, type PageData } from "../client";
import { PageHead, Section, Table, EmptyState, ErrorState } from "../ui";
import { ROLE_PERMISSIONS, ROLE_LABELS, describePermissions, type AdminRole } from "@/lib/role-permissions";

interface Log {
  id: string; actor_email: string; action: string; entity: string; entity_id: string;
  before_json: string; after_json: string; ip: string; created_at: string;
}

/** 角色权限矩阵：直接取 lib/role-permissions.ts（与服务端鉴权同一份数据），不再手写。 */
const ROLE_ROWS: Array<[AdminRole, string]> = (Object.keys(ROLE_PERMISSIONS) as AdminRole[]).map(
  (r) => [r, describePermissions(r)],
);

/** 权限日志：角色权限矩阵 + audit_logs 真实只读列表。 */
export default function AdminAuditPage() {
  const [logs, setLogs] = useState<PageData<Log> | null>(null);
  const [q, setQ] = useState("");
  const [entity, setEntity] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const { err, run } = useErr();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    setLogs(null);
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (q) sp.set("q", q);
    if (entity) sp.set("entity", entity);
    try {
      setLogs(await api<PageData<Log>>(`/api/admin/audit?${sp}`));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [page, q, entity]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  return (
    <div>
      <PageHead title="权限日志" intro="查看角色权限与敏感操作审计日志。审计日志只记录真实发生的管理操作，不伪造记录；不可由普通管理员删除。" />
      <Err text={err} />
      <Section title="角色权限矩阵" desc="与服务端鉴权（lib/auth.ts）同一份数据；改权限须改 lib/role-permissions.ts 并同步服务端。">
        <Table
          headers={["角色", "权限范围"]}
          rows={ROLE_ROWS.map(([r, p]) => [`${ROLE_LABELS[r]}（${r}）`, p])}
        />
      </Section>
      <div className="mt-8 flex flex-wrap items-end gap-3">
        <div className="w-56"><Field label="搜索（动作/操作人/对象）" value={q} onChange={(v) => { setQ(v); setPage(1); }} /></div>
        <div className="w-52">
          <SelectField label="对象类型" value={entity} onChange={(v) => { setEntity(v); setPage(1); }}
            options={[
              { value: "", label: "全部" },
              { value: "platforms", label: "平台" },
              { value: "platform_categories", label: "平台分类" },
              { value: "platform_reviews", label: "平台评价" },
              { value: "platform_review_replies", label: "评价官方回复" },
              { value: "platform_review_reports", label: "评价举报" },
              { value: "platform_rating_adjustments", label: "评分手动调整" },
              { value: "fun_sites", label: "趣站" },
              { value: "fun_site_reports", label: "趣站举报" },
              { value: "articles", label: "文章" },
              { value: "ad_slots", label: "广告位" },
              { value: "ad_creatives", label: "素材" },
              { value: "ad_campaigns", label: "广告活动" },
              { value: "popup_ad", label: "弹窗广告" },
              { value: "communities", label: "社区" },
              { value: "community_post", label: "社区帖子" },
              { value: "community_report", label: "社区举报" },
              { value: "community_settings", label: "社区设置" },
              { value: "user_ban", label: "用户封禁" },
              { value: "ip_ban", label: "IP 封禁" },
              { value: "user_points", label: "积分调整" },
              { value: "user_levels", label: "等级调整" },
              { value: "level_config", label: "等级配置" },
              { value: "points_config", label: "积分规则" },
              { value: "site_texts", label: "全站文案" },
              { value: "nav_items", label: "导航" },
              { value: "page_layouts", label: "排布" },
              { value: "leaderboard_config", label: "榜单配置" },
              { value: "leaderboard_overrides", label: "榜单干预" },
              { value: "platform_clicks", label: "榜单点击" },
              { value: "affiliate_events", label: "Affiliate 事件" },
              { value: "translation_job", label: "翻译任务" },
              { value: "browser_chains", label: "链配置" },
              { value: "admin_users", label: "管理员" },
              { value: "users", label: "前台用户" },
              { value: "system_settings", label: "系统设置" },
            ]} />
        </div>
      </div>
      {loading ? (
        <Section title="审计日志">
          <Table headers={["时间", "操作人", "动作", "对象", "详情"]} rows={[]} loading />
        </Section>
      ) : loadErr ? (
        <div className="mt-6"><ErrorState text={loadErr} onRetry={() => void load()} /></div>
      ) : (
      <Section title={`审计日志（共 ${logs?.total ?? 0} 条）`}>
        {logs && logs.items.length > 0 ? (
          <Table
            headers={["时间", "操作人", "动作", "对象", "详情"]}
            rows={logs.items.map((l) => [
              l.created_at.slice(0, 19).replace("T", " "),
              l.actor_email, l.action, `${l.entity} / ${l.entity_id}`,
              <details key="d" className="text-xs text-zinc-400">
                <summary className="cursor-pointer text-sky-400">查看前后值</summary>
                <pre className="mt-2 max-w-xl overflow-x-auto whitespace-pre-wrap">前：{l.before_json}{"\n"}后：{l.after_json}</pre>
              </details>,
            ])}
          />
        ) : <EmptyState title="暂无审计日志记录" desc="当前筛选下没有审计日志记录。" />}
      </Section>
      )}
      {logs ? <Pager page={logs.page} pages={logs.pages} total={logs.total} onPage={setPage} /> : null}
    </div>
  );
}
