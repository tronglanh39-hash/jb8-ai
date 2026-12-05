/**
 * 地球仪国家面板（R7 + G9/G15）：section 内 React 面板，桌面端舞台内右侧、
 * H5 为 bottom sheet 变体（定位由 GlobeSection 的外层容器给，同一组件两种布局）。
 * 内容：线下场馆（globe_countries.offline_json，已 R6 核验）、线上监管
 * （online_text）、Web3 三组胶囊（evaluation_countries 实时算出）、社区区
 * （只取已发布帖；帖子无评分字段，显示点赞数）、发帖表单（已登录才可提交，
 * 未登录只显示登录提示按钮，禁止假提交；星级写进 body 首行，由调用方拼装）。
 * 无 localStorage、无 toast，一律 DOM 内渲染。
 */
"use client";

import { useState } from "react";
import type {
  CountryWeb3Groups,
  GlobeCommunityPost,
  GlobeCountryInfo,
  GlobePlatformRef,
} from "../GlobeSection";
import CountryFlag from "./CountryFlag";

export interface CountryPostInput {
  title: string;
  body: string;
  stars: number;
}

export interface CountryPanelProps {
  locale: string;
  country: GlobeCountryInfo;
  /** 该国 Web3 分组（服务端由 evaluation_countries 实时算出）；未到则为 null。 */
  web3: CountryWeb3Groups | null;
  /** 无档案国家用的通用文案（接线 lane 下发；fixture 兜底）。 */
  fallbackOffline: string;
  fallbackOnline: string;
  posts: GlobeCommunityPost[];
  postsLoading: boolean;
  postsError: string | null;
  /** 登录态：true 已登录 / false 未登录 / null 确认中。 */
  loggedIn: boolean | null;
  onClose: () => void;
  onSelectPlatform: (slug: string) => void;
  onSubmitPost: (input: CountryPostInput) => Promise<{ ok: boolean; message: string }>;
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
  posts,
  postsLoading,
  postsError,
  loggedIn,
  onClose,
  onSelectPlatform,
  onSubmitPost,
  t,
}: CountryPanelProps) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [stars, setStars] = useState(5);
  const [submitting, setSubmitting] = useState(false);
  const [formMessage, setFormMessage] = useState<string | null>(null);

  const isZh = locale === "zh-CN" || locale === "zh-TW";
  const displayName = isZh ? country.nameZh : country.nameEn;
  const offline = country.hasProfile && country.offline.length > 0 ? country.offline : [fallbackOffline];
  const online = country.hasProfile && country.onlineText ? country.onlineText : fallbackOnline;

  const submit = async () => {
    if (submitting) return;
    if (title.trim().length < 2 || body.trim().length === 0) {
      setFormMessage(t("postInvalid", "标题至少 2 字，正文不能为空。"));
      return;
    }
    setSubmitting(true);
    setFormMessage(null);
    const r = await onSubmitPost({ title: title.trim(), body: body.trim(), stars });
    setSubmitting(false);
    setFormMessage(r.message);
    if (r.ok) {
      setTitle("");
      setBody("");
      setStars(5);
    }
  };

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
          ✕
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

      <section>
        <h3 className="mb-2 text-xs font-semibold tracking-wider text-white/60">
          {t("communityPosts", "社区讨论")}
        </h3>
        {postsLoading ? (
          <div className="text-xs text-white/35">{t("loading", "加载中…")}</div>
        ) : postsError ? (
          <div className="text-xs text-white/35">{postsError}</div>
        ) : posts.length === 0 ? (
          <div className="text-xs text-white/35">{t("noPosts", "暂无该国家标签的帖子，来发第一条吧。")}</div>
        ) : (
          <ul className="flex flex-col gap-2">
            {posts.map((p) => (
              <li key={p.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                <a
                  href={`/${locale}/community/posts/${p.id}`}
                  className="block truncate text-[13px] text-white/85 hover:text-white"
                >
                  {p.title}
                </a>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-white/40">
                  <span className="truncate">{p.authorLabel}</span>
                  <span aria-label={t("likes", "点赞数")}>♥ {p.likesCount}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-xs font-semibold tracking-wider text-white/60">
          {t("postReview", "发表评价")}
        </h3>
        {loggedIn === null ? (
          <div className="text-xs text-white/35">{t("checkingLogin", "登录状态确认中…")}</div>
        ) : loggedIn === false ? (
          <a
            href={`/${locale}/login`}
            className="block rounded-xl border border-violet-400/50 bg-violet-500/15 px-3 py-2.5 text-center text-[13px] font-medium text-white hover:bg-violet-500/25"
          >
            {t("loginToPost", "登录后发表评价")}
          </a>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1" role="radiogroup" aria-label={t("yourRating", "你的评分")}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={stars === n}
                  aria-label={`${n} / 5`}
                  onClick={() => setStars(n)}
                  className={`h-7 w-7 rounded-md border text-sm leading-7 transition-colors ${
                    stars >= n
                      ? "border-amber-400/60 bg-amber-400/15 text-amber-300"
                      : "border-white/10 text-white/35 hover:text-white/60"
                  }`}
                >
                  ★
                </button>
              ))}
              <span className="ml-1 text-xs text-white/45">{stars} / 5</span>
            </div>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("postTitlePh", "标题（2–120 字）")}
              maxLength={120}
              className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-[13px] text-white placeholder:text-white/30 focus:border-violet-400/60 focus:outline-none"
            />
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={t("postBodyPh", "写下你对这个国家场馆 / 监管 / 平台的评价…")}
              rows={3}
              maxLength={10000}
              className="w-full resize-y rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-[13px] text-white placeholder:text-white/30 focus:border-violet-400/60 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void submit()}
              disabled={submitting}
              className="rounded-lg bg-violet-500/80 px-3 py-2 text-[13px] font-medium text-white transition-colors hover:bg-violet-500 disabled:opacity-50"
            >
              {submitting ? t("posting", "发布中…") : t("postSubmit", "发布评价")}
            </button>
            {formMessage ? <div className="text-xs text-white/55">{formMessage}</div> : null}
          </div>
        )}
      </section>
    </div>
  );
}
