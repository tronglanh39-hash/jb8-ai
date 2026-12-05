"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PlatformReview, ReviewSummary } from "@/lib/reviews";
import { parseMeResponse } from "@/lib/header-auth";
import { RatingDistributionRow, RatingStars } from "@/components/RatingStars";

/** Cloudflare Turnstile widget 全局类型（P1 A-5；api.js 显式渲染模式）。 */
declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        },
      ) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

// 平台评分评论区（Client Component）：展示综合评分、有效评价数量、评分分布、
// 评论列表（文字、时间、点赞/有用、回复、举报入口）与提交表单。
// 只展示服务端已审核通过（approved）的评价；综合评分只由有效评价计算。
// 文案由父级服务端组件按当前语言传入（reviews.*），本组件不写死中文。
// 展示重做（E 组）：小数评分用局部填充星（不再四舍五入取整）、
// 分布条带轨道底色 + 占比 + 数量、评分输入改为可点星星、
// 评价卡片带头像首字母与管理员回复高亮；桌面与手机均为舒适比例。
// 前台只显示分数 + 星级，绝不出现“编辑评分 / 手动调整”等来源标识。

export interface ReviewLabels {
  title: string;
  average: string;
  count: string;
  distribution: string;
  noReviews: string;
  /** 评价不足文案（P0-2：有效评价 < 5 条时显示，区分于“暂无评价”）。新增 key：reviews.insufficient。 */
  insufficient: string;
  writeTitle: string;
  yourRating: string;
  yourReview: string;
  nickname: string;
  nicknamePh: string;
  submit: string;
  submitOk: string;
  loginNote: string;
  helpful: string;
  reply: string;
  report: string;
  reportReason: string;
  reportOk: string;
  adminReply: string;
  // F5 / F1 新增文案（可选：page.tsx 未接线时用下方中文 fallback；
  // 接线方在 page.tsx 用 t('reviews.replyPh', 'Write your reply…') 等补齐，
  // 不新增 locales/*.json key）。
  /** 回复输入框 placeholder。新增 key：reviews.replyPh。 */
  replyPh?: string;
  /** 回复提交按钮。新增 key：reviews.replySubmit。 */
  replySubmit?: string;
  /** 回复成功提示。新增 key：reviews.replyOk。 */
  replyOk?: string;
  /** 再次评分更新已有评价后的提示。新增 key：reviews.updateOk。 */
  updateOk?: string;
  /** 评价提交失败（网络异常等）提示。新增 key：reviews.submitFail（patch-a.json）。 */
  submitFail?: string;
  /** 回复失败（网络异常等）提示。新增 key：reviews.replyFail（patch-a.json）。 */
  replyFail?: string;
  /** 评分分布条 aria 模板（含 {stars}/{pct}/{count}）。新增 key：reviews.distributionAria。 */
  distributionAria?: string;
  /** 未登录提示（P1 A-5，新增 key：reviews.loginRequired；十语言齐全，ru 由 2026-11-30 俄语轮补）。 */
  loginRequired?: string;
  /** 登录按钮（P1 A-5，新增 key：reviews.loginAction）。 */
  loginAction?: string;
}

const STAR_PATH =
  "M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9L12 2.6z";

