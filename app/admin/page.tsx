"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";
import { api, Err } from "./client";
import { Card, EmptyState, ErrorState, PageHead, Section, SkeletonCards, SparkBars, StatusPill, Table } from "./ui";
import { DonutChart, LineChart } from "./charts";

interface DashboardData {
  platforms: { total: number; active: number };
  funSitesPending: number;
  adsToday: { impressions: number; clicks: number };
  affiliate: { clicksTotal: number; clicksToday: number };
  chainQueries7d: number;
  chainQueriesByChain7d: Array<{ chain: string; n: number }>;
  usersActive: number;
  auditRecent: Array<{ id: string; actor_email: string; action: string; entity: string; entity_id: string; created_at: string }>;
  range?: string;
  trend?: { days: string[]; clicks: number[]; posts: number[]; users: number[]; adImpressions: number[]; affiliateClicks: number[] };
  pending?: { communityPosts: number; reportsOpen: number; funSites: number };
  popup?: { enabled: number; impressionsToday: number; clicksToday: number };
  usersNew7d?: number;
  postsTotal?: number;
  trafficToday?: { pv: number; uv: number };
  alerts?: { chainsDegraded: number; bansActive: number };
}

type Range = "today" | "7d" | "30d";
type TrendMetric = "clicks" | "posts" | "users" | "adImpressions" | "affiliateClicks";

