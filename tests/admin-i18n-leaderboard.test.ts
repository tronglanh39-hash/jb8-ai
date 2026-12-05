/**
 * 后台双语词典 wave ⑤ 第 3 批 L 组（leaderboard：app/admin/leaderboard/page.tsx；
 * leaderboardReview：app/admin/leaderboard/review/page.tsx + loading.tsx + review-client.tsx）。
 * 注：tests/admin-i18n.test.ts 由其他 lane 持有，本 lane 测两个分区用独立文件。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N } from "@/lib/admin-i18n";

describe("后台双语词典 wave ⑤ 第 3 批 L 组（leaderboard / leaderboardReview）", () => {
  const SECTIONS = [
    {
      key: "leaderboard",
      strings: [
        "title", "loadingIntro", "loadingSectionTitle", "loadErrIntro", "intro",
        "configTitle", "showBoardLabel", "limitLabel", "rangeLabel", "sortLabel",
        "positionLabel", "discardBtn", "discardMsg", "resetRangeLabel", "resetBtn",
        "dirtyHint", "emptyTitle", "emptyDesc", "slugLabel", "actionLabel",
        "reasonLabel", "reasonPlaceholder", "addBtn", "overridesDesc", "removeBtn",
        "emptyOverridesTitle", "emptyOverridesDesc", "savedMsg", "removedMsg", "loadFailed",
      ],
      functions: [
        "saveConfigBtn", "resetScopeLabel", "confirmReset", "resetDone",
        "overrideAdded", "removeConfirm", "currentBoardTitle", "clicksText",
        "countItems", "overridesTitle",
      ] as const,
      records: [
        "rangeLabels", "resetScopeLabels", "sortLabels", "positionLabels",
        "actionLabels", "actionOptionLabels",
      ] as const,
      arrays: ["loadingHeaders", "overrideHeaders"] as const,
    },
    {
      key: "leaderboardReview",
      strings: [
        "title", "noPermIntro", "pageTitle", "intro", "migrationTitle", "migrationBody",
        "whitelistTitle", "whitelistDesc", "whitelistEmptyTitle", "whitelistEmptyDesc",
        "addCategoryLabel", "addWhitelistBtn", "removeWhitelistBtn",
        "submitTitle", "submitDesc", "slugLabel",
        "highlightConPlaceholder", "highlightPlaceholder", "submitBtn",
        "queueDesc", "queueShortTitle", "queueEmptyTitle", "queueEmptyDesc",
        "approveBtn", "rejectBtn", "rejectReasonPlaceholder",
        "approvedNote", "notApprovedNote",
        "auditTitle", "auditDesc", "auditEmptyTitle", "auditEmptyDesc",
        "removeTitle", "removeConfirmLabel", "loadingAria",
      ],
      functions: [
        "noPermission", "whitelistAdded", "whitelistRemoved",
        "reviewSubmitted", "reviewApproved", "reviewRejected",
        "statusLabel", "highlightLabel", "queueTitle",
        "highlightsText", "removeWhitelistDesc",
      ] as const,
      records: ["highlightKindLabels"] as const,
      arrays: ["whitelistHeaders", "queueHeaders", "auditHeaders"] as const,
    },
  ] as const;

  it("2 个分区中英文键齐全、字符串条目非空、函数型条目为函数、映射记录与数组非空", () => {
    for (const sec of SECTIONS) {
      for (const locale of ["zh", "en"] as const) {
        const s = ADMIN_I18N[locale][sec.key] as Record<string, unknown>;
        expect(s, `${locale}.${sec.key}`).toBeTruthy();
        for (const k of sec.strings) {
          expect(typeof s[k], `${locale}.${sec.key}.${k}`).toBe("string");
          expect((s[k] as string).length, `${locale}.${sec.key}.${k}`).toBeGreaterThan(0);
        }
        for (const k of sec.functions) {
          expect(typeof s[k], `${locale}.${sec.key}.${k}`).toBe("function");
        }
        for (const k of sec.records) {
          expect(typeof s[k], `${locale}.${sec.key}.${k}`).toBe("object");
          expect(Object.keys(s[k] as Record<string, string>).length, `${locale}.${sec.key}.${k}`).toBeGreaterThan(0);
          for (const [rk, rv] of Object.entries(s[k] as Record<string, string>)) {
            expect(rv.length, `${locale}.${sec.key}.${k}.${rk}`).toBeGreaterThan(0);
          }
        }
        for (const k of sec.arrays) {
          expect(Array.isArray(s[k]), `${locale}.${sec.key}.${k}`).toBe(true);
          const arr = s[k] as string[];
          expect(arr.length, `${locale}.${sec.key}.${k}`).toBeGreaterThan(0);
          for (const v of arr) {
            expect(typeof v, `${locale}.${sec.key}.${k}`).toBe("string");
            expect(v.length, `${locale}.${sec.key}.${k}`).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const sec of SECTIONS) {
      for (const k of sec.strings) {
        const zh = (ADMIN_I18N.zh[sec.key] as unknown as Record<string, string>)[k];
        const en = (ADMIN_I18N.en[sec.key] as unknown as Record<string, string>)[k];
        expect(en, `${sec.key}.${k}`).not.toBe(zh);
      }
    }
  });

  it("映射记录与数组中英文键一一对应、数组长度一致", () => {
    for (const sec of SECTIONS) {
      for (const k of sec.records) {
        const zh = Object.keys((ADMIN_I18N.zh[sec.key] as unknown as Record<string, Record<string, string>>)[k]).sort();
        const en = Object.keys((ADMIN_I18N.en[sec.key] as unknown as Record<string, Record<string, string>>)[k]).sort();
        expect(en, `${sec.key}.${k}`).toEqual(zh);
      }
      for (const k of sec.arrays) {
        const zh = (ADMIN_I18N.zh[sec.key] as unknown as Record<string, string[]>)[k];
        const en = (ADMIN_I18N.en[sec.key] as unknown as Record<string, string[]>)[k];
        expect(en.length, `${sec.key}.${k}`).toBe(zh.length);
      }
    }
  });

  it("函数型条目插值正确（leaderboard）", () => {
    const zh = ADMIN_I18N.zh.leaderboard;
    const en = ADMIN_I18N.en.leaderboard;
    expect(zh.saveConfigBtn(false)).toBe("保存配置");
    expect(zh.saveConfigBtn(true)).toBe("保存配置（有改动）");
    expect(en.saveConfigBtn(false)).toBe("Save settings");
    expect(en.saveConfigBtn(true)).toBe("Save settings (unsaved changes)");
    expect(zh.resetScopeLabel("all")).toBe("全部");
    expect(zh.resetScopeLabel("today")).toBe("今日");
    expect(en.resetScopeLabel("all")).toBe("All");
    expect(en.resetScopeLabel("week")).toBe("This week");
    expect(zh.confirmReset("今日")).toBe(
      "确定重置榜单统计（范围：今日）吗？将删除该范围的全部平台点击记录，榜单随即变为空、重新累计；榜单配置与手动干预不受影响。该操作记审计日志。",
    );
    expect(en.confirmReset("Today")).toBe(
      "Reset leaderboard stats (scope: Today)? This deletes all platform click records in that scope; the leaderboard becomes empty and starts over. Leaderboard settings and manual overrides are unaffected. This action is audit-logged.",
    );
    expect(zh.resetDone("本周", 3)).toBe("榜单统计已重置（范围：本周，删除 3 条点击记录）。");
    expect(en.resetDone("This week", 3)).toBe("Leaderboard stats reset (scope: This week, 3 click records deleted).");
    expect(zh.overrideAdded("binance", "置顶")).toBe("已对 binance 设置置顶。");
    expect(en.overrideAdded("binance", "Pinned")).toBe("Override applied to binance: Pinned.");
    expect(zh.removeConfirm("binance", "置顶")).toBe("确定移除对 binance 的置顶吗？");
    expect(en.removeConfirm("binance", "Pinned")).toBe("Remove the override on binance (Pinned)?");
    expect(zh.currentBoardTitle("今日")).toBe("当前榜单（今日，实时读取 /api/leaderboard）");
    expect(en.currentBoardTitle("Today")).toBe("Current leaderboard (Today, live from /api/leaderboard)");
    expect(zh.clicksText(12)).toBe("12 次点击");
    expect(en.clicksText(12)).toBe("12 clicks");
    expect(zh.countItems(5)).toBe("5 条");
    expect(en.countItems(5)).toBe("5 items");
    expect(zh.overridesTitle(2)).toBe("手动置顶 / 隐藏 / 排除（共 2 条）");
    expect(en.overridesTitle(2)).toBe("Manual pins / hides / exclusions (2)");
  });

  it("函数型条目插值正确（leaderboardReview）", () => {
    const zh = ADMIN_I18N.zh.leaderboardReview;
    const en = ADMIN_I18N.en.leaderboardReview;
    expect(zh.noPermission("需要登录")).toBe("无权查看本页：需要登录。请先用管理员账号登录后台。");
    expect(en.noPermission("Login required")).toBe(
      "You do not have permission to view this page: Login required. Sign in with an admin account first.",
    );
    expect(zh.whitelistAdded("cex")).toBe("分类 cex 已加入白名单（已记审计）。");
    expect(en.whitelistAdded("cex")).toBe("Category cex added to the whitelist (audit-logged).");
    expect(zh.whitelistRemoved("cex")).toBe("分类 cex 已移出白名单，该分类平台即刻下榜（已记审计）。");
    expect(en.whitelistRemoved("cex")).toBe(
      "Category cex removed from the whitelist; its platforms are off the leaderboard immediately (audit-logged).",
    );
    expect(zh.reviewSubmitted("binance")).toBe("binance 已提交送审（待审核，暂不上榜；已记审计）。");
    expect(en.reviewSubmitted("binance")).toBe("binance submitted for review (pending; not listed yet; audit-logged).");
    expect(zh.reviewApproved("binance")).toBe("binance 审核通过，已可上榜（已记审计）。");
    expect(en.reviewApproved("binance")).toBe("binance approved and can now be listed (audit-logged).");
    expect(zh.reviewRejected("binance")).toBe("binance 已驳回，不上榜（已记审计）。");
    expect(en.reviewRejected("binance")).toBe("binance rejected and will not be listed (audit-logged).");
    expect(zh.statusLabel("approved")).toBe("已通过");
    expect(zh.statusLabel("rejected")).toBe("已驳回");
    expect(zh.statusLabel("pending")).toBe("待审核");
    expect(zh.statusLabel(null)).toBe("未送审");
    expect(zh.statusLabel("other")).toBe("未送审");
    expect(en.statusLabel("approved")).toBe("Approved");
    expect(en.statusLabel("rejected")).toBe("Rejected");
    expect(en.statusLabel("pending")).toBe("Pending review");
    expect(en.statusLabel(null)).toBe("Not submitted");
    expect(zh.highlightLabel(2)).toBe("要点 2");
    expect(en.highlightLabel(2)).toBe("Highlight 2");
    expect(zh.queueTitle(3)).toBe("审核队列 · Review queue（共 3 个平台）");
    expect(en.queueTitle(3)).toBe("Review queue (3 platforms)");
    expect(zh.highlightsText(4, 3, 1)).toBe("4 条（优点 3 / 缺点 1）");
    expect(en.highlightsText(4, 3, 1)).toBe("4 (pros 3 / cons 1)");
    expect(zh.removeWhitelistDesc("cex")).toBe(
      "确定将分类 cex 移出白名单吗？该分类的全部平台即刻下榜，该操作记审计日志。",
    );
    expect(en.removeWhitelistDesc("cex")).toBe(
      "Remove category cex from the whitelist? All its platforms come off the leaderboard immediately. This action is audit-logged.",
    );
  });

  it("映射记录中文标签与页面原值同值", () => {
    expect(ADMIN_I18N.zh.leaderboard.rangeLabels).toEqual({
      today: "今日",
      week: "本周",
      month: "本月",
    });
    expect(ADMIN_I18N.en.leaderboard.rangeLabels).toEqual({
      today: "Today",
      week: "This week",
      month: "This month",
    });
    expect(ADMIN_I18N.zh.leaderboard.actionLabels).toEqual({
      pin: "置顶",
      hide: "隐藏",
      exclude: "排除统计",
    });
    expect(ADMIN_I18N.en.leaderboard.actionLabels).toEqual({
      pin: "Pinned",
      hide: "Hidden",
      exclude: "Excluded from stats",
    });
    expect(ADMIN_I18N.zh.leaderboardReview.highlightKindLabels).toEqual({
      pro: "优点 Pro",
      con: "缺点 Con",
    });
    expect(ADMIN_I18N.en.leaderboardReview.highlightKindLabels).toEqual({
      pro: "Pro",
      con: "Con",
    });
  });
});
