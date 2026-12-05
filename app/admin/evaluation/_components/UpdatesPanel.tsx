/**
 * 最新动态管理面板：动态列表（状态/模块/品牌/渠道/类型筛选）+ 手工新建/编辑
 * + 批量导入（先 dryRun 看统计，确认后再导入；已核实条目导入即发布，
 * 未核实条目入草稿、永不自动发布；类型与账号设置不再做门控）。每行操作：编辑 / 发布 / 下架 /
 * 置顶 / 删除（删除逐项确认）。改动全部写审计（父页审计日志区刷新）。
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, Btn, Err, Ok, Field, Area, SelectField, Check, Pager, SearchInput, useErr } from "../../client";
import { StatusPill, Table } from "../../ui";
import type { UpdateRow } from "./types";
import { UPDATE_CHANNELS, UPDATE_KINDS, UPDATE_MODULES } from "./types";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface PageData {
  items: UpdateRow[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

interface ImportStats {
  batch: string;
  items: number;
  publishable: number;
  drafts: number;
  skippedDuplicate: number;
}



function toLocalInput(iso: string): string {
  return iso.slice(0, 16);
}

export function UpdatesPanel({ onChanged }: { onChanged: () => void }) {
  const t = getAdminDict(resolveAdminLocale()).evaluation;
  const [statusFilter, setStatusFilter] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<UpdateRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [editing, setEditing] = useState<UpdateRow | "new" | null>(null);
  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();

  // 表单 state（新建与编辑共用）。
  const [fSlug, setFSlug] = useState("");
  const [fModule, setFModule] = useState("betting");
  const [fTitle, setFTitle] = useState("");
  const [fSummary, setFSummary] = useState("");
  const [fUrl, setFUrl] = useState("");
  const [fMediaUrl, setFMediaUrl] = useState("");
  const [fChannel, setFChannel] = useState("x");
  const [fKind, setFKind] = useState("official");
  const [fPublishedAt, setFPublishedAt] = useState("");
  const [fSortOrder, setFSortOrder] = useState("0");
  const [fIsPinned, setFIsPinned] = useState(false);
  const [fVerified, setFVerified] = useState(false);

  // 批量导入 state。
  const [doc, setDoc] = useState<Record<string, unknown> | null>(null);
  const [fileName, setFileName] = useState("");
  const [summary, setSummary] = useState<ImportStats | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ page: String(page), limit: "20" });
    if (statusFilter) qs.set("status", statusFilter);
    if (moduleFilter) qs.set("module", moduleFilter);
    if (brandFilter.trim()) qs.set("brand", brandFilter.trim());
    if (channelFilter) qs.set("channel", channelFilter);
    if (kindFilter) qs.set("kind", kindFilter);
    const d = await api<PageData>(`/api/admin/evaluation/updates?${qs}`);
    setItems(d.items);
    setTotal(d.total);
    setPages(d.pages);
  }, [page, statusFilter, moduleFilter, brandFilter, channelFilter, kindFilter]);

  useEffect(() => {
    run(load);
  }, [run, load]);

  const openCreate = () => {
    setFSlug("");
    setFModule("betting");
    setFTitle("");
    setFSummary("");
    setFUrl("");
    setFMediaUrl("");
    setFChannel("x");
    setFKind("official");
    setFPublishedAt("");
    setFSortOrder("0");
    setFIsPinned(false);
    setFVerified(false);
    setEditing("new");
  };

  const openEdit = (row: UpdateRow) => {
    setFTitle(row.title);
    setFSummary(row.summary ?? "");
    setFUrl(row.url);
    setFMediaUrl(row.mediaUrl ?? "");
    setFChannel(row.channel);
    setFKind(row.kind);
    setFPublishedAt(toLocalInput(row.publishedAt));
    setFSortOrder(String(row.sortOrder));
    setFIsPinned(row.isPinned === 1);
    setFVerified(row.verified === 1);
    setEditing(row);
  };

  const saveForm = async () => {
    const payload: Record<string, unknown> = {
      title: fTitle.trim(),
      summary: fSummary.trim() || null,
      url: fUrl.trim(),
      mediaUrl: fMediaUrl.trim() || null,
      channel: fChannel,
      kind: fKind,
      publishedAt: fPublishedAt ? new Date(fPublishedAt).toISOString() : "",
      sortOrder: Number(fSortOrder) || 0,
    };
    await run(async () => {
      if (editing === "new") {
        const r = await api<{ id: number }>("/api/admin/evaluation/updates", {
          method: "POST",
          body: JSON.stringify({
            ...payload,
            platformSlug: fSlug.trim(),
            module: fModule,
            isPinned: fIsPinned,
            verified: fVerified,
          }),
        });
        setOkMsg(t.updates.createdDraft(r.id));
      } else if (editing) {
        await api(`/api/admin/evaluation/updates/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setOkMsg(t.updates.savedAudit);
      }
      setEditing(null);
      await load();
      onChanged();
    });
  };

  const act = async (id: number, kind: "publish" | "unpublish" | "pin" | "delete") => {
    if (kind === "delete" && !window.confirm(t.updates.confirmDelete)) return;
    await run(async () => {
      if (kind === "delete") {
        await api(`/api/admin/evaluation/updates/${id}`, { method: "DELETE" });
        setOkMsg(t.updates.deleted);
      } else {
        const r = await api<{ status?: string; isPinned?: boolean }>(
          `/api/admin/evaluation/updates/${id}/${kind}`,
          { method: "POST", body: JSON.stringify({}) },
        );
        setOkMsg(
          kind === "publish"
            ? t.updates.publishedNext
            : kind === "unpublish"
              ? t.updates.unpublishedHidden
              : r.isPinned
                ? t.updates.pinnedMsg
                : t.updates.unpinnedMsg,
        );
      }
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
      const r = await api<ImportStats>("/api/admin/evaluation/updates/import", {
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
      const r = await api<ImportStats>("/api/admin/evaluation/updates/import", {
        method: "POST",
        body: JSON.stringify({ doc }),
      });
      setSummary(r);
      setOkMsg(t.updates.importDone(r.items, r.publishable, r.drafts, r.skippedDuplicate));
      await load();
      onChanged();
    });
  };

  return (
    <div>
      <Err text={err} />
      <Ok text={okMsg} />

      {/* 筛选 + 新建 */}
      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          label=""
          value={statusFilter}
          onChange={(v) => { setStatusFilter(v); setPage(1); }}
          options={[
            { value: "", label: t.allStatuses },
            { value: "draft", label: t.statusLabels.draft },
            { value: "published", label: t.statusLabels.published },
            { value: "archived", label: t.statusLabels.archived },
          ]}
        />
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
          value={kindFilter}
          onChange={(v) => { setKindFilter(v); setPage(1); }}
          options={[{ value: "", label: t.updates.allTypes }, ...UPDATE_KINDS.map((k) => ({ value: k.value, label: t.kindLabels[k.value] ?? k.label }))]}
        />
        <Btn kind="primary" onClick={openCreate}>
          {t.updates.newUpdate}
        </Btn>
      </div>

      {/* 新建/编辑表单 */}
      {editing ? (
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h4 className="text-sm font-semibold text-white">
            {editing === "new" ? t.updates.newUpdateForm : t.updates.editUpdate(editing.id, editing.platformSlug)}
          </h4>
          {editing === "new" ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label={t.brandSlugLabel} value={fSlug} onChange={setFSlug} placeholder={t.slugPlaceholder} required />
              <SelectField label={t.moduleLabel} value={fModule} onChange={setFModule} options={UPDATE_MODULES.map((m) => ({ value: m.value, label: t.moduleLabels[m.value] ?? m.label }))} />
            </div>
          ) : (
            <p className="mt-2 text-xs text-zinc-500">
              {t.updates.editMeta(editing.platformSlug, editing.module, editing.verified === 1 ? t.updates.verified : t.updates.unverified, editing.sourceBatch ?? t.updates.manual)}
            </p>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label={t.updates.titleLabel} value={fTitle} onChange={setFTitle} required />
            <Field label={t.updates.urlLabel} value={fUrl} onChange={setFUrl} required placeholder="https://…" />
            <div className="sm:col-span-2">
              <Area label={t.updates.summaryLabel} value={fSummary} onChange={setFSummary} rows={2} />
            </div>
            <Field label={t.updates.mediaUrlLabel} value={fMediaUrl} onChange={setFMediaUrl} placeholder="https://…" />
            <Field label={t.updates.publishedAtLabel} value={fPublishedAt} onChange={setFPublishedAt} type="datetime-local" required />
            <SelectField label={t.channelLabel} value={fChannel} onChange={setFChannel} options={UPDATE_CHANNELS.map((c) => ({ value: c.value, label: t.channelLabels[c.value] ?? c.label }))} />
            <SelectField label={t.updates.kindLabel} value={fKind} onChange={setFKind} options={UPDATE_KINDS.map((k) => ({ value: k.value, label: t.kindLabels[k.value] ?? k.label }))} />
            <Field label={t.updates.sortOrderLabel} value={fSortOrder} onChange={setFSortOrder} type="number" />
            <div className="flex flex-wrap items-center gap-4 pt-6">
              {editing === "new" ? (
                <>
                  <Check label={t.updates.pinLabel} checked={fIsPinned} onChange={setFIsPinned} />
                  <Check label={t.updates.verifiedLabel} checked={fVerified} onChange={setFVerified} />
                </>
              ) : null}
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Btn kind="primary" onClick={saveForm} disabled={!fTitle.trim() || !fUrl.trim() || !fPublishedAt}>
              {t.save}
            </Btn>
            <Btn kind="ghost" onClick={() => setEditing(null)}>
              {t.cancel}
            </Btn>
          </div>
        </div>
      ) : null}

      {/* 列表 */}
      <div className="mt-4">
        <Table
          headers={t.updates.tableHeaders}
          rows={items.map((row) => [
            <span key="t">
              <a href={row.url} target="_blank" rel="noopener noreferrer" className="text-zinc-100 underline decoration-zinc-600 underline-offset-2 hover:text-white">
                {row.title}
              </a>
              <span className="block text-xs text-zinc-500">
                {row.accountHandle ? `${row.accountHandle} · ` : ""}
                {row.sourceBatch ? t.updates.batchPrefix(row.sourceBatch) : t.updates.manualPrefix}
                {row.verified === 1 ? t.updates.verified : t.updates.unverified}
              </span>
            </span>,
            row.platformSlug,
            t.channelLabels[row.channel] ?? row.channel,
            t.kindLabels[row.kind] ?? row.kind,
            row.publishedAt.slice(0, 16).replace("T", " "),
            <StatusPill key="s" text={t.statusLabels[row.status] ?? row.status} />,
            row.isPinned === 1 ? <StatusPill key="p" text={t.updates.pinnedPill} tone="gold" /> : "—",
            <span key="a" className="flex flex-wrap gap-1">
              <Btn kind="ghost" onClick={() => openEdit(row)}>{t.edit}</Btn>
              {row.status !== "published" ? (
                <Btn kind="ghost" onClick={() => act(row.id, "publish")}>{t.publish}</Btn>
              ) : (
                <Btn kind="ghost" onClick={() => act(row.id, "unpublish")}>{t.unpublish}</Btn>
              )}
              <Btn kind="ghost" onClick={() => act(row.id, "pin")}>
                {row.isPinned === 1 ? t.updates.unpinBtn : t.updates.pinBtn}
              </Btn>
              <Btn kind="ghost" onClick={() => act(row.id, "delete")}>{t.del}</Btn>
            </span>,
          ])}
        />
        <Pager page={page} pages={pages} total={total} onPage={setPage} />
      </div>

      {/* 批量导入 */}
      <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <h4 className="text-sm font-semibold text-white">{t.updates.importTitle}</h4>
        <p className="mt-1 text-xs text-zinc-500">
          {t.updates.importDesc}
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
            {t.updates.chooseBatch}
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
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
            {[
              [t.updates.statBatch, summary.batch],
              [t.updates.statItems, String(summary.items)],
              [t.updates.statPublishable, String(summary.publishable)],
              [t.updates.statDrafts, String(summary.drafts)],
              [t.updates.statSkipped, String(summary.skippedDuplicate)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                <dt className="text-xs text-zinc-500">{k}</dt>
                <dd className="text-base font-semibold text-white">{v}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </div>
  );
}
