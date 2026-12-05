"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../client";
import { Card, EmptyState, ErrorState, PageHead, Section, SkeletonCards, SparkBars, Table, Tabs } from "../ui";
import { DonutChart, LineChart } from "../charts";
import type { TrafficStats } from "@/lib/traffic";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

/**
 * 后台流量统计报表（C 组）：全部数字来自 GET /api/admin/traffic 的真实
 * traffic_events 聚合，无数据时每项显 0 或“暂无数据”，绝不编造。
 * CSV 导出调 GET /api/admin/traffic/export（带当前日期范围）。
 */

type Range = "7d" | "30d" | "90d" | "custom";

function utcToday(): string {
  return new Date().toISOString().slice(0, 10);
}

function rangeToDates(range: Range, customFrom: string, customTo: string): { from: string; to: string } {
  const to = utcToday();
  if (range === "custom") return { from: customFrom || to, to: customTo || to };
  const n = range === "7d" ? 7 : range === "90d" ? 90 : 30;
  const from = new Date(`${to}T00:00:00.000Z`);
  from.setUTCDate(from.getUTCDate() - (n - 1));
  return { from: from.toISOString().slice(0, 10), to };
}

const LOCALE_LABELS: Record<string, string> = {
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文",
  en: "English",
  ko: "한국어",
  ja: "日本語",
  ar: "العربية",
  th: "ไทย",
  es: "Español",
  fr: "Français",
  ru: "Русский",
};

/** 分布榜：label + CSS 条形 + PV（无数据时空态由调用方传词典文案）；可选配环形图（占比）。 */
function DistList({
  title,
  desc,
  rows,
  labelFor,
  donut,
  emptyTitle,
  emptyDesc,
}: {
  title: string;
  desc: string;
  rows: Array<{ value: string; pv: number; uv: number }>;
  labelFor: (value: string) => string;
  donut?: boolean;
  emptyTitle: string;
  emptyDesc: string;
}) {
  const max = Math.max(...rows.map((r) => r.pv), 1);
  return (
    <Card className="p-5">
      <h3 className="font-semibold text-white">{title}</h3>
      <p className="mt-0.5 text-xs text-zinc-500">{desc}</p>
      {rows.length === 0 ? (
        <EmptyState title={emptyTitle} desc={emptyDesc} />
      ) : (
        <>
          {donut ? (
            <div className="mt-4">
              <DonutChart data={rows.map((r) => ({ label: labelFor(r.value), value: r.pv }))} size={170} thickness={24} centerLabel="PV" />
            </div>
          ) : null}
          <ul className="mt-4 space-y-2 text-sm">
          {rows.map((r) => (
            <li key={r.value || "(empty)"} className="flex items-center gap-3">
              <span className="w-28 shrink-0 truncate font-medium text-zinc-300" title={labelFor(r.value)}>
                {labelFor(r.value)}
              </span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                <span
                  className="block h-full rounded-full bg-gradient-to-r from-[#7C5CFF] to-[#7cc4ff]"
                  style={{ width: `${Math.max(4, (r.pv / max) * 100)}%` }}
                />
              </span>
              <span className="w-16 shrink-0 text-right text-zinc-400">
                {r.pv} PV · {r.uv} UV
              </span>
            </li>
          ))}
          </ul>
        </>
      )}
    </Card>
  );
}

