/**
 * JB8.ai — SEO 竞品情报（免费部分）共享类型（migration-061）。
 *
 * 注意：不要与 lib/seo.ts（P0-1 canonical/hreflang helper）混用；
 * 本系统所有类型与逻辑都在 lib/seo/ 目录下。
 */
import type { D1Like } from "@/lib/d1";

export type SeoEngineId =
  | "google"
  | "bing"
  | "naver"
  | "yahoo"
  | "yahoo_jp"
  | "duckduckgo"
  | "yandex";

export type SeoProviderId =
  | "brightdata"
  | "naver_api_hub"
  | "gsc"
  | "bing_webmaster"
  | "dataforseo"
  | "serpapi";

export type SeoEngineStatus = "connected" | "not_connected" | "retired" | "not_applicable";
export type SeoProviderStatus =
  | "connected"
  | "not_connected"
  | "degraded"
  | "failed"
  | "pending_phase2";
export type SeoProviderKind = "serp_api" | "official" | "keyword_planner";
export type SeoDevice = "desktop" | "mobile";
export type SeoFrequency = "daily" | "weekly" | "manual";
export type SeoSnapshotStatus = "ok" | "partial" | "failed";
export type SeoCompetitorLabel = "competitor" | "official" | "content_farm" | "excluded";
export type SeoCheckType =
  | "competitor_text"
  | "self_duplication"
  | "structure"
  | "source"
  | "image";
export type SeoRiskLevel = "low" | "medium" | "high" | "block";
export type SeoGapType =
  | "unanswered_question"
  | "missing_data"
  | "missing_regional_guide"
  | "incomplete_review";
export type SeoOpportunityStatus = "new" | "adopted" | "dropped";

/** 检测阈值版本（初值待校准，二期校准后升级版本号）。 */
export const THRESHOLD_VERSION = "v1-initial";
/** 相似度百分比只是内部风险筛查参考，不是法律上的抄袭判定；通过分数不代表保证原创。 */
export const ORIGINALITY_NOTICE =
  "相似度百分比只是内部风险筛查参考，不是法律上的抄袭判定；通过分数不代表保证原创";

/* ---------------- 行类型（与 migration-061 表定义一一对应） ---------------- */

export interface SeoEngineRow {
  id: string;
  code: string;
  name: string;
  official_status: SeoEngineStatus;
  phase: number;
  priority_note: string;
  created_at: string;
  updated_at: string;
}

