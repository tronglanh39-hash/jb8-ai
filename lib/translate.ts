/**
 * JB8.ai 自动翻译 — MyMemory 免费接口（无密钥）。
 *
 * 提供方：https://api.mymemory.translated.net/get（GET，q + langpair）。
 * 限制（必须如实告知，见 docs/TRANSLATION.md）：
 * - 匿名调用约 5000 字符/天，超限返回 429 / "YOU USED ALL AVAILABLE FREE
 *   TRANSLATIONS"；质量为免费机器翻译水平，仅作初稿，重要内容须人工审校。
 * - Google / DeepL 均未接入（无密钥），本模块不声称接入。
 *
 * 术语表保护：翻译前把 glossary（protected=1）里的词替换为占位符
 * __JB8TERM<n>__，译完再还原；占位符本身不参与翻译。
 * 缓存：同一（entity, field, 源文, 目标语言）已有 done 的 job 直接复用，
 * 不重复调接口。已 reviewed 的译文绝不被自动翻译覆盖：translateEntity
 * 遇到 reviewed 的同实体/字段/目标语言记录时直接返回该译文，不建新 job。
 */
import { getDb, newId, nowIso, type D1Like } from "./d1";

export const TRANSLATION_PROVIDER = "mymemory";
export const MYMEMORY_ENDPOINT = "https://api.mymemory.translated.net/get";
/** 整改后支持的 9 语言（越南语 vi 已按 2026-11-25 整改文件移除）。 */
export const SUPPORTED_TRANSLATION_LOCALES = [
  "zh-CN",
  "zh-TW",
  "en",
  "ko",
  "ja",
  "ar",
  "th",
  "es",
  "fr",
  "ru",
] as const;
export type TranslationLocale = (typeof SUPPORTED_TRANSLATION_LOCALES)[number];

export function isSupportedTranslationLocale(value: string): value is TranslationLocale {
  return (SUPPORTED_TRANSLATION_LOCALES as readonly string[]).includes(value);
}

/**
 * 免费离线语言检测（P1 L-2：发帖语言自动检测）。
 *
 * 不调任何付费服务、不调外部接口：只按 Unicode 书写系统 + 高频
 * 停用词打分，零成本、零配额。准确度说明（诚实标注，不夸大）：
 * - CJK/谚文/假名/阿拉伯/泰文/西里尔书写系统可高置信度判定；
 * - 拉丁字母文本用英/西/法停用词打分，分数接近或无命中时回退
 *   调用方传入的 fallback（通常是发帖页面语言）；zh-CN / zh-TW
 *   之间不靠字形硬分（简繁混用普遍），同样以 fallback 定。
 * 返回值恒为 SUPPORTED_TRANSLATION_LOCALES 之一。
 */
const SCRIPT_PATTERNS: Array<{ re: RegExp; locale: TranslationLocale }> = [
  { re: /[\u3040-\u309f\u30a0-\u30ff]/, locale: "ja" },
  { re: /[\uac00-\ud7a3]/, locale: "ko" },
  { re: /[\u0600-\u06ff]/, locale: "ar" },
  { re: /[\u0e00-\u0e7f]/, locale: "th" },
  { re: /[\u0400-\u04ff]/, locale: "ru" },
  { re: /[\u4e00-\u9fff]/, locale: "zh-CN" },
];

const LATIN_STOPWORDS: Array<{ words: string[]; locale: TranslationLocale }> = [
  { words: [" the ", " and ", " is ", " are ", " you ", " this ", " that ", " with ", " for ", " not "], locale: "en" },
  { words: [" el ", " la ", " los ", " las ", " de ", " que ", " en ", " es ", " por ", " con "], locale: "es" },
  { words: [" le ", " la ", " les ", " de ", " des ", " est ", " une ", " dans ", " pour ", " pas "], locale: "fr" },
];

