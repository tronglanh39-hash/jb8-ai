/**
 * JB8.ai — 顶部铃铛未读通知（V3.8 P0-8，E 组新建）。
 * 集成由总协调人做：在 Header 中挂载 <NotificationBell locale={locale} />。
 * 未登录时只显示一个跳登录页的铃铛（不请求未读数、不报错）。
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

interface NotifItem {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string;
  is_read: number;
  created_at: string;
}

type Dict = Record<string, unknown>;

function t(dict: Dict | undefined, path: string, fallback: string): string {
  let cur: unknown = dict;
  for (const key of path.split(".")) {
    if (cur && typeof cur === "object") cur = (cur as Dict)[key];
    else return fallback;
  }
  return typeof cur === "string" && cur ? cur : fallback;
}

/**
 * 通知类型标签（A 组，V3.8 本地化修复）：旧实现是写死中文的 TYPE_LABEL，
 * /en、/ko 等页顶铃铛的 aria-label 与下拉文案全是中文。现走
 * locales/*.json 的 `notifications` 组，缺 key 时用英文兜底。
 * 注意：通知本身的 title/body 由服务端在生成时按用户语言本地化
 * （lib/user-auth.ts 的 localizedNotifText，D-01），此处直接展示；
 * 2026-11-26 之前已入库的旧通知仍为中文原文，无法追溯翻译。
 * 时间按页面语言格式化（D-07），不用浏览器默认语言。
 */
function typeLabel(dict: Dict | undefined, type: string): string {
  const key: string | undefined = {
    system: "typeSystem",
    reply: "typeReply",
    moderation: "typeModeration",
    ban: "typeBan",
    demotion: "typeDemotion",
  }[type];
  if (!key) return type;
  return t(dict, `notifications.${key}`, type);
}

export default function NotificationBell({
  locale = "zh-CN",
  dict,
}: {
  locale?: string;
  dict?: Dict;
}) {
  const router = useRouter();
  const [unread, setUnread] = useState(0);
  const [authed, setAuthed] = useState(false);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotifItem[]>([]);
  const boxRef = useRef<HTMLDivElement>(null);

  const refreshUnread = useCallback(async () => {
    try {
      const r = await fetch("/api/notifications/unread");
      if (r.status === 401) {
        setAuthed(false);
        setUnread(0);
        return;
      }
      const j = (await r.json()) as { ok: boolean; data?: { unread: number } };
      if (j.ok && j.data) {
        setAuthed(true);
        setUnread(j.data.unread);
      }
    } catch {
      // 未读数拉取失败不打扰用户。
    }
  }, []);

  useEffect(() => {
    const t0 = window.setTimeout(() => void refreshUnread(), 0);
    const onFocus = () => void refreshUnread();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearTimeout(t0);
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshUnread]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open ]);

  const toggle = async () => {
    if (!authed) {
      router.push(`/${locale}/login`);
      return;
    }
    const next = !open;
    setOpen(next);
    if (next) {
      try {
        const r = await fetch("/api/notifications?limit=5");
        const j = (await r.json()) as { ok: boolean; data?: { items: NotifItem[] } };
        if (j.ok && j.data) setItems(j.data.items);
      } catch {
        // 忽略。
      }
    }
  };

  const markRead = async (id: string) => {
    try {
      await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: "POST" });
    } catch {
      // 忽略。
    }
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    setUnread((n) => Math.max(0, n - 1));
  };

  const readAll = async () => {
    try {
      await fetch("/api/notifications/read-all", { method: "POST" });
    } catch {
      // 忽略。
    }
    setItems((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    setUnread(0);
  };

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => void toggle()}
        aria-label={unread > 0 ? t(dict, "notifications.unreadWithCount", "{count} unread notifications").replaceAll("{count}", String(unread)) : t(dict, "notifications.label", "Notifications")}
        className="relative rounded-full border border-white/15 p-2 text-slate-200 hover:bg-white/5"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {authed && unread > 0 ? (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>
      {open && authed ? (
        <div className="card absolute right-0 z-[80] mt-2 w-80 max-w-[calc(100vw-2rem)] p-0">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <span className="text-sm font-semibold text-slate-100">{t(dict, "notifications.title", "Notifications")}</span>
            <button type="button" onClick={() => void readAll()} className="text-xs text-[#7cc4ff] hover:underline">
              {t(dict, "notifications.markAllRead", "Mark all read")}
            </button>
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-400">{t(dict, "notifications.noNotifications", "No notifications yet")}</p>
          ) : (
            <ul className="max-h-80 overflow-y-auto">
              {items.map((n) => (
                <li key={n.id} className="border-b border-white/5 last:border-0">
                  <a
                    href={n.link || `/${locale}/account`}
                    onClick={() => void markRead(n.id)}
                    className="block px-4 py-3 hover:bg-white/5"
                  >
                    <span className="flex items-center gap-2 text-xs text-slate-400">
                      <span className="chip">{typeLabel(dict, n.type)}</span>
                      {n.is_read ? null : <span className="h-2 w-2 rounded-full bg-red-500" aria-label={t(dict, "notifications.unreadBadge", "Unread")} />}
                      <span>{new Date(n.created_at).toLocaleString(locale)}</span>
                    </span>
                    <span className="mt-1 block text-sm font-medium text-slate-100">{n.title}</span>
                    {n.body ? <span className="mt-0.5 block text-xs text-slate-400">{n.body}</span> : null}
                  </a>
                </li>
              ))}
            </ul>
          )}
          <a href={`/${locale}/account`} className="block px-4 py-3 text-center text-xs text-[#7cc4ff] hover:underline">
            {t(dict, "notifications.viewAll", "View all notifications")}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>
          </a>
        </div>
      ) : null}
    </div>
  );
}
