"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, Btn, Err, Field, Ok, Pager, SelectField, useDirtyGuard, useErr, downloadCsv, type PageData } from "../../client";
import { EmptyState, PageHead, Section, StatusPill, Table } from "../../ui";
import { useCategoryOptions } from "../../articles/ArticleForm";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface Keyword {
  id: string; keyword: string; locale: string; category: string;
  search_volume_note: string; difficulty_note: string; status: string;
}

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];
/** 语言 × 引擎矩阵（实施细化 §4）：每词按所属语言的引擎数生成目标行。 */
const MATRIX: Record<string, { engines: string[]; country: string }> = {
  "zh-CN": { engines: ["google", "bing", "yahoo"], country: "global" },
  "zh-TW": { engines: ["google", "bing", "yahoo"], country: "TW" },
  en: { engines: ["google", "bing", "yahoo", "duckduckgo"], country: "global" },
  ko: { engines: ["naver", "google", "bing"], country: "KR" },
  ja: { engines: ["yahoo_jp", "google", "bing"], country: "JP" },
  ar: { engines: ["google", "bing"], country: "global" },
  th: { engines: ["google", "bing"], country: "TH" },
  es: { engines: ["google", "bing"], country: "ES" },
  fr: { engines: ["google", "bing"], country: "FR" },
  ru: { engines: ["google", "bing"], country: "global" },
};
/** 词库待补齐的语言（现状库无词，目标行待补齐后生成）。 */
const PENDING_BANK = ["fr", "th", "ru"];

const KW_STATUSES = ["active", "paused", "archived"] as const;

const EMPTY_FORM = { keyword: "", locale: "zh-CN", category: "news", search_volume_note: "", difficulty_note: "" };

