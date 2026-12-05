/**
 * 太阳系多链星轨 — 首页区块容器（PC / H5 自适应）。
 *
 * PC（≥1024px）：容器高 560–680px，左/中为 3D 星轨舞台，右侧为极简
 * 紫色玻璃支持链快捷列表（选中后该列变为链信息看板）。
 * H5（≤768px）：上半区自适应正方形/4:3 舞台 340–420px，下半区横向
 * 可滑动胶囊快捷栏（选中后看板在舞台下方展开）；严禁卡片遮挡星轨、
 * 节点/文字重叠、横向溢出。
 *
 * 设计标准（用户 2026-12-03 置顶：高级金融观测台）：克制、精致、
 * 高级——深黑底 + 精致金/紫点缀、精确排版、数据密集但干净。
 */
"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import {
  SOLAR_CHAINS,
  fetchChainList,
  type SolarChainListItem,
  type SolarScaleMode,
} from "@/lib/solar-system";
import ChainDashboard from "./solar-system/ChainDashboard";

const SolarSystemStage = dynamic(() => import("./solar-system/SolarSystemStage"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-white/[0.03]" />,
});

const ROLE_LABEL: Record<string, string> = {
  sun: "SUN",
  planet: "PLANET",
  moon: "MOON",
  asteroid: "BELT",
  kuiper: "KUIPER",
  comet: "COMET",
};

export default function SolarSystemSection({ locale, dict }: { locale: string; dict: Record<string, unknown> }) {
  void locale;
  const ss = (dict.solarSystem ?? {}) as Record<string, string>;
  const t = (key: string, fallback: string) => ss[key] ?? fallback;
  const [chains, setChains] = useState<SolarChainListItem[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scaleMode, setScaleMode] = useState<SolarScaleMode>("compressed");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    void fetchChainList().then((list) => {
      if (!cancelled) setChains(list.length > 0 ? list : SOLAR_CHAINS.map((c) => ({ ...c, status: "active" as const })));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !chains) return chains ?? [];
    return chains.filter(
      (c) => c.name.toLowerCase().includes(q) || c.ticker.toLowerCase().includes(q) || c.id.includes(q),
    );
  }, [chains, query]);

  const selected = chains?.find((c) => c.id === selectedId) ?? null;

  const pickFirst = () => {
    if (filtered.length > 0) setSelectedId(filtered[0].id);
  };

  return (
    <section className="mt-12" aria-label={t("title", "Supported Chains")}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
            {t("title", "Supported Chains")}
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-white/50">{t("subtitle", "")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex overflow-hidden rounded-full border border-white/10" role="group" aria-label="scale">
            <button
              type="button"
              onClick={() => setScaleMode("compressed")}
              className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                scaleMode === "compressed" ? "bg-violet-500/20 text-white" : "text-white/55 hover:text-white"
              }`}
            >
              {t("scaleVisual", "Visual scale")}
            </button>
            <button
              type="button"
              onClick={() => setScaleMode("real")}
              className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                scaleMode === "real" ? "bg-violet-500/20 text-white" : "text-white/55 hover:text-white"
              }`}
            >
              {t("scaleReal", "True scale")}
            </button>
          </div>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") pickFirst();
            }}
            placeholder={t("searchPlaceholder", "Search chain / token")}
            aria-label={t("searchPlaceholder", "Search chain / token")}
            className="w-44 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none sm:w-52"
          />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* 3D 星轨舞台 */}
        <div className="relative h-[340px] overflow-hidden rounded-2xl border border-white/10 bg-[#04030B] sm:h-[420px] lg:h-[600px] xl:h-[640px]">
          {chains ? (
            <SolarSystemStage
              chains={chains}
              selectedId={selectedId}
              onSelect={setSelectedId}
              scaleMode={scaleMode}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3">
              <div className="h-16 w-16 animate-pulse rounded-full bg-amber-400/20" />
              <div className="text-xs text-white/40">{t("loading", "Loading orbit…")}</div>
            </div>
          )}
          <div className="pointer-events-none absolute bottom-3 left-4 text-[11px] tracking-wide text-white/35">
            {chains ? `${chains.length} CHAINS · DRAG TO ROTATE · SCROLL TO ZOOM` : ""}
          </div>
        </div>

        {/* 右列：看板 / 快捷列表（H5 为横向胶囊栏 + 下方看板） */}
        <div className="min-w-0">
          {selected && chains ? (
            <ChainDashboard
              key={selected.id}
              chain={selected}
              chains={chains}
              dict={ss}
              onBack={() => setSelectedId(null)}
              onSwitch={setSelectedId}
            />
          ) : (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 backdrop-blur">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-xs font-semibold tracking-[0.14em] text-white/60">
                  {t("title", "Supported Chains")}
                </span>
                <span className="font-mono text-[11px] text-white/40">{chains ? chains.length : "—"}</span>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] lg:max-h-[560px] lg:flex-col lg:overflow-x-visible lg:overflow-y-auto lg:pb-0 [&::-webkit-scrollbar]:hidden">
                {filtered.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`flex shrink-0 items-center gap-2 rounded-full border px-2.5 py-1.5 text-left transition-colors lg:rounded-xl lg:px-3 lg:py-2 ${
                      selectedId === c.id
                        ? "border-violet-400/60 bg-violet-500/15"
                        : "border-white/10 bg-white/[0.02] hover:border-white/25"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.logoUrl} alt="" width={22} height={22} loading="lazy" className="h-[22px] w-[22px] shrink-0 rounded-full" />
                    <span className="hidden font-mono text-xs font-semibold text-white sm:inline lg:text-[13px]">
                      {c.ticker}
                    </span>
                    <span className="hidden truncate text-xs text-white/55 lg:inline">{c.name}</span>
                    <span className="ml-auto hidden rounded border border-white/10 px-1.5 py-0.5 text-[9px] tracking-wider text-white/40 lg:inline">
                      {ROLE_LABEL[c.role] ?? c.role.toUpperCase()}
                    </span>
                  </button>
                ))}
                {filtered.length === 0 && (
                  <div className="px-2 py-3 text-xs text-white/40">{t("noData", "No data yet")}</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
