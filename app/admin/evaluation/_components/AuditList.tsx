/**
 * 审计日志：evaluation_audit 最新在前，可按品牌过滤，分页。
 */
"use client";

import { useEffect, useState } from "react";
import { api, Err, Pager, useErr } from "../../client";
import { Table } from "../../ui";

interface AuditRow {
  id: number;
  platformSlug: string | null;
  module: string;
  action: string;
  fieldName: string | null;
  oldValue: string | null;
  newValue: string | null;
  operator: string;
  createdAt: string;
}

const ACTION_LABEL: Record<string, string> = {
  import: "导入",
  publish: "发布",
  unpublish: "下架",
  score_update: "改分",
  meta_update: "改资料",
  weights_update: "改权重",
  countries_update: "改国家",
};

export function AuditList({ refreshKey, slug }: { refreshKey: number; slug?: string }) {
  const [items, setItems] = useState<AuditRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const { err, run } = useErr();
  const limit = 20;

  useEffect(() => {
    run(async () => {
      const qs = new URLSearchParams({ limit: String(limit), page: String(page) });
      if (slug) qs.set("slug", slug);
      const d = await api<{ items: AuditRow[]; total: number }>(`/api/admin/evaluation/audit?${qs}`);
      setItems(d.items);
      setTotal(d.total);
    });
  }, [run, page, refreshKey, slug]);

  return (
    <div>
      <Err text={err} />
      <Table
        headers={["时间", "品牌", "模块", "动作", "字段", "操作人"]}
        rows={items.map((r) => [
          r.createdAt.slice(0, 19).replace("T", " "),
          r.platformSlug ?? "—",
          r.module,
          ACTION_LABEL[r.action] ?? r.action,
          r.fieldName ?? "—",
          r.operator,
        ])}
      />
      <Pager page={page} pages={Math.max(1, Math.ceil(total / limit))} total={total} onPage={setPage} />
    </div>
  );
}
