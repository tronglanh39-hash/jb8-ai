"use client";

import { useEffect, useState } from "react";
import { api, Btn, Err, Ok, SelectField, useErr } from "../client";
import { PageHead, Section, StatusPill, Table } from "../ui";

interface Chain { chain: string; name: string; rpc_urls: string; api_key_name: string; status: string; timeout_ms: number; cache_ttl_s: number; queries7d: number }
interface QueryLog { id: string; chain: string; query_type: string; status: string; latency_ms: number; source: string; created_at: string }

/** 区块链 API：五链配置真实编辑 + 近 7 天查询统计与最近日志。 */
export default function AdminChainsPage() {
  const [chains, setChains] = useState<Chain[]>([]);
  const [logs, setLogs] = useState<QueryLog[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { status: string; timeout_ms: string; cache_ttl_s: string; rpc_urls: string }>>({});
  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();

  const load = async () => {
    const d = await api<{ items: Chain[]; recentLogs: QueryLog[] }>("/api/admin/chains");
    setChains(d.items);
    setLogs(d.recentLogs);
    setDrafts(Object.fromEntries(d.items.map((c) => {
      let rpc = c.rpc_urls;
      try {
        const arr = JSON.parse(c.rpc_urls) as unknown;
        if (Array.isArray(arr)) rpc = arr.join("\n");
      } catch { /* 保持原值 */ }
      return [c.chain, { status: c.status, timeout_ms: String(c.timeout_ms), cache_ttl_s: String(c.cache_ttl_s), rpc_urls: rpc }];
    })));
  };

  useEffect(() => {
    run(load);
  }, [run]);

  async function save(c: Chain) {
    const d = drafts[c.chain];
    if (!d) return;
    await run(async () => {
      await api(`/api/admin/chains/${c.chain}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: d.status,
          timeout_ms: Number(d.timeout_ms) || 8000,
          cache_ttl_s: Number(d.cache_ttl_s) || 0,
          rpc_urls: d.rpc_urls.split(/\s+/).map((x) => x.trim()).filter(Boolean),
        }),
      });
      setOkMsg(`${c.chain} 配置已保存。`);
      await load();
    });
  }

  return (
    <div>
      <PageHead title="区块链 API" intro="管理 BTC、ETH、TRON、BSC、Solana 五链数据源、状态与调用日志。API Key 只放服务端环境变量，不得暴露；只做用户主动查询。" />
      <Err text={err} />
      <Ok text={okMsg} />
      <Section title="五链数据源 / 状态 / 近 7 天查询">
        <Table
          headers={["链", "名称", "状态", "超时(ms)", "缓存(s)", "近7天查询", "RPC 地址", "操作"]}
          rows={chains.map((c) => {
            const d = drafts[c.chain] ?? { status: "active", timeout_ms: "8000", cache_ttl_s: "30", rpc_urls: "" };
            return [
              <code key="c" className="text-xs text-sky-300">{c.chain.toUpperCase()}</code>,
              c.name,
              <span key="s">
                <SelectField label="" value={d.status} onChange={(v) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, status: v } }))}
                  options={[{ value: "active", label: "正常" }, { value: "degraded", label: "降级" }, { value: "disabled", label: "停用" }]} />
              </span>,
              <input key="t" type="number" value={d.timeout_ms} onChange={(e) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, timeout_ms: e.target.value } }))}
                className="w-20 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100" />,
              <input key="ca" type="number" value={d.cache_ttl_s} onChange={(e) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, cache_ttl_s: e.target.value } }))}
                className="w-20 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100" />,
              String(c.queries7d),
              <textarea
                key="r"
                value={d.rpc_urls}
                rows={2}
                onChange={(e) => setDrafts((x) => ({ ...x, [c.chain]: { ...d, rpc_urls: e.target.value } }))}
                className="w-64 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-xs text-zinc-100"
              />,
              <Btn key="op" kind="subtle" onClick={() => save(c)}>保存</Btn>,
            ];
          })}
        />
      </Section>
      <Section title="最近查询日志（20 条）">
        {logs.length > 0 ? (
          <Table
            headers={["时间", "链", "查询类型", "状态", "耗时(ms)", "来源"]}
            rows={logs.map((l) => [
              l.created_at.slice(0, 19).replace("T", " "), l.chain.toUpperCase(), l.query_type,
              <StatusPill key="s" text={l.status} />, String(l.latency_ms), l.source || "—",
            ])}
          />
        ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无查询日志。</p>}
      </Section>
      <p className="mt-4 text-sm text-zinc-400">真实链上数据必须标注数据来源 / 更新时间，不可用模拟数据冒充真实结果。密钥见 .env.example，由用户提供真实 Key 后填入服务端环境变量。</p>
    </div>
  );
}