/** 关键词库：复用 cms_article_keywords + 目标矩阵展开说明。增删改入口与 /admin/articles/keywords 同源。 */
export default function AdminSeoKeywordsPage() {
  const t = getAdminDict(resolveAdminLocale()).seo;
  const [keywords, setKeywords] = useState<PageData<Keyword> | null>(null);
  const [locale, setLocale] = useState("");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();
  const [form, setForm] = useState(EMPTY_FORM);
  /** 正在编辑的行（null = 未编辑）；编辑走同一 PATCH 路由，已支持 keyword/locale/category/备注字段。 */
  const [editing, setEditing] = useState<Keyword | null>(null);
  // 分类下拉：读后台频道（失败回退旧分类），与 ArticleForm 共用同一 hook。
  const { options: categoryOptions } = useCategoryOptions();
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [generating, setGenerating] = useState(false);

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
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (locale) sp.set("locale", locale);
    setKeywords(await api<PageData<Keyword>>(`/api/admin/cms-keywords?${sp}`));
  }, [page, locale]);

  useEffect(() => { void run(load); }, [load, run]);

  const create = async () => {
    const res = await run(() => api("/api/admin/cms-keywords", { method: "POST", body: JSON.stringify(form) }));
    if (res) {
      setOkMsg(t.keywords.created);
      setForm(EMPTY_FORM);
      await load();
    }
  };

  const openEdit = (k: Keyword) => {
    setEditing(k);
    setEditForm({ keyword: k.keyword, locale: k.locale, category: k.category, search_volume_note: k.search_volume_note, difficulty_note: k.difficulty_note });
  };

  const saveEdit = async () => {
    if (!editing) return;
    const res = await run(() => api(`/api/admin/cms-keywords/${editing.id}`, { method: "PATCH", body: JSON.stringify(editForm) }));
    if (res) {
      setOkMsg(t.keywords.updated);
      setEditing(null);
      await load();
    }
  };

  const setKwStatus = async (k: Keyword, next: string) => {
    const res = await run(() => api(`/api/admin/cms-keywords/${k.id}`, { method: "PATCH", body: JSON.stringify({ status: next }) }));
    if (res) { setOkMsg(t.keywords.statusUpdated); await load(); }
  };

  const remove = async (k: Keyword) => {
    if (!window.confirm(t.keywords.confirmDelete(k.keyword))) return;
    const res = await run(() => api(`/api/admin/cms-keywords/${k.id}`, { method: "DELETE" }));
    if (res) { setOkMsg(t.keywords.deleted); await load(); }
  };

  /** 生成监控目标行：无 keyword_id 则为全部 active 关键词生成；有则只生成该词。 */
  const generateTargets = async (keywordId?: string) => {
    if (!window.confirm(keywordId ? t.keywords.confirmGenerateOne() : t.keywords.confirmGenerateAll())) return;
    setGenerating(true);
    try {
      const res = await run(() =>
        api<{ created: number; skipped: number }>("/api/admin/seo/keyword-targets", {
          method: "POST",
          body: JSON.stringify(keywordId ? { keyword_id: keywordId } : {}),
        }),
      );
      if (res) setOkMsg(t.keywords.targetsGenerated(res.created, res.skipped));
    } finally {
      setGenerating(false);
    }
  };

  function exportCsv() {
    if (!keywords) return;
    downloadCsv("seo-keywords.csv", keywords.items.map((k) => ({
      keyword: k.keyword, locale: k.locale, category: k.category,
      search_volume_note: k.search_volume_note || t.keywords.pendingValue,
      difficulty_note: k.difficulty_note || t.keywords.pendingValue, status: k.status,
    })), ["keyword", "locale", "category", "search_volume_note", "difficulty_note", "status"]);
    setOkMsg(t.keywords.exported);
  }

  return (
    <div>
      <PageHead title={t.keywords.title} intro={t.keywords.intro} actions={<><Btn kind="subtle" onClick={() => void generateTargets()} disabled={generating}>{generating ? t.keywords.generating : t.keywords.generateTargets}</Btn><Btn kind="subtle" onClick={exportCsv}>{t.keywords.exportCsv}</Btn></>} />
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}
      {editDiscardDialog}
      <Section title={t.keywords.addTitle}>
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <Field label={t.keywords.keywordLabel} value={form.keyword} onChange={(v) => setForm({ ...form, keyword: v })} required />
          <SelectField label={t.keywords.languageLabel} value={form.locale} onChange={(v) => setForm({ ...form, locale: v })} options={LOCALES.map((l) => ({ value: l, label: l }))} />
          <SelectField label={t.keywords.categoryLabel} value={form.category} onChange={(v) => setForm({ ...form, category: v })} options={categoryOptions} />
          <Field label={t.keywords.volumeLabel} value={form.search_volume_note} onChange={(v) => setForm({ ...form, search_volume_note: v })} placeholder={t.keywords.notePlaceholder} />
          <Field label={t.keywords.difficultyLabel} value={form.difficulty_note} onChange={(v) => setForm({ ...form, difficulty_note: v })} placeholder={t.keywords.notePlaceholder} />
        </div>
        <div className="px-4 pb-4"><Btn onClick={() => void create()}>{t.keywords.addBtn}</Btn></div>
      </Section>
      {editing ? (
        <Section title={t.keywords.editTitle(editing.keyword)}>
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Field label={t.keywords.keywordLabel} value={editForm.keyword} onChange={(v) => setEditForm({ ...editForm, keyword: v })} required />
            <SelectField label={t.keywords.languageLabel} value={editForm.locale} onChange={(v) => setEditForm({ ...editForm, locale: v })} options={LOCALES.map((l) => ({ value: l, label: l }))} />
            <SelectField label={t.keywords.categoryLabel} value={editForm.category} onChange={(v) => setEditForm({ ...editForm, category: v })} options={categoryOptions} />
            <Field label={t.keywords.volumeLabel} value={editForm.search_volume_note} onChange={(v) => setEditForm({ ...editForm, search_volume_note: v })} placeholder={t.keywords.notePlaceholder} />
            <Field label={t.keywords.difficultyLabel} value={editForm.difficulty_note} onChange={(v) => setEditForm({ ...editForm, difficulty_note: v })} placeholder={t.keywords.notePlaceholder} />
          </div>
          <div className="flex gap-2 px-4 pb-4">
            <Btn onClick={() => void saveEdit()}>{t.keywords.saveEdit}</Btn>
            <Btn kind="ghost" onClick={() => editGuard(() => setEditing(null))}>{t.keywords.cancel}</Btn>
          </div>
        </Section>
      ) : null}
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40">
          <SelectField label={t.keywords.filterLanguage} value={locale} onChange={(v) => { setLocale(v); setPage(1); }}
            options={[{ value: "", label: t.keywords.all }, ...LOCALES.map((l) => ({ value: l, label: PENDING_BANK.includes(l) ? t.keywords.pendingLabel(l) : l }))]} />
        </div>
      </div>

      {locale && PENDING_BANK.includes(locale) ? (
        <p className="mt-4 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-text-dim">
          {t.keywords.pendingBankNote(locale)}
        </p>
      ) : null}
      {locale && t.keywords.matrixNotes[locale] ? (
        <p className="mt-4 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-text-dim">{t.keywords.matrixNotes[locale]}</p>
      ) : null}
      {locale === "ko" ? (
        <p className="mt-4 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-text-dim">{t.keywords.koNote}</p>
      ) : null}
      {locale === "ja" ? (
        <p className="mt-4 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-text-dim">{t.keywords.jaNote}</p>
      ) : null}

      <Section title={t.keywords.listTitle(keywords?.total ?? 0)} desc={t.keywords.listDesc}>
        {!keywords ? (
          <p className="text-sm text-text-faint">{t.keywords.loading}</p>
        ) : keywords.items.length === 0 ? (
          <EmptyState title={t.keywords.emptyTitle} desc={locale ? t.keywords.emptyDescFiltered : t.keywords.emptyDescGeneral} />
        ) : (
          <Table
            headers={[t.keywords.colKeyword, t.keywords.colLanguage, t.keywords.colCategory, t.keywords.colVolume, t.keywords.colDifficulty, t.keywords.colStatus, t.keywords.colMatrix, t.keywords.colActions]}
            rows={keywords.items.map((k) => [
              <span key="k" className="font-medium text-text">{k.keyword}</span>,
              k.locale,
              k.category,
              k.search_volume_note || <span key="v" className="text-text-faint">{t.keywords.pendingValue}</span>,
              k.difficulty_note || <span key="d" className="text-text-faint">{t.keywords.pendingValue}</span>,
              <StatusPill key="s" text={k.status} />,
              <Btn key="m" kind="subtle" onClick={() => setExpanded(expanded === k.id ? null : k.id)}>
                {expanded === k.id ? t.keywords.collapse : t.keywords.expand}
              </Btn>,
              <span key="op" className="flex flex-wrap gap-2">
                <button type="button" className="text-sky-300 hover:underline" onClick={() => openEdit(k)}>{t.keywords.edit}</button>
                <select
                  aria-label={t.keywords.changeStatus}
                  value={k.status}
                  onChange={(e) => void setKwStatus(k, e.target.value)}
                  className="rounded-lg border border-white/10 bg-[#0d1428] px-2 py-1.5 text-xs text-zinc-200"
                >
                  {KW_STATUSES.map((v) => (<option key={v} value={v}>{t.keywords.statusLabels[v]}</option>))}
                </select>
                <button type="button" className="text-red-300 hover:underline" onClick={() => void remove(k)}>{t.keywords.del}</button>
              </span>,
            ])}
          />
        )}
      </Section>
      {keywords ? <Pager page={keywords.page} pages={keywords.pages} total={keywords.total} onPage={setPage} /> : null}

      {expanded && keywords ? (
        <Section title={t.keywords.matrixTitle} desc={t.keywords.matrixDesc}>
          {(() => {
            const k = keywords.items.find((x) => x.id === expanded);
            if (!k) return <p className="text-sm text-text-faint">—</p>;
            const m = MATRIX[k.locale];
            if (!m) return <p className="text-sm text-text-faint">{t.keywords.noMatrix}</p>;
            return (
              <div>
                <p className="mb-3 text-sm text-text-dim">
                  {t.keywords.matrixSummary(k.keyword, k.locale, m.engines.length, m.engines, m.country)}
                </p>
                <div className="mb-3">
                  <Btn kind="subtle" onClick={() => void generateTargets(k.id)} disabled={generating}>{generating ? t.keywords.generating : t.keywords.generateForKeyword}</Btn>
                </div>
                <Table
                  headers={[t.keywords.colEngine, t.keywords.colCountry, t.keywords.colMatrixLanguage, t.keywords.colDevice, t.keywords.colDepth, t.keywords.colFrequency, t.keywords.colNote]}
                  rows={m.engines.map((e) => [
                    e,
                    m.country,
                    k.locale,
                    e === "naver" ? t.keywords.deviceNoDimension : "desktop",
                    "TOP10",
                    "weekly",
                    e === "yahoo_jp" ? t.keywords.noteNotConnected : e === "naver" ? t.keywords.noteNoDevice : "—",
                  ])}
                />
              </div>
            );
          })()}
        </Section>
      ) : null}
    </div>
  );
}
