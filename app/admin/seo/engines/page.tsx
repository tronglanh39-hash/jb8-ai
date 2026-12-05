"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Ok, SelectField, useErr } from "../../client";
import { EmptyState, PageHead, Section, StatusPill, Table } from "../../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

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

const ENGINE_LABEL: Record<string, string> = {
  google: "Google", bing: "Bing", naver: "Naver", yahoo: "Yahoo",
  yahoo_jp: "Yahoo! JAPAN", duckduckgo: "DuckDuckGo", yandex: "Yandex",
};

/** 搜索引擎监控：7 张引擎卡片 + provider 切换 + 手动点查 + 故障区。 */
export default function AdminSeoEnginesPage() {
  const t = getAdminDict(resolveAdminLocale()).seo;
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
    if (!providerId) { setErr(t.engines.selectProviderFirst); return; }
    const engineName = ENGINE_LABEL[engine] ?? engine;
    if (!window.confirm(t.engines.confirmSwitch(engineName, providerId))) return;
    const done = await run(async () => api("/api/admin/seo/engines", {
      method: "PATCH",
      body: JSON.stringify({ provider_id: providerId, action: "switch", engine }),
    }));
    if (!done) return;
    setOkMsg(t.engines.switched(engineName, providerId));
    await load();
  }

  async function toggleProvider(p: Provider, enable: boolean) {
    if (!window.confirm(enable ? t.engines.confirmEnableProvider(p.name) : t.engines.confirmDisableProvider(p.name))) return;
    const done = await run(async () => api("/api/admin/seo/engines", {
      method: "PATCH",
      body: JSON.stringify({ provider_id: p.id, action: enable ? "enable" : "disable" }),
    }));
    if (!done) return;
    setOkMsg(enable ? t.engines.providerEnabled(p.name) : t.engines.providerDisabled(p.name));
    await load();
  }

  async function testEngine(engine: string) {
    const engineName = ENGINE_LABEL[engine] ?? engine;
    // 手动点查：探针任务 keyword='test'，不计入快照；免费额度内费用为 $0，仍须显示。
    if (!window.confirm(t.engines.confirmTest(engineName))) return;
    setTesting(engine);
    setErr("");
    setTestResult("");
    try {
      const res = await api<{ engine: string; status: string; error?: string }>(`/api/admin/seo/engines/${engine}/test`, { method: "POST", body: JSON.stringify({}) });
      setTestResult(t.engines.testResult(engineName, t.engines.statusLabels[res.status] ?? res.status, res.error ?? ""));
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : t.engines.testFailed);
    } finally {
      setTesting("");
    }
  }

  const failedProviders = (data?.providers ?? []).filter((p) => p.status === "failed" || p.status === "degraded" || p.fail_count > 0);
  /** 故障服务商对应的引擎（主服务商为该服务商的第一个引擎）；无则无法探针。 */
  const engineForProvider = (providerId: string) => (data?.engines ?? []).find((e) => e.main_provider_id === providerId)?.code;

  return (
    <div>
      <PageHead title={t.engines.title} intro={t.engines.intro} />
      <Err text={err} />
      <Ok text={okMsg} />
      {testResult ? <p className="mt-4 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-text-dim">{testResult}</p> : null}

      <Section title={t.engines.enginesTitle} desc={t.engines.enginesDesc}>
        {!data ? (
          <p className="text-sm text-text-faint">{t.engines.loading}</p>
        ) : data.engines.length === 0 ? (
          <EmptyState title={t.engines.noEngines} desc={t.engines.noEnginesDesc} />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.engines.map((e) => (
              <div key={e.code} className="rounded-2xl border border-line bg-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-text">{e.name}</h3>
                    <p className="mt-0.5 text-xs text-text-faint">{e.code}{e.phase === 2 ? t.engines.phase2Suffix : ""}</p>
                  </div>
                  <StatusPill text={t.engines.statusLabels[e.official_status] ?? e.official_status} />
                </div>
                {e.priority_note ? <p className="mt-2 text-xs text-text-dim">{e.priority_note}</p> : null}
                <p className="mt-2 text-sm text-text-dim">{t.engines.mainProvider}{e.main_provider_id ?? "—"}</p>
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <div className="min-w-40 flex-1">
                    <SelectField label={t.engines.switchLabel} value={switchProvider[e.code] ?? ""} onChange={(v) => setSwitchProvider({ ...switchProvider, [e.code]: v })}
                      options={[{ value: "", label: t.engines.selectPlaceholder }, ...(data?.providers ?? []).filter((p) => p.id !== "dataforseo" && p.id !== "serpapi").map((p) => ({ value: p.id, label: p.name }))]} />
                  </div>
                  <Btn kind="subtle" onClick={() => void doSwitch(e.code)}>{t.engines.switchBtn}</Btn>
                  <Btn kind="subtle" disabled={testing === e.code} onClick={() => void testEngine(e.code)}>
                    {testing === e.code ? t.engines.testing : t.engines.testBtn}
                  </Btn>
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title={t.engines.providersTitle} desc={t.engines.providersDesc}>
        {!data ? null : data.providers.length === 0 ? (
          <EmptyState title={t.engines.noProviders} desc={t.engines.noProvidersDesc} />
        ) : (
          <Table
            headers={[t.engines.colProvider, t.engines.colKind, t.engines.colStatus, t.engines.colUsage, t.engines.colCost, t.engines.colLastError, t.engines.colActions]}
            rows={data.providers.map((p) => [
              <span key="n" className="font-medium text-text">{p.name}<span className="block text-xs font-normal text-text-faint">{p.id}</span></span>,
              p.kind,
              <StatusPill key="s" text={t.engines.statusLabels[p.status] ?? p.status} />,
              p.calls_this_month === null ? "—" : `${p.calls_this_month} / ${p.monthly_free_quota}`,
              p.cost_this_month_usd === null ? "—" : `$${Number(p.cost_this_month_usd).toFixed(2)}`,
              p.last_error ? <span key="e" className="block max-w-48 truncate text-xs text-red-300" title={p.last_error}>{p.last_error}{t.engines.consecutiveFailures(p.fail_count)}</span> : <span key="e" className="text-xs text-text-faint">—</span>,
              <span key="op" className="flex gap-2">
                <Btn kind="subtle" onClick={() => void toggleProvider(p, true)}>{t.engines.enableBtn}</Btn>
                <Btn kind="danger" onClick={() => void toggleProvider(p, false)}>{t.engines.disableBtn}</Btn>
              </span>,
            ])}
          />
        )}
      </Section>

      {failedProviders.length > 0 ? (
        <Section title={t.engines.faultTitle} desc={t.engines.faultDesc}>
          <div className="space-y-2">
            {failedProviders.map((p) => {
              const engineCode = engineForProvider(p.id);
              return (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-sm">
                  <span className="text-red-200">{t.engines.faultLine(p.name, t.engines.statusLabels[p.status] ?? p.status, p.last_error || t.engines.noErrorDetail, p.fail_count)}</span>
                  {engineCode ? (
                    <Btn kind="subtle" disabled={testing === engineCode} onClick={() => void testEngine(engineCode)}>
                      {testing === engineCode ? t.engines.testing : t.engines.retryConnection}
                    </Btn>
                  ) : (
                    <span className="text-xs text-text-faint">{t.engines.retryNoEngine}</span>
                  )}
                </div>
              );
            })}
          </div>
        </Section>
      ) : null}
      <p className="mt-4 text-xs text-text-faint">{t.engines.footnote}</p>
    </div>
  );
}
