/**
 * 后台双语词典 wave ⑤ D（文章列表页：app/admin/articles/page.tsx）。
 * 独立文件：不碰 tests/admin-i18n.test.ts（SEO lane 认领）。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N } from "@/lib/admin-i18n";

describe("后台双语词典 wave ⑤ D（文章列表页）", () => {
  const STRINGS = [
    "title", "intro", "newArticle", "topics", "keywords", "stats",
    "checkPublishDue", "filterCategory", "allCategories", "filterStatus",
    "allStatuses", "filterLanguage", "allLanguages", "filterAuthor",
    "authorPlaceholder", "searchLabel", "searchPlaceholder", "deleteStatus",
    "onlyActive", "onlyDeleted", "legalNoteA", "legalNoteB", "legalNoteC",
    "listTitleLoading", "listDesc", "colCategory", "colStatus", "colAuthor",
    "colSchedule", "colViews", "colActions", "edit", "review", "submitReview",
    "viewFrontend", "expiredReview", "restore", "del", "loadFailed",
    "submitted", "migrationHint",
  ] as const;
  const FUNCTIONS = [
    "listTitle", "publishedOn", "scheduledOn", "publishDueDone",
    "confirmDelete", "deleted", "restored",
  ] as const;

  it("articles 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
    for (const locale of ["zh", "en"] as const) {
      const s = ADMIN_I18N[locale].articles as unknown as Record<string, unknown>;
      expect(Object.keys(s).sort()).toEqual([...STRINGS, ...FUNCTIONS, "statusLabels"].sort());
      for (const k of STRINGS) {
        expect(typeof s[k], `${locale}.articles.${k}`).toBe("string");
        expect((s[k] as string).length, `${locale}.articles.${k}`).toBeGreaterThan(0);
      }
      for (const k of FUNCTIONS) {
        expect(typeof s[k], `${locale}.articles.${k}`).toBe("function");
      }
    }
  });

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const k of STRINGS) {
      const zh = (ADMIN_I18N.zh.articles as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en.articles as unknown as Record<string, string>)[k];
      expect(en, `articles.${k}`).not.toBe(zh);
    }
  });

  it("函数型条目插值正确", () => {
    const zh = ADMIN_I18N.zh.articles;
    const en = ADMIN_I18N.en.articles;
    expect(zh.listTitle(12)).toBe("文章（共 12 篇）");
    expect(en.listTitle(12)).toBe("Articles (12)");
    expect(zh.publishedOn("2026-12-01")).toBe("发布 2026-12-01");
    expect(en.publishedOn("2026-12-01")).toBe("Published 2026-12-01");
    expect(zh.scheduledOn("2026-12-03 10:00")).toBe("排期 2026-12-03 10:00");
    expect(en.scheduledOn("2026-12-03 10:00")).toBe("Scheduled 2026-12-03 10:00");
    expect(zh.publishDueDone(3, 1)).toBe("定时发布检查完成：发布 3 篇，跳过 1 篇。");
    expect(en.publishDueDone(3, 1)).toBe("Scheduled publish check complete: published 3, skipped 1.");
    expect(zh.confirmDelete("hello-world")).toBe("确定删除文章「hello-world」吗？删除后可在“仅看已删除”中恢复。");
    expect(en.confirmDelete("hello-world")).toBe("Delete article “hello-world”? You can restore it under “Deleted only”.");
    expect(zh.deleted("hello-world")).toBe("已删除文章「hello-world」。");
    expect(en.deleted("hello-world")).toBe("Article “hello-world” deleted.");
    expect(zh.restored("hello-world")).toBe("已恢复文章「hello-world」。");
    expect(en.restored("hello-world")).toBe("Article “hello-world” restored.");
  });

  it("状态标签中英文一一对应（6 个状态值，UI 标签走词典、状态值本身不动）", () => {
    expect(ADMIN_I18N.zh.articles.statusLabels).toEqual({
      draft: "草稿",
      in_review: "待审",
      scheduled: "已排期",
      published: "已发布",
      withdrawn: "已撤回",
      rejected: "已退回",
    });
    expect(ADMIN_I18N.en.articles.statusLabels).toEqual({
      draft: "Draft",
      in_review: "In review",
      scheduled: "Scheduled",
      published: "Published",
      withdrawn: "Withdrawn",
      rejected: "Rejected",
    });
  });
});
