/**
 * 后台双语词典 wave ⑤ B 批（文章新建/编辑流：app/admin/articles/ArticleForm.tsx
 * + app/admin/articles/[id]/page.tsx；新建页 new/page.tsx 已由 wave ② 迁完）。
 * 独立文件：tests/admin-i18n.test.ts 由他 lane 认领，本 lane 不碰。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N } from "@/lib/admin-i18n";

describe("后台双语词典 wave ⑤ B 批（文章新建/编辑流）", () => {
  const STRINGS = [
    "faqHint", "slugPlaceholder", "slugHint", "category", "author", "editor",
    "editorHint", "platformCardSlug", "platformCardSlugPlaceholder",
    "relatedArticles", "relatedPlaceholder", "featuredImage",
    "featuredImagePlaceholder", "featuredImageHint", "uploadTitle", "imageAlt",
    "imageAltHint", "scheduledAt", "scheduledPlaceholder", "scheduledHint",
    "expiresAt", "expiresPlaceholder", "brandLinksTitle", "updateLog",
    "updateLogPlaceholder", "affiliateDisclosure", "affiliatePlaceholder",
    "riskDisclosure", "riskPlaceholder", "locale", "status", "statusHint",
    "seoTitle", "seoTitleHint", "requiredHint", "subtitle", "subtitleHint",
    "sponsorImages", "sponsorImagesPlaceholder", "metaDescription",
    "metaDescriptionHint", "bodyMarkdown", "keywords", "longtail",
    "searchIntent", "internalLinks", "externalSources", "localeSwitchNote",
    "saveTranslationFailed", "createdMsg", "loadFailed", "docsImageError",
    "savedMsg", "editTitle", "loadingIntro", "introShort", "notFound", "intro",
    "saving", "save", "backToList", "goReview", "contentTitle",
  ] as const;
  const FUNCTIONS = [
    "translationSaveFailed", "title", "createdTranslationFailed",
  ] as const;
  const RECORDS = ["statusLabels"] as const;

  it("articleForm 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
    for (const locale of ["zh", "en"] as const) {
      const s = ADMIN_I18N[locale].articleForm as unknown as Record<string, unknown>;
      expect(Object.keys(s).sort()).toEqual([...STRINGS, ...FUNCTIONS, ...RECORDS].sort());
      for (const k of STRINGS) {
        expect(typeof s[k], `${locale}.articleForm.${k}`).toBe("string");
        expect((s[k] as string).length, `${locale}.articleForm.${k}`).toBeGreaterThan(0);
      }
      for (const k of FUNCTIONS) {
        expect(typeof s[k], `${locale}.articleForm.${k}`).toBe("function");
      }
      for (const k of RECORDS) {
        expect(typeof s[k], `${locale}.articleForm.${k}`).toBe("object");
        expect(Object.keys(s[k] as Record<string, string>).length, `${locale}.articleForm.${k}`).toBeGreaterThan(0);
      }
    }
  });

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const k of STRINGS) {
      const zh = (ADMIN_I18N.zh.articleForm as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en.articleForm as unknown as Record<string, string>)[k];
      expect(en, `articleForm.${k}`).not.toBe(zh);
    }
  });

  it("函数型条目插值正确、状态映射中英文一致", () => {
    const zh = ADMIN_I18N.zh.articleForm;
    const en = ADMIN_I18N.en.articleForm;
    expect(zh.title("bc-game-casino-review-2026")).toBe("编辑文章：bc-game-casino-review-2026");
    expect(en.title("bc-game-casino-review-2026")).toBe("Edit article: bc-game-casino-review-2026");
    expect(zh.translationSaveFailed("网络错误")).toBe("文章已保存，翻译保存失败：网络错误");
    expect(en.translationSaveFailed("Network error")).toBe("Article saved, but the translation failed to save: Network error");
    expect(zh.createdTranslationFailed("网络错误")).toBe("文章已创建为草稿，但翻译保存失败：网络错误。请在编辑页重试。");
    expect(en.createdTranslationFailed("Network error")).toBe("Article created as a draft, but the translation failed to save: Network error. Please retry on the edit page.");
    expect(zh.statusLabels).toEqual({ draft: "草稿", reviewed: "已校对", published: "已发布" });
    expect(en.statusLabels).toEqual({ draft: "Draft", reviewed: "Reviewed", published: "Published" });
  });

  it("中文原值逐字一致（页面原稿）", () => {
    const zh = ADMIN_I18N.zh.articleForm;
    expect(zh.slugHint).toBe("小写字母、数字、连字符，全站唯一");
    expect(zh.featuredImageHint).toBe("站内路径须为公开可访问地址；/docs/drafts/assets/ 下的稿件图不对公开，填了会在此页与前台破图，请用下方 R2 上传");
    expect(zh.docsImageError).toBe("头图地址 /docs/… 不对外提供（仓库内稿件目录）：请用下方“头图本地上传（R2）”重新上传，或改用 https://… / /articles/… 等公开地址。");
    expect(zh.localeSwitchNote).toBe("编辑页切换语言将丢弃当前语言未保存的修改，切换时会先弹出确认；新建页切换语言只切换当前填写语言，不会丢弃内容。");
    expect(zh.intro).toBe("文章字段与当前语言翻译版本一起保存；切换语言将丢弃当前语言未保存的修改，切换时会先弹出确认。");
  });
});
