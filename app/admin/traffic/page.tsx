"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../client";
import { Card, EmptyState, ErrorState, PageHead, Section, SkeletonCards, SparkBars, Table, Tabs } from "../ui";
import { DonutChart, LineChart } from "../charts";
import type { TrafficStats } from "@/lib/traffic";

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

const DEVICE_LABELS: Record<string, string> = { desktop: "桌面", mobile: "手机", tablet: "平板" };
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

/** 分布榜：label + CSS 条形 + PV（无数据时“暂无数据”）；可选配环形图（占比）。 */
function DistList({
  title,
  desc,
  rows,
  labelFor,
  donut,
}: {
  title: string;
  desc: string;
  rows: Array<{ value: string; pv: number; uv: number }>;
  labelFor: (value: string) => string;
  donut?: boolean;
}) {
  const max = Math.max(...rows.map((r) => r.pv), 1);
  return (
    <Card className="p-5">
      <h3 className="font-semibold text-white">{title}</h3>
      <p className="mt-0.5 text-xs text-zinc-500">{desc}</p>
      {rows.length === 0 ? (
        <EmptyState title="暂无数据" desc="当前日期范围内没有记录。" />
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

const EVENT_TYPE_LABELS: Record<string, string> = {
  search: "搜索",
  filter: "筛选",
  reward_expand: "优惠展开",
  outbound_click: "外链点击",
};

export default function AdminTrafficPage() {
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
      setErr(e instanceof Error ? e.message : "流量统计加载失败");
    } finally {
      setLoading(false);
    }
  }, [range, dates.from, dates.to]);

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
        <PageHead title="流量统计" intro="页面浏览（PV）、访客（UV）与会话数：全部来自真实上报事件，无数据即为 0。" source="D1 traffic_events · /api/admin/traffic" />
        <div className="mt-6">
          <SkeletonCards count={4} />
        </div>
      </div>
    );
  }
  if (!data) return <ErrorState text={err || "流量统计加载失败"} onRetry={load} />;

  const kpis = [
    { label: "今日 PV", value: String(data.today.pv), source: "traffic_events · 今日（UTC 日期）" },
    { label: "今日 UV", value: String(data.today.uv), source: "traffic_events · 今日去重视访客" },
    { label: "区间 PV", value: String(data.summary.pv), source: `traffic_events · ${data.from} 至 ${data.to}` },
    { label: "区间 UV", value: String(data.summary.uv), source: "区间内去重视访客（跨日不重复计）" },
    { label: "区间会话数", value: String(data.summary.sessions), source: "区间内去重 session_id" },
  ];

  // 互动事件（P2-4）：按类型计数 + 最近 20 条明细；旧库未应用 migration-046
  // 时接口返回空数组，页面显示“暂无数据”，不崩。
  const eventCounts = (data.events ?? []).reduce<Record<string, number>>((acc, e) => {
    acc[e.type] = e.count;
    return acc;
  }, {});
  const eventKpis = (["search", "filter", "reward_expand", "outbound_click"] as const).map((t) => ({
    label: `${EVENT_TYPE_LABELS[t]}事件`,
    value: String(eventCounts[t] ?? 0),
    source:
      t === "search"
        ? "搜索提交（查询词 + 结果数）"
        : t === "filter"
          ? "分类 / 筛选条件变更"
          : t === "reward_expand"
            ? "优惠展开（平台 slug + 奖励标识）"
            : "外链点击（只记目标域名）",
  }));
  const recentEvents = data.recentEvents ?? [];

  return (
    <div>
      <PageHead
        title="流量统计"
        intro="页面浏览（PV）、访客（UV）与会话数：全部来自真实上报事件，无数据即为 0，不编造。"
        source={`D1 traffic_events · ${data.from} 至 ${data.to} · /api/admin/traffic`}
        actions={
          <a
            href={exportUrl}
            download
            className="inline-flex items-center rounded-xl bg-[#7C5CFF] px-3.5 py-2 text-sm font-medium text-white transition-all hover:brightness-110"
          >
            导出 CSV
          </a>
        }
      />
      {err ? <p className="mt-3 text-sm text-red-300">{err}</p> : null}

      <div className="mt-6">
        <Tabs<Range>
          tabs={[
            { value: "7d", label: "近 7 天" },
            { value: "30d", label: "近 30 天" },
            { value: "90d", label: "近 90 天" },
            { value: "custom", label: "自定义" },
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
            从{" "}
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#050914] px-3 py-2 text-sm text-zinc-100 outline-none focus:border-[#7C5CFF]"
            />
          </label>
          <label>
            到{" "}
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
            查询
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
            <h3 className="font-semibold text-white">按日趋势（PV）</h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              来源：traffic_events 按日聚合 · {data.from} 至 {data.to} · 无数据的天补 0
            </p>
          </div>
          <div className="flex gap-1 rounded-xl border border-white/10 p-1" role="tablist" aria-label="图表类型">
            {(["bars", "line"] as const).map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={dailyChart === t}
                onClick={() => setDailyChart(t)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${dailyChart === t ? "bg-[#7C5CFF] text-white" : "text-zinc-400 hover:text-white"}`}
              >
                {t === "bars" ? "柱状图" : "折线图"}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-4">
          {dailyChart === "line" ? (
            <LineChart
              series={[
                { label: "PV", values: data.daily.map((d) => d.pv), color: "#7C5CFF" },
                { label: "UV", values: data.daily.map((d) => d.uv), color: "#7cc4ff" },
                { label: "会话数", values: data.daily.map((d) => d.sessions), color: "#e8b64c" },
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
                  合计 {data.summary.pv} PV · 峰值 {Math.max(...data.daily.map((d) => d.pv), 0)}
                </span>
                <span>{data.daily[data.daily.length - 1]?.date ?? "—"}</span>
              </div>
            </>
          )}
        </div>
      </Card>

      <Section
        title="按日明细"
        desc="日期、PV、UV、会话数（UV / 会话数按日去重；区间汇总见上方 KPI）"
      >
        <Table
          headers={["日期", "PV", "UV", "会话数"]}
          rows={data.daily.map((d) => [d.date, String(d.pv), String(d.uv), String(d.sessions)])}
          empty={<EmptyState title="暂无数据" desc="当前日期范围内没有浏览记录。" />}
        />
      </Section>

      <Section title="热门页面 Top 榜" desc="按 PV 排序，前 20 名">
        {data.topPages.length === 0 ? (
          <EmptyState title="暂无数据" desc="当前日期范围内没有浏览记录。" />
        ) : (
          <Table
            headers={["页面", "PV", "UV"]}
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
        title="互动事件"
        desc="搜索、筛选、优惠展开、外链点击（P2-4，traffic_events event_type 区分；同一会话同一事件明细一天只计一次）"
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
            <EmptyState title="暂无互动事件" desc="当前日期范围内没有搜索、筛选、优惠展开或外链点击记录。" />
          ) : (
            <Table
              headers={["时间（UTC）", "类型", "页面", "明细"]}
              rows={recentEvents.map((r) => [
                <span key="t" className="font-mono text-[13px] text-zinc-300">
                  {r.createdAt}
                </span>,
                EVENT_TYPE_LABELS[r.type] ?? r.type,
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
          title="来源榜"
          desc="referrer host 分布；直接访问（无来源）记为“直接访问”"
          rows={data.referrers}
          labelFor={(v) => (v === "" ? "直接访问" : v)}
        />
        <DistList
          title="设备分布"
          desc="UA 解析：桌面 / 手机 / 平板"
          rows={data.devices}
          labelFor={(v) => DEVICE_LABELS[v] ?? (v === "" ? "未知" : v)}
          donut
        />
        <DistList
          title="浏览器分布"
          desc="UA 解析：Chrome / Safari / Firefox / Edge / 其他"
          rows={data.browsers}
          labelFor={(v) => (v === "" ? "未知" : v)}
        />
        <DistList
          title="国家分布"
          desc="cf-ipcountry（大写 2 字母国家码）"
          rows={data.countries}
          labelFor={(v) => (v === "" ? "未知" : v)}
        />
        <DistList
          title="语言分布"
          desc="path 第一段语言（9 语言之一；非语言路径记为“未识别”）"
          rows={data.locales}
          labelFor={(v) => (v === "" ? "未识别" : (LOCALE_LABELS[v] ?? v))}
          donut
        />
        <Card className="p-5">
          <h3 className="font-semibold text-white">口径说明</h3>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-zinc-400">
            <li>PV：同一会话同一页一天只计一次（session + 日期 + path 去重）。</li>
            <li>UV：按日加盐的访客哈希去重（SHA-256(ip + UA + 日期)，跨日不可追踪）。</li>
            <li>会话数：去重 session_id；session 存于浏览器 sessionStorage，关标签页即丢。</li>
            <li>互动事件：搜索、筛选、优惠展开、外链点击按 session + 日期 + 事件明细去重（一天只计一次），不计入 PV。</li>
            <li>外链点击只记目标域名，不记路径与查询参数；搜索词截断 100 字符；不存密码、Token、完整 Affiliate 链接参数。</li>
            <li>DNT=1 的请求与机器人 UA 不入库；后台 /admin/* 路由不计入统计。</li>
            <li>不存原始 IP / UA，不写 Cookie，不做指纹。</li>
          </ul>
        </Card>
      </div>
      <p className="mt-3 text-xs text-zinc-500">
        导出 CSV：按日汇总（date,pv,uv,sessions）+ Top 页面（path,pv,uv），UTF-8 编码，范围与当前筛选一致。
      </p>
    </div>
  );
}
