"use client";

/**
 * 签到卡片（客户端）：当月签到日历、连续天数、明日奖励预告、签到按钮。
 * 未登录时显示登录提示。趣社区只做 zh-CN / en。
 */
import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_COMMUNITY_LABELS_EN,
  communityErrorMessage,
  type CommunityLabels,
} from "./errorText";

interface Status {
  checkedInToday: boolean;
  streak: number;
  calendar: string[];
  nextReward: number;
}

export default function CheckinCard({
  locale,
  loadingText,
  labels,
  initialAuthed,
}: {
  locale: string;
  loadingText?: string;
  /** 服务端父级从字典 community 组取词后传入；未传时用英文兜底。 */
  labels?: Partial<CommunityLabels>;
  /**
   * 服务端已知的登录态（2026-12-01 走查修复⑤）：父级用 getSessionUser
   * 读会话后传入；false 时首屏直接渲染登录链接，不先闪“加载中…”；
   * 未传时默认 true（旧行为，仍等 /api/community/checkin 的 401 回包）。
   */
  initialAuthed?: boolean;
}) {
  const L = { ...DEFAULT_COMMUNITY_LABELS_EN, ...labels };
  const [status, setStatus] = useState<Status | null>(null);
  const [authed, setAuthed] = useState(initialAuthed ?? true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  // 登录回跳（P1 C-1 同款）：未登录点签到登录后回到当前社区页。
  // next 只能从浏览器当前地址取（服务端渲染时无 window，先给无 next 的
  // 登录链接）；客户端渲染与服务端 HTML 的差异用 suppressHydrationWarning
  // 压住（React 官方推荐的客户端专属值写法），不用 useEffect + setState
  //（react-hooks/set-state-in-effect 会报错）。
  const loginHref =
    typeof window === "undefined"
      ? `/${locale}/login`
      : `/${locale}/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
  // P0-4：加载失败态。旧实现 fetchStatus 任何非 401 失败都返回 null，
  // useEffect 对 null 无分支，status 永远 null → 永远渲染 Loading…。
  // 新实现 fetchStatus 返回三值（Status | "unauth" | "error"，null 不再
  // 表示失败），失败时置 failed 并渲染错误文案 + 重试按钮。
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  // 只取数据、不写状态；状态更新发生在调用方的 .then 回调里。
  // 失败返回 "error"（8 秒超时、非 2xx、JSON 解析失败均为失败）。
  const fetchStatus = useCallback(async (): Promise<Status | "unauth" | "error"> => {
    try {
      const r = await fetch("/api/community/checkin", { signal: AbortSignal.timeout(8000) });
      if (r.status === 401) return "unauth";
      const body = (await r.json().catch(() => null)) as { ok: boolean; data: Status } | null;
      if (!r.ok || !body?.ok) return "error";
      return body.data;
    } catch {
      return "error";
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchStatus().then((d) => {
      if (cancelled) return;
      if (d === "unauth") setAuthed(false);
      else if (d === "error") setFailed(true);
      else {
        setStatus(d);
        setFailed(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchStatus, retryKey]);

  const retry = () => {
    setFailed(false);
    setRetryKey((k) => k + 1);
  };

  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();
  const signed = new Set(status?.calendar ?? []);
  const cells: Array<number | null> = [...Array<number | null>(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];

  const doCheckin = async () => {
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch("/api/community/checkin", {
        method: "POST",
        signal: AbortSignal.timeout(8000),
      });
      const body = (await r.json()) as { ok: boolean; data?: { streak: number; pointsAwarded: number; alreadyToday?: boolean }; error?: { code?: string; message: string } };
      if (!body.ok) {
        // API 的中文 message 不原样显示，按错误码取双语文案（D-02）。
        setMsg(body.error ? communityErrorMessage(body.error, L) : L.checkinFailed);
      } else if (body.data) {
        setMsg(`${L.checkinDone} +${body.data.pointsAwarded} ${L.checkinPoints}`);
        fetchStatus().then((d) => {
          if (d && d !== "unauth" && d !== "error") setStatus(d);
        });
      }
    } catch {
      setMsg(L.checkinFailedRetry);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-label={L.checkinTitle}>
      <h2 className="text-base font-semibold text-slate-100">{L.checkinTitle}</h2>
      {!authed ? (
        <p className="mt-2 text-sm text-slate-400">
          <a href={loginHref} suppressHydrationWarning className="inline-block py-1 font-medium text-[#7cc4ff] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc4ff]">
            {L.checkinLogin}
          </a>
        </p>
      ) : status ? (
        <>
          <p className="mt-2 text-sm text-slate-300">
            {L.checkinStreak} <strong className="text-amber-300">{status.streak}</strong> {L.checkinDays} · {L.checkinNext} +{status.nextReward} {L.checkinPoints}
          </p>
          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs">
            {cells.map((d, i) =>
              d === null ? (
                <span key={`e${i}`} />
              ) : (
                <span
                  key={d}
                  className={`rounded py-1 ${signed.has(`${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`) ? "bg-amber-400/20 font-bold text-amber-300" : "bg-slate-800 text-slate-400"}`}
                >
                  {d}
                </span>
              ),
            )}
          </div>
          <button
            type="button"
            disabled={busy || status.checkedInToday}
            onClick={doCheckin}
            className="mt-3 min-h-11 w-full rounded-lg bg-[#6A4FE0] px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc4ff]"
          >
            {status.checkedInToday ? L.checkinChecked : L.checkinBtn}
          </button>
          {msg && <p className="mt-2 text-xs text-emerald-300">{msg}</p>}
        </>
      ) : failed ? (
        // 加载失败态（P0-4）：错误文案 + 重试按钮（文案复用字典 community 组
        // checkinFailed / checkinFailedRetry，不新造硬编码中文）；重试后
        // 重新拉取（retryKey 触发 useEffect），不再永远卡在 Loading…。
        <div className="mt-2">
          <p className="text-sm text-slate-400">{L.checkinFailed}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-2 min-h-11 w-full rounded-lg border border-white/15 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-white/40 hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc4ff] active:scale-[0.98]"
          >
            {L.checkinFailedRetry}
          </button>
        </div>
      ) : (
        // 加载文案接线（2026-11-26）：common.loading 已发布时由父级经
        // loadingText 传入；未传时按页面语言取英文/中文 fallback，永不
        // 在英文页默认显示中文“加载中…”。
        <p className="mt-2 text-sm text-slate-400">{loadingText ?? "…"}</p>
      )}
    </section>
  );
}
