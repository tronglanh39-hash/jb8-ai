"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, Btn, Err, useDirtyGuard, useErr } from "../client";
import { EmptyState, ErrorState, PageHead, Section, Table } from "../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

type Cell = { read: boolean; write: boolean };
type Matrix = Record<string, Record<string, Cell>>;

interface MatrixPayload {
  roles: string[];
  modules: string[];
  roleLabels: Record<string, string>;
  moduleLabels: Record<string, string>;
  matrix: Matrix;
  source: "db" | "code";
}

/** 角色权限矩阵编辑页：5 角色 × 12 模块 × 读/写；仅 super_admin 可改。 */
export default function AdminRolesPage() {
  const [data, setData] = useState<MatrixPayload | null>(null);
  const [draft, setDraft] = useState<Matrix | null>(null);
  const [meRole, setMeRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const { err, run } = useErr();

  const adminLocale = resolveAdminLocale();
  const t = getAdminDict(adminLocale).rolesPage;
  const dirty = useMemo(
    () => data !== null && draft !== null && JSON.stringify(draft) !== JSON.stringify(data.matrix),
    [data, draft],
  );
  const { guard, discardDialog } = useDirtyGuard(dirty);
  const canEdit = meRole === "super_admin";

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    setSavedMsg("");
    try {
      const [m, me] = await Promise.all([
        api<MatrixPayload>("/api/admin/role-permissions"),
        api<{ user: { role: string } }>("/api/admin/auth/me"),
      ]);
      setData(m);
      setDraft(structuredClone(m.matrix));
      setMeRole(me.user.role);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFail);
    } finally {
      setLoading(false);
    }
  }, [t.loadFail]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  const toggle = (role: string, mod: string, key: "read" | "write") => {
    if (!canEdit || role === "super_admin" || !draft) return;
    setDraft((prev) => {
      if (!prev) return prev;
      const next = structuredClone(prev);
      const cell = next[role][mod];
      if (key === "write") {
        cell.write = !cell.write;
        if (cell.write) cell.read = true;
      } else {
        cell.read = !cell.read;
        if (!cell.read) cell.write = false;
      }
      return next;
    });
    setSavedMsg("");
  };

  const save = async () => {
    if (!draft || !canEdit) return;
    setSaving(true);
    const r = await run(async () => {
      const saved = await api<MatrixPayload>("/api/admin/role-permissions", {
        method: "PUT",
        body: JSON.stringify({ matrix: draft }),
      });
      setData((prev) => (prev ? { ...prev, matrix: saved.matrix, source: saved.source } : prev));
      setDraft(structuredClone(saved.matrix));
      setSavedMsg(t.saved);
    });
    setSaving(false);
    void r;
  };

  const roleName = (role: string) =>
    adminLocale === "zh"
      ? `${data?.roleLabels[role] ?? t.roleLabels[role] ?? role}（${role}）`
      : `${t.roleLabels[role] ?? role} (${role})`;
  const moduleName = (mod: string) =>
    adminLocale === "zh" ? (data?.moduleLabels[mod] ?? t.moduleLabels[mod] ?? mod) : (t.moduleLabels[mod] ?? mod);

  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
      />
      <Err text={err} />
      {discardDialog}
      {loading ? (
        <Section title={t.title}>
          <Table headers={[t.module]} rows={[]} loading />
        </Section>
      ) : loadErr || !data || !draft ? (
        <div className="mt-6">
          <ErrorState text={loadErr || t.loadFail} onRetry={() => void load()} />
        </div>
      ) : (
        <>
          <Section
            title={t.title}
            desc={`${data.source === "db" ? t.sourceDb : t.sourceCode} ${canEdit ? "" : t.readonly(meRole)}`}
          >
            {data.matrix && data.roles.length > 0 ? (
              <Table
                headers={[t.module, ...data.roles.map(roleName)]}
                rows={data.modules.map((mod) => [
                  <span key="m" className="font-medium text-zinc-100">
                    {moduleName(mod)}
                    <span className="ml-2 text-xs text-zinc-500">{mod}</span>
                  </span>,
                  ...data.roles.map((role) => {
                    const cell = draft[role]?.[mod] ?? { read: false, write: false };
                    const locked = role === "super_admin" || !canEdit;
                    return (
                      <span key={`${role}-${mod}`} className="inline-flex items-center gap-4">
                        <label className="inline-flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[#7C5CFF]"
                            checked={cell.read}
                            disabled={locked}
                            onChange={() => toggle(role, mod, "read")}
                            aria-label={`${roleName(role)} ${moduleName(mod)} ${t.read}`}
                          />
                          {t.read}
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[#7C5CFF]"
                            checked={cell.write}
                            disabled={locked}
                            onChange={() => toggle(role, mod, "write")}
                            aria-label={`${roleName(role)} ${moduleName(mod)} ${t.write}`}
                          />
                          {t.write}
                        </label>
                      </span>
                    );
                  }),
                ])}
              />
            ) : (
              <EmptyState title={t.empty} desc="" />
            )}
            <p className="mt-3 text-xs text-zinc-500">{t.locked}</p>
          </Section>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Btn kind="primary" disabled={!canEdit || !dirty || saving} onClick={() => void save()}>
              {saving ? t.saving : t.save}
            </Btn>
            <Btn kind="ghost" disabled={!dirty || saving} onClick={() => guard(() => { if (data) setDraft(structuredClone(data.matrix)); setSavedMsg(""); })}>
              {t.reset}
            </Btn>
            {savedMsg ? <span className="text-sm text-emerald-400">{savedMsg}</span> : null}
            {dirty && !savedMsg ? (
              <span className="text-sm text-amber-400">{t.unsavedChanges}</span>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
