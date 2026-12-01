"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Ok, SelectField, useErr } from "../../client";
import { EmptyState, PageHead, Section, StatusPill, Table } from "../../ui";

interface Engine {
  id: string; code: string; name: string; official_status: string; phase: number;
  priority_note: string; main_provider_id: string | null;
}
interface Provider {
  id: string; name: string; kind: string; cost_per_1k_usd: number; monthly_free_quota: number;
  status: string; last_success_at: string | null; last_error: string; fail_count: number; notes: string;
  calls_this_month: number | null; cost_this_month_usd: number | null;
}
interface EnginesData { engines: Engine[]; providers: Provider[] }

const STATUS_LABEL: Record<string, string> = {
  connected: "已接入", not_connected: "未接入", retired: "已退役",
  not_applicable: "不适用", degraded: "不稳定", failed: "故障", pending_phase2: "二期待接入",
};
const ENGINE_LABEL: Record<string, string> = {
  google: "Google", bing: "Bing", naver: "Naver", yahoo: "Yahoo",
  yahoo_jp: "Yahoo! JAPAN", duckduckgo: "DuckDuckGo", yandex: "Yandex",
};

/** 搜索引擎监控：7 张引擎卡片 + provider 切换 + 手动点查 + 故障区。 */
export default function AdminSeoEnginesPage() {
  const [data, setData] = useState<EnginesData | null>(null);
  const [switchProvider, setSwitchProvider] = useState<Record<string, string>>({});
  const [testing, setTesting] = useState("");
  const [testResult, setTestResult] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const { err, setErr, run } = useErr();

  const load = useCallback(async () => {
    setData(await api<EnginesData>("/api/admin/seo/engines"));
  }, []);

  useEffect(() => { void run(load); }, [load, run]);

  async function doSwitch(engine: string) {
    const providerId = switchProvider[engine];
    if (!providerId) { setErr("请先选择要切换到的服务商。"); return; }
    const engineName = ENGINE_LABEL[engine] ?? engine;
    if (!window.confirm(`确定把 ${engineName} 的服务商切换为 ${providerId} 吗？切换后下一次快照即生效（改动记审计）。`)) return;
    const done = await run(async () => api("/api/admin/seo/engines", {
      method: "PATCH",
      body: JSON.stringify({ provider_id: providerId, action: "switch", engine }),
    }));
    if (!done) return;
    setOkMsg(`${engineName} 已切换服务商至 ${providerId}（已记审计）。`);
    await load();
  }

  async function toggleProvider(p: Provider, enable: boolean) {
    if (!window.confirm(`确定${enable ? "启用" : "停用"}服务商 ${p.name} 吗？${enable ? "启用" : "停用"}后该服务商的全部监控目标行同步${enable ? "启用" : "停用"}（改动记审计）。`)) return;
    const done = await run(async () => api("/api/admin/seo/engines", {
      method: "PATCH",
      body: JSON.stringify({ provider_id: p.id, action: enable ? "enable" : "disable" }),
    }));
    if (!done) return;
    setOkMsg(`服务商 ${p.name} 已${enable ? "启用" : "停用"}（已记审计）。`);
    await load();
  }

  async function testEngine(engine: string) {
    const engineName = ENGINE_LABEL[engine] ?? engine;
    // 手动点查：探针任务 keyword='test'，不计入快照；免费额度内费用为 $0，仍须显示。
    if (!window.confirm(`对 ${engineName} 跑一次连通性测试（探针关键词 test，不计入快照）？预估费用：$0（免费额度内）。`)) return;
    setTesting(engine);
    setErr("");
    setTestResult("");
    try {
      const res = await api<{ engine: string; status: string; error?: string }>(`/api/admin/seo/engines/${engine}/test`, { method: "POST", body: JSON.stringify({}) });
      setTestResult(`${engineName} 连通性：${STATUS_LABEL[res.status] ?? res.status}${res.error ? `（${res.error}）` : ""}。预估费用：$0。`);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "连通性测试失败");
    } finally {
      setTesting("");
    }
  }

  const failedProviders = (data?.providers ?? []).filter((p) => p.status === "failed" || p.status === "degraded" || p.fail_count > 0);

  return (
    <div>
      <PageHead title="搜索引擎监控" intro="七家搜索引擎的数据源状态、成本与健康度。未接入明确展示，不伪造；手动点查为探针任务，不计入快照。" />
      <Err text={err} />
      <Ok text={okMsg} />
      {testResult ? <p className="mt-4 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-text-dim">{testResult}</p> : null}

      <Section title="引擎（7 家）" desc="官方状态、主服务商、切换与连通性测试。切换只改配置行，下一次快照即生效。">
        {!data ? (
          <p className="text-sm text-text-faint">加载中…</p>
        ) : data.engines.length === 0 ? (
          <EmptyState title="暂无引擎" desc="seo_engines 种子行未就绪，请先执行迁移 061。" />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.engines.map((e) => (
              <div key={e.code} className="rounded-2xl border border-line bg-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-text">{e.name}</h3>
                    <p className="mt-0.5 text-xs text-text-faint">{e.code}{e.phase === 2 ? " · 二期" : ""}</p>
                  </div>
                  <StatusPill text={STATUS_LABEL[e.official_status] ?? e.official_status} />
                </div>
                {e.priority_note ? <p className="mt-2 text-xs text-text-dim">{e.priority_note}</p> : null}
                <p className="mt-2 text-sm text-text-dim">主服务商：{e.main_provider_id ?? "—"}</p>
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <div className="min-w-40 flex-1">
                    <SelectField label="切换服务商" value={switchProvider[e.code] ?? ""} onChange={(v) => setSwitchProvider({ ...switchProvider, [e.code]: v })}
                      options={[{ value: "", label: "请选择" }, ...(data?.providers ?? []).filter((p) => p.id !== "dataforseo" && p.id !== "serpapi").map((p) => ({ value: p.id, label: p.name }))]} />
                  </div>
                  <Btn kind="subtle" onClick={() => void doSwitch(e.code)}>切换</Btn>
                  <Btn kind="subtle" disabled={testing === e.code} onClick={() => void testEngine(e.code)}>
                    {testing === e.code ? "测试中…" : "连通性测试"}
                  </Btn>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="服务商" desc="用量为当月汇总（seo_provider_usage 日汇总）；免费额度内费用为 $0。连续失败 3 次自动停用并标红。">
        {!data ? null : data.providers.length === 0 ? (
          <EmptyState title="暂无服务商" desc="seo_providers 种子行未就绪，请先执行迁移 061。" />
        ) : (
          <Table
            headers={["服务商", "类型", "状态", "本月调用 / 免费额度", "本月费用", "最近失败", "操作"]}
            rows={data.providers.map((p) => [
              <span key="n" className="font-medium text-text">{p.name}<span className="block text-xs font-normal text-text-faint">{p.id}</span></span>,
              p.kind,
              <StatusPill key="s" text={STATUS_LABEL[p.status] ?? p.status} />,
              p.calls_this_month === null ? "—" : `${p.calls_this_month} / ${p.monthly_free_quota}`,
              p.cost_this_month_usd === null ? "—" : `$${Number(p.cost_this_month_usd).toFixed(2)}`,
              p.last_error ? <span key="e" className="block max-w-48 truncate text-xs text-red-300" title={p.last_error}>{p.last_error}（连续失败 {p.fail_count} 次）</span> : <span key="e" className="text-xs text-text-faint">—</span>,
              <span key="op" className="flex gap-2">
                <Btn kind="subtle" onClick={() => void toggleProvider(p, true)}>启用</Btn>
                <Btn kind="danger" onClick={() => void toggleProvider(p, false)}>停用</Btn>
              </span>,
            ])}
          />
        )}
      </Section>

      {failedProviders.length > 0 ? (
        <Section title="故障区" desc="失败或不稳定的服务商，已标红；点“重试连接”重新跑连通性测试。">
          <div className="space-y-2">
            {failedProviders.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-sm">
                <span className="text-red-200">{p.name}（{STATUS_LABEL[p.status] ?? p.status}）：{p.last_error || "连续失败"}，连续失败 {p.fail_count} 次</span>
                <Btn kind="subtle" onClick={() => void toggleProvider(p, true)}>重试连接</Btn>
              </div>
            ))}
          </div>
        </Section>
      ) : null}
      <p className="mt-4 text-xs text-text-faint">说明：DataForSEO / SerpApi 为付费源，一期不接，切换时直接拒绝；Yahoo! JAPAN / Yandex 本期状态为未接入 / 二期待接入。</p>
    </div>
  );
}
