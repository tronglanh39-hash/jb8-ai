/**
 * JB8.ai — SEO 原创检测（免费部分一期，Step 6）。
 *
 * 一期实现第 1–2 项（竞品文字相似度、自有文章重复度）；第 3–5 项
 * （结构相似度 / 来源核验 / 图片版权检查）二期，本文件只写占位结果，
 * 人工审核环节以检查清单先行。
 *
 * 语料红线（G3）：竞品对照只用结构化字段拼接（title + description +
 * headings_json + topics_json），绝不拉取、不存储竞品整页正文；
 * details_json 只存截断命中片段（每片段 ≤120 字）与对照 URL。
 *
 * 阈值均为初值待校准（threshold_version='v1-initial'，见 lib/seo/types.ts）：
 * 第 1 项 >0.25 高、0.15–0.25 中、<0.15 低；
 * 第 2 项 >0.30 高、0.20–0.30 中、<0.20 低。
 */
import { newId, nowIso, type D1Like } from "@/lib/d1";
import {
  ORIGINALITY_NOTICE,
  THRESHOLD_VERSION,
  maxRisk,
  type OriginalityItemResult,
  type OriginalityReport,
  type SeoCheckType,
  type SeoRiskLevel,
} from "./types";

/** 停用词：中文虚词 + 英文常见虚词（相似度计算时剔除，不计入分词统计）。 */
const STOPWORDS = new Set([
  // 中文虚词（初值表，校准时可扩充）
  "的", "了", "是", "在", "和", "与", "或", "等", "及", "为", "有", "个",
  "也", "都", "就", "还", "对", "将", "可以", "应该", "通过", "作为", "以及",
  "这", "那", "其", "它", "他", "她", "们", "之", "于", "被", "把", "从",
  "向", "到", "以", "但", "而", "且", "若", "如", "则", "所", "很", "更",
  "最", "不", "没", "无", "每", "各", "该", "此", "上", "下", "中", "内",
  // 英文虚词
  "the", "a", "an", "and", "or", "of", "to", "in", "on", "for", "with",
  "is", "are", "was", "were", "be", "been", "by", "at", "as", "it", "its",
  "this", "that", "these", "those", "from", "into", "about", "over", "after",
  "before", "between", "through", "during", "under", "per", "via",
]);

/**
 * 分词：中文按字切分、英文按单词切分（小写），剔除停用词与空白。
 * 中文连续字符先按字拆开；英文单词（字母/数字）整体保留。
 */
export function tokenize(text: string): string[] {
  const chunks = text.toLowerCase().match(/[\u4e00-\u9fff]+|[a-z0-9]+/g) ?? [];
  const tokens: string[] = [];
  for (const chunk of chunks) {
    if (/^[\u4e00-\u9fff]+$/.test(chunk)) {
      for (const ch of chunk) {
        if (!STOPWORDS.has(ch)) tokens.push(ch);
      }
    } else if (!STOPWORDS.has(chunk)) {
      tokens.push(chunk);
    }
  }
  return tokens;
}

/** n 元 shingle 的 Jaccard 相似度（n 默认 3；任一文本为空时为 0）。 */
export function shingleJaccard(a: string, b: string, n = 3): number {
  const ta = tokenize(a);
  const tb = tokenize(b);
  if (ta.length === 0 || tb.length === 0) return 0;
  const shingles = (tokens: string[]): Set<string> => {
    const out = new Set<string>();
    if (tokens.length < n) {
      out.add(tokens.join(" "));
      return out;
    }
    for (let i = 0; i + n <= tokens.length; i++) out.add(tokens.slice(i, i + n).join(" "));
    return out;
  };
  const sa = shingles(ta);
  const sb = shingles(tb);
  let inter = 0;
  for (const s of sa) if (sb.has(s)) inter++;
  const union = sa.size + sb.size - inter;
  return union === 0 ? 0 : inter / union;
}

