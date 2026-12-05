"use client";

/**
 * JB8.ai — 点击榜单组件（B 组，V3.7 §4.3）。
 * 前 10 名、时间范围切换（今日/本周/本月）、点击行跳转到平台详情页、
 * 数字滚动、排名变化滑动；H5 收起为折叠块。无数据时显示空状态，绝不编造。
 *
 * 本地化（A 组，V3.8 修复）：标题、范围选项、收起/展开、加载/空状态、
 * 升降位 aria 与底部说明全部由服务端页以 `strings` 传入
 * （locales/*.json 的 `leaderboard` 组），不再写死中文；未传时用英文兜底。
 * 视觉样式与统计逻辑不动。
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import type { LeaderboardItem, LeaderboardRange } from "@/lib/leaderboard";
import {
  LEADERBOARD_MIN_CLICKS_TO_SHOW,
  LEADERBOARD_SMALL_SAMPLE_MAX,
  isLeaderboardClickVisible,
} from "@/lib/leaderboard";
import { fmt, type LeaderboardStrings } from "@/lib/apps-strings";

const DEFAULT_STRINGS: LeaderboardStrings = {
  title: "Click Leaderboard",
  rangeToday: "Today",
  rangeWeek: "This week",
  rangeMonth: "This month",
  rangeAria: "Time range",
  collapse: "Collapse",
  expand: "Expand",
  loading: "Loading…",
  noData: "No data yet",
  note: "Ranked by deduplicated clicks (1 per visitor per platform per day). Default range: {range}.",
  rankUp: "Up {count}",
  rankDown: "Down {count}",
  smallSample: "Sample too small to show",
  smallSampleNote: "Click sample is still small — numbers are for reference only.",
};

function AnimatedNumber({ value, locale }: { value: number; locale: string }) {
  const [shown, setShown] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    if (from === value) return;
    const start = performance.now();
    const dur = 400;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      setShown(Math.round(from + (value - from) * p));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span>{shown.toLocaleString(locale)}</span>;
}

async function trackCardClick(slug: string) {
  try {
    await fetch("/api/track/click", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, type: "card" }),
      keepalive: true,
    });
  } catch {
    // 统计失败不阻塞跳转。
  }
}

export default function Leaderboard({
  locale,
  initialItems,
  initialRange,
  defaultRange,
  strings = DEFAULT_STRINGS,
  /**
   * 最小展示样本（P1 A-3；2026-12-02 CTO 决定 A：10 → 3）：某范围点击 < 该值时
   * 隐藏数字、只显示排名；默认 LEADERBOARD_MIN_CLICKS_TO_SHOW（3）。后台暂无
   * 配置项，先写死常量（见 lib/leaderboard.ts）；服务端页未传时即用默认值。
   */
  minClicksToShow = LEADERBOARD_MIN_CLICKS_TO_SHOW,
}: {
  locale: string;
  initialItems: LeaderboardItem[];
  initialRange: LeaderboardRange;
  defaultRange: LeaderboardRange;
  strings?: LeaderboardStrings;
  minClicksToShow?: number;
}) {
  const RANGE_LABEL: Record<LeaderboardRange, string> = {
    today: strings.rangeToday,
    week: strings.rangeWeek,
    month: strings.rangeMonth,
  };
  const [range, setRange] = useState<LeaderboardRange>(initialRange);
  const [items, setItems] = useState<LeaderboardItem[]>(initialItems);
  const [prevRanks, setPrevRanks] = useState<Map<string, number>>(
    () => new Map(initialItems.map((it, i) => [it.slug, i + 1])),
  );
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    if (range === initialRange) return;
    const cancelled = { current: false };
    fetch(`/api/leaderboard?range=${range}`)
      .then((r) => r.json())
      .then((json: { ok?: boolean; items?: LeaderboardItem[] }) => {
        if (cancelled.current || !json.ok || !Array.isArray(json.items)) return;
        setPrevRanks(new Map(items.map((it, i) => [it.slug, i + 1])));
        setItems(json.items);
      })
      .catch(() => {
        // 榜单刷新失败保留上次数据，不清空、不编造。
      })
      .finally(() => {
        if (!cancelled.current) setLoading(false);
      });
    return () => {
      cancelled.current = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range]);

  function changeRange(r: LeaderboardRange) {
    if (r === range) return;
    setLoading(true);
    setRange(r);
  }

  // CTO 决定 B：样本尚小时在榜单下方显示可见说明（不是只放 aria-label）；
  // 最大点击达到 LEADERBOARD_SMALL_SAMPLE_MAX（10）后说明自动消失。
  const maxClicks = items.reduce((m, it) => Math.max(m, it.clicks), 0);
  const showSmallSampleNote = items.length > 0 && maxClicks < LEADERBOARD_SMALL_SAMPLE_MAX;

  return (
    <section aria-label={strings.title} className="card">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-100">
          {strings.title} <span className="text-xs font-normal text-slate-400">Top 10</span>
        </h2>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="btn-ghost px-3 py-1 text-xs lg:hidden"
        >
          {open ? strings.collapse : strings.expand}
        </button>
      </div>

      <div className={open ? "" : "max-lg:hidden"}>
        <div className="mt-3 flex gap-1" role="tablist" aria-label={strings.rangeAria}>
          {(["today", "week", "month"] as const).map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={range === r}
              onClick={() => changeRange(r)}
              className={
                range === r
                  ? "rounded-full bg-violet-500/90 px-3 py-1 text-xs font-semibold text-white"
                  : "rounded-full border border-white/15 px-3 py-1 text-xs text-slate-300 hover:border-white/30"
              }
            >
              {RANGE_LABEL[r]}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="mt-4 text-sm text-slate-400">{strings.loading}</p>
        ) : items.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">{strings.noData}</p>
        ) : (
          <ol className="mt-3 flex flex-col">
            {items.map((it, i) => {
              const rank = i + 1;
              const prev = prevRanks.get(it.slug);
              const delta = prev === undefined ? null : prev - rank;
              return (
                <li
                  key={it.slug}
                  className="rank-row border-b border-white/5 transition-transform duration-300 last:border-0 motion-reduce:transition-none"
                  style={{ "--row-index": i } as CSSProperties}
                >
                  <Link
                    href={`/${locale}/platform/${it.slug}`}
                    onClick={() => void trackCardClick(it.slug)}
                    className="flex items-center gap-3 py-2.5 hover:opacity-90"
                  >
                    <span
                      className={
                        rank <= 3
                          ? "w-6 shrink-0 text-center text-sm font-bold text-amber-400"
                          : "w-6 shrink-0 text-center text-sm font-semibold text-slate-400"
                      }
                    >
                      {rank}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-100">
                      {it.name}
                    </span>
                    {delta !== null && delta !== 0 ? (
                      <span
                        aria-label={
                          delta > 0
                            ? fmt(strings.rankUp, { count: delta })
                            : fmt(strings.rankDown, { count: -delta })
                        }
                        className={delta > 0 ? "text-xs text-emerald-400" : "text-xs text-rose-400"}
                      >
                        {delta > 0 ? `▲${delta}` : `▼${-delta}`}
                      </span>
                    ) : null}
                    {/* P1 A-3（阈值 3）：小样本不显示误导性小数字（点击 1–2 等），只显示排名；
                        数字位用 "–" 占位并以 smallSample 作 aria-label。 */}
                    {isLeaderboardClickVisible(it.clicks, minClicksToShow) ? (
                      <span className="shrink-0 text-sm tabular-nums text-slate-300">
                        <AnimatedNumber value={it.clicks} locale={locale} />
                      </span>
                    ) : (
                      <span
                        className="shrink-0 text-sm text-slate-600"
                        aria-label={strings.smallSample}
                        title={strings.smallSample}
                      >
                        –
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
        <p className="mt-3 text-xs text-slate-400">
          {fmt(strings.note, { range: RANGE_LABEL[defaultRange] })}
        </p>
        {showSmallSampleNote ? (
          <p className="mt-1 text-xs text-slate-500">{strings.smallSampleNote}</p>
        ) : null}
      </div>
    </section>
  );
}
