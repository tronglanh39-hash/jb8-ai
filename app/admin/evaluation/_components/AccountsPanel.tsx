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

const CHANNEL_LABEL: Record<string, string> = Object.fromEntries(
  UPDATE_CHANNELS.map((c) => [c.value, c.label]),
);

export function AccountsPanel({ onChanged }: { onChanged: () => void }) {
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
        setOkMsg(`账号已新建（id=${r.id}）。${r.warnings.length > 0 ? `提醒：${r.warnings.join("；")}` : ""}`);
      } else if (editing) {
        const r = await api<{ changed: number; warnings: string[] }>(`/api/admin/evaluation/accounts/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setOkMsg(`账号已保存（改了 ${r.changed} 个字段）。${r.warnings.length > 0 ? `提醒：${r.warnings.join("；")}` : ""}`);
      }
      setEditing(null);
      await load();
      onChanged();
    });
  };

  const remove = async (row: AccountRow) => {
    if (!window.confirm(`确定删除账号 ${row.platformSlug} / ${CHANNEL_LABEL[row.channel] ?? row.channel} / ${row.handle} 吗？该账号的历史动态保留，只断关联展示。`)) return;
    await run(async () => {
      await api(`/api/admin/evaluation/accounts/${row.id}`, { method: "DELETE" });
      setOkMsg("账号已删除（历史动态保留）。");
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
      setOkMsg("校验通过：见下方统计，确认无误后再点“确认导入”。");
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
      setOkMsg(`导入完成：${r.accounts} 个账号（新增 ${r.inserted} / 更新 ${r.updated}）。`);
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
          value={statusFilter}
          onChange={(v) => { setStatusFilter(v); setPage(1); }}
          options={[
            { value: "", label: "全部状态" },
            { value: "active", label: "启用" },
            { value: "paused", label: "已暂停" },
          ]}
        />
        <Btn kind="primary" onClick={openCreate}>
          新建账号
        </Btn>
      </div>

      {editing ? (
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h4 className="text-sm font-semibold text-white">
            {editing === "new" ? "新建官方账号" : `编辑账号 #${editing.id}（${editing.platformSlug} / ${editing.module}）`}
          </h4>
          {editing === "new" ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="品牌 slug（43 家注册品牌内）" value={fSlug} onChange={setFSlug} placeholder="如 stake" required />
              <SelectField label="模块" value={fModule} onChange={setFModule} options={[...UPDATE_MODULES]} />
            </div>
          ) : (
            <p className="mt-2 text-xs text-zinc-500">
              品牌与模块不可改（账号归属不变）；核实不了的账号请把“已核实官方”关掉，对应动态永不自动发布。
            </p>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <SelectField label="渠道" value={fChannel} onChange={setFChannel} options={[...UPDATE_CHANNELS]} />
            <Field label="账号标识（如 @Stake）" value={fHandle} onChange={setFHandle} required />
            <Field label="账号主页 URL" value={fUrl} onChange={setFUrl} required placeholder="https://…" />
            <Field label="显示名（为空时用 handle）" value={fDisplayName} onChange={setFDisplayName} />
            <SelectField
              label="状态"
              value={fStatus}
              onChange={setFStatus}
              options={[
                { value: "active", label: "启用" },
                { value: "paused", label: "已暂停" },
              ]}
            />
            <div className="flex flex-wrap items-center gap-4 pt-6">
              <Check label="已核实为官方账号" checked={fIsOfficial} onChange={setFIsOfficial} />
              <Check label="该账号来稿导入即发布" checked={fAutoPublish} onChange={setFAutoPublish} />
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Btn kind="primary" onClick={saveForm} disabled={!fHandle.trim() || !fUrl.trim() || (editing === "new" && !fSlug.trim())}>
              保存
            </Btn>
            <Btn kind="ghost" onClick={() => setEditing(null)}>
              取消
            </Btn>
          </div>
        </div>
      ) : null}

      <div className="mt-4">
        <Table
          headers={["品牌", "渠道", "账号", "官方", "自动发布", "状态", "操作"]}
          rows={items.map((row) => [
            row.platformSlug,
            CHANNEL_LABEL[row.channel] ?? row.channel,
            <span key="h">
              <a href={row.url} target="_blank" rel="noopener noreferrer" className="text-zinc-100 underline decoration-zinc-600 underline-offset-2 hover:text-white">
                {row.handle}
              </a>
              {row.displayName ? <span className="block text-xs text-zinc-500">{row.displayName}</span> : null}
            </span>,
            row.isOfficial === 1 ? "是" : "否",
            row.autoPublish === 1 ? "开" : "关",
            <StatusPill key="s" text={row.status === "active" ? "启用" : "已暂停"} />,
            <span key="a" className="flex flex-wrap gap-1">
              <Btn kind="ghost" onClick={() => openEdit(row)}>编辑</Btn>
              <Btn kind="ghost" onClick={() => remove(row)}>删除</Btn>
            </span>,
          ])}
        />
        <Pager page={page} pages={pages} total={total} onPage={setPage} />
      </div>

      <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <h4 className="text-sm font-semibold text-white">批量导入官方账号（accounts.json）</h4>
        <p className="mt-1 text-xs text-zinc-500">
          上传 §3.1 格式的 accounts.json。先校验（dryRun），确认统计无误后再确认导入；
          重复（品牌，渠道，账号）时更新，不报错、不重复建行。v1 导 349 条那份，v1.1 补充批次随后同样走这里导入。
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
            选择 accounts.json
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
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            {[
              ["账号", String(summary.accounts)],
              ["新增", String(summary.inserted)],
              ["更新", String(summary.updated)],
              ["文档内重复", String(summary.duplicateInDoc)],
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
              <li key={i}>提醒：{w}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
