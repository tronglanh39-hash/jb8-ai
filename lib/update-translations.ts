/**
 * 平台动态多语言翻译（evaluation_update_translations，迁移 080，2026-12-03）。
 *
 * 设计（CTO 2026-12-03 定，方案 a）：入库/发布时翻译一次、按语种存行、
 * 读取回退原文；绝不在请求路径翻译（保“10 秒内可见”实时规则）。
 * 提供方：Workers AI @cf/meta/m2m100-1.2b（lib/workers-ai.ts），无 MyMemory
 * 回退——回退即原文。源语种用 lib/translate.ts 的离线检测（fallback 传 "en"：
 * 拉丁字母短标题无停用词命中时更可能是英文，而中文文本恒触发 CJK 模式，
 * 不会误落到 fallback）。
 *
 * 写路径：
 * - 导入（批量）/ 发布（单条）时同步译完：每条动态译除源语种外的 9 个语种
 *   （标题 + 摘要各一次调用；摘要为空不调 AI；zh-CN 源文的 zh-TW 行直接抄
 *   原文、反之亦然，不调 AI——模型无繁简区分码）。每请求最多同步译 2 条
 *   （免费计划每请求 50 子请求上限；单条最多 18 次 AI 调用），超出部分插
 *   pending 行，由定时扫补译。AI 不可用 / 翻译失败时记 failed 行、发布本身
 *   不阻塞（try/catch 全程兜底）。
 * - 定时扫（lib/worker-scheduled.ts，每 30 分钟）：补译最近 7 天内已发布、
 *   尚缺 published 译文的官方动态，每次最多 2 条（失败行亦重试）。
 * - 已有 published 行的语种不再重译（幂等；重导入/重发布不浪费神经元）。
 *
 * 读路径：getUpdateTranslations 按语种批量取 published 行；
 * getLiveFeaturedUpdates 用译文覆盖标题/摘要，缺行回退原文。
 * 迁移未应用（缺表）时读写一律静默降级（返回空 / 跳过），不抛错。
 */
import type { D1Like } from "./d1";
import { LOCALES, type Locale } from "./i18n";
import { detectTextLanguage } from "./translate";
import { translateText, type AiBinding } from "./workers-ai";

export const UPDATE_TRANSLATION_PROVIDER = "workers-ai";
/** 每条动态的目标语种数（除源语种外的全部 9 个语种）。 */
export const UPDATE_TRANSLATION_TARGET_COUNT = 9;
/** 导入/发布请求内同步翻译的动态条数上限（子请求预算，见文件头）。 */
export const UPDATE_TRANSLATION_MAX_SYNC_ITEMS_PER_REQUEST = 2;
/** 定时扫每次最多补译的动态条数。 */
export const UPDATE_TRANSLATION_SWEEP_MAX_ITEMS = 2;
/** 定时扫只处理最近 N 天内发布的动态（旧动态不进流，不浪费神经元）。 */
export const UPDATE_TRANSLATION_SWEEP_WINDOW_DAYS = 7;

export interface UpdateTranslationInput {
  id: number;
  title: string;
  summary: string | null;
}

export interface UpdateTranslationOutcome {
  /** AI 译完并入库的语种。 */
  translated: string[];
  /** 直接抄原文入库的语种（zh-CN ↔ zh-TW）。 */
  copied: string[];
  /** AI 失败记 failed 行的语种。 */
  failed: string[];
  /** true = 翻译表未建（迁移 080 未应用），本次跳过。 */
  skipped: boolean;
}

/** 除源语种外的全部目标语种（恒为 9 个）。 */
export function targetLocalesFor(sourceLocale: Locale): Locale[] {
  return (LOCALES as readonly Locale[]).filter((l) => l !== sourceLocale);
}

/**
 * 检测动态源语种（标题 + 摘要联合检测，fallback "en"——见文件头）。
 * 返回值恒为 LOCALES 之一。
 */
export function detectUpdateSourceLocale(title: string, summary?: string | null): Locale {
  const text = `${title ?? ""}\n${summary ?? ""}`.trim();
  return detectTextLanguage(text, "en") as Locale;
}

/** zh-CN ↔ zh-TW 互抄（模型无繁简区分码，不调 AI）。 */
function isZhCopyPair(sourceLocale: Locale, targetLocale: Locale): boolean {
  return (
    (sourceLocale === "zh-CN" && targetLocale === "zh-TW") ||
    (sourceLocale === "zh-TW" && targetLocale === "zh-CN")
  );
}

interface LocaleOutcome {
  target: Locale;
  kind: "translated" | "copied" | "failed";
  title: string;
  summary: string;
  error: string | null;
}

