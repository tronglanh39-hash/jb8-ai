"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, Btn, Check, Err, Field, Area, isHttpUrl, Ok, Pager, SearchInput, SelectField, useDirtyGuard, useErr, type PageData } from "../client";
import { Card, ConfirmDialog, EmptyState, ErrorState, PageHead, Section, SkeletonTable, StatusPill, Table, Tabs } from "../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface FunSite {
  id: string; slug: string; title: string; summary: string; url: string; category: string;
  cover_color: string; views: number; likes: number; featured: number; status: string;
  sort_order: number; source: string; submitter: string; review_note: string; deleted_at: string | null;
}
interface Report {
  id: string; site_id: string; site_title: string; site_slug: string; reason: string;
  evidence: string; reporter: string; status: string; resolution: string; created_at: string;
}

const FUN_EMPTY = { slug: "", title: "", summary: "", url: "", category: "tools", cover_color: "#7C5CFF", sort_order: "", featured: false };

type Tab = "fun" | "reports";

/** 趣站资讯：趣分享 CRUD + 审核、举报处理（两个页签）。
 * 文章管理已合并到 /admin/articles（文章 CMS，2026-11-28 合并）；
 * 法律页新建入口说明见 /admin/articles（分类 legal 的文章发布后即为法律页）。
 * UI 文案走词典 lib/admin-i18n.ts 的 sites 分区（wave ⑤ 第 2 批 I 组）。 */
