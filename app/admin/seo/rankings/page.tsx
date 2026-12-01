"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, downloadCsv, Err, Field, Ok, Pager, SelectField, useErr, type PageData } from "../../client";
import { EmptyState, PageHead, Section, StatusPill, Table } from "../../ui";

interface RankingRow {
  id: string;
  keyword_text: string;
  engine: string;
  country: string;
  locale: string;
  device: string;
  depth: number;
  enabled: number;
  last_checked_at: string | null;
  last_position: number | null;
}
interface EngineStat {
  engine: string;
  targets: number;
  ranked: number;
  top10: number;
  top10_share: number | null;
  avg_position: number | null;
}
interface Movement {
  target_id: string;
  keyword_text: string;
  engine: string;
  locale: string;
  threshold: number;
  direction: "enter" | "exit";
  from_position: number | null;
  to_position: number | null;
  captured_at: string;
}
interface CostRow {
  provider_id: string;
  date: string;
  calls: number;
  cost_usd: number;
}

const ENGINES = ["", "google", "bing", "naver", "yahoo", "yahoo_jp", "duckduckgo", "yandex"];
const LOCALES = ["", "zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];

const pos = (p: number | null) => (p === null || p === undefined ? "—" : String(p));
const money = (v: number) => `$${v.toFixed(2)}`;

/** 排名报表：排名总表 + 位移时间线 + 分引擎统计 + 成本报表 + CSV 导出。 */
export default function AdminSeoRankingsPage() {
  const [rows, setRows] = useState<(PageData<RankingRow> & { stats: { by_engine: EngineStat[] } }) | null>(null);
  const [movements, setMovements] = useState<PageData<Movement> | null>(null);
  const [costs, setCosts] = useState<(PageData<CostRow> & { total_calls: number; total_cost_usd: number }) | null>(null);
  const [engine, setEngine] = useState("");
  const [locale, setLocale] = useState("");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [triggering, setTriggering] = useState(false);
  const [okMsg, setOkMsg] = useState("");
  const { err, setErr, run } = useErr();

  const load = useCallback(async () => {
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (engine) sp.set("engine", engine);
    if (locale) sp.set("locale", locale);
    if (keyword.trim()) sp.set("keyword", keyword.trim());
    const [r, m, c] = await Promise.all([
      api<PageData<RankingRow> & { stats: { by_engine: EngineStat[] } }>(`/api/admin/seo/rankings?${sp}`),
      api<PageData<Movement>>(`/api/admin/seo/rankings/movements?${sp}`),
      api<PageData<CostRow> & { total_calls: number; total_cost_usd: number }>(`/api/admin/seo/rankings/costs?${sp}`),
    ]);
    setRows(r);
    setMovements(m);
    setCosts(c);
  }, [page, engine, locale, keyword]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  async function triggerSnapshot() {
    if (!window.confirm("手动触发全部已启用目标的快照？将按各目标的服务商计费（免费额度内为 $0）。")) return;
    setTriggering(true);
    setErr("");
    setOkMsg("");
    const done = await run(() =>
      api<{ results: Array<{ target_id: string; status: string; error?: string }> }>("/api/admin/seo/snapshots", {
        method: "POST",
        body: JSON.stringify({}),
      }),
    );
    setTriggering(false);
    if (!done) return;
    const okCount = done.results.filter((r) => r.status === "ok" || r.status === "partial").length;
    const skipped = done.results.filter((r) => r.status === "not_connected").length;
    setOkMsg(`快照触发完成：成功 ${okCount} 个，未接入跳过 ${skipped} 个，共 ${done.results.length} 个目标。`);
    await load();
  }

  return (
    <div>
      <PageHead
        title="排名报表"
        intro="关键词 × 引擎的最新排名、TOP 50/20/10/3 位移事件与服务商成本。无数据处显示“—”，不编造排名。"
        source="快照（seo_snapshots）与服务商用量（seo_provider_usage）"
        actions={
          <>
            <Btn onClick={triggerSnapshot} disabled={triggering}>
              {triggering ? "触发中…" : "手动触发快照"}
            </Btn>
            <Btn
              kind="ghost"
              disabled={!rows}
              onClick={() =>
                rows &&
                downloadCsv(
                  "seo-rankings.csv",
                  rows.items.map((r) => ({
                    keyword: r.keyword_text,
                    engine: r.engine,
                    locale: r.locale,
                    country: r.country,
                    device: r.device,
                    last_position: r.last_position ?? "",
                    last_checked_at: r.last_checked_at ?? "",
                  })),
                  ["keyword", "engine", "locale", "country", "device", "last_position", "last_checked_at"],
                )
              }
            >
              导出排名 CSV
            </Btn>
          </>
        }
      />
      <Err text={err} />
      <Ok text={okMsg} />

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(rows?.stats.by_engine ?? []).map((s) => (
          <div key={s.engine} className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm font-semibold text-text">{s.engine}</p>
            <p className="mt-1 text-xs text-text-faint">
              目标 {s.targets} · 已排 {s.ranked} · TOP10 {s.top10}
            </p>
            <p className="mt-2 text-sm text-text-dim">
              平均排名 <span className="text-brand font-semibold">{s.avg_position === null ? "—" : s.avg_position}</span>
              {" · "}
              TOP10 占比 {s.top10_share === null ? "—" : `${s.top10_share}%`}
            </p>
          </div>
        ))}
        {(rows?.stats.by_engine ?? []).length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm text-text-faint">暂无分引擎统计（还没有目标行或快照）。</p>
          </div>
        ) : null}
      </div>

      <Section title="排名总表" desc="当前排名为最近一次快照的 JB8.ai 位置；未进 TOP depth 显示“—”。">
        <div className="flex flex-wrap gap-3 border-b border-line bg-surface-2 p-4">
          <div className="w-40">
            <SelectField label="引擎" value={engine} onChange={(v) => { setEngine(v); setPage(1); }} options={ENGINES.map((e) => ({ value: e, label: e || "全部引擎" }))} />
          </div>
          <div className="w-40">
            <SelectField label="语言" value={locale} onChange={(v) => { setLocale(v); setPage(1); }} options={LOCALES.map((e) => ({ value: e, label: e || "全部语言" }))} />
          </div>
          <div className="w-64">
            <Field label="关键词" value={keyword} onChange={(v) => { setKeyword(v); setPage(1); }} placeholder="按关键词筛选…" />
          </div>
        </div>
        <Table
          headers={["关键词", "引擎", "语言 / 国家", "设备", "最近排名", "最近快照"]}
          rows={(rows?.items ?? []).map((r) => [
            <span key="k" className="font-medium text-text">{r.keyword_text}</span>,
            r.engine,
            `${r.locale} / ${r.country}`,
            r.device,
            <span key="p" className="font-semibold text-brand">{pos(r.last_position)}</span>,
            r.last_checked_at ?? "—",
          ])}
          empty={<EmptyState title="暂无排名数据" desc="还没有目标行或快照；先在关键词库生成目标行，再手动触发快照。" />}
        />
        {rows ? <div className="p-4"><Pager page={rows.page} pages={rows.pages} total={rows.total} onPage={setPage} /></div> : null}
      </Section>

      <Section title="位移时间线" desc="与上次快照对比，进入 / 跌出 TOP 50 / 20 / 10 / 3 的事件。">
        <Table
          headers={["时间", "关键词", "引擎", "档位", "方向", "从 → 到"]}
          rows={(movements?.items ?? []).map((m, i) => [
            m.captured_at,
            <span key={`k${i}`} className="font-medium text-text">{m.keyword_text}</span>,
            m.engine,
            `TOP ${m.threshold}`,
            <StatusPill key={`d${i}`} text={m.direction === "enter" ? "进入" : "跌出"} tone={m.direction === "enter" ? "green" : "red"} />,
            `${pos(m.from_position)} → ${pos(m.to_position)}`,
          ])}
          empty={<EmptyState title="暂无位移事件" desc="需要同一目标至少两次快照才能对比；或最近两次快照排名档位无变化。" />}
        />
        {movements ? <div className="p-4"><Pager page={movements.page} pages={movements.pages} total={movements.total} onPage={setPage} /></div> : null}
      </Section>

      <Section
        title="成本报表"
        desc="按服务商 / 日期汇总的调用量与费用（日汇总 2 位小数）。"
        actions={
          <Btn
            kind="ghost"
            disabled={!costs}
            onClick={() =>
              costs &&
              downloadCsv(
                "seo-costs.csv",
                costs.items.map((c) => ({ provider_id: c.provider_id, date: c.date, calls: c.calls, cost_usd: c.cost_usd.toFixed(2) })),
                ["provider_id", "date", "calls", "cost_usd"],
              )
            }
          >
            导出成本 CSV
          </Btn>
        }
      >
        <div className="flex flex-wrap gap-4 border-b border-line bg-surface-2 p-4 text-sm text-text-dim">
          <span>总调用 <b className="text-text">{costs?.total_calls ?? "—"}</b> 次</span>
          <span>总费用 <b className="text-brand">{costs ? money(costs.total_cost_usd) : "—"}</b></span>
        </div>
        <Table
          headers={["服务商", "日期", "调用量", "费用"]}
          rows={(costs?.items ?? []).map((c) => [c.provider_id, c.date, String(c.calls), money(c.cost_usd)])}
          empty={<EmptyState title="暂无成本记录" desc="还没有产生过快照调用。" />}
        />
        {costs ? <div className="p-4"><Pager page={costs.page} pages={costs.pages} total={costs.total} onPage={setPage} /></div> : null}
      </Section>
    </div>
  );
}
