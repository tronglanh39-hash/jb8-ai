"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, Pager, SelectField, useDirtyGuard, useErr, downloadCsv, type PageData } from "../client";
import { PageHead, Section, StatusPill, Table, EmptyState, ErrorState, Card } from "../ui";
import { DonutChart, FunnelBars } from "../charts";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface AffEvent {
  id: string; click_id: string; platform_slug: string; event_type: string; sub_id: string;
  utm_source: string; utm_medium: string; utm_campaign: string; amount: string; currency: string;
  status: string; created_at: string;
}
interface ByPlatform { platform_slug: string; event_type: string; n: number }
interface ByStatus { status: string; n: number; amount: number }

/**
 * Affiliate: read-only list of real events plus per-platform stats.
 * Click tracking and postback writes are handled by app/api/affiliate/**;
 * this page never writes. Affiliate links themselves are edited in
 * Platform management (official_url / affiliate_url).
 */
export default function AdminAffiliatePage() {
  const t = getAdminDict(resolveAdminLocale()).affiliate;
  const [data, setData] = useState<(PageData<AffEvent> & { byPlatform: ByPlatform[]; byStatus: ByStatus[] }) | null>(null);
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [okMsg, setOkMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [pending, setPending] = useState<{ event: AffEvent; next: "confirmed" | "settled" | "rejected" } | null>(null);
  const [reason, setReason] = useState("");
  // Settlement reason panel: if a reason is typed, cancelling / switching
  // to another event asks first so the reason is never silently discarded.
  const { guard, discardDialog } = useDirtyGuard(pending !== null && reason.trim() !== "");
  const { err, run } = useErr();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    setData(null);
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (type) sp.set("event_type", type);
    if (status) sp.set("status", status);
    try {
      setData(await api<PageData<AffEvent> & { byPlatform: ByPlatform[]; byStatus: ByStatus[] }>(`/api/admin/affiliate-events?${sp}`));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [page, type, status, t]);

  /**
   * Manual settlement status flow (added by the 2026-11-25 quality audit):
   * only register/conversion events can be confirmed/settled (clicks earn
   * no commission and can only be rejected); a reason is required and is
   * written to the audit log; terminal states (settled/rejected) are final.
   * The reason is filled in via an in-page form (previously window.prompt,
   * which was easy to mis-tap on mobile, could not validate length, and
   * gave no feedback after success); after submit a clear success message
   * is shown and the list refreshes.
   */
  const submitStatus = async () => {
    if (!pending) return;
    if (reason.trim().length < 2) return;
    const { event: e, next } = pending;
    const label = t.actionLabels[next] ?? next;
    const done = await run(async () => {
      await api(`/api/admin/affiliate-events/${e.id}`, { method: "PATCH", body: JSON.stringify({ status: next, reason: reason.trim() }) });
      setOkMsg(t.markedDone(e.click_id, e.platform_slug, t.eventTypeLabels[e.event_type] ?? e.event_type, label));
      setPending(null);
      setReason("");
      await load();
    });
    if (done === null) return;
  };

  useEffect(() => {
    run(load);
  }, [load, run]);

  // Conversion funnel: click → register → conversion (byPlatform summed
  // across platforms per event_type; conversions only exist when a partner
  // really reported them back, so a 0 tail shows 0 — never fabricated).
  const funnelTotals = (data?.byPlatform ?? []).reduce<Record<string, number>>((acc, b) => {
    acc[b.event_type] = (acc[b.event_type] ?? 0) + b.n;
    return acc;
  }, {});
  const funnelSteps = [
    { label: t.eventTypeLabels.click ?? "click", value: funnelTotals.click ?? 0 },
    { label: t.eventTypeLabels.register ?? "register", value: funnelTotals.register ?? 0 },
    { label: t.eventTypeLabels.conversion ?? "conversion", value: funnelTotals.conversion ?? 0 },
  ];
  const statusDonut = (data?.byStatus ?? []).map((b) => ({ label: t.statusLabels[b.status] ?? b.status, value: b.n }));

  return (
    <div>
      <PageHead title={t.title} intro={t.intro} />
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}
      {pending ? (
        <div className="mt-6 rounded-2xl border border-[#7C5CFF]/40 bg-[#0d1428] p-5">
          <h3 className="font-semibold text-white">
            {t.pendingTitle(t.actionLabels[pending.next] ?? pending.next, pending.event.click_id)}
          </h3>
          <p className="mt-1 text-sm text-zinc-400">
            {t.pendingMeta(
              pending.event.platform_slug,
              t.eventTypeLabels[pending.event.event_type] ?? pending.event.event_type,
              pending.event.amount,
              pending.event.currency,
              t.statusLabels[pending.event.status] ?? pending.event.status,
            )}
          </p>
          <div className="mt-3 max-w-xl">
            <Field label={t.reasonLabel} value={reason} onChange={setReason} placeholder={t.reasonPlaceholder} />
          </div>
          <div className="mt-3 flex gap-2">
            <Btn disabled={reason.trim().length < 2} onClick={() => void submitStatus()}>
              {t.actionLabels[pending.next] ?? pending.next}
            </Btn>
            <Btn kind="ghost" onClick={() => guard(() => { setPending(null); setReason(""); })}>{t.cancel}</Btn>
          </div>
        </div>
      ) : null}
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40">
          <SelectField label={t.filterEventType} value={type} onChange={(v) => { setType(v); setPage(1); }}
            options={[{ value: "", label: t.all }, { value: "click", label: t.eventTypeLabels.click ?? "click" }, { value: "register", label: t.eventTypeLabels.register ?? "register" }, { value: "conversion", label: t.eventTypeLabels.conversion ?? "conversion" }]} />
        </div>
        <div className="w-40">
          <SelectField label={t.filterStatus} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
            options={[{ value: "", label: t.all }, { value: "pending", label: t.statusLabels.pending ?? "pending" }, { value: "confirmed", label: t.statusLabels.confirmed ?? "confirmed" }, { value: "settled", label: t.statusLabels.settled ?? "settled" }, { value: "rejected", label: t.statusLabels.rejected ?? "rejected" }]} />
        </div>
      </div>
      {loading ? (
        <>
          <Section title={t.byPlatformTitle}>
            <Table headers={t.byPlatformHeaders} rows={[]} loading />
          </Section>
          <Section title={t.byStatusTitle} desc={t.byStatusDesc}>
            <Table headers={t.byStatusHeaders} rows={[]} loading />
          </Section>
          <Section title={t.eventsTitleLoading}>
            <Table headers={t.eventHeaders} rows={[]} loading />
          </Section>
        </>
      ) : loadErr ? (
        <div className="mt-6"><ErrorState text={loadErr} onRetry={() => void load()} /></div>
      ) : (
        <>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-semibold text-white">{t.funnelTitle}</h3>
          <p className="mt-0.5 text-xs text-zinc-500">{t.funnelDesc}</p>
          <div className="mt-4">
            <FunnelBars steps={funnelSteps} />
          </div>
        </Card>
        <Card className="p-5">
          <h3 className="font-semibold text-white">{t.donutTitle}</h3>
          <p className="mt-0.5 text-xs text-zinc-500">{t.donutDesc}</p>
          <div className="mt-4">
            <DonutChart data={statusDonut} size={170} thickness={24} centerLabel={t.donutCenter} />
          </div>
        </Card>
      </div>
      <Section title={t.byPlatformTitle}>
        {data && data.byPlatform.length > 0 ? (
          <Table
            headers={t.byPlatformHeaders}
            rows={data.byPlatform.map((b) => [b.platform_slug, t.eventTypeLabels[b.event_type] ?? b.event_type, String(b.n)])}
          />
        ) : <EmptyState title={t.emptyAffiliateTitle} desc={t.emptyAffiliateDesc} />}
      </Section>
      <Section title={t.byStatusTitle} desc={t.byStatusDesc}>
        {data && data.byStatus.length > 0 ? (
          <Table
            headers={t.byStatusHeaders}
            rows={data.byStatus.map((b) => [t.statusLabels[b.status] ?? b.status, String(b.n), b.amount ? Number(b.amount).toFixed(2) : "—"])}
          />
        ) : <EmptyState title={t.emptyEventsTitle} desc={t.emptyEventsDesc} />}
      </Section>
      <Section title={t.eventsTitle(data?.total ?? 0)}>
        {data && data.items.length > 0 ? (
          <Table
            headers={t.eventHeaders}
            rows={data.items.map((e) => [
              e.created_at.slice(0, 19).replace("T", " "), e.platform_slug, t.eventTypeLabels[e.event_type] ?? e.event_type,
              <code key="c" className="text-xs text-sky-300">{e.click_id}</code>,
              [e.utm_source, e.utm_medium, e.utm_campaign].filter(Boolean).join(" / ") || "—",
              e.amount ? `${e.amount} ${e.currency}` : "—",
              <StatusPill key="s" text={t.statusLabels[e.status] ?? e.status} />,
              <span key="a" className="inline-flex flex-wrap gap-1">
                {(e.status === "pending" || e.status === "confirmed") && e.event_type !== "click" && (
                  <>
                    {e.status === "pending" && <Btn kind="subtle" onClick={() => guard(() => { setPending({ event: e, next: "confirmed" }); setReason(""); })}>{t.actionLabels.confirmed}</Btn>}
                    <Btn kind="subtle" onClick={() => guard(() => { setPending({ event: e, next: "settled" }); setReason(""); })}>{t.actionLabels.settled}</Btn>
                  </>
                )}
                {(e.status === "pending" || e.status === "confirmed") && (
                  <Btn kind="danger" onClick={() => guard(() => { setPending({ event: e, next: "rejected" }); setReason(""); })}>{t.actionLabels.rejected}</Btn>
                )}
                {(e.status === "settled" || e.status === "rejected") && <span className="text-xs text-zinc-500">{t.terminal}</span>}
              </span>,
            ])}
          />
        ) : <EmptyState title={t.emptyEventsTitle} desc={t.emptyEventsDesc} />}
      </Section>
        </>
      )}
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} /> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <Btn kind="subtle" onClick={() => data && downloadCsv("affiliate-events.csv", data.items.map((e) => ({ created_at: e.created_at, platform_slug: e.platform_slug, event_type: e.event_type, click_id: e.click_id, sub_id: e.sub_id, utm_source: e.utm_source, utm_medium: e.utm_medium, utm_campaign: e.utm_campaign, amount: e.amount, currency: e.currency, status: e.status })), ["created_at", "platform_slug", "event_type", "click_id", "sub_id", "utm_source", "utm_medium", "utm_campaign", "amount", "currency", "status"])}>{t.exportCsv}</Btn>
        <span className="self-center text-xs text-zinc-500">{t.footnote}</span>
      </div>
      <div className="mt-6 rounded-xl border border-amber-500/40 bg-amber-500/10 p-5 text-sm text-amber-200">
        <p className="font-semibold">{t.warnTitle}</p>
        <p className="mt-1">{t.warnBody}</p>
      </div>
    </div>
  );
}