export default function AdminSitesPage() {
  const t = getAdminDict(resolveAdminLocale()).sites;
  // 支持总览 / 通知 / 导航以 ?tab=fun 深链进入对应子标签（懒初始化）。
  const [tab, setTab] = useState<Tab>(() => {
    if (typeof window === "undefined") return "fun";
    const t = new URLSearchParams(window.location.search).get("tab");
    return t === "fun" || t === "reports" ? t : "fun";
  });
  const [fun, setFun] = useState<PageData<FunSite> | null>(null);
  const [reports, setReports] = useState<PageData<Report> | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [deleted, setDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const [funForm, setFunForm] = useState(FUN_EMPTY);
  const [funEdit, setFunEdit] = useState<string | null>(null);
  const [showFunForm, setShowFunForm] = useState(false);
  const [reviewNote, setReviewNote] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [confirm, setConfirm] = useState<
    | { kind: "fun"; id: string; title: string; desc: string }
    | { kind: "review"; id: string; action: string; title: string; desc: string }
    | { kind: "report"; id: string; statusNext: string; title: string; desc: string }
    | null
  >(null);
  const { err, setErr, run } = useErr();
  /** 趣站分类最小可用维护（B 组，2026-12-01，审计 §5 标准1）：无独立分类表，
   * 下拉选项取自已加载的趣站数据累积的分类集合 + 当前表单值；不新建表、不写迁移。 */
  const [knownCategories, setKnownCategories] = useState<string[]>(["tools"]);
  // F2 G3：未保存离开提醒（趣站表单、审核备注）。
  // 打开表单瞬间抓一次快照（新建=空表单，编辑=原值），之后与快照比对。
  const useFormOrig = <T,>(show: boolean, form: T, empty: T) => {
    const [orig, setOrig] = useState<T>(empty);
    const prevShow = useRef(false);
    useEffect(() => {
      if (show && !prevShow.current) setOrig(form);
      prevShow.current = show;
    }, [show, form]);
    return orig;
  };
  const funOrig = useFormOrig(showFunForm, funForm, FUN_EMPTY);
  const { guard, discardDialog } = useDirtyGuard(
    (showFunForm && JSON.stringify(funForm) !== JSON.stringify(funOrig)) ||
    reviewNote.trim() !== "",
  );

  const loadFun = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const sp = new URLSearchParams({ page: String(page), limit: "20" });
      if (q) sp.set("q", q);
      if (status) sp.set("status", status);
      if (deleted) sp.set("deleted", "1");
      const data = await api<PageData<FunSite>>(`/api/admin/fun-sites?${sp}`);
      setFun(data);
      setKnownCategories((prev) => Array.from(new Set([...prev, ...data.items.map((s) => s.category).filter(Boolean)])));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [page, q, status, deleted, t]);
  const loadReports = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      setReports(await api<PageData<Report>>(`/api/admin/fun-sites/reports?page=${page}&limit=20`));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [page, t]);

  useEffect(() => {
    if (tab === "fun") void run(loadFun);
    if (tab === "reports") void run(loadReports);
  }, [tab, loadFun, loadReports, run]);

  async function submitFun(e: React.FormEvent) {
    e.preventDefault();
    const payload = { ...funForm, sort_order: funForm.sort_order ? Number(funForm.sort_order) : 0 };
    const saved = await run(async () => {
      if (funEdit) return api(`/api/admin/fun-sites/${funEdit}`, { method: "PATCH", body: JSON.stringify(payload) });
      return api("/api/admin/fun-sites", { method: "POST", body: JSON.stringify(payload) });
    });
    if (!saved) return;
    setOkMsg(funEdit ? t.updated : t.created);
    setShowFunForm(false);
    await loadFun();
  }

  async function review(id: string, action: string, title: string) {
    if (action !== "approve" && !reviewNote.trim()) { setErr(t.reviewNoteRequired); return; }
    const actionLabel = t.reviewActionLabels[action] ?? action;
    setConfirm({
      kind: "review", id, action,
      title: t.confirmReviewTitle(actionLabel, title),
      desc: action === "approve"
        ? t.approveDesc
        : t.reviewNoteDesc(reviewNote.trim()),
    });
  }

  async function handleReport(r: Report, statusNext: string) {
    setConfirm({
      kind: "report", id: r.id, statusNext,
      title: t.confirmReportTitle(t.reportStatusLabels[statusNext] ?? statusNext),
      desc: t.reportDesc(r.site_title || r.site_slug, r.reason),
    });
  }

  async function doConfirm() {
    if (!confirm) return;
    const c = confirm;
    setConfirm(null);
    if (c.kind === "fun") {
      await run(async () => {
        await api(`/api/admin/fun-sites/${c.id}`, { method: "DELETE" });
        setOkMsg(t.deleted);
        await loadFun();
      });
      return;
    }
    if (c.kind === "review") {
      await run(async () => {
        await api(`/api/admin/fun-sites/${c.id}/review`, { method: "POST", body: JSON.stringify({ action: c.action, note: reviewNote }) });
        setOkMsg(t.reviewSubmitted(t.reviewActionLabels[c.action] ?? c.action));
        setReviewNote("");
        await loadFun();
      });
      return;
    }
    await run(async () => {
      await api(`/api/admin/fun-sites/reports/${c.id}`, { method: "PATCH", body: JSON.stringify({ status: c.statusNext }) });
      setOkMsg(t.reportUpdated);
      await loadReports();
    });
  }

  const formCard = "mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 shadow-[0_8px_30px_rgba(2,6,23,0.45)] sm:grid-cols-2";

  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
        source="D1 · /api/admin/fun-sites"
      />
      <div className="mt-5">
        <Tabs<Tab>
          value={tab}
          onChange={(v) => guard(() => { setTab(v); setPage(1); setQ(""); setStatus(""); setDeleted(false); })}
          tabs={[
            { value: "fun", label: t.tabFun, count: fun?.total },
            { value: "reports", label: t.tabReports, count: reports?.total },
          ]}
        />
      </div>
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}

      {tab === "fun" ? (
        <>
          <Card className="mt-6 flex flex-wrap items-end gap-3 p-4">
            <div className="w-full sm:w-64">
              <label className="mb-1 block text-sm font-medium text-zinc-200">{t.searchLabel}</label>
              <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t.searchPlaceholder} />
            </div>
            <div className="w-40">
              <SelectField label={t.statusFilter} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
                options={[{ value: "", label: t.allStatuses }, ...Object.entries(t.statusLabels).map(([value, label]) => ({ value, label }))]} />
            </div>
            <Check label={t.onlyDeleted} checked={deleted} onChange={(v) => { setDeleted(v); setPage(1); }} />
            {/* 趣分享前台入口已下线：新增的趣站不会在前台展示，按钮禁用，仅可管理历史数据。 */}
            <Btn disabled title={t.addDisabledTitle}>{t.addFunSite}</Btn>
          </Card>
          {showFunForm ? (
            <form onSubmit={submitFun} className={formCard}>
              <h3 className="text-base font-semibold text-white sm:col-span-2">{funEdit ? t.editFunSite : t.newFunSite}</h3>
              <Field label="Slug" value={funForm.slug} onChange={(v) => setFunForm({ ...funForm, slug: v })} required />
              <Field label={t.fieldTitle} value={funForm.title} onChange={(v) => setFunForm({ ...funForm, title: v })} required />
              <Field
                label={t.fieldUrl}
                value={funForm.url}
                onChange={(v) => setFunForm({ ...funForm, url: v })}
                placeholder="https://"
                required
                error={funForm.url && !isHttpUrl(funForm.url) ? t.urlError : undefined}
                hint={t.urlHint}
              />
              <SelectField label={t.fieldCategory} value={funForm.category} onChange={(v) => setFunForm({ ...funForm, category: v })}
                options={Array.from(new Set([...knownCategories, funForm.category].filter(Boolean))).map((c) => ({ value: c, label: c }))}
                hint={t.categoryHint} />
              <div>
                <Field label={t.fieldCoverColor} value={funForm.cover_color} onChange={(v) => setFunForm({ ...funForm, cover_color: v })} hint={t.coverColorHint} />
                <input type="color" aria-label={t.coverColorAria} value={/^#[0-9A-Fa-f]{6}$/.test(funForm.cover_color) ? funForm.cover_color : "#7C5CFF"} onChange={(e) => setFunForm({ ...funForm, cover_color: e.target.value })} className="mt-2 h-9 w-16 cursor-pointer rounded-lg border border-white/10 bg-[#050914]" />
              </div>
              <Field label={t.fieldSort} value={funForm.sort_order} onChange={(v) => setFunForm({ ...funForm, sort_order: v })} type="number" />
              <div className="sm:col-span-2"><Area label={t.fieldSummary} value={funForm.summary} onChange={(v) => setFunForm({ ...funForm, summary: v })} /></div>
              <Check label={t.featured} checked={funForm.featured} onChange={(v) => setFunForm({ ...funForm, featured: v })} />
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">{t.save}</Btn>
                <Btn kind="ghost" onClick={() => guard(() => setShowFunForm(false))}>{t.cancel}</Btn>
              </div>
            </form>
          ) : null}
          <div className="mt-4 max-w-md">
            <Field label={t.reviewNoteLabel} value={reviewNote} onChange={setReviewNote} placeholder={t.reviewNotePlaceholder} />
          </div>
          <Section title={fun ? t.listTitle(fun.total) : t.listTitleEmpty} desc={t.listDesc}>
            <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
              {t.sunsetNotice}
            </div>
            {loading ? <SkeletonTable rows={5} cols={7} /> : loadErr ? <ErrorState text={loadErr} onRetry={() => void loadFun()} /> : fun && fun.items.length > 0 ? (
              <Table
                headers={[t.colTitle, t.colCategory, t.colStatus, t.colViews, t.colLikes, t.colSource, t.colActions]}
                rows={fun.items.map((s) => [
                  <span key="t" className="font-medium">{s.title}{s.featured === 1 ? (<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true" className="ml-1 inline-block align-[-1px] text-amber-300"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" /></svg>) : ""}</span>,
                  s.category, <StatusPill key="st" text={t.statusLabels[s.status] ?? s.status} />,
                  String(s.views), String(s.likes), s.source || "—",
                  <span key="op" className="flex flex-wrap gap-2">
                    {s.deleted_at ? (
                      <Btn kind="subtle" onClick={() => run(async () => { await api(`/api/admin/fun-sites/${s.id}/restore`, { method: "POST" }); setOkMsg(t.restored); await loadFun(); })}>{t.restore}</Btn>
                    ) : (
                      <>
                        <Btn kind="subtle" onClick={() => { setFunForm({ slug: s.slug, title: s.title, summary: s.summary, url: s.url, category: s.category, cover_color: s.cover_color, sort_order: String(s.sort_order), featured: s.featured === 1 }); setFunEdit(s.id); setShowFunForm(true); }}>{t.edit}</Btn>
                        <Btn kind="subtle" onClick={() => review(s.id, "approve", s.title)}>{t.reviewActionLabels.approve}</Btn>
                        <Btn kind="subtle" onClick={() => review(s.id, "changes_requested", s.title)}>{t.reviewActionLabels.changes_requested}</Btn>
                        <Btn kind="subtle" onClick={() => review(s.id, "reject", s.title)}>{t.reviewActionLabels.reject}</Btn>
                        <Btn kind="danger" onClick={() => setConfirm({ kind: "fun", id: s.id, title: t.confirmDeleteTitle(s.title), desc: t.deleteDesc })}>{t.delete}</Btn>
                      </>
                    )}
                  </span>,
                ])}
              />
            ) : <EmptyState title={t.emptyFunTitle} desc={t.emptyFunDesc} action={<Btn disabled title={t.addDisabledTitle}>{t.addFunSite}</Btn>} />}
          </Section>
          {fun ? <Pager page={fun.page} pages={fun.pages} total={fun.total} onPage={setPage} /> : null}
        </>
      ) : null}

      {tab === "reports" ? (
        <Section title={reports ? t.reportListTitle(reports.total) : t.reportListTitleEmpty} desc={t.reportListDesc}>
          {loading ? <SkeletonTable rows={5} cols={6} /> : loadErr ? <ErrorState text={loadErr} onRetry={() => void loadReports()} /> : reports && reports.items.length > 0 ? (
            <Table
              headers={[t.colSite, t.colReason, t.colReporter, t.colStatus, t.colTime, t.colActions]}
              rows={reports.items.map((r) => [
                r.site_title || r.site_slug, r.reason, r.reporter || "—",
                <StatusPill key="st" text={t.reportStatusLabels[r.status] ?? r.status} />, r.created_at.slice(0, 19).replace("T", " "),
                <span key="op" className="flex flex-wrap gap-2">
                  <Btn kind="subtle" onClick={() => handleReport(r, "reviewing")}>{t.reportStatusLabels.reviewing}</Btn>
                  <Btn kind="subtle" onClick={() => handleReport(r, "resolved")}>{t.reportStatusLabels.resolved}</Btn>
                  <Btn kind="subtle" onClick={() => handleReport(r, "dismissed")}>{t.reportStatusLabels.dismissed}</Btn>
                </span>,
              ])}
            />
          ) : <EmptyState title={t.emptyReportTitle} desc={t.emptyReportDesc} />}
          {reports ? <Pager page={reports.page} pages={reports.pages} total={reports.total} onPage={setPage} /> : null}
        </Section>
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.title ?? ""}
        desc={confirm?.desc}
        confirmLabel={confirm?.kind === "review" ? t.confirmReview : confirm?.kind === "report" ? t.confirmReport : t.confirmDelete}
        onConfirm={doConfirm}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
