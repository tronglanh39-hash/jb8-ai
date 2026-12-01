"use client";

/**
 * 帖子互动按钮（客户端）：点赞 / 收藏 / 关注 / 分享 / 举报。
 * 未登录时点赞等操作提示登录（接口返回 401 时显示提示）。
 * 文案全部走字典 community 组（P1 L-1）；数字走 Intl 千分位（P1 L-3）；
 * 0 点赞时给引导（P1 C-3）。
 */
import { useState } from "react";
import { formatNumber } from "@/lib/format";
import {
  DEFAULT_COMMUNITY_LABELS_EN,
  communityErrorMessage,
  type CommunityLabels,
} from "./errorText";

export default function PostActions({
  postId,
  initial,
  locale,
  labels,
}: {
  postId: string;
  initial: { liked: boolean; favorited: boolean; followed: boolean; likesCount: number };
  locale: string;
  /** 服务端父级从字典 community 组取词后传入；未传时用英文兜底。 */
  labels?: Partial<CommunityLabels>;
}) {
  const [liked, setLiked] = useState(initial.liked);
  const [favorited, setFavorited] = useState(initial.favorited);
  const [followed, setFollowed] = useState(initial.followed);
  const [likesCount, setLikesCount] = useState(initial.likesCount);
  const [msg, setMsg] = useState("");
  const [shared, setShared] = useState(false);
  const L = { ...DEFAULT_COMMUNITY_LABELS_EN, ...labels };

  const call = async (action: string) => {
    const r = await fetch(`/api/community/posts/${postId}/${action}`, { method: "POST" });
    if (r.status === 401) {
      setMsg(L.loginFirst);
      return null;
    }
    if (r.status === 403) {
      // API 的中文 message 不原样显示，按错误码取双语文案（D-02）。
      const b = (await r.json()) as { error?: { code?: string; message?: string } };
      setMsg(b.error ? communityErrorMessage(b.error, L) : L.actionNotAllowed);
      return null;
    }
    const j = (await r.json()) as { ok: boolean; data: Record<string, unknown>; error?: { code?: string; message?: string } };
    if (!j.ok) {
      // 限流/封禁等非 401/403 失败也不静默，按错误码取双语文案。
      setMsg(j.error ? communityErrorMessage(j.error, L) : L.actionNotAllowed);
      return null;
    }
    return j;
  };

  const toggleLike = async () => {
    const res = await call("like");
    if (!res?.ok) return;
    setLiked(Boolean(res.data.liked));
    setLikesCount(Number(res.data.likesCount ?? likesCount));
  };
  const toggleFav = async () => {
    const res = await call("favorite");
    if (!res?.ok) return;
    setFavorited(Boolean(res.data.favorited));
  };
  const toggleFol = async () => {
    const res = await call("follow");
    if (!res?.ok) return;
    setFollowed(Boolean(res.data.followed));
  };
  const share = async () => {
    const url = `${window.location.origin}/${locale}/community/${postId}`;
    try {
      await navigator.clipboard.writeText(url);
      setShared(true);
    } catch {
      setMsg(url);
    }
  };
  const report = async () => {
    const reason = window.prompt(L.reportReason);
    if (!reason) return;
    const r = await fetch(`/api/community/posts/${postId}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    if (r.ok) setMsg(L.reported);
    else setMsg(L.loginFirst);
  };

  const btn = "inline-flex min-h-11 items-center justify-center rounded-full border border-slate-700 px-3.5 py-2 text-sm text-slate-200 transition hover:border-[#7cc4ff]/60 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc4ff] active:scale-[0.98]";
  const active = "border-[#7cc4ff] bg-[#7cc4ff]/15 text-white";
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={toggleLike} className={`${btn} ${liked ? active : ""}`} aria-pressed={liked}>
          👍 {L.actLike} {formatNumber(likesCount, locale)}
        </button>
        <button type="button" onClick={toggleFav} className={`${btn} ${favorited ? active : ""}`} aria-pressed={favorited}>
          ⭐ {L.actFavorite}
        </button>
        <button type="button" onClick={toggleFol} className={`${btn} ${followed ? active : ""}`} aria-pressed={followed}>
          🔔 {followed ? L.actFollowing : L.actFollow}
        </button>
        <button type="button" onClick={share} className={btn}>
          🔗 {shared ? L.actCopied : L.actShare}
        </button>
        <button type="button" onClick={report} className={btn}>
          🚩 {L.actReport}
        </button>
        {msg && <span className="min-w-0 break-all py-1 text-xs leading-relaxed text-slate-400">{msg}</span>}
      </div>
      {!liked && likesCount === 0 && (
        <p className="mt-2 text-xs text-slate-400">{L.emptyLikesHint}</p>
      )}
    </div>
  );
}
