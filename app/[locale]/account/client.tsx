/**
 * 用户中心客户端交互（B 组，B-01/D-07）。
 * 登录/注册表单、资料编辑、改密、会话管理、通知开关、注销申请、本地浏览历史。
 * 全部文案由父级服务端组件经 `getAccountLabels`（字典 + site_texts 已发布行
 * 覆盖）以 props 传入，本文件不含任何写死中文；API 错误按错误码取本地化
 * 文案（`labels.errors[code]`），无码时用操作级通用文案兜底，永不原样
 * 展示服务端 message；日期一律按页面语言格式化（`toLocaleString(locale)`）。
 * Google / Telegram 按钮按服务端传入的配置状态渲染（F1，N01）：已配置时
 * 为真实授权入口，未配置时禁用并标注“未配置”，绝不模拟登录成功。
 */
"use client";

import { useState } from "react";
import Link from "next/link";
import type { AccountLabels } from "@/lib/account-strings";
import { fmt } from "@/lib/apps-strings";
import type { AuthErrorCode } from "@/lib/auth-errors";

const inputCls =
  "w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#7cc4ff]/60 focus:outline-none";

type ApiError = { code?: string; message?: string };
type ApiResult = { ok: boolean; data?: Record<string, unknown>; error?: ApiError };

async function postJson(url: string, body: unknown): Promise<ApiResult> {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return (await r.json()) as ApiResult;
}

/** 按错误码取本地化文案；无码或未知码时用操作级通用文案兜底。 */
function errText(labels: AccountLabels, error: ApiError | undefined, fallback: string): string {
  const code = error?.code as AuthErrorCode | undefined;
  if (code && labels.errors[code]) return labels.errors[code];
  return fallback;
}

function Msg({ text, ok }: { text: string; ok: boolean }) {
  if (!text) return null;
  return (
    <p className={`mt-3 text-sm ${ok ? "text-emerald-300" : "text-red-300"}`} role="status">
      {text}
    </p>
  );
}

/* ---------------- 登录 / 注册 ---------------- */

