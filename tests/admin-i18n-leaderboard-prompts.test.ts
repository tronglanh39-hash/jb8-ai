/**
 * ⑤-L server action 提示中英文小 lane（leaderboard/review）：
 * 服务端 action 只把“键 + 参数”经 redirect 传回，客户端 ReviewNotice 按自身词典拼文案
 * （照 evaluation 页先例）；err 在调用处映射 lib 错误原文，不改 lib。
 * 断言：① errors 分区中英文键齐全；② lib 全部可达错误原文都能映射到键；
 * ③ 中文模式拼出的文案与 lib 原文逐字一致；④ 英文模式 ok/err 提示均无 CJK；
 * ⑤ 未知键原样透传（旧链接兼容）。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N } from "@/lib/admin-i18n";
import {
  LEADERBOARD_CARD_HIGHLIGHT_COUNT,
  LEADERBOARD_HIGHLIGHT_MAX_LENGTH,
  LEADERBOARD_WHITELIST_CATEGORIES,
} from "@/lib/leaderboard";
import {
  resolveReviewNoticeText,
  toErrNotice,
} from "@/app/admin/leaderboard/review/review-notices";

const CJK = /[㐀-鿿豈-﫿]/;

/** errors 分区 23 键：字符串型 15 个、函数型 8 个。 */
const ERR_STRING_KEYS = [
  "dbNotConnected",
  "notLoggedIn",
  "noModulePermission",
  "missingTable",
  "highlightsMustBeFour",
  "highlightIncomplete",
  "highlightKind",
  "highlightEmpty",
  "highlightTooLong",
  "highlightsMixed",
  "slugRequired",
  "platformTableMissing",
  "decisionInvalid",
  "rejectReasonRequired",
  "needValidHighlights",
] as const;
const ERR_FUNCTION_KEYS = [
  "highlightsCount",
  "categoryOutOfRange",
  "readWhitelistFailed",
  "readPlatformFailed",
  "readReviewFailed",
  "categoryNotWhitelisted",
  "platformNotFound",
  "noReviewRecord",
] as const;

/**
 * lib 可达错误原文（按 lib/auth.ts requireAdmin、lib/leaderboard.ts
 * set/removeWhitelistCategory、submit/decideLeaderboardReview、validateCardHighlights
 * 的返回逐条抄录；带参的按 lib 模板拼出）→ 期望映射。
 */
const ERR_CASES: Array<{ lib: string; key: string; param?: string }> = [
  { lib: "数据库未接通", key: "dbNotConnected" },
  { lib: "未登录", key: "notLoggedIn" },
  { lib: "无权操作该模块", key: "noModulePermission" },
  { lib: "白名单/审核表不存在：请先应用 migration-053。", key: "missingTable" },
  { lib: "榜单卡要点须为 4 条（优点与缺点混列）。", key: "highlightsMustBeFour" },
  {
    lib: `榜单卡要点须正好 ${LEADERBOARD_CARD_HIGHLIGHT_COUNT} 条，当前为 3 条。`,
    key: "highlightsCount",
    param: "3",
  },
  { lib: "每条要点须含种类（优点/缺点）与文字。", key: "highlightIncomplete" },
  { lib: "每条要点须标注优点（pro）或缺点（con）。", key: "highlightKind" },
  { lib: "要点文字不可为空。", key: "highlightEmpty" },
  { lib: `单条要点不超过 ${LEADERBOARD_HIGHLIGHT_MAX_LENGTH} 字。`, key: "highlightTooLong" },
  {
    lib: "4 条要点须混列优缺点：至少 1 条优点与至少 1 条缺点（含缺点直写，不只写优点）。",
    key: "highlightsMixed",
  },
  { lib: "platform_slug 为必填。", key: "slugRequired" },
  { lib: "平台表不存在，无法送审。", key: "platformTableMissing" },
  { lib: "decision 须为 approved 或 rejected。", key: "decisionInvalid" },
  { lib: "驳回须填写原因（记审计）。", key: "rejectReasonRequired" },
  { lib: "通过前须先提交合规的 4 条要点（含至少 1 条缺点），请先重新送审。", key: "needValidHighlights" },
  {
    lib: `分类不在白名单可选范围：${LEADERBOARD_WHITELIST_CATEGORIES.join(" / ")}。`,
    key: "categoryOutOfRange",
    param: LEADERBOARD_WHITELIST_CATEGORIES.join(" / "),
  },
  { lib: "读取白名单失败：no such table: leaderboard_whitelist", key: "readWhitelistFailed", param: "no such table: leaderboard_whitelist" },
  { lib: "读取平台失败：no such table: platforms", key: "readPlatformFailed", param: "no such table: platforms" },
  { lib: "读取审核记录失败：no such table: leaderboard_reviews", key: "readReviewFailed", param: "no such table: leaderboard_reviews" },
  { lib: "分类 cex 不在白名单中，无需移除。", key: "categoryNotWhitelisted", param: "cex" },
  { lib: "平台不存在：nope。", key: "platformNotFound", param: "nope" },
  {
    lib: "该平台没有送审记录：binance，请先提交送审（含 4 条要点）。",
    key: "noReviewRecord",
    param: "binance",
  },
];

