"use client";

import { useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, SelectField, useDirtyGuard, useErr } from "../client";
import { PageHead, Section, StatusPill, Table, EmptyState, ErrorState } from "../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface Chain {
  chain: string; name: string; rpc_urls: string; api_key_name: string; status: string;
  timeout_ms: number; cache_ttl_s: number; queries7d: number;
  errors7d?: number; errorRate7d?: number | null; avgLatencyMs7d?: number | null;
  lastSuccessAt?: string | null; source?: string; rateLimitPerMin?: number;
  data_source?: string | null; rate_limit_per_min?: number | null;
  dataSourceConfigured?: boolean; rateLimitConfigured?: boolean;
  configured?: boolean; tokenSupportNote?: string;
}
interface QueryLog { id: string; chain: string; query_type: string; status: string; latency_ms: number; source: string; created_at: string }

/** 区块链 API：21 条链配置真实编辑 + 近 7 天查询统计与最近日志。 */
export default function AdminChainsPage() {
  const t = getAdminDict(resolveAdminLocale()).chains;
  const [chains, setChains] = useState<Chain[] | null>(null);
  const [logs, setLogs] = useState<QueryLog[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [drafts, setDrafts] = useState<Record<string, { name: string; status: string; timeout_ms: string; cache_ttl_s: string; rpc_urls: string; api_key_name: string; data_source: string; rate_limit_per_min: string }>>({});
  const [savedDrafts, setSavedDrafts] = useState<typeof drafts>({});
  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();
  // 新增链表单（只针对尚未在 D1 配置的链；已配置的链直接编辑该行）。
  const [showAdd, setShowAdd] = useState(false);
  const [add, setAdd] = useState({ chain: "", name: "", status: "active", timeout_ms: "8000", cache_ttl_s: "30", rpc_urls: "", api_key_name: "", data_source: "", rate_limit_per_min: "" });
  const addDirty = showAdd && (add.chain !== "" || add.name !== "" || add.rpc_urls !== "" || add.api_key_name !== "" || add.data_source !== "" || add.rate_limit_per_min !== "" || add.status !== "active" || add.timeout_ms !== "8000" || add.cache_ttl_s !== "30");
  const dirty = (JSON.stringify(drafts) !== JSON.stringify(savedDrafts) && Object.keys(savedDrafts).length > 0) || addDirty;
  const { guard, discardDialog } = useDirtyGuard(dirty);
  const unconfigured = (chains ?? []).filter((c) => c.configured === false);

  const load = async () => {
    setLoading(true);
    setLoadErr("");
    setChains(null);
    setLogs(null);
    try {
      const d = await api<{ items: Chain[]; recentLogs: QueryLog[] }>("/api/admin/chains");
      setChains(d.items);
      setLogs(d.recentLogs);
      const next = Object.fromEntries(d.items.map((c) => {
        let rpc = c.rpc_urls;
        try {
          const arr = JSON.parse(c.rpc_urls) as unknown;
          if (Array.isArray(arr)) rpc = arr.join("\n");
        } catch { /* 保持原值 */ }
        return [c.chain, { name: c.name, status: c.status, timeout_ms: String(c.timeout_ms), cache_ttl_s: String(c.cache_ttl_s), rpc_urls: rpc, api_key_name: c.api_key_name ?? "", data_source: c.data_source ?? "", rate_limit_per_min: c.rate_limit_per_min != null ? String(c.rate_limit_per_min) : "" }];
      }));
      setDrafts(next);
      setSavedDrafts(next);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    run(load);
  }, [run]);

  async function save(c: Chain) {
    const d = drafts[c.chain];
    if (!d) return;
    // 停用链会让它从前台浏览器选择器里消失：改动前二次确认，避免误点。
    if (c.status !== "disabled" && d.status === "disabled" && !window.confirm(t.disableConfirm(c.chain.toUpperCase()))) return;
    await run(async () => {
      // 未在 D1 配置的链尚无行可 PATCH，行内保存直接走 POST 建行。
      const method = c.configured === false ? "POST" : "PATCH";
      const url = c.configured === false ? "/api/admin/chains" : `/api/admin/chains/${c.chain}`;
      await api(url, {
        method,
        body: JSON.stringify({
          ...(c.configured === false ? { chain: c.chain } : {}),
          name: d.name.trim(),
          status: d.status,
          timeout_ms: Number(d.timeout_ms) || 8000,
          cache_ttl_s: Number(d.cache_ttl_s) || 0,
          rpc_urls: d.rpc_urls.split(/\s+/).map((x) => x.trim()).filter(Boolean),
          api_key_name: d.api_key_name.trim(),
          // 留空 = 恢复代码默认（服务端收到 null 后存 NULL）。
          data_source: d.data_source.trim() === "" ? null : d.data_source.trim(),
          rate_limit_per_min: d.rate_limit_per_min.trim() === "" ? null : Number(d.rate_limit_per_min),
        }),
      });
      setOkMsg(t.savedMsg(c.chain));
      await load();
    });
  }

  function resetAdd() {
    setAdd({ chain: "", name: "", status: "active", timeout_ms: "8000", cache_ttl_s: "30", rpc_urls: "", api_key_name: "", data_source: "", rate_limit_per_min: "" });
  }

  async function createChain() {
    await run(async () => {
      if (!add.chain) throw new Error(t.selectChainError);
      if (!add.name.trim()) throw new Error(t.fillNameError);
      await api("/api/admin/chains", {
        method: "POST",
        body: JSON.stringify({
          chain: add.chain,
          name: add.name.trim(),
          status: add.status,
          timeout_ms: Number(add.timeout_ms) || 8000,
          cache_ttl_s: Number(add.cache_ttl_s) || 0,
          rpc_urls: add.rpc_urls.split(/\s+/).map((x) => x.trim()).filter(Boolean),
          api_key_name: add.api_key_name.trim(),
          // 留空 = 用代码默认（服务端存 NULL）。
          data_source: add.data_source.trim() === "" ? null : add.data_source.trim(),
          rate_limit_per_min: add.rate_limit_per_min.trim() === "" ? null : Number(add.rate_limit_per_min),
        }),
      });
      setOkMsg(t.createdMsg(add.chain));
      setShowAdd(false);
      resetAdd();
      await load();
    });
  }

  return (
    <div>
      <PageHead title={t.title} intro={t.intro} />
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}
      {dirty ? (
        <p role="status" className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-200">
          {t.dirtyNotice}<button type="button" className="ml-2 underline" onClick={() => guard(() => { setDrafts(savedDrafts); setShowAdd(false); resetAdd(); setOkMsg(t.discardedMsg); })}>{t.discardBtn}</button>
        </p>
      ) : null}
      {loading ? (
        <>
          <Section title={t.sectionTitle} desc={t.sectionDesc}>
            <Table
              headers={t.mainHeaders}
              rows={[]}
              loading
            />
          </Section>
          <Section title={t.logsTitle}>
            <Table headers={t.logHeaders} rows={[]} loading />
          </Section>
        </>
      ) : loadErr ? (
        <div className="mt-6"><ErrorState text={loadErr} onRetry={() => void load()} /></div>
      ) : (
        <>
      <Section title={t.sectionTitleWithCount(chains?.length ?? 0)} desc={t.sectionDescLoaded}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Btn onClick={() => setShowAdd(true)} disabled={showAdd || unconfigured.length === 0}>{t.addBtn}</Btn>
          {unconfigured.length === 0 ? <span className="text-xs text-zinc-500">{t.allConfigured}</span> : <span className="text-xs text-zinc-500">{t.unconfiguredMsg(unconfigured.length, unconfigured.map((c) => c.chain.toUpperCase()).join("、"))}</span>}
        </div>
        {showAdd ? (
          <form className="mb-4 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void createChain(); }}>
            <SelectField label={t.addChainLabel} value={add.chain} onChange={(v) => { const c = (chains ?? []).find((x) => x.chain === v); setAdd({ ...add, chain: v, name: c?.name ?? "" }); }} options={[{ value: "", label: t.selectChainPlaceholder }, ...unconfigured.map((c) => ({ value: c.chain, label: `${c.chain.toUpperCase()} · ${c.name}` }))]} />
            <Field label={t.chainNameLabel} value={add.name} onChange={(v) => setAdd({ ...add, name: v })} placeholder={t.chainNamePlaceholder} required />
            <SelectField label={t.statusLabel} value={add.status} onChange={(v) => setAdd({ ...add, status: v })} options={[{ value: "active", label: t.statusLabels.active }, { value: "degraded", label: t.statusLabels.degraded }, { value: "disabled", label: t.statusLabels.disabled }]} />
            <Field label={t.timeoutLabel} value={add.timeout_ms} onChange={(v) => setAdd({ ...add, timeout_ms: v })} type="number" />
            <Field label={t.cacheLabel} value={add.cache_ttl_s} onChange={(v) => setAdd({ ...add, cache_ttl_s: v })} type="number" />
            <Field label={t.apiKeyLabel} value={add.api_key_name} onChange={(v) => setAdd({ ...add, api_key_name: v })} placeholder={t.apiKeyPlaceholder} hint={t.apiKeyHint} />
            <Field label={t.dataSourceLabel} value={add.data_source} onChange={(v) => setAdd({ ...add, data_source: v })} placeholder={t.dataSourcePlaceholder} hint={t.dataSourceHint} />
            <Field label={t.rateLimitLabel} value={add.rate_limit_per_min} onChange={(v) => setAdd({ ...add, rate_limit_per_min: v })} type="number" placeholder={t.rateLimitPlaceholder} hint={t.rateLimitHint} />
            <div className="sm:col-span-2">
              <label className="block text-sm text-zinc-300">
                <span className="font-medium text-zinc-200">{t.rpcLabel}<span className="ml-0.5 text-red-400">*</span></span>
                <span className="mt-1 block"><textarea value={add.rpc_urls} rows={3} onChange={(e) => setAdd({ ...add, rpc_urls: e.target.value })} className="min-h-11 w-full rounded-xl border border-zinc-700 bg-[#0d1428] px-3 py-2 text-sm text-zinc-100" /></span>
              </label>
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <Btn type="submit">{t.createBtn}</Btn>
              <Btn kind="ghost" onClick={() => guard(() => { setShowAdd(false); resetAdd(); })}>{t.cancelBtn}</Btn>
            </div>
          </form>
        ) : null}
        <Table
          headers={t.mainHeaders}
          stickyFirst
          stickyLast
          rows={(chains ?? []).map((c) => {
            const d = drafts[c.chain] ?? { name: c.name, status: "active", timeout_ms: "8000", cache_ttl_s: "30", rpc_urls: "", api_key_name: "", data_source: "", rate_limit_per_min: "" };
            const rowDirty = JSON.stringify(d) !== JSON.stringify(savedDrafts[c.chain] ?? {});
            return [
              <code key="c" className="text-xs text-sky-300">{c.chain.toUpperCase()}</code>,
              <span key="n">
                <input
                  value={d.name}
                  onChange={(e) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, name: e.target.value } }))}
                  className="w-32 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100"
                />
                {c.configured === false ? <span className="block text-xs text-amber-300">{t.notConfiguredNote}</span> : null}
              </span>,
              <span key="s">
                <SelectField label="" value={d.status} onChange={(v) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, status: v } }))}
                  options={[{ value: "active", label: t.statusLabels.active }, { value: "degraded", label: t.statusLabels.degraded }, { value: "disabled", label: t.statusLabels.disabled }]} />
              </span>,
              <input key="t" type="number" value={d.timeout_ms} onChange={(e) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, timeout_ms: e.target.value } }))}
                className="w-20 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100" />,
              <input key="ca" type="number" value={d.cache_ttl_s} onChange={(e) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, cache_ttl_s: e.target.value } }))}
                className="w-20 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100" />,
              String(c.queries7d),
              c.errorRate7d === null || c.errorRate7d === undefined ? t.noData : t.errorsText((c.errorRate7d * 100).toFixed(1), c.errors7d ?? 0),
              c.avgLatencyMs7d === null || c.avgLatencyMs7d === undefined ? t.noData : `${c.avgLatencyMs7d} ms`,
              c.lastSuccessAt ? <span key="ls" className="whitespace-nowrap">{c.lastSuccessAt.slice(0, 19).replace("T", " ")}</span> : t.noData,
              <span key="src" className="flex flex-col gap-1 text-xs">
                <input
                  value={d.data_source}
                  placeholder={c.source ?? t.dataSourcePlaceholderRow}
                  title={t.dataSourceTitle}
                  onChange={(e) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, data_source: e.target.value } }))}
                  className="w-36 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600"
                />
                <span className="flex items-center gap-1 text-zinc-400">
                  {t.rateLimitWord}
                  <input
                    type="number"
                    value={d.rate_limit_per_min}
                    placeholder={c.rateLimitPerMin != null ? String(c.rateLimitPerMin) : t.rateLimitPlaceholderRow}
                    title={t.rateLimitTitle}
                    onChange={(e) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, rate_limit_per_min: e.target.value } }))}
                    className="w-16 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1 text-xs text-zinc-100 placeholder:text-zinc-600"
                  />
                  {t.rateLimitUnit}
                </span>
                {c.dataSourceConfigured === false && c.rateLimitConfigured === false ? (
                  <span className="text-zinc-500">{t.bothDefault}</span>
                ) : (
                  <span className="text-zinc-500">
                    {c.dataSourceConfigured ? t.dataSourceConfigured : t.dataSourceDefault} · {c.rateLimitConfigured ? t.rateLimitConfigured : t.rateLimitDefault}
                  </span>
                )}
                {c.tokenSupportNote ? <span className="text-zinc-500" title={c.tokenSupportNote}>{t.tokenRestricted}</span> : null}
              </span>,
              <input
                key="k"
                value={d.api_key_name}
                placeholder={t.apiKeyPlaceholder}
                title={t.apiKeyTitle}
                onChange={(e) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, api_key_name: e.target.value } }))}
                className="w-44 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600"
              />,
              <textarea
                key="r"
                value={d.rpc_urls}
                rows={2}
                onChange={(e) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, rpc_urls: e.target.value } }))}
                className="w-64 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-xs text-zinc-100"
              />,
              <span key="op" className="flex gap-2">
                <Btn kind="subtle" className="whitespace-nowrap" disabled={!rowDirty} onClick={() => save(c)}>{t.saveBtn}{rowDirty ? t.saveDirtySuffix : ""}</Btn>
              </span>,
            ];
          })}
        />
      </Section>
      <Section title={t.logsTitle}>
        {logs && logs.length > 0 ? (
          <Table
            headers={t.logHeaders}
            rows={logs.map((l) => [
              l.created_at.slice(0, 19).replace("T", " "), l.chain.toUpperCase(), l.query_type,
              <StatusPill key="s" text={l.status} />, String(l.latency_ms), l.source || "—",
            ])}
          />
        ) : <EmptyState title={t.emptyLogsTitle} desc={t.emptyLogsDesc} />}
      </Section>
        </>
      )}
      <p className="mt-4 text-sm text-zinc-400">{t.footnote}</p>
    </div>
  );
}
