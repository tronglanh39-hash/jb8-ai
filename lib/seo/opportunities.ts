/**
 * JB8.ai — SEO 机会推荐先行版（migration-061，Step 7）。
 *
 * 先行版只实现两类缺口（设计 §9.2 / 实施细化 §7）：
 * ① 未回答问题（gap_type='unanswered_question'）：最新快照明细里
 *    result_type='people_also_ask' / 'related_search' 的结构化问题 +
 *    竞品文章 headings_json / topics_json 的主题，与站内已发布文章
 *    的关键词取差集；
 * ② 不完整的品牌测评（gap_type='incomplete_review'）：platforms 表
 *    有平台、无评测文章（cms_articles 里 platform_card_slug=该平台
 *    slug 且 status='published' 的行不存在）。
 * “缺少的数据”与“缺少的地区指南”随二期完整版。
 *
 * 评分用 lib/seo/types.ts 的 opportunityScore（初值公式，满分 100）。
 */
import { newId, nowIso, type D1Like } from "@/lib/d1";
import { opportunityScore, type SeoGapType } from "./types";

/* ------------------------------------------------------------------ */
/* 种子词判定（docs/KEYWORD_BANK_202612.md 规则）                      */
/* ------------------------------------------------------------------ */

/**
 * 种子词判定规则（按词库文档“种子词 = 短核心词，长尾词 = 具体意图词”）：
 * - 含具体意图词（疑问/比较/推荐/教程/评测/选择类，如 怎么/如何/多少/
 *   哪个/推荐/评测/教程/对比/怎么样/合法吗/多久/方法/是什么/区别/最好/
 *   新手/how/best/vs/review/tutorial/guide 等）→ 长尾词；
 * - 不含意图词且足够短 → 种子词：中文/韩文/日文等无空格文字按去空格后
 *   长度 ≤ 6 字（如“加密赌场”“比特币”），拉丁文字按单词数 ≤ 2；
 * - 其余（长词、带意图词、无法判定）一律按长尾词计。
 * 未回填搜索量前：种子词 volumeScore=40，长尾词 =25。
 */
const INTENT_WORDS = [
  "怎么", "如何", "多少", "哪个", "哪些", "推荐", "评测", "教程", "对比",
  "怎么样", "合法", "多久", "方法", "是什么", "区别", "选择", "最好",
  "新手", "入门", "攻略", "步骤", "可以吗", "能用吗", "靠谱", "安全吗",
  "추천", "어떻게", "얼마", "어디", "방법", "후기", "리뷰", "비교", "선택",
  "おすすめ", "とは", "やり方", "比較",
  "how", "what", "which", "where", "when", "best", "vs", "review",
  "tutorial", "guide", "how to", "is it", "can i", "should i",
];

export function isSeedKeyword(keyword: string, locale?: string): boolean {
  const norm = keyword.trim().toLowerCase();
  if (!norm) return false;
  if (INTENT_WORDS.some((w) => norm.includes(w))) return false;
  const compact = norm.replace(/\s+/g, "");
  // CJK/韩文/日文语言（或词文本身含 CJK/韩文/假名）按字数判定，拉丁文字按单词数判定。
  const cjkLocales = ["zh-CN", "zh-TW", "ko", "ja"];
  if (
    cjkLocales.includes(locale ?? "") ||
    /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/.test(compact)
  ) {
    // 含 CJK/韩文/假名：按字数判定（短核心词 ≤ 6 字）。
    return compact.length <= 6;
  }
  // 拉丁文字：按单词数判定（短核心词 ≤ 2 词）。
  return norm.split(/\s+/).length <= 2;
}

/** Affiliate 相关度判定：关键词含平台名或赌场/交易所类词。 */
const COMMERCIAL_WORDS = [
  "赌场", "casino", "카지노", "カジノ",
  "交易所", "exchange", "거래소", "取引所",
  "平台", "评测", "推荐", "보너스", "bonus", "返佣", "优惠", "注册",
];

function commercialScoreFor(keyword: string, platformNames: string[]): number {
  const norm = keyword.toLowerCase();
  if (platformNames.some((n) => n && norm.includes(n.toLowerCase()))) return 10;
  if (COMMERCIAL_WORDS.some((w) => norm.includes(w.toLowerCase()))) return 10;
  return 5;
}

