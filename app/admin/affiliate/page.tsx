"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Err, Pager, SelectField, useErr, type PageData } from "../client";
import { PageHead, Section, StatusPill, Table } from "../ui";

interface AffEvent {
  id: string; click_id: string; platform_slug: string; event_type: string; sub_id: string;
  utm_source: string; utm_medium: string; utm_campaign: string; amount: string; currency: string;
  status: string; created_at: string;
}
interface ByPlatform { platform_slug: string; event_type: string; n: number }

/**
 * Affiliate：只读真实事件列表与分平台统计。
 * 点击追踪与回传写入由 app/api/affiliate/**（子代理 C）负责，本页不写；
 * 推广链接本身在“平台管理”中编辑（official_url / affiliate_url）。
 */
export default function AdminAffiliatePage() {
  const [data, setData] = useState<(PageData<AffEvent> & { byPlatform: ByPlatform[] }) | null>(null);
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const { err, run } = useErr();

  const load = useCallback(async () => {
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (type) sp.set("event_type", type);
    if (status) sp.set("status", status);
    setData(await api<PageData<AffEvent> & { byPlatform: ByPlatform[] }>(`/api/admin/affiliate-events?${sp}`));
  }, [page, type, status]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  return (
    <div>
      <PageHead title="Affiliate" intro="推广事件只读列表：点击经 /api/affiliate/click 跳转并生成 click_id；转化仅合作方回传时记录，点击量 ≠ 转化，绝不伪造佣金收入。" />
      <Err text={err} />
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
      <Section title="分平台统计（真实事件聚合）">
        {data && data.byPlatform.length > 0 ? (
          <Table
            headers={["平台", "事件类型", "数量"]}
            rows={data.byPlatform.map((b) => [b.platform_slug, b.event_type, String(b.n)])}
          />
        ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无 Affiliate 事件。</p>}
      </Section>
      <Section title={`事件记录（共 ${data?.total ?? 0} 条）`}>
        {data && data.items.length > 0 ? (
          <Table
            headers={["时间", "平台", "类型", "Click ID", "来源", "金额", "状态"]}
            rows={data.items.map((e) => [
              e.created_at.slice(0, 19).replace("T", " "), e.platform_slug, e.event_type,
              <code key="c" className="text-xs text-sky-300">{e.click_id}</code>,
              [e.utm_source, e.utm_medium, e.utm_campaign].filter(Boolean).join(" / ") || "—",
              e.amount ? `${e.amount} ${e.currency}` : "—",
              <StatusPill key="s" text={e.status} />,
            ])}
          />
        ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无事件记录。</p>}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} /> : null}
      <div className="mt-6 rounded-xl border border-amber-500/40 bg-amber-500/10 p-5 text-sm text-amber-200">
        <p className="font-semibold">转化仅合作方回传时记录</p>
        <p className="mt-1">点击量 ≠ 转化。真实注册 / 充值 / 佣金只有在合作方回传或提供报表时才记入；未回传前转化一律显示为“—”，绝不伪造佣金收入。推广链接在“平台管理”中按平台编辑。</p>
      </div>
    </div>
  );
}
