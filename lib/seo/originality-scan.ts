/**
 * JB8.ai — SEO 原创检测自动队列（18 条清单唯一未闭项 ⑱）。
 *
 * 背景：此前只有手动检测队列 UI（app/admin/seo/originality/page.tsx，
 * 管理员先选语言、再逐篇点“运行检测”）；状态变为 in_review 时无自动
 * 触发，自动检测机制不存在。CTO 已定方案：定时扫——每 30 分钟扫
 * cms_articles 的 in_review 入队，手动队列 UI 作展示。
 *
 * “入队”说明：本项目没有独立的队列表，检测队列就是 in_review 文章
 * 列表本身（UI 直接查 /api/admin/cms-articles?status=in_review）。
 * 定时扫的作用是为每篇 in_review 文章、每个有正文的语言预先跑一次
 * 原创检测（复用 lib/seo/originality.ts 的 runOriginalityCheck，
 * 结果写 seo_originality_checks），管理员打开原创检测页即可直接
 * “查看结果”做人工复核，不必再逐篇点“运行检测”。手动 UI 不动。
 *
 * 触发（部署后另行接入，本轮只验证逻辑，不设 cron；沿用
 * cex-reserves / publish-due 的既定口径，见
 * app/api/cron/originality-scan/route.ts 文件头）：
 * Cloudflare Cron Trigger（或外部 cron）每 30 分钟调一次
 * POST /api/cron/originality-scan，鉴权 Bearer <CRON_SECRET>。
 *
 * 节流与幂等：
 * - 跳过已有新检测的 (文章, 语言) 对：最新一次 competitor_text 行的
 *   checked_at >= max(文章 updated_at, 译文 updated_at) 即视为新鲜，
 *   不重复跑（与 checkPublishGate 的“检测后有更新须重测”同一口径，
 *   见 lib/seo/originality.ts）。
 * - 单次上限 MAX_CHECKS_PER_RUN 对：Worker 免费计划单次请求 CPU 上限
 *   10ms，一次手动检测已是一对的全文相似度计算；定时扫每 30 分钟
 *   一次，配合跳过新鲜对，积压会在后续轮次收敛，不必一次跑完。
 * - 单对失败不中断整批（记入 failed，继续跑下一对；沿用
 *   collectCexReserves 的“单家失败不中断整批”口径）。
 * - 运行记录复用 evaluation_collection_runs（071，
 *   platform_slug='originality-scan'，run_by='agent-cron'），与
 *   cex-reserves 同表同口径；写记录失败不影响本次扫描结果本身。
 */
import { nowIso, type D1Like } from "@/lib/d1";
import { runOriginalityCheck } from "./originality";

/** 运行记录标识（evaluation_collection_runs.platform_slug）。 */
export const ORIGINALITY_SCAN_SLUG = "originality-scan";

/** 单次扫描最多跑的 (文章, 语言) 对数，见文件头“节流与幂等”。 */
export const MAX_CHECKS_PER_RUN = 5;

/** 待检测的一对（文章 × 语言）。 */
export interface ScanPair {
  article_id: string;
  slug: string;
  locale: string;
}

export interface CheckedPair extends ScanPair {
  overall_risk: string;
  checked_at: string;
}

export interface SkippedPair extends ScanPair {
  reason: string;
}

export interface FailedPair extends ScanPair {
  error: string;
}

export interface OriginalityScanResult {
  scanned_at: string;
  /** 本轮扫到的 in_review 文章数。 */
  articles_found: number;
  /** 本轮运行前待检测的 (文章, 语言) 对数（已扣新鲜对与无内容篇）。 */
  pairs_pending: number;
  checked: CheckedPair[];
  skipped: SkippedPair[];
  failed: FailedPair[];
  /** 是否因达到单次上限而截断（截断的对留在下一轮）。 */
  capped: boolean;
  /** 运行记录是否成功写入 evaluation_collection_runs。 */
  run_recorded: boolean;
}

function parseTime(value: string): number {
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : 0;
}

/**
 * 列出待检测的 (文章, 语言) 对：in_review 文章 × 有正文的译文语言，
 * 扣掉已有新鲜检测的对。按文章 updated_at 升序（先处理等最久的），
 * 同文章内按语言升序，保证每轮处理顺序确定。
 */
