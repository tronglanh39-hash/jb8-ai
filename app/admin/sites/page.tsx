"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, Btn, Check, Err, Field, Area, isHttpUrl, Ok, Pager, SearchInput, SelectField, useDirtyGuard, useErr, type PageData } from "../client";
import { Card, ConfirmDialog, EmptyState, PageHead, Section, StatusPill, Table, Tabs } from "../ui";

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
const STATUS_LABEL: Record<string, string> = { pending: "待审核", approved: "已通过", rejected: "已驳回", changes_requested: "要求修改" };

type Tab = "fun" | "reports";

/** 趣站资讯：趣分享 CRUD + 审核、举报处理（两个页签）。
 * 文章管理已合并到 /admin/articles（文章 CMS，2026-11-28 合并）；
 * 法律页新建入口说明见 /admin/articles（分类 legal 的文章发布后即为法律页）。 */
export default function AdminSitesPage() {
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
  const [confirm, setConfirm] = useState<{ kind: "fun"; id: string; title: string; desc: string } | null>(null);
  const { err, setErr, run } = useErr();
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
  useDirtyGuard(
    (showFunForm && JSON.stringify(funForm) !== JSON.stringify(funOrig)) ||
    reviewNote.trim() !== "",
  );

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

  useEffect(() => {
    if (tab === "fun") run(loadFun);
    if (tab === "reports") run(loadReports);
  }, [tab, loadFun, loadReports, run]);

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

  async function handleReport(r: Report, statusNext: string) {
    await run(async () => {
      await api(`/api/admin/fun-sites/reports/${r.id}`, { method: "PATCH", body: JSON.stringify({ status: statusNext }) });
      setOkMsg("举报处理状态已更新。");
      await loadReports();
    });
  }

  async function doConfirm() {
    if (!confirm) return;
    const c = confirm;
    setConfirm(null);
    await run(async () => {
      await api(`/api/admin/fun-sites/${c.id}`, { method: "DELETE" });
      setOkMsg("趣站已删除（软删除，可恢复）。");
      await loadFun();
    });
  }

  const formCard = "mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 shadow-[0_8px_30px_rgba(2,6,23,0.45)] sm:grid-cols-2";

  return (
    <div>
      <PageHead
        title="趣站资讯"
        intro="管理趣站分类、内容、投稿审核与评论举报。投稿必须经后台审核通过后才展示；资讯不编造新闻。文章管理已移至“文章 CMS”。"
        source="D1 · /api/admin/fun-sites"
      />
      <div className="mt-5">
        <Tabs<Tab>
          value={tab}
          onChange={(v) => { setTab(v); setPage(1); setQ(""); setStatus(""); setDeleted(false); }}
          tabs={[
            { value: "fun", label: "趣分享", count: fun?.total },
            { value: "reports", label: "举报处理", count: reports?.total },
          ]}
        />
      </div>
      <Err text={err} />
      <Ok text={okMsg} />

      {tab === "fun" ? (
        <>
          <Card className="mt-6 flex flex-wrap items-end gap-3 p-4">
            <div className="w-full sm:w-64">
              <label className="mb-1 block text-sm font-medium text-zinc-200">搜索（标题 / slug）</label>
              <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="搜索趣站标题或 slug…" />
            </div>
            <div className="w-40">
              <SelectField label="审核状态" value={status} onChange={(v) => { setStatus(v); setPage(1); }}
                options={[{ value: "", label: "全部" }, ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))]} />
            </div>
            <Check label="仅看已删除" checked={deleted} onChange={(v) => { setDeleted(v); setPage(1); }} />
            <Btn onClick={() => { setFunForm(FUN_EMPTY); setFunEdit(null); setShowFunForm(true); }}>+ 新增趣站</Btn>
          </Card>
          {showFunForm ? (
            <form onSubmit={submitFun} className={formCard}>
              <h3 className="text-base font-semibold text-white sm:col-span-2">{funEdit ? "编辑趣站" : "新增趣站"}</h3>
              <Field label="Slug" value={funForm.slug} onChange={(v) => setFunForm({ ...funForm, slug: v })} required />
              <Field label="标题" value={funForm.title} onChange={(v) => setFunForm({ ...funForm, title: v })} required />
              <Field
                label="链接"
                value={funForm.url}
                onChange={(v) => setFunForm({ ...funForm, url: v })}
                placeholder="https://"
                required
                error={funForm.url && !isHttpUrl(funForm.url) ? "须为 http(s) 开头的完整 URL。" : undefined}
                hint="提交前会做重复网址与恶意链接检测。"
              />
              <Field label="分类" value={funForm.category} onChange={(v) => setFunForm({ ...funForm, category: v })} required hint="分类目前为自由文本（无独立分类维护表，见前后台对应表缺口）；填已有的分类名可归到同组。" />
              <div>
                <Field label="封面色" value={funForm.cover_color} onChange={(v) => setFunForm({ ...funForm, cover_color: v })} hint="填 #RRGGBB，或用右侧取色器选择。" />
                <input type="color" aria-label="封面色取色器" value={/^#[0-9A-Fa-f]{6}$/.test(funForm.cover_color) ? funForm.cover_color : "#7C5CFF"} onChange={(e) => setFunForm({ ...funForm, cover_color: e.target.value })} className="mt-2 h-9 w-16 cursor-pointer rounded-lg border border-white/10 bg-[#050914]" />
              </div>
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
          <Section title={`趣站内容（共 ${fun?.total ?? 0} 条）`} desc="浏览 / 点赞为真实统计；接入真实统计前前台不展示 0 值。">
            <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
              注意：趣分享前台入口已下线（/sites 路由已删除，提交接口返回 410），本页仅作历史数据管理；新增的趣站不会在前台展示。产品去留由用户定夺。
            </div>
            {fun && fun.items.length > 0 ? (
              <Table
                headers={["标题", "分类", "审核状态", "浏览", "点赞", "来源", "操作"]}
                rows={fun.items.map((s) => [
                  <span key="t" className="font-medium">{s.title}{s.featured === 1 ? " ★" : ""}</span>,
                  s.category, <StatusPill key="st" text={STATUS_LABEL[s.status] ?? s.status} />,
                  String(s.views), String(s.likes), s.source || "—",
                  <span key="op" className="flex flex-wrap gap-2">
                    {s.deleted_at ? (
                      <Btn kind="subtle" onClick={() => run(async () => { await api(`/api/admin/fun-sites/${s.id}/restore`, { method: "POST" }); setOkMsg("趣站已恢复。"); await loadFun(); })}>恢复</Btn>
                    ) : (
                      <>
                        <Btn kind="subtle" onClick={() => { setFunForm({ slug: s.slug, title: s.title, summary: s.summary, url: s.url, category: s.category, cover_color: s.cover_color, sort_order: String(s.sort_order), featured: s.featured === 1 }); setFunEdit(s.id); setShowFunForm(true); }}>编辑</Btn>
                        <Btn kind="subtle" onClick={() => review(s.id, "approve")}>通过</Btn>
                        <Btn kind="subtle" onClick={() => review(s.id, "changes_requested")}>要求修改</Btn>
                        <Btn kind="subtle" onClick={() => review(s.id, "reject")}>驳回</Btn>
                        <Btn kind="danger" onClick={() => setConfirm({ kind: "fun", id: s.id, title: `删除趣站「${s.title}」？`, desc: "将软删除，可恢复。" })}>删除</Btn>
                      </>
                    )}
                  </span>,
                ])}
              />
            ) : <EmptyState title="暂无趣站" desc="当前筛选条件下没有趣站记录。" action={<Btn onClick={() => { setFunForm(FUN_EMPTY); setFunEdit(null); setShowFunForm(true); }}>+ 新增趣站</Btn>} />}
          </Section>
          {fun ? <Pager page={fun.page} pages={fun.pages} total={fun.total} onPage={setPage} /> : null}
        </>
      ) : null}

      {tab === "reports" ? (
        <Section title={`举报列表（共 ${reports?.total ?? 0} 条）`} desc="举报处理：处理中 / 已解决 / 驳回举报。">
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
          ) : <EmptyState title="暂无举报" desc="还没有收到举报。" />}
          {reports ? <Pager page={reports.page} pages={reports.pages} total={reports.total} onPage={setPage} /> : null}
        </Section>
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.title ?? ""}
        desc={confirm?.desc}
        confirmLabel="确认删除"
        onConfirm={doConfirm}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
