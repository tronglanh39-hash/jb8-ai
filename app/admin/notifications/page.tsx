"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, Pager, SelectField, useDirtyGuard, useErr, type PageData } from "../client";
import { ConfirmDialog, EmptyState, ErrorState, INPUT, PageHead, Section, StatusPill, Table } from "../ui";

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

const TYPE_LABELS: Record<string, string> = {
  ban: "封禁",
  unban: "解封",
  points: "积分",
  level: "等级",
  level_up: "升级",
  moderation: "审核",
  recommended: "推荐",
  report: "举报",
  system: "系统",
};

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
    if (!titleZh.trim() && !titleEn.trim()) { setErr("标题（中文或英文）至少填写一种。"); return; }
    if (!bodyZh.trim() && !bodyEn.trim()) { setErr("正文（中文或英文）至少填写一种。"); return; }
    if (reason.trim().length < 2) { setErr("发送原因至少填写 2 个字（记审计）。"); return; }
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
      setOkMsg(`已发送 ${res.sent}/${res.total} 条${res.fallback ? `，其中 ${res.fallback} 条因该语言无翻译回退英文并标注` : ""}（已记审计）。`);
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
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [page, q, type, unreadOnly]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <PageHead
        title="站内通知"
        intro="用户收到的站内通知记录。封禁、积分/等级调整、帖子审核、举报处理等管理动作都会写一条通知，用户在前台铃铛里查看；这里可按用户、类型核查送达情况，也可手动发送通知。"
      />
      <Err text={err} />
      {okMsg ? <Ok text={okMsg} /> : null}
      {discardDialog}
      <ConfirmDialog
        open={showBroadcastConfirm}
        title="发送全站广播"
        desc="这条通知将发给全部活跃用户，发送后不可撤回。确定发送吗？"
        confirmLabel="确认发送广播"
        onConfirm={() => { setShowBroadcastConfirm(false); void doSend(); }}
        onCancel={() => setShowBroadcastConfirm(false)}
      />
      <Section title="手动发送通知" desc="指定用户（按邮箱）或全站广播；须填原因并记审计。标题/正文按收件人语言生成：中文 + 英文必填，其余 7 种语言可选——某语言缺翻译时，该语言用户收到英文版并标注“[English version — translation for … is not available yet]”。历史通知不受影响。">
        <form onSubmit={sendNotification} className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField label="发送范围" value={scope} onChange={setScope} options={[
              { value: "user", label: "指定用户" },
              { value: "broadcast", label: "全站广播（全部活跃用户）" },
            ]} />
            {scope === "user" ? (
              <Field label="收件用户邮箱" value={userEmail} onChange={setUserEmail} placeholder="如 user@example.com" required />
            ) : (
              <label className="block text-sm text-zinc-300">
                <span className="font-medium text-zinc-200">收件用户邮箱</span>
                <span className="mt-1 block">
                  <input disabled value="" placeholder="全站广播将发给全部活跃用户" aria-label="收件用户邮箱（广播时不填）" className={`${INPUT} cursor-not-allowed opacity-50`} />
                </span>
                <span className="mt-1 block text-xs text-zinc-500">广播模式无需指定收件人，将发给全部活跃用户。</span>
              </label>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="标题（中文，必填）" value={titleZh} onChange={setTitleZh} placeholder="如：系统维护通知" required />
            <Field label="标题（英文，必填）" value={titleEn} onChange={setTitleEn} placeholder="e.g. System maintenance notice" required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="正文（中文，必填）" value={bodyZh} onChange={setBodyZh} placeholder="通知正文（中文）" required />
            <Field label="正文（英文，必填）" value={bodyEn} onChange={setBodyEn} placeholder="Notification body (English)" required />
          </div>
          <details className="rounded-xl border border-white/10 bg-[#0d1428] p-3">
            <summary className="cursor-pointer text-sm text-zinc-200">其他 7 种语言标题/正文（可选：zh-TW / ja / ko / th / es / fr / ar）</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {OTHER_LOCALES.map((l) => (
                <div key={l} className="grid gap-2">
                  <Field label={`标题（${l}）`} value={otherTitles[l] ?? ""} onChange={(v) => setOtherTitles({ ...otherTitles, [l]: v })} />
                  <Field label={`正文（${l}）`} value={otherBodies[l] ?? ""} onChange={(v) => setOtherBodies({ ...otherBodies, [l]: v })} />
                </div>
              ))}
            </div>
          </details>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="跳转链接（可选）" value={link} onChange={setLink} placeholder="如 /zh-CN/community" />
            <Field label="发送原因（必填，记审计）" value={reason} onChange={setReason} placeholder="如：全站维护公告" required />
          </div>
          <div><Btn type="submit" disabled={sending}>{sending ? "发送中…" : scope === "broadcast" ? "发送广播" : "发送通知"}</Btn></div>
        </form>
      </Section>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-64"><Field label="搜索（标题/正文/用户邮箱/昵称）" value={q} onChange={(v) => { setQ(v); setPage(1); }} /></div>
        <div className="w-44">
          <SelectField label="类型" value={type} onChange={(v) => { setType(v); setPage(1); }}
            options={[
              { value: "", label: "全部" },
              { value: "ban", label: "封禁" },
              { value: "unban", label: "解封" },
              { value: "points", label: "积分" },
              { value: "level", label: "等级" },
              { value: "level_up", label: "升级" },
              { value: "moderation", label: "审核" },
              { value: "recommended", label: "推荐" },
              { value: "report", label: "举报" },
              { value: "system", label: "系统" },
            ]} />
        </div>
        <div className="flex items-end pb-1">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-200">
            <input type="checkbox" checked={unreadOnly} onChange={(e) => { setUnreadOnly(e.target.checked); setPage(1); }} className="h-4 w-4 accent-[#7C5CFF]" />
            仅看未读
          </label>
        </div>
      </div>
      {loading ? (
        <Section title="通知记录"><Table headers={["时间", "用户", "类型", "标题/正文", "语言", "状态"]} rows={[]} loading /></Section>
      ) : loadErr ? (
        <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>
      ) : (
        <Section title={`通知记录（共 ${rows?.total ?? 0} 条）`} desc="管理动作产生的通知按收件人语言生成（zh/en 模板，其余语言缺译时回退英文并标注）；历史中文通知保持原样。">
          {rows && rows.items.length > 0 ? (
            <Table
              headers={["时间", "用户", "类型", "标题/正文", "语言", "状态"]}
              rows={rows.items.map((n) => [
                n.created_at.slice(0, 19).replace("T", " "),
                <span key="u">{n.user_name || "—"}<span className="block text-xs text-zinc-500">{n.user_email || n.user_id}</span></span>,
                TYPE_LABELS[n.type] ?? n.type,
                <span key="t">{n.title}<span className="block max-w-96 truncate text-xs text-zinc-500">{n.body}</span>{n.link ? <span className="block text-xs text-sky-400">{n.link}</span> : null}</span>,
                n.locale || "zh-CN",
                <StatusPill key="r" text={n.is_read ? "已读" : "未读"} tone={n.is_read ? undefined : "gold"} />,
              ])}
            />
          ) : (
            <EmptyState title="暂无通知" desc="当前筛选下没有通知记录；管理动作（封禁、积分调整、审核等）产生通知后会显示在这里。" />
          )}
        </Section>
      )}
      {rows && !loadErr ? <Pager page={rows.page} pages={rows.pages} total={rows.total} onPage={setPage} /> : null}
    </div>
  );
}
