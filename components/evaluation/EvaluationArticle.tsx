/**
 * 六维评测文章区（服务端组件，融合进品牌详情页；仅当品牌有已发布评测时渲染）。
 * 结构按 PLAN §2.1（分类行 + 编辑标题 + meta + lede + 分数条 + 雷达 + 逐项解析 +
 * 细长广告条 slot G + 牌照与资金 + 奖励 + 受限国家 + 视频与分享 + 方法与免责 + 上下一家）。
 * 新数据政策（用户 2026-12-01 12:04，主会话 12:08 核实）：页面不列参考来源——
 * 逐项解析只展示证据句，不渲染来源；方法区不列来源；meta 行不写来源书名。
 * 颜色只用站点原紫色 token，不写死色值。
 */
import Link from "next/link";
import type { ReactNode } from "react";
import AdSlot from "@/components/AdSlot";
import CountUp from "@/components/CountUp";
import type {
  EvaluationBrandDetail,
  EvaluationRankingRow,
} from "@/lib/evaluation";
import EvaluationBadge from "./EvaluationBadge";
import RadarSection from "./RadarSection";
import CountryFlags from "./CountryFlags";
import ShareRow from "./ShareRow";
import EvalMemoryWriter from "./EvalMemoryWriter";
import { buildArticleTitle, youtubeEmbedUrl, youtubeSearchUrl } from "./evaluation-helpers";
import type { EvaluationLabels } from "./labels";
import type { Continent } from "@/lib/evaluation-continents";