export function detectTextLanguage(
  text: string,
  fallback: string | null | undefined = "zh-CN",
): TranslationLocale {
  const clean = (text ?? "").trim();
  const fb: TranslationLocale = isSupportedTranslationLocale(fallback ?? "")
    ? (fallback as TranslationLocale)
    : "zh-CN";
  if (!clean) return fb;
  for (const { re, locale } of SCRIPT_PATTERNS) {
    if (re.test(clean)) return locale;
  }
  // 拉丁字母：停用词打分；最高分须 ≥2 且领先 ≥1，否则回退 fallback。
  const hay = ` ${clean.toLowerCase().replace(/[^a-zà-ÿ\s']/g, " ")} `;
  const scores = LATIN_STOPWORDS.map(({ words, locale }) => ({
    locale,
    score: words.reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0),
  })).sort((a, b) => b.score - a.score);
  if (scores[0].score >= 2 && scores[0].score > scores[1].score) return scores[0].locale;
  return fb;
}


/** D1 无绑定 / 读不到 glossary 时的内置术语表（与 lib/d1.ts 种子一致）。 */export const FALLBACK_GLOSSARY: string[] = [
  "JB8.ai", "Binance", "OKX", "Bybit", "Coinbase", "Kraken", "Upbit", "Bitget",
  "KuCoin", "Gate.io", "Cwallet", "1inch", "Pancake", "GMX", "Uniswap",
  "Hyperliquid", "TokenPocket", "imToken", "MetaMask", "Aster",
  "BC.GAME", "Stake", "Shuffle", "Thrill", "BetFury", "Betpanda",
  "Rainbet", "Cloudbet", "Dexsport", "Roobet", "BTC", "ETH", "USDT", "TRX",
  "BNB", "SOL", "Etherscan", "CoinGecko", "CoinMarketCap", "DefiLlama",
  "DEX Screener", "DappRadar", "CryptoPanic", "Telegram", "TikTok", "YouTube",
  "X", "Facebook", "Instagram", "Threads", "WhatsApp",
];

export interface TranslationJobInput {
  entity: string;
  entityId: string;
  field: string;
  sourceLocale: string;
  targetLocale: string;
  sourceText: string;
}

export interface TranslationJobRow {
  id: string;
  entity: string;
  entity_id: string;
  field: string;
  source_locale: string;
  target_locale: string;
  source_text: string;
  translated_text: string;
  status: "pending" | "done" | "failed" | "reviewed";
  provider: string;
  error: string;
  created_at: string;
  updated_at: string;
}

export interface TranslateResult {
  translatedText: string;
  provider: string;
  /** 是否命中缓存 / 已审校的译文（未调用翻译接口）。 */
  cached: boolean;
  /** 是否直接返回了已 reviewed 的译文。 */
  fromReviewed: boolean;
  jobId: string | null;
  /** done | failed（failed 时 translatedText 为空，error 记原因，job 可重试）。 */
  status: "done" | "failed";
  error?: string;
  /** 本次执行（非缓存命中时）翻译成功后的前台同步结果；缓存/已审校路径不触发同步。 */
  sync?: SyncResult;
}

/** 读术语表（D1 glossary，protected=1）；无 D1 或读失败时用内置表。 */
export async function getGlossaryTerms(db: D1Like | null): Promise<string[]> {
  if (!db) return [...FALLBACK_GLOSSARY];
  try {
    const { results } = await db
      .prepare("SELECT term FROM glossary WHERE protected = 1 ORDER BY length(term) DESC")
      .all<{ term: string }>();
    const terms = results.map((r) => r.term).filter(Boolean);
    return terms.length > 0 ? terms : [...FALLBACK_GLOSSARY];
  } catch {
    return [...FALLBACK_GLOSSARY];
  }
}

function placeholderFor(index: number): string {
  return `__JB8TERM${index}__`;
}

/** 把术语替换为占位符（按词长降序，先换长词，避免短词截断长词）。 */
export function protectTerms(
  text: string,
  terms: string[],
): { protectedText: string; placeholders: Map<string, string> } {
  const placeholders = new Map<string, string>();
  let out = text;
  const sorted = [...terms].sort((a, b) => b.length - a.length);
  sorted.forEach((term, i) => {
    if (!term || !out.includes(term)) return;
    const ph = placeholderFor(i);
    placeholders.set(ph, term);
    out = out.split(term).join(ph);
  });
  return { protectedText: out, placeholders };
}

/** 把占位符还原为术语。 */
export function restoreTerms(text: string, placeholders: Map<string, string>): string {
  let out = text;
  for (const [ph, term] of placeholders) {
    out = out.split(ph).join(term);
  }
  return out;
}

