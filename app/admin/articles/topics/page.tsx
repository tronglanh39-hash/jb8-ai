"use client";

/** 文章 CMS — 选题库 /admin/articles/topics。 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, Area, Btn, Err, Field, Ok, Pager, SelectField, useDirtyGuard, useErr, type PageData } from "../../client";
import { ErrorState, PageHead, Section, StatusPill, Table } from "../../ui";
import { useCategoryOptions } from "../ArticleForm";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface TopicRow {
  id: string; title: string; category: string; angle: string; target_platform: string;
  keywords: string; intent: string; sources: string; status: string; assigned_to: string;
  due_date: string | null; updated_at: string;
}

const EMPTY_FORM = { title: "", category: "news", angle: "", target_platform: "", keywords: "", intent: "", sources: "", assigned_to: "", due_date: "" };

export default function AdminCmsTopicsPage() {
  const { err, run } = useErr();
  const t = getAdminDict(resolveAdminLocale()).articleTopics;
  const topicStatuses = (["idea", "researching", "drafting", "review", "published", "dropped"] as const).map((v) => ({
    value: v,
    label: t.statusLabels[v],
  }));
  const [okMsg, setOkMsg] = useState("");
  const [data, setData] = useState<PageData<TopicRow> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [status, setStatus] = useState("");
  const [pg, setPg] = useState(1);
  const [form, setForm] = useState(EMPTY_FORM);
  /** 正在编辑的行（null = 未编辑）；编辑走同一 PATCH 路由，已支持标题/角度/关键词/负责人/截止日/搜索意图/参考来源字段。 */
  const [editing, setEditing] = useState<TopicRow | null>(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  // 分类下拉：读后台频道（失败回退旧分类），与 ArticleForm 共用同一 hook。
  const { options: categoryOptions } = useCategoryOptions();

  const createDirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(EMPTY_FORM), [form]);
  const { discardDialog } = useDirtyGuard(createDirty);
  const editDirty = useMemo(
    () =>
      editing !== null &&
      (editForm.title !== editing.title ||
        editForm.category !== editing.category ||
        editForm.angle !== editing.angle ||
        editForm.target_platform !== editing.target_platform ||
        editForm.keywords !== editing.keywords ||
        editForm.intent !== editing.intent ||
        editForm.sources !== editing.sources ||
        editForm.assigned_to !== editing.assigned_to ||
        editForm.due_date !== (editing.due_date ?? "")),
    [editForm, editing],
  );
  const { guard: editGuard, discardDialog: editDiscardDialog } = useDirtyGuard(editDirty);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const sp = new URLSearchParams({ page: String(pg), limit: "20" });
      if (status) sp.set("status", status);
      const res = await api<PageData<TopicRow>>(`/api/admin/cms-topics?${sp}`);
      if (res) setData(res);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [pg, status, t.loadFailed]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  const create = async () => {
    const res = await run(() => api("/api/admin/cms-topics", { method: "POST", body: JSON.stringify(form) }));
    if (res) {
      setOkMsg(t.created);
      setForm(EMPTY_FORM);
      await load();
    }
  };

  const openEdit = (row: TopicRow) => {
    setEditing(row);
    setEditForm({
      title: row.title, category: row.category, angle: row.angle, target_platform: row.target_platform,
      keywords: row.keywords, intent: row.intent, sources: row.sources, assigned_to: row.assigned_to, due_date: row.due_date ?? "",
    });
  };

  const saveEdit = async () => {
    if (!editing) return;
    const res = await run(() => api(`/api/admin/cms-topics/${editing.id}`, { method: "PATCH", body: JSON.stringify(editForm) }));
    if (res) {
      setOkMsg(t.updated);
      setEditing(null);
      await load();
    }
  };

  const setTopicStatus = async (row: TopicRow, next: string) => {
    const res = await run(() => api(`/api/admin/cms-topics/${row.id}`, { method: "PATCH", body: JSON.stringify({ status: next }) }));
    if (res) { setOkMsg(t.statusUpdated); await load(); }
  };

  const remove = async (row: TopicRow) => {
    if (!window.confirm(t.confirmDelete(row.title))) return;
    const res = await run(() => api(`/api/admin/cms-topics/${row.id}`, { method: "DELETE" }));
    if (res) { setOkMsg(t.deleted); await load(); }
  };

  return (
    <div>
      <PageHead title={t.title} intro={t.intro} source="D1 · cms_article_topics" />
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}
      {editDiscardDialog}
      <Section title={t.newTitle}>
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <Field label={t.titleLabel} value={form.title} onChange={(v) => setForm({ ...form, title: v })} required />
          <Field label={t.targetPlatformLabel} value={form.target_platform} onChange={(v) => setForm({ ...form, target_platform: v })} placeholder={t.targetPlatformPlaceholder} />
          <Field label={t.keywordsLabel} value={form.keywords} onChange={(v) => setForm({ ...form, keywords: v })} />
          <Field label={t.assigneeLabel} value={form.assigned_to} onChange={(v) => setForm({ ...form, assigned_to: v })} />
          <Field label={t.dueLabel} value={form.due_date} onChange={(v) => setForm({ ...form, due_date: v })} placeholder="YYYY-MM-DD" />
        </div>
        <div className="space-y-4 px-4">
          <Area label={t.angleLabel} value={form.angle} onChange={(v) => setForm({ ...form, angle: v })} rows={2} />
          <Area label={t.intentLabel} value={form.intent} onChange={(v) => setForm({ ...form, intent: v })} rows={2} />
          <Area label={t.sourcesLabel} value={form.sources} onChange={(v) => setForm({ ...form, sources: v })} rows={2} />
        </div>
        <div className="mt-4 px-4 pb-4"><Btn onClick={() => void create()}>{t.createBtn}</Btn></div>
      </Section>
      {editing ? (
        <Section title={t.editTitle(editing.title)}>
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Field label={t.titleLabel} value={editForm.title} onChange={(v) => setEditForm({ ...editForm, title: v })} required />
            <SelectField label={t.categoryLabel} value={editForm.category} onChange={(v) => setEditForm({ ...editForm, category: v })} options={categoryOptions} />
            <Field label={t.targetPlatformLabel} value={editForm.target_platform} onChange={(v) => setEditForm({ ...editForm, target_platform: v })} placeholder={t.targetPlatformPlaceholder} />
            <Field label={t.keywordsLabel} value={editForm.keywords} onChange={(v) => setEditForm({ ...editForm, keywords: v })} />
            <Field label={t.assigneeLabel} value={editForm.assigned_to} onChange={(v) => setEditForm({ ...editForm, assigned_to: v })} />
            <Field label={t.dueLabel} value={editForm.due_date} onChange={(v) => setEditForm({ ...editForm, due_date: v })} placeholder="YYYY-MM-DD" />
          </div>
          <div className="space-y-4 px-4">
            <Area label={t.angleLabel} value={editForm.angle} onChange={(v) => setEditForm({ ...editForm, angle: v })} rows={2} />
            <Area label={t.intentLabel} value={editForm.intent} onChange={(v) => setEditForm({ ...editForm, intent: v })} rows={2} />
            <Area label={t.sourcesLabel} value={editForm.sources} onChange={(v) => setEditForm({ ...editForm, sources: v })} rows={2} />
          </div>
          <div className="mt-4 flex gap-2 px-4 pb-4">
            <Btn onClick={() => void saveEdit()}>{t.saveEdit}</Btn>
            <Btn kind="ghost" onClick={() => editGuard(() => setEditing(null))}>{t.cancel}</Btn>
          </div>
        </Section>
      ) : null}
      <div className="mt-4 max-w-xs">
        <SelectField label={t.statusFilter} value={status} onChange={(v) => { setStatus(v); setPg(1); }} options={[{ value: "", label: t.allStatuses }, ...topicStatuses]} />
      </div>
      <Section title={data ? t.listTitle(data.total) : t.listTitleEmpty}>
        {loadErr ? (
          <ErrorState text={loadErr} onRetry={load} />
        ) : (
        <Table
          headers={[t.colTitle, t.colTargetPlatform, t.colStatus, t.colAssignee, t.colDue, t.colActions]}
          loading={loading}
          rows={(data?.items ?? []).map((row) => [
            <span key="t">{row.title}</span>,
            <span key="p">{row.target_platform || "—"}</span>,
            <StatusPill key="s" text={t.statusLabels[row.status] ?? row.status} />,
            <span key="a">{row.assigned_to || "—"}</span>,
            <span key="d">{row.due_date ?? "—"}</span>,
            <span key="op" className="flex flex-wrap gap-2">
              <button type="button" className="text-sky-300 hover:underline" onClick={() => openEdit(row)}>{t.edit}</button>
              <select
                aria-label={t.changeStatus}
                value={row.status}
                onChange={(e) => void setTopicStatus(row, e.target.value)}
                className="rounded-lg border border-white/10 bg-[#0d1428] px-2 py-1.5 text-xs text-zinc-200"
              >
                {topicStatuses.map((s) => (<option key={s.value} value={s.value}>{s.label}</option>))}
              </select>
              <button type="button" className="text-red-300 hover:underline" onClick={() => void remove(row)}>{t.del}</button>
            </span>,
          ])}
        />
        )}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPg} /> : null}
    </div>
  );
}
