"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, Pager, SearchInput, SelectField, useDirtyGuard, useErr, type PageData } from "../client";
import { EmptyState, ErrorState, PageHead, Section, Table } from "../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface OverrideItem {
  id: string; entity_type: string; entity_id: string; field: string; field_label: string;
  manual_value: number; auto_value: number; reason: string; updated_by_email: string;
  created_at: string; updated_at: string; entity_label: string | null;
}

/**
 * 数据调整（用户追加需求 2026-11-26）：展示数据手动编辑总入口。
 * 帖子浏览/点赞/收藏/分享/评论、平台展示浏览/热度/点击数均可手动改值并锁定，
 * 手动值不再被自动统计覆盖；点“改回自动”即恢复自动统计并记审计。
 * 平台“点击数”是卡片展示用点击数（displayClicks，手动值或种子默认值 300–1200），
 * 不是真实点击：真实点击与点击榜单、广告与 Affiliate 的点击/转化/结算数据不在此列（只认真实回传，本页不接受）。
 * 单条编辑入口在趣社区帖子列表与平台管理列表的“数据”按钮。
 */
export default function AdminDisplayOverridesPage() {
  const t = getAdminDict(resolveAdminLocale()).displayOverrides;
  const { err, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  const [data, setData] = useState<PageData<OverrideItem> | null>(null);
  const [entityType, setEntityType] = useState("");
  const [field, setField] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [reverting, setReverting] = useState<OverrideItem | null>(null);
  const [revertReason, setRevertReason] = useState("");
  // F2 G3：改回自动的原因为必填，未填原因离开会丢备注，提醒一次。
  useDirtyGuard(reverting !== null && revertReason.trim().length > 0);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const sp = new URLSearchParams({ page: String(page), limit: "20" });
      if (entityType) sp.set("entity_type", entityType);
      if (field) sp.set("field", field);
      if (q) sp.set("q", q);
      setData(await api<PageData<OverrideItem>>(`/api/admin/display-overrides?${sp}`));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [page, entityType, field, q, t.loadFailed]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  /** 字段键 → UI 显示名（词典映射，D1 口径不动）。 */
  const fieldLabel = (f: string) => t.fieldLabels[f] ?? f;
  /** 对象类型键 → UI 显示名（词典映射）。 */
  const entityTypeLabel = (et: string) => t.entityTypeLabels[et] ?? et;

  async function revert() {
    if (!reverting) return;
    if (revertReason.trim().length < 2) return;
    const done = await run(() =>
      api("/api/admin/display-overrides/revert", {
        method: "POST",
        body: JSON.stringify({ entity_type: reverting.entity_type, entity_id: reverting.entity_id, field: reverting.field, reason: revertReason.trim() }),
      }),
    );
    if (!done) return;
    setOkMsg(t.revertedMsg(reverting.entity_label ?? reverting.entity_id, fieldLabel(reverting.field), reverting.auto_value));
    setReverting(null);
    setRevertReason("");
    await load();
  }

  if (loading) return <div className="mt-6"><Section title={t.loadingTitle}><Table headers={[t.colObject, t.colField, t.colManual, t.colAuto, t.colReason, t.colUpdatedBy, t.colActions]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
        source={t.source}
      />
      <Err text={err} />
      <Ok text={okMsg} />
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40"><SelectField label={t.filterObject} value={entityType} onChange={(v) => { setEntityType(v); setPage(1); }} options={[{ value: "", label: t.all }, { value: "platform", label: t.entityTypeLabels.platform }]} /></div>
        <div className="w-40"><SelectField label={t.filterField} value={field} onChange={(v) => { setField(v); setPage(1); }} options={[{ value: "", label: t.all }, ...Object.entries(t.fieldLabels).map(([value, label]) => ({ value, label }))]} /></div>
        <div className="min-w-52 flex-1"><SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t.searchPlaceholder} /></div>
      </div>
      <Section title={t.lockedTitle(data?.total ?? 0)} desc={t.lockedDesc}>
        {data && data.items.length > 0 ? (
          <Table
            headers={[t.colObject, t.colField, t.colManual, t.colAuto, t.colReason, t.colUpdatedBy, t.colUpdatedAt, t.colActions]}
            rows={data.items.map((o) => [
              <span key="e" className="block max-w-72 truncate" title={o.entity_label ?? o.entity_id}>{o.entity_label ?? o.entity_id}<span className="block text-xs text-zinc-500">{entityTypeLabel(o.entity_type)} · {o.entity_id}</span></span>,
              t.fieldLabels[o.field] ?? o.field_label ?? o.field,
              <b key="m" className="text-white">{o.manual_value.toLocaleString()}</b>,
              String(o.auto_value),
              <span key="r" className="block max-w-64 truncate" title={o.reason}>{o.reason || "—"}</span>,
              o.updated_by_email || "—",
              o.updated_at.slice(0, 19).replace("T", " "),
              <span key="op" className="flex flex-wrap gap-2">
                <Btn kind="subtle" onClick={() => { setReverting(o); setRevertReason(""); }}>{t.revertBtn}</Btn>
              </span>,
            ])}
          />
        ) : (
          <EmptyState title={t.emptyTitle} desc={t.emptyDesc} />
        )}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} /> : null}
      {reverting ? (
        <div className="mt-6 rounded-2xl border border-white/10 bg-[#0d1428] p-5">
          <h3 className="font-semibold text-white">{t.revertTitle(reverting.entity_label ?? reverting.entity_id, fieldLabel(reverting.field))}</h3>
          <p className="mt-2 text-sm text-zinc-400">{t.revertDescBefore}<b className="text-white">{reverting.manual_value}</b>{t.revertDescMid}<b className="text-white">{reverting.auto_value}</b>{t.revertDescAfter}</p>
          <div className="mt-3 max-w-xl"><Field label={t.reasonLabel} value={revertReason} onChange={setRevertReason} placeholder={t.reasonPlaceholder} /></div>
          <div className="mt-3 flex gap-2">
            <Btn onClick={() => void revert()} disabled={revertReason.trim().length < 2}>{t.confirmRevert}</Btn>
            <Btn kind="ghost" onClick={() => { setReverting(null); setRevertReason(""); }}>{t.cancel}</Btn>
          </div>
        </div>
      ) : null}
    </div>
  );
}