const MAX_CHUNK_CHARS = 450;

/** 按句切分长文本（MyMemory GET 请求不宜过长），单句超长时硬切。 */
export function splitIntoChunks(text: string, maxLen = MAX_CHUNK_CHARS): string[] {
  if (text.length <= maxLen) return [text];
  const parts = text.split(/(?<=[。！？.!?\n])\s*/).filter((p) => p.length > 0);
  const chunks: string[] = [];
  let cur = "";
  for (const part of parts) {
    if (part.length > maxLen) {
      if (cur) chunks.push(cur);
      for (let i = 0; i < part.length; i += maxLen) chunks.push(part.slice(i, i + maxLen));
      cur = "";
      continue;
    }
    if (cur.length + part.length > maxLen) {
      chunks.push(cur);
      cur = part;
    } else {
      cur += part;
    }
  }
  if (cur) chunks.push(cur);
  return chunks.length > 0 ? chunks : [text];
}

interface MyMemoryResponse {
  responseData?: { translatedText?: string; match?: number };
  responseStatus?: number;
  responseDetails?: string;
}

/** 调一次 MyMemory（单段文本）。失败抛 Error，由调用方记为 job failed。 */
export async function translateWithMyMemory(
  text: string,
  sourceLocale: string,
  targetLocale: string,
): Promise<string> {
  const url =
    `${MYMEMORY_ENDPOINT}?q=${encodeURIComponent(text)}` +
    `&langpair=${encodeURIComponent(sourceLocale)}|${encodeURIComponent(targetLocale)}`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new Error(
      `MyMemory 请求失败：${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (res.status === 429) {
    throw new Error("MyMemory 免费额度已用完（429，匿名约 5000 字符/天），请稍后再试。");
  }
  if (!res.ok) {
    throw new Error(`MyMemory 请求失败：HTTP ${res.status}`);
  }
  const json = (await res.json()) as MyMemoryResponse;
  const translated = json.responseData?.translatedText ?? "";
  if (
    json.responseStatus !== 200 ||
    !translated ||
    /MYMEMORY WARNING|QUERY LENGTH LIMIT EXCEEDED|NO QUERY SPECIFIED/i.test(translated)
  ) {
    throw new Error(
      `MyMemory 翻译失败：${json.responseDetails || translated || `responseStatus=${json.responseStatus ?? "?"}`}`,
    );
  }
  return translated;
}

/** 带术语保护的全文翻译（不写库；写库走 translateEntity）。 */
export async function translateText(
  sourceText: string,
  sourceLocale: string,
  targetLocale: string,
  opts: { db?: D1Like | null; glossary?: string[] } = {},
): Promise<{ translatedText: string; provider: string }> {
  if (!sourceText.trim()) return { translatedText: sourceText, provider: TRANSLATION_PROVIDER };
  const terms = opts.glossary ?? (await getGlossaryTerms(opts.db ?? getDb()));
  const { protectedText, placeholders } = protectTerms(sourceText, terms);
  const chunks = splitIntoChunks(protectedText);
  const out: string[] = [];
  for (const chunk of chunks) {
    out.push(await translateWithMyMemory(chunk, sourceLocale, targetLocale));
  }
  return { translatedText: restoreTerms(out.join(""), placeholders), provider: TRANSLATION_PROVIDER };
}

function rowToJob(row: TranslationJobRow): TranslationJobRow {
  return row;
}

/** 查同一（entity, field, 源文, 目标语言）已 done 的缓存 job（不限 entity_id）。 */
export async function findCachedTranslation(
  db: D1Like,
  input: TranslationJobInput,
): Promise<TranslationJobRow | null> {
  const row = await db
    .prepare(
      "SELECT * FROM translation_jobs WHERE entity = ? AND field = ? AND source_text = ? AND target_locale = ? AND status = 'done' ORDER BY updated_at DESC LIMIT 1",
    )
    .bind(input.entity, input.field, input.sourceText, input.targetLocale)
    .first<TranslationJobRow>();
  return row ? rowToJob(row) : null;
}

/** 查同一实体/字段/目标语言已 reviewed 的译文（绝不被自动翻译覆盖）。 */
export async function findReviewedTranslation(
  db: D1Like,
  input: TranslationJobInput,
): Promise<TranslationJobRow | null> {
  const row = await db
    .prepare(
      "SELECT * FROM translation_jobs WHERE entity = ? AND entity_id = ? AND field = ? AND target_locale = ? AND status = 'reviewed' ORDER BY updated_at DESC LIMIT 1",
    )
    .bind(input.entity, input.entityId, input.field, input.targetLocale)
    .first<TranslationJobRow>();
  return row ? rowToJob(row) : null;
}

export async function getTranslationJob(db: D1Like, id: string): Promise<TranslationJobRow | null> {
  const row = await db
    .prepare("SELECT * FROM translation_jobs WHERE id = ?")
    .bind(id)
    .first<TranslationJobRow>();
  return row ?? null;
}

export async function createTranslationJob(
  db: D1Like,
  input: TranslationJobInput,
): Promise<TranslationJobRow> {
  const id = newId("trjob");
  const now = nowIso();
  await db
    .prepare(
      "INSERT INTO translation_jobs (id, entity, entity_id, field, source_locale, target_locale, source_text, translated_text, status, provider, error, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, '', 'pending', ?, '', ?, ?)",
    )
    .bind(
      id,
      input.entity,
      input.entityId,
      input.field,
      input.sourceLocale,
      input.targetLocale,
      input.sourceText,
      TRANSLATION_PROVIDER,
      now,
      now,
    )
    .run();
  const job = await getTranslationJob(db, id);
  if (!job) throw new Error("翻译任务创建后读取失败");
  return job;
}

/**
 * 同步落库结果（P7 §32）：翻译成功后，把译文写进前台内容表。
 * - attempted：是否尝试同步（仅已知 entity + 支持字段才尝试）。
 * - applied：是否已写进前台表。
 * - target：写进的目标，如 platform_translations(<platform_id>, ar).description。
 * - skipped：未尝试 / 未应用的原因（community_post 走缓存、未知 entity、
 *   不支持字段、已人工审校保护、空译文、前台实体不存在）。
 * - error：同步写库失败时的错误。同步失败不影响 job 本身（job 仍为 done），
 *   由调用方写审计 + 响应里带回，不静默丢。
 */
export interface SyncResult {
  attempted: boolean;
  applied: boolean;
  target?: string;
  skipped?: string;
  error?: string;
}

/** 前台内容表同步目标。表名/列名全部来自本配置（白名单），不拼用户输入。 */
interface SyncTarget {
  table: string;
  idColumn: string;
  /** 可同步的字段（job.field 必须在其中）。 */
  fields: readonly string[];
  /** 新建行时 name/title 的来源表与列（品牌名不翻译，沿用原文）。 */
  baseTable: string;
  baseIdColumn: string;
  baseNameColumn: string;
  /** 新建行时 name/title 的目标列名。 */
  nameColumn: string;
}

const SYNC_TARGETS: Record<string, SyncTarget> = {
  platform: {
    table: "platform_translations",
    idColumn: "platform_id",
    fields: ["name", "tagline", "description"],
    baseTable: "platforms",
    baseIdColumn: "id",
    baseNameColumn: "name",
    nameColumn: "name",
  },
  fun_site: {
    table: "fun_site_translations",
    idColumn: "site_id",
    fields: ["title", "summary"],
    baseTable: "fun_sites",
    baseIdColumn: "id",
    baseNameColumn: "title",
    nameColumn: "title",
  },
};

/**
 * 把一个已 done 的翻译任务同步到前台内容表（幂等）。
 * - platform / fun_site：按字段 upsert 对应翻译行（status='published'，
 *   reviewed=0，与 scripts/translate-ar.mjs 双写口径一致）；已存在行只改
 *   本次字段，其余字段不动；新建行 name/title 沿用前台原文，其余可译字段
 *   留空（前台读路径逐字段回退原文，空值不遮挡）。
 * - community_post：无前台表，走 translateEntity 缓存直出，不写表。
 * - 未知 entity / 不支持字段：跳过（不抛错、不写库）。
 * - 目标行 reviewed=1（已人工审校）：不覆盖，跳过并留痕。
 * - 前台实体不存在：不建孤儿翻译行，跳过并留痕。
 * 同步写库失败时返回 error，不抛错（调用方负责写审计）。
 */
export async function syncTranslationToFrontend(
  db: D1Like,
  job: TranslationJobRow,
): Promise<SyncResult> {
  // community_post 无前台表：译文走 translateEntity 缓存直出，无需写表。
  if (job.entity === "community_post") {
    return {
      attempted: false,
      applied: false,
      skipped: "community_post has no frontend table; translation is served directly from the translateEntity cache",
    };
  }
  const target = SYNC_TARGETS[job.entity];
  if (!target) {
    return { attempted: false, applied: false, skipped: `Unknown entity: ${job.entity}` };
  }
  if (!target.fields.includes(job.field)) {
    return {
      attempted: false,
      applied: false,
      skipped: `Unsupported field: ${job.entity}.${job.field}`,
    };
  }
  const text = (job.translated_text ?? "").trim();
  if (!text) {
    return { attempted: false, applied: false, skipped: "Translated text is empty" };
  }
  const targetLabel = `${target.table}(${job.entity_id}, ${job.target_locale}).${job.field}`;
  try {
    // 已人工审校的行不覆盖（reviewed=1 是人工审校标记）。
    const existing = await db
      .prepare(
        `SELECT reviewed FROM ${target.table} WHERE ${target.idColumn} = ? AND locale = ?`,
      )
      .bind(job.entity_id, job.target_locale)
      .first<{ reviewed: number }>();
    if (existing && existing.reviewed === 1) {
      return {
        attempted: true,
        applied: false,
        target: targetLabel,
        skipped: "Target row already human-reviewed (reviewed=1); not overwriting",
      };
    }
    if (existing) {
      await db
        .prepare(
          `UPDATE ${target.table} SET ${job.field} = ?, updated_at = ? WHERE ${target.idColumn} = ? AND locale = ?`,
        )
        .bind(text, nowIso(), job.entity_id, job.target_locale)
        .run();
      return { attempted: true, applied: true, target: targetLabel };
    }
    // 新建行：先确认前台实体存在，不给不存在的实体建孤儿翻译行。
    const base = await db
      .prepare(
        `SELECT ${target.baseNameColumn} FROM ${target.baseTable} WHERE ${target.baseIdColumn} = ?`,
      )
      .bind(job.entity_id)
      .first<Record<string, string>>();
    if (!base) {
      return {
        attempted: true,
        applied: false,
        target: targetLabel,
        skipped: `Frontend entity does not exist: ${target.baseTable}(${job.entity_id})`,
      };
    }
    const allFields = [...new Set([target.nameColumn, ...target.fields])];
    const values: Record<string, string> = {};
    for (const f of allFields) {
      values[f] = f === job.field ? text : f === target.nameColumn ? (base[target.baseNameColumn] ?? "") : "";
    }
    const cols = [target.idColumn, "locale", ...allFields, "status", "reviewed", "updated_at"];
    await db
      .prepare(
        `INSERT INTO ${target.table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
      )
      .bind(
        job.entity_id,
        job.target_locale,
        ...allFields.map((f) => values[f]),
        "published",
        0,
        nowIso(),
      )
      .run();
    return { attempted: true, applied: true, target: targetLabel };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[jb8 translate] Failed to sync to frontend table ${targetLabel}: ${message}`);
    return { attempted: true, applied: false, target: targetLabel, error: message.slice(0, 500) };
  }
}

/**
 * 执行一个已创建的 job：先查缓存（命中则直接写 done，不调接口），否则调
 * MyMemory；成功写 done，失败写 failed（error 字段记原因，可重试）。
 * job 已是 reviewed 时直接返回，不做任何改动。
 * 成功时把译文同步到前台内容表（P7 §32，见 syncTranslationToFrontend）；
 * 同步失败不影响 job 状态（job 仍为 done，失败记在返回的 sync 里）。
 */
export interface RunTranslationJobResult {
  job: TranslationJobRow;
  sync: SyncResult;
}

export async function runTranslationJob(db: D1Like, jobId: string): Promise<RunTranslationJobResult> {
  const job = await getTranslationJob(db, jobId);
  if (!job) throw new Error(`翻译任务不存在：${jobId}`);
  if (job.status === "reviewed") {
    return {
      job,
      sync: { attempted: false, applied: false, skipped: "job already reviewed; no changes made" },
    };
  }
  const input: TranslationJobInput = {
    entity: job.entity,
    entityId: job.entity_id,
    field: job.field,
    sourceLocale: job.source_locale,
    targetLocale: job.target_locale,
    sourceText: job.source_text,
  };
  const cached = await findCachedTranslation(db, input).catch(() => null);
  if (cached && cached.id !== job.id) {
    await db
      .prepare("UPDATE translation_jobs SET translated_text = ?, status = 'done', error = '', updated_at = ? WHERE id = ?")
      .bind(cached.translated_text, nowIso(), job.id)
      .run();
    const done = (await getTranslationJob(db, job.id)) ?? job;
    const sync = await syncTranslationToFrontend(db, done);
    return { job: done, sync };
  }
  try {
    const { translatedText } = await translateText(
      job.source_text,
      job.source_locale,
      job.target_locale,
      { db },
    );
    await db
      .prepare("UPDATE translation_jobs SET translated_text = ?, status = 'done', error = '', updated_at = ? WHERE id = ?")
      .bind(translatedText, nowIso(), job.id)
      .run();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db
      .prepare("UPDATE translation_jobs SET status = 'failed', error = ?, updated_at = ? WHERE id = ?")
      .bind(message.slice(0, 500), nowIso(), job.id)
      .run();
  }
  const updated = (await getTranslationJob(db, job.id)) ?? job;
  if (updated.status !== "done") {
    return {
      job: updated,
      sync: { attempted: false, applied: false, skipped: "Translation failed; nothing synced" },
    };
  }
  const sync = await syncTranslationToFrontend(db, updated);
  return { job: updated, sync };
}

/**
 * 自动翻译入口（供 POST /api/admin/translate 使用）：
 * 1. 已 reviewed → 直接返回该译文，不建 job、不调接口；
 * 2. 已有 done 缓存 → 直接返回缓存译文，不调接口；
 * 3. 否则建 job 并执行，返回结果（含 jobId 与最终状态）。
 */
export async function translateEntity(
  db: D1Like,
  input: TranslationJobInput,
): Promise<TranslateResult> {
  const reviewed = await findReviewedTranslation(db, input);
  if (reviewed) {
    return {
      translatedText: reviewed.translated_text,
      provider: reviewed.provider || TRANSLATION_PROVIDER,
      cached: true,
      fromReviewed: true,
      jobId: reviewed.id,
      status: "done",
    };
  }
  const cached = await findCachedTranslation(db, input);
  if (cached) {
    return {
      translatedText: cached.translated_text,
      provider: cached.provider || TRANSLATION_PROVIDER,
      cached: true,
      fromReviewed: false,
      jobId: cached.id,
      status: "done",
    };
  }
  const job = await createTranslationJob(db, input);
  const { job: finished, sync } = await runTranslationJob(db, job.id);
  if (finished.status === "failed") {
    return {
      translatedText: "",
      provider: finished.provider || TRANSLATION_PROVIDER,
      cached: false,
      fromReviewed: false,
      jobId: finished.id,
      status: "failed",
      error: finished.error || "翻译失败",
      sync,
    };
  }
  return {
    translatedText: finished.translated_text,
    provider: finished.provider || TRANSLATION_PROVIDER,
    cached: false,
    fromReviewed: false,
    jobId: finished.id,
    status: "done",
    sync,
  };
}

export async function listTranslationJobs(
  db: D1Like,
  filters: { status?: string; entity?: string; targetLocale?: string; limit?: number; offset?: number },
): Promise<TranslationJobRow[]> {
  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 200);
  const offset = Math.max(filters.offset ?? 0, 0);
  const conds: string[] = [];
  const args: unknown[] = [];
  if (filters.status) {
    conds.push("status = ?");
    args.push(filters.status);
  }
  if (filters.entity) {
    conds.push("entity = ?");
    args.push(filters.entity);
  }
  if (filters.targetLocale) {
    conds.push("target_locale = ?");
    args.push(filters.targetLocale);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  const { results } = await db
    .prepare(
      `SELECT * FROM translation_jobs ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    )
    .bind(...args, limit, offset)
    .all<TranslationJobRow>();
  return results;
}
