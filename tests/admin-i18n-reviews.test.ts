/**
 * 后台双语词典 wave ⑤ 第 2 批 H 组（reviews：app/admin/reviews/page.tsx）。
 * 注：tests/admin-i18n.test.ts 由他 lane 持有时，本 lane 测 reviews 分区用独立文件。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N, getAdminDict } from "@/lib/admin-i18n";

describe("后台双语词典 wave ⑤ 第 2 批 H 组（reviews：app/admin/reviews/page.tsx）", () => {
  const SEC = {
    key: "reviews",
    strings: [
      "title", "intro", "tabReviews", "tabReports", "filterStatus", "all",
      "platformSlugLabel", "platformSlugPlaceholder", "searchPlaceholder",
      "reviewsTitleLoading", "reviewsDesc",
      "colPlatform", "colRating", "colBody", "colAuthor", "colStatus",
      "colRepliesReports", "colTime", "colActions",
      "approveBtn", "rejectBtn", "takeDownBtn", "restoreBtn", "replyBtn",
      "cancelReplyBtn", "editReplyBtn", "deleteReplyBtn",
      "emptyReviewsTitle", "emptyReviewsDesc", "emptyReportsTitle", "emptyReportsDesc",
      "replyTitle", "replyLabel", "replyPlaceholder", "publishReplyBtn", "cancelBtn",
      "editReplyTitle", "editReplyNote", "editReplyPlaceholder", "saveEditBtn",
      "deleteReplyTitle", "deleteReplyDesc", "confirmDeleteBtn",
      "approvedMsg", "rejectedMsg", "replyPublishedMsg", "replyEditedMsg",
      "replyDeletedMsg", "loadFailed",
      "reportsTitleLoading", "reportsDesc",
      "colReportedReview", "colReportReason", "colReporter", "colReportStatus",
      "reviewDeleted", "resolveConfirm",
      "resolveHideBtn", "resolveKeepBtn", "dismissReportBtn", "reportHandled",
      "reportDismissedMsg", "reportResolvedHideMsg", "reportResolvedKeepMsg",
    ],
    functions: [
      "counts", "reviewsTitle", "ratingText", "repliesText", "openReportsText",
      "rejectReasonPrompt", "reportsTitle", "reviewStatusText",
    ],
    records: ["statusLabels", "reportStatusLabels"],
  } as const;

  it("reviews 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
    for (const locale of ["zh", "en"] as const) {
      // 经 unknown 中转：分区含函数值，直接 as Record 会触发 TS2352（wave ② 块同款报错）。
      const s = ADMIN_I18N[locale][SEC.key] as unknown as Record<string, unknown>;
      expect(s, `${locale}.${SEC.key}`).toBeTruthy();
      for (const k of SEC.strings) {
        expect(typeof s[k], `${locale}.${SEC.key}.${k}`).toBe("string");
        expect((s[k] as string).length, `${locale}.${SEC.key}.${k}`).toBeGreaterThan(0);
      }
      for (const k of SEC.functions) {
        expect(typeof s[k], `${locale}.${SEC.key}.${k}`).toBe("function");
      }
      for (const k of SEC.records) {
        expect(typeof s[k], `${locale}.${SEC.key}.${k}`).toBe("object");
        expect(Object.keys(s[k] as Record<string, string>).length, `${locale}.${SEC.key}.${k}`).toBeGreaterThan(0);
        for (const [rk, rv] of Object.entries(s[k] as Record<string, string>)) {
          expect(rv.length, `${locale}.${SEC.key}.${k}.${rk}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const k of SEC.strings) {
      const zh = (ADMIN_I18N.zh[SEC.key] as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en[SEC.key] as unknown as Record<string, string>)[k];
      expect(en, `${SEC.key}.${k}`).not.toBe(zh);
    }
    // 记录值逐项不同。
    for (const k of SEC.records) {
      const zh = ADMIN_I18N.zh[SEC.key][k] as Record<string, string>;
      const en = ADMIN_I18N.en[SEC.key][k] as Record<string, string>;
      expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort());
      for (const rk of Object.keys(zh)) {
        expect(en[rk], `${SEC.key}.${k}.${rk}`).not.toBe(zh[rk]);
      }
    }
  });

  it("中文原值抽查（与迁移前页面文案一致）", () => {
    const zh = ADMIN_I18N.zh.reviews;
    expect(zh.title).toBe("评价审核");
    expect(zh.intro).toContain("先审后发");
    expect(zh.statusLabels).toEqual({ pending: "待审核", approved: "已通过", rejected: "已驳回" });
    expect(zh.reportStatusLabels).toEqual({ open: "未处理", reviewing: "处理中", resolved: "已处理", dismissed: "已驳回" });
    expect(zh.approvedMsg).toBe("评价已通过，前台即刻展示并计入评分。");
    expect(zh.rejectedMsg).toBe("评价已驳回。");
    expect(zh.replyPublishedMsg).toBe("官方回复已发布，随评价在前台展示。");
    expect(zh.emptyReviewsTitle).toBe("暂无评价");
    expect(zh.emptyReportsTitle).toBe("暂无举报");
    expect(zh.takeDownBtn).toBe("下架（驳回）");
    expect(zh.restoreBtn).toBe("恢复通过");
  });

  it("插值输出（计数 / 标题 / 评分 / 驳回原因 prompt）", () => {
    const zh = ADMIN_I18N.zh.reviews;
    const en = ADMIN_I18N.en.reviews;
    expect(zh.counts(3, 5, 2, 1)).toBe("待审核 3 条 · 已通过 5 条 · 已驳回 2 条 · 未处理举报 1 条");
    expect(en.counts(3, 5, 2, 1)).toBe("3 pending · 5 approved · 2 rejected · 1 open reports");
    expect(zh.reviewsTitle(12)).toBe("评价（共 12 条）");
    expect(en.reviewsTitle(12)).toBe("Reviews (12 total)");
    expect(zh.reportsTitle(4)).toBe("评价举报（共 4 条）");
    expect(en.reportsTitle(4)).toBe("Review reports (4 total)");
    expect(zh.ratingText(5)).toBe("5分");
    expect(en.ratingText(5)).toBe("5 pts");
    expect(zh.repliesText(2)).toBe("回复 2 条");
    expect(en.repliesText(2)).toBe("2 replies");
    expect(zh.openReportsText(1)).toBe("· 1 条未处理举报");
    expect(en.openReportsText(1)).toBe("· 1 open reports");
    expect(zh.reviewStatusText("已通过")).toBe("评价已通过");
    expect(en.reviewStatusText("Approved")).toBe("Review: Approved");
    // 驳回原因 prompt：必填 + 记审计 + 正文截前 60 字。
    const longBody = "这是一条很长的评价正文，用于核对 prompt 只截前六十个字。" + "补字".repeat(40);
    const promptZh = zh.rejectReasonPrompt(longBody);
    expect(promptZh).toContain("驳回评价的原因（必填，将记入审计）：");
    expect(promptZh).toContain(longBody.slice(0, 60));
    expect(promptZh).not.toContain(longBody.slice(60));
    expect(en.rejectReasonPrompt("hello")).toContain("audit-logged");
    // 页面取词典走同一入口。
    expect(getAdminDict("en").reviews.title).toBe("Review moderation");
    expect(getAdminDict(null).reviews.title).toBe("评价审核");
  });
});
