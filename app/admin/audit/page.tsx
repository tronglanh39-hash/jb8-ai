"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Pager, SelectField, useErr, type PageData } from "../client";
import { PageHead, Section, Table, EmptyState, ErrorState } from "../ui";
import { ROLE_MATRIX_MODULES, codeMatrix, type AdminRole } from "@/lib/role-permissions";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface Log {
  id: string; actor_email: string; action: string; entity: string; entity_id: string;
  before_json: string; after_json: string; ip: string; created_at: string;
}

type Matrix = Record<string, Record<string, { read: boolean; write: boolean }>>;

/** 角色权限矩阵：读 GET /api/admin/role-permissions 实时数据（D1 表，迁移 068）；取不到时回退代码矩阵。 */
export default function AdminAuditPage() {
  const t = getAdminDict(resolveAdminLocale()).audit;
  const roles = getAdminDict(resolveAdminLocale()).roles;
  const [logs, setLogs] = useState<PageData<Log> | null>(null);
  const [matrix, setMatrix] = useState<Matrix | null>(null);
  const [matrixSource, setMatrixSource] = useState<"db" | "code">("code");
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
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [page, q, entity, t.loadFailed]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  // 矩阵只在挂载时取一次（不随日志分页/筛选重取）。
  useEffect(() => {
    let alive = true;
    api<{ matrix: Matrix; source: "db" | "code" }>("/api/admin/role-permissions")
      .then((d) => {
        if (!alive) return;
        setMatrix(d.matrix);
        setMatrixSource(d.source);
      })
      .catch(() => {
        if (!alive) return;
        setMatrix(codeMatrix());
        setMatrixSource("code");
      });
    return () => {
      alive = false;
    };
  }, []);

  /** 矩阵一行 → 展示文案（与 lib/role-permissions.ts describeMatrixRow 同格式，文案走词典；共享文件不动）。 */
  const describeRow = (row: Record<string, { read: boolean; write: boolean }>): string => {
    const parts: string[] = [];
    for (const mod of ROLE_MATRIX_MODULES) {
      const cell = row[mod];
      if (!cell || (!cell.read && !cell.write)) continue;
      const label = t.moduleLabels[mod] ?? mod;
      parts.push(t.matrixRowPart(label, cell.write ? t.readWrite : t.readOnly));
    }
    return parts.join(t.listSeparator) || t.noPermission;
  };

  const roleRows: Array<[AdminRole, string]> = (Object.keys(roles) as AdminRole[]).map((r) => [
    r,
    describeRow((matrix ?? codeMatrix())[r] ?? {}),
  ]);

  return (
    <div>
      <PageHead title={t.title} intro={t.intro} />
      <Err text={err} />
      <Section
        title={t.matrixTitle}
        desc={t.matrixDesc(matrixSource === "db" ? t.matrixSourceDb : t.matrixSourceCode)}
        actions={
          <Link href="/admin/roles">
            <Btn kind="subtle">{t.editRoles}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></Btn>
          </Link>
        }
      >
        <Table
          headers={[t.colRole, t.colScope]}
          rows={roleRows.map(([r, p]) => [t.roleCell(roles[r] ?? r, r), p])}
        />
      </Section>
      <div className="mt-8 flex flex-wrap items-end gap-3">
        <div className="w-56"><Field label={t.searchLabel} value={q} onChange={(v) => { setQ(v); setPage(1); }} /></div>
        <div className="w-52">
          <SelectField label={t.entityLabel} value={entity} onChange={(v) => { setEntity(v); setPage(1); }}
            options={[
              { value: "", label: t.allEntities },
              ...Object.entries(t.entityLabels).map(([value, label]) => ({ value, label })),
            ]} />
        </div>
      </div>
      {loading ? (
        <Section title={t.logsTitlePlain}>
          <Table headers={[t.colTime, t.colActor, t.colAction, t.colEntity, t.colDetail]} rows={[]} loading />
        </Section>
      ) : loadErr ? (
        <div className="mt-6"><ErrorState text={loadErr} onRetry={() => void load()} /></div>
      ) : (
      <Section title={t.logsTitle(logs?.total ?? 0)}>
        {logs && logs.items.length > 0 ? (
          <Table
            headers={[t.colTime, t.colActor, t.colAction, t.colEntity, t.colDetail]}
            rows={logs.items.map((l) => [
              l.created_at.slice(0, 19).replace("T", " "),
              l.actor_email, l.action, `${l.entity} / ${l.entity_id}`,
              <details key="d" className="text-xs text-zinc-400">
                <summary className="cursor-pointer text-sky-400">{t.viewBeforeAfter}</summary>
                <pre className="mt-2 max-w-xl overflow-x-auto whitespace-pre-wrap">{t.beforePrefix}{l.before_json}{"\n"}{t.afterPrefix}{l.after_json}</pre>
              </details>,
            ])}
          />
        ) : <EmptyState title={t.emptyTitle} desc={t.emptyDesc} />}
      </Section>
      )}
      {logs ? <Pager page={logs.page} pages={logs.pages} total={logs.total} onPage={setPage} /> : null}
    </div>
  );
}