export default function AdminTrafficPage() {
  const t = getAdminDict(resolveAdminLocale()).traffic;
  const [range, setRange] = useState<Range>("30d");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [data, setData] = useState<TrafficStats | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [dailyChart, setDailyChart] = useState<"bars" | "line">("bars");

  const dates = useMemo(() => rangeToDates(range, customFrom, customTo), [range, customFrom, customTo]);
  const query = range === "custom" ? `from=${dates.from}&to=${dates.to}` : `range=${range}`;
  const exportUrl = `/api/admin/traffic/export?from=${encodeURIComponent(dates.from)}&to=${encodeURIComponent(dates.to)}`;

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const q = range === "custom" ? `from=${dates.from}&to=${dates.to}` : `range=${range}`;
      setData(await api<TrafficStats>(`/api/admin/traffic?${q}`));
    } catch (e) {
      setErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [range, dates.from, dates.to, t.loadFailed]);

  useEffect(() => {
    let alive = true;
    api<TrafficStats>(`/api/admin/traffic?${query}`)
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((e: Error) => {
        if (alive) setErr(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [query]);

  if (loading) {
    return (
      <div>
        <PageHead title={t.title} intro={t.introLoading} source="D1 traffic_events · /api/admin/traffic" />
        <div className="mt-6">
          <SkeletonCards count={4} />
        </div>
      </div>
    );
  }
  if (!data) return <ErrorState text={err || t.loadFailed} onRetry={load} />;

  const kpis = [
    { label: t.kpiLabels.todayPv, value: String(data.today.pv), source: t.kpiSources.todayPv },
    { label: t.kpiLabels.todayUv, value: String(data.today.uv), source: t.kpiSources.todayUv },
    { label: t.kpiLabels.rangePv, value: String(data.summary.pv), source: t.rangePvSource(data.from, data.to) },
    { label: t.kpiLabels.rangeUv, value: String(data.summary.uv), source: t.kpiSources.rangeUv },
    { label: t.kpiLabels.rangeSessions, value: String(data.summary.sessions), source: t.kpiSources.rangeSessions },
  ];

  // 互动事件（P2-4）：按类型计数 + 最近 20 条明细；旧库未应用 migration-046
  // 时接口返回空数组，页面显示“暂无数据”，不崩。
  const eventCounts = (data.events ?? []).reduce<Record<string, number>>((acc, e) => {
    acc[e.type] = e.count;
    return acc;
  }, {});
  const eventKpis = (["search", "filter", "reward_expand", "outbound_click"] as const).map((t2) => ({
    label: t.eventKpiLabel(t.eventTypeLabels[t2]),
    value: String(eventCounts[t2] ?? 0),
    source: t.eventSources[t2],
  }));
  const recentEvents = data.recentEvents ?? [];

  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
        source={t.pageHeadSource(data.from, data.to)}
        actions={
          <a
            href={exportUrl}
            download
            className="inline-flex items-center rounded-xl bg-[#7C5CFF] px-3.5 py-2 text-sm font-medium text-white transition-all hover:brightness-110"
          >
            {t.exportCsv}
          </a>
        }
      />
      {err ? <p className="mt-3 text-sm text-red-300">{err}</p> : null}

      <div className="mt-6">
        <Tabs<Range>
          tabs={[
            { value: "7d", label: t.rangeLabels["7d"] },
            { value: "30d", label: t.rangeLabels["30d"] },
            { value: "90d", label: t.rangeLabels["90d"] },
            { value: "custom", label: t.rangeLabels.custom },
          ]}
          value={range}
          onChange={(v) => {
            setRange(v);
            setLoading(true);
            setErr("");
          }}
        />
      </div>
      {range === "custom" ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-zinc-300">
          <label>
            {t.fromLabel}{" "}
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#050914] px-3 py-2 text-sm text-zinc-100 outline-none focus:border-[#7C5CFF]"
            />
          </label>
          <label>
            {t.toLabel}{" "}
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#050914] px-3 py-2 text-sm text-zinc-100 outline-none focus:border-[#7C5CFF]"
            />
          </label>
          <button
            onClick={load}
            className="rounded-xl bg-[#7C5CFF] px-4 py-2 text-sm font-medium text-white hover:brightness-110"
          >
            {t.queryBtn}
          </button>
        </div>
      ) : null}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((k) => (
          <Card key={k.label} className="p-5">
            <p className="text-sm text-zinc-400">{k.label}</p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-white">{k.value}</p>
            <p className="mt-2 text-xs text-zinc-500">{k.source}</p>
          </Card>
        ))}
      </div>

      <Card className="mt-6 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-semibold text-white">{t.trendTitle}</h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              {t.trendSource(data.from, data.to)}
            </p>
          </div>
          <div className="flex gap-1 rounded-xl border border-white/10 p-1" role="tablist" aria-label={t.chartTypeAria}>
            {(["bars", "line"] as const).map((ct) => (
              <button
                key={ct}
                role="tab"
                aria-selected={dailyChart === ct}
                onClick={() => setDailyChart(ct)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${dailyChart === ct ? "bg-[#7C5CFF] text-white" : "text-zinc-400 hover:text-white"}`}
              >
                {ct === "bars" ? t.chartBars : t.chartLine}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-4">
          {dailyChart === "line" ? (
            <LineChart
              series={[
                { label: t.seriesLabels.pv, values: data.daily.map((d) => d.pv), color: "#7C5CFF" },
                { label: t.seriesLabels.uv, values: data.daily.map((d) => d.uv), color: "#7cc4ff" },
                { label: t.seriesLabels.sessions, values: data.daily.map((d) => d.sessions), color: "#e8b64c" },
              ]}
              labels={data.daily.map((d) => d.date)}
              height={180}
            />
          ) : (
            <>
              <SparkBars values={data.daily.map((d) => d.pv)} labels={data.daily.map((d) => d.date)} height={96} />
              <div className="mt-2 flex justify-between text-xs text-zinc-500">
                <span>{data.daily[0]?.date ?? "—"}</span>
                <span>
                  {t.trendSummary(data.summary.pv, Math.max(...data.daily.map((d) => d.pv), 0))}
                </span>
                <span>{data.daily[data.daily.length - 1]?.date ?? "—"}</span>
              </div>
            </>
          )}
        </div>
      </Card>

      <Section
        title={t.dailyDetailTitle}
        desc={t.dailyDetailDesc}
      >
        <Table
          headers={t.tableHeadersDaily}
          rows={data.daily.map((d) => [d.date, String(d.pv), String(d.uv), String(d.sessions)])}
          empty={<EmptyState title={t.noData} desc={t.noDataViews} />}
        />
      </Section>

      <Section title={t.topPagesTitle} desc={t.topPagesDesc}>
        {data.topPages.length === 0 ? (
          <EmptyState title={t.noData} desc={t.noDataViews} />
        ) : (
          <Table
            headers={t.tableHeadersTop}
            rows={data.topPages.map((r) => [
              <span key="p" className="break-all font-mono text-[13px] text-zinc-200">
                {r.path}
              </span>,
              String(r.pv),
              String(r.uv),
            ])}
          />
        )}
      </Section>

      <Section
        title={t.eventsTitle}
        desc={t.eventsDesc}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {eventKpis.map((k) => (
            <Card key={k.label} className="p-5">
              <p className="text-sm text-zinc-400">{k.label}</p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-white">{k.value}</p>
              <p className="mt-2 text-xs text-zinc-500">{k.source}</p>
            </Card>
          ))}
        </div>
        <div className="mt-4">
          {recentEvents.length === 0 ? (
            <EmptyState title={t.noEventsTitle} desc={t.noEventsDesc} />
          ) : (
            <Table
              headers={t.tableHeadersEvents}
              rows={recentEvents.map((r) => [
                <span key="t" className="font-mono text-[13px] text-zinc-300">
                  {r.createdAt}
                </span>,
                t.eventTypeLabels[r.type] ?? r.type,
                <span key="p" className="break-all font-mono text-[13px] text-zinc-200">
                  {r.path}
                </span>,
                <span key="s" className="break-all text-[13px] text-zinc-300">
                  {r.summary}
                </span>,
              ])}
            />
          )}
        </div>
      </Section>

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <DistList
          title={t.sourceTitle}
          desc={t.sourceDesc}
          rows={data.referrers}
          labelFor={(v) => (v === "" ? t.directVisit : v)}
          emptyTitle={t.noData}
          emptyDesc={t.noDataRange}
        />
        <DistList
          title={t.deviceTitle}
          desc={t.deviceDesc}
          rows={data.devices}
          labelFor={(v) => t.deviceLabels[v] ?? (v === "" ? t.unknown : v)}
          donut
          emptyTitle={t.noData}
          emptyDesc={t.noDataRange}
        />
        <DistList
          title={t.browserTitle}
          desc={t.browserDesc}
          rows={data.browsers}
          labelFor={(v) => (v === "" ? t.unknown : v)}
          emptyTitle={t.noData}
          emptyDesc={t.noDataRange}
        />
        <DistList
          title={t.countryTitle}
          desc={t.countryDesc}
          rows={data.countries}
          labelFor={(v) => (v === "" ? t.unknown : v)}
          emptyTitle={t.noData}
          emptyDesc={t.noDataRange}
        />
        <DistList
          title={t.localeTitle}
          desc={t.localeDesc}
          rows={data.locales}
          labelFor={(v) => (v === "" ? t.unrecognized : (LOCALE_LABELS[v] ?? v))}
          donut
          emptyTitle={t.noData}
          emptyDesc={t.noDataRange}
        />
        <Card className="p-5">
          <h3 className="font-semibold text-white">{t.methodTitle}</h3>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-zinc-400">
            {t.methodItems.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </Card>
      </div>
      <p className="mt-3 text-xs text-zinc-500">
        {t.exportNote}
      </p>
    </div>
  );
}
