"use client";

/**
 * 帖子评论区（客户端）：评论树（回复嵌套一级）、发表评论/回复、举报评论。
 * 文案全部走字典 community 组（P1 L-1，不再写死中英文三元）；
 * 时间走 lib/format.ts 的 Intl 格式化（P1 L-3）；无评论时给引导（P1 C-3）。
 */
import { useState } from "react";
import Avatar from "@/components/Avatar";
import type { CommunityComment } from "@/lib/community";
import { formatDateTime, formatNumber } from "@/lib/format";
import {
  DEFAULT_COMMUNITY_LABELS_EN,
  communityErrorMessage,
  type CommunityLabels,
} from "./errorText";

export default function CommentSection({
  postId,
  initialComments,
  locale,
  labels,
}: {
  postId: string;
  initialComments: CommunityComment[];
  locale: string;
  /** 服务端父级从字典 community 组取词后传入；未传时用英文兜底。 */
  labels?: Partial<CommunityLabels>;
}) {
  const L = { ...DEFAULT_COMMUNITY_LABELS_EN, ...labels };
  const [comments, setComments] = useState<CommunityComment[]>(initialComments);
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<string>("");
  const [replyBody, setReplyBody] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (text: string, parentId: string) => {
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch(`/api/community/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: text, parent_id: parentId }),
      });
      const data = (await r.json()) as { ok: boolean; data?: { comment: CommunityComment; blockedWord?: string | null }; error?: { code?: string; message: string } };
      if (!data.ok) {
        // API 的中文 message 不原样显示，按错误码取双语文案（D-02）。
        setMsg(data.error ? communityErrorMessage(data.error, L) : L.submitFailed);
        return;
      }
      if (data.data?.comment) {
        const c = data.data.comment;
        if (parentId) {
          setComments((prev) => prev.map((p) => (p.id === parentId ? { ...p, replies: [...(p.replies ?? []), c] } : p)));
        } else {
          setComments((prev) => [...prev, c]);
        }
      }
      setMsg(data.data?.blockedWord ? L.commentBlocked : L.commentPosted);
      setBody("");
      setReplyBody("");
      setReplyTo("");
    } catch {
      setMsg(L.submitFailedRetry);
    } finally {
      setBusy(false);
    }
  };

  const reportComment = async (commentId: string) => {
    const reason = window.prompt(L.reportReason);
    if (!reason) return;
    const r = await fetch(`/api/community/posts/${postId}/comments/${commentId}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    setMsg(r.ok ? L.reported : L.loginFirst);
  };

  const renderComment = (c: CommunityComment, depth: number) => (
    <li key={c.id} className={depth > 0 ? "ml-4 border-l border-slate-800 pl-4 sm:ml-6" : ""}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-200">
          <Avatar name={c.authorLabel} size={24} />
          <span className="truncate">{c.authorLabel}</span>
        </span>
        <span className="shrink-0 text-xs text-slate-500">{formatDateTime(c.createdAt, locale) ?? ""}</span>
      </div>
      <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-slate-300">{c.body}</p>
      <div className="mt-1 flex gap-3 text-xs">
        <button type="button" className="min-h-8 rounded px-1 py-1.5 text-slate-400 hover:text-slate-200 focus-visible:outline-2 focus-visible:outline-[#7cc4ff]" onClick={() => setReplyTo(replyTo === c.id ? "" : c.id)}>
          {L.reply}
        </button>
        <button type="button" className="min-h-8 rounded px-1 py-1.5 text-slate-400 hover:text-slate-200 focus-visible:outline-2 focus-visible:outline-[#7cc4ff]" onClick={() => void reportComment(c.id)}>
          {L.actReport}
        </button>
      </div>
      {replyTo === c.id && (
        <div className="mt-2 flex flex-col gap-2">
          <textarea
            value={replyBody}
            onChange={(e) => setReplyBody(e.target.value)}
            rows={2}
            maxLength={2000}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm leading-relaxed text-slate-100 focus:border-[#7cc4ff]/60 focus:outline-none"
            placeholder={L.replyPh}
          />
          <div>
            <button
              type="button"
              disabled={busy || !replyBody.trim()}
              onClick={() => void submit(replyBody, c.id)}
              className="min-h-11 rounded-lg bg-[#6A4FE0] px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc4ff]"
            >
              {L.reply}
            </button>
          </div>
        </div>
      )}
      {(c.replies ?? []).map((r) => renderComment(r, depth + 1))}
    </li>
  );

  return (
    <section className="mt-8" aria-label={L.commentsTitle}>
      <h2 className="text-lg font-semibold text-slate-100">
        {L.commentsTitle}（{formatNumber(comments.length, locale)}）
      </h2>
      {comments.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">{L.emptyCommentsGuide}</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-4">{comments.map((c) => renderComment(c, 0))}</ul>
      )}
      <div className="mt-6 flex flex-col gap-2">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          maxLength={2000}
          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm leading-relaxed text-slate-100 focus:border-[#7cc4ff]/60 focus:outline-none"
          placeholder={L.commentPh}
        />
        <div>
          <button
            type="button"
            disabled={busy || !body.trim()}
            onClick={() => void submit(body, "")}
            className="min-h-11 rounded-lg bg-[#6A4FE0] px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc4ff]"
          >
            {L.postComment}
          </button>
        </div>
        {msg && <p className="text-xs text-slate-400">{msg}</p>}
      </div>
    </section>
  );
}
