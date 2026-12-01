"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, Pager, SearchInput, SelectField, useDirtyGuard, useErr, type PageData } from "../client";
import { EmptyState, ErrorState, PageHead, Section, Table } from "../ui";

interface OverrideItem {
  id: string; entity_type: string; entity_id: string; field: string; field_label: string;
  manual_value: number; auto_value: number; reason: string; updated_by_email: string;
  created_at: string; updated_at: string; entity_label: string | null;
}

const FIELD_LABEL: Record<string, string> = {
  views: "浏览量", likes: "点赞数", favorites: "收藏数", shares: "分享数", comments: "评论数", hotness: "热度", clicks: "点击数",
};

/**
 * 数据调整（用户追加需求 2026-11-26）：展示数据手动编辑总入口。
 * 帖子浏览/点赞/收藏/分享/评论、平台展示浏览/热度/点击数均可手动改值并锁定，
 * 手动值不再被自动统计覆盖；点“改回自动”即恢复自动统计并记审计。
 * 平台“点击数”是卡片展示用点击数（displayClicks，手动值或种子默认值 300–1200），
 * 不是真实点击：真实点击与点击榜单、广告与 Affiliate 的点击/转化/结算数据不在此列（只认真实回传，本页不接受）。
 * 单条编辑入口在趣社区帖子列表与平台管理列表的“数据”按钮。
 */
export default function AdminDisplayOverridesPage() {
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
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [page, entityType, field, q]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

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
    setOkMsg(`「${reverting.entity_label ?? reverting.entity_id}」的${FIELD_LABEL[reverting.field] ?? reverting.field}已改回自动统计（当前自动值 ${reverting.auto_value}），已记审计。`);
    setReverting(null);
    setRevertReason("");
    await load();
  }

  if (loading) return <div className="mt-6"><Section title="手动展示数据"><Table headers={["对象", "字段", "手动值", "自动值", "原因", "操作人", "操作"]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      <PageHead
        title="数据调整"
        intro="展示数据手动编辑：帖子浏览/点赞/收藏/分享/评论、平台展示浏览/热度/点击数。手动值锁定后不再被自动统计覆盖，改回自动即恢复。每次修改须填原因并记审计；平台点击数是卡片展示用数字（手动值或种子默认值），真实点击与点击榜单、广告与 Affiliate 的点击/转化/结算数据不在此列，不可手动改。"
        source="D1 · display_overrides（migration-005，clicks 字段见 migration-041）"
      />
      <Err text={err} />
      <Ok text={okMsg} />
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40"><SelectField label="对象" value={entityType} onChange={(v) => { setEntityType(v); setPage(1); }} options={[{ value: "", label: "全部" }, { value: "community_post", label: "趣社区帖子" }, { value: "platform", label: "平台" }]} /></div>
        <div className="w-40"><SelectField label="字段" value={field} onChange={(v) => { setField(v); setPage(1); }} options={[{ value: "", label: "全部" }, ...Object.entries(FIELD_LABEL).map(([value, label]) => ({ value, label }))]} /></div>
        <div className="min-w-52 flex-1"><SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="搜索对象 id 或原因…" /></div>
      </div>
      <Section title={`手动锁定中（共 ${data?.total ?? 0} 条）`} desc="列表只显示当前被手动锁定的字段；改回自动后该行即从列表消失，自动值恢复显示。审计日志在“权限日志”模块中按 display_override.set / .revert 查询。">
        {data && data.items.length > 0 ? (
          <Table
            headers={["对象", "字段", "手动值", "自动值", "原因", "操作人", "更新时间", "操作"]}
            rows={data.items.map((o) => [
              <span key="e" className="block max-w-72 truncate" title={o.entity_label ?? o.entity_id}>{o.entity_label ?? o.entity_id}<span className="block text-xs text-zinc-500">{o.entity_type === "community_post" ? "趣社区帖子" : "平台"} · {o.entity_id}</span></span>,
              o.field_label ?? FIELD_LABEL[o.field] ?? o.field,
              <b key="m" className="text-white">{o.manual_value.toLocaleString()}</b>,
              String(o.auto_value),
              <span key="r" className="block max-w-64 truncate" title={o.reason}>{o.reason || "—"}</span>,
              o.updated_by_email || "—",
              o.updated_at.slice(0, 19).replace("T", " "),
              <span key="op" className="flex flex-wrap gap-2">
                <Btn kind="subtle" onClick={() => { setReverting(o); setRevertReason(""); }}>改回自动</Btn>
              </span>,
            ])}
          />
        ) : (
          <EmptyState title="暂无手动锁定" desc="当前没有任何字段被手动锁定，全部展示数据均为自动统计。在趣社区帖子列表或平台管理列表点“数据”即可新增手动值。" />
        )}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} /> : null}
      {reverting ? (
        <div className="mt-6 rounded-2xl border border-white/10 bg-[#0d1428] p-5">
          <h3 className="font-semibold text-white">改回自动：{reverting.entity_label ?? reverting.entity_id} · {FIELD_LABEL[reverting.field] ?? reverting.field}</h3>
          <p className="mt-2 text-sm text-zinc-400">当前手动值 <b className="text-white">{reverting.manual_value}</b>，改回自动后显示自动值 <b className="text-white">{reverting.auto_value}</b>。改动记入审计日志。</p>
          <div className="mt-3 max-w-xl"><Field label="改回自动的原因（必填，至少 2 个字符）" value={revertReason} onChange={setRevertReason} placeholder="如：活动结束，恢复自动值" /></div>
          <div className="mt-3 flex gap-2">
            <Btn onClick={() => void revert()} disabled={revertReason.trim().length < 2}>确认改回自动</Btn>
            <Btn kind="ghost" onClick={() => { setReverting(null); setRevertReason(""); }}>取消</Btn>
          </div>
        </div>
      ) : null}
    </div>
  );
}
