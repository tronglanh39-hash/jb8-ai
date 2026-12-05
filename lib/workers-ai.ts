/**
 * Cloudflare Workers AI — 实时流自动翻译（迁移 080，2026-12-03）。
 *
 * 提供方：Workers AI `@cf/meta/m2m100-1.2b`（同 Cloudflare 账号、无新密钥）。
 * 免费计划含 10,000 Neurons/天；实测单条短译约 1.1–1.2 Neurons，
 * 满量（约 40 条/天 × 9 语种）约 1,100 Neurons/天，在免费额度内，约 $0.02/天。
 * 2026-12-03 实测：REST API 三组语对（zh→en、ko→en、zh→ja）均 200。
 * 若账号未开通 Workers AI 或模型要求付费计划，getAi() 返回 null，
 * 调用方一律降级（发布不阻塞、译文由定时扫在 AI 可用后补译），不抛错。
 *
 * 注意：仓库未引入 @cloudflare/workers-types，AI 绑定用最小结构类型。
 * `env.AI.run()` 返回模型输出本身（translation 任务为
 * `{ translated_text }`），与 REST API 的 `{ result: {...} }` 包裹不同，
 * 本模块两种形状都接受。
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { Locale } from "./i18n";

/** Workers AI 翻译模型（m2m100-1.2b，覆盖 10 语种）。 */
export const WORKERS_AI_TRANSLATION_MODEL = "@cf/meta/m2m100-1.2b";

/** Workers AI 绑定最小结构（只用到 run）。 */
export interface AiBinding {
  run(model: string, inputs: Record<string, unknown>): Promise<unknown>;
}

/**
 * 取 Workers AI 绑定（请求上下文内经 getCloudflareContext）。
 * 未配置绑定 / 非 Worker 环境时返回 null，调用方降级处理。
 */
export function getAi(): AiBinding | null {
  try {
    const ctx = getCloudflareContext();
    const ai = (ctx.env as unknown as { AI?: AiBinding }).AI;
    return ai ?? null;
  } catch {
    return null;
  }
}

/**
 * m2m100 语种码：模型只有 zh 一个中文码（无繁简区分），zh-CN / zh-TW 均走 zh。
 * 繁简互抄由 lib/update-translations.ts 处理（zh-CN 源文的 zh-TW 行直接抄原文，
 * 不调 AI），此处不做转换。
 */
export const M2M100_LANG: Record<Locale, string> = {
  "zh-CN": "zh",
  "zh-TW": "zh",
  en: "en",
  ja: "ja",
  ko: "ko",
  th: "th",
  es: "es",
  fr: "fr",
  ar: "ar",
  ru: "ru",
};

/**
 * 单段文本翻译。空文本返回 ""（不调 AI）；源语种 == 目标语种返回原文；
 * AI 失败 / 返回异常 / 译文为空时返回 null（调用方记 failed 行，不抛错）。
 * 绝不把错误文本或警告文本当作译文返回。
 */
export async function translateText(
  ai: AiBinding,
  text: string,
  sourceLocale: Locale,
  targetLocale: Locale,
): Promise<string | null> {
  const clean = (text ?? "").trim();
  if (!clean) return "";
  if (sourceLocale === targetLocale) return clean;
  try {
    const res = (await ai.run(WORKERS_AI_TRANSLATION_MODEL, {
      text: clean,
      source_lang: M2M100_LANG[sourceLocale],
      target_lang: M2M100_LANG[targetLocale],
    })) as
      | { translated_text?: unknown; result?: { translated_text?: unknown } }
      | null
      | undefined;
    const out =
      (typeof res?.translated_text === "string" ? res.translated_text : null) ??
      (typeof res?.result?.translated_text === "string"
        ? res.result.translated_text
        : null);
    if (out === null || out.trim() === "") return null;
    return out.trim();
  } catch {
    return null;
  }
}
