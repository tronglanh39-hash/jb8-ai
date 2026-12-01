"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Area, Ok, Pager, SearchInput, SelectField, useDirtyGuard, useErr, type PageData } from "../client";
import { ConfirmDialog, EmptyState, ErrorState, PageHead, Section, StatusPill, Table, Tabs } from "../ui";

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
 */
export default function AdminReviewsPage() {
  const [tab, setTab] = useState<"reviews" | "reports">("reviews");
  const { err, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  return (
    <div>
      <PageHead
        title="评价审核"
        intro="用户提交的平台评价先审后发：只有审核通过的评价才在前台展示、计入综合评分。驳回须填原因；管理员回复以官方身份展示；举报成立可下架评价。"
        source="D1 · platform_reviews / platform_review_replies / platform_review_reports"
      />
      <div className="mt-4">
        <Tabs<typeof tab>
          tabs={[
            { value: "reviews", label: "评价列表" },
            { value: "reports", label: "举报处理" },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      <Err text={err} />
      <Ok text={okMsg} />
      {tab === "reviews" ? <ReviewsTab run={run} setOk={setOkMsg} /> : <ReportsTab run={run} setOk={setOkMsg} />}
    </div>
  );
}

type RunFn = <T>(fn: () => Promise<T>) => Promise<T | null>;

const STATUS_LABEL: Record<string, string> = { pending: "待审核", approved: "已通过", rejected: "已驳回" };

function ReviewsTab({ run, setOk }: { run: RunFn; setOk: (s: string) => void }) {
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
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [page, status, platform, q]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function moderate(r: Review, action: "approve" | "reject") {
    const reason = action === "reject" ? window.prompt(`驳回评价的原因（必填，将记入审计）：\n「${r.body.slice(0, 60)}」`) : undefined;
    if (action === "reject" && (!reason || reason.trim().length < 2)) return;
    const done = await run(() =>
      api(`/api/admin/reviews/${r.id}/moderate`, { method: "POST", body: JSON.stringify({ action, reason: reason?.trim() }) }),
    );
    if (!done) return;
    setOk(action === "approve" ? "评价已通过，前台即刻展示并计入评分。" : "评价已驳回。");
    await load();
  }

  async function reply(r: Review) {
    if (replyText.trim().length < 1) return;
    const done = await run(() =>
      api(`/api/admin/reviews/${r.id}/reply`, { method: "POST", body: JSON.stringify({ body: replyText.trim() }) }),
    );
    if (!done) return;
    setOk("官方回复已发布，随评价在前台展示。");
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
    setOk("官方回复已修改，前台即刻展示。");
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
    setOk("官方回复已删除（最新一条），前台不再展示。");
    await load();
  }

  if (loading) return <div className="mt-6"><Section title="评价列表"><Table headers={["平台", "评分", "内容", "作者", "状态", "操作"]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      {discardDialog}
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40"><SelectField label="状态" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: "", label: "全部" }, { value: "pending", label: "待审核" }, { value: "approved", label: "已通过" }, { value: "rejected", label: "已驳回" }]} /></div>
        <div className="w-44"><Field label="平台 slug（留空全部）" value={platform} onChange={(v) => { setPlatform(v); setPage(1); }} placeholder="如 binance" /></div>
        <div className="min-w-52 flex-1"><SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="搜索评价内容或作者…" /></div>
      </div>
      {data ? (
        <p className="mt-3 text-xs text-zinc-500">
          待审核 {data.counts.pending ?? 0} 条 · 已通过 {data.counts.approved ?? 0} 条 · 已驳回 {data.counts.rejected ?? 0} 条 · 未处理举报 {data.reportsOpen ?? 0} 条
        </p>
      ) : null}
      <Section title={`评价（共 ${data?.total ?? 0} 条）`} desc="通过的评价前台展示并计入该平台综合评分；驳回的评价不展示、不计分。">
        {data && data.items.length > 0 ? (
          <Table
            headers={["平台", "评分", "内容", "作者", "状态", "回复/举报", "时间", "操作"]}
            rows={data.items.map((r) => [
              <span key="p">{r.platform_name || r.platform_slug}<span className="block text-xs text-zinc-500">{r.platform_slug}</span></span>,
              <span key="r" className="font-medium text-amber-300">{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)} {r.rating}分</span>,
              <span key="b" className="block max-w-72 whitespace-normal break-words" title={r.body}>{r.body}</span>,
              r.user_label || "—",
              <StatusPill key="s" text={STATUS_LABEL[r.status] ?? r.status} />,
              <span key="c" className="text-xs text-zinc-400">
                回复 {r.reply_count} 条{r.open_reports > 0 ? <span className="ml-1 text-amber-300">· {r.open_reports} 条未处理举报</span> : ""}
              </span>,
              r.created_at.slice(0, 19).replace("T", " "),
              <span key="op" className="flex flex-wrap gap-2">
                {r.status === "pending" ? (
                  <>
                    <Btn kind="subtle" onClick={() => void moderate(r, "approve")}>通过</Btn>
                    <Btn kind="danger" onClick={() => void moderate(r, "reject")}>驳回</Btn>
                  </>
                ) : r.status === "approved" ? (
                  <Btn kind="danger" onClick={() => void moderate(r, "reject")}>下架（驳回）</Btn>
                ) : (
                  <Btn kind="subtle" onClick={() => void moderate(r, "approve")}>恢复通过</Btn>
                )}
                <Btn kind="subtle" onClick={() => guard(() => { setReplying(replying === r.id ? null : r.id); setReplyText(""); setEditingReply(null); setEditText(""); })}>
                  {replying === r.id ? "取消回复" : "官方回复"}
                </Btn>
                {r.reply_count > 0 ? (
                  <>
                    <Btn kind="subtle" onClick={() => guard(() => { setReplying(null); setReplyText(""); setEditingReply(r.id); setEditText(""); })}>
                      编辑回复
                    </Btn>
                    <Btn kind="danger" onClick={() => setDeleteReply(r)}>删除回复</Btn>
                  </>
                ) : null}
              </span>,
            ])}
          />
        ) : (
          <EmptyState title="暂无评价" desc="当前筛选下没有评价；用户提交后先进入待审核。" />
        )}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} /> : null}
      {replying ? (
        <div className="mt-6 rounded-2xl border border-[#7C5CFF]/40 bg-[#0d1428] p-5">
          <p className="text-sm font-semibold text-white">官方回复（以 JB8.ai 官方身份展示）</p>
          <div className="mt-3"><Area label="回复内容" value={replyText} onChange={setReplyText} rows={3} placeholder="感谢你的评价……" /></div>
          <div className="mt-3 flex gap-2">
            <Btn onClick={() => { const r = data?.items.find((x) => x.id === replying); if (r) void reply(r); }}>发布回复</Btn>
            <Btn kind="ghost" onClick={() => guard(() => { setReplying(null); setReplyText(""); })}>取消</Btn>
          </div>
        </div>
      ) : null}
      {editingReply ? (
        <div className="mt-6 rounded-2xl border border-[#7C5CFF]/40 bg-[#0d1428] p-5">
          <p className="text-sm font-semibold text-white">编辑官方回复（修改该评价最新一条官方回复）</p>
          <p className="mt-1 text-xs text-zinc-400">列表不返回回复原文，请重新输入完整修改后的内容；保存后前台即刻展示。</p>
          <div className="mt-3"><Area label="回复内容" value={editText} onChange={setEditText} rows={3} placeholder="输入修改后的完整回复内容……" /></div>
          <div className="mt-3 flex gap-2">
            <Btn onClick={() => void saveEditReply()}>保存修改</Btn>
            <Btn kind="ghost" onClick={() => guard(() => { setEditingReply(null); setEditText(""); })}>取消</Btn>
          </div>
        </div>
      ) : null}
      <ConfirmDialog
        open={deleteReply !== null}
        title="删除该评价的官方回复？"
        desc="将删除最新一条官方回复，删除后不可恢复；如该评价有多条回复，其余回复保留。"
        confirmLabel="确认删除"
        onConfirm={() => void deleteReplyRow()}
        onCancel={() => setDeleteReply(null)}
      />
    </div>
  );
}