export async function findPendingPairs(db: D1Like): Promise<ScanPair[]> {
  const { results: articles } = await db
    .prepare(
      "SELECT id, slug, updated_at FROM cms_articles WHERE status = 'in_review' ORDER BY updated_at ASC",
    )
    .all<{ id: string; slug: string; updated_at: string }>();
  const pending: ScanPair[] = [];
  for (const article of articles) {
    const { results: translations } = await db
      .prepare(
        "SELECT locale, updated_at FROM cms_article_translations " +
          "WHERE article_id = ? AND TRIM(body_markdown) != '' ORDER BY locale ASC",
      )
      .bind(article.id)
      .all<{ locale: string; updated_at: string }>();
    for (const tr of translations) {
      const latest = await db
        .prepare(
          "SELECT checked_at FROM seo_originality_checks " +
            "WHERE article_id = ? AND locale = ? AND check_type = 'competitor_text' " +
            "ORDER BY checked_at DESC LIMIT 1",
        )
        .bind(article.id, tr.locale)
        .first<{ checked_at: string }>();
      const newestChange = Math.max(parseTime(article.updated_at), parseTime(tr.updated_at));
      if (latest && parseTime(latest.checked_at) >= newestChange) continue;
      pending.push({ article_id: article.id, slug: article.slug, locale: tr.locale });
    }
  }
  return pending;
}

/** 扫一轮 in_review 自动检测（定时触发入口）。 */
export async function scanInReviewOriginality(
  db: D1Like,
  opts?: { maxChecks?: number; now?: string },
): Promise<OriginalityScanResult> {
  const maxChecks = opts?.maxChecks ?? MAX_CHECKS_PER_RUN;
  const scannedAt = opts?.now ?? nowIso();
  const batch = `${scannedAt.slice(0, 10).replaceAll("-", "")}-${scannedAt.slice(11, 16).replace(":", "")}`;

  const { results: articles } = await db
    .prepare(
      "SELECT id, slug, updated_at FROM cms_articles WHERE status = 'in_review' ORDER BY updated_at ASC",
    )
    .all<{ id: string; slug: string; updated_at: string }>();

  const checked: CheckedPair[] = [];
  const skipped: SkippedPair[] = [];
  const failed: FailedPair[] = [];
  let pairsPending = 0;
  let capped = false;

  for (const article of articles) {
    const { results: translations } = await db
      .prepare(
        "SELECT locale, updated_at FROM cms_article_translations " +
          "WHERE article_id = ? AND TRIM(body_markdown) != '' ORDER BY locale ASC",
      )
      .bind(article.id)
      .all<{ locale: string; updated_at: string }>();
    if (translations.length === 0) {
      skipped.push({
        article_id: article.id,
        slug: article.slug,
        locale: "",
        reason: "无可检测的译文",
      });
      continue;
    }
    for (const tr of translations) {
      const latest = await db
        .prepare(
          "SELECT checked_at FROM seo_originality_checks " +
            "WHERE article_id = ? AND locale = ? AND check_type = 'competitor_text' " +
            "ORDER BY checked_at DESC LIMIT 1",
        )
        .bind(article.id, tr.locale)
        .first<{ checked_at: string }>();
      const newestChange = Math.max(parseTime(article.updated_at), parseTime(tr.updated_at));
      if (latest && parseTime(latest.checked_at) >= newestChange) {
        skipped.push({
          article_id: article.id,
          slug: article.slug,
          locale: tr.locale,
          reason: "已有新检测",
        });
        continue;
      }
      pairsPending += 1;
      if (checked.length + failed.length >= maxChecks) {
        capped = true;
        continue;
      }
      try {
        const report = await runOriginalityCheck(db, article.id, tr.locale);
        if (report.items.length === 0) {
          skipped.push({
            article_id: article.id,
            slug: article.slug,
            locale: tr.locale,
            reason: report.reason ?? "无可检测的译文",
          });
          continue;
        }
        checked.push({
          article_id: article.id,
          slug: article.slug,
          locale: tr.locale,
          overall_risk: report.overall_risk,
          checked_at: report.checked_at,
        });
      } catch (e) {
        failed.push({
          article_id: article.id,
          slug: article.slug,
          locale: tr.locale,
          error: e instanceof Error ? e.message : String(e ?? ""),
        });
      }
    }
  }

  const status = failed.length > 0 && checked.length === 0 && pairsPending > 0 ? "failed" : "success";
  const error =
    failed.length > 0 ? `${failed.length} 对检测失败（首错：${failed[0].error}）` : null;
  let runRecorded = false;
  try {
    await db
      .prepare(
        `INSERT INTO evaluation_collection_runs
           (platform_slug, batch, status, items_published, items_draft, items_skipped, error, run_by)
         VALUES ('originality-scan', ?, ?, ?, 0, ?, ?, 'agent-cron')`,
      )
      .bind(batch, status, checked.length, skipped.length, error)
      .run();
    runRecorded = true;
  } catch {
    // 运行记录写失败不影响本次扫描结果本身（沿用 collectCexReserves 口径）。
  }

  return {
    scanned_at: scannedAt,
    articles_found: articles.length,
    pairs_pending: pairsPending,
    checked,
    skipped,
    failed,
    capped,
    run_recorded: runRecorded,
  };
}