export function AuthForms(props: {
  labels: AccountLabels;
  loginTitle?: string;
  registerTitle?: string;
  /** OAuth 可用性（服务端页按环境变量传入；未传时按未配置处理，绝不假装可用）。 */
  oauth?: { google: boolean; telegram: boolean };
}) {
  const { labels, loginTitle, registerTitle } = props;
  const oauth = props.oauth ?? { google: false, telegram: false };
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [msg, setMsg] = useState("");
  const [msgOk, setMsgOk] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setMsg("");
    setBusy(true);
    try {
      const url = mode === "login" ? "/api/auth/email/login" : "/api/auth/email/register";
      const body = mode === "login" ? { email, password } : { email, password, display_name: displayName };
      const j = await postJson(url, body);
      if (!j.ok) {
        setMsgOk(false);
        setMsg(errText(labels, j.error, labels.operationFailed));
        return;
      }
      setMsgOk(true);
      setMsg(mode === "login" ? labels.loginSuccess : labels.registerSuccess);
      window.location.reload();
    } catch {
      setMsgOk(false);
      setMsg(labels.networkError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card">
      {/* 表单标题接线：auth.login_title / auth.register_title
          已发布时由调用方经 props 传入，随登录/注册模式切换；登录页与
          用户中心未登录分支共用此组件。 */}
      <h2 className="mb-4 text-center text-lg font-semibold text-slate-100">
        {mode === "login" ? (loginTitle ?? labels.loginTitle) : (registerTitle ?? labels.registerTitle)}
      </h2>
      <div className="flex gap-2">
        <button type="button" onClick={() => setMode("login")} className={mode === "login" ? "btn-primary min-h-11 flex-1" : "btn-ghost min-h-11 flex-1"}>
          {labels.emailLoginTab}
        </button>
        <button type="button" onClick={() => setMode("register")} className={mode === "register" ? "btn-primary min-h-11 flex-1" : "btn-ghost min-h-11 flex-1"}>
          {labels.emailRegisterTab}
        </button>
      </div>
      <div className="mt-4 flex flex-col gap-3">
        {mode === "register" ? (
          <input className={inputCls} value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder={labels.nicknamePh} autoComplete="nickname" />
        ) : null}
        <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={labels.emailPh} autoComplete="email" />
        <input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={labels.passwordPh} autoComplete={mode === "login" ? "current-password" : "new-password"} />
        <button type="button" className="btn-primary min-h-11 w-full" disabled={busy} onClick={() => void submit()}>
          {busy ? labels.submitting : mode === "login" ? labels.loginBtn : labels.registerBtn}
        </button>
      </div>
      <Msg text={msg} ok={msgOk} />
      <div className="mt-5 flex flex-col gap-2">
        {/* F1（N01）：OAuth 按钮按服务端传入的配置状态渲染——已配置时为
            真实授权入口（/api/auth/google、/api/auth/telegram），未配置时
            禁用并诚实标注“未配置”，不模拟成功。 */}
        {oauth.google ? (
          <Link href="/api/auth/google" className="btn-ghost min-h-11 w-full">
            {labels.googleBtn}
          </Link>
        ) : (
          <button type="button" disabled className="btn-ghost min-h-11 w-full opacity-50" title={labels.googleUnavailable}>
            {labels.googleBtn} · {labels.oauthNotConfigured}
          </button>
        )}
        {oauth.telegram ? (
          <Link href="/api/auth/telegram" className="btn-ghost min-h-11 w-full">
            {labels.telegramBtn}
          </Link>
        ) : (
          <button type="button" disabled className="btn-ghost min-h-11 w-full opacity-50" title={labels.telegramUnavailable}>
            {labels.telegramBtn} · {labels.oauthNotConfigured}
          </button>
        )}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        {oauth.google && oauth.telegram
          ? labels.oauthAvailable
          : !oauth.google && !oauth.telegram
            ? labels.oauthNote
            : fmt(labels.oauthPartial, {
                available: oauth.google ? "Google" : "Telegram",
                missing: oauth.google ? "Telegram" : "Google",
              })}
      </p>
    </div>
  );
}

/* ---------------- 资料编辑 ---------------- */

export function ProfileForm(props: {
  labels: AccountLabels;
  displayName: string;
  avatarUrl: string;
  bio: string;
}) {
  const { labels } = props;
  const [displayName, setDisplayName] = useState(props.displayName);
  const [avatarUrl, setAvatarUrl] = useState(props.avatarUrl);
  const [bio, setBio] = useState(props.bio);
  const [msg, setMsg] = useState("");
  const [msgOk, setMsgOk] = useState(false);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setMsg("");
    setBusy(true);
    try {
      const r = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ display_name: displayName, avatar_url: avatarUrl, bio }),
      });
      const j = (await r.json()) as ApiResult;
      if (!j.ok) {
        setMsgOk(false);
        // /api/auth/me 尚未错误码化（不在 B 组文件归属内）：有码按码取文案，
        // 否则用通用「保存失败」，不原样展示中文 message。
        setMsg(errText(labels, j.error, labels.saveFailed));
        return;
      }
      setMsgOk(true);
      setMsg(labels.saved);
      window.location.reload();
    } catch {
      setMsgOk(false);
      setMsg(labels.networkError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 flex flex-col gap-3">
      <label className="text-xs text-slate-400">
        {labels.nickname}
        <input className={`${inputCls} mt-1`} value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={30} />
      </label>
      <label className="text-xs text-slate-400">
        {labels.avatarUrl}
        <input className={`${inputCls} mt-1`} value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="https://…" />
      </label>
      <label className="text-xs text-slate-400">
        {labels.bio}
        <textarea className={`${inputCls} mt-1`} value={bio} onChange={(e) => setBio(e.target.value)} rows={3} maxLength={500} />
      </label>
      <button type="button" className="btn-primary min-h-11 w-full self-start sm:w-auto" disabled={busy} onClick={() => void save()}>
        {labels.saveProfile}
      </button>
      <Msg text={msg} ok={msgOk} />
    </div>
  );
}

/* ---------------- 改密 ---------------- */