function ReportsTab({ run, setOk }: { run: RunFn; setOk: (s: string) => void }) {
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
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function resolve(rep: Report, action: "dismissed" | "resolved", hide: boolean) {
    if (action === "resolved" && hide && !window.confirm("举报成立并下架该评价吗？评价将改为已驳回，不再展示、不计入评分。")) return;
    const done = await run(() =>
      api(`/api/admin/reviews/reports/${rep.id}/resolve`, { method: "POST", body: JSON.stringify({ action, hide_review: hide }) }),
    );
    if (!done) return;
    setOk(action === "dismissed" ? "举报已驳回。" : hide ? "举报成立，评价已下架。" : "举报成立（评价保留）。");
    await load();
  }

  if (loading) return <div className="mt-6"><Section title="举报列表"><Table headers={["评价", "原因", "举报人", "状态", "操作"]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40"><SelectField label="状态" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: "", label: "全部" }, { value: "open", label: "未处理" }, { value: "reviewing", label: "处理中" }, { value: "resolved", label: "已处理" }, { value: "dismissed", label: "已驳回" }]} /></div>
      </div>
      <Section title={`评价举报（共 ${data?.total ?? 0} 条）`} desc="举报本身不下架评价、不改评分；处理成立时可选择同时下架评价。">
        {data && data.items.length > 0 ? (
          <Table
            headers={["被举报评价", "举报原因", "举报人", "状态", "时间", "操作"]}
            rows={data.items.map((rep) => [
              <span key="r">
                <span className="block max-w-72 truncate" title={rep.review_body ?? ""}>{rep.review_body ?? "（评价已删除）"}</span>
                <span className="text-xs text-zinc-500">{rep.platform_slug ?? ""} · {rep.rating ? `${rep.rating}分` : ""} · {rep.user_label ?? ""} · 评价{STATUS_LABEL[rep.review_status ?? ""] ?? rep.review_status ?? "—"}</span>
              </span>,
              <span key="c" className="block max-w-64 whitespace-normal break-words">{rep.reason}</span>,
              rep.reporter || "—",
              <StatusPill key="s" text={rep.status === "open" ? "未处理" : rep.status === "resolved" ? "已处理" : rep.status === "dismissed" ? "已驳回" : "处理中"} />,
              rep.created_at.slice(0, 19).replace("T", " "),
              <span key="op" className="flex flex-wrap gap-2">
                {rep.status === "open" || rep.status === "reviewing" ? (
                  <>
                    <Btn kind="subtle" onClick={() => void resolve(rep, "resolved", true)}>成立并下架评价</Btn>
                    <Btn kind="subtle" onClick={() => void resolve(rep, "resolved", false)}>成立（保留评价）</Btn>
                    <Btn kind="ghost" onClick={() => void resolve(rep, "dismissed", false)}>驳回举报</Btn>
                  </>
                ) : <span className="text-xs text-zinc-500">已处理</span>}
              </span>,
            ])}
          />
        ) : (
          <EmptyState title="暂无举报" desc="当前筛选下没有评价举报记录。" />
        )}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} /> : null}
    </div>
  );
}