/** 后台总览：全部数字来自 /api/admin/dashboard 的真实 D1 计数，无数据即为 0，绝不编造。 */
export default function AdminOverviewPage() {
  const t = getAdminDict(resolveAdminLocale()).overview;
  const [data, setData] = useState<DashboardData | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<Range>("today");
  const [metric, setMetric] = useState<TrendMetric>("clicks");
  const [trendChart, setTrendChart] = useState<"bars" | "line">("bars");

  const load = useCallback(async () => {
    setLoading(true);
    setErr("");
    try {
      const r = range === "today" ? "7d" : range;
      setData(await api<DashboardData>(`/api/admin/dashboard?range=${r}`));
    } catch (e) {
      setErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [range, t.loadFailed]);

  useEffect(() => {
    let alive = true;
    const r = range === "today" ? "7d" : range;
    api<DashboardData>(`/api/admin/dashboard?range=${r}`)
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
  }, [range]);

  if (loading) {
    return (
      <div>
        <PageHead title={t.title} intro={t.introLoading} source="D1 · /api/admin/dashboard" />
        <div className="mt-6">
          <SkeletonCards count={6} />
        </div>
      </div>
    );
  }
  if (!data) return <ErrorState text={err || t.loadFailed} onRetry={load} />;

  const ctr =
    data.adsToday.impressions > 0
      ? `${((data.adsToday.clicks / data.adsToday.impressions) * 100).toFixed(2)}%`
      : null;

  const todayCards = [
    { id: "pv", value: String(data.trafficToday?.pv ?? 0), href: "/admin/traffic" },
    { id: "uv", value: String(data.trafficToday?.uv ?? 0), href: "/admin/traffic" },
    { id: "platforms", value: `${data.platforms.total} / ${data.platforms.active}`, href: "/admin/platforms" },
    { id: "funPending", value: String(data.funSitesPending), href: "/admin/sites?tab=fun", alert: data.funSitesPending > 0 },
    { id: "adImpressions", value: String(data.adsToday.impressions), href: "/admin/ads?tab=report" },
    { id: "adClicks", value: String(data.adsToday.clicks), href: "/admin/ads?tab=report" },
    { id: "affiliateToday", value: String(data.affiliate.clicksToday), href: "/admin/affiliate" },
    { id: "activeUsers", value: String(data.usersActive), href: "/admin/users" },
    { id: "communityPending", value: String(data.pending?.communityPosts ?? 0), href: "/admin/community", alert: (data.pending?.communityPosts ?? 0) > 0 },
    { id: "reportsOpen", value: String(data.pending?.reportsOpen ?? 0), href: "/admin/community", alert: (data.pending?.reportsOpen ?? 0) > 0 },
    { id: "popup", value: `${data.popup?.impressionsToday ?? 0} / ${data.popup?.clicksToday ?? 0}`, href: "/admin/popup" },
  ];
  const weekCards = [
    { id: "pv", value: String(data.trafficToday?.pv ?? 0), href: "/admin/traffic" },
    { id: "uv", value: String(data.trafficToday?.uv ?? 0), href: "/admin/traffic" },
    { id: "chainQueries7d", value: String(data.chainQueries7d), href: "/admin/chains" },
    { id: "affiliateTotal", value: String(data.affiliate.clicksTotal), href: "/admin/affiliate" },
    { id: "adImpressionsClicks", value: `${data.adsToday.impressions} / ${data.adsToday.clicks}`, href: "/admin/ads?tab=report" },
    { id: "ctr", value: ctr ?? t.noData, href: "/admin/ads?tab=report" },
    { id: "platforms", value: `${data.platforms.total} / ${data.platforms.active}`, href: "/admin/platforms" },
    { id: "funPending", value: String(data.funSitesPending), href: "/admin/sites?tab=fun", alert: data.funSitesPending > 0 },
    { id: "usersNew7d", value: String(data.usersNew7d ?? 0), href: "/admin/users" },
    { id: "postsTotal", value: String(data.postsTotal ?? 0), href: "/admin/community" },
    { id: "alerts", value: `${data.alerts?.chainsDegraded ?? 0} / ${data.alerts?.bansActive ?? 0}`, href: "/admin/chains", alert: (data.alerts?.chainsDegraded ?? 0) > 0 },
  ];
  const cards = range === "today" ? todayCards : weekCards;
  const maxChain = Math.max(...data.chainQueriesByChain7d.map((c) => c.n), 1);

  const quickActions = [
    { href: "/admin/platforms" },
    { href: "/admin/content" },
    { href: "/admin/community" },
    { href: "/admin/popup" },
    { href: "/admin/leaderboard" },
    { href: "/admin/ads?tab=slots" },
    { href: "/admin/sites?tab=fun" },
    { href: "/admin/articles/new" },
    { href: "/admin/communities" },
    { href: "/admin/audit" },
  ];

  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
        source="D1 · /api/admin/dashboard"
        actions={
          <div className="flex gap-1 rounded-xl border border-white/10 bg-[#0d1428] p-1" role="tablist" aria-label={t.rangeAria}>
            {(["today", "7d", "30d"] as const).map((v) => (
              <button
                key={v}
                role="tab"
                aria-selected={range === v}
                onClick={() => setRange(v)}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all ${
                  range === v ? "bg-[#7C5CFF] text-white shadow-[0_4px_16px_rgba(124,92,255,0.4)]" : "text-zinc-400 hover:text-white"
                }`}
              >
                {t.rangeLabels[v]}
              </button>
            ))}
          </div>
        }
      />
      <Err text={err} />

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <Link key={card.id + card.href} href={card.href}>
            <Card hover className="group p-5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm text-zinc-400">{t.cardLabels[card.id]}</p>
                {card.alert ? <StatusPill text={t.pendingPill} tone="amber" /> : null}
              </div>
              <p className="mt-2 text-3xl font-bold tracking-tight text-white">{card.value}</p>
              <p className="mt-2 flex items-center justify-between text-xs text-zinc-500">
                <span>{t.cardSources[card.id]}</span>
                <span className="text-[#7cc4ff] transition-transform group-hover:translate-x-0.5">{t.enterLink}</span>
              </p>
            </Card>
          </Link>
        ))}
      </div>
      <p className="mt-3 text-xs text-zinc-500">
        {data.trend ? t.trendNote(data.trend.days[0], data.trend.days[data.trend.days.length - 1]) : "—"}
      </p>

      {data.trend ? (
        <Card className="mt-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-white">{t.trendTitle(t.rangeLabels[data.range === "30d" ? "30d" : "7d"])}</h3>
              <p className="mt-0.5 text-xs text-zinc-500">{t.trendSource}</p>
            </div>
            <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 p-1">
              {(["clicks", "posts", "users", "adImpressions", "affiliateClicks"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setMetric(m)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${metric === m ? "bg-[#7C5CFF] text-white" : "text-zinc-400 hover:text-white"}`}
                >
                  {t.metricLabels[m]}
                </button>
              ))}
            </div>
            <div className="flex gap-1 rounded-xl border border-white/10 p-1" role="tablist" aria-label={t.chartTypeAria}>
              {(["bars", "line"] as const).map((ct) => (
                <button
                  key={ct}
                  role="tab"
                  aria-selected={trendChart === ct}
                  onClick={() => setTrendChart(ct)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${trendChart === ct ? "bg-[#7C5CFF] text-white" : "text-zinc-400 hover:text-white"}`}
                >
                  {ct === "bars" ? t.chartBars : t.chartLine}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4">
            {trendChart === "line" ? (
              <LineChart
                series={[{ label: t.metricLabels[metric], values: data.trend[metric], color: "#7C5CFF" }]}
                labels={data.trend.days}
                height={160}
              />
            ) : (
              <>
                <SparkBars values={data.trend[metric]} labels={data.trend.days} height={96} />
                <div className="mt-2 flex justify-between text-xs text-zinc-500">
                  <span>{data.trend.days[0]}</span>
                  <span>{t.trendSummary(data.trend[metric].reduce((a, b) => a + b, 0), Math.max(...data.trend[metric], 0))}</span>
                  <span>{data.trend.days[data.trend.days.length - 1]}</span>
                </div>
              </>
            )}
          </div>
        </Card>
      ) : null}

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        {/* 近 7 天链查询：真实按链分布 */}
        <Card className="p-5">
          <h3 className="font-semibold text-white">{t.chainTitle}</h3>
          <p className="mt-0.5 text-xs text-zinc-500">{t.chainSource(data.chainQueries7d)}</p>
          {data.chainQueriesByChain7d.length > 0 ? (
            <>
              <div className="mt-4">
                <DonutChart
                  data={data.chainQueriesByChain7d.map((c) => ({ label: c.chain.toUpperCase(), value: c.n }))}
                  size={180}
                  thickness={26}
                  centerLabel={t.chainCenter}
                />
              </div>
              <div className="mt-4">
                <SparkBars
                  values={data.chainQueriesByChain7d.map((c) => c.n)}
                  labels={data.chainQueriesByChain7d.map((c) => c.chain.toUpperCase())}
                  height={72}
                />
              </div>
              <ul className="mt-4 space-y-2 text-sm">
                {data.chainQueriesByChain7d.map((c) => (
                  <li key={c.chain} className="flex items-center gap-3">
                    <span className="w-16 shrink-0 font-medium text-zinc-300">{c.chain.toUpperCase()}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                      <span
                        className="block h-full rounded-full bg-gradient-to-r from-[#7C5CFF] to-[#7cc4ff]"
                        style={{ width: `${Math.max(4, (c.n / maxChain) * 100)}%` }}
                      />
                    </span>
                    <span className="w-12 shrink-0 text-right text-zinc-400">{t.chainPerCount(c.n)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <EmptyState title={t.chainEmptyTitle} desc={t.chainEmptyDesc} />
          )}
        </Card>

        {/* 待办审核 + 快捷操作 */}
        <Card className="p-5">
          <h3 className="font-semibold text-white">{t.todoTitle}</h3>
          <div className="mt-4 flex items-center justify-between rounded-xl border border-white/10 bg-[#050914] px-4 py-3">
            <div>
              <p className="text-sm text-zinc-200">{t.todoFunTitle}</p>
              <p className="text-xs text-zinc-500">{t.todoFunSource}</p>
            </div>
            <Link href="/admin/sites?tab=fun" className="flex items-center gap-2">
              <span className={`text-2xl font-bold ${data.funSitesPending > 0 ? "text-[#e8b64c]" : "text-white"}`}>
                {data.funSitesPending}
              </span>
              <span className="rounded-xl bg-[#7C5CFF] px-3 py-1.5 text-sm font-medium text-white">{t.reviewBtn}</span>
            </Link>
          </div>
          <div className="mt-3 flex items-center justify-between rounded-xl border border-white/10 bg-[#050914] px-4 py-3">
            <div>
              <p className="text-sm text-zinc-200">{t.todoCommunityTitle}</p>
              <p className="text-xs text-zinc-500">{t.todoCommunitySource}</p>
            </div>
            <Link href="/admin/community" className="flex items-center gap-2">
              <span className={`text-2xl font-bold ${(data.pending?.communityPosts ?? 0) + (data.pending?.reportsOpen ?? 0) > 0 ? "text-[#e8b64c]" : "text-white"}`}>
                {(data.pending?.communityPosts ?? 0) + (data.pending?.reportsOpen ?? 0)}
              </span>
              <span className="rounded-xl bg-[#7C5CFF] px-3 py-1.5 text-sm font-medium text-white">{t.handleBtn}</span>
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {quickActions.map((a, i) => (
              <Link
                key={a.href}
                href={a.href}
                className="rounded-xl border border-white/10 bg-[#050914] px-3 py-2.5 transition-all hover:border-[#7C5CFF]/50 hover:bg-[#7C5CFF]/10"
              >
                <span className="block text-sm font-medium text-zinc-100">{t.quickActionLabels[i]}</span>
                <span className="block text-xs text-zinc-500">{t.quickActionDescs[i]}</span>
              </Link>
            ))}
          </div>
          <p className="mt-4 text-xs text-zinc-500">
            {t.alertNote}{" "}
            <Link href="/admin/chains" className="text-[#7cc4ff] hover:underline">{t.alertChainsLink}</Link>{" "}
            {t.alertMid}{" "}
            <Link href="/admin/audit" className="text-[#7cc4ff] hover:underline">{t.alertAuditLink}</Link>
            {t.alertSuffix}
          </p>
        </Card>
      </div>

      <Section
        title={t.auditTitle}
        desc={t.auditSource}
        actions={
          <Link href="/admin/audit" className="text-sm text-[#7cc4ff] hover:underline">
            {t.auditViewAll}
          </Link>
        }
      >
        {data.auditRecent.length === 0 ? (
          <EmptyState title={t.auditEmptyTitle} desc={t.auditEmptyDesc} />
        ) : (
          <Table
            headers={t.auditHeaders}
            rows={data.auditRecent.map((l) => [
              l.created_at.slice(0, 19).replace("T", " "),
              l.actor_email,
              l.action,
              <span key="e" className="text-zinc-400">{l.entity} / {l.entity_id}</span>,
            ])}
          />
        )}
      </Section>
    </div>
  );
}
