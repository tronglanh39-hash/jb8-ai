/**
 * 榜单审核页 server action 提示中英文（⑤-L 小 lane）。
 *
 * 机制（照 evaluation 页先例：app/admin/evaluation/page.tsx 是 "use client"，
 * ok 提示在客户端用客户端解析出的词典拼出）：
 * - server action 不在服务端拼提示文案——服务端无 document，resolveAdminLocale()
 *   恒回退中文；action 只把“键 + 参数”经 redirect 传给客户端（?ok=<key>&okp=<p> /
 *   ?err=<key>&errp=<p>），由客户端组件 ReviewNotice 按自身词典拼出文案。
 * - err 提示在调用处映射：lib 返回的中文错误原文（requireAdmin / lib/leaderboard.ts）
 *   在这里映射为词典键，不改 lib 共享原文；未命中的原文原样透传（key "raw"），永不吞错。
 * - 本文件为纯模块：只 import type 词典类型，不引任何 lib 运行时，客户端可安全 import。
 */
import type { AdminDict } from "@/lib/admin-i18n";

export type ReviewNoticeKind = "ok" | "err";

/** 操作提示引用：服务端 action 经 redirect 传给客户端的最小信号。 */
export interface ReviewNoticeRef {
  kind: ReviewNoticeKind;
  key: string;
  param?: string;
}

/** ok 提示键（与词典 leaderboardReview 已有函数同名，参数为分类 / slug）。 */
export const REVIEW_OK_KEYS = [
  "whitelistAdded",
  "whitelistRemoved",
  "reviewSubmitted",
  "reviewApproved",
  "reviewRejected",
] as const;

/** lib 错误原文 → 词典 errors 键：静态串精确匹配。 */
const ERR_EXACT: Record<string, string> = {
  数据库未接通: "dbNotConnected",
  未登录: "notLoggedIn",
  无权操作该模块: "noModulePermission",
  "白名单/审核表不存在：请先应用 migration-053。": "missingTable",
  "榜单卡要点须为 4 条（优点与缺点混列）。": "highlightsMustBeFour",
  "每条要点须含种类（优点/缺点）与文字。": "highlightIncomplete",
  "每条要点须标注优点（pro）或缺点（con）。": "highlightKind",
  "要点文字不可为空。": "highlightEmpty",
  "单条要点不超过 120 字。": "highlightTooLong",
  "4 条要点须混列优缺点：至少 1 条优点与至少 1 条缺点（含缺点直写，不只写优点）。": "highlightsMixed",
  "platform_slug 为必填。": "slugRequired",
  "平台表不存在，无法送审。": "platformTableMissing",
  "decision 须为 approved 或 rejected。": "decisionInvalid",
  "驳回须填写原因（记审计）。": "rejectReasonRequired",
  "通过前须先提交合规的 4 条要点（含至少 1 条缺点），请先重新送审。": "needValidHighlights",
};

/** lib 错误原文 → 词典 errors 键：前缀匹配，参数为前缀后的原文后缀。 */
const ERR_PREFIX: Array<[string, string]> = [
  ["读取白名单失败：", "readWhitelistFailed"],
  ["读取平台失败：", "readPlatformFailed"],
  ["读取审核记录失败：", "readReviewFailed"],
];

/** lib 错误原文 → 词典 errors 键：正则匹配，参数为第一个捕获组。 */
const ERR_PATTERN: Array<[RegExp, string]> = [
  // 末尾 。 在模板里，不进参数（否则词典函数再补一个 。 会成双句号）。
  [/^分类不在白名单可选范围：(.+)。$/, "categoryOutOfRange"],
  [/^分类 (.+) 不在白名单中，无需移除。$/, "categoryNotWhitelisted"],
  [/^平台不存在：(.+)。$/, "platformNotFound"],
  [/^该平台没有送审记录：(.+)，请先提交送审（含 4 条要点）。$/, "noReviewRecord"],
  [/^榜单卡要点须正好 4 条，当前为 (\d+) 条。$/, "highlightsCount"],
];

/**
 * 把 lib 返回的中文错误原文映射为词典 err 键（调用处处理，不改 lib）。
 * 未命中任何模式时返回 { key: "raw", param: error }，客户端原样展示原文。
 */
export function toErrNotice(error: string): ReviewNoticeRef {
  const exact = ERR_EXACT[error];
  if (exact) return { kind: "err", key: exact };
  for (const [prefix, key] of ERR_PREFIX) {
    if (error.startsWith(prefix)) return { kind: "err", key, param: error.slice(prefix.length) };
  }
  for (const [re, key] of ERR_PATTERN) {
    const m = re.exec(error);
    if (m) return { kind: "err", key, param: m[1] };
  }
  return { kind: "err", key: "raw", param: error };
}

/**
 * 客户端按自身词典拼出提示文案（t 由调用方用 resolveAdminLocale() 客户端解析）。
 * 未知键原样返回 key 本身：旧链接（?ok=<已拼好的文案>）仍能展示原文，不静默丢提示。
 */
export function resolveReviewNoticeText(
  t: AdminDict["leaderboardReview"],
  kind: ReviewNoticeKind,
  key: string,
  param?: string,
): string {
  if (kind === "ok") {
    switch (key) {
      case "whitelistAdded":
        return t.whitelistAdded(param ?? "");
      case "whitelistRemoved":
        return t.whitelistRemoved(param ?? "");
      case "reviewSubmitted":
        return t.reviewSubmitted(param ?? "");
      case "reviewApproved":
        return t.reviewApproved(param ?? "");
      case "reviewRejected":
        return t.reviewRejected(param ?? "");
      default:
        return key;
    }
  }
  switch (key) {
    case "raw":
      return param ?? "";
    case "dbNotConnected":
      return t.errors.dbNotConnected;
    case "notLoggedIn":
      return t.errors.notLoggedIn;
    case "noModulePermission":
      return t.errors.noModulePermission;
    case "missingTable":
      return t.errors.missingTable;
    case "highlightsMustBeFour":
      return t.errors.highlightsMustBeFour;
    case "highlightsCount":
      return t.errors.highlightsCount(Number(param ?? "0") || 0);
    case "highlightIncomplete":
      return t.errors.highlightIncomplete;
    case "highlightKind":
      return t.errors.highlightKind;
    case "highlightEmpty":
      return t.errors.highlightEmpty;
    case "highlightTooLong":
      return t.errors.highlightTooLong;
    case "highlightsMixed":
      return t.errors.highlightsMixed;
    case "slugRequired":
      return t.errors.slugRequired;
    case "platformTableMissing":
      return t.errors.platformTableMissing;
    case "decisionInvalid":
      return t.errors.decisionInvalid;
    case "rejectReasonRequired":
      return t.errors.rejectReasonRequired;
    case "needValidHighlights":
      return t.errors.needValidHighlights;
    case "categoryOutOfRange":
      return t.errors.categoryOutOfRange(param ?? "");
    case "readWhitelistFailed":
      return t.errors.readWhitelistFailed(param ?? "");
    case "readPlatformFailed":
      return t.errors.readPlatformFailed(param ?? "");
    case "readReviewFailed":
      return t.errors.readReviewFailed(param ?? "");
    case "categoryNotWhitelisted":
      return t.errors.categoryNotWhitelisted(param ?? "");
    case "platformNotFound":
      return t.errors.platformNotFound(param ?? "");
    case "noReviewRecord":
      return t.errors.noReviewRecord(param ?? "");
    default:
      return key;
  }
}
