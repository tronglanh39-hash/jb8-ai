"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, SelectField, Toggle, useDirtyGuard, useErr } from "../client";
import { EmptyState, ErrorState, PageHead, Section, StatusPill, Table } from "../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

/**
 * 点击榜单配置（V3.7 第 4.3 节 + V3.8 第 5.5 节）。
 * 后台接口由 B 组建设（/api/admin/leaderboard/**），本页调用这些接口；
 * 接口已交付（config/overrides/reset 路由均已存在，GET 不返回 404）。
 */
interface LeaderboardConfig { enabled: number; limit_count: number; default_range: string; sort_rule: string; position: string; updated_at?: string }
interface Override { platform_slug: string; action: string; sort_order: number; reason: string; updated_at?: string }
interface LiveItem { slug: string; name: string; clicks: number }

export default function AdminLeaderboardPage() {
  const t = getAdminDict(resolveAdminLocale()).leaderboard;
  const [config, setConfig] = useState<LeaderboardConfig | null>(null);
  const [overrides, setOverrides] = useState<Override[]>([]);
  const [live, setLive] = useState<LiveItem[] | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ platform_slug: "", action: "pin", reason: "" });
  const [resetScope, setResetScope] = useState<"today" | "week" | "month" | "all">("all");
  const [savedConfig, setSavedConfig] = useState<LeaderboardConfig | null>(null);
  const { err, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  const configDirty = config !== null && savedConfig !== null && JSON.stringify(config) !== JSON.stringify(savedConfig);
  const formDirty = form.platform_slug.trim() !== "" || form.reason.trim() !== "";
  const { guard, discardDialog } = useDirtyGuard(configDirty || formDirty);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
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
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function saveConfig() {
    if (!config) return;
    const saved = await run(() => api("/api/admin/leaderboard/config", { method: "POST", body: JSON.stringify(config) }));
    if (!saved) return;
    setOkMsg(t.savedMsg);
    await load();
  }

  async function resetStats() {
    const scopeText = t.resetScopeLabel(resetScope);
    if (!window.confirm(t.confirmReset(scopeText))) return;
    const done = await run(() => api("/api/admin/leaderboard/reset", { method: "POST", body: JSON.stringify({ scope: resetScope }) }));
    if (!done) return;
    setOkMsg(t.resetDone(scopeText, (done as { deleted?: number }).deleted ?? 0));
    await load();
  }

  async function addOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!form.platform_slug.trim()) return;
    const done = await run(() => api("/api/admin/leaderboard/overrides", { method: "POST", body: JSON.stringify(form) }));
    if (!done) return;
    setOkMsg(t.overrideAdded(form.platform_slug, t.actionLabels[form.action] ?? form.action));
    setForm({ platform_slug: "", action: "pin", reason: "" });
    await load();
  }

  async function removeOverride(o: Override) {
    if (!window.confirm(t.removeConfirm(o.platform_slug, t.actionLabels[o.action] ?? o.action))) return;
    const done = await run(() => api(`/api/admin/leaderboard/overrides?platform_slug=${encodeURIComponent(o.platform_slug)}`, { method: "DELETE" }));
    if (!done) return;
    setOkMsg(t.removedMsg);
    await load();
  }

  if (loading) return <div><PageHead title={t.title} intro={t.loadingIntro} /><div className="mt-6"><Section title={t.loadingSectionTitle}><Table headers={t.loadingHeaders} rows={[]} loading /></Section></div></div>;
  if (loadErr) {
    return (
      <div>
        <PageHead title={t.title} intro={t.loadErrIntro} />
        <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>
      </div>
    );
  }

  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
        source="D1 · platform_clicks（POST /api/track/click 写入）/ leaderboard_config / leaderboard_overrides"
      />
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}
      {config ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-[#0d1428] p-5">
            <h3 className="font-semibold text-white">{t.configTitle}</h3>
            <div className="mt-4 space-y-4">
              <Toggle label={t.showBoardLabel} checked={config.enabled === 1} onChange={(v) => setConfig({ ...config, enabled: v ? 1 : 0 })} />
              <div className="grid grid-cols-2 gap-3">
                <SelectField label={t.limitLabel} value={String(config.limit_count)} onChange={(v) => setConfig({ ...config, limit_count: Number(v) || 10 })} options={[{ value: "5", label: t.countItems(5) }, { value: "10", label: t.countItems(10) }, { value: "20", label: t.countItems(20) }]} />
                <SelectField label={t.rangeLabel} value={config.default_range} onChange={(v) => setConfig({ ...config, default_range: v })} options={[{ value: "today", label: t.rangeLabels.today }, { value: "week", label: t.rangeLabels.week }, { value: "month", label: t.rangeLabels.month }]} />
                <SelectField label={t.sortLabel} value={config.sort_rule} onChange={(v) => setConfig({ ...config, sort_rule: v })} options={[{ value: "clicks", label: t.sortLabels.clicks }, { value: "growth", label: t.sortLabels.growth }]} />
                <SelectField label={t.positionLabel} value={config.position} onChange={(v) => setConfig({ ...config, position: v })} options={[{ value: "right", label: t.positionLabels.right }, { value: "bottom", label: t.positionLabels.bottom }, { value: "hidden", label: t.positionLabels.hidden }]} />
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <Btn onClick={() => void saveConfig()}>{t.saveConfigBtn(configDirty)}</Btn>
                {configDirty ? <Btn kind="ghost" onClick={() => guard(() => { setConfig(savedConfig); setForm({ platform_slug: "", action: "pin", reason: "" }); setOkMsg(t.discardMsg); })}>{t.discardBtn}</Btn> : null}
                <div className="w-36">
                  <SelectField label={t.resetRangeLabel} value={resetScope} onChange={(v) => setResetScope(v as typeof resetScope)} options={[{ value: "today", label: t.resetScopeLabels.today }, { value: "week", label: t.resetScopeLabels.week }, { value: "month", label: t.resetScopeLabels.month }, { value: "all", label: t.resetScopeLabels.all }]} />
                </div>
                <Btn kind="danger" onClick={() => void resetStats()}>{t.resetBtn}</Btn>
              </div>
              {configDirty ? <p className="mt-2 text-xs text-amber-300">{t.dirtyHint}</p> : null}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#0d1428] p-5">
            <h3 className="font-semibold text-white">{t.currentBoardTitle(t.rangeLabels[config.default_range] ?? config.default_range)}</h3>
            {live && live.length > 0 ? (
              <ol className="mt-4 space-y-2">
                {live.map((it, i) => (
                  <li key={it.slug} className="flex items-center gap-3 rounded-xl bg-[#050914] px-3 py-2 text-sm">
                    <span className={`w-6 text-center font-bold ${i < 3 ? "text-[#e8b64c]" : "text-zinc-400"}`}>{i + 1}</span>
                    <span className="flex-1 truncate text-zinc-100">{it.name}</span>
                    <span className="text-zinc-400">{t.clicksText(it.clicks)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <EmptyState title={t.emptyTitle} desc={t.emptyDesc} />
            )}
          </div>
        </div>
      ) : null}

      <form className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-3" onSubmit={addOverride}>
        <Field label={t.slugLabel} value={form.platform_slug} onChange={(v) => setForm({ ...form, platform_slug: v })} required placeholder="binance" />
        <SelectField label={t.actionLabel} value={form.action} onChange={(v) => setForm({ ...form, action: v })} options={[{ value: "pin", label: t.actionOptionLabels.pin }, { value: "hide", label: t.actionOptionLabels.hide }, { value: "exclude", label: t.actionOptionLabels.exclude }]} />
        <Field label={t.reasonLabel} value={form.reason} onChange={(v) => setForm({ ...form, reason: v })} placeholder={t.reasonPlaceholder} />
        <div className="sm:col-span-3"><Btn type="submit">{t.addBtn}</Btn></div>
      </form>

      <Section title={t.overridesTitle(overrides.length)} desc={t.overridesDesc}>
        {overrides.length > 0 ? (
          <Table
            headers={t.overrideHeaders}
            rows={overrides.map((o) => [
              <code key="s" className="text-xs text-sky-300">{o.platform_slug}</code>,
              <StatusPill key="a" text={t.actionLabels[o.action] ?? o.action} />,
              o.reason || "—",
              <Btn key="d" kind="danger" onClick={() => void removeOverride(o)}>{t.removeBtn}</Btn>,
            ])}
          />
        ) : (
          <EmptyState title={t.emptyOverridesTitle} desc={t.emptyOverridesDesc} />
        )}
      </Section>
    </div>
  );
}
