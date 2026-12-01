"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, SelectField, Toggle, useDirtyGuard, useErr } from "../client";
import { EmptyState, ErrorState, PageHead, Section, StatusPill, Table } from "../ui";

/**
 * 点击榜单配置（V3.7 第 4.3 节 + V3.8 第 5.5 节）。
 * 后台接口由 B 组建设（/api/admin/leaderboard/**），本页调用这些接口；
 * 接口未交付时如实显示待交付状态，不编造榜单排名。
 */
interface LeaderboardConfig { enabled: number; limit_count: number; default_range: string; sort_rule: string; position: string; updated_at?: string }
interface Override { platform_slug: string; action: string; sort_order: number; reason: string; updated_at?: string }
interface LiveItem { slug: string; name: string; clicks: number }

export default function AdminLeaderboardPage() {
  const [config, setConfig] = useState<LeaderboardConfig | null>(null);
  const [overrides, setOverrides] = useState<Override[]>([]);
  const [live, setLive] = useState<LiveItem[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ platform_slug: "", action: "pin", reason: "" });
  const [resetScope, setResetScope] = useState<"today" | "week" | "month" | "all">("all");
  const [savedConfig, setSavedConfig] = useState<LeaderboardConfig | null>(null);
  const { err, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  const configDirty = config !== null && savedConfig !== null && JSON.stringify(config) !== JSON.stringify(savedConfig);
  useDirtyGuard(configDirty);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    setMissing(false);
    try {
      const [c, o] = await Promise.all([
        api<LeaderboardConfig>("/api/admin/leaderboard/config"),
        api<{ items: Override[] }>("/api/admin/leaderboard/overrides"),
      ]);
      setConfig(c);
      setSavedConfig(c);
      setOverrides(o.items ?? []);
      try {
        const lv = await api<{ items: LiveItem[] }>(`/api/leaderboard?range=${c.default_range}`);
        setLive(lv.items ?? []);
      } catch {
        setLive([]);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "加载失败";
      if (/404|请求失败（HTTP 404/.test(msg)) setMissing(true);
      else setLoadErr(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function saveConfig() {
    if (!config) return;
    const saved = await run(() => api("/api/admin/leaderboard/config", { method: "POST", body: JSON.stringify(config) }));
    if (!saved) return;
    setOkMsg("榜单配置已保存（已记审计）。");
    await load();
  }

  async function resetStats() {
    const scopeLabel = resetScope === "all" ? "全部" : resetScope === "today" ? "今日" : resetScope === "week" ? "本周" : "本月";
    if (!window.confirm(`确定重置榜单统计（范围：${scopeLabel}）吗？将删除该范围的全部平台点击记录，榜单随即变为空、重新累计；榜单配置与手动干预不受影响。该操作记审计日志。`)) return;
    const done = await run(() => api("/api/admin/leaderboard/reset", { method: "POST", body: JSON.stringify({ scope: resetScope }) }));
    if (!done) return;
    setOkMsg(`榜单统计已重置（范围：${scopeLabel}，删除 ${(done as { deleted?: number }).deleted ?? 0} 条点击记录）。`);
    await load();
  }

  async function addOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!form.platform_slug.trim()) return;
    const done = await run(() => api("/api/admin/leaderboard/overrides", { method: "POST", body: JSON.stringify(form) }));
    if (!done) return;
    setOkMsg(`已对 ${form.platform_slug} 设置${form.action === "pin" ? "置顶" : form.action === "hide" ? "隐藏" : "排除"}。`);
    setForm({ platform_slug: "", action: "pin", reason: "" });
    await load();
  }

  async function removeOverride(o: Override) {
    if (!window.confirm(`确定移除对 ${o.platform_slug} 的${o.action === "pin" ? "置顶" : o.action === "hide" ? "隐藏" : "排除"}吗？`)) return;
    const done = await run(() => api(`/api/admin/leaderboard/overrides?platform_slug=${encodeURIComponent(o.platform_slug)}`, { method: "DELETE" }));
    if (!done) return;
    setOkMsg("手动干预已移除。");
    await load();
  }

  if (missing) {
    return (
      <div>
        <PageHead title="点击榜单" intro="Web3 App 右侧点击榜单（前 10，今日/本周/本月）的后台配置。" source="D1 · platform_clicks / leaderboard_config / leaderboard_overrides（接口由 B 组提供）" />
        <div className="mt-6">
          <ErrorState text="后台接口 /api/admin/leaderboard/config、/api/admin/leaderboard/overrides 尚未交付（由 B 组建设中）。本页不展示编造的排名；接口上线后刷新即可配置。" onRetry={load} />
        </div>
      </div>
    );
  }
  if (loading) return <div><PageHead title="点击榜单" intro="正在加载榜单配置…" /><div className="mt-6"><Section title="榜单配置"><Table headers={["配置", "值"]} rows={[]} loading /></Section></div></div>;
  if (loadErr) {
    return (
      <div>
        <PageHead title="点击榜单" intro="Web3 App 右侧点击榜单的后台配置。" />
        <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>
      </div>
    );
  }

  return (
    <div>
      <PageHead
        title="点击榜单"
        intro="Web3 App 总览页与类目页右侧榜单：真实点击事件统计（去重、防机器人），无点击数据时前台显示“暂无数据”，不编造排名。点击榜单行跳到对应平台详情页。"
        source="D1 · platform_clicks（POST /api/track/click 写入）/ leaderboard_config / leaderboard_overrides"
      />
      <Err text={err} />
      <Ok text={okMsg} />
      {config ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-[#0d1428] p-5">
            <h3 className="font-semibold text-white">榜单配置</h3>
            <div className="mt-4 space-y-4">
              <Toggle label="显示榜单" checked={config.enabled === 1} onChange={(v) => setConfig({ ...config, enabled: v ? 1 : 0 })} />
              <div className="grid grid-cols-2 gap-3">
                <SelectField label="显示数量" value={String(config.limit_count)} onChange={(v) => setConfig({ ...config, limit_count: Number(v) || 10 })} options={[{ value: "5", label: "5 条" }, { value: "10", label: "10 条" }, { value: "20", label: "20 条" }]} />
                <SelectField label="时间范围默认项" value={config.default_range} onChange={(v) => setConfig({ ...config, default_range: v })} options={[{ value: "today", label: "今日" }, { value: "week", label: "本周" }, { value: "month", label: "本月" }]} />
                <SelectField label="排序规则" value={config.sort_rule} onChange={(v) => setConfig({ ...config, sort_rule: v })} options={[{ value: "clicks", label: "点击量" }, { value: "growth", label: "增长率" }]} />
                <SelectField label="榜单位置" value={config.position} onChange={(v) => setConfig({ ...config, position: v })} options={[{ value: "right", label: "右侧边栏" }, { value: "bottom", label: "下方" }, { value: "hidden", label: "隐藏" }]} />
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <Btn onClick={() => void saveConfig()}>保存配置{configDirty ? "（有改动）" : ""}</Btn>
                {configDirty ? <Btn kind="ghost" onClick={() => { setConfig(savedConfig); setOkMsg("未保存的榜单配置已放弃。"); }}>放弃更改</Btn> : null}
                <div className="w-36">
                  <SelectField label="重置范围" value={resetScope} onChange={(v) => setResetScope(v as typeof resetScope)} options={[{ value: "today", label: "仅今日" }, { value: "week", label: "仅本周" }, { value: "month", label: "仅本月" }, { value: "all", label: "全部" }]} />
                </div>
                <Btn kind="danger" onClick={() => void resetStats()}>重置统计</Btn>
              </div>
              {configDirty ? <p className="mt-2 text-xs text-amber-300">榜单配置有未保存的改动（离开页面前会提醒）。</p> : null}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#0d1428] p-5">
            <h3 className="font-semibold text-white">当前榜单（{config.default_range === "today" ? "今日" : config.default_range === "week" ? "本周" : "本月"}，实时读取 /api/leaderboard）</h3>
            {live && live.length > 0 ? (
              <ol className="mt-4 space-y-2">
                {live.map((it, i) => (
                  <li key={it.slug} className="flex items-center gap-3 rounded-xl bg-[#050914] px-3 py-2 text-sm">
                    <span className={`w-6 text-center font-bold ${i < 3 ? "text-[#e8b64c]" : "text-zinc-400"}`}>{i + 1}</span>
                    <span className="flex-1 truncate text-zinc-100">{it.name}</span>
                    <span className="text-zinc-400">{it.clicks} 次点击</span>
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState title="暂无数据" desc="当前时间范围没有真实点击事件，榜单为空，不编造排名。" />
            )}
          </div>
        </div>
      ) : null}

      <form className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-3" onSubmit={addOverride}>
        <Field label="平台 slug（如 binance）" value={form.platform_slug} onChange={(v) => setForm({ ...form, platform_slug: v })} required placeholder="binance" />
        <SelectField label="手动干预" value={form.action} onChange={(v) => setForm({ ...form, action: v })} options={[{ value: "pin", label: "手动置顶" }, { value: "hide", label: "手动隐藏" }, { value: "exclude", label: "排除统计" }]} />
        <Field label="原因（记审计）" value={form.reason} onChange={(v) => setForm({ ...form, reason: v })} placeholder="如：合作方要求置顶" />
        <div className="sm:col-span-3"><Btn type="submit">添加干预</Btn></div>
      </form>

      <Section title={`手动置顶 / 隐藏 / 排除（共 ${overrides.length} 条）`} desc="全部操作记审计日志。">
        {overrides.length > 0 ? (
          <Table
            headers={["平台", "干预", "原因", "操作"]}
            rows={overrides.map((o) => [
              <code key="s" className="text-xs text-sky-300">{o.platform_slug}</code>,
              <StatusPill key="a" text={o.action === "pin" ? "置顶" : o.action === "hide" ? "隐藏" : "排除统计"} />,
              o.reason || "—",
              <Btn key="d" kind="danger" onClick={() => void removeOverride(o)}>移除</Btn>,
            ])}
          />
        ) : (
          <EmptyState title="暂无手动干预" desc="没有对榜单做手动置顶、隐藏或排除。" />
        )}
      </Section>
    </div>
  );
}
