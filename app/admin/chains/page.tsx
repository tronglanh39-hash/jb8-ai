"use client";

import { useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, SelectField, useDirtyGuard, useErr } from "../client";
import { PageHead, Section, StatusPill, Table, EmptyState, ErrorState } from "../ui";

interface Chain {
  chain: string; name: string; rpc_urls: string; api_key_name: string; status: string;
  timeout_ms: number; cache_ttl_s: number; queries7d: number;
  errors7d?: number; errorRate7d?: number | null; avgLatencyMs7d?: number | null;
  lastSuccessAt?: string | null; source?: string; rateLimitPerMin?: number;
  configured?: boolean; tokenSupportNote?: string;
}
interface QueryLog { id: string; chain: string; query_type: string; status: string; latency_ms: number; source: string; created_at: string }

/** 区块链 API：21 条链配置真实编辑 + 近 7 天查询统计与最近日志。 */
export default function AdminChainsPage() {
  const [chains, setChains] = useState<Chain[] | null>(null);
  const [logs, setLogs] = useState<QueryLog[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [drafts, setDrafts] = useState<Record<string, { name: string; status: string; timeout_ms: string; cache_ttl_s: string; rpc_urls: string; api_key_name: string }>>({});
  const [savedDrafts, setSavedDrafts] = useState<typeof drafts>({});
  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();
  // 新增链表单（只针对尚未在 D1 配置的链；已配置的链直接编辑该行）。
  const [showAdd, setShowAdd] = useState(false);
  const [add, setAdd] = useState({ chain: "", name: "", status: "active", timeout_ms: "8000", cache_ttl_s: "30", rpc_urls: "", api_key_name: "" });
  const addDirty = showAdd && (add.chain !== "" || add.name !== "" || add.rpc_urls !== "" || add.api_key_name !== "" || add.status !== "active" || add.timeout_ms !== "8000" || add.cache_ttl_s !== "30");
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
        return [c.chain, { name: c.name, status: c.status, timeout_ms: String(c.timeout_ms), cache_ttl_s: String(c.cache_ttl_s), rpc_urls: rpc, api_key_name: c.api_key_name ?? "" }];
      }));
      setDrafts(next);
      setSavedDrafts(next);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : "加载失败");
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
    if (c.status !== "disabled" && d.status === "disabled" && !window.confirm(`确定停用 ${c.chain.toUpperCase()} 链吗？停用后前台浏览器不再提供该链查询（已查数据不受影响）。`)) return;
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
        }),
      });
      setOkMsg(`${c.chain} 配置已保存。`);
      await load();
    });
  }

  function resetAdd() {
    setAdd({ chain: "", name: "", status: "active", timeout_ms: "8000", cache_ttl_s: "30", rpc_urls: "", api_key_name: "" });
  }

  async function createChain() {
    await run(async () => {
      if (!add.chain) throw new Error("请选择要新增的链（仅列出尚未在 D1 配置的链）。");
      if (!add.name.trim()) throw new Error("请填写链名称。");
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
        }),
      });
      setOkMsg(`${add.chain} 链配置已新增。`);
      setShowAdd(false);
      resetAdd();
      await load();
    });
  }

  return (
    <div>
      <PageHead title="区块链 API" intro="管理多链数据源、状态与调用日志。已扩展到 21 条链；未接通的链状态为停用且不在前台选择器里显示。API Key 只放服务端环境变量，此处只填 Secret 引用名（如 ETHERSCAN_API_KEY），不得填密钥值；只做用户主动查询。" />
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}
      {dirty ? (
        <p role="status" className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-200">
          有未保存的链配置改动（离开页面前会提醒）。<button type="button" className="ml-2 underline" onClick={() => guard(() => { setDrafts(savedDrafts); setShowAdd(false); resetAdd(); setOkMsg("未保存的改动已放弃。"); })}>放弃更改</button>
        </p>
      ) : null}
      {loading ? (
        <>
          <Section title="多链数据源 / 状态 / 近 7 天查询" desc="健康列（错误率/平均延迟/最近成功）来自 browser_query_logs 真实查询记录；无查询的链显示“暂无数据”，不编造。">
            <Table
              headers={["链", "名称", "状态", "超时(ms)", "缓存(s)", "近7天查询", "错误率", "平均延迟", "最近成功", "数据源/限速", "密钥引用名", "RPC 地址", "操作"]}
              rows={[]}
              loading
            />
          </Section>
          <Section title="最近查询日志（20 条）">
            <Table headers={["时间", "链", "查询类型", "状态", "耗时(ms)", "来源"]} rows={[]} loading />
          </Section>
        </>
      ) : loadErr ? (
        <div className="mt-6"><ErrorState text={loadErr} onRetry={() => void load()} /></div>
      ) : (
        <>
      <Section title={`多链数据源 / 状态 / 近 7 天查询（共 ${chains?.length ?? 0} 条）`} desc="健康列（错误率/平均延迟/最近成功）来自 browser_query_logs 真实查询记录；无查询的链显示“暂无数据”，不编造。数据源与限速由代码配置（lib/chains/config.ts 与 CHAIN_METAS）决定，D1 browser_chains 表无对应列，改动须改代码并部署，本页不提供假编辑入口。">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Btn onClick={() => setShowAdd(true)} disabled={showAdd || unconfigured.length === 0}>+ 新增链配置</Btn>
          {unconfigured.length === 0 ? <span className="text-xs text-zinc-500">21 条链均已在 D1 配置。</span> : <span className="text-xs text-zinc-500">尚有 {unconfigured.length} 条链未在 D1 配置：{unconfigured.map((c) => c.chain.toUpperCase()).join("、")}。</span>}
        </div>
        {showAdd ? (
          <form className="mb-4 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void createChain(); }}>
            <SelectField label="链（仅未配置）" value={add.chain} onChange={(v) => { const c = (chains ?? []).find((x) => x.chain === v); setAdd({ ...add, chain: v, name: c?.name ?? "" }); }} options={[{ value: "", label: "请选择链" }, ...unconfigured.map((c) => ({ value: c.chain, label: `${c.chain.toUpperCase()} · ${c.name}` }))]} />
            <Field label="链名称" value={add.name} onChange={(v) => setAdd({ ...add, name: v })} placeholder="如 Ethereum" required />
            <SelectField label="状态" value={add.status} onChange={(v) => setAdd({ ...add, status: v })} options={[{ value: "active", label: "正常" }, { value: "degraded", label: "降级" }, { value: "disabled", label: "停用" }]} />
            <Field label="超时（ms）" value={add.timeout_ms} onChange={(v) => setAdd({ ...add, timeout_ms: v })} type="number" />
            <Field label="缓存（秒）" value={add.cache_ttl_s} onChange={(v) => setAdd({ ...add, cache_ttl_s: v })} type="number" />
            <Field label="密钥引用名" value={add.api_key_name} onChange={(v) => setAdd({ ...add, api_key_name: v })} placeholder="如 ETHERSCAN_API_KEY" hint="只填服务端 Secret 的引用名，绝不填密钥值" />
            <div className="sm:col-span-2">
              <label className="block text-sm text-zinc-300">
                <span className="font-medium text-zinc-200">RPC 地址（每行一个，至少一个 http(s) 地址）<span className="ml-0.5 text-red-400">*</span></span>
                <span className="mt-1 block"><textarea value={add.rpc_urls} rows={3} onChange={(e) => setAdd({ ...add, rpc_urls: e.target.value })} className="min-h-11 w-full rounded-xl border border-zinc-700 bg-[#0d1428] px-3 py-2 text-sm text-zinc-100" /></span>
              </label>
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <Btn type="submit">新增链配置</Btn>
              <Btn kind="ghost" onClick={() => guard(() => { setShowAdd(false); resetAdd(); })}>取消</Btn>
            </div>
          </form>
        ) : null}
        <Table
          headers={["链", "名称", "状态", "超时(ms)", "缓存(s)", "近7天查询", "错误率", "平均延迟", "最近成功", "数据源/限速", "密钥引用名", "RPC 地址", "操作"]}
          rows={(chains ?? []).map((c) => {
            const d = drafts[c.chain] ?? { name: c.name, status: "active", timeout_ms: "8000", cache_ttl_s: "30", rpc_urls: "", api_key_name: "" };
            const rowDirty = JSON.stringify(d) !== JSON.stringify(savedDrafts[c.chain] ?? {});
            return [
              <code key="c" className="text-xs text-sky-300">{c.chain.toUpperCase()}</code>,
              <span key="n">
                <input
                  value={d.name}
                  onChange={(e) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, name: e.target.value } }))}
                  className="w-32 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100"
                />
                {c.configured === false ? <span className="block text-xs text-amber-300">未在 D1 配置（用默认）</span> : null}
              </span>,
              <span key="s">
                <SelectField label="" value={d.status} onChange={(v) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, status: v } }))}
                  options={[{ value: "active", label: "正常" }, { value: "degraded", label: "降级" }, { value: "disabled", label: "停用" }]} />
              </span>,
              <input key="t" type="number" value={d.timeout_ms} onChange={(e) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, timeout_ms: e.target.value } }))}
                className="w-20 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100" />,
              <input key="ca" type="number" value={d.cache_ttl_s} onChange={(e) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, cache_ttl_s: e.target.value } }))}
                className="w-20 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100" />,
              String(c.queries7d),
              c.errorRate7d === null || c.errorRate7d === undefined ? "暂无数据" : `${(c.errorRate7d * 100).toFixed(1)}%（${c.errors7d ?? 0} 次错）`,
              c.avgLatencyMs7d === null || c.avgLatencyMs7d === undefined ? "暂无数据" : `${c.avgLatencyMs7d} ms`,
              c.lastSuccessAt ? c.lastSuccessAt.slice(0, 19).replace("T", " ") : "暂无数据",
              <span key="src" className="text-xs text-zinc-400">{c.source ?? "—"}{c.rateLimitPerMin ? <span className="block">限速 {c.rateLimitPerMin}/分钟</span> : null}{c.tokenSupportNote ? <span className="block" title={c.tokenSupportNote}>代币：受限</span> : null}</span>,
              <input
                key="k"
                value={d.api_key_name}
                placeholder="如 ETHERSCAN_API_KEY"
                title="只填服务端 Secret 的引用名（大写字母/数字/下划线），绝不填密钥值"
                onChange={(e) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, api_key_name: e.target.value } }))}
                className="w-36 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600"
              />,
              <textarea
                key="r"
                value={d.rpc_urls}
                rows={2}
                onChange={(e) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, rpc_urls: e.target.value } }))}
                className="w-64 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-xs text-zinc-100"
              />,
              <span key="op" className="flex gap-2">
                <Btn kind="subtle" disabled={!rowDirty} onClick={() => save(c)}>保存{rowDirty ? "（有改动）" : ""}</Btn>
              </span>,
            ];
          })}
        />
      </Section>
      <Section title="最近查询日志（20 条）">
        {logs && logs.length > 0 ? (
          <Table
            headers={["时间", "链", "查询类型", "状态", "耗时(ms)", "来源"]}
            rows={logs.map((l) => [
              l.created_at.slice(0, 19).replace("T", " "), l.chain.toUpperCase(), l.query_type,
              <StatusPill key="s" text={l.status} />, String(l.latency_ms), l.source || "—",
            ])}
          />
        ) : <EmptyState title="暂无查询日志" desc="最近没有链查询记录。" />}
      </Section>
        </>
      )}
      <p className="mt-4 text-sm text-zinc-400">真实链上数据必须标注数据来源 / 更新时间，不可用模拟数据冒充真实结果。密钥见 .env.example，由用户提供真实 Key 后填入服务端环境变量。</p>
    </div>
  );
}
