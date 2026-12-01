/**
 * JB8.ai — SEO 关键词量回填脚本逻辑（一次性，Step 9）。
 *
 * 来源：Google Ads Keyword Planner 区间值 + Naver Data Lab ko 趋势。
 * 只写 cms_article_keywords 的 search_volume_note / difficulty_note，
 * 定性备注（如“高/中/低”或来源备注），不得写精确搜索量数字。
 * 不接任何 Ads 账号、不伪造回填：无输入行时直接返回 {updated:0, skipped:[]}。
 */
import type { D1Like } from "@/lib/d1";

export interface VolumeBackfillRow {
  keyword: string;
  locale: string;
  volumeNote: string;
  difficultyNote: string;
}

export interface VolumeBackfillResult {
  updated: number;
  /** 未找到对应关键词行的行（`keyword@locale`），其余行均已回填。 */
  skipped: string[];
}

/**
 * 把 Google Ads Keyword Planner 区间值 + Naver Data Lab ko 趋势拼成
 * 定性备注字符串。plannerRange 为 Planner 给的区间（如“1千–1万/月”，
 * 无投放账号时 Planner 只给区间）；naverTrend 为 Naver Data Lab 的
 * ko 趋势定性描述（如“上升/平稳/下降”）。无任何输入时返回“待实测”。
 */
export function buildVolumeNote(plannerRange: string, naverTrend?: string): string {
  const range = plannerRange.trim();
  const trend = (naverTrend ?? "").trim();
  const parts: string[] = [];
  if (range) parts.push(`搜索量区间：${range}`);
  if (trend) parts.push(`Naver 趋势：${trend}`);
  return parts.length > 0 ? parts.join("；") : "待实测";
}

/**
 * 关键词量回填：只更新已存在的 cms_article_keywords 行的
 * search_volume_note / difficulty_note（空备注不覆盖已有值）。
 * 无对应关键词行时跳过并返回跳过清单；无输入行时直接返回零结果。
 */
export async function applyVolumeBackfill(db: D1Like, rows: VolumeBackfillRow[]): Promise<VolumeBackfillResult> {
  if (rows.length === 0) return { updated: 0, skipped: [] };
  let updated = 0;
  const skipped: string[] = [];
  for (const row of rows) {
    const keyword = row.keyword.trim();
    const locale = row.locale.trim();
    const key = `${keyword}@${locale}`;
    if (!keyword || !locale) {
      skipped.push(key);
      continue;
    }
    const existing = await db
      .prepare("SELECT id, search_volume_note, difficulty_note FROM cms_article_keywords WHERE keyword = ? AND locale = ?")
      .bind(keyword, locale)
      .first<{ id: string; search_volume_note: string; difficulty_note: string }>();
    if (!existing) {
      skipped.push(key);
      continue;
    }
    const volumeNote = row.volumeNote.trim() || existing.search_volume_note;
    const difficultyNote = row.difficultyNote.trim() || existing.difficulty_note;
    await db
      .prepare("UPDATE cms_article_keywords SET search_volume_note = ?, difficulty_note = ?, updated_at = datetime('now') WHERE id = ?")
      .bind(volumeNote, difficultyNote, existing.id)
      .run();
    updated += 1;
  }
  return { updated, skipped };
}
