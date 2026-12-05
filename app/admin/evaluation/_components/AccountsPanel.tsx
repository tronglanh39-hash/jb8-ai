/**
 * 官方账号管理面板：账号列表（模块/品牌/渠道/状态筛选）+ 新建/编辑/删除
 * + 批量导入 accounts.json（先 dryRun 看统计，确认后再导入；重复
 * (slug, channel, handle) 时更新，不报错）。账号开关变更即写审计。
 * v1 导入数据填充的 349 条 accounts.json；赌场 15 家后续以补充批次
 * v1.1 再导（同一接口，upsert 幂等）。删除账号不删历史动态
 * （account_id 保留，只断关联展示）。
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, Btn, Err, Ok, Field, SelectField, Check, Pager, SearchInput, useErr } from "../../client";
import { StatusPill, Table } from "../../ui";
import type { AccountRow } from "./types";
import { UPDATE_CHANNELS, UPDATE_MODULES } from "./types";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface PageData {
  items: AccountRow[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

interface ImportStats {
  accounts: number;
  inserted: number;
  updated: number;
  duplicateInDoc: number;
  warnings: string[];
}



export function AccountsPanel({ onChanged }: { onChanged: () => void }) {
  const t = getAdminDict(resolveAdminLocale()).evaluation;
  const [moduleFilter, setModuleFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<AccountRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [editing, setEditing] = useState<AccountRow | "new" | null>(null);
  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();

  // 表单 state。
  const [fSlug, setFSlug] = useState("");
  const [fModule, setFModule] = useState("betting");
  const [fChannel, setFChannel] = useState("x");
  const [fHandle, setFHandle] = useState("");
  const [fUrl, setFUrl] = useState("");
  const [fDisplayName, setFDisplayName] = useState("");
  const [fIsOfficial, setFIsOfficial] = useState(true);
  const [fAutoPublish, setFAutoPublish] = useState(true);
  const [fStatus, setFStatus] = useState("active");

  // 批量导入 state。
  const [doc, setDoc] = useState<Record<string, unknown> | null>(null);
  const [fileName, setFileName] = useState("");
  const [summary, setSummary] = useState<ImportStats | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ page: String(page), limit: "20" });
    if (moduleFilter) qs.set("module", moduleFilter);
    if (brandFilter.trim()) qs.set("brand", brandFilter.trim());
    if (channelFilter) qs.set("channel", channelFilter);
    if (statusFilter) qs.set("status", statusFilter);
    const d = await api<PageData>(`/api/admin/evaluation/accounts?${qs}`);
    setItems(d.items);
    setTotal(d.total);
    setPages(d.pages);
  }, [page, moduleFilter, brandFilter, channelFilter, statusFilter]);

  useEffect(() => {
    run(load);
  }, [run, load]);

  const openCreate = () => {
    setFSlug("");
    setFModule("betting");
    setFChannel("x");
    setFHandle("");
    setFUrl("");
    setFDisplayName("");
    setFIsOfficial(true);
    setFAutoPublish(true);
    setFStatus("active");
    setEditing("new");
  };

  const openEdit = (row: AccountRow) => {
    setFSlug(row.platformSlug);
    setFModule(row.module);
    setFChannel(row.channel);
    setFHandle(row.handle);
    setFUrl(row.url);
    setFDisplayName(row.displayName ?? "");
    setFIsOfficial(row.isOfficial === 1);
    setFAutoPublish(row.autoPublish === 1);
    setFStatus(row.status);
    setEditing(row);
  };

  const saveForm = async () => {
    const payload: Record<string, unknown> = {
      channel: fChannel,
      handle: fHandle.trim(),
      url: fUrl.trim(),
      displayName: fDisplayName.trim() || null,
      isOfficial: fIsOfficial,
      autoPublish: fAutoPublish,
      status: fStatus,
    };
    await run(async () => {
      if (editing === "new") {
        const r = await api<{ id: number; warnings: string[] }>("/api/admin/evaluation/accounts", {
          method: "POST",
          body: JSON.stringify({ ...payload, platformSlug: fSlug.trim(), module: fModule }),
        });
        setOkMsg(t.accounts.created(r.id) + (r.warnings.length > 0 ? t.accounts.warningsNote(r.warnings.join(t.accounts.warningsSep)) : ""));
      } else if (editing) {
        const r = await api<{ changed: number; warnings: string[] }>(`/api/admin/evaluation/accounts/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setOkMsg(t.accounts.saved(r.changed) + (r.warnings.length > 0 ? t.accounts.warningsNote(r.warnings.join(t.accounts.warningsSep)) : ""));
      }
      setEditing(null);
      await load();
      onChanged();
    });
  };

  const remove = async (row: AccountRow) => {
    if (!window.confirm(t.accounts.confirmDelete(row.platformSlug, t.channelLabels[row.channel] ?? row.channel, row.handle))) return;
    await run(async () => {
      await api(`/api/admin/evaluation/accounts/${row.id}`, { method: "DELETE" });
      setOkMsg(t.accounts.deleted);
      await load();
      onChanged();
    });
  };

  const loadFile = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    try {
      setDoc(JSON.parse(text) as Record<string, unknown>);
      setFileName(f.name);
      setSummary(null);
      setOkMsg("");
    } catch {
      setDoc(null);
      setFileName(f.name);
      setSummary(null);
    }
  };

  const dryRun = async () => {
    if (!doc) return;
    await run(async () => {
      const r = await api<ImportStats>("/api/admin/evaluation/accounts/import", {
        method: "POST",
        body: JSON.stringify({ doc, dryRun: true }),
      });
      setSummary(r);
      setOkMsg(t.validated);
    });
  };

  const commit = async () => {
    if (!doc) return;
    await run(async () => {
      const r = await api<ImportStats>("/api/admin/evaluation/accounts/import", {
        method: "POST",
        body: JSON.stringify({ doc }),
      });
      setSummary(r);
      setOkMsg(t.accounts.importDone(r.accounts, r.inserted, r.updated));
      await load();
      onChanged();
    });
  };

  return (
    <div>
      <Err text={err} />
      <Ok text={okMsg} />

      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          label=""
          value={moduleFilter}
          onChange={(v) => { setModuleFilter(v); setPage(1); }}
          options={[{ value: "", label: t.allModules }, ...UPDATE_MODULES.map((m) => ({ value: m.value, label: t.moduleLabels[m.value] ?? m.label }))]}
        />
        <div className="min-w-44">
          <SearchInput
            value={brandFilter}
            onChange={(v) => { setBrandFilter(v); setPage(1); }}
            placeholder={t.brandSlugPlaceholder}
          />
        </div>
        <SelectField
          label=""
          value={channelFilter}
          onChange={(v) => { setChannelFilter(v); setPage(1); }}
          options={[{ value: "", label: t.allChannels }, ...UPDATE_CHANNELS.map((c) => ({ value: c.value, label: t.channelLabels[c.value] ?? c.label }))]}
        />
        <SelectField
          label=""
          value={statusFilter}
          onChange={(v) => { setStatusFilter(v); setPage(1); }}
          options={[
            { value: "", label: t.allStatuses },
            { value: "active", label: t.statusLabels.active },
            { value: "paused", label: t.statusLabels.paused },
          ]}
        />
        <Btn kind="primary" onClick={openCreate}>
          {t.accounts.newAccount}
        </Btn>
      </div>

      {editing ? (
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h4 className="text-sm font-semibold text-white">
            {editing === "new" ? t.accounts.newAccountForm : t.accounts.editAccount(editing.id, editing.platformSlug, editing.module)}
          </h4>
          {editing === "new" ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label={t.brandSlugLabel} value={fSlug} onChange={setFSlug} placeholder={t.slugPlaceholder} required />
              <SelectField label={t.moduleLabel} value={fModule} onChange={setFModule} options={UPDATE_MODULES.map((m) => ({ value: m.value, label: t.moduleLabels[m.value] ?? m.label }))} />
            </div>
          ) : (
            <p className="mt-2 text-xs text-zinc-500">
              {t.accounts.editNote}
            </p>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <SelectField label={t.channelLabel} value={fChannel} onChange={setFChannel} options={UPDATE_CHANNELS.map((c) => ({ value: c.value, label: t.channelLabels[c.value] ?? c.label }))} />
            <Field label={t.accounts.handleLabel} value={fHandle} onChange={setFHandle} required />
            <Field label={t.accounts.urlLabel} value={fUrl} onChange={setFUrl} required placeholder="https://…" />
            <Field label={t.accounts.displayNameLabel} value={fDisplayName} onChange={setFDisplayName} />
            <SelectField
              label={t.statusLabel}
              value={fStatus}
              onChange={setFStatus}
              options={[
                { value: "active", label: t.statusLabels.active },
                { value: "paused", label: t.statusLabels.paused },
              ]}
            />
            <div className="flex flex-wrap items-center gap-4 pt-6">
              <Check label={t.accounts.verifiedOfficial} checked={fIsOfficial} onChange={setFIsOfficial} />
              <Check label={t.accounts.autoPublish} checked={fAutoPublish} onChange={setFAutoPublish} />
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Btn kind="primary" onClick={saveForm} disabled={!fHandle.trim() || !fUrl.trim() || (editing === "new" && !fSlug.trim())}>
              {t.save}
            </Btn>
            <Btn kind="ghost" onClick={() => setEditing(null)}>
              {t.cancel}
            </Btn>
          </div>
        </div>
      ) : null}

      <div className="mt-4">
        <Table
          headers={t.accounts.tableHeaders}
          rows={items.map((row) => [
            row.platformSlug,
            t.channelLabels[row.channel] ?? row.channel,
            <span key="h">
              <a href={row.url} target="_blank" rel="noopener noreferrer" className="text-zinc-100 underline decoration-zinc-600 underline-offset-2 hover:text-white">
                {row.handle}
              </a>
              {row.displayName ? <span className="block text-xs text-zinc-500">{row.displayName}</span> : null}
            </span>,
            row.isOfficial === 1 ? t.accounts.yes : t.accounts.no,
            row.autoPublish === 1 ? t.accounts.on : t.accounts.off,
            <StatusPill key="s" text={row.status === "active" ? t.statusLabels.active : t.statusLabels.paused} />,
            <span key="a" className="flex flex-wrap gap-1">
              <Btn kind="ghost" onClick={() => openEdit(row)}>{t.edit}</Btn>
              <Btn kind="ghost" onClick={() => remove(row)}>{t.del}</Btn>
            </span>,
          ])}
        />
        <Pager page={page} pages={pages} total={total} onPage={setPage} />
      </div>

      <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <h4 className="text-sm font-semibold text-white">{t.accounts.importTitle}</h4>
        <p className="mt-1 text-xs text-zinc-500">
          {t.accounts.importDesc}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input
            ref={inputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => loadFile(e.target.files?.[0])}
          />
          <Btn kind="subtle" onClick={() => inputRef.current?.click()}>
            {t.accounts.chooseAccounts}
          </Btn>
          <span className="text-sm text-zinc-400">{fileName || t.noFileChosen}</span>
          <Btn kind="subtle" disabled={!doc} onClick={dryRun}>
            {t.validateDryRun}
          </Btn>
          <Btn kind="primary" disabled={!doc || !summary} onClick={commit}>
            {t.confirmImport}
          </Btn>
        </div>
        {summary ? (
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            {[
              [t.accounts.statAccounts, String(summary.accounts)],
              [t.accounts.statInserted, String(summary.inserted)],
              [t.accounts.statUpdated, String(summary.updated)],
              [t.accounts.statDupInDoc, String(summary.duplicateInDoc)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                <dt className="text-xs text-zinc-500">{k}</dt>
                <dd className="text-base font-semibold text-white">{v}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {summary && summary.warnings.length > 0 ? (
          <ul className="mt-3 space-y-1 text-xs text-amber-300">
            {summary.warnings.map((w, i) => (
              <li key={i}>{t.accounts.warningsItem(w)}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
