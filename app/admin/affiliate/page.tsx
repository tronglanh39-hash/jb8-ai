"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, Pager, SelectField, useErr, downloadCsv, type PageData } from "../client";
import { PageHead, Section, StatusPill, Table, EmptyState, ErrorState, Card } from "../ui";
import { DonutChart, FunnelBars } from "../charts";

interface AffEvent {
  id: string; click_id: string; platform_slug: string; event_type: string; sub_id: string;
  utm_source: string; utm_medium: string; utm_campaign: string; amount: string; currency: string;
  status: string; created_at: string;
}
interface ByPlatform { platform_slug: string; event_type: string; n: number }
interface ByStatus { status: string; n: number; amount: number }

/**
 * Affiliate：只读真实事件列表与分平台统计。
 * 点击追踪与回传写入由 app/api/affiliate/**（子代理 C）负责，本页不写；
 * 推广链接本身在“平台管理”中编辑（official_url / affiliate_url）。
 */
export default function AdminAffiliatePage() {
  const [data, setData] = useState<(PageData<AffEvent> & { byPlatform: ByPlatform[]; byStatus: ByStatus[] }) | null>(null);
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [okMsg, setOkMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [pending, setPending] = useState<{ event: AffEvent; next: "confirmed" | "settled" | "rejected" } | null>(null);
  const [reason, setReason] = useState("");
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
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [page, type, status]);

  /**
   * 结算状态人工流转（2026-11-25 质量审计新增）：
   * 只有 register/conversion 事件可确认/结算（点击不产生佣金，只能拒绝）；
   * 原因必填、记审计；终态（已结算/已拒绝）不可再改。
   * 原因用页面内表单填写（此前用 window.prompt，移动端易误触、无法校验长度，
   * 且操作成功后无任何反馈）；提交后显示明确成功提示并刷新列表。
   */
  const submitStatus = async () => {
    if (!pending) return;
    if (reason.trim().length < 2) return;
    const { event: e, next } = pending;
    const label = next === "confirmed" ? "确认" : next === "settled" ? "结算" : "拒绝";
    const done = await run(async () => {
      await api(`/api/admin/affiliate-events/${e.id}`, { method: "PATCH", body: JSON.stringify({ status: next, reason: reason.trim() }) });
      setOkMsg(`${e.click_id}（${e.platform_slug} ${e.event_type}）已标记为「${label}」，原因已记入审计日志。`);
      setPending(null);
      setReason("");
      await load();
    });
    if (done === null) return;
  };

  useEffect(() => {
    run(load);
  }, [load, run]);

  // 转化漏斗：点击 → 注册 → 转化（byPlatform 按 event_type 全平台合计；转化
  // 仅合作方真实回传才有，0 时漏斗尾段显 0，绝不伪造）。
  const funnelTotals = (data?.byPlatform ?? []).reduce<Record<string, number>>((acc, b) => {
    acc[b.event_type] = (acc[b.event_type] ?? 0) + b.n;
    return acc;
  }, {});
  const funnelSteps = [
    { label: "点击", value: funnelTotals.click ?? 0 },
    { label: "注册", value: funnelTotals.register ?? 0 },
    { label: "转化", value: funnelTotals.conversion ?? 0 },
  ];
  const STATUS_LABELS: Record<string, string> = { pending: "待确认", confirmed: "已确认", settled: "已结算", rejected: "已拒绝" };
  const statusDonut = (data?.byStatus ?? []).map((b) => ({ label: STATUS_LABELS[b.status] ?? b.status, value: b.n }));

  return (
    <div>
      <PageHead title="Affiliate" intro="推广事件只读列表：点击经 /api/affiliate/click 跳转并生成 click_id；转化仅合作方回传时记录，点击量 ≠ 转化，绝不伪造佣金收入。" />
      <Err text={err} />
      <Ok text={okMsg} />
      {pending ? (
        <div className="mt-6 rounded-2xl border border-[#7C5CFF]/40 bg-[#0d1428] p-5">
          <h3 className="font-semibold text-white">
            {pending.next === "confirmed" ? "确认" : pending.next === "settled" ? "结算" : "拒绝"}事件：{pending.event.click_id}
          </h3>
          <p className="mt-1 text-sm text-zinc-400">
            {pending.event.platform_slug} · {pending.event.event_type}
            {pending.event.amount ? ` · ${pending.event.amount} ${pending.event.currency}` : ""} · 当前状态 {pending.event.status}
          </p>
          <div className="mt-3 max-w-xl">
            <Field label="原因（必填，至少 2 个字符，将记入审计日志）" value={reason} onChange={setReason} placeholder="如：合作方报表确认已到账" />
          </div>
          <div className="mt-3 flex gap-2">
            <Btn disabled={reason.trim().length < 2} onClick={() => void submitStatus()}>
              {pending.next === "confirmed" ? "确认" : pending.next === "settled" ? "结算" : "拒绝"}
            </Btn>
            <Btn kind="ghost" onClick={() => { setPending(null); setReason(""); }}>取消</Btn>
          </div>
        </div>
      ) : null}
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40">
          <SelectField label="事件类型" value={type} onChange={(v) => { setType(v); setPage(1); }}
            options={[{ value: "", label: "全部" }, { value: "click", label: "点击" }, { value: "register", label: "注册" }, { value: "conversion", label: "转化" }]} />
        </div>
        <div className="w-40">
          <SelectField label="状态" value={status} onChange={(v) => { setStatus(v); setPage(1); }}
            options={[{ value: "", label: "全部" }, { value: "pending", label: "待确认" }, { value: "confirmed", label: "已确认" }, { value: "settled", label: "已结算" }, { value: "rejected", label: "已拒绝" }]} />
        </div>
      </div>
      {loading ? (
        <>
          <Section title="分平台统计（真实事件聚合）">
            <Table headers={["平台", "事件类型", "数量"]} rows={[]} loading />
          </Section>
          <Section title="结算汇总（按事件状态）" desc="服务端全量聚合（与当前类型筛选同口径，不限分页）；只有合作方真实回传的转化才产生佣金；pending 为待确认，confirmed 为已确认待结算，settled 为已结算。">
            <Table headers={["状态", "事件数", "金额合计"]} rows={[]} loading />
          </Section>
          <Section title="事件记录">
            <Table headers={["时间", "平台", "类型", "Click ID", "来源", "金额", "状态", "操作"]} rows={[]} loading />
          </Section>
        </>
      ) : loadErr ? (
        <div className="mt-6"><ErrorState text={loadErr} onRetry={() => void load()} /></div>
      ) : (
        <>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-semibold text-white">转化漏斗</h3>
          <p className="mt-0.5 text-xs text-zinc-500">来源：affiliate_events 真实事件 · 点击 → 注册 → 转化；转化仅合作方回传时记录</p>
          <div className="mt-4">
            <FunnelBars steps={funnelSteps} />
          </div>
        </Card>
        <Card className="p-5">
          <h3 className="font-semibold text-white">结算状态分布</h3>
          <p className="mt-0.5 text-xs text-zinc-500">来源：affiliate_events 按状态汇总 · 金额只在下方结算汇总表里出现</p>
          <div className="mt-4">
            <DonutChart data={statusDonut} size={170} thickness={24} centerLabel="事件" />
          </div>
        </Card>
      </div>
      <Section title="分平台统计（真实事件聚合）">
        {data && data.byPlatform.length > 0 ? (
          <Table
            headers={["平台", "事件类型", "数量"]}
            rows={data.byPlatform.map((b) => [b.platform_slug, b.event_type, String(b.n)])}
          />
        ) : <EmptyState title="暂无 Affiliate 事件" desc="当前筛选下没有 Affiliate 事件记录。" />}
      </Section>
      <Section title="结算汇总（按事件状态）" desc="服务端全量聚合（与当前类型筛选同口径，不限分页）；只有合作方真实回传的转化才产生佣金；pending 为待确认，confirmed 为已确认待结算，settled 为已结算。">
        {data && data.byStatus.length > 0 ? (
          <Table
            headers={["状态", "事件数", "金额合计"]}
            rows={data.byStatus.map((b) => [b.status, String(b.n), b.amount ? Number(b.amount).toFixed(2) : "—"])}
          />
        ) : <EmptyState title="暂无事件记录" desc="当前筛选下没有事件记录。" />}
      </Section>
      <Section title={`事件记录（共 ${data?.total ?? 0} 条）`}>
        {data && data.items.length > 0 ? (
          <Table
            headers={["时间", "平台", "类型", "Click ID", "来源", "金额", "状态", "操作"]}
            rows={data.items.map((e) => [
              e.created_at.slice(0, 19).replace("T", " "), e.platform_slug, e.event_type,
              <code key="c" className="text-xs text-sky-300">{e.click_id}</code>,
              [e.utm_source, e.utm_medium, e.utm_campaign].filter(Boolean).join(" / ") || "—",
              e.amount ? `${e.amount} ${e.currency}` : "—",
              <StatusPill key="s" text={e.status} />,
              <span key="a" className="inline-flex flex-wrap gap-1">
                {(e.status === "pending" || e.status === "confirmed") && e.event_type !== "click" && (
                  <>
                    {e.status === "pending" && <Btn kind="subtle" onClick={() => { setPending({ event: e, next: "confirmed" }); setReason(""); }}>确认</Btn>}
                    <Btn kind="subtle" onClick={() => { setPending({ event: e, next: "settled" }); setReason(""); }}>结算</Btn>
                  </>
                )}
                {(e.status === "pending" || e.status === "confirmed") && (
                  <Btn kind="danger" onClick={() => { setPending({ event: e, next: "rejected" }); setReason(""); }}>拒绝</Btn>
                )}
                {(e.status === "settled" || e.status === "rejected") && <span className="text-xs text-zinc-500">终态</span>}
              </span>,
            ])}
          />
        ) : <EmptyState title="暂无事件记录" desc="当前筛选下没有事件记录。" />}
      </Section>
        </>
      )}
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} /> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <Btn kind="subtle" onClick={() => data && downloadCsv("affiliate-events.csv", data.items.map((e) => ({ created_at: e.created_at, platform_slug: e.platform_slug, event_type: e.event_type, click_id: e.click_id, sub_id: e.sub_id, utm_source: e.utm_source, utm_medium: e.utm_medium, utm_campaign: e.utm_campaign, amount: e.amount, currency: e.currency, status: e.status })), ["created_at", "platform_slug", "event_type", "click_id", "sub_id", "utm_source", "utm_medium", "utm_campaign", "amount", "currency", "status"])}>导出当前页 CSV</Btn>
        <span className="self-center text-xs text-zinc-500">人工调整佣金/结算必须记录原因与审计人；链接有效性检查、停用、替换见平台管理的 Affiliate 链接。</span>
      </div>
      <div className="mt-6 rounded-xl border border-amber-500/40 bg-amber-500/10 p-5 text-sm text-amber-200">
        <p className="font-semibold">转化仅合作方回传时记录</p>
        <p className="mt-1">点击量 ≠ 转化。真实注册 / 充值 / 佣金只有在合作方回传或提供报表时才记入；未回传前转化一律显示为“—”，绝不伪造佣金收入。推广链接在“平台管理”中按平台编辑。</p>
      </div>
    </div>
  );
}
