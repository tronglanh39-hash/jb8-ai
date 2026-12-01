"use client";

/**
 * 文章 CMS — 后台文章列表 /admin/articles（合并后唯一文章管理页，2026-11-28）。
 * 筛选：分类 / 状态 / 语言 / 作者 / 仅看已删除；每行可进编辑与审核；含定时发布检查入口。
 * 导航入口在 AdminShell（文章 CMS）；相关页：/admin/articles/new、/topics、/keywords、/stats。
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  api, Btn, Err, Field, Ok, Pager, SelectField, useErr, type PageData,
} from "../client";
import { ErrorState, PageHead, Section, StatusPill, Table } from "../ui";
import { CMS_CATEGORY_OPTIONS } from "./ArticleForm";

const STATUS_OPTIONS = [
  { value: "", label: "全部状态" },
  { value: "draft", label: "草稿" },
  { value: "in_review", label: "待审" },
  { value: "scheduled", label: "已排期" },
  { value: "published", label: "已发布" },
  { value: "withdrawn", label: "已撤回" },
  { value: "rejected", label: "已退回" },
];

const STATUS_LABEL: Record<string, string> = {
  draft: "草稿", in_review: "待审", scheduled: "已排期", published: "已发布", withdrawn: "已撤回", rejected: "已退回",
};

interface ArticleRow {
  id: string; slug: string; category: string; status: string; author: string;
  publish_at: string | null; scheduled_at: string | null; expires_at: string | null;
  view_count: number; updated_at: string; deleted_at: string | null;
}

export default function AdminCmsArticlesPage() {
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
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [pg, category, status, locale, author, q, showDeleted]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  const submitForReview = async (id: string) => {
    const res = await run(() => api(`/api/admin/cms-articles/${id}`, { method: "PATCH", body: JSON.stringify({ status: "in_review" }) }));
    if (res) { setOkMsg("已提交审核。"); await load(); }
  };

  const publishDue = async () => {
    const res = await run(() => api<{ published: Array<{ slug: string }>; skipped: Array<{ slug: string; reason: string }> }>("/api/admin/cms-articles/publish-due", { method: "POST" }));
    if (res) {
      setOkMsg(`定时发布检查完成：发布 ${res.published.length} 篇，跳过 ${res.skipped.length} 篇。`);
      await load();
    }
  };

  const deleteArticle = async (id: string, slug: string) => {
    if (!window.confirm(`确定删除文章「${slug}」吗？删除后可在“仅看已删除”中恢复。`)) return;
    const res = await run(() => api(`/api/admin/cms-articles/${id}`, { method: "DELETE" }));
    if (res) { setOkMsg(`已删除文章「${slug}」。`); await load(); }
  };

  const restoreArticle = async (id: string, slug: string) => {
    const res = await run(() => api(`/api/admin/cms-articles/${id}/restore`, { method: "POST" }));
    if (res) { setOkMsg(`已恢复文章「${slug}」。`); await load(); }
  };

  return (
    <div>
      <PageHead
        title="文章 CMS"
        intro="全站唯一文章库（含并入的旧站内公告与法律页）：草稿 → 审核 → 定时发布 → 发布 → 撤回。删除为软删除，可在“仅看已删除”中恢复。"
        source="D1 · cms_articles / cms_article_translations / cms_article_topics / cms_article_keywords / cms_article_reviews / cms_article_stats"
      />
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/admin/articles/new"><Btn>新建文章</Btn></Link>
        <Link href="/admin/articles/topics"><Btn kind="subtle">选题库</Btn></Link>
        <Link href="/admin/articles/keywords"><Btn kind="subtle">关键词库</Btn></Link>
        <Link href="/admin/articles/stats"><Btn kind="subtle">发布记录与统计</Btn></Link>
        <Btn kind="subtle" onClick={() => void publishDue()}>检查并发布到期排期</Btn>
      </div>
      <Err text={err} />
      <Ok text={okMsg} />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <SelectField label="分类" value={category} onChange={(v) => { setCategory(v); setPg(1); }} options={[{ value: "", label: "全部分类" }, ...CMS_CATEGORY_OPTIONS]} />
        <SelectField label="状态" value={status} onChange={(v) => { setStatus(v); setPg(1); }} options={STATUS_OPTIONS} />
        <SelectField label="语言（有该语言翻译行）" value={locale} onChange={(v) => { setLocale(v); setPg(1); }} options={[{ value: "", label: "全部语言" }, ...["zh-CN", "zh-TW", "en", "ja", "ko", "es", "ar", "th", "fr", "ru"].map((l) => ({ value: l, label: l }))]} />
        <Field label="作者" value={author} onChange={(v) => { setAuthor(v); setPg(1); }} placeholder="作者名" />
        <Field label="搜索 slug / 作者" value={q} onChange={(v) => { setQ(v); setPg(1); }} placeholder="slug 或作者" />
        <SelectField label="删除状态" value={showDeleted ? "1" : ""} onChange={(v) => { setShowDeleted(v === "1"); setPg(1); }} options={[{ value: "", label: "仅看在用" }, { value: "1", label: "仅看已删除" }]} />
      </div>
      <div className="mt-4 rounded-xl border border-sky-400/30 bg-sky-400/10 px-4 py-3 text-sm text-sky-200">
        法律页数据驱动（F2 N13）：新建分类为 <code>legal</code> 的文章并发布翻译，即新增法律页（前台 <code>/legal/&lt;slug&gt;</code>，页脚自动收录），无需改代码；内置 7 页（about / terms / privacy / risk / cookies / affiliate-disclosure / disclaimer）的已发布译文会覆盖内置九语言全文，未发布语言继续显示内置全文。
      </div>
      <Section title={loading ? "文章" : `文章（共 ${data?.total ?? 0} 篇）`} desc="状态流转：草稿 → 待审 → 已排期/已发布 → 已撤回；退回后回草稿重走。">
        {loadErr ? (
          <ErrorState text={loadErr} onRetry={load} />
        ) : (
          <Table
            headers={["Slug", "分类", "状态", "作者", "排期 / 发布", "浏览", "操作"]}
            loading={loading}
            rows={(data?.items ?? []).map((a) => [
            <span key="s" className="font-mono text-xs">{a.slug}</span>,
            <span key="c">{CMS_CATEGORY_OPTIONS.find((x) => x.value === a.category)?.label ?? a.category}</span>,
            <StatusPill key="st" text={STATUS_LABEL[a.status] ?? a.status} />,
            <span key="a">{a.author || "—"}</span>,
            <span key="p" className="text-xs">{a.publish_at ? `发布 ${a.publish_at.slice(0, 10)}` : a.scheduled_at ? `排期 ${a.scheduled_at.slice(0, 16).replace("T", " ")}` : "—"}</span>,
            <span key="v">{a.view_count}</span>,
            <span key="op" className="flex flex-wrap gap-2">
              {!a.deleted_at ? (
                <>
                  <Link href={`/admin/articles/${a.id}`} className="text-[#7cc4ff] hover:underline">编辑</Link>
                  <Link href={`/admin/articles/${a.id}/review`} className="text-[#7cc4ff] hover:underline">审核</Link>
                  {a.status === "draft" ? (
                    <button type="button" className="text-[#7cc4ff] hover:underline" onClick={() => void submitForReview(a.id)}>提交审核</button>
                  ) : null}
                  {a.status === "published" ? (
                    <a href={`/zh-CN/articles/${a.slug}`} target="_blank" rel="noreferrer" className="text-[#7cc4ff] hover:underline">前台 ↗</a>
                  ) : null}
                </>
              ) : null}
              {a.status === "published" && a.expires_at && Date.parse(a.expires_at) <= nowMs ? (
                <span className="text-red-300">已过期待复核</span>
              ) : null}
              {a.deleted_at ? (
                <button type="button" className="text-[#7cc4ff] hover:underline" onClick={() => void restoreArticle(a.id, a.slug)}>恢复</button>
              ) : (
                <button type="button" className="text-red-300 hover:underline" onClick={() => void deleteArticle(a.id, a.slug)}>删除</button>
              )}
            </span>,
          ])}
          />
        )}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPg} /> : null}
      {err ? <p className="mt-2 text-xs text-zinc-500">若提示表不存在，说明迁移 database/cms/migration-001-articles.sql 尚未应用到当前库（见 docs/CMS_GAP_ASSESSMENT.md §4）。</p> : null}
    </div>
  );
}