function parseStringArray(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const v: unknown = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];
  } catch {
    return [];
  }
}

function normKey(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

interface GapQuestion {
  text: string;
  source: string;
}

interface OutlineSection {
  h2: string;
  points: string[];
}

function buildOutline(title: string, sections: OutlineSection[], sources: string[]): string {
  return JSON.stringify({ title, sections, sources }, null, 0);
}

async function opportunityExists(db: D1Like, gapType: SeoGapType, title: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT id FROM seo_opportunities WHERE gap_type = ? AND title = ? LIMIT 1")
    .bind(gapType, title)
    .first<{ id: string }>();
  return row !== null;
}

async function insertOpportunity(
  db: D1Like,
  row: {
    keywordTargetId: string | null;
    gapType: SeoGapType;
    title: string;
    outlineJson: string;
    score: number;
    createdFrom: string;
  },
): Promise<string> {
  const id = newId("seoopp");
  const now = nowIso();
  await db
    .prepare(
      `INSERT INTO seo_opportunities (id, keyword_target_id, gap_type, title, outline_json, score, status, topic_id, created_from, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'new', NULL, ?, ?, ?)`,
    )
    .bind(id, row.keywordTargetId, row.gapType, row.title, row.outlineJson, row.score, row.createdFrom, now, now)
    .run();
  return id;
}

export interface AnalyzeGapsOptions {
  targetId?: string;
  locale?: string;
}

export interface AnalyzeGapsResult {
  created: string[];
  skippedExisting: number;
}

/**
 * 缺口分析先行版：产出未回答问题 + 不完整品牌测评两类机会行。
 * 幂等：同 gap_type + 同标题的机会已存在时跳过，不重复建行。
 */
export async function analyzeGaps(db: D1Like, opts: AnalyzeGapsOptions = {}): Promise<AnalyzeGapsResult> {
  const locale = opts.locale ?? "";
  const created: string[] = [];
  let skippedExisting = 0;
  const today = nowIso().slice(0, 10);

  /* ---------- 共用：平台名（商业价值分用）与已发布文章关键词 ---------- */
  const { results: platformRows } = await db
    .prepare("SELECT slug, name FROM platforms WHERE active = 1 AND deleted_at IS NULL ORDER BY sort_order ASC")
    .bind()
    .all<{ slug: string; name: string }>();
  const platformNames = platformRows.map((p) => p.name).filter(Boolean);

  // 站内已发布文章的关键词（cms_article_translations.keywords_json，
  // 仅翻译 status='published' 且文章 status='published' 的行；分语言）。
  const covered: string[] = [];
  try {
    const { results: pubKw } = await db
      .prepare(
        `SELECT t.keywords_json AS kw FROM cms_article_translations t
         JOIN cms_articles a ON a.id = t.article_id
         WHERE a.status = 'published' AND t.status = 'published' ${locale ? "AND t.locale = ?" : ""}
         ORDER BY t.article_id`,
      )
      .bind(...(locale ? [locale] : []))
      .all<{ kw: string }>();
    for (const r of pubKw) covered.push(...parseStringArray(r.kw));
  } catch {
    // 旧库无 translations 表时视作无覆盖（不阻塞机会分析）。
  }
  const coveredNorm = new Set(covered.map(normKey));
  const isCovered = (text: string): boolean => {
    const n = normKey(text);
    if (coveredNorm.has(n)) return true;
    // 文章关键词是问题/主题的子串（文章已覆盖该要点）即视为已覆盖。
    for (const c of coveredNorm) {
      if (c && (n.includes(c) || c.includes(n))) return true;
    }
    return false;
  };

  // 关键词库同 locale 的词（仅精确匹配算已覆盖：该问题已在词库中被跟踪，
  // 不再作为新缺口；词库本身不是“已有文章”，不得用子串匹配压掉缺口）。
  const banked = new Set<string>();
  if (locale) {
    const { results: bankRows } = await db
      .prepare("SELECT keyword FROM cms_article_keywords WHERE locale = ? AND status = 'active'")
      .bind(locale)
      .all<{ keyword: string }>();
    for (const r of bankRows) banked.add(normKey(r.keyword));
  }

  /* ---------- ① 未回答问题 ---------- */
  // 最新快照（指定 target 时只取该目标的最新快照）。
  const latestSnap = await db
    .prepare(
      `SELECT id, target_id, engine FROM seo_snapshots
       ${opts.targetId ? "WHERE target_id = ?" : ""}
       ORDER BY captured_at DESC, created_at DESC LIMIT 1`,
    )
    .bind(...(opts.targetId ? [opts.targetId] : []))
    .first<{ id: string; target_id: string; engine: string }>();

  // 竞品文章（可赢性分用 + 主题来源）。
  const { results: compArticles } = await db
    .prepare(
      "SELECT id, headings_json, topics_json, word_count, fetched_at, first_seen_keyword FROM seo_competitor_articles ORDER BY fetched_at DESC",
    )
    .bind()
    .all<{ id: string; headings_json: string; topics_json: string; word_count: number | null; fetched_at: string | null; first_seen_keyword: string }>();

  const staleOrThin = compArticles.some(
    (a) =>
      (a.word_count !== null && a.word_count < 800) ||
      (a.fetched_at !== null && Date.now() - Date.parse(a.fetched_at) > 180 * 24 * 60 * 60 * 1000),
  );
  // 先行版可赢性分：竞品文章过时（fetched_at 超 180 天）或过薄（<800 字）计 20，
  // 否则 10；尚无竞品文章时计 20（无内容可赢性最高）。
  const winnabilityScore = compArticles.length === 0 || staleOrThin ? 20 : 10;

  // 候选缺口问题：按（关键词）分组，便于一题一组大纲、缺口数计分。
  const groups = new Map<string, { keyword: string; questions: GapQuestion[]; targetId: string | null }>();
  const addQuestion = (keyword: string, text: string, source: string, targetId: string | null) => {
    const t = text.trim();
    if (!t) return;
    if (isCovered(t)) return;
    if (locale && banked.has(normKey(t))) return;
    const key = `${keyword || t}`;
    const g = groups.get(key) ?? { keyword, questions: [], targetId };
    if (!g.questions.some((q) => normKey(q.text) === normKey(t))) {
      g.questions.push({ text: t, source });
    }
    groups.set(key, g);
  };

  let snapshotKeyword = "";
  let snapshotTargetId: string | null = opts.targetId ?? null;
  if (latestSnap) {
    snapshotTargetId = latestSnap.target_id ?? snapshotTargetId;
    if (snapshotTargetId) {
      const target = await db
        .prepare("SELECT keyword_text, locale FROM seo_keyword_targets WHERE id = ?")
        .bind(snapshotTargetId)
        .first<{ keyword_text: string; locale: string }>();
      if (target) {
        snapshotKeyword = target.keyword_text;
      }
    }
    const { results: items } = await db
      .prepare(
        `SELECT title FROM seo_snapshot_items
         WHERE snapshot_id = ? AND result_type IN ('people_also_ask', 'related_search')
         ORDER BY position ASC`,
      )
      .bind(latestSnap.id)
      .all<{ title: string }>();
    for (const it of items) {
      addQuestion(snapshotKeyword, it.title, `snapshot:${latestSnap.id}`, snapshotTargetId);
    }
  }

  for (const a of compArticles) {
    const themes = [...parseStringArray(a.headings_json), ...parseStringArray(a.topics_json)];
    for (const theme of themes) {
      addQuestion(a.first_seen_keyword || snapshotKeyword, theme, `competitor_article:${a.id}`, snapshotTargetId);
    }
  }

  for (const g of groups.values()) {
    const keyword = g.keyword || g.questions[0].text;
    const title =
      g.questions.length === 1 ? g.questions[0].text : `${keyword} 未回答问题（${g.questions.length} 个）`;
    if (await opportunityExists(db, "unanswered_question", title)) {
      skippedExisting += 1;
      continue;
    }
    const sections: OutlineSection[] = g.questions.map((q) => ({
      h2: q.text,
      points: [`直接回答该问题，给出可核实的结论与依据。`, `与竞品已覆盖内容对比，写出 JB8.ai 的独立角度与补充信息。`],
    }));
    const sources = [...new Set(g.questions.map((q) => q.source))];
    const score = opportunityScore({
      volumeScore: isSeedKeyword(keyword, locale) ? 40 : 25,
      // 缺口强度分：每缺口问题 5 分，上限 30。
      gapScore: Math.min(30, g.questions.length * 5),
      winnabilityScore,
      commercialScore: commercialScoreFor(keyword, platformNames),
    });
    const id = await insertOpportunity(db, {
      keywordTargetId: g.targetId,
      gapType: "unanswered_question",
      title,
      outlineJson: buildOutline(title, sections, sources),
      score,
      createdFrom: latestSnap ? `snapshot:${latestSnap.id}` : `snapshot:${today}`,
    });
    created.push(id);
  }

  /* ---------- ② 不完整的品牌测评 ---------- */
  const { results: reviewed } = await db
    .prepare(
      `SELECT DISTINCT platform_card_slug AS slug FROM cms_articles
       WHERE status = 'published' AND platform_card_slug != ''`,
    )
    .bind()
    .all<{ slug: string }>();
  const reviewedSlugs = new Set(reviewed.map((r) => r.slug));
  for (const p of platformRows) {
    if (reviewedSlugs.has(p.slug)) continue;
    const title = `${p.name} 评测`;
    if (await opportunityExists(db, "incomplete_review", title)) {
      skippedExisting += 1;
      continue;
    }
    const sections: OutlineSection[] = [
      { h2: `${p.name} 是什么`, points: [`平台定位、支持的业务与适用人群。`] },
      { h2: "牌照与合规", points: [`牌照信息以官网与监管机构公开信息为准，逐条核实。`] },
      { h2: "费用与提现", points: [`费率、提现速度与限额，以官网最新说明为准。`] },
      { h2: "客服与体验", points: [`客服渠道、响应与使用体验。`] },
    ];
    const score = opportunityScore({
      volumeScore: isSeedKeyword(p.name, locale) ? 40 : 25,
      gapScore: 5,
      winnabilityScore,
      commercialScore: 10,
    });
    const id = await insertOpportunity(db, {
      keywordTargetId: null,
      gapType: "incomplete_review",
      title,
      outlineJson: buildOutline(title, sections, [`platforms:${today}`]),
      score,
      createdFrom: `platforms:${today}`,
    });
    created.push(id);
  }

  return { created, skippedExisting };
}

/**
 * 采纳机会：生成 cms_article_topics 行（status='idea'），回填 topic_id，
 * 机会行 status='adopted'。仅 status='new' 的机会可采纳。
 */
export async function adoptOpportunity(db: D1Like, opportunityId: string, userId: string): Promise<string> {
  const opp = await db
    .prepare("SELECT id, title, gap_type, created_from, status FROM seo_opportunities WHERE id = ?")
    .bind(opportunityId)
    .first<{ id: string; title: string; gap_type: string; created_from: string; status: string }>();
  if (!opp) throw new Error("机会不存在");
  if (opp.status !== "new") throw new Error("该机会已处理，不可重复采纳");
  const topicId = newId("cmstopic");
  const now = nowIso();
  await db
    .prepare(
      `INSERT INTO cms_article_topics (id, title, category, angle, target_platform, keywords, intent, sources, status, assigned_to, due_date, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, '', ?, '', ?, 'idea', '', NULL, ?, ?, ?)`,
    )
    .bind(
      topicId,
      opp.title,
      opp.gap_type === "incomplete_review" ? "platform-review" : "news",
      opp.gap_type,
      opp.title,
      opp.created_from,
      userId,
      now,
      now,
    )
    .run();
  await db
    .prepare("UPDATE seo_opportunities SET status = 'adopted', topic_id = ?, updated_at = ? WHERE id = ?")
    .bind(topicId, now, opportunityId)
    .run();
  return topicId;
}

/**
 * 丢弃机会：reason 必填（API 层亦校验），机会行 status='dropped'。
 * 丢弃原因记审计（API 层），本表无原因字段，不另加列。
 */
export async function dropOpportunity(db: D1Like, opportunityId: string, reason: string): Promise<void> {
  if (!reason || !reason.trim()) throw new Error("丢弃须填写理由");
  const opp = await db
    .prepare("SELECT id, status FROM seo_opportunities WHERE id = ?")
    .bind(opportunityId)
    .first<{ id: string; status: string }>();
  if (!opp) throw new Error("机会不存在");
  if (opp.status !== "new") throw new Error("该机会已处理，不可重复丢弃");
  await db
    .prepare("UPDATE seo_opportunities SET status = 'dropped', updated_at = ? WHERE id = ?")
    .bind(nowIso(), opportunityId)
    .run();
}
