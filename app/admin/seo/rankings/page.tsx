"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, Btn, downloadCsv, Err, Field, Ok, Pager, SelectField, useErr, type PageData } from "../../client";
import { EmptyState, PageHead, Section, StatusPill, Table } from "../../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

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
  const t = getAdminDict(resolveAdminLocale()).seo;
  const router = useRouter();
  const [rows, setRows] = useState<(PageData<RankingRow> & { stats: { by_engine: EngineStat[] } }) | null>(null);
  const [movements, setMovements] = useState<PageData<Movement> | null>(null);
  const [costs, setCosts] = useState<(PageData<CostRow> & { total_calls: number; total_cost_usd: number }) | null>(null);
  const [engine, setEngine] = useState("");
  const [locale, setLocale] = useState("");
  const [keyword, setKeyword] = useState("");
  const [pageRankings, setPageRankings] = useState(1);
  const [pageMovements, setPageMovements] = useState(1);
  const [pageCosts, setPageCosts] = useState(1);
  /** 三区各自翻页；筛选条件变化时三区一并回到第 1 页。 */
  const resetPages = () => { setPageRankings(1); setPageMovements(1); setPageCosts(1); };
  const [triggering, setTriggering] = useState(false);
  const [okMsg, setOkMsg] = useState("");
  const { err, setErr, run } = useErr();

  const load = useCallback(async () => {
    const base = new URLSearchParams({ limit: "20" });
    if (engine) base.set("engine", engine);
    if (locale) base.set("locale", locale);
    if (keyword.trim()) base.set("keyword", keyword.trim());
    const sp = (p: number) => { const q = new URLSearchParams(base); q.set("page", String(p)); return q; };
    const [r, m, c] = await Promise.all([
      api<PageData<RankingRow> & { stats: { by_engine: EngineStat[] } }>(`/api/admin/seo/rankings?${sp(pageRankings)}`),
      api<PageData<Movement>>(`/api/admin/seo/rankings/movements?${sp(pageMovements)}`),
      api<PageData<CostRow> & { total_calls: number; total_cost_usd: number }>(`/api/admin/seo/rankings/costs?${sp(pageCosts)}`),
    ]);
    setRows(r);
    setMovements(m);
    setCosts(c);
  }, [pageRankings, pageMovements, pageCosts, engine, locale, keyword]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  async function triggerSnapshot() {
    if (!window.confirm(t.rankings.confirmTrigger())) return;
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
    setOkMsg(t.rankings.triggerDone(okCount, skipped, done.results.length));
    await load();
  }

  return (
    <div>
      <PageHead
        title={t.rankings.title}
        intro={t.rankings.intro}
        source={t.rankings.source}
        actions={
          <>
            <Btn onClick={triggerSnapshot} disabled={triggering}>
              {triggering ? t.rankings.triggering : t.rankings.trigger}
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
              {t.rankings.exportRankings}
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
              {t.rankings.statLine(s.targets, s.ranked, s.top10)}
            </p>
            <p className="mt-2 text-sm text-text-dim">
              {t.rankings.avgRank} <span className="text-brand font-semibold">{s.avg_position === null ? "—" : s.avg_position}</span>
              {" · "}
              {t.rankings.top10Share} {s.top10_share === null ? "—" : `${s.top10_share}%`}
            </p>
          </div>
        ))}
        {(rows?.stats.by_engine ?? []).length === 0 ? (
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm text-text-faint">{t.rankings.noEngineStats}</p>
          </div>
        ) : null}
      </div>

      <Section title={t.rankings.rankingsTitle} desc={t.rankings.rankingsDesc}>
        <div className="flex flex-wrap gap-3 border-b border-line bg-surface-2 p-4">
          <div className="w-40">
            <SelectField label={t.rankings.engineFilter} value={engine} onChange={(v) => { setEngine(v); resetPages(); }} options={ENGINES.map((e) => ({ value: e, label: e || t.rankings.allEngines }))} />
          </div>
          <div className="w-40">
            <SelectField label={t.rankings.languageFilter} value={locale} onChange={(v) => { setLocale(v); resetPages(); }} options={LOCALES.map((e) => ({ value: e, label: e || t.rankings.allLanguages }))} />
          </div>
          <div className="w-64">
            <Field label={t.rankings.keywordFilter} value={keyword} onChange={(v) => { setKeyword(v); resetPages(); }} placeholder={t.rankings.keywordPlaceholder} />
          </div>
        </div>
        <Table
          headers={[t.rankings.colKeyword, t.rankings.colEngine, t.rankings.colLocaleCountry, t.rankings.colDevice, t.rankings.colLastPosition, t.rankings.colLastChecked]}
          rows={(rows?.items ?? []).map((r) => [
            <span key="k" className="font-medium text-text">{r.keyword_text}</span>,
            r.engine,
            `${r.locale} / ${r.country}`,
            r.device,
            <span key="p" className="font-semibold text-brand">{pos(r.last_position)}</span>,
            r.last_checked_at ?? "—",
          ])}
          empty={<EmptyState title={t.rankings.emptyRankings} desc={t.rankings.emptyRankingsDesc} action={<Btn onClick={() => router.push("/admin/seo/keywords")}>{t.rankings.goKeywords}</Btn>} />}
        />
        {rows ? <div className="p-4"><Pager page={rows.page} pages={rows.pages} total={rows.total} onPage={setPageRankings} /></div> : null}
      </Section>

      <Section title={t.rankings.movementsTitle} desc={t.rankings.movementsDesc}>
        <Table
          headers={[t.rankings.colTime, t.rankings.colKeyword, t.rankings.colEngine, t.rankings.colThreshold, t.rankings.colDirection, t.rankings.colFromTo]}
          rows={(movements?.items ?? []).map((m, i) => [
            m.captured_at,
            <span key={`k${i}`} className="font-medium text-text">{m.keyword_text}</span>,
            m.engine,
            `TOP ${m.threshold}`,
            <StatusPill key={`d${i}`} text={m.direction === "enter" ? t.rankings.directionEnter : t.rankings.directionExit} tone={m.direction === "enter" ? "green" : "red"} />,
            `${pos(m.from_position)} › ${pos(m.to_position)}`,
          ])}
          empty={<EmptyState title={t.rankings.emptyMovements} desc={t.rankings.emptyMovementsDesc} />}
        />
        {movements ? <div className="p-4"><Pager page={movements.page} pages={movements.pages} total={movements.total} onPage={setPageMovements} /></div> : null}
      </Section>

      <Section
        title={t.rankings.costsTitle}
        desc={t.rankings.costsDesc}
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
            {t.rankings.exportCosts}
          </Btn>
        }
      >
        <div className="flex flex-wrap gap-4 border-b border-line bg-surface-2 p-4 text-sm text-text-dim">
          <span>{t.rankings.totalCallsPrefix} <b className="text-text">{costs?.total_calls ?? "—"}</b> {t.rankings.totalCallsSuffix}</span>
          <span>{t.rankings.totalCost} <b className="text-brand">{costs ? money(costs.total_cost_usd) : "—"}</b></span>
        </div>
        <Table
          headers={[t.rankings.colProvider, t.rankings.colDate, t.rankings.colCalls, t.rankings.colCost]}
          rows={(costs?.items ?? []).map((c) => [c.provider_id, c.date, String(c.calls), money(c.cost_usd)])}
          empty={<EmptyState title={t.rankings.emptyCosts} desc={t.rankings.emptyCostsDesc} />}
        />
        {costs ? <div className="p-4"><Pager page={costs.page} pages={costs.pages} total={costs.total} onPage={setPageCosts} /></div> : null}
      </Section>
    </div>
  );
}