export interface SeoProviderRow {
  id: string;
  name: string;
  kind: SeoProviderKind;
  api_base_url: string;
  auth_type: string;
  cost_per_1k_usd: number;
  monthly_free_quota: number;
  status: SeoProviderStatus;
  last_success_at: string | null;
  last_error: string;
  fail_count: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface SeoKeywordTargetRow {
  id: string;
  keyword_id: string;
  keyword_text: string;
  engine: string;
  country: string;
  locale: string;
  device: SeoDevice;
  depth: number;
  frequency: SeoFrequency;
  provider_id: string;
  fallback_provider_id: string | null;
  enabled: number;
  engine_support_note: string;
  last_checked_at: string | null;
  last_position: number | null;
  created_at: string;
  updated_at: string;
}

export interface SeoSnapshotRow {
  id: string;
  target_id: string;
  provider_id: string;
  engine: string;
  captured_at: string;
  status: SeoSnapshotStatus;
  result_count: number;
  /** 单次快照调用成本（美元，记 6 位小数；$0.0006 不得记成 0）。 */
  cost_usd: number;
  provider_ref: string;
  error: string;
  created_at: string;
}

export interface SeoSnapshotItemRow {
  id: string;
  snapshot_id: string;
  position: number;
  domain: string;
  url: string;
  title: string;
  description: string;
  result_type: string;
  serp_features: string;
  is_jb8: number;
  created_at: string;
}

export interface SeoCompetitorDomainRow {
  id: string;
  domain: string;
  first_seen_at: string;
  appearances: number;
  avg_position: number | null;
  label: SeoCompetitorLabel;
  notes: string;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface SeoCompetitorArticleRow {
  id: string;
  domain_id: string;
  url: string;
  title: string;
  description: string;
  headings_json: string;
  word_count: number | null;
  topics_json: string;
  images_json: string;
  internal_links_json: string;
  external_links_json: string;
  first_seen_keyword: string;
  fetched_at: string | null;
  content_hash: string;
  created_at: string;
  updated_at: string;
}

export interface SeoOriginalityCheckRow {
  id: string;
  article_id: string;
  locale: string;
  check_type: SeoCheckType;
  score: number;
  risk_level: SeoRiskLevel;
  details_json: string;
  checked_at: string;
  checked_by: string;
  passed: number;
}

export interface SeoOpportunityRow {
  id: string;
  keyword_target_id: string | null;
  gap_type: SeoGapType;
  title: string;
  outline_json: string;
  score: number;
  status: SeoOpportunityStatus;
  topic_id: string | null;
  created_from: string;
  created_at: string;
  updated_at: string;
}

export interface SeoProviderUsageRow {
  id: string;
  provider_id: string;
  date: string;
  calls: number;
  /** 日汇总成本（美元，记 2 位小数）。 */
  cost_usd: number;
  created_at: string;
}

/* ---------------- 统一任务模型与适配器 ---------------- */

/** 统一 SERP 任务模型：所有适配器同一签名。 */
export interface SerpTask {
  keyword: string;
  engine: string;
  location_code: string;
  language_code: string;
  device: SeoDevice;
  depth: number;
}

export interface SerpResultItem {
  position: number;
  domain: string;
  url: string;
  title: string;
  description: string;
  result_type: string;
  serp_features: string;
  is_jb8: boolean;
}

/** 适配器返回：无凭证 / 未接入时返回 not_connected，不得伪造快照行。 */
export interface SerpResult {
  status: "ok" | "partial" | "failed" | "not_connected";
  items: SerpResultItem[];
  result_count: number;
  /** 服务商侧任务/调用 ID（验收凭证）；无真实调用时为空。 */
  provider_ref: string;
  error: string;
  /** SERP 结构化字段（机会分析用）；不得另行抓取。 */
  related_searches?: string[];
  people_also_ask?: string[];
}

/** 适配器签名：db 供读取 provider 配置行；fetchFn 便于单测注入 mock fetch。 */
export type SeoAdapter = (
  db: D1Like,
  task: SerpTask,
  provider: SeoProviderRow,
  fetchFn?: typeof fetch,
) => Promise<SerpResult>;

/* ---------------- 快照位移与机会 ---------------- */

/** 位移事件：与上次快照对比，TOP 50/20/10/3 进入/跌出。 */
export interface SeoMovement {
  target_id: string;
  keyword_text: string;
  engine: string;
  locale: string;
  threshold: 50 | 20 | 10 | 3;
  direction: "enter" | "exit";
  from_position: number | null;
  to_position: number | null;
  captured_at: string;
}

/** 机会评分输入（初值公式，满分 100）。 */
export interface OpportunityScoreInput {
  /** 搜索量分 0–40；未回填前用关键词类型分：种子词 40 / 长尾词 25。 */
  volumeScore: number;
  /** 缺口强度分 0–30。 */
  gapScore: number;
  /** 可赢性分 0–20。 */
  winnabilityScore: number;
  /** 商业价值分 0–10。 */
  commercialScore: number;
}

export function opportunityScore(input: OpportunityScoreInput): number {
  const s =
    input.volumeScore + input.gapScore + input.winnabilityScore + input.commercialScore;
  return Math.max(0, Math.min(100, Math.round(s)));
}

/* ---------------- 原创检测 ---------------- */

/** 单项检测结果（写入 seo_originality_checks 前的内存形态）。 */
export interface OriginalityItemResult {
  check_type: SeoCheckType;
  score: number;
  risk_level: SeoRiskLevel;
  /** 命中片段（截断存）与对照来源；只含截断片段与 URL，不存整页正文。 */
  details: Record<string, unknown>;
}

/** 聚合检测结果：总体风险取五项最高者。 */
export interface OriginalityReport {
  article_id: string;
  locale: string;
  items: OriginalityItemResult[];
  overall_risk: SeoRiskLevel;
  checked_at: string;
}

export const RISK_ORDER: Record<SeoRiskLevel, number> = {
  low: 0,
  medium: 1,
  high: 2,
  block: 3,
};

export function maxRisk(a: SeoRiskLevel, b: SeoRiskLevel): SeoRiskLevel {
  return RISK_ORDER[a] >= RISK_ORDER[b] ? a : b;
}

/** 免费额度护栏：月调用达免费额度 80% 告警、100% 停非核心快照。 */
export const QUOTA_WARN_RATIO = 0.8;
export const QUOTA_STOP_RATIO = 1;
/** 连续失败 3 次自动停用并标红。 */
export const PROVIDER_FAIL_LIMIT = 3;
