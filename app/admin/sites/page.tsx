"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Check, Err, Field, Area, Ok, Pager, SelectField, useErr, type PageData } from "../client";
import { PageHead, Section, StatusPill, Table } from "../ui";

interface FunSite {
  id: string; slug: string; title: string; summary: string; url: string; category: string;
  cover_color: string; views: number; likes: number; featured: number; status: string;
  sort_order: number; source: string; submitter: string; review_note: string; deleted_at: string | null;
}
interface Report {
  id: string; site_id: string; site_title: string; site_slug: string; reason: string;
  evidence: string; reporter: string; status: string; resolution: string; created_at: string;
}
interface Article {
  id: string; slug: string; title: string; body: string; category: string;
  cover_color: string; status: string; published_at: string | null; deleted_at: string | null;
}

const FUN_EMPTY = { slug: "", title: "", summary: "", url: "", category: "tools", cover_color: "#7C5CFF", sort_order: "", featured: false };
const ART_EMPTY = { slug: "", title: "", body: "", category: "announcements", cover_color: "#7C5CFF", status: "draft" };
const STATUS_LABEL: Record<string, string> = { pending: "待审核", approved: "已通过", rejected: "已驳回", changes_requested: "要求修改" };

/** 趣站资讯：趣站 CRUD + 审核、举报处理、资讯文章 CRUD（三个页签）。 */
export default function AdminSitesPage() {
  const [tab, setTab] = useState<"fun" | "reports" | "articles">("fun");
  const [fun, setFun] = useState<PageData<FunSite> | null>(null);
  const [reports, setReports] = useState<PageData<Report> | null>(null);
  const [articles, setArticles] = useState<PageData<Article> | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [deleted, setDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const [funForm, setFunForm] = useState(FUN_EMPTY);
  const [funEdit, setFunEdit] = useState<string | null>(null);
  const [showFunForm, setShowFunForm] = useState(false);
  const [artForm, setArtForm] = useState(ART_EMPTY);
  const [artEdit, setArtEdit] = useState<string | null>(null);
  const [showArtForm, setShowArtForm] = useState(false);
  const [artSelected, setArtSelected] = useState<string[]>([]);
  const [reviewNote, setReviewNote] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const { err, setErr, run } = useErr();

  const loadFun = useCallback(async () => {
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (q) sp.set("q", q);
    if (status) sp.set("status", status);
    if (deleted) sp.set("deleted", "1");
    setFun(await api<PageData<FunSite>>(`/api/admin/fun-sites?${sp}`));
  }, [page, q, status, deleted]);
  const loadReports = useCallback(async () => {
    setReports(await api<PageData<Report>>(`/api/admin/fun-sites/reports?page=${page}&limit=20`));
  }, [page]);
  const loadArticles = useCallback(async () => {
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (q) sp.set("q", q);
    if (status) sp.set("status", status);
    if (deleted) sp.set("deleted", "1");
    setArticles(await api<PageData<Article>>(`/api/admin/articles?${sp}`));
    setArtSelected([]);
  }, [page, q, status, deleted]);

  useEffect(() => {
    if (tab === "fun") run(loadFun);
    if (tab === "reports") run(loadReports);
    if (tab === "articles") run(loadArticles);
  }, [tab, loadFun, loadReports, loadArticles, run]);

  async function submitFun(e: React.FormEvent) {
    e.preventDefault();
    const payload = { ...funForm, sort_order: funForm.sort_order ? Number(funForm.sort_order) : 0 };
    const saved = await run(async () => {
      if (funEdit) return api(`/api/admin/fun-sites/${funEdit}`, { method: "PATCH", body: JSON.stringify(payload) });
      return api("/api/admin/fun-sites", { method: "POST", body: JSON.stringify(payload) });
    });
    if (!saved) return;
    setOkMsg(funEdit ? "趣站已更新。" : "趣站已新增（默认待审核，审核通过后才公开）。");
    setShowFunForm(false);
    await loadFun();
  }

  async function review(id: string, action: string) {
    if (action !== "approve" && !reviewNote.trim()) { setErr("驳回或要求修改时须填写审核意见"); return; }
    await run(async () => {
      await api(`/api/admin/fun-sites/${id}/review`, { method: "POST", body: JSON.stringify({ action, note: reviewNote }) });
      setOkMsg("审核已提交。");
      setReviewNote("");
      await loadFun();
    });
  }

  async function removeFun(s: FunSite) {
    if (!window.confirm(`确定删除趣站「${s.title}」吗？将软删除，可恢复。`)) return;
    await run(async () => {
      await api(`/api/admin/fun-sites/${s.id}`, { method: "DELETE" });
      setOkMsg("趣站已删除（软删除，可恢复）。");
      await loadFun();
    });
  }

  async function handleReport(r: Report, statusNext: string) {
    await run(async () => {
      await api(`/api/admin/fun-sites/reports/${r.id}`, { method: "PATCH", body: JSON.stringify({ status: statusNext }) });
      setOkMsg("举报处理状态已更新。");
      await loadReports();
    });
  }

  async function submitArt(e: React.FormEvent) {
    e.preventDefault();
    const saved = await run(async () => {
      if (artEdit) return api(`/api/admin/articles/${artEdit}`, { method: "PATCH", body: JSON.stringify(artForm) });
      return api("/api/admin/articles", { method: "POST", body: JSON.stringify(artForm) });
    });
    if (!saved) return;
    setOkMsg(artEdit ? "文章已更新。" : "文章已新增。");
    setShowArtForm(false);
    await loadArticles();
  }

  async function batchArt(action: string) {
    if (artSelected.length === 0) { setErr("请先勾选要批量操作的文章"); return; }
    const r = await run(() => api<{ succeeded: number; failed: number }>("/api/admin/articles/batch", {
      method: "POST", body: JSON.stringify({ ids: artSelected, action }),
    }));
    if (!r) return;
    setOkMsg(`批量操作完成：成功 ${r.succeeded} 条，失败 ${r.failed} 条。`);
    await loadArticles();
  }

  const tabs = [
    { k: "fun" as const, label: "趣站" },
    { k: "reports" as const, label: "举报处理" },
    { k: "articles" as const, label: "资讯文章" },
  ];

  return (
    <div>
      <PageHead title="趣站资讯" intro="管理趣站分类、内容、投稿审核、评论举报与资讯文章发布。投稿必须经后台审核通过后才展示；资讯不编造新闻。" />
      <div className="mt-4 flex gap-2">
        {tabs.map((t) => (
          <Btn key={t.k} kind={tab === t.k ? "primary" : "subtle"} onClick={() => { setTab(t.k); setPage(1); setQ(""); setStatus(""); setDeleted(false); }}>
            {t.label}
          </Btn>
        ))}
      </div>
      <Err text={err} />
      <Ok text={okMsg} />

      {tab === "fun" ? (
        <>
          <div className="mt-6 flex flex-wrap items-end gap-3">
            <div className="w-56"><Field label="搜索（标题/slug）" value={q} onChange={(v) => { setQ(v); setPage(1); }} /></div>
            <div className="w-40">
              <SelectField label="审核状态" value={status} onChange={(v) => { setStatus(v); setPage(1); }}
                options={[{ value: "", label: "全部" }, ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))]} />
            </div>
            <Check label="仅看已删除" checked={deleted} onChange={(v) => { setDeleted(v); setPage(1); }} />
            <Btn onClick={() => { setFunForm(FUN_EMPTY); setFunEdit(null); setShowFunForm(true); }}>+ 新增趣站</Btn>
          </div>
          {showFunForm ? (
            <form onSubmit={submitFun} className="mt-6 grid gap-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:grid-cols-2">
              <h3 className="text-base font-semibold sm:col-span-2">{funEdit ? "编辑趣站" : "新增趣站"}</h3>
              <Field label="Slug" value={funForm.slug} onChange={(v) => setFunForm({ ...funForm, slug: v })} required />
              <Field label="标题" value={funForm.title} onChange={(v) => setFunForm({ ...funForm, title: v })} required />
              <Field label="链接" value={funForm.url} onChange={(v) => setFunForm({ ...funForm, url: v })} placeholder="https://" required />
              <Field label="分类" value={funForm.category} onChange={(v) => setFunForm({ ...funForm, category: v })} required />
              <Field label="封面色" value={funForm.cover_color} onChange={(v) => setFunForm({ ...funForm, cover_color: v })} />
              <Field label="排序" value={funForm.sort_order} onChange={(v) => setFunForm({ ...funForm, sort_order: v })} type="number" />
              <div className="sm:col-span-2"><Area label="简介" value={funForm.summary} onChange={(v) => setFunForm({ ...funForm, summary: v })} /></div>
              <Check label="精选" checked={funForm.featured} onChange={(v) => setFunForm({ ...funForm, featured: v })} />
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">保存</Btn>
                <Btn kind="ghost" onClick={() => setShowFunForm(false)}>取消</Btn>
              </div>
            </form>
          ) : null}
          <div className="mt-4 max-w-md">
            <Field label="审核意见（驳回 / 要求修改时必填，写在点审核按钮前）" value={reviewNote} onChange={setReviewNote} placeholder="审核意见…" />
          </div>
          <Section title={`趣站内容（共 ${fun?.total ?? 0} 条）`}>
            {fun && fun.items.length > 0 ? (
              <Table
                headers={["标题", "分类", "审核状态", "浏览", "点赞", "来源", "操作"]}
                rows={fun.items.map((s) => [
                  s.title, s.category, <StatusPill key="st" text={STATUS_LABEL[s.status] ?? s.status} />,
                  String(s.views), String(s.likes), s.source,
                  <span key="op" className="flex flex-wrap gap-2">
                    {s.deleted_at ? (
                      <Btn kind="subtle" onClick={() => run(async () => { await api(`/api/admin/fun-sites/${s.id}/restore`, { method: "POST" }); setOkMsg("趣站已恢复。"); await loadFun(); })}>恢复</Btn>
                    ) : (
                      <>
                        <Btn kind="subtle" onClick={() => { setFunForm({ slug: s.slug, title: s.title, summary: s.summary, url: s.url, category: s.category, cover_color: s.cover_color, sort_order: String(s.sort_order), featured: s.featured === 1 }); setFunEdit(s.id); setShowFunForm(true); }}>编辑</Btn>
                        <Btn kind="subtle" onClick={() => review(s.id, "approve")}>通过</Btn>
                        <Btn kind="subtle" onClick={() => review(s.id, "changes_requested")}>要求修改</Btn>
                        <Btn kind="subtle" onClick={() => review(s.id, "reject")}>驳回</Btn>
                        <Btn kind="danger" onClick={() => removeFun(s)}>删除</Btn>
                      </>
                    )}
                  </span>,
                ])}
              />
            ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无趣站。</p>}
          </Section>
          {fun ? <Pager page={fun.page} pages={fun.pages} total={fun.total} onPage={setPage} /> : null}
        </>
      ) : null}

      {tab === "reports" ? (
        <Section title={`举报列表（共 ${reports?.total ?? 0} 条）`}>
          {reports && reports.items.length > 0 ? (
            <Table
              headers={["趣站", "举报原因", "举报人", "状态", "时间", "操作"]}
              rows={reports.items.map((r) => [
                r.site_title || r.site_slug, r.reason, r.reporter || "—",
                <StatusPill key="st" text={r.status} />, r.created_at.slice(0, 19).replace("T", " "),
                <span key="op" className="flex flex-wrap gap-2">
                  <Btn kind="subtle" onClick={() => handleReport(r, "reviewing")}>处理中</Btn>
                  <Btn kind="subtle" onClick={() => handleReport(r, "resolved")}>已解决</Btn>
                  <Btn kind="subtle" onClick={() => handleReport(r, "dismissed")}>驳回举报</Btn>
                </span>,
              ])}
            />
          ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无举报。</p>}
          {reports ? <Pager page={reports.page} pages={reports.pages} total={reports.total} onPage={setPage} /> : null}
        </Section>
      ) : null}

      {tab === "articles" ? (
        <>
          <div className="mt-6 flex flex-wrap items-end gap-3">
            <div className="w-56"><Field label="搜索（标题/slug）" value={q} onChange={(v) => { setQ(v); setPage(1); }} /></div>
            <div className="w-40">
              <SelectField label="状态" value={status} onChange={(v) => { setStatus(v); setPage(1); }}
                options={[{ value: "", label: "全部" }, { value: "draft", label: "草稿" }, { value: "published", label: "已发布" }, { value: "archived", label: "已归档" }]} />
            </div>
            <Check label="仅看已删除" checked={deleted} onChange={(v) => { setDeleted(v); setPage(1); }} />
            <Btn onClick={() => { setArtForm(ART_EMPTY); setArtEdit(null); setShowArtForm(true); }}>+ 新增文章</Btn>
          </div>
          {showArtForm ? (
            <form onSubmit={submitArt} className="mt-6 grid gap-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:grid-cols-2">
              <h3 className="text-base font-semibold sm:col-span-2">{artEdit ? "编辑文章" : "新增文章"}</h3>
              <Field label="Slug" value={artForm.slug} onChange={(v) => setArtForm({ ...artForm, slug: v })} required />
              <Field label="标题" value={artForm.title} onChange={(v) => setArtForm({ ...artForm, title: v })} required />
              <Field label="分类" value={artForm.category} onChange={(v) => setArtForm({ ...artForm, category: v })} />
              <Field label="封面色" value={artForm.cover_color} onChange={(v) => setArtForm({ ...artForm, cover_color: v })} />
              <SelectField label="状态" value={artForm.status} onChange={(v) => setArtForm({ ...artForm, status: v })}
                options={[{ value: "draft", label: "草稿" }, { value: "published", label: "已发布" }, { value: "archived", label: "已归档" }]} />
              <div className="sm:col-span-2"><Area label="正文" value={artForm.body} onChange={(v) => setArtForm({ ...artForm, body: v })} rows={6} /></div>
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">保存</Btn>
                <Btn kind="ghost" onClick={() => setShowArtForm(false)}>取消</Btn>
              </div>
            </form>
          ) : null}
          <Section title={`资讯文章（共 ${articles?.total ?? 0} 篇）`}>
            {articles && articles.items.length > 0 ? (
              <Table
                headers={["", "标题", "分类", "状态", "发布时间", "操作"]}
                rows={articles.items.map((a) => [
                  <input key="c" type="checkbox" checked={artSelected.includes(a.id)} onChange={(e) => setArtSelected((s) => e.target.checked ? [...s, a.id] : s.filter((x) => x !== a.id))} className="h-4 w-4 accent-sky-500" />,
                  a.title, a.category, <StatusPill key="st" text={a.status} />, a.published_at ? a.published_at.slice(0, 10) : "—",
                  <span key="op" className="flex flex-wrap gap-2">
                    {a.deleted_at ? (
                      <Btn kind="subtle" onClick={() => run(async () => { await api(`/api/admin/articles/${a.id}/restore`, { method: "POST" }); setOkMsg("文章已恢复。"); await loadArticles(); })}>恢复</Btn>
                    ) : (
                      <>
                        <Btn kind="subtle" onClick={() => { setArtForm({ slug: a.slug, title: a.title, body: a.body, category: a.category, cover_color: a.cover_color, status: a.status }); setArtEdit(a.id); setShowArtForm(true); }}>编辑</Btn>
                        <Btn kind="danger" onClick={() => run(async () => { if (!window.confirm(`确定删除文章「${a.title}」吗？将软删除，可恢复。`)) return; await api(`/api/admin/articles/${a.id}`, { method: "DELETE" }); setOkMsg("文章已删除。"); await loadArticles(); })}>删除</Btn>
                      </>
                    )}
                  </span>,
                ])}
              />
            ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无文章。</p>}
          </Section>
          <div className="mt-4 flex flex-wrap gap-2">
            <Btn kind="subtle" onClick={() => batchArt("publish")}>批量发布（{artSelected.length}）</Btn>
            <Btn kind="subtle" onClick={() => batchArt("archive")}>批量归档（{artSelected.length}）</Btn>
            <Btn kind="subtle" onClick={() => batchArt("draft")}>批量转草稿（{artSelected.length}）</Btn>
          </div>
          {articles ? <Pager page={articles.page} pages={articles.pages} total={articles.total} onPage={setPage} /> : null}
        </>
      ) : null}
    </div>
  );
}
