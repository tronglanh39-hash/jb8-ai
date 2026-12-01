"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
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
      setErr(e instanceof Error ? e.message : "总览加载失败");
    } finally {
      setLoading(false);
    }
  }, [range]);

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
        <PageHead title="总览" intro="运营控制台：以下全部为 D1 真实计数；没有数据时显示 0，不编造收入与转化。" source="D1 · /api/admin/dashboard" />
        <div className="mt-6">
          <SkeletonCards count={6} />
        </div>
      </div>
    );
  }
  if (!data) return <ErrorState text={err || "总览加载失败"} onRetry={load} />;

  const ctr =
    data.adsToday.impressions > 0
      ? `${((data.adsToday.clicks / data.adsToday.impressions) * 100).toFixed(2)}%`
      : null;

  const todayCards = [
    { label: "今日 PV", value: String(data.trafficToday?.pv ?? 0), href: "/admin/traffic", source: "traffic_events · 今日（UTC 日期）" },
    { label: "今日 UV", value: String(data.trafficToday?.uv ?? 0), href: "/admin/traffic", source: "traffic_events · 今日去重视访客" },
    { label: "平台（总数 / 已上架）", value: `${data.platforms.total} / ${data.platforms.active}`, href: "/admin/platforms", source: "D1 platforms · 实时" },
    { label: "待审趣站", value: String(data.funSitesPending), href: "/admin/sites?tab=fun", source: "D1 fun_sites · 待审核", alert: data.funSitesPending > 0 },
    { label: "今日广告曝光", value: String(data.adsToday.impressions), href: "/admin/ads?tab=report", source: "ad_events · 今日（UTC 日期）" },
    { label: "今日广告点击", value: String(data.adsToday.clicks), href: "/admin/ads?tab=report", source: "ad_events · 今日（UTC 日期）" },
    { label: "Affiliate 今日点击", value: String(data.affiliate.clicksToday), href: "/admin/affiliate", source: "affiliate_events · 今日" },
    { label: "活跃注册用户", value: String(data.usersActive), href: "/admin/users", source: "D1 users · status=active" },
    { label: "待审社区帖", value: String(data.pending?.communityPosts ?? 0), href: "/admin/community", source: "community_posts · status=pending", alert: (data.pending?.communityPosts ?? 0) > 0 },
    { label: "未处理举报", value: String(data.pending?.reportsOpen ?? 0), href: "/admin/community", source: "community_reports · status=open", alert: (data.pending?.reportsOpen ?? 0) > 0 },
    { label: "弹窗今日曝光 / 点击", value: `${data.popup?.impressionsToday ?? 0} / ${data.popup?.clicksToday ?? 0}`, href: "/admin/popup", source: "popup_events · 今日（实际展示才算）" },
  ];
  const weekCards = [
    { label: "今日 PV", value: String(data.trafficToday?.pv ?? 0), href: "/admin/traffic", source: "traffic_events · 今日（UTC 日期）" },
    { label: "今日 UV", value: String(data.trafficToday?.uv ?? 0), href: "/admin/traffic", source: "traffic_events · 今日去重视访客" },
    { label: "近 7 天链查询", value: String(data.chainQueries7d), href: "/admin/chains", source: "browser_query_logs · 近 7 天" },
    { label: "Affiliate 累计点击", value: String(data.affiliate.clicksTotal), href: "/admin/affiliate", source: "affiliate_events · 累计" },
    { label: "今日广告曝光 / 点击", value: `${data.adsToday.impressions} / ${data.adsToday.clicks}`, href: "/admin/ads?tab=report", source: "ad_events · 今日" },
    { label: "今日广告 CTR", value: ctr ?? "暂无数据", href: "/admin/ads?tab=report", source: "有效点击 ÷ 有效曝光 · 曝光为 0 时暂无数据" },
    { label: "平台（总数 / 已上架）", value: `${data.platforms.total} / ${data.platforms.active}`, href: "/admin/platforms", source: "D1 platforms · 实时" },
    { label: "待审趣站", value: String(data.funSitesPending), href: "/admin/sites?tab=fun", source: "D1 fun_sites · 待审核", alert: data.funSitesPending > 0 },
    { label: "近 7 天新增用户", value: String(data.usersNew7d ?? 0), href: "/admin/users", source: "users · created_at 近 7 天" },
    { label: "社区帖子总数", value: String(data.postsTotal ?? 0), href: "/admin/community", source: "community_posts · 未删除" },
    { label: "异常告警（降级链 / 有效封禁）", value: `${data.alerts?.chainsDegraded ?? 0} / ${data.alerts?.bansActive ?? 0}`, href: "/admin/chains", source: "browser_chains 非 active 数 / user_bans 有效数", alert: (data.alerts?.chainsDegraded ?? 0) > 0 },
  ];
  const cards = range === "today" ? todayCards : weekCards;
  const maxChain = Math.max(...data.chainQueriesByChain7d.map((c) => c.n), 1);

  const quickActions = [
    { label: "新增平台", href: "/admin/platforms", desc: "CEX / DEX / Casino" },
    { label: "内容编辑", href: "/admin/content", desc: "文案 / 导航 / 排布" },
    { label: "趣社区审核", href: "/admin/community", desc: "待审帖与举报" },
    { label: "弹窗广告", href: "/admin/popup", desc: "一条广告两个位置" },
    { label: "点击榜单", href: "/admin/leaderboard", desc: "榜单配置" },
    { label: "新增广告位", href: "/admin/ads?tab=slots", desc: "广告位管理" },
    { label: "新增趣站", href: "/admin/sites?tab=fun", desc: "投稿后待审核" },
    { label: "新增文章", href: "/admin/articles/new", desc: "文章 CMS" },
    { label: "社区链接配置", href: "/admin/communities", desc: "八大社区入口" },
    { label: "查看审计日志", href: "/admin/audit", desc: "全部写操作记录" },
  ];

  return (
    <div>
      <PageHead
        title="总览"
        intro="以下全部为 D1 真实计数；没有数据时显示 0，不编造收入与转化。点击 KPI 卡片可下钻到对应模块。"
        source="D1 · /api/admin/dashboard"
        actions={
          <div className="flex gap-1 rounded-xl border border-white/10 bg-[#0d1428] p-1" role="tablist" aria-label="时间范围">
            {([["today", "今日"], ["7d", "近 7 天"], ["30d", "近 30 天"]] as const).map(([v, label]) => (
              <button
                key={v}
                role="tab"
                aria-selected={range === v}
                onClick={() => setRange(v)}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-all ${
                  range === v ? "bg-[#7C5CFF] text-white shadow-[0_4px_16px_rgba(124,92,255,0.4)]" : "text-zinc-400 hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        }
      />
      <Err text={err} />

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <Link key={card.label} href={card.href}>
            <Card hover className="group p-5">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm text-zinc-400">{card.label}</p>
                {card.alert ? <StatusPill text="待处理" tone="amber" /> : null}
              </div>
              <p className="mt-2 text-3xl font-bold tracking-tight text-white">{card.value}</p>
              <p className="mt-2 flex items-center justify-between text-xs text-zinc-500">
                <span>{card.source}</span>
                <span className="text-[#7cc4ff] transition-transform group-hover:translate-x-0.5">进入 →</span>
              </p>
            </Card>
          </Link>
        ))}
      </div>
      <p className="mt-3 text-xs text-zinc-500">
        趋势序列来自 D1 真实按天聚合（{data.trend ? `${data.trend.days[0]} 至 ${data.trend.days[data.trend.days.length - 1]}` : "—"}）；无数据的天补 0，不展示无来源的数字。
      </p>

      {data.trend ? (
        <Card className="mt-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-white">趋势图（{data.range === "30d" ? "近 30 天" : "近 7 天"}，按天）</h3>
              <p className="mt-0.5 text-xs text-zinc-500">来源：platform_clicks / community_posts / users / ad_events / affiliate_events · D1 按天聚合</p>
            </div>
            <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 p-1">
              {(["clicks", "posts", "users", "adImpressions", "affiliateClicks"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setMetric(m)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${metric === m ? "bg-[#7C5CFF] text-white" : "text-zinc-400 hover:text-white"}`}
                >
                  {m === "clicks" ? "平台点击" : m === "posts" ? "社区发帖" : m === "users" ? "新增用户" : m === "adImpressions" ? "广告曝光" : "Affiliate 点击"}
                </button>
              ))}
            </div>
            <div className="flex gap-1 rounded-xl border border-white/10 p-1" role="tablist" aria-label="图表类型">
              {(["bars", "line"] as const).map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={trendChart === t}
                  onClick={() => setTrendChart(t)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${trendChart === t ? "bg-[#7C5CFF] text-white" : "text-zinc-400 hover:text-white"}`}
                >
                  {t === "bars" ? "柱状图" : "折线图"}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4">
            {trendChart === "line" ? (
              <LineChart
                series={[{ label: metric === "clicks" ? "平台点击" : metric === "posts" ? "社区发帖" : metric === "users" ? "新增用户" : metric === "adImpressions" ? "广告曝光" : "Affiliate 点击", values: data.trend[metric], color: "#7C5CFF" }]}
                labels={data.trend.days}
                height={160}
              />
            ) : (
              <>
                <SparkBars values={data.trend[metric]} labels={data.trend.days} height={96} />
                <div className="mt-2 flex justify-between text-xs text-zinc-500">
                  <span>{data.trend.days[0]}</span>
                  <span>合计 {data.trend[metric].reduce((a, b) => a + b, 0)} · 峰值 {Math.max(...data.trend[metric], 0)}</span>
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
          <h3 className="font-semibold text-white">近 7 天链查询（按链）</h3>
          <p className="mt-0.5 text-xs text-zinc-500">来源：browser_query_logs · 近 7 天 · 共 {data.chainQueries7d} 次</p>
          {data.chainQueriesByChain7d.length > 0 ? (
            <>
              <div className="mt-4">
                <DonutChart
                  data={data.chainQueriesByChain7d.map((c) => ({ label: c.chain.toUpperCase(), value: c.n }))}
                  size={180}
                  thickness={26}
                  centerLabel="链查询"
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
                    <span className="w-12 shrink-0 text-right text-zinc-400">{c.n} 次</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <EmptyState title="暂无数据" desc="近 7 天没有链查询记录。" />
          )}
        </Card>

        {/* 待办审核 + 快捷操作 */}
        <Card className="p-5">
          <h3 className="font-semibold text-white">待办审核与快捷操作</h3>
          <div className="mt-4 flex items-center justify-between rounded-xl border border-white/10 bg-[#050914] px-4 py-3">
            <div>
              <p className="text-sm text-zinc-200">待审趣站投稿</p>
              <p className="text-xs text-zinc-500">来源：D1 fun_sites（status=pending）</p>
            </div>
            <Link href="/admin/sites?tab=fun" className="flex items-center gap-2">
              <span className={`text-2xl font-bold ${data.funSitesPending > 0 ? "text-[#e8b64c]" : "text-white"}`}>
                {data.funSitesPending}
              </span>
              <span className="rounded-xl bg-[#7C5CFF] px-3 py-1.5 text-sm font-medium text-white">去审核 →</span>
            </Link>
          </div>
          <div className="mt-3 flex items-center justify-between rounded-xl border border-white/10 bg-[#050914] px-4 py-3">
            <div>
              <p className="text-sm text-zinc-200">待审社区帖 / 未处理举报</p>
              <p className="text-xs text-zinc-500">来源：community_posts（pending）/ community_reports（open）</p>
            </div>
            <Link href="/admin/community" className="flex items-center gap-2">
              <span className={`text-2xl font-bold ${(data.pending?.communityPosts ?? 0) + (data.pending?.reportsOpen ?? 0) > 0 ? "text-[#e8b64c]" : "text-white"}`}>
                {(data.pending?.communityPosts ?? 0) + (data.pending?.reportsOpen ?? 0)}
              </span>
              <span className="rounded-xl bg-[#7C5CFF] px-3 py-1.5 text-sm font-medium text-white">去处理 →</span>
            </Link>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {quickActions.map((a) => (
              <Link
                key={a.label}
                href={a.href}
                className="rounded-xl border border-white/10 bg-[#050914] px-3 py-2.5 transition-all hover:border-[#7C5CFF]/50 hover:bg-[#7C5CFF]/10"
              >
                <span className="block text-sm font-medium text-zinc-100">{a.label}</span>
                <span className="block text-xs text-zinc-500">{a.desc}</span>
              </Link>
            ))}
          </div>
          <p className="mt-4 text-xs text-zinc-500">
            异常告警：当前无独立告警数据源；链查询失败与广告异常请查看
            <Link href="/admin/chains" className="text-[#7cc4ff] hover:underline"> 区块链 API 日志 </Link>
            与
            <Link href="/admin/audit" className="text-[#7cc4ff] hover:underline"> 审计日志</Link>。
            本页不展示无来源的告警数字。
          </p>
        </Card>
      </div>

      <Section
        title="最新审计日志（10 条）"
        desc="来源：D1 audit_logs · 按时间倒序"
        actions={
          <Link href="/admin/audit" className="text-sm text-[#7cc4ff] hover:underline">
            查看全部审计日志 →
          </Link>
        }
      >
        {data.auditRecent.length === 0 ? (
          <EmptyState title="暂无审计记录" desc="还没有写操作被记录。" />
        ) : (
          <Table
            headers={["时间", "操作人", "动作", "对象"]}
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