/**
 * 同步翻译一条动态到全部目标语种并入库（INSERT OR REPLACE，幂等）。
 * 已有 published 行的语种跳过；AI 失败记 failed 行；表未建时 skipped=true。
 * 全程不抛错（调用方发布流程不受翻译影响）。
 */
export async function translateUpdateToAllLocales(
  ai: AiBinding,
  db: D1Like,
  update: UpdateTranslationInput,
): Promise<UpdateTranslationOutcome> {
  const empty: UpdateTranslationOutcome = {
    translated: [],
    copied: [],
    failed: [],
    skipped: false,
  };
  const title = (update.title ?? "").trim();
  if (!title) return empty;
  const summary = (update.summary ?? "").slice(0, 200);
  const source = detectUpdateSourceLocale(title, summary);
  let existing: Set<string>;
  try {
    const { results } = await db
      .prepare(
        `SELECT locale FROM evaluation_update_translations
         WHERE update_id = ? AND status = 'published'`,
      )
      .bind(update.id)
      .all<{ locale: string }>();
    existing = new Set(results.map((r) => r.locale));
  } catch {
    return { ...empty, skipped: true };
  }
  const targets = targetLocalesFor(source).filter((l) => !existing.has(l));
  if (targets.length === 0) return empty;
  const outcomes: LocaleOutcome[] = await Promise.all(
    targets.map(async (target): Promise<LocaleOutcome> => {
      if (isZhCopyPair(source, target)) {
        return { target, kind: "copied", title, summary, error: null };
      }
      const tTitle = await translateText(ai, title, source, target);
      if (tTitle === null) {
        return {
          target,
          kind: "failed",
          title: "",
          summary: "",
          error: "AI_TRANSLATE_FAILED",
        };
      }
      // 摘要译失败时用原文摘要兜底（标题已译出，行仍可用），不整行记失败。
      const tSummary = summary.trim()
        ? ((await translateText(ai, summary, source, target)) ?? summary)
        : "";
      return { target, kind: "translated", title: tTitle, summary: tSummary, error: null };
    }),
  );
  try {
    await db.batch(
      outcomes.map((o) =>
        db
          .prepare(
            `INSERT OR REPLACE INTO evaluation_update_translations
             (update_id, locale, title, summary, source_locale, status, provider, error, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, 'workers-ai', ?, datetime('now'))`,
          )
          .bind(
            update.id,
            o.target,
            o.kind === "failed" ? "" : o.title,
            o.kind === "failed" ? "" : o.summary,
            source,
            o.kind === "failed" ? "failed" : "published",
            o.error,
          ),
      ),
    );
  } catch {
    return { ...empty, failed: targets as string[], skipped: false };
  }
  return {
    translated: outcomes.filter((o) => o.kind === "translated").map((o) => o.target),
    copied: outcomes.filter((o) => o.kind === "copied").map((o) => o.target),
    failed: outcomes.filter((o) => o.kind === "failed").map((o) => o.target),
    skipped: false,
  };
}

/**
 * 为一条动态插 pending 行（AI 不可用 / 同步预算超限时用；定时扫消费）。
 * 已有行（任意状态）不覆盖。返回新插的行数；表未建时返回 0，不抛错。
 */
export async function enqueueUpdateTranslations(
  db: D1Like,
  update: UpdateTranslationInput,
): Promise<number> {
  const title = (update.title ?? "").trim();
  if (!title) return 0;
  const source = detectUpdateSourceLocale(title, update.summary);
  const targets = targetLocalesFor(source);
  try {
    const results = await db.batch(
      targets.map((target) =>
        db
          .prepare(
            `INSERT OR IGNORE INTO evaluation_update_translations
             (update_id, locale, title, summary, source_locale, status, provider)
             VALUES (?, ?, '', '', ?, 'pending', 'workers-ai')`,
          )
          .bind(update.id, target, source),
      ),
    );
    let inserted = 0;
    for (const r of results) {
      const changes = (r as { meta?: { changes?: number } }).meta?.changes;
      if (typeof changes === "number") inserted += changes;
    }
    return inserted;
  } catch {
    return 0;
  }
}

/**
 * 定时扫：补译最近 N 天内已发布、尚缺 published 译文的官方动态。
 * 每次最多处理 maxItems 条（默认 2）。AI 不可用时返回 ok:false；
 * 表未建时 skipped，不抛错。
 */