export function PasswordForm({ labels }: { labels: AccountLabels }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState("");
  const [msgOk, setMsgOk] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setMsg("");
    if (newPassword !== confirm) {
      setMsgOk(false);
      setMsg(labels.passwordMismatch);
      return;
    }
    setBusy(true);
    try {
      const j = await postJson("/api/auth/email/change-password", { current_password: currentPassword, new_password: newPassword });
      if (!j.ok) {
        setMsgOk(false);
        setMsg(errText(labels, j.error, labels.changeFailed));
        return;
      }
      setMsgOk(true);
      setMsg(labels.passwordChanged);
      setCurrentPassword("");
      setNewPassword("");
      setConfirm("");
    } catch {
      setMsgOk(false);
      setMsg(labels.networkError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 flex flex-col gap-3">
      <input className={inputCls} type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder={labels.currentPasswordPh} autoComplete="current-password" />
      <input className={inputCls} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder={labels.newPasswordPh} autoComplete="new-password" />
      <input className={inputCls} type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={labels.confirmPasswordPh} autoComplete="new-password" />
      <button type="button" className="btn-primary min-h-11 w-full self-start sm:w-auto" disabled={busy} onClick={() => void submit()}>
        {labels.changePassword}
      </button>
      <Msg text={msg} ok={msgOk} />
    </div>
  );
}

/* ---------------- 会话管理 ---------------- */

export interface SessionItem {
  id: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  current: boolean;
}

export function SessionsList({ labels, initial }: { labels: AccountLabels; initial: SessionItem[] }) {
  const [sessions, setSessions] = useState(initial);
  const [msg, setMsg] = useState("");
  const locale = labels.locale;

  const revoke = async (id: string) => {
    const j = await postJson("/api/auth/email/sessions", { session_id: id });
    if (!j.ok) {
      setMsg(errText(labels, j.error, labels.revokeFailed));
      return;
    }
    setSessions((prev) => prev.map((s) => (s.id === id ? { ...s, revoked_at: new Date().toISOString() } : s)));
  };

  const revokeAll = async () => {
    const j = await postJson("/api/auth/email/sessions", { all: true });
    if (!j.ok) {
      setMsg(errText(labels, j.error, labels.revokeFailed));
      return;
    }
    setSessions((prev) => prev.map((s) => (s.current ? s : { ...s, revoked_at: new Date().toISOString() })));
    setMsg(labels.revokedAll);
  };

  return (
    <div className="mt-3">
      <ul className="space-y-2 text-sm text-slate-300">
        {sessions.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 px-3 py-2">
            <span>
              {s.current ? labels.currentSession : labels.otherSession} ·{" "}
              {fmt(labels.createdAt, { date: new Date(s.created_at).toLocaleString(locale) })}
              {s.revoked_at ? ` · ${labels.revoked}` : ` · ${fmt(labels.validUntil, { date: new Date(s.expires_at).toLocaleDateString(locale) })}`}
            </span>
            {!s.current && !s.revoked_at ? (
              <button type="button" className="inline-flex min-h-11 items-center px-1 py-1.5 text-xs text-red-300 hover:underline" onClick={() => void revoke(s.id)}>
                {labels.revoke}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <button type="button" className="btn-ghost mt-3 min-h-11" onClick={() => void revokeAll()}>
        {labels.revokeAll}
      </button>
      <Msg text={msg} ok={false} />
    </div>
  );
}

/* ---------------- 通知开关 + 通知列表 ---------------- */

export type NotifPrefsState = Record<string, boolean>;

export interface NotifListItem {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string;
  is_read: number;
  created_at: string;
}

export function NotificationSettings(props: {
  labels: AccountLabels;
  initialPrefs: NotifPrefsState;
  initialItems: NotifListItem[];
}) {
  const { labels } = props;
  const [prefs, setPrefs] = useState<NotifPrefsState>(props.initialPrefs);
  const [items, setItems] = useState<NotifListItem[]>(props.initialItems);
  const [msg, setMsg] = useState("");
  const locale = labels.locale;
  // 通知类型标签复用字典 notifications.type*（审计 B-01：不要重复造轮子）。
  const typeLabel = (type: string): string => labels.notifTypes[type] ?? type;

  const toggle = async (type: string, value: boolean) => {
    const next = { ...prefs, [type]: value };
    setPrefs(next);
    try {
      const r = await fetch("/api/notifications/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      const j = (await r.json()) as { ok: boolean };
      if (!j.ok) setMsg(labels.toggleFailed);
      else {
        setMsg("");
        // 关闭的类型立即从列表中隐藏（与服务端过滤一致）。
        const res = await fetch("/api/notifications?limit=10");
        const lj = (await res.json()) as { ok: boolean; data?: { items: NotifListItem[] } };
        if (lj.ok && lj.data) setItems(lj.data.items);
      }
    } catch {
      setMsg(labels.toggleNetworkError);
    }
  };

  const readAll = async () => {
    await postJson("/api/notifications/read-all", {});
    setItems((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
  };

  const markRead = async (id: string) => {
    await postJson(`/api/notifications/${encodeURIComponent(id)}/read`, {});
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
  };

  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-4">
        {Object.entries(labels.notifTypes).map(([type, label]) => (
          <label key={type} className="flex cursor-pointer items-center gap-2 py-2 text-sm text-slate-300">
            <input type="checkbox" checked={prefs[type] !== false} onChange={(e) => void toggle(type, e.target.checked)} />
            {label}
          </label>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-500">{labels.notifNote}</p>
      <Msg text={msg} ok={false} />
      <div className="mt-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-200">{labels.recentNotifs}</h3>
        <button type="button" onClick={() => void readAll()} className="inline-flex min-h-11 items-center px-1 py-1.5 text-xs text-[#7cc4ff] hover:underline">
          {labels.markAllRead}
        </button>
      </div>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">{labels.noNotifs}</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {items.map((n) => (
            <li key={n.id} className="rounded-xl border border-white/10 px-3 py-2 text-sm">
              <span className="flex items-center gap-2 text-xs text-slate-400">
                <span className="chip">{typeLabel(n.type)}</span>
                {n.is_read ? null : <span className="h-2 w-2 rounded-full bg-red-500" />}
                <span>{new Date(n.created_at).toLocaleString(locale)}</span>
              </span>
              <a
                href={n.link || "#"}
                onClick={() => void markRead(n.id)}
                className="mt-1 block break-words font-medium text-slate-100 hover:underline"
              >
                {n.title}
              </a>
              {n.body ? <p className="mt-0.5 break-words text-xs text-slate-400">{n.body}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------------- 注销申请 ---------------- */

export function DeleteRequestForm({ labels }: { labels: AccountLabels }) {
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [msg, setMsg] = useState("");
  const [msgOk, setMsgOk] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setMsg("");
    setBusy(true);
    try {
      const j = await postJson("/api/auth/email/delete-request", { reason });
      if (!j.ok) {
        setMsgOk(false);
        setMsg(errText(labels, j.error, labels.submitFailed));
        return;
      }
      setMsgOk(true);
      setMsg(labels.deleteSubmitted);
    } catch {
      setMsgOk(false);
      setMsg(labels.networkError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 flex flex-col gap-3">
      <textarea className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500} placeholder={labels.reasonPh} />
      <label className="flex cursor-pointer items-center gap-2 py-2 text-sm text-slate-300">
        <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        {labels.confirmDelete}
      </label>
      <button type="button" className="btn-ghost min-h-11 w-full self-start sm:w-auto" disabled={busy || !confirmed} onClick={() => void submit()}>
        {labels.submitDelete}
      </button>
      <Msg text={msg} ok={msgOk} />
    </div>
  );
}

/* ---------------- 退出登录 ---------------- */

export function LogoutButton({ labels }: { labels: AccountLabels }) {
  return (
    <button
      type="button"
      className="btn-ghost min-h-11"
      onClick={() => {
        void postJson("/api/auth/email/logout", {}).then(() => window.location.reload());
      }}
    >
      {labels.logout}
    </button>
  );
}

/* ---------------- 浏览历史（本地） ---------------- */

interface HistoryEntry {
  title: string;
  url: string;
  at: string;
}

/**
 * 浏览历史：migration-003 没有服务端浏览历史表，此处读浏览器本地记录
 *（localStorage `jb8-browse-history`，由各页面在跳转时写入；总协调人集成）。
 * 无记录时显示本地化空状态，不编造。
 */
export function BrowseHistory({ labels }: { labels: AccountLabels }) {
  const [entries, setEntries] = useState<HistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem("jb8-browse-history");
      if (raw) {
        const parsed = JSON.parse(raw) as HistoryEntry[];
        if (Array.isArray(parsed)) return parsed.slice(0, 20);
      }
    } catch {
      // 忽略：本地记录损坏时显示空历史。
    }
    return [];
  });
  const locale = labels.locale;
  const clear = () => {
    try {
      localStorage.removeItem("jb8-browse-history");
    } catch {
      // 忽略。
    }
    setEntries([]);
  };
  if (entries.length === 0) {
    return <p className="mt-3 text-sm text-slate-500">{labels.noHistory}</p>;
  }
  return (
    <div className="mt-3">
      <ul className="space-y-1.5 text-sm text-slate-300">
        {entries.map((e, i) => (
          <li key={`${e.url}-${i}`}>
            <a href={e.url} className="break-all hover:underline">
              {e.title || e.url}
            </a>
            <span className="ml-2 text-xs text-slate-500">{new Date(e.at).toLocaleString(locale)}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="mt-3 inline-block py-1.5 text-xs text-slate-400 hover:underline" onClick={clear}>
        {labels.clearHistory}
      </button>
    </div>
  );
}
