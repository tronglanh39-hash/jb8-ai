/**
 * 后台双语词典 wave ⑤ 第 2 批 I 组（sites 页：app/admin/sites/page.tsx）。
 * 独立文件：tests/admin-i18n.test.ts 由他 lane 在用，本 lane 不碰。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N } from "@/lib/admin-i18n";

describe("后台双语词典 wave ⑤-2 I 组（sites 页）", () => {
  const STRINGS = [
    "title", "intro", "tabFun", "tabReports", "searchLabel", "searchPlaceholder",
    "statusFilter", "allStatuses", "onlyDeleted", "addFunSite", "addDisabledTitle",
    "editFunSite", "newFunSite", "fieldTitle", "fieldUrl", "urlError", "urlHint",
    "fieldCategory", "categoryHint", "fieldCoverColor", "coverColorHint",
    "coverColorAria", "fieldSort", "fieldSummary", "featured", "save", "cancel",
    "reviewNoteLabel", "reviewNotePlaceholder", "listTitleEmpty", "listDesc",
    "sunsetNotice", "colTitle", "colCategory", "colStatus", "colViews", "colLikes",
    "colSource", "colActions", "restore", "edit", "delete", "emptyFunTitle",
    "emptyFunDesc", "reportListTitleEmpty", "reportListDesc", "colSite", "colReason",
    "colReporter", "colTime", "emptyReportTitle", "emptyReportDesc", "confirmReview",
    "confirmReport", "confirmDelete", "loadFailed", "updated", "created",
    "reviewNoteRequired", "deleted", "restored", "reportUpdated", "approveDesc",
    "deleteDesc",
  ] as const;
  const RECORDS = ["statusLabels", "reviewActionLabels", "reportStatusLabels"] as const;
  const FUNCTIONS = [
    "listTitle", "reportListTitle", "confirmReviewTitle", "reviewNoteDesc",
    "reviewSubmitted", "confirmReportTitle", "reportDesc", "confirmDeleteTitle",
  ] as const;

  it("sites 分区中英文键齐全、字符串条目非空、函数型条目为函数、映射为对象", () => {
    for (const locale of ["zh", "en"] as const) {
      const s = ADMIN_I18N[locale].sites as unknown as Record<string, unknown>;
      expect(Object.keys(s).sort()).toEqual([...STRINGS, ...RECORDS, ...FUNCTIONS].sort());
      for (const k of STRINGS) {
        expect(typeof s[k], `${locale}.sites.${k}`).toBe("string");
        expect((s[k] as string).length, `${locale}.sites.${k}`).toBeGreaterThan(0);
      }
      for (const k of RECORDS) {
        expect(typeof s[k], `${locale}.sites.${k}`).toBe("object");
        expect(s[k], `${locale}.sites.${k}`).not.toBeNull();
      }
      for (const k of FUNCTIONS) {
        expect(typeof s[k], `${locale}.sites.${k}`).toBe("function");
      }
    }
  });

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const k of STRINGS) {
      const zh = (ADMIN_I18N.zh.sites as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en.sites as unknown as Record<string, string>)[k];
      expect(en, `sites.${k}`).not.toBe(zh);
    }
  });

  it("中文原值抽查（与页面迁移前文案一致）", () => {
    const zh = ADMIN_I18N.zh.sites;
    expect(zh.title).toBe("趣站资讯");
    expect(zh.intro).toBe("管理趣站分类、内容、投稿审核与评论举报。投稿必须经后台审核通过后才展示；资讯不编造新闻。文章管理已移至“文章 CMS”。");
    expect(zh.tabFun).toBe("趣分享");
    expect(zh.tabReports).toBe("举报处理");
    expect(zh.statusLabels).toEqual({ pending: "待审核", approved: "已通过", rejected: "已驳回", changes_requested: "要求修改" });
    expect(zh.reviewActionLabels).toEqual({ approve: "通过", changes_requested: "要求修改", reject: "驳回" });
    expect(zh.reportStatusLabels).toEqual({ reviewing: "处理中", resolved: "已解决", dismissed: "驳回举报" });
    expect(zh.approveDesc).toBe("通过后该趣站状态变为已通过（仅历史数据管理；趣分享前台入口已下线，不会在前台展示）。");
    expect(zh.sunsetNotice).toContain("趣分享前台入口已下线");
    expect(zh.sunsetNotice).toContain("产品去留由用户定夺");
    expect(zh.reviewNoteRequired).toBe("驳回或要求修改时须填写审核意见");
  });

  it("枚举映射中英文键一致", () => {
    for (const locale of ["zh", "en"] as const) {
      const s = ADMIN_I18N[locale].sites;
      expect(Object.keys(s.statusLabels).sort()).toEqual(["approved", "changes_requested", "pending", "rejected"]);
      expect(Object.keys(s.reviewActionLabels).sort()).toEqual(["approve", "changes_requested", "reject"]);
      expect(Object.keys(s.reportStatusLabels).sort()).toEqual(["dismissed", "resolved", "reviewing"]);
    }
    expect(ADMIN_I18N.en.sites.statusLabels).toEqual({ pending: "Pending review", approved: "Approved", rejected: "Rejected", changes_requested: "Changes requested" });
    expect(ADMIN_I18N.en.sites.reviewActionLabels).toEqual({ approve: "Approve", changes_requested: "Request changes", reject: "Reject" });
    expect(ADMIN_I18N.en.sites.reportStatusLabels).toEqual({ reviewing: "In progress", resolved: "Resolved", dismissed: "Dismiss report" });
  });

  it("函数型条目插值正确", () => {
    const zh = ADMIN_I18N.zh.sites;
    const en = ADMIN_I18N.en.sites;
    expect(zh.listTitle(12)).toBe("趣站内容（共 12 条）");
    expect(en.listTitle(12)).toBe("Fun sites (12 total)");
    expect(zh.reportListTitle(3)).toBe("举报列表（共 3 条）");
    expect(en.reportListTitle(3)).toBe("Reports (3 total)");
    expect(zh.confirmReviewTitle("通过", "示例站")).toBe("确认通过趣站「示例站」？");
    expect(en.confirmReviewTitle("Approve", "Example")).toBe("Confirm Approve fun site “Example”?");
    expect(zh.reviewNoteDesc("内容不实")).toBe("审核意见：内容不实");
    expect(en.reviewNoteDesc("Inaccurate content")).toBe("Review note: Inaccurate content");
    expect(zh.reviewSubmitted("驳回")).toBe("审核已提交（驳回）。");
    expect(en.reviewSubmitted("Reject")).toBe("Review submitted (Reject).");
    expect(zh.confirmReportTitle("已解决")).toBe("确认将举报处理为「已解决」？");
    expect(en.confirmReportTitle("Resolved")).toBe("Confirm handling this report as “Resolved”?");
    expect(zh.reportDesc("示例站", "垃圾内容")).toBe("趣站「示例站」：垃圾内容");
    expect(en.reportDesc("Example", "Spam")).toBe("Fun site “Example”: Spam");
    expect(zh.confirmDeleteTitle("示例站")).toBe("删除趣站「示例站」？");
    expect(en.confirmDeleteTitle("Example")).toBe("Delete fun site “Example”?");
  });
});