export async function sweepUpdateTranslations(
  ai: AiBinding | null,
  db: D1Like,
  opts: { maxItems?: number; windowDays?: number } = {},
): Promise<{
  ok: boolean;
  checked: number;
  translated: number;
  failed: number;
  skipped?: string;
}> {
  const maxItems = opts.maxItems ?? UPDATE_TRANSLATION_SWEEP_MAX_ITEMS;
  const windowDays = opts.windowDays ?? UPDATE_TRANSLATION_SWEEP_WINDOW_DAYS;
  if (!ai) return { ok: false, checked: 0, translated: 0, failed: 0, skipped: "AI_UNAVAILABLE" };
  const cutoff = new Date(Date.now() - windowDays * 24 * 3600 * 1000).toISOString();
  // D1 压量：原相关子查询 `(SELECT COUNT(*) ... WHERE t.update_id = u.id ...)`
  // 对每个候选行全扫一次 published 译文索引（约 659 行/次），每轮约 1,696 行。
  // 改为候选先取 + 一次批量 COUNT：候选按发布时间倒序分页取（每页 20），一次
  // `GROUP BY update_id` 批量数已发布译文，JS 里筛出缺译文的前 maxItems 条。
  // 选中顺序、条数上限、窗口与原 SQL 完全一致（分页循环保证一页内完整行多时
  // 继续往旧翻，不会少译）；缺表时同样返回 TABLE_MISSING。
  const CHUNK = 20;
  const rows: Array<{ id: number; title: string; summary: string | null }> = [];
  try {
    let cursor: { publishedAt: string; id: number } | null = null;
    while (rows.length < Math.max(maxItems, 1)) {
      const conds = ["u.status = 'published'", "u.kind = 'official'", "u.published_at >= ?"];
      const args: unknown[] = [cutoff];
      if (cursor) {
        conds.push("(u.published_at < ? OR (u.published_at = ? AND u.id < ?))");
        args.push(cursor.publishedAt, cursor.publishedAt, cursor.id);
      }
      const { results } = await db
        .prepare(
          `SELECT u.id, u.title, u.summary, u.published_at AS publishedAt FROM evaluation_updates u
           WHERE ${conds.join(" AND ")}
           ORDER BY u.published_at DESC, u.id DESC LIMIT ?`,
        )
        .bind(...args, CHUNK)
        .all<{ id: number; title: string; summary: string | null; publishedAt: string }>();
      if (results.length === 0) break;
      const ids = results.map((r) => r.id);
      const placeholders = ids.map(() => "?").join(",");
      const { results: counts } = await db
        .prepare(
          `SELECT update_id, COUNT(*) AS c FROM evaluation_update_translations
           WHERE update_id IN (${placeholders}) AND status = 'published' GROUP BY update_id`,
        )
        .bind(...ids)
        .all<{ update_id: number; c: number }>();
      const publishedCount = new Map(counts.map((r) => [Number(r.update_id), Number(r.c)]));
      for (const r of results) {
        if (rows.length >= Math.max(maxItems, 1)) break;
        if ((publishedCount.get(r.id) ?? 0) < UPDATE_TRANSLATION_TARGET_COUNT) {
          rows.push({ id: r.id, title: r.title, summary: r.summary });
        }
      }
      const last = results[results.length - 1];
      cursor = { publishedAt: String(last.publishedAt), id: Number(last.id) };
      if (results.length < CHUNK) break;
    }
  } catch {
    return { ok: false, checked: 0, translated: 0, failed: 0, skipped: "TABLE_MISSING" };
  }
  let translated = 0;
  let failed = 0;
  for (const row of rows) {
    const out = await translateUpdateToAllLocales(ai, db, {
      id: row.id,
      title: row.title,
      summary: row.summary,
    });
    if (out.skipped) return { ok: false, checked: rows.length, translated, failed, skipped: "TABLE_MISSING" };
    translated += out.translated.length + out.copied.length;
    failed += out.failed.length;
  }
  return { ok: true, checked: rows.length, translated, failed };
}

/**
 * 读路径：批量取一批动态在某语种的已发布译文（update_id → 标题/摘要）。
 * 缺行（未译 / 表未建）时 Map 里无该 id，调用方回退原文，不抛错。
 */
export async function getUpdateTranslations(
  db: D1Like | null,
  updateIds: number[],
  locale: string,
): Promise<Map<number, { title: string; summary: string }>> {
  const out = new Map<number, { title: string; summary: string }>();
  if (!db || !locale || updateIds.length === 0) return out;
  try {
    const placeholders = updateIds.map(() => "?").join(",");
    const { results } = await db
      .prepare(
        `SELECT update_id, title, summary FROM evaluation_update_translations
         WHERE status = 'published' AND locale = ? AND update_id IN (${placeholders})`,
      )
      .bind(locale, ...updateIds)
      .all<{ update_id: number; title: string; summary: string }>();
    for (const r of results) {
      out.set(Number(r.update_id), {
        title: String(r.title ?? ""),
        summary: String(r.summary ?? ""),
      });
    }
  } catch {
    return out;
  }
  return out;
}