/** TF-IDF cosine 相似度（双文档语料；任一文本为空时为 0）。 */
export function tfidfCosine(a: string, b: string): number {
  const ta = tokenize(a);
  const tb = tokenize(b);
  if (ta.length === 0 || tb.length === 0) return 0;
  const count = (tokens: string[]): Map<string, number> => {
    const m = new Map<string, number>();
    for (const t of tokens) m.set(t, (m.get(t) ?? 0) + 1);
    return m;
  };
  const ca = count(ta);
  const cb = count(tb);
  const vocab = new Set([...ca.keys(), ...cb.keys()]);
  // 双文档 idf：df=1 时 ln(3/2)+1，df=2 时 1。
  const idf = (df: number): number => Math.log(3 / (df + 1)) + 1;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const term of vocab) {
    const dfa = ca.has(term) ? 1 : 0;
    const dfb = cb.has(term) ? 1 : 0;
    const w = idf(dfa + dfb);
    const va = ((ca.get(term) ?? 0) / ta.length) * w;
    const vb = ((cb.get(term) ?? 0) / tb.length) * w;
    dot += va * vb;
    na += va * va;
    nb += vb * vb;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/** 两文本相似度：shingle Jaccard 与 TF-IDF cosine 取较高者。 */
export function textSimilarity(a: string, b: string): number {
  return Math.max(shingleJaccard(a, b), tfidfCosine(a, b));
}

function round4(x: number): number {
  return Math.round(x * 10000) / 10000;
}

function parseJsonStrings(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item === "string") {
        if (item.trim()) out.push(item);
      } else if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        const text = rec.text ?? rec.title ?? rec.name ?? "";
        if (typeof text === "string" && text.trim()) out.push(text);
      }
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * 竞品语料拼接：title + description + headings 文本 + topics，
 * 绝不含整页正文（seo_competitor_articles 本身无正文字段）。
 */
export function buildCompetitorCorpus(article: {
  title: string;
  description: string;
  headings_json: string;
  topics_json: string;
}): string {
  const parts = [
    article.title,
    article.description,
    ...parseJsonStrings(article.headings_json),
    ...parseJsonStrings(article.topics_json),
  ].filter((p) => p.trim() !== "");
  return parts.join("\n");
}

