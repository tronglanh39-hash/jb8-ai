/**
 * JB8.ai — 日期 / 数字 / 摘要格式化（P1 L-3 / L-5，语言与社区组）。
 *
 * 规则：
 * - 日期时间一律用 Intl.DateTimeFormat(locale, …)，不再写
 *   `locale === "en" ? "en-US" : "zh-CN"` 二元三元；十语言各取其
 *   本地格式（ar 为 RTL 语言环境下的本地日期，数字按 locale 走）。
 *   例外：explorer 内的时间时区显示由 E 组负责，本文件不碰。
 * - 数字一律用 Intl.NumberFormat(locale) 做千分位。
 * - 摘要截断按句/词边界截断并加省略号，CJK 同样适用（见
 *   truncateAtBoundary：先找句末标点，再找词/分句边界，都找不到
 *   才在上限处硬切；绝不在句中把词切成两半还不加省略号）。
 */

const SENTENCE_END = /[。！？.!?；;\n]/;
const CLAUSE_END = /[。、，,：:；;！？.!?\n]/;

/** 无效日期返回 null（调用方不渲染该行，绝不显示 "Invalid Date"）。 */
export function parseDate(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** 短日期：如 en 11/30/2026、zh-CN 2026/11/30、ar 30/11/2026。 */
export function formatDate(
  value: string | number | Date | null | undefined,
  locale: string,
): string | null {
  const d = parseDate(value);
  if (!d) return null;
  try {
    return new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "numeric",
      day: "numeric",
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

/** 日期 + 时间（评论/帖子时间戳用）。 */
export function formatDateTime(
  value: string | number | Date | null | undefined,
  locale: string,
): string | null {
  const d = parseDate(value);
  if (!d) return null;
  try {
    return new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 16).replace("T", " ");
  }
}

/** 数字千分位（浏览/点赞/评论/积分等展示数都走这里）。 */
export function formatNumber(value: number | null | undefined, locale: string): string {
  const n = typeof value === "number" && Number.isFinite(value) ? value : 0;
  try {
    return new Intl.NumberFormat(locale).format(n);
  } catch {
    return String(n);
  }
}

/**
 * 按句/词边界截断摘要并加省略号。
 * - 长度 ≤ maxLen 时原样返回（不加省略号）。
 * - 先把连续空白折成一个空格；再在 maxLen 内找最后一个句末标点
 *   （。！？.!?；;），有则截到该标点后（含标点）；
 * - 没有句末标点时，找最后一个词边界：拉丁文找空格，CJK 找分句标点
 *   （、，。：）；边界太靠前（< maxLen * 0.5）时不采用，避免摘要过短；
 * - 都找不到时在 maxLen 处硬切。截断后统一加 "…"。
 * - 绝不返回空字符串：输入空白时返回 ""，调用方自行决定是否渲染。
 */
export function truncateAtBoundary(text: string, maxLen = 200): string {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (!clean || clean.length <= maxLen) return clean;
  const head = clean.slice(0, maxLen);
  // 1) 句末标点：截到最后一个句末标点之后（含标点）。
  let cut = -1;
  for (let i = head.length - 1; i >= 0; i--) {
    if (SENTENCE_END.test(head[i])) {
      cut = i + 1;
      break;
    }
  }
  if (cut > 0) return `${head.slice(0, cut).trimEnd()}…`;
  // 2) 词/分句边界：空格或 CJK 分句标点；太靠前则不用。
  for (let i = head.length - 1; i >= Math.floor(maxLen * 0.5); i--) {
    const ch = head[i];
    if (ch === " " || CLAUSE_END.test(ch)) {
      cut = ch === " " ? i : i + 1;
      break;
    }
  }
  if (cut > 0) return `${head.slice(0, cut).trimEnd()}…`;
  // 3) 无边界可找：上限硬切 + 省略号。
  return `${head.trimEnd()}…`;
}

/** truncateAtBoundary 的别名（社区摘要调用方语义更直观）。 */
export const truncateSummary = truncateAtBoundary;
