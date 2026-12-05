/**
 * 后台双语词典 wave ③ B 批（communities 页：app/admin/communities/page.tsx）。
 * 独立文件：tests/admin-i18n.test.ts 由 SEO lane 认领，本 lane 不碰。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N } from "@/lib/admin-i18n";

describe("后台双语词典 wave ③ B 批（communities 页）", () => {
  const STRINGS = [
    "title", "intro", "introShort", "loadFailed", "configured", "notConfigured",
    "enabled", "disabled", "placeholderLink", "unsaved", "circlePreview",
    "noteConfigured", "noteNotConfigured", "officialUrlLabel", "urlPlaceholder",
    "urlFormatShort", "noteLabel", "notePlaceholder", "testLinkBtn", "testing",
    "openNewTab", "uploadIcon", "restoreDefaultIcon", "iconHint", "save",
    "cancel", "saving", "emptyTitle", "emptyDesc", "previewTitle", "previewDesc",
    "previewPc", "previewH5", "previewEmptyTitle", "previewEmptyDesc", "logTitle",
    "logDesc", "viewAuditLog", "logEmptyTitle", "logEmptyDesc", "footerNote",
    "testNoUrl", "testOk", "testFailed", "iconMustBeImage", "iconTooLarge",
    "iconReadFailed", "cancelAllLog",
  ] as const;
  const FUNCTIONS = [
    "urlFormatErr", "enableNeedsUrl", "saved", "savedLog", "savedAll", "savedAllLog",
    "moved", "movedLog", "testLogOk", "testLogFail", "iconLoaded", "iconPreviewAlt",
    "sortLabel", "moveUpAria", "moveDownAria", "cancelChanges", "saveAllChanges",
  ] as const;

  it("communities 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
    for (const locale of ["zh", "en"] as const) {
      const s = ADMIN_I18N[locale].communities as unknown as Record<string, unknown>;
      expect(Object.keys(s).sort()).toEqual([...STRINGS, ...FUNCTIONS].sort());
      for (const k of STRINGS) {
        expect(typeof s[k], `${locale}.communities.${k}`).toBe("string");
        expect((s[k] as string).length, `${locale}.communities.${k}`).toBeGreaterThan(0);
      }
      for (const k of FUNCTIONS) {
        expect(typeof s[k], `${locale}.communities.${k}`).toBe("function");
      }
    }
  });

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const k of STRINGS) {
      const zh = (ADMIN_I18N.zh.communities as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en.communities as unknown as Record<string, string>)[k];
      expect(en, `communities.${k}`).not.toBe(zh);
    }
  });

  it("函数型条目插值正确", () => {
    const zh = ADMIN_I18N.zh.communities;
    const en = ADMIN_I18N.en.communities;
    expect(zh.urlFormatErr("Telegram")).toBe("Telegram 链接格式不正确：须为 http(s) 开头的完整 URL，留空表示未配置。");
    expect(en.urlFormatErr("Telegram")).toBe("Telegram: invalid link format — must be a full URL starting with http(s); leave empty if not configured.");
    expect(zh.enableNeedsUrl("X")).toBe("X 启用前须先配置官方社区链接。");
    expect(en.enableNeedsUrl("X")).toBe("Configure the official community link for X before enabling it.");
    expect(zh.saved("Telegram")).toBe("Telegram 已保存。保存后刷新首页即可同步（首页每次请求实时读取 D1，无需重新部署）。");
    expect(en.saved("Telegram")).toBe("Telegram saved. Refresh the homepage to sync (the homepage reads D1 on every request; no redeploy needed).");
    expect(zh.savedLog("Telegram", "", true, "1")).toBe("保存 Telegram：链接 未配置，启用，排序 1");
    expect(en.savedLog("Telegram", "", true, "1")).toBe("Saved Telegram: link Not configured, Enabled, sort 1");
    expect(zh.savedLog("Telegram", "https://t.me/jb8", false, "2")).toBe("保存 Telegram：链接 https://t.me/jb8，停用，排序 2");
    expect(zh.savedAll(5)).toBe("已保存 5 个社区入口。");
    expect(en.savedAll(5)).toBe("Saved 5 community entries.");
    expect(zh.savedAllLog(5)).toBe("批量保存 5 个社区入口");
    expect(en.savedAllLog(5)).toBe("Batch-saved 5 community entries");
    expect(zh.moved("Telegram", true)).toBe("Telegram 已上移，排序已保存。");
    expect(en.moved("Telegram", true)).toBe("Telegram moved up; sort order saved.");
    expect(zh.moved("Telegram", false)).toBe("Telegram 已下移，排序已保存。");
    expect(zh.movedLog("Telegram", false, "X")).toBe("移动 Telegram 下移（与 X 交换排序）");
    expect(en.movedLog("Telegram", false, "X")).toBe("Moved Telegram down (swapped sort order with X)");
    expect(zh.testLogOk("Telegram")).toBe("测试链接 Telegram：可达");
    expect(en.testLogOk("Telegram")).toBe("Tested link Telegram: reachable");
    expect(zh.testLogFail("Telegram")).toBe("测试链接 Telegram：本次探测未通");
    expect(en.testLogFail("Telegram")).toBe("Tested link Telegram: probe did not reach it");
    expect(zh.iconLoaded("Telegram")).toBe("Telegram 图标已读入，点击“保存”后生效。");
    expect(en.iconLoaded("Telegram")).toBe("Telegram icon loaded; takes effect after you click “Save”.");
    expect(zh.iconPreviewAlt("Telegram")).toBe("Telegram 图标预览");
    expect(en.iconPreviewAlt("Telegram")).toBe("Telegram icon preview");
    expect(zh.sortLabel("3")).toBe("排序 3");
    expect(en.sortLabel("3")).toBe("Sort 3");
    expect(zh.moveUpAria("Telegram")).toBe("Telegram 上移");
    expect(en.moveUpAria("Telegram")).toBe("Move Telegram up");
    expect(zh.moveDownAria("Telegram")).toBe("Telegram 下移");
    expect(en.moveDownAria("Telegram")).toBe("Move Telegram down");
    expect(zh.cancelChanges(2)).toBe("取消更改（2）");
    expect(en.cancelChanges(2)).toBe("Discard changes (2)");
    expect(zh.saveAllChanges(2)).toBe("保存全部更改（2）");
    expect(en.saveAllChanges(2)).toBe("Save all changes (2)");
  });

  it("“当前启用五家”计数说明中英文一致（五家 / Five，含 Telegram 与 TikTok）", () => {
    expect(ADMIN_I18N.zh.communities.intro).toContain("当前启用五家");
    expect(ADMIN_I18N.zh.communities.intro).toContain("TikTok 保持禁用");
    expect(ADMIN_I18N.en.communities.intro).toContain("Five are currently enabled");
    expect(ADMIN_I18N.en.communities.intro).toContain("TikTok stays disabled");
    expect(ADMIN_I18N.en.communities.introShort).toContain("Five are currently enabled");
  });
});
