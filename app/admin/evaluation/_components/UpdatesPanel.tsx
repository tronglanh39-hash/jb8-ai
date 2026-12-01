/**
 * 最新动态管理面板：动态列表（状态/模块/品牌/渠道/类型筛选）+ 手工新建/编辑
 * + 批量导入（先 dryRun 看统计，确认后再导入；官方账号来稿按账号设置
 * 自动发布，热帖与未核实项入草稿）。每行操作：编辑 / 发布 / 下架 /
 * 置顶 / 删除（删除逐项确认）。改动全部写审计（父页审计日志区刷新）。
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, Btn, Err, Ok, Field, Area, SelectField, Check, Pager, SearchInput, useErr } from "../../client";
import { StatusPill, Table } from "../../ui";
import type { UpdateRow } from "./types";
import { UPDATE_CHANNELS, UPDATE_KINDS, UPDATE_MODULES } from "./types";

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

const STATUS_LABEL: Record<string, string> = {
  draft: "草稿",
  published: "已发布",
  archived: "已归档",
};

const CHANNEL_LABEL: Record<string, string> = Object.fromEntries(
  UPDATE_CHANNELS.map((c) => [c.value, c.label]),
);
const KIND_LABEL: Record<string, string> = Object.fromEntries(
  UPDATE_KINDS.map((k) => [k.value, k.label]),
);

function toLocalInput(iso: string): string {
  return iso.slice(0, 16);
}

export function UpdatesPanel({ onChanged }: { onChanged: () => void }) {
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
        setOkMsg(`动态已新建（草稿，id=${r.id}）。`);
      } else if (editing) {
        await api(`/api/admin/evaluation/updates/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setOkMsg("动态已保存（改动已记审计）。");
      }
      setEditing(null);
      await load();
      onChanged();
    });
  };

  const act = async (id: number, kind: "publish" | "unpublish" | "pin" | "delete") => {
    if (kind === "delete" && !window.confirm("确定删除这条动态吗？删除后前台立即不可见，且不可恢复。")) return;
    await run(async () => {
      if (kind === "delete") {
        await api(`/api/admin/evaluation/updates/${id}`, { method: "DELETE" });
        setOkMsg("动态已删除。");
      } else {
        const r = await api<{ status?: string; isPinned?: boolean }>(
          `/api/admin/evaluation/updates/${id}/${kind}`,
          { method: "POST", body: JSON.stringify({}) },
        );
        setOkMsg(
          kind === "publish"
            ? "动态已发布，前台下一请求即见。"
            : kind === "unpublish"
              ? "动态已下架回草稿，前台立即不可见。"
              : r.isPinned
                ? "已置顶（公开流首屏最多取前 3 条置顶）。"
                : "已取消置顶。",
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
      setOkMsg("校验通过：见下方统计，确认无误后再点“确认导入”。");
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
      setOkMsg(
        `导入完成：${r.items} 条（发布 ${r.publishable} / 草稿 ${r.drafts} / 跳过重复 ${r.skippedDuplicate}）。已发布内容前台下一请求即见。`,
      );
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
            { value: "", label: "全部状态" },
            { value: "draft", label: "草稿" },
            { value: "published", label: "已发布" },
            { value: "archived", label: "已归档" },
          ]}
        />
        <SelectField
          label=""
          value={moduleFilter}
          onChange={(v) => { setModuleFilter(v); setPage(1); }}
          options={[{ value: "", label: "全部模块" }, ...UPDATE_MODULES.map((m) => ({ value: m.value, label: m.label }))]}
        />
        <div className="min-w-44">
          <SearchInput
            value={brandFilter}
            onChange={(v) => { setBrandFilter(v); setPage(1); }}
            placeholder="品牌 slug（如 stake）"
          />
        </div>
        <SelectField
          label=""
          value={channelFilter}
          onChange={(v) => { setChannelFilter(v); setPage(1); }}
          options={[{ value: "", label: "全部渠道" }, ...UPDATE_CHANNELS.map((c) => ({ value: c.value, label: c.label }))]}
        />
        <SelectField
          label=""
          value={kindFilter}
          onChange={(v) => { setKindFilter(v); setPage(1); }}
          options={[{ value: "", label: "全部类型" }, ...UPDATE_KINDS.map((k) => ({ value: k.value, label: k.label }))]}
        />
        <Btn kind="primary" onClick={openCreate}>
          新建动态
        </Btn>
      </div>

      {/* 新建/编辑表单 */}
      {editing ? (
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h4 className="text-sm font-semibold text-white">
            {editing === "new" ? "新建动态（落库为草稿）" : `编辑动态 #${editing.id}（${editing.platformSlug}）`}
          </h4>
          {editing === "new" ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="品牌 slug（43 家注册品牌内）" value={fSlug} onChange={setFSlug} placeholder="如 stake" required />
              <SelectField label="模块" value={fModule} onChange={setFModule} options={[...UPDATE_MODULES]} />
            </div>
          ) : (
            <p className="mt-2 text-xs text-zinc-500">
              品牌 {editing.platformSlug} / {editing.module} / {editing.verified === 1 ? "已核实" : "未核实"} / 批次 {editing.sourceBatch ?? "手工"}。
              发布时间为原文时间，改动请留原因（见下方保存说明）。
            </p>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="标题" value={fTitle} onChange={setFTitle} required />
            <Field label="原文链接" value={fUrl} onChange={setFUrl} required placeholder="https://…" />
            <div className="sm:col-span-2">
              <Area label="摘要/摘录（原文摘录，不超过 200 字为宜）" value={fSummary} onChange={setFSummary} rows={2} />
            </div>
            <Field label="封面/缩略图 URL（可选）" value={fMediaUrl} onChange={setFMediaUrl} placeholder="https://…" />
            <Field label="发布时间（原文时间）" value={fPublishedAt} onChange={setFPublishedAt} type="datetime-local" required />
            <SelectField label="渠道" value={fChannel} onChange={setFChannel} options={[...UPDATE_CHANNELS]} />
            <SelectField label="类型" value={fKind} onChange={setFKind} options={[...UPDATE_KINDS]} />
            <Field label="排序值（同时间内越大越靠前）" value={fSortOrder} onChange={setFSortOrder} type="number" />
            <div className="flex flex-wrap items-center gap-4 pt-6">
              {editing === "new" ? (
                <>
                  <Check label="置顶" checked={fIsPinned} onChange={setFIsPinned} />
                  <Check label="已核实（未核实永不自动发布）" checked={fVerified} onChange={setFVerified} />
                </>
              ) : null}
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Btn kind="primary" onClick={saveForm} disabled={!fTitle.trim() || !fUrl.trim() || !fPublishedAt}>
              保存
            </Btn>
            <Btn kind="ghost" onClick={() => setEditing(null)}>
              取消
            </Btn>
          </div>
        </div>
      ) : null}

      {/* 列表 */}
      <div className="mt-4">
        <Table
          headers={["标题", "品牌", "渠道", "类型", "发布时间", "状态", "置顶", "操作"]}
          rows={items.map((row) => [
            <span key="t">
              <a href={row.url} target="_blank" rel="noopener noreferrer" className="text-zinc-100 underline decoration-zinc-600 underline-offset-2 hover:text-white">
                {row.title}
              </a>
              <span className="block text-xs text-zinc-500">
                {row.accountHandle ? `${row.accountHandle} · ` : ""}
                {row.sourceBatch ? `批次 ${row.sourceBatch} · ` : "手工 · "}
                {row.verified === 1 ? "已核实" : "未核实"}
              </span>
            </span>,
            row.platformSlug,
            CHANNEL_LABEL[row.channel] ?? row.channel,
            KIND_LABEL[row.kind] ?? row.kind,
            row.publishedAt.slice(0, 16).replace("T", " "),
            <StatusPill key="s" text={STATUS_LABEL[row.status] ?? row.status} />,
            row.isPinned === 1 ? <StatusPill key="p" text="置顶" tone="gold" /> : "—",
            <span key="a" className="flex flex-wrap gap-1">
              <Btn kind="ghost" onClick={() => openEdit(row)}>编辑</Btn>
              {row.status !== "published" ? (
                <Btn kind="ghost" onClick={() => act(row.id, "publish")}>发布</Btn>
              ) : (
                <Btn kind="ghost" onClick={() => act(row.id, "unpublish")}>下架</Btn>
              )}
              <Btn kind="ghost" onClick={() => act(row.id, "pin")}>
                {row.isPinned === 1 ? "取消置顶" : "置顶"}
              </Btn>
              <Btn kind="ghost" onClick={() => act(row.id, "delete")}>删除</Btn>
            </span>,
          ])}
        />
        <Pager page={page} pages={pages} total={total} onPage={setPage} />
      </div>

      {/* 批量导入 */}
      <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <h4 className="text-sm font-semibold text-white">批量导入动态批次</h4>
        <p className="mt-1 text-xs text-zinc-500">
          上传 §3.2 格式的批次 JSON（updates-YYYYMMDD-HH.json）。先校验（dryRun），确认统计无误后再确认导入；
          官方账号来稿按账号设置自动发布，热帖与未核实项入草稿；重复 URL 跳过不报错。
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
            选择批次 JSON
          </Btn>
          <span className="text-sm text-zinc-400">{fileName || "未选择文件"}</span>
          <Btn kind="subtle" disabled={!doc} onClick={dryRun}>
            校验（dryRun）
          </Btn>
          <Btn kind="primary" disabled={!doc || !summary} onClick={commit}>
            确认导入
          </Btn>
        </div>
        {summary ? (
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
            {[
              ["批次", summary.batch],
              ["条目", String(summary.items)],
              ["可发布", String(summary.publishable)],
              ["草稿", String(summary.drafts)],
              ["跳过重复", String(summary.skippedDuplicate)],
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