/** 可点星星评分输入：1–5 星，悬停预览，键盘可达。 */
function StarPicker({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
}) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex items-center gap-1"
      onMouseLeave={() => setHover(0)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} / 5`}
          onClick={() => onChange(n)}
          onMouseEnter={() => setHover(n)}
          onFocus={() => setHover(n)}
          onBlur={() => setHover(0)}
          className="rounded p-0.5 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-[#7cc4ff]"
        >
          <svg
            viewBox="0 0 24 24"
            className={`h-7 w-7 sm:h-8 sm:w-8 ${n <= shown ? "fill-amber-400" : "fill-slate-700"}`}
            aria-hidden="true"
          >
            <path d={STAR_PATH} />
          </svg>
        </button>
      ))}
      <span className="ml-2 text-sm font-medium text-amber-300 tabular-nums">
        {shown} / 5
      </span>
    </div>
  );
}

export default function ReviewSection({
  slug,
  locale,
  initialSummary,
  initialReviews,
  labels,
  /**
   * 前台登录态（P1 A-5）：未登录时评论表单改为登录提示、提交按钮不渲染，
   * 服务端 /api/platform-reviews 同样会 401 拦截（前端拦截只是体验层）。
   * GSP 根治（2026-12-03）：以下两 prop 只作初始值，挂载后由客户端
   * fetch /api/auth/me 自取会话（与 Header 同款模式，见 lib/header-auth.ts
   * parseMeResponse）；服务端不再读 cookies()，详情页方可静态预生成。
   */
  loggedIn: initialLoggedIn = false,
  /** 登录用户的账号昵称：提交时服务端以会话昵称为准，此处仅作展示/预填。 */
  displayName: initialDisplayName = "",
  /** 登录页链接（带当前语言前缀）。 */
  loginUrl = "/login",
  /**
   * Turnstile 站点 key（P1 A-5）：仅当服务端密钥与站点 key 同时配置时
   * 由服务端传入；未配置时为 null，不渲染验证码（登录 + 限频 + 待审核仍生效）。
   */
  turnstileSiteKey = null,
}: {
  slug: string;
  /** 页面语言（BCP 47，如 zh-CN/en/ar）：时间按此格式化，而非浏览器语言。 */
  locale: string;
  initialSummary: ReviewSummary;
  initialReviews: PlatformReview[];
  labels: ReviewLabels;
  loggedIn?: boolean;
  displayName?: string;
  loginUrl?: string;
  turnstileSiteKey?: string | null;
}) {
  const [reviews, setReviews] = useState(initialReviews);
  const [summary, setSummary] = useState(initialSummary);
  const [rating, setRating] = useState(5);
  // 登录态（客户端自取，见上方 prop 注释）：初始值来自服务端 prop（详情页
  // 不再传，恒为未登录），挂载后 fetch /api/auth/me 刷新；未登录 / 401 /
  // 失败一律当未登录，不阻塞评论区。
  const [loggedIn, setLoggedIn] = useState(initialLoggedIn);
  const [displayName, setDisplayName] = useState(initialDisplayName);
  useEffect(() => {
    let alive = true;
    void fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!alive) return;
        const me = parseMeResponse(j);
        if (me) {
          setLoggedIn(true);
          setDisplayName(me.displayName);
        } else {
          setLoggedIn(false);
          setDisplayName("");
        }
      })
      .catch(() => {
        // 未登录或网络失败都当未登录处理，不阻塞评论区。
      });
    return () => {
      alive = false;
    };
  }, []);
  const [body, setBody] = useState("");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // Turnstile token（P1 A-5）：配置启用时须先通过验证才可提交。
  const turnstileBoxRef = useRef<HTMLDivElement>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  useEffect(() => {
    if (!turnstileSiteKey) return;
    const render = () => {
      const w = window.turnstile;
      const box = turnstileBoxRef.current;
      if (!w || !box || turnstileWidgetIdRef.current) return;
      turnstileWidgetIdRef.current = w.render(box, {
        sitekey: turnstileSiteKey,
        callback: (token: string) => setTurnstileToken(token),
        "expired-callback": () => setTurnstileToken(null),
        "error-callback": () => setTurnstileToken(null),
      });
    };
    if (window.turnstile) {
      render();
      return;
    }
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.defer = true;
    s.onload = render;
    document.head.appendChild(s);
    return () => {
      const w = window.turnstile;
      if (w && turnstileWidgetIdRef.current) {
        try {
          w.remove(turnstileWidgetIdRef.current);
        } catch {
          // 卸载失败不阻塞页面。
        }
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [turnstileSiteKey]);
  const [reportId, setReportId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("");
  const [helpfulClicked, setHelpfulClicked] = useState<Set<string>>(new Set());
  // F5：用户回复表单（每条评价一个内联表单；回复串本身已由 r.replies 渲染）。
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyNickname, setReplyNickname] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [replySubmitting, setReplySubmitting] = useState(false);
  // 新增文案未接线时的 fallback（英文；父级 page.tsx 必传，见 A-10）。
  const replyPh = labels.replyPh ?? "Write your reply…";
  const replySubmit = labels.replySubmit ?? "Send reply";
  const replyOk = labels.replyOk ?? "Reply posted.";
  const updateOk = labels.updateOk ?? "Review updated, pending approval.";
  const submitFail = labels.submitFail ?? "Submission failed. Please try again later.";
  const replyFail = labels.replyFail ?? "Reply failed. Please try again later.";
  const distributionAria =
    labels.distributionAria ?? "{stars} stars, {pct}% ({count} reviews)";

  /** 按页面语言格式化时间（A-10/D-07）；非法日期原样返回。 */
  function formatTime(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    try {
      return d.toLocaleString(locale);
    } catch {
      return d.toLocaleString();
    }
  }

  /** API 错误可能是旧式字符串或新式 {code, message}；一律取本地化 message。 */
  function apiErrorMessage(json: { error?: string | { code?: string; message?: string } }): string | undefined {
    if (typeof json.error === "string") return json.error || undefined;
    return json.error?.message || undefined;
  }

  async function refresh() {
    const [res, effRes] = await Promise.all([
      fetch(`/api/platform-reviews?slug=${encodeURIComponent(slug)}`),
      fetch(`/api/apps/rating?slug=${encodeURIComponent(slug)}`),
    ]);
    if (!res.ok) return;
    const json = (await res.json()) as { summary: ReviewSummary; reviews: PlatformReview[] };
    // 展示用评分以有效评分为准（手动锁定优先）；/api/platform-reviews 只提供分布与评价列表。
    let summary = json.summary;
    if (effRes.ok) {
      const eff = (await effRes.json()) as { rating?: number | null; reviewCount?: number };
      summary = {
        average: eff.rating ?? null,
        count: eff.reviewCount ?? json.summary.count,
        distribution: json.summary.distribution,
      };
    }
    setSummary(summary);
    setReviews(json.reviews);
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    // 未登录不提交（服务端同样 401 拦截，此处只是前端兜底）。
    if (!loggedIn) return;
    setNotice("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/platform-reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          rating,
          body,
          displayName,
          locale,
          // Turnstile token（配置启用时必填；未配置时为 undefined，服务端跳过校验）。
          turnstileToken: turnstileToken ?? undefined,
        }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string | { code?: string; message?: string }; updated?: boolean };
      if (!res.ok || !json.ok) {
        setNotice(apiErrorMessage(json) ?? submitFail);
        return;
      }
      setBody("");
      // 验证通过后重置 Turnstile，避免同一 token 被重复提交。
      if (window.turnstile && turnstileWidgetIdRef.current) {
        try {
          window.turnstile.reset(turnstileWidgetIdRef.current);
        } catch {
          // 重置失败不阻塞提示。
        }
      }
      setTurnstileToken(null);
      // F1：再次评分为更新已有评价（updated:true），提示与新提交区分开。
      setNotice(json.updated ? updateOk : labels.submitOk);
    } catch {
      setNotice(submitFail);
    } finally {
      setSubmitting(false);
    }
  }

  async function markHelpful(id: string) {
    if (helpfulClicked.has(id)) return;
    const res = await fetch(`/api/platform-reviews/${id}/helpful`, { method: "POST" });
    if (res.ok) {
      setHelpfulClicked(new Set([...helpfulClicked, id]));
      await refresh();
    }
  }

  async function submitReport(id: string) {
    if (!reportReason.trim()) return;
    const res = await fetch(`/api/platform-reviews/${id}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reportReason }),
    });
    if (res.ok) {
      setReportId(null);
      setReportReason("");
      setNotice(labels.reportOk);
    }
  }

  /** F5：用户回复一条评价（无需登录，以昵称为标识；回复不改变评分）。 */
  async function submitUserReply(id: string) {
    if (!replyBody.trim() || !replyNickname.trim()) return;
    setReplySubmitting(true);
    try {
      const res = await fetch(`/api/platform-reviews/${id}/user-reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: replyBody, displayName: replyNickname, locale }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string | { code?: string; message?: string } };
      if (!res.ok || !json.ok) {
        setNotice(apiErrorMessage(json) ?? replyFail);
        return;
      }
      setReplyOpenId(null);
      setReplyBody("");
      setNotice(replyOk);
      await refresh();
    } catch {
      setNotice(replyFail);
    } finally {
      setReplySubmitting(false);
    }
  }

  return (
    <section id="reviews" aria-label={labels.title} className="cv-below-fold mt-12">
      <h2 className="text-xl font-semibold text-slate-100">{labels.title}</h2>

      <div className="card mt-4">
        {summary.average === null ? (
          // 评价不足（P0-2）：0 条与 1–4 条区分显示，后者附真实条数；分布条不渲染。
          <p className="text-sm text-slate-400">
            {labels.insufficient}
            {summary.count > 0 ? ` · ${summary.count} ${labels.count}` : ""}
          </p>
        ) : (
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-10">
            {/* 左：大分数 + 星 + 评价数（P0-2：有效评价 < 5 条时整区显示“评价不足”，不渲染分数/分布） */}
            <div className="flex shrink-0 items-center gap-4 sm:flex-col sm:items-start sm:gap-1">
              <p className="text-5xl leading-none font-bold text-slate-50 tabular-nums sm:text-6xl">
                {summary.average.toFixed(1)}
              </p>
              <div className="sm:mt-2">
                <RatingStars value={summary.average} size="md" />
                <p className="mt-1.5 text-sm text-slate-400">
                  {labels.average} · {summary.count} {labels.count}
                </p>
                {summary.count === 0 ? (
                  <p className="mt-1 text-xs text-slate-400">{labels.noReviews}</p>
                ) : null}
              </div>
            </div>
            {/* 右：分布条（轨道底色 + 占比 + 数量；仅 ≥ 5 条真实评价时渲染） */}
            <div className="min-w-0 flex-1">
              <p className="mb-2.5 text-sm font-medium text-slate-300">{labels.distribution}</p>
              <div className="space-y-2">
                {([5, 4, 3, 2, 1] as const).map((star) => (
                  <RatingDistributionRow
                    key={star}
                    stars={star}
                    count={summary.distribution[star]}
                    total={summary.count}
                    ariaLabel={distributionAria
                      .replaceAll("{stars}", String(star))
                      .replaceAll("{pct}", String(summary.count > 0 ? Math.round((summary.distribution[star] / summary.count) * 100) : 0))
                      .replaceAll("{count}", String(summary.distribution[star]))}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <ul className="mt-6 space-y-4">
        {reviews.map((r) => (
          <li key={r.id} className="card">
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#7C5CFF]/25 text-sm font-semibold text-[#b7a6ff]"
              >
                {(r.userLabel || "?").trim().charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-sm font-medium text-slate-200">{r.userLabel}</span>
                  <RatingStars value={r.rating} size="sm" />
                  <time className="text-xs text-slate-400" dateTime={r.createdAt}>
                    {formatTime(r.createdAt)}
                  </time>
                </div>
                <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-slate-300">
                  {r.body}
                </p>
              </div>
            </div>
            {r.replies.length > 0 && (
              <ul className="mt-3 space-y-2 border-s-2 border-[#7C5CFF]/40 ps-3">
                {r.replies.map((rep) => (
                  <li
                    key={rep.id}
                    className={rep.isAdmin ? "rounded-lg bg-white/[0.03] p-2.5" : "text-sm"}
                  >
                    <p className="text-xs text-slate-400">
                      {rep.isAdmin ? (
                        <span className="mr-1.5 rounded-full bg-[#7C5CFF]/25 px-2 py-0.5 font-medium text-[#b7a6ff]">
                          {labels.adminReply}
                        </span>
                      ) : (
                        `${labels.reply} · `
                      )}
                      {rep.authorLabel} · {formatTime(rep.createdAt)}
                    </p>
                    <p className="mt-1 text-sm whitespace-pre-line text-slate-300">{rep.body}</p>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => markHelpful(r.id)}
                disabled={helpfulClicked.has(r.id)}
                className="rounded-full border border-white/15 px-3 py-1 text-slate-300 hover:border-[#7cc4ff]/60 disabled:opacity-50"
              >
                {labels.helpful} ({r.helpfulCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  const opening = replyOpenId !== r.id;
                  setReplyOpenId(opening ? r.id : null);
                  // 打开时用已取回的会话昵称预填，免得用户重复输入。
                  if (opening && displayName.trim()) setReplyNickname(displayName.trim());
                }}
                className="text-slate-400 hover:text-slate-200"
              >
                {labels.reply}
              </button>
              <button
                type="button"
                onClick={() => setReportId(reportId === r.id ? null : r.id)}
                className="text-slate-400 hover:text-slate-300"
              >
                {labels.report}
              </button>
            </div>
            {replyOpenId === r.id && (
              <form
                className="mt-3 space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitUserReply(r.id);
                }}
              >
                <label htmlFor={`reply-nickname-${r.id}`} className="sr-only">
                  {labels.nickname}
                </label>
                <input
                  id={`reply-nickname-${r.id}`}
                  value={replyNickname}
                  onChange={(e) => setReplyNickname(e.target.value)}
                  placeholder={labels.nicknamePh}
                  maxLength={40}
                  className="w-full max-w-xs rounded-md border border-white/15 bg-transparent px-3 py-1.5 text-sm text-slate-200 placeholder:text-slate-500"
                />
                <label htmlFor={`reply-body-${r.id}`} className="sr-only">
                  {labels.reply}
                </label>
                <textarea
                  id={`reply-body-${r.id}`}
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder={replyPh}
                  rows={2}
                  maxLength={2000}
                  className="w-full rounded-md border border-white/15 bg-transparent px-3 py-1.5 text-sm text-slate-200 placeholder:text-slate-500"
                />
                <div>
                  <button
                    type="submit"
                    disabled={replySubmitting || !replyBody.trim() || !replyNickname.trim()}
                    className="btn-primary px-3 py-1.5 text-sm disabled:opacity-50"
                  >
                    {replySubmit}
                  </button>
                </div>
              </form>
            )}
            {reportId === r.id && (
              <form
                className="mt-3 flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitReport(r.id);
                }}
              >
                <label htmlFor={`report-${r.id}`} className="sr-only">
                  {labels.reportReason}
                </label>
                <input
                  id={`report-${r.id}`}
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder={labels.reportReason}
                  className="min-w-0 flex-1 rounded-md border border-white/15 bg-transparent px-3 py-1.5 text-sm text-slate-200 placeholder:text-slate-500"
                />
                <button type="submit" className="btn-primary px-3 py-1.5 text-sm">
                  {labels.report}
                </button>
              </form>
            )}
          </li>
        ))}
      </ul>

      {/* P1 A-5：未登录不显示评论表单，改为登录提示（服务端同样 401 拦截）。 */}
      {!loggedIn ? (
        <div className="card mt-6">
          <h3 className="font-semibold text-slate-100">{labels.writeTitle}</h3>
          <p className="mt-1 text-sm leading-relaxed text-slate-400">
            {labels.loginRequired ?? "Sign in to write a review. Reviews are shown after moderation."}
          </p>
          <div className="mt-4">
            <Link href={loginUrl} className="btn-primary">
              {labels.loginAction ?? "Sign in"}
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={submitReview} className="card mt-6">
          <h3 className="font-semibold text-slate-100">{labels.writeTitle}</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">{labels.loginNote}</p>
          <div className="mt-4">
            <span className="text-sm text-slate-300">{labels.yourRating}</span>
            <div className="mt-2">
              <StarPicker value={rating} onChange={setRating} label={labels.yourRating} />
            </div>
          </div>
          <label htmlFor="review-nickname" className="mt-4 block text-sm text-slate-300">
            {labels.nickname}
          </label>
          <input
            id="review-nickname"
            value={displayName}
            placeholder={labels.nicknamePh}
            maxLength={40}
            disabled
            readOnly
            title={labels.nickname}
            className="mt-1 w-full max-w-xs rounded-md border border-white/15 bg-transparent px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500 disabled:opacity-70"
          />
          <label htmlFor="review-body" className="mt-4 block text-sm text-slate-300">
            {labels.yourReview}
          </label>
          <textarea
            id="review-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={4}
            maxLength={2000}
            className="mt-1 w-full rounded-md border border-white/15 bg-transparent px-3 py-2 text-sm text-slate-200 placeholder:text-slate-500"
          />
          {/* Turnstile 验证码（P1 A-5）：仅当服务端传入站点 key 时渲染；
              未配置时不渲染、不阻塞提交。 */}
          {turnstileSiteKey ? <div ref={turnstileBoxRef} className="mt-4 min-h-16" /> : null}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={submitting || (Boolean(turnstileSiteKey) && !turnstileToken)}
              className="btn-primary disabled:opacity-50"
            >
              {labels.submit}
            </button>
            {notice && (
              <p role="status" className="text-sm text-slate-300">
                {notice}
              </p>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
