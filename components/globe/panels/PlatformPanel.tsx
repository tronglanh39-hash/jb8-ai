/**
 * 地球仪卫星面板（G4/G14）：真实六维分 + 等级，读 lib/evaluation.ts 的
 * getPublishedDetail（一位小数 + reviewed_at 作“最后核验”日期），由服务端
 * 算好后经 props 下发，本组件不读 D1、不算分。D1 未接通或无分数时标注 DEMO，
 * 不编分数。描述用 D1 platform_translations 真实文案（R4），经 props 下发。
 * 分数与星级展示复用 RatingStars 与 components/evaluation/EvaluationBadge。
 * 评测子页按钮为真实路由跳转；胶囊分两路在调用方处理。
 */
"use client";

import EvaluationBadge from "@/components/evaluation/EvaluationBadge";
import { RatingStars } from "@/components/RatingStars";
import { scoreToStars } from "../starlink";
import type { GlobePlatformDetail } from "../GlobeSection";

export interface PlatformPanelProps {
  locale: string;
  platform: GlobePlatformDetail;
  onClose: () => void;
  t: (key: string, fallback: string) => string;
}

export default function PlatformPanel({ locale, platform, onClose, t }: PlatformPanelProps) {
  const hasScore = platform.score !== null && Number.isFinite(platform.score);
  return (
    <div className="flex flex-col gap-4 p-4 text-white">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={platform.logoUrl}
            alt=""
            width={36}
            height={36}
            loading="lazy"
            className="h-9 w-9 shrink-0 rounded-full bg-white/10 object-contain p-0.5"
          />
          <div className="min-w-0">
            <div className="truncate text-base font-semibold leading-tight">{platform.name}</div>
            <div className="text-[11px] tracking-wider text-white/40">
              {platform.group.toUpperCase()} · {platform.slug}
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

      <section aria-label={t("score", "评分")}>
        {hasScore ? (
          <div className="flex flex-wrap items-center gap-2">
            <EvaluationBadge composite={platform.score} grade={platform.grade} />
            <RatingStars value={scoreToStars(platform.score)} size="sm" />
            <span className="text-xs tabular-nums text-white/60">
              {(platform.score as number).toFixed(1)} / 100
              {platform.grade ? ` · ${platform.grade}` : ""}
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-amber-400/50 px-2 py-0.5 text-[11px] font-bold text-amber-300">
              DEMO
            </span>
            <span className="text-xs text-white/45">{t("noScore", "暂无已发布评分")}</span>
          </div>
        )}
        {platform.reviewedAt ? (
          <div className="mt-1.5 text-[11px] text-white/40">
            {t("lastVerified", "最后核验")}：{platform.reviewedAt.slice(0, 10)}
          </div>
        ) : null}
      </section>

      <section>
        <h3 className="mb-1.5 text-xs font-semibold tracking-wider text-white/60">
          {t("about", "简介")}
        </h3>
        <p className="text-[13px] leading-relaxed text-white/80">
          {platform.description ?? t("noDescription", "暂无简介。")}
        </p>
      </section>

      <div className="flex flex-col gap-2">
        <a
          href={`/${locale}/platform/${platform.slug}`}
          className="rounded-lg bg-violet-500/80 px-3 py-2 text-center text-[13px] font-medium text-white transition-colors hover:bg-violet-500"
        >
          {t("viewReview", "查看评测")}
        </a>
        {platform.officialUrl ? (
          <a
            href={platform.officialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-center text-xs text-white/45 underline-offset-2 hover:text-white/70 hover:underline"
          >
            {t("officialSite", "官网")}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>
          </a>
        ) : null}
      </div>
    </div>
  );
}
