"use client";

/**
 * 文章 CMS — 后台文章列表 /admin/articles（合并后唯一文章管理页，2026-11-28）。
 * 筛选：分类 / 状态 / 语言 / 作者 / 仅看已删除；每行可进编辑与审核；含定时发布检查入口。
 * 导航入口在 AdminShell（文章 CMS）；相关页：/admin/articles/new、/topics、/keywords、/stats。
 * UI 文案走词典 lib/admin-i18n.ts 的 articles 分区（wave ⑤ D）。
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  api, Btn, Err, Field, Ok, Pager, SelectField, useErr, type PageData,
} from "../client";
import { ErrorState, PageHead, Section, StatusPill, Table } from "../ui";
import { useCategoryOptions } from "./ArticleForm";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

/** 文章状态值（数据，不进词典）；显示名走 t.statusLabels。 */
const STATUS_VALUES = ["draft", "in_review", "scheduled", "published", "withdrawn", "rejected"];

interface ArticleRow {
  id: string; slug: string; category: string; status: string; author: string;
  publish_at: string | null; scheduled_at: string | null; expires_at: string | null;
  view_count: number; updated_at: string; deleted_at: string | null;
}

export default function AdminCmsArticlesPage() {
  const t = getAdminDict(resolveAdminLocale()).articles;
  const { err, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  const [data, setData] = useState<PageData<ArticleRow> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [locale, setLocale] = useState("");
  const [author, setAuthor] = useState("");
  const [q, setQ] = useState("");
  const [pg, setPg] = useState(1);
  const [showDeleted, setShowDeleted] = useState(false);
  const [nowMs] = useState(() => Date.now());
  // 分类下拉与行标签：读后台频道（失败回退旧分类），与 ArticleForm 共用同一 hook。
  const { options: categoryOptions, labels: categoryLabels } = useCategoryOptions();
  const statusOptions = [{ value: "", label: t.allStatuses }, ...STATUS_VALUES.map((v) => ({ value: v, label: t.statusLabels[v] ?? v }))];

  const load = useCallback(async () => {
    setLoadErr("");
    const sp = new URLSearchParams({ page: String(pg), limit: "20" });
    if (category) sp.set("category", category);
    if (status) sp.set("status", status);
    if (locale) sp.set("locale", locale);
    if (author) sp.set("author", author);
    if (q) sp.set("q", q);
    if (showDeleted) sp.set("deleted", "1");
    try {
      const res = await api<PageData<ArticleRow>>(`/api/admin/cms-articles?${sp}`);
      setData(res);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [pg, category, status, locale, author, q, showDeleted, t.loadFailed]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  const submitForReview = async (id: string) => {
    const res = await run(() => api(`/api/admin/cms-articles/${id}`, { method: "PATCH", body: JSON.stringify({ status: "in_review" }) }));
    if (res) { setOkMsg(t.submitted); await load(); }
  };

  const publishDue = async () => {
    const res = await run(() => api<{ published: Array<{ slug: string }>; skipped: Array<{ slug: string; reason: string }> }>("/api/admin/cms-articles/publish-due", { method: "POST" }));
    if (res) {
      setOkMsg(t.publishDueDone(res.published.length, res.skipped.length));
      await load();
    }
  };

  const deleteArticle = async (id: string, slug: string) => {
    if (!window.confirm(t.confirmDelete(slug))) return;
    const res = await run(() => api(`/api/admin/cms-articles/${id}`, { method: "DELETE" }));
    if (res) { setOkMsg(t.deleted(slug)); await load(); }
  };

  const restoreArticle = async (id: string, slug: string) => {
    const res = await run(() => api(`/api/admin/cms-articles/${id}/restore`, { method: "POST" }));
    if (res) { setOkMsg(t.restored(slug)); await load(); }
  };

  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
        source="D1 · cms_articles / cms_article_translations / cms_article_topics / cms_article_keywords / cms_article_reviews / cms_article_stats"
      />
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/admin/articles/new"><Btn>{t.newArticle}</Btn></Link>
        <Link href="/admin/articles/topics"><Btn kind="subtle">{t.topics}</Btn></Link>
        <Link href="/admin/articles/keywords"><Btn kind="subtle">{t.keywords}</Btn></Link>
        <Link href="/admin/articles/stats"><Btn kind="subtle">{t.stats}</Btn></Link>
        <Btn kind="subtle" onClick={() => void publishDue()}>{t.checkPublishDue}</Btn>
      </div>
      <Err text={err} />
      <Ok text={okMsg} />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <SelectField label={t.filterCategory} value={category} onChange={(v) => { setCategory(v); setPg(1); }} options={[{ value: "", label: t.allCategories }, ...categoryOptions]} />
        <SelectField label={t.filterStatus} value={status} onChange={(v) => { setStatus(v); setPg(1); }} options={statusOptions} />
        <SelectField label={t.filterLanguage} value={locale} onChange={(v) => { setLocale(v); setPg(1); }} options={[{ value: "", label: t.allLanguages }, ...["zh-CN", "zh-TW", "en", "ja", "ko", "es", "ar", "th", "fr", "ru"].map((l) => ({ value: l, label: l }))]} />
        <Field label={t.filterAuthor} value={author} onChange={(v) => { setAuthor(v); setPg(1); }} placeholder={t.authorPlaceholder} />
        <Field label={t.searchLabel} value={q} onChange={(v) => { setQ(v); setPg(1); }} placeholder={t.searchPlaceholder} />
        <SelectField label={t.deleteStatus} value={showDeleted ? "1" : ""} onChange={(v) => { setShowDeleted(v === "1"); setPg(1); }} options={[{ value: "", label: t.onlyActive }, { value: "1", label: t.onlyDeleted }]} />
      </div>
      <div className="mt-4 rounded-xl border border-sky-400/30 bg-sky-400/10 px-4 py-3 text-sm text-sky-200">
        {t.legalNoteA} <code>legal</code> {t.legalNoteB} <code>/legal/&lt;slug&gt;</code>{t.legalNoteC}
      </div>
      <Section title={loading ? t.listTitleLoading : t.listTitle(data?.total ?? 0)} desc={t.listDesc}>
        {loadErr ? (
          <ErrorState text={loadErr} onRetry={load} />
        ) : (
          <Table
            headers={["Slug", t.colCategory, t.colStatus, t.colAuthor, t.colSchedule, t.colViews, t.colActions]}
            loading={loading}
            rows={(data?.items ?? []).map((a) => [
            <span key="s" className="font-mono text-xs">{a.slug}</span>,
            <span key="c">{categoryLabels[a.category] ?? a.category}</span>,
            <StatusPill key="st" text={t.statusLabels[a.status] ?? a.status} />,
            <span key="a">{a.author || "—"}</span>,
            // 排期/发布日期只按当前状态显示：草稿、待审、退回、撤回的行不显示旧的发布/排期时间，避免与状态矛盾。
            <span key="p" className="text-xs">{a.status === "published" && a.publish_at ? t.publishedOn(a.publish_at.slice(0, 10)) : a.status === "scheduled" && a.scheduled_at ? t.scheduledOn(a.scheduled_at.slice(0, 16).replace("T", " ")) : "—"}</span>,
            <span key="v">{a.view_count}</span>,
            <span key="op" className="flex flex-wrap gap-2">
              {!a.deleted_at ? (
                <>
                  <Link href={`/admin/articles/${a.id}`} className="text-[#7cc4ff] hover:underline">{t.edit}</Link>
                  <Link href={`/admin/articles/${a.id}/review`} className="text-[#7cc4ff] hover:underline">{t.review}</Link>
                  {a.status === "draft" ? (
                    <button type="button" className="text-[#7cc4ff] hover:underline" onClick={() => void submitForReview(a.id)}>{t.submitReview}</button>
                  ) : null}
                  {a.status === "published" ? (
                    <a href={`/zh-CN/articles/${a.slug}`} target="_blank" rel="noreferrer" className="text-[#7cc4ff] hover:underline">{t.viewFrontend}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg></a>
                  ) : null}
                </>
              ) : null}
              {a.status === "published" && a.expires_at && Date.parse(a.expires_at) <= nowMs ? (
                <span className="text-red-300">{t.expiredReview}</span>
              ) : null}
              {a.deleted_at ? (
                <button type="button" className="text-[#7cc4ff] hover:underline" onClick={() => void restoreArticle(a.id, a.slug)}>{t.restore}</button>
              ) : (
                <button type="button" className="text-red-300 hover:underline" onClick={() => void deleteArticle(a.id, a.slug)}>{t.del}</button>
              )}
            </span>,
          ])}
          />
        )}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPg} /> : null}
      {err ? <p className="mt-2 text-xs text-zinc-500">{t.migrationHint}</p> : null}
    </div>
  );
}
