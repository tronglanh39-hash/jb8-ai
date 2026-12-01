"use client";

/** 文章 CMS — 选题库 /admin/articles/topics。 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, Area, Btn, Err, Field, Ok, Pager, SelectField, useDirtyGuard, useErr, type PageData } from "../../client";
import { ErrorState, PageHead, Section, StatusPill, Table } from "../../ui";
import { CMS_CATEGORY_OPTIONS } from "../ArticleForm";

const TOPIC_STATUSES = [
  { value: "idea", label: "想法" },
  { value: "researching", label: "调研中" },
  { value: "drafting", label: "撰写中" },
  { value: "review", label: "审核中" },
  { value: "published", label: "已发布" },
  { value: "dropped", label: "已放弃" },
];
const STATUS_LABEL: Record<string, string> = Object.fromEntries(TOPIC_STATUSES.map((s) => [s.value, s.label]));

interface TopicRow {
  id: string; title: string; category: string; angle: string; target_platform: string;
  keywords: string; intent: string; sources: string; status: string; assigned_to: string;
  due_date: string | null; updated_at: string;
}

const EMPTY_FORM = { title: "", category: "news", angle: "", target_platform: "", keywords: "", intent: "", sources: "", assigned_to: "", due_date: "" };

export default function AdminCmsTopicsPage() {
  const { err, run } = useErr();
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
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [pg, status]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  const create = async () => {
    const res = await run(() => api("/api/admin/cms-topics", { method: "POST", body: JSON.stringify(form) }));
    if (res) {
      setOkMsg("选题已创建。");
      setForm(EMPTY_FORM);
      await load();
    }
  };

  const openEdit = (t: TopicRow) => {
    setEditing(t);
    setEditForm({
      title: t.title, category: t.category, angle: t.angle, target_platform: t.target_platform,
      keywords: t.keywords, intent: t.intent, sources: t.sources, assigned_to: t.assigned_to, due_date: t.due_date ?? "",
    });
  };

  const saveEdit = async () => {
    if (!editing) return;
    const res = await run(() => api(`/api/admin/cms-topics/${editing.id}`, { method: "PATCH", body: JSON.stringify(editForm) }));
    if (res) {
      setOkMsg("选题已更新。");
      setEditing(null);
      await load();
    }
  };

  const setTopicStatus = async (t: TopicRow, next: string) => {
    const res = await run(() => api(`/api/admin/cms-topics/${t.id}`, { method: "PATCH", body: JSON.stringify({ status: next }) }));
    if (res) { setOkMsg("选题状态已更新。"); await load(); }
  };

  const remove = async (t: TopicRow) => {
    if (!window.confirm(`删除选题「${t.title}」？`)) return;
    const res = await run(() => api(`/api/admin/cms-topics/${t.id}`, { method: "DELETE" }));
    if (res) { setOkMsg("选题已删除。"); await load(); }
  };

  return (
    <div>
      <PageHead title="选题库" intro="AI 内容运营选题：想法 → 调研 → 撰写 → 审核 → 发布。选题与文章创建分开管理，成稿后在文章页新建并关联分类。" source="D1 · cms_article_topics" />
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}
      {editDiscardDialog}
      <Section title="新建选题">
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <Field label="标题" value={form.title} onChange={(v) => setForm({ ...form, title: v })} required />
          <Field label="目标平台" value={form.target_platform} onChange={(v) => setForm({ ...form, target_platform: v })} placeholder="如 bc-game" />
          <Field label="关键词（逗号分隔）" value={form.keywords} onChange={(v) => setForm({ ...form, keywords: v })} />
          <Field label="负责人" value={form.assigned_to} onChange={(v) => setForm({ ...form, assigned_to: v })} />
          <Field label="截止日期" value={form.due_date} onChange={(v) => setForm({ ...form, due_date: v })} placeholder="YYYY-MM-DD" />
        </div>
        <div className="space-y-4 px-4">
          <Area label="角度" value={form.angle} onChange={(v) => setForm({ ...form, angle: v })} rows={2} />
          <Area label="搜索意图" value={form.intent} onChange={(v) => setForm({ ...form, intent: v })} rows={2} />
          <Area label="参考来源（每行一个 URL）" value={form.sources} onChange={(v) => setForm({ ...form, sources: v })} rows={2} />
        </div>
        <div className="mt-4 px-4 pb-4"><Btn onClick={() => void create()}>创建选题</Btn></div>
      </Section>
      {editing ? (
        <Section title={`编辑选题：${editing.title}`}>
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Field label="标题" value={editForm.title} onChange={(v) => setEditForm({ ...editForm, title: v })} required />
            <SelectField label="分类" value={editForm.category} onChange={(v) => setEditForm({ ...editForm, category: v })} options={CMS_CATEGORY_OPTIONS} />
            <Field label="目标平台" value={editForm.target_platform} onChange={(v) => setEditForm({ ...editForm, target_platform: v })} placeholder="如 bc-game" />
            <Field label="关键词（逗号分隔）" value={editForm.keywords} onChange={(v) => setEditForm({ ...editForm, keywords: v })} />
            <Field label="负责人" value={editForm.assigned_to} onChange={(v) => setEditForm({ ...editForm, assigned_to: v })} />
            <Field label="截止日期" value={editForm.due_date} onChange={(v) => setEditForm({ ...editForm, due_date: v })} placeholder="YYYY-MM-DD" />
          </div>
          <div className="space-y-4 px-4">
            <Area label="角度" value={editForm.angle} onChange={(v) => setEditForm({ ...editForm, angle: v })} rows={2} />
            <Area label="搜索意图" value={editForm.intent} onChange={(v) => setEditForm({ ...editForm, intent: v })} rows={2} />
            <Area label="参考来源（每行一个 URL）" value={editForm.sources} onChange={(v) => setEditForm({ ...editForm, sources: v })} rows={2} />
          </div>
          <div className="mt-4 flex gap-2 px-4 pb-4">
            <Btn onClick={() => void saveEdit()}>保存修改</Btn>
            <Btn kind="ghost" onClick={() => editGuard(() => setEditing(null))}>取消</Btn>
          </div>
        </Section>
      ) : null}
      <div className="mt-4 max-w-xs">
        <SelectField label="状态筛选" value={status} onChange={(v) => { setStatus(v); setPg(1); }} options={[{ value: "", label: "全部状态" }, ...TOPIC_STATUSES]} />
      </div>
      <Section title={data ? `选题（共 ${data.total} 条）` : "选题"}>
        {loadErr ? (
          <ErrorState text={loadErr} onRetry={load} />
        ) : (
        <Table
          headers={["标题", "目标平台", "状态", "负责人", "截止", "操作"]}
          loading={loading}
          rows={(data?.items ?? []).map((t) => [
            <span key="t">{t.title}</span>,
            <span key="p">{t.target_platform || "—"}</span>,
            <StatusPill key="s" text={STATUS_LABEL[t.status] ?? t.status} />,
            <span key="a">{t.assigned_to || "—"}</span>,
            <span key="d">{t.due_date ?? "—"}</span>,
            <span key="op" className="flex flex-wrap gap-2">
              <button type="button" className="text-sky-300 hover:underline" onClick={() => openEdit(t)}>编辑</button>
              <select
                aria-label="改状态"
                value={t.status}
                onChange={(e) => void setTopicStatus(t, e.target.value)}
                className="rounded-lg border border-white/10 bg-[#0d1428] px-2 py-1.5 text-xs text-zinc-200"
              >
                {TOPIC_STATUSES.map((s) => (<option key={s.value} value={s.value}>{s.label}</option>))}
              </select>
              <button type="button" className="text-red-300 hover:underline" onClick={() => void remove(t)}>删除</button>
            </span>,
          ])}
        />
        )}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPg} /> : null}
    </div>
  );
}
