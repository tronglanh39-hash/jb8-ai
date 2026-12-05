/**
 * 审计日志：evaluation_audit 最新在前，可按品牌过滤，分页。
 */
"use client";

import { useEffect, useState } from "react";
import { api, Err, Pager, useErr } from "../../client";
import { Table } from "../../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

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



export function AuditList({ refreshKey, slug }: { refreshKey: number; slug?: string }) {
  const t = getAdminDict(resolveAdminLocale()).evaluation;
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
        headers={t.audit.tableHeaders}
        rows={items.map((r) => [
          r.createdAt.slice(0, 19).replace("T", " "),
          r.platformSlug ?? "—",
          r.module,
          t.actionLabels[r.action] ?? r.action,
          r.fieldName ?? "—",
          r.operator,
        ])}
      />
      <Pager page={page} pages={Math.max(1, Math.ceil(total / limit))} total={total} onPage={setPage} />
    </div>
  );
}