/** 命中片段：取正文中与对照语料 token 重合度最高的句子，截断至 ≤120 字。 */
function bestSnippet(body: string, corpus: string): string {
  const corpusTokens = new Set(tokenize(corpus));
  const segments = body
    .split(/[\n。！？!?；;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  let best = "";
  let bestOverlap = -1;
  for (const seg of segments) {
    const tokens = tokenize(seg);
    let overlap = 0;
    for (const t of new Set(tokens)) if (corpusTokens.has(t)) overlap++;
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      best = seg;
    }
  }
  const picked = best || body.replace(/\s+/g, " ").trim();
  return Array.from(picked).slice(0, 120).join("");
}

/** 阈值初值待校准（第 1 项 >0.25 高、0.15–0.25 中；第 2 项 >0.30 高、0.20–0.30 中）。 */
function riskFor(score: number, high: number, medium: number): SeoRiskLevel {
  if (score > high) return "high";
  if (score >= medium) return "medium";
  return "low";
}

const THRESHOLD_NOTES: Record<string, string> = {
  competitor_text:
    "初值待校准：阈值 >0.25 高、0.15–0.25 中、<0.15 低（v1-initial）",
  self_duplication:
    "初值待校准：阈值 >0.30 高、0.20–0.30 中、<0.20 低（v1-initial）",
  structure: "初值待校准：阈值 >0.60 高、0.40–0.60 中、<0.40 低（v1-initial，二期实现）",
  source: "初值待校准：任一“未核实”即 block（二期实现）",
  image: "初值待校准：无来源/授权不明即 block（二期实现）",
};

interface MatchHit {
  url: string;
  score: number;
  snippet: string;
}

const PHASE2_PLACEHOLDER: Record<string, string> = {
  structure: "二期实现，一期人工清单先行",
  source: "二期实现，一期人工清单先行",
  image: "二期实现，一期人工清单先行",
};

function placeholderItem(checkType: SeoCheckType): OriginalityItemResult {
  return {
    check_type: checkType,
    score: 0,
    risk_level: "low",
    details: {
      note: PHASE2_PLACEHOLDER[checkType],
      threshold_version: THRESHOLD_VERSION,
      threshold_note: THRESHOLD_NOTES[checkType],
      notice: ORIGINALITY_NOTICE,
    },
  };
}

/**
 * 运行一次原创检测并写入 seo_originality_checks（每项一行，共 5 行）。
 * 无译文（无翻译行或 body_markdown 为空）时返回 overall_risk='block'，
 * 且不写任何检测行。
 */
export async function runOriginalityCheck(
  db: D1Like,
  articleId: string,
  locale: string,
): Promise<OriginalityReport & { reason?: string }> {
  const checkedAt = nowIso();
  const tr = await db
    .prepare("SELECT body_markdown FROM cms_article_translations WHERE article_id = ? AND locale = ?")
    .bind(articleId, locale)
    .first<{ body_markdown: string }>();
  const body = (tr?.body_markdown ?? "").trim();
  if (!body) {
    return {
      article_id: articleId,
      locale,
      items: [],
      overall_risk: "block",
      checked_at: checkedAt,
      reason: "无可检测的译文",
    };
  }

  // 第 1 项：竞品文字相似度（TOP10 竞品，按 fetched_at/created_at 倒序取 10）。
  const { results: competitorRows } = await db
    .prepare(
      "SELECT id, url, title, description, headings_json, topics_json FROM seo_competitor_articles " +
        "ORDER BY COALESCE(fetched_at, created_at) DESC LIMIT 10",
    )
    .all<{
      id: string;
      url: string;
      title: string;
      description: string;
      headings_json: string;
      topics_json: string;
    }>();
  const matches1: MatchHit[] = [];
  let best1: MatchHit = { url: "", score: 0, snippet: "" };
  for (const row of competitorRows) {
    const corpus = buildCompetitorCorpus(row);
    if (!corpus.trim()) continue;
    const score = round4(textSimilarity(body, corpus));
    const hit: MatchHit = { url: row.url, score, snippet: bestSnippet(body, corpus) };
    matches1.push(hit);
    if (score > best1.score) best1 = hit;
  }
  matches1.sort((x, y) => y.score - x.score);
  const score1 = best1.score;
  const risk1 = riskFor(score1, 0.25, 0.15);
  const item1: OriginalityItemResult = {
    check_type: "competitor_text",
    score: score1,
    risk_level: risk1,
    details: {
      threshold_version: THRESHOLD_VERSION,
      threshold_note: THRESHOLD_NOTES.competitor_text,
      notice: ORIGINALITY_NOTICE,
      compared_count: competitorRows.length,
      best_match: best1.url ? best1 : null,
      matches: matches1.slice(0, 3),
    },
  };

  // 第 2 项：自有文章重复度（站内同语言已发布文章，排除自身）。
  const { results: ownRows } = await db
    .prepare(
      "SELECT a.id AS id, a.slug AS slug, t.body_markdown AS body_markdown FROM cms_articles a " +
        "JOIN cms_article_translations t ON t.article_id = a.id AND t.locale = ? " +
        "WHERE a.status = 'published' AND a.id != ?",
    )
    .bind(locale, articleId)
    .all<{ id: string; slug: string; body_markdown: string }>();
  const matches2: MatchHit[] = [];
  let best2: MatchHit = { url: "", score: 0, snippet: "" };
  for (const row of ownRows) {
    const other = (row.body_markdown ?? "").trim();
    if (!other) continue;
    const score = round4(textSimilarity(body, other));
    const url = `/${locale}/articles/${row.slug}`;
    const hit: MatchHit = { url, score, snippet: bestSnippet(body, other) };
    matches2.push(hit);
    if (score > best2.score) best2 = hit;
  }
  matches2.sort((x, y) => y.score - x.score);
  const score2 = best2.score;
  const risk2 = riskFor(score2, 0.3, 0.2);
  const item2: OriginalityItemResult = {
    check_type: "self_duplication",
    score: score2,
    risk_level: risk2,
    details: {
      threshold_version: THRESHOLD_VERSION,
      threshold_note: THRESHOLD_NOTES.self_duplication,
      notice: ORIGINALITY_NOTICE,
      compared_count: ownRows.length,
      best_match: best2.url ? best2 : null,
      matches: matches2.slice(0, 3),
    },
  };

  // 第 3–5 项：二期占位。
  const item3 = placeholderItem("structure");
  const item4 = placeholderItem("source");
  const item5 = placeholderItem("image");

  const items: OriginalityItemResult[] = [item1, item2, item3, item4, item5];
  const overallRisk = items.reduce<SeoRiskLevel>(
    (acc, item) => maxRisk(acc, item.risk_level),
    "low",
  );

  // 总体风险写入第 1 项行的 details_json（发布拦截只读第 1 项行即可取总体风险）。
  (item1.details as Record<string, unknown>).overall_risk = overallRisk;

  // 逐项写检测行；passed（总体是否通过）只记在第 1 项行上。
  for (const [index, item] of items.entries()) {
    await db
      .prepare(
        "INSERT INTO seo_originality_checks (id, article_id, locale, check_type, score, risk_level, details_json, checked_at, checked_by, passed) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(
        newId("seoorig"),
        articleId,
        locale,
        item.check_type,
        item.score,
        item.risk_level,
        JSON.stringify(item.details),
        checkedAt,
        "system",
        index === 0 && overallRisk === "low" ? 1 : 0,
      )
      .run();
  }

  return { article_id: articleId, locale, items, overall_risk: overallRisk, checked_at: checkedAt };
}

function isMissingTableError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e ?? "");
  return /no such table/i.test(msg);
}

