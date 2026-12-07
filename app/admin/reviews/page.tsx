"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Area, Ok, Pager, SearchInput, SelectField, useDirtyGuard, useErr, type PageData } from "../client";
import { ConfirmDialog, EmptyState, ErrorState, PageHead, Section, StatusPill, Table, Tabs } from "../ui";
import { getAdminDict, resolveAdminLocale, type AdminDict } from "@/lib/admin-i18n";

interface Review {
  id: string; platform_slug: string; platform_name: string | null; rating: number;
  body: string; user_label: string; status: string; helpful_count: number;
  created_at: string; reply_count: number; open_reports: number;
}
interface Report {
  id: string; review_id: string; reason: string; reporter: string; status: string;
  created_at: string; platform_slug: string | null; rating: number | null;
  review_body: string | null; user_label: string | null; review_status: string | null;
}

/**
 * 评价审核（F2）：平台用户评价的审核入口。
 * 评价提交后一律 pending，只有 approved 才在前台展示并计入综合评分；
 * 此前无任何后台入口，批准只能直连 D1 SQL。另含管理员回复与举报处理。
 * UI 文案走词典 lib/admin-i18n.ts 的 reviews 分区（wave ⑤ 第 2 批 H 组）。
 */
export default function AdminReviewsPage() {
  const t = getAdminDict(resolveAdminLocale()).reviews;
  const [tab, setTab] = useState<"reviews" | "reports">("reviews");
  const { err, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
        source="D1 · platform_reviews / platform_review_replies / platform_review_reports"
      />
      <div className="mt-4">
        <Tabs<typeof tab>
          tabs={[
            { value: "reviews", label: t.tabReviews },
            { value: "reports", label: t.tabReports },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      <Err text={err} />
      <Ok text={okMsg} />
      {tab === "reviews" ? <ReviewsTab t={t} run={run} setOk={setOkMsg} /> : <ReportsTab t={t} run={run} setOk={setOkMsg} />}
    </div>
  );
}

type RunFn = <T>(fn: () => Promise<T>) => Promise<T | null>;
type ReviewsDict = AdminDict["reviews"];

function ReviewsTab({ t, run, setOk }: { t: ReviewsDict; run: RunFn; setOk: (s: string) => void }) {
  const [data, setData] = useState<(PageData<Review> & { counts: Record<string, number>; reportsOpen: number }) | null>(null);
  const [status, setStatus] = useState("pending");
  const [platform, setPlatform] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [replying, setReplying] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  // E 组：已发官方回复的编辑/删除。列表接口只返回 reply_count、不返回回复
  // 正文与回复 id，故编辑/删除针对该评价最新一条官方回复（见 reply 路由
  // PATCH/DELETE 注释）；编辑框须重新输入完整内容，无法预填原文。
  const [editingReply, setEditingReply] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [deleteReply, setDeleteReply] = useState<Review | null>(null);
  // F2 G3：官方回复写了一半未发布时离开提醒；编辑草稿同样守卫。
  const { guard, discardDialog } = useDirtyGuard(
    (replying !== null && replyText.trim() !== "") || (editingReply !== null && editText.trim() !== ""),
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const sp = new URLSearchParams({ page: String(page), limit: "20" });
      if (status) sp.set("status", status);
      if (platform) sp.set("platform_slug", platform);
      if (q) sp.set("q", q);
      setData(await api<PageData<Review> & { counts: Record<string, number>; reportsOpen: number }>(`/api/admin/reviews?${sp}`));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [page, status, platform, q, t]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function moderate(r: Review, action: "approve" | "reject") {
    const reason = action === "reject" ? window.prompt(t.rejectReasonPrompt(r.body)) : undefined;
    if (action === "reject" && (!reason || reason.trim().length < 2)) return;
    const done = await run(() =>
      api(`/api/admin/reviews/${r.id}/moderate`, { method: "POST", body: JSON.stringify({ action, reason: reason?.trim() }) }),
    );
    if (!done) return;
    setOk(action === "approve" ? t.approvedMsg : t.rejectedMsg);
    await load();
  }

  async function reply(r: Review) {
    if (replyText.trim().length < 1) return;
    const done = await run(() =>
      api(`/api/admin/reviews/${r.id}/reply`, { method: "POST", body: JSON.stringify({ body: replyText.trim() }) }),
    );
    if (!done) return;
    setOk(t.replyPublishedMsg);
    setReplying(null);
    setReplyText("");
    await load();
  }

  async function saveEditReply() {
    if (!editingReply || editText.trim().length < 1) return;
    const done = await run(() =>
      api(`/api/admin/reviews/${editingReply}/reply`, { method: "PATCH", body: JSON.stringify({ body: editText.trim() }) }),
    );
    if (!done) return;
    setOk(t.replyEditedMsg);
    setEditingReply(null);
    setEditText("");
    await load();
  }

  async function deleteReplyRow() {
    if (!deleteReply) return;
    const done = await run(() =>
      api(`/api/admin/reviews/${deleteReply.id}/reply`, { method: "DELETE" }),
    );
    setDeleteReply(null);
    if (!done) return;
    setOk(t.replyDeletedMsg);
    await load();
  }

  if (loading) return <div className="mt-6"><Section title={t.reviewsTitleLoading}><Table headers={[t.colPlatform, t.colRating, t.colBody, t.colAuthor, t.colStatus, t.colActions]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      {discardDialog}
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40"><SelectField label={t.filterStatus} value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: "", label: t.all }, { value: "pending", label: t.statusLabels.pending }, { value: "approved", label: t.statusLabels.approved }, { value: "rejected", label: t.statusLabels.rejected }]} /></div>
        <div className="w-44"><Field label={t.platformSlugLabel} value={platform} onChange={(v) => { setPlatform(v); setPage(1); }} placeholder={t.platformSlugPlaceholder} /></div>
        <div className="min-w-52 flex-1"><SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t.searchPlaceholder} /></div>
      </div>
      {data ? (
        <p className="mt-3 text-xs text-zinc-500">
          {t.counts(data.counts.pending ?? 0, data.counts.approved ?? 0, data.counts.rejected ?? 0, data.reportsOpen ?? 0)}
        </p>
      ) : null}
      <Section title={data ? t.reviewsTitle(data.total) : t.reviewsTitleLoading} desc={t.reviewsDesc}>
        {data && data.items.length > 0 ? (
          <Table
            headers={[t.colPlatform, t.colRating, t.colBody, t.colAuthor, t.colStatus, t.colRepliesReports, t.colTime, t.colActions]}
            rows={data.items.map((r) => [
              <span key="p">{r.platform_name || r.platform_slug}<span className="block text-xs text-zinc-500">{r.platform_slug}</span></span>,
              <span key="r" className="inline-flex items-center gap-0.5 font-medium text-amber-300">{[0, 1, 2, 3, 4].map((i) => (
                <svg key={i} width="13" height="13" viewBox="0 0 24 24" fill={i < r.rating ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" /></svg>
              ))} {t.ratingText(r.rating)}</span>,
              <span key="b" className="block max-w-72 whitespace-normal break-words" title={r.body}>{r.body}</span>,
              r.user_label || "—",
              <StatusPill key="s" text={t.statusLabels[r.status] ?? r.status} />,
              <span key="c" className="text-xs text-zinc-400">
                {t.repliesText(r.reply_count)}{r.open_reports > 0 ? <span className="ml-1 text-amber-300">{t.openReportsText(r.open_reports)}</span> : ""}
              </span>,
              r.created_at.slice(0, 19).replace("T", " "),
              <span key="op" className="flex flex-wrap gap-2">
                {r.status === "pending" ? (
                  <>
                    <Btn kind="subtle" onClick={() => void moderate(r, "approve")}>{t.approveBtn}</Btn>
                    <Btn kind="danger" onClick={() => void moderate(r, "reject")}>{t.rejectBtn}</Btn>
                  </>
                ) : r.status === "approved" ? (
                  <Btn kind="danger" onClick={() => void moderate(r, "reject")}>{t.takeDownBtn}</Btn>
                ) : (
                  <Btn kind="subtle" onClick={() => void moderate(r, "approve")}>{t.restoreBtn}</Btn>
                )}
                <Btn kind="subtle" onClick={() => guard(() => { setReplying(replying === r.id ? null : r.id); setReplyText(""); setEditingReply(null); setEditText(""); })}>
                  {replying === r.id ? t.cancelReplyBtn : t.replyBtn}
                </Btn>
                {r.reply_count > 0 ? (
                  <>
                    <Btn kind="subtle" onClick={() => guard(() => { setReplying(null); setReplyText(""); setEditingReply(r.id); setEditText(""); })}>
                      {t.editReplyBtn}
                    </Btn>
                    <Btn kind="danger" onClick={() => setDeleteReply(r)}>{t.deleteReplyBtn}</Btn>
                  </>
                ) : null}
              </span>,
            ])}
          />
        ) : (
          <EmptyState title={t.emptyReviewsTitle} desc={t.emptyReviewsDesc} />
        )}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} /> : null}
      {replying ? (
        <div className="mt-6 rounded-2xl border border-[#7C5CFF]/40 bg-[#0d1428] p-5">
          <p className="text-sm font-semibold text-white">{t.replyTitle}</p>
          <div className="mt-3"><Area label={t.replyLabel} value={replyText} onChange={setReplyText} rows={3} placeholder={t.replyPlaceholder} /></div>
          <div className="mt-3 flex gap-2">
            <Btn onClick={() => { const r = data?.items.find((x) => x.id === replying); if (r) void reply(r); }}>{t.publishReplyBtn}</Btn>
            <Btn kind="ghost" onClick={() => guard(() => { setReplying(null); setReplyText(""); })}>{t.cancelBtn}</Btn>
          </div>
        </div>
      ) : null}
      {editingReply ? (
        <div className="mt-6 rounded-2xl border border-[#7C5CFF]/40 bg-[#0d1428] p-5">
          <p className="text-sm font-semibold text-white">{t.editReplyTitle}</p>
          <p className="mt-1 text-xs text-zinc-400">{t.editReplyNote}</p>
          <div className="mt-3"><Area label={t.replyLabel} value={editText} onChange={setEditText} rows={3} placeholder={t.editReplyPlaceholder} /></div>
          <div className="mt-3 flex gap-2">
            <Btn onClick={() => void saveEditReply()}>{t.saveEditBtn}</Btn>
            <Btn kind="ghost" onClick={() => guard(() => { setEditingReply(null); setEditText(""); })}>{t.cancelBtn}</Btn>
          </div>
        </div>
      ) : null}
      <ConfirmDialog
        open={deleteReply !== null}
        title={t.deleteReplyTitle}
        desc={t.deleteReplyDesc}
        confirmLabel={t.confirmDeleteBtn}
        onConfirm={() => void deleteReplyRow()}
        onCancel={() => setDeleteReply(null)}
      />
    </div>
  );
}

function ReportsTab({ t, run, setOk }: { t: ReviewsDict; run: RunFn; setOk: (s: string) => void }) {
  const [data, setData] = useState<PageData<Report> | null>(null);
  const [status, setStatus] = useState("open");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const sp = new URLSearchParams({ page: String(page), limit: "20" });
      if (status) sp.set("status", status);
      setData(await api<PageData<Report>>(`/api/admin/reviews/reports?${sp}`));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [page, status, t]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function resolve(rep: Report, action: "dismissed" | "resolved", hide: boolean) {
    if (action === "resolved" && hide && !window.confirm(t.resolveConfirm)) return;
    const done = await run(() =>
      api(`/api/admin/reviews/reports/${rep.id}/resolve`, { method: "POST", body: JSON.stringify({ action, hide_review: hide }) }),
    );
    if (!done) return;
    setOk(action === "dismissed" ? t.reportDismissedMsg : hide ? t.reportResolvedHideMsg : t.reportResolvedKeepMsg);
    await load();
  }

  if (loading) return <div className="mt-6"><Section title={t.reportsTitleLoading}><Table headers={[t.colReportedReview, t.colReportReason, t.colReporter, t.colReportStatus, t.colActions]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40"><SelectField label={t.filterStatus} value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: "", label: t.all }, { value: "open", label: t.reportStatusLabels.open }, { value: "reviewing", label: t.reportStatusLabels.reviewing }, { value: "resolved", label: t.reportStatusLabels.resolved }, { value: "dismissed", label: t.reportStatusLabels.dismissed }]} /></div>
      </div>
      <Section title={data ? t.reportsTitle(data.total) : t.reportsTitleLoading} desc={t.reportsDesc}>
        {data && data.items.length > 0 ? (
          <Table
            headers={[t.colReportedReview, t.colReportReason, t.colReporter, t.colReportStatus, t.colTime, t.colActions]}
            rows={data.items.map((rep) => [
              <span key="r">
                <span className="block max-w-72 truncate" title={rep.review_body ?? ""}>{rep.review_body ?? t.reviewDeleted}</span>
                <span className="text-xs text-zinc-500">{rep.platform_slug ?? ""} · {rep.rating ? t.ratingText(rep.rating) : ""} · {rep.user_label ?? ""} · {t.reviewStatusText(t.statusLabels[rep.review_status ?? ""] ?? rep.review_status ?? "—")}</span>
              </span>,
              <span key="c" className="block max-w-64 whitespace-normal break-words">{rep.reason}</span>,
              rep.reporter || "—",
              <StatusPill key="s" text={t.reportStatusLabels[rep.status] ?? rep.status} />,
              rep.created_at.slice(0, 19).replace("T", " "),
              <span key="op" className="flex flex-wrap gap-2">
                {rep.status === "open" || rep.status === "reviewing" ? (
                  <>
                    <Btn kind="subtle" onClick={() => void resolve(rep, "resolved", true)}>{t.resolveHideBtn}</Btn>
                    <Btn kind="subtle" onClick={() => void resolve(rep, "resolved", false)}>{t.resolveKeepBtn}</Btn>
                    <Btn kind="ghost" onClick={() => void resolve(rep, "dismissed", false)}>{t.dismissReportBtn}</Btn>
                  </>
                ) : <span className="text-xs text-zinc-500">{t.reportHandled}</span>}
              </span>,
            ])}
          />
        ) : (
          <EmptyState title={t.emptyReportsTitle} desc={t.emptyReportsDesc} />
        )}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} /> : null}
    </div>
  );
}
