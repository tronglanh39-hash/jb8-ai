"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, Pager, SelectField, useDirtyGuard, useErr, type PageData } from "../client";
import { ConfirmDialog, EmptyState, ErrorState, INPUT, PageHead, Section, StatusPill, Table } from "../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface NotificationRow {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  link: string;
  locale?: string;
  is_read: number;
  created_at: string;
  user_name?: string | null;
  user_email?: string | null;
}

// 10 语言：zh-CN / en 必填（英文用作回退），其余 8 种可选，缺失时该语言
// 用户收到英文版并标注“[English version — …]”。
const OTHER_LOCALES = ["zh-TW", "ja", "ko", "th", "es", "fr", "ar", "ru"] as const;

/**
 * 站内通知（F2 G7，2026-11-28）：列表核查 + 手动发送入口。
 * 手动发送：指定用户或全站广播，须填原因、记审计；标题/正文按收件人
 * 语言生成（zh-CN + en 必填，其余语言可选，缺失回退英文并标注）。
 * 历史中文通知保持原样，不改写。
 */
export default function AdminNotificationsPage() {
  const t = getAdminDict(resolveAdminLocale()).notifications;
  const [rows, setRows] = useState<PageData<NotificationRow> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const { err, setErr, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  // 手动发送表单
  const [scope, setScope] = useState("user");
  const [userEmail, setUserEmail] = useState("");
  const [titleZh, setTitleZh] = useState("");
  const [bodyZh, setBodyZh] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [bodyEn, setBodyEn] = useState("");
  const [otherTitles, setOtherTitles] = useState<Record<string, string>>({});
  const [otherBodies, setOtherBodies] = useState<Record<string, string>>({});
  const [link, setLink] = useState("");
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(false);
  const [showBroadcastConfirm, setShowBroadcastConfirm] = useState(false);
  const sendDirty = Boolean(scope === "user" && userEmail) || Boolean(titleZh || bodyZh || titleEn || bodyEn || link || reason || Object.values(otherTitles).some(Boolean) || Object.values(otherBodies).some(Boolean));
  const { discardDialog } = useDirtyGuard(sendDirty);

  async function sendNotification(e: React.FormEvent) {
    e.preventDefault();
    setOkMsg("");
    if (!titleZh.trim() && !titleEn.trim()) { setErr(t.titleRequired); return; }
    if (!bodyZh.trim() && !bodyEn.trim()) { setErr(t.bodyRequired); return; }
    if (reason.trim().length < 2) { setErr(t.reasonTooShort); return; }
    // 全站广播不可撤回：先弹二次确认，确认后才真正发送；指定用户发送不弹。
    if (scope === "broadcast") { setShowBroadcastConfirm(true); return; }
    await doSend();
  }

  async function doSend() {
    setSending(true);
    try {
      const titles: Record<string, string> = {};
      const bodies: Record<string, string> = {};
      if (titleZh.trim()) titles["zh-CN"] = titleZh.trim();
      if (titleEn.trim()) titles.en = titleEn.trim();
      if (bodyZh.trim()) bodies["zh-CN"] = bodyZh.trim();
      if (bodyEn.trim()) bodies.en = bodyEn.trim();
      for (const l of OTHER_LOCALES) {
        if (otherTitles[l]?.trim()) titles[l] = otherTitles[l].trim();
        if (otherBodies[l]?.trim()) bodies[l] = otherBodies[l].trim();
      }
      const res = await run(() => api<{ scope: string; sent: number; fallback: number; total: number }>("/api/admin/notifications/send", {
        method: "POST",
        body: JSON.stringify({
          scope,
          user_email: scope === "user" ? userEmail.trim() : undefined,
          titles, bodies, link: link.trim() || undefined, reason: reason.trim(),
        }),
      }));
      if (!res) return;
      setOkMsg(t.sent(res.sent, res.total, res.fallback));
      setUserEmail(""); setTitleZh(""); setBodyZh(""); setTitleEn(""); setBodyEn("");
      setOtherTitles({}); setOtherBodies({}); setLink(""); setReason("");
      await load();
    } finally {
      setSending(false);
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const sp = new URLSearchParams({ page: String(page), limit: "20" });
      if (q) sp.set("q", q);
      if (type) sp.set("type", type);
      if (unreadOnly) sp.set("unread", "1");
      setRows(await api<PageData<NotificationRow>>(`/api/admin/notifications?${sp}`));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [page, q, type, unreadOnly, t.loadFailed]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
      />
      <Err text={err} />
      {okMsg ? <Ok text={okMsg} /> : null}
      {discardDialog}
      <ConfirmDialog
        open={showBroadcastConfirm}
        title={t.broadcastTitle}
        desc={t.broadcastDesc}
        confirmLabel={t.broadcastConfirm}
        onConfirm={() => { setShowBroadcastConfirm(false); void doSend(); }}
        onCancel={() => setShowBroadcastConfirm(false)}
      />
      <Section title={t.manualTitle} desc={t.manualDesc}>
        <form onSubmit={sendNotification} className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField label={t.scopeLabel} value={scope} onChange={setScope} options={[
              { value: "user", label: t.scopeUser },
              { value: "broadcast", label: t.scopeBroadcast },
            ]} />
            {scope === "user" ? (
              <Field label={t.recipientLabel} value={userEmail} onChange={setUserEmail} placeholder={t.recipientPlaceholder} required />
            ) : (
              <label className="block text-sm text-zinc-300">
                <span className="font-medium text-zinc-200">{t.recipientLabel}</span>
                <span className="mt-1 block">
                  <input disabled value="" placeholder={t.broadcastRecipientPlaceholder} aria-label={t.recipientAriaBroadcast} className={`${INPUT} cursor-not-allowed opacity-50`} />
                </span>
                <span className="mt-1 block text-xs text-zinc-500">{t.broadcastRecipientHint}</span>
              </label>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t.titleZhLabel} value={titleZh} onChange={setTitleZh} placeholder={t.titleZhPlaceholder} required />
            <Field label={t.titleEnLabel} value={titleEn} onChange={setTitleEn} placeholder={t.titleEnPlaceholder} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t.bodyZhLabel} value={bodyZh} onChange={setBodyZh} placeholder={t.bodyZhPlaceholder} required />
            <Field label={t.bodyEnLabel} value={bodyEn} onChange={setBodyEn} placeholder={t.bodyEnPlaceholder} required />
          </div>
          <details className="rounded-xl border border-white/10 bg-[#0d1428] p-3">
            <summary className="cursor-pointer text-sm text-zinc-200">{t.otherLangsTitle}</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {OTHER_LOCALES.map((l) => (
                <div key={l} className="grid gap-2">
                  <Field label={t.otherTitleLabel(l)} value={otherTitles[l] ?? ""} onChange={(v) => setOtherTitles({ ...otherTitles, [l]: v })} />
                  <Field label={t.otherBodyLabel(l)} value={otherBodies[l] ?? ""} onChange={(v) => setOtherBodies({ ...otherBodies, [l]: v })} />
                </div>
              ))}
            </div>
          </details>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t.linkLabel} value={link} onChange={setLink} placeholder={t.linkPlaceholder} />
            <Field label={t.reasonLabel} value={reason} onChange={setReason} placeholder={t.reasonPlaceholder} required />
          </div>
          <div><Btn type="submit" disabled={sending}>{sending ? t.sending : scope === "broadcast" ? t.sendBroadcast : t.sendNotification}</Btn></div>
        </form>
      </Section>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-64"><Field label={t.searchLabel} value={q} onChange={(v) => { setQ(v); setPage(1); }} /></div>
        <div className="w-44">
          <SelectField label={t.typeLabel} value={type} onChange={(v) => { setType(v); setPage(1); }}
            options={[
              { value: "", label: t.allTypes },
              { value: "ban", label: t.typeName("ban") },
              { value: "unban", label: t.typeName("unban") },
              { value: "points", label: t.typeName("points") },
              { value: "level", label: t.typeName("level") },
              { value: "level_up", label: t.typeName("level_up") },
              { value: "moderation", label: t.typeName("moderation") },
              { value: "recommended", label: t.typeName("recommended") },
              { value: "report", label: t.typeName("report") },
              { value: "system", label: t.typeName("system") },
            ]} />
        </div>
        <div className="flex items-end pb-1">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-200">
            <input type="checkbox" checked={unreadOnly} onChange={(e) => { setUnreadOnly(e.target.checked); setPage(1); }} className="h-4 w-4 accent-[#7C5CFF]" />
            {t.unreadOnly}
          </label>
        </div>
      </div>
      {loading ? (
        <Section title={t.recordsTitlePlain}><Table headers={[t.colTime, t.colUser, t.typeLabel, t.colTitleBody, t.colLocale, t.colStatus]} rows={[]} loading /></Section>
      ) : loadErr ? (
        <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>
      ) : (
        <Section title={t.recordsTitle(rows?.total ?? 0)} desc={t.recordsDesc}>
          {rows && rows.items.length > 0 ? (
            <Table
              headers={[t.colTime, t.colUser, t.typeLabel, t.colTitleBody, t.colLocale, t.colStatus]}
              rows={rows.items.map((n) => [
                n.created_at.slice(0, 19).replace("T", " "),
                <span key="u">{n.user_name || "—"}<span className="block text-xs text-zinc-500">{n.user_email || n.user_id}</span></span>,
                t.typeName(n.type),
                <span key="t">{n.title}<span className="block max-w-96 truncate text-xs text-zinc-500">{n.body}</span>{n.link ? <span className="block text-xs text-sky-400">{n.link}</span> : null}</span>,
                n.locale || t.localeUnknown,
                <StatusPill key="r" text={n.is_read ? t.read : t.unread} tone={n.is_read ? undefined : "gold"} />,
              ])}
            />
          ) : (
            <EmptyState title={t.emptyTitle} desc={t.emptyDesc} />
          )}
        </Section>
      )}
      {rows && !loadErr ? <Pager page={rows.page} pages={rows.pages} total={rows.total} onPage={setPage} /> : null}
    </div>
  );
}