/**
 * 发布拦截关：三处挂接点（单篇 PATCH / publish-due / batch）共用，逻辑只写一次。
 * 读该文章该语言最新一次检测的第 1 项行（按 checked_at 倒序）。
 */
export async function checkPublishGate(
  db: D1Like,
  articleId: string,
  locale: string,
): Promise<{ allowed: boolean; reason?: string }> {
  let latest: {
    risk_level: string;
    details_json: string;
    checked_at: string;
  } | null;
  try {
    latest = await db
      .prepare(
        "SELECT risk_level, details_json, checked_at FROM seo_originality_checks " +
          "WHERE article_id = ? AND locale = ? AND check_type = 'competitor_text' " +
          "ORDER BY checked_at DESC LIMIT 1",
      )
      .bind(articleId, locale)
      .first<{ risk_level: string; details_json: string; checked_at: string }>();
  } catch (e) {
    if (isMissingTableError(e)) {
      return { allowed: false, reason: "原创检测未就绪：请先应用 migration-061" };
    }
    throw e;
  }
  if (!latest) {
    return { allowed: false, reason: "尚未完成原创检测，请先运行检测" };
  }
  let overall: string = latest.risk_level;
  try {
    const details = JSON.parse(latest.details_json) as Record<string, unknown>;
    if (typeof details.overall_risk === "string") overall = details.overall_risk;
  } catch {
    // details_json 解析失败时退回本项风险等级。
  }
  const article = await db
    .prepare("SELECT updated_at FROM cms_articles WHERE id = ?")
    .bind(articleId)
    .first<{ updated_at: string }>();
  if (article?.updated_at && Date.parse(article.updated_at) > Date.parse(latest.checked_at)) {
    return { allowed: false, reason: "文章在检测后有更新，请重新检测" };
  }
  if (overall === "high" || overall === "block") {
    return { allowed: false, reason: "原创检测风险为 high/block，请修改后重新检测" };
  }
  if (overall === "medium") {
    const review = await db
      .prepare(
        "SELECT id FROM cms_article_reviews WHERE article_id = ? AND verdict = 'approved' " +
          "ORDER BY created_at DESC LIMIT 1",
      )
      .bind(articleId)
      .first<{ id: string }>();
    if (!review) {
      return { allowed: false, reason: "中等风险须人工复核通过后才能发布" };
    }
    return { allowed: true };
  }
  return { allowed: true };
}
