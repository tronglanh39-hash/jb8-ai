/**
 * JB8.ai — SEO 竞品情报：关键词目标矩阵（migration-061）。
 *
 * 语言 × 引擎矩阵（实施细化方案 §4 / 设计 §2，一期 24 组合）：
 * 每个 cms_article_keywords 行（status='active'）按所属语言的引擎数生成目标行；
 * provider_id 默认 brightdata，ko 的 naver 行默认 naver_api_hub；
 * depth=10、frequency='weekly'、device='desktop'；keyword_text 冗余存关键词原文。
 * yahoo_jp 行生成但 enabled=0 + 注记“未接入”；naver 行注记“Naver 无设备维度”。
 * 删关键词联动：目标行只停用（enabled=0），不硬删，保留历史快照可追溯。
 */
import { newId, nowIso, type D1Like } from "@/lib/d1";
import type { SeoKeywordTargetRow } from "./types";

/** 生成目标行时的输入形态（不含 id/时间戳/快照字段）。 */
export interface TargetRowInput {
  keyword_id: string;
  keyword_text: string;
  engine: string;
  country: string;
  locale: string;
  device: "desktop" | "mobile";
  depth: number;
  frequency: "daily" | "weekly" | "manual";
  provider_id: string;
  fallback_provider_id: string | null;
  enabled: number;
  engine_support_note: string;
}

interface MatrixEntry {
  engine: string;
  country: string;
  providerId?: string;
  enabled?: number;
  note?: string;
}

const GOOGLE = "google";
const BING = "bing";

/** 语言 × 引擎矩阵：一期 24 组合。未知语言返回空数组（不报错、不生成）。 */
export const TARGET_MATRIX: Record<string, MatrixEntry[]> = {
  "zh-CN": [
    { engine: GOOGLE, country: "global" },
    { engine: BING, country: "global" },
    { engine: "yahoo", country: "global" },
  ],
  "zh-TW": [
    { engine: GOOGLE, country: "TW" },
    { engine: BING, country: "TW" },
    { engine: "yahoo", country: "TW" },
  ],
  en: [
    { engine: GOOGLE, country: "global" },
    { engine: BING, country: "global" },
    { engine: "yahoo", country: "global" },
    { engine: "duckduckgo", country: "global" },
  ],
  ko: [
    { engine: "naver", country: "KR", providerId: "naver_api_hub", note: "Naver 无设备维度" },
    { engine: GOOGLE, country: "KR" },
    { engine: BING, country: "KR" },
  ],
  ja: [
    { engine: "yahoo_jp", country: "JP", enabled: 0, note: "未接入" },
    { engine: GOOGLE, country: "JP" },
    { engine: BING, country: "JP" },
  ],
  ar: [
    { engine: GOOGLE, country: "global" },
    { engine: BING, country: "global" },
  ],
  th: [
    { engine: GOOGLE, country: "TH" },
    { engine: BING, country: "TH" },
  ],
  es: [
    { engine: GOOGLE, country: "ES" },
    { engine: BING, country: "ES" },
  ],
  fr: [
    { engine: GOOGLE, country: "FR" },
    { engine: BING, country: "FR" },
  ],
  ru: [
    { engine: GOOGLE, country: "global" },
    { engine: BING, country: "global" },
  ],
};

/**
 * 纯函数：一个关键词行 → 该语言的目标行（未写库）。
 * 未知语言 / 无矩阵语言返回 []（词库待补齐的语言无目标行，不报错）。
 */
export function buildTargetRows(keyword: { id: string; keyword: string; locale: string }): TargetRowInput[] {
  const entries = TARGET_MATRIX[keyword.locale] ?? [];
  return entries.map((e) => ({
    keyword_id: keyword.id,
    keyword_text: keyword.keyword,
    engine: e.engine,
    country: e.country,
    locale: keyword.locale,
    device: "desktop",
    depth: 10,
    frequency: "weekly",
    provider_id: e.providerId ?? "brightdata",
    fallback_provider_id: null,
    enabled: e.enabled ?? 1,
    engine_support_note: e.note ?? "",
  }));
}

/**
 * 生成目标行：每个 status='active' 的 cms_article_keywords 行按所属语言引擎数生成。
 * 先查后插（UNIQUE(keyword_id, engine, country, locale, device) 逻辑去重），重复 0 新增。
 * opts.keywordId 只生成单个关键词的目标行。
 */
export async function generateTargets(
  db: D1Like,
  opts?: { keywordId?: string },
): Promise<{ created: number; skipped: number }> {
  const args: unknown[] = [];
  let where = "WHERE status = 'active'";
  if (opts?.keywordId) {
    where += " AND id = ?";
    args.push(opts.keywordId);
  }
  const { results: keywords } = await db
    .prepare(`SELECT id, keyword, locale FROM cms_article_keywords ${where}`)
    .bind(...args)
    .all<{ id: string; keyword: string; locale: string }>();
  let created = 0;
  let skipped = 0;
  const now = nowIso();
  for (const kw of keywords) {
    for (const row of buildTargetRows(kw)) {
      const existing = await db
        .prepare(
          "SELECT id FROM seo_keyword_targets WHERE keyword_id = ? AND engine = ? AND country = ? AND locale = ? AND device = ?",
        )
        .bind(row.keyword_id, row.engine, row.country, row.locale, row.device)
        .first<{ id: string }>();
      if (existing) {
        skipped += 1;
        continue;
      }
      await db
        .prepare(
          `INSERT INTO seo_keyword_targets
             (id, keyword_id, keyword_text, engine, country, locale, device, depth, frequency,
              provider_id, fallback_provider_id, enabled, engine_support_note,
              last_checked_at, last_position, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)`,
        )
        .bind(
          newId("seotgt"),
          row.keyword_id,
          row.keyword_text,
          row.engine,
          row.country,
          row.locale,
          row.device,
          row.depth,
          row.frequency,
          row.provider_id,
          row.fallback_provider_id,
          row.enabled,
          row.engine_support_note,
          now,
          now,
        )
        .run();
      created += 1;
    }
  }
  return { created, skipped };
}

/**
 * 删关键词联动：目标行停用（enabled=0），不硬删，保留历史快照可追溯。
 * 返回本次停用的行数。
 */
export async function disableTargetsForKeyword(db: D1Like, keywordId: string): Promise<{ disabled: number }> {
  const r = await db
    .prepare("UPDATE seo_keyword_targets SET enabled = 0, updated_at = ? WHERE keyword_id = ? AND enabled <> 0")
    .bind(nowIso(), keywordId)
    .run();
  return { disabled: r.meta?.changes ?? 0 };
}

export type { SeoKeywordTargetRow };