export default function EvaluationArticle({
  detail,
  ranking,
  userRating,
  userRatingEmpty,
  reviewDateText,
  locale,
  pageUrl,
  labels,
  updatesFeed,
  historyFeed,
}: {
  detail: EvaluationBrandDetail;
  ranking: EvaluationRankingRow[];
  userRating: { rating: number | null; count: number };
  /** 用户评分无评分时的文案（Scheme A 既有规则，复用详情页现有文案）。 */
  userRatingEmpty: string;
  reviewDateText: string;
  locale: string;
  pageUrl: string;
  labels: EvaluationLabels;
  /**
   * 最新动态插槽（用户 2026-12-01 12:42 新需求）：分品牌动态流（官方 X/Telegram/
   * YouTube/博客 + 网络热帖）由实现方案确定后挂载于此；未传入时不渲染任何占位。
   */
  updatesFeed?: ReactNode;
  /**
   * 历史评分插槽（六维历史评分记录前台展示）：分品牌历次快照（综合分与各维度分，
   * 按评估日期切换）；未传入时不渲染任何占位。
   */
  historyFeed?: ReactNode;
}) {
  const title = buildArticleTitle(
    detail.name,
    detail.composite,
    detail.grade,
    detail.dimensions,
    labels.articleTitle,
    labels.dimNames,
  );
  /** CJK 语种用全角括号（），其余语种用半角 ()（marketShareNote 等硬编码标点）。 */
  const isCjkLocale = locale.startsWith("zh") || locale === "ja" || locale === "ko";
  const idx = ranking.findIndex((r) => r.slug === detail.slug);
  const prev = idx > 0 ? ranking[idx - 1] : null;
  const next = idx >= 0 && idx < ranking.length - 1 ? ranking[idx + 1] : null;
  const videoQuery =
    detail.module === "betting" ? `${detail.name} casino review` : `${detail.name} exchange review`;
  const fundRefParts: Array<{ label: string; value: number }> = [];
  if (detail.fundRefBreakdown) {
    const b = detail.fundRefBreakdown;
    const push = (label: string, v: number | null) => {
      if (v !== null && v !== undefined) fundRefParts.push({ label, value: v });
    };
    push(labels.fundRefPor, b.por);
    push(labels.fundRefIsolation, b.isolation);
    push(labels.fundRefInsurance, b.insurance);
    push(labels.fundRefScale, b.scale);
    push(labels.fundRefWithdrawal, b.withdrawal);
  }
  const continentNames: Record<Continent, string> = {
    亚洲: labels.continentAsia,
    欧洲: labels.continentEurope,
    北美洲: labels.continentNorthAmerica,
    南美洲: labels.continentSouthAmerica,
    非洲: labels.continentAfrica,
    大洋洲: labels.continentOceania,
  };
  return (
    <section
      id="evaluation"
      aria-label={labels.title}
      data-testid="evaluation-article"
      className="card mt-12"
    >
      <EvalMemoryWriter slug={detail.slug} />
      {/* 1. 分类行 + 编辑标题（由真实数据生成） */}
      <p className="flex flex-wrap items-center gap-2">
        <span className="chip">{detail.moduleDef.name}</span>
        <span className="text-xs text-slate-400">
          {labels.reviewDate} {reviewDateText}
        </span>
      </p>
      <h2 className="mt-3 text-2xl font-bold leading-snug text-slate-100">{title}</h2>
      {/* 2. Meta 行（评测日期 · 运营主体；不列来源书名） */}
      <p className="mt-2 text-xs text-slate-400">
        {labels.reviewDate} {reviewDateText}
        {detail.operator ? ` · ${labels.operator} ${detail.operator}` : ""}
      </p>
      {/* 3. 品牌 lede + 访问官网 */}
      {detail.intro ? <p className="mt-4 leading-relaxed text-slate-300">{detail.intro}</p> : null}
      {detail.officialUrl ? (
        <p className="mt-4">
          <a
            href={detail.officialUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary"
          >
            {labels.visitOfficial}
          </a>
        </p>
      ) : null}
      {/* 4. 分数条：六维（专家评测）与用户评分并列、文案严格区分 */}
      <div className="mt-6 flex flex-wrap items-stretch gap-4 rounded-xl border border-white/10 bg-white/[0.03] p-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-400">{labels.expertReview}</p>
          <p className="mt-1 flex flex-wrap items-center gap-2">
            <span className="text-4xl font-bold tabular-nums text-slate-100">
              <CountUp value={detail.composite} decimals={1} />
            </span>
            <EvaluationBadge composite={detail.composite} grade={detail.grade} label={labels.badgeLabel} />
            {detail.fundRisk ? (
              <span className="inline-flex items-center rounded-full border border-white/15 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                {labels.fundRisk} {labels.fundRiskValues[detail.fundRisk] ?? detail.fundRisk}
              </span>
            ) : null}
          </p>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
            {detail.fundRefScore !== null ? (
              <span>
                {labels.fundRef} {detail.fundRefScore.toFixed(1)}
              </span>
            ) : null}
            {detail.marketShare ? (
              <span>
                {labels.marketShare} {detail.marketShare}
              </span>
            ) : null}
          </p>
        </div>
        <div className="min-w-0 border-l border-white/10 pl-4">
          <p className="text-xs font-semibold text-slate-400">{labels.userRating}</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-slate-100">
            {userRating.rating !== null ? `${userRating.rating.toFixed(1)} / 5` : userRatingEmpty}
          </p>
          {userRating.rating !== null ? (
            <p className="mt-1 text-xs text-slate-400">
              {labels.validReviews.replace("{count}", String(userRating.count))}
            </p>
          ) : null}
        </div>
      </div>
      {/* 5. 雷达图（带标题的 figure）：雷达图 + 维度条，双向高亮 */}
      <figure className="mt-8">
        <figcaption className="text-lg font-semibold text-slate-100">{labels.radarTitle}</figcaption>
        <div className="mt-4">
          <RadarSection
            dimensions={detail.dimensions}
            dimNames={labels.dimNames}
            labels={{
              weight: labels.weight,
              score: labels.score,
              evidence: labels.evidence,
              radarTitle: labels.radarTitle,
            }}
          />
        </div>
      </figure>
      {/* 6. 细长广告条 slot G（约 50px，雷达区与牌照与资金之间） */}
      <div className="mt-8">
        <AdSlot slot="G" variant="strip" locale={locale} />
      </div>
      {/* 7. 牌照与资金 */}
      <div className="mt-8">
        <h3 className="text-lg font-semibold text-slate-100">{labels.licenseTitle}</h3>
        {detail.licenseText ? (
          <p className="mt-3 text-sm leading-relaxed text-slate-300">{detail.licenseText}</p>
        ) : null}
        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
          {detail.licenseStatus ? (
            <span className="inline-flex items-center rounded-full border border-white/15 px-2 py-0.5 font-medium text-slate-300">
              {labels.licenseStatus}{" "}
              {detail.licenseStatus
                ? (labels.licenseStatusValues[detail.licenseStatus] ?? detail.licenseStatus)
                : null}
            </span>
          ) : null}
          {detail.licenseNote ? <span>{detail.licenseNote}</span> : null}
        </p>
        {detail.fundRisk ? (
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-300">
            <span className="inline-flex items-center rounded-full border border-white/15 px-2 py-0.5 text-[11px] font-medium">
              {labels.fundRisk} {labels.fundRiskValues[detail.fundRisk] ?? detail.fundRisk}
            </span>
            {detail.fundRiskNote ? <span className="text-xs text-slate-400">{detail.fundRiskNote}</span> : null}
          </p>
        ) : null}
        {detail.fundRefScore !== null ? (
          <div className="mt-4">
            <p className="text-sm font-semibold text-slate-100">
              {labels.fundRefTitle} {detail.fundRefScore.toFixed(1)}
              <span className="ml-2 text-xs font-normal text-slate-400">{labels.fundRefNote}</span>
            </p>
            {fundRefParts.length > 0 ? (
              <ul className="mt-2 flex flex-col gap-2">
                {fundRefParts.map((part) => (
                  <li key={part.label} className="flex items-center gap-2 text-xs text-slate-300">
                    <span className="w-20 shrink-0">{part.label}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full" style={{ background: "var(--color-panel)" }}>
                      <span
                        className="block h-full rounded-full"
                        style={{
                          width: `${Math.max(0, Math.min(100, part.value))}%`,
                          background: "var(--color-ice)",
                        }}
                      />
                    </span>
                    <span className="w-8 shrink-0 text-right tabular-nums">{part.value}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {detail.fundRefNote ? (
              <p className="mt-2 text-xs leading-relaxed text-slate-400">{detail.fundRefNote}</p>
            ) : null}
          </div>
        ) : null}
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
          {detail.marketShare ? (
            <span>
              {labels.marketShare} {detail.marketShare}
              {detail.marketShareNote
                ? isCjkLocale
                  ? `（${detail.marketShareNote}）`
                  : `(${detail.marketShareNote})`
                : ""}
            </span>
          ) : null}
          {detail.deposits ? (
            <span>
              {labels.deposits} {detail.deposits}
            </span>
          ) : null}
        </p>
      </div>
      {/* 8. 奖励（PDF 融合口径的 rewardsNote；数字仍以现有 platform_rewards 为准） */}
      {detail.rewardsNote ? (
        <div className="mt-8">
          <h3 className="text-lg font-semibold text-slate-100">{labels.rewardsTitle}</h3>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">{detail.rewardsNote}</p>
        </div>
      ) : null}
      {/* 9. 受限国家 */}
      <div className="mt-8">
        <h3 className="text-lg font-semibold text-slate-100">{labels.countriesTitle}</h3>
        <div className="mt-3">
          <CountryFlags
            restricted={detail.restricted}
            supported={detail.supported}
            restrictedCountLabel={detail.restrictedCountLabel}
            restrictedNote={detail.restrictedNote}
            supportedNote={detail.supportedNote}
            continentNames={continentNames}
            labels={{
              restrictedTitle: labels.countriesTitle,
              supportedTitle: labels.supportedTitle,
              noSupportedList: labels.noSupportedList,
              notRestrictedNote: labels.notRestrictedNote,
              expand: labels.expand,
              collapse: labels.collapse,
              searchPlaceholder: labels.searchCountries,
            }}
          />
        </div>
      </div>
      {/* 10. 视频与分享 */}
      <div className="mt-8">
        <h3 className="text-lg font-semibold text-slate-100">{labels.videoTitle}</h3>
        <div className="mt-3 max-w-[720px]">
          {/* videoUrl 为 null 时不渲染播放器：YouTube 搜索 embed 播不了，
              不留播不了的 iframe；只保留下方“在 YouTube 打开搜索结果”链接。 */}
          {detail.videoUrl ? (
            <iframe
              src={youtubeEmbedUrl(detail.videoUrl, videoQuery)}
              title={`${detail.name} ${labels.videoTitle}`}
              className="aspect-video w-full rounded-xl border border-white/10"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          ) : null}
          <p className="mt-2 text-xs">
            <a
              href={youtubeSearchUrl(videoQuery)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-slate-400 underline underline-offset-2 hover:text-slate-200"
            >
              {labels.openYouTube}
            </a>
          </p>
        </div>
        <div className="mt-4">
          <ShareRow
            url={pageUrl}
            title={title}
            reviewsHref="#reviews"
            labels={{
              telegram: labels.shareTelegram,
              x: labels.shareX,
              copyLink: labels.copyLink,
              copied: labels.copied,
              writeReview: labels.writeReview,
            }}
          />
        </div>
      </div>
      {/* 最新动态插槽（2026-12-01 新需求预留位）：分品牌动态流挂载于此（视频与分享之后、
          方法与免责之前）；实现方案未到、未传入 updatesFeed 时不渲染任何占位。 */}
      {updatesFeed ?? null}
      {/* 历史评分插槽：分品牌历次快照（最新动态之后、方法与免责之前）；
          未传入 historyFeed 时不渲染任何占位。 */}
      {historyFeed ?? null}
      {/* 11. 方法与免责（方法论原文；权重表；评级标尺；评测日期；免责声明；不列来源） */}
      <div className="mt-8">
        <h3 className="text-lg font-semibold text-slate-100">{labels.methodTitle}</h3>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">{labels.methodology}</p>
        <h4 className="mt-4 text-sm font-semibold text-slate-100">{labels.weightsTable}</h4>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {detail.moduleDef.dimensions.map((d) => (
            <li
              key={d.key}
              className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-slate-300"
            >
              {labels.dimNames[d.key] ?? d.name} {d.weight}%
            </li>
          ))}
        </ul>
        <h4 className="mt-4 text-sm font-semibold text-slate-100">{labels.gradeScale}</h4>
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {detail.moduleDef.gradeScale.map((g) => (
            <li
              key={g.grade}
              className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs text-slate-300"
            >
              {g.grade} · {g.min}+
              {g.label ? ` · ${labels.gradeScaleLabels[g.label] ?? g.label}` : ""}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs leading-relaxed text-slate-400">
          {labels.reviewDate} {reviewDateText} · {labels.disclaimer}
        </p>
      </div>
      {/* 12. 上下一家（按综合分名次；首尾禁用；URL 同步 ?brand=） */}
      <nav aria-label={labels.title} className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
        {prev ? (
          <Link
            href={`/${locale}/platform/${prev.slug}?brand=${prev.slug}`}
            className="min-w-0 text-sm text-slate-200 hover:underline"
          >
            {<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>}{" "}{labels.prevBrand} {prev.name} · {prev.composite.toFixed(1)}
          </Link>
        ) : (
          <span className="text-sm text-slate-600">{<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>}{" "}{labels.prevBrand}</span>
        )}
        {next ? (
          <Link
            href={`/${locale}/platform/${next.slug}?brand=${next.slug}`}
            className="min-w-0 text-right text-sm text-slate-200 hover:underline"
          >
            {labels.nextBrand} {next.name} · {next.composite.toFixed(1)}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>
          </Link>
        ) : (
          <span className="text-sm text-slate-600">{labels.nextBrand}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></span>
        )}
      </nav>
    </section>
  );
}
