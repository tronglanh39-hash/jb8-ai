"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Err, Field, Pager, SelectField, useErr, type PageData } from "../client";
import { PageHead, Section, Table } from "../ui";

interface Log {
  id: string; actor_email: string; action: string; entity: string; entity_id: string;
  before_json: string; after_json: string; ip: string; created_at: string;
}

const ROLE_ROWS: Array<[string, string]> = [
  ["super_admin", "全部权限"],
  ["operator", "平台、趣站、广告、社区、资讯、翻译、链、设置、审计只读、总览"],
  ["ad_operator", "广告、Affiliate、总览"],
  ["editor", "趣站、资讯、翻译、总览"],
  ["analyst", "总览（只读报表）"],
];

/** 权限日志：角色权限矩阵 + audit_logs 真实只读列表。 */
export default function AdminAuditPage() {
  const [logs, setLogs] = useState<PageData<Log> | null>(null);
  const [q, setQ] = useState("");
  const [entity, setEntity] = useState("");
  const [page, setPage] = useState(1);
  const { err, run } = useErr();

  const load = useCallback(async () => {
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (q) sp.set("q", q);
    if (entity) sp.set("entity", entity);
    setLogs(await api<PageData<Log>>(`/api/admin/audit?${sp}`));
  }, [page, q, entity]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  return (
    <div>
      <PageHead title="权限日志" intro="查看角色权限与敏感操作审计日志。审计日志只记录真实发生的管理操作，不伪造记录；不可由普通管理员删除。" />
      <Err text={err} />
      <Section title="角色权限矩阵">
        <Table
          headers={["角色", "权限范围"]}
          rows={ROLE_ROWS.map(([r, p]) => [r, p])}
        />
      </Section>
      <div className="mt-8 flex flex-wrap items-end gap-3">
        <div className="w-56"><Field label="搜索（动作/操作人/对象）" value={q} onChange={(v) => { setQ(v); setPage(1); }} /></div>
        <div className="w-52">
          <SelectField label="对象类型" value={entity} onChange={(v) => { setEntity(v); setPage(1); }}
            options={[
              { value: "", label: "全部" },
              { value: "platforms", label: "平台" },
              { value: "fun_sites", label: "趣站" },
              { value: "articles", label: "文章" },
              { value: "ad_slots", label: "广告位" },
              { value: "ad_creatives", label: "素材" },
              { value: "ad_campaigns", label: "广告活动" },
              { value: "communities", label: "社区" },
              { value: "admin_users", label: "管理员" },
              { value: "system_settings", label: "系统设置" },
            ]} />
        </div>
      </div>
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
        ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无审计日志记录。</p>}
      </Section>
      {logs ? <Pager page={logs.page} pages={logs.pages} total={logs.total} onPage={setPage} /> : null}
    </div>
  );
}
