"use client";

/** 文章 CMS — 关键词库 /admin/articles/keywords。搜索量/难度只记定性备注，不编造数字。 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, Btn, Err, Field, Ok, Pager, SelectField, useDirtyGuard, useErr, type PageData } from "../../client";
import { ErrorState, PageHead, Section, StatusPill, Table } from "../../ui";
import { CMS_CATEGORY_OPTIONS } from "../ArticleForm";

const KW_STATUSES = [
  { value: "active", label: "启用" },
  { value: "paused", label: "暂停" },
  { value: "archived", label: "归档" },
];

interface KeywordRow {
  id: string; keyword: string; locale: string; category: string;
  search_volume_note: string; difficulty_note: string; status: string; updated_at: string;
}

const EMPTY_FORM = { keyword: "", locale: "zh-CN", category: "news", search_volume_note: "", difficulty_note: "" };

export default function AdminCmsKeywordsPage() {
  const { err, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  const [data, setData] = useState<PageData<KeywordRow> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [locale, setLocale] = useState("");
  const [pg, setPg] = useState(1);
  const [form, setForm] = useState(EMPTY_FORM);
  /** 正在编辑的行（null = 未编辑）；编辑走同一 PATCH 路由，已支持 keyword/locale/category/备注字段。 */
  const [editing, setEditing] = useState<KeywordRow | null>(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);

  const createDirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(EMPTY_FORM), [form]);
  const { discardDialog } = useDirtyGuard(createDirty);
  const editDirty = useMemo(
    () =>
      editing !== null &&
      (editForm.keyword !== editing.keyword ||
        editForm.locale !== editing.locale ||
        editForm.category !== editing.category ||
        editForm.search_volume_note !== editing.search_volume_note ||
        editForm.difficulty_note !== editing.difficulty_note),
    [editForm, editing],
  );
  const { guard: editGuard, discardDialog: editDiscardDialog } = useDirtyGuard(editDirty);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const sp = new URLSearchParams({ page: String(pg), limit: "20" });
      if (locale) sp.set("locale", locale);
      const res = await api<PageData<KeywordRow>>(`/api/admin/cms-keywords?${sp}`);
      if (res) setData(res);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [pg, locale]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  const create = async () => {
    const res = await run(() => api("/api/admin/cms-keywords", { method: "POST", body: JSON.stringify(form) }));
    if (res) {
      setOkMsg("关键词已创建。");
      setForm(EMPTY_FORM);
      await load();
    }
  };

  const openEdit = (k: KeywordRow) => {
    setEditing(k);
    setEditForm({ keyword: k.keyword, locale: k.locale, category: k.category, search_volume_note: k.search_volume_note, difficulty_note: k.difficulty_note });
  };

  const saveEdit = async () => {
    if (!editing) return;
    const res = await run(() => api(`/api/admin/cms-keywords/${editing.id}`, { method: "PATCH", body: JSON.stringify(editForm) }));
    if (res) {
      setOkMsg("关键词已更新。");
      setEditing(null);
      await load();
    }
  };

  const setKwStatus = async (k: KeywordRow, next: string) => {
    const res = await run(() => api(`/api/admin/cms-keywords/${k.id}`, { method: "PATCH", body: JSON.stringify({ status: next }) }));
    if (res) { setOkMsg("关键词状态已更新。"); await load(); }
  };

  const remove = async (k: KeywordRow) => {
    if (!window.confirm(`删除关键词「${k.keyword}」？`)) return;
    const res = await run(() => api(`/api/admin/cms-keywords/${k.id}`, { method: "DELETE" }));
    if (res) { setOkMsg("关键词已删除。"); await load(); }
  };

  return (
    <div>
      <PageHead title="关键词库" intro="文章 SEO 关键词：按语言与分类管理。搜索量与难度只记定性备注（如高/中/低），不编造具体数字。" source="D1 · cms_article_keywords" />
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}
      {editDiscardDialog}
      <Section title="新增关键词">
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <Field label="关键词" value={form.keyword} onChange={(v) => setForm({ ...form, keyword: v })} required />
          <SelectField label="语言" value={form.locale} onChange={(v) => setForm({ ...form, locale: v })} options={["zh-CN", "zh-TW", "en", "ja", "ko", "es", "ar", "th", "fr", "ru"].map((l) => ({ value: l, label: l }))} />
          <SelectField label="分类" value={form.category} onChange={(v) => setForm({ ...form, category: v })} options={CMS_CATEGORY_OPTIONS} />
          <Field label="搜索量备注" value={form.search_volume_note} onChange={(v) => setForm({ ...form, search_volume_note: v })} placeholder="如：高 / 中 / 低" />
          <Field label="难度备注" value={form.difficulty_note} onChange={(v) => setForm({ ...form, difficulty_note: v })} placeholder="如：高 / 中 / 低" />
        </div>
        <div className="px-4 pb-4"><Btn onClick={() => void create()}>新增关键词</Btn></div>
      </Section>
      {editing ? (
        <Section title={`编辑关键词：${editing.keyword}`}>
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Field label="关键词" value={editForm.keyword} onChange={(v) => setEditForm({ ...editForm, keyword: v })} required />
            <SelectField label="语言" value={editForm.locale} onChange={(v) => setEditForm({ ...editForm, locale: v })} options={["zh-CN", "zh-TW", "en", "ja", "ko", "es", "ar", "th", "fr", "ru"].map((l) => ({ value: l, label: l }))} />
            <SelectField label="分类" value={editForm.category} onChange={(v) => setEditForm({ ...editForm, category: v })} options={CMS_CATEGORY_OPTIONS} />
            <Field label="搜索量备注" value={editForm.search_volume_note} onChange={(v) => setEditForm({ ...editForm, search_volume_note: v })} placeholder="如：高 / 中 / 低" />
            <Field label="难度备注" value={editForm.difficulty_note} onChange={(v) => setEditForm({ ...editForm, difficulty_note: v })} placeholder="如：高 / 中 / 低" />
          </div>
          <div className="flex gap-2 px-4 pb-4">
            <Btn onClick={() => void saveEdit()}>保存修改</Btn>
            <Btn kind="ghost" onClick={() => editGuard(() => setEditing(null))}>取消</Btn>
          </div>
        </Section>
      ) : null}
      <div className="mt-4 max-w-xs">
        <SelectField label="语言筛选" value={locale} onChange={(v) => { setLocale(v); setPg(1); }} options={[{ value: "", label: "全部语言" }, ...["zh-CN", "zh-TW", "en", "ja", "ko", "es", "ar", "th", "fr", "ru"].map((l) => ({ value: l, label: l }))]} />
      </div>
      <Section title={data ? `关键词（共 ${data.total} 条）` : "关键词"}>
        {loadErr ? (
          <ErrorState text={loadErr} onRetry={load} />
        ) : (
        <Table
          headers={["关键词", "语言", "分类", "搜索量", "难度", "状态", "操作"]}
          loading={loading}
          rows={(data?.items ?? []).map((k) => [
            <span key="k">{k.keyword}</span>,
            <span key="l">{k.locale}</span>,
            <span key="c">{CMS_CATEGORY_OPTIONS.find((x) => x.value === k.category)?.label ?? k.category}</span>,
            <span key="v">{k.search_volume_note || "—"}</span>,
            <span key="d">{k.difficulty_note || "—"}</span>,
            <StatusPill key="s" text={k.status === "active" ? "启用" : k.status === "paused" ? "暂停" : "归档"} />,
            <span key="op" className="flex flex-wrap gap-2">
              <button type="button" className="text-sky-300 hover:underline" onClick={() => openEdit(k)}>编辑</button>
              <select
                aria-label="改状态"
                value={k.status}
                onChange={(e) => void setKwStatus(k, e.target.value)}
                className="rounded-lg border border-white/10 bg-[#0d1428] px-2 py-1.5 text-xs text-zinc-200"
              >
                {KW_STATUSES.map((s) => (<option key={s.value} value={s.value}>{s.label}</option>))}
              </select>
              <button type="button" className="text-red-300 hover:underline" onClick={() => void remove(k)}>删除</button>
            </span>,
          ])}
        />
        )}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPg} /> : null}
    </div>
  );
}