/** ok 键：中文模式拼出的文案须与旧版服务端拼出的逐字一致。 */
const OK_CASES: Array<{ key: string; param: string; zh: string }> = [
  { key: "whitelistAdded", param: "cex", zh: "分类 cex 已加入白名单（已记审计）。" },
  { key: "whitelistRemoved", param: "cex", zh: "分类 cex 已移出白名单，该分类平台即刻下榜（已记审计）。" },
  { key: "reviewSubmitted", param: "binance", zh: "binance 已提交送审（待审核，暂不上榜；已记审计）。" },
  { key: "reviewApproved", param: "binance", zh: "binance 审核通过，已可上榜（已记审计）。" },
  { key: "reviewRejected", param: "binance", zh: "binance 已驳回，不上榜（已记审计）。" },
];

describe("⑤-L server action 提示中英文（leaderboard/review）", () => {
  it("errors 分区中英文键齐全、字符串非空、函数为函数", () => {
    const zh = ADMIN_I18N.zh.leaderboardReview.errors as Record<string, unknown>;
    const en = ADMIN_I18N.en.leaderboardReview.errors as Record<string, unknown>;
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
    expect(Object.keys(zh).sort()).toEqual([...ERR_STRING_KEYS, ...ERR_FUNCTION_KEYS].sort());
    for (const k of ERR_STRING_KEYS) {
      expect(typeof zh[k], `zh.errors.${k}`).toBe("string");
      expect((zh[k] as string).length, `zh.errors.${k}`).toBeGreaterThan(0);
      expect(typeof en[k], `en.errors.${k}`).toBe("string");
      expect((en[k] as string).length, `en.errors.${k}`).toBeGreaterThan(0);
      expect(en[k], `en.errors.${k}`).not.toBe(zh[k]);
    }
    for (const k of ERR_FUNCTION_KEYS) {
      expect(typeof zh[k], `zh.errors.${k}`).toBe("function");
      expect(typeof en[k], `en.errors.${k}`).toBe("function");
    }
  });

  it("lib 常量与映射口径一致（4 条 / 120 字）", () => {
    expect(LEADERBOARD_CARD_HIGHLIGHT_COUNT).toBe(4);
    expect(LEADERBOARD_HIGHLIGHT_MAX_LENGTH).toBe(120);
  });

  it("toErrNotice：lib 全部可达错误原文映射到键，未命中原样透传", () => {
    for (const c of ERR_CASES) {
      const ref = toErrNotice(c.lib);
      expect(ref.kind, c.lib).toBe("err");
      expect(ref.key, c.lib).toBe(c.key);
      expect(ref.param, c.lib).toBe(c.param);
    }
    const unknown = toErrNotice("某未知错误");
    expect(unknown).toEqual({ kind: "err", key: "raw", param: "某未知错误" });
  });

  it("中文模式：ok/err 提示与旧版逐字一致", () => {
    const zh = ADMIN_I18N.zh.leaderboardReview;
    for (const c of ERR_CASES) {
      expect(resolveReviewNoticeText(zh, "err", c.key, c.param), c.lib).toBe(c.lib);
    }
    for (const c of OK_CASES) {
      expect(resolveReviewNoticeText(zh, "ok", c.key, c.param), c.key).toBe(c.zh);
    }
  });

  it("英文模式：ok/err 提示均为英文、无 CJK、非空", () => {
    const en = ADMIN_I18N.en.leaderboardReview;
    const zh = ADMIN_I18N.zh.leaderboardReview;
    for (const c of ERR_CASES) {
      const text = resolveReviewNoticeText(en, "err", c.key, c.param);
      expect(text.length, `en err ${c.key}`).toBeGreaterThan(0);
      expect(text, `en err ${c.key}`).not.toMatch(CJK);
      expect(text, `en err ${c.key}`).not.toBe(resolveReviewNoticeText(zh, "err", c.key, c.param));
    }
    for (const c of OK_CASES) {
      const text = resolveReviewNoticeText(en, "ok", c.key, c.param);
      expect(text.length, `en ok ${c.key}`).toBeGreaterThan(0);
      expect(text, `en ok ${c.key}`).not.toMatch(CJK);
      expect(text, `en ok ${c.key}`).not.toBe(c.zh);
    }
  });

  it("未知键原样透传（旧链接 ?ok=<已拼好的文案> 仍能展示）", () => {
    const zh = ADMIN_I18N.zh.leaderboardReview;
    const legacy = "分类 cex 已加入白名单（已记审计）。";
    expect(resolveReviewNoticeText(zh, "ok", legacy)).toBe(legacy);
    expect(resolveReviewNoticeText(zh, "err", "某旧错误文案")).toBe("某旧错误文案");
    expect(resolveReviewNoticeText(zh, "err", "raw", "某未知错误原文")).toBe("某未知错误原文");
  });
});
