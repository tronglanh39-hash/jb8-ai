/**
 * 地球仪国家面板（R7 + G9/G15）：section 内 React 面板，桌面端舞台内右侧、
 * H5 为 bottom sheet 变体（定位由 GlobeSection 的外层容器给，同一组件两种布局）。
 * 内容：线下场馆（globe_countries.offline_json，已 R6 核验）、线上监管
 * （online_text）、Web3 三组胶囊（evaluation_countries 实时算出）。
 * 无 localStorage、无 toast，一律 DOM 内渲染。
 */
"use client";

import type {
  CountryWeb3Groups,
  GlobeCountryInfo,
  GlobePlatformRef,
} from "../GlobeSection";
import CountryFlag from "./CountryFlag";

export interface CountryPanelProps {
  locale: string;
  country: GlobeCountryInfo;
  /** 该国 Web3 分组（服务端由 evaluation_countries 实时算出）；未到则为 null。 */
  web3: CountryWeb3Groups | null;
  /** 无档案国家用的通用文案（接线 lane 下发；fixture 兜底）。 */
  fallbackOffline: string;
  fallbackOnline: string;
  onClose: () => void;
  onSelectPlatform: (slug: string) => void;
  t: (key: string, fallback: string) => string;
}

function Capsule({
  platform,
  badge,
  onSelect,
}: {
  platform: GlobePlatformRef;
  badge?: string;
  onSelect: (slug: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(platform.slug)}
      className="flex min-w-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-2 text-left transition-colors hover:border-violet-400/60 hover:bg-violet-500/15"
      title={platform.name}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={platform.logoUrl}
        alt=""
        width={18}
        height={18}
        loading="lazy"
        className="h-[18px] w-[18px] shrink-0 rounded-full bg-white/10 object-contain"
      />
      <span className="truncate text-xs text-white/85">{platform.name}</span>
      {badge ? (
        <span className="shrink-0 rounded-full border border-amber-400/40 px-1 text-[10px] leading-4 text-amber-300">
          {badge}
        </span>
      ) : null}
    </button>
  );
}

function GroupBlock({
  label,
  items,
  badge,
  emptyText,
  onSelect,
}: {
  label: string;
  items: GlobePlatformRef[];
  badge?: string;
  emptyText: string;
  onSelect: (slug: string) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 text-[11px] font-semibold tracking-wider text-white/45">{label}</div>
      {items.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {items.map((p) => (
            <Capsule key={p.slug} platform={p} badge={badge} onSelect={onSelect} />
          ))}
        </div>
      ) : (
        <div className="text-xs text-white/35">{emptyText}</div>
      )}
    </div>
  );
}

export default function CountryPanel({
  locale,
  country,
  web3,
  fallbackOffline,
  fallbackOnline,
  onClose,
  onSelectPlatform,
  t,
}: CountryPanelProps) {
  const isZh = locale === "zh-CN" || locale === "zh-TW";
  const displayName = isZh ? country.nameZh : country.nameEn;
  const offline = country.hasProfile && country.offline.length > 0 ? country.offline : [fallbackOffline];
  const online = country.hasProfile && country.onlineText ? country.onlineText : fallbackOnline;

  return (
    <div className="flex flex-col gap-4 p-4 text-white">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <CountryFlag iso2={country.iso2} size={28} />
          <div className="min-w-0">
            <div className="truncate text-base font-semibold leading-tight">{displayName}</div>
            <div className="text-[11px] tracking-wider text-white/40">
              {country.nameEn} · {country.iso2}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("close", "关闭")}
          className="shrink-0 rounded-full border border-white/10 px-2 py-1 text-xs text-white/60 hover:border-white/30 hover:text-white"
        >
          {<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>}
        </button>
      </div>

      <section>
        <h3 className="mb-1.5 text-xs font-semibold tracking-wider text-white/60">
          {t("offlineVenues", "线下场馆")}
        </h3>
        <ul className="list-disc space-y-1 pl-4 text-[13px] leading-relaxed text-white/80">
          {offline.map((v, i) => (
            <li key={`${i}-${v}`}>{v}</li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="mb-1.5 text-xs font-semibold tracking-wider text-white/60">
          {t("onlineRegulation", "线上监管")}
        </h3>
        <p className="text-[13px] leading-relaxed text-white/80">{online}</p>
      </section>

      <section>
        <h3 className="mb-2 text-xs font-semibold tracking-wider text-white/60">
          {t("web3Availability", "Web3 可用性")}
        </h3>
        {web3 ? (
          <div className="flex flex-col gap-3">
            <GroupBlock
              label={t("groupCasino", "加密赌场")}
              items={web3.supported.casino}
              emptyText={t("noneInGroup", "暂无")}
              onSelect={onSelectPlatform}
            />
            <GroupBlock
              label={t("groupCex", "交易所")}
              items={web3.supported.cex}
              emptyText={t("noneInGroup", "暂无")}
              onSelect={onSelectPlatform}
            />
            <GroupBlock
              label={t("groupDex", "DEX / 钱包")}
              items={web3.supported.dex}
              emptyText={t("noneInGroup", "暂无")}
              onSelect={onSelectPlatform}
            />
            <GroupBlock
              label={t("groupRestricted", "受限")}
              items={web3.restricted}
              badge={t("restrictedBadge", "受限")}
              emptyText={t("noneInGroup", "暂无")}
              onSelect={onSelectPlatform}
            />
            <GroupBlock
              label={t("groupUnconfirmed", "待确认")}
              items={web3.unconfirmed}
              badge={t("unconfirmedBadge", "待确认")}
              emptyText={t("noneInGroup", "暂无")}
              onSelect={onSelectPlatform}
            />
          </div>
        ) : (
          <div className="text-xs text-white/35">{t("web3Loading", "可用性数据加载中…")}</div>
        )}
      </section>
    </div>
  );
}
