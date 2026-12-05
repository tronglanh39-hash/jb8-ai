/**
 * 后台双语词典 ImageUploader 小 lane（图片上传标签：app/admin/ads/page.tsx + app/admin/articles/ArticleForm.tsx）。
 * 词典新增 imageUploader 分区（9 键），值与 components/ImageUploader.tsx 的
 * DEFAULT_UPLOAD_LABELS_ZH / EN 逐字一致；两处管理端调用处改走词典，英文模式
 * 下上传按钮出英文；前台社区 PostForm 用自有 CommunityLabels，不动。
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ADMIN_I18N } from "@/lib/admin-i18n";
import {
  DEFAULT_UPLOAD_LABELS_EN,
  DEFAULT_UPLOAD_LABELS_ZH,
} from "@/components/ImageUploader";

const KEYS = [
  "uploadLocal",
  "uploading",
  "uploadFailed",
  "uploadRetry",
  "uploadTooLarge",
  "uploadInvalidType",
  "uploadRemove",
  "uploadLimit",
  "imageLoadFailed",
] as const;

describe("后台双语词典 ImageUploader 小 lane（imageUploader 分区）", () => {
  it("imageUploader 分区中英文键齐全、字符串条目非空", () => {
    for (const locale of ["zh", "en"] as const) {
      const s = ADMIN_I18N[locale].imageUploader as unknown as Record<string, unknown>;
      expect(s, `${locale}.imageUploader`).toBeTruthy();
      for (const k of KEYS) {
        expect(typeof s[k], `${locale}.imageUploader.${k}`).toBe("string");
        expect((s[k] as string).length, `${locale}.imageUploader.${k}`).toBeGreaterThan(0);
      }
    }
  });

  it("英文 9 键全部与中文不同", () => {
    for (const k of KEYS) {
      const zh = (ADMIN_I18N.zh.imageUploader as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en.imageUploader as unknown as Record<string, string>)[k];
      expect(en, `imageUploader.${k}`).not.toBe(zh);
    }
  });

  it("词典值与组件内置常量逐字一致（中文模式行为不变）", () => {
    for (const k of KEYS) {
      expect(
        (ADMIN_I18N.zh.imageUploader as unknown as Record<string, string>)[k],
        `zh.imageUploader.${k}`,
      ).toBe(DEFAULT_UPLOAD_LABELS_ZH[k]);
      expect(
        (ADMIN_I18N.en.imageUploader as unknown as Record<string, string>)[k],
        `en.imageUploader.${k}`,
      ).toBe(DEFAULT_UPLOAD_LABELS_EN[k]);
    }
  });

  it("两处管理端调用处走词典、不再硬编码中文常量", () => {
    const form = readFileSync("app/admin/articles/ArticleForm.tsx", "utf8");
    const ads = readFileSync("app/admin/ads/page.tsx", "utf8");
    for (const [name, src] of [
      ["ArticleForm", form],
      ["ads", ads],
    ] as const) {
      expect(src, `${name} 应取词典 imageUploader 分区`).toContain(
        "getAdminDict(",
      );
      expect(src, `${name} 应把词典标签传给 ImageUploader`).toContain("labels={uploadLabels}");
      expect(src, `${name} 不应再引用 DEFAULT_UPLOAD_LABELS 常量`).not.toContain(
        "DEFAULT_UPLOAD_LABELS",
      );
    }
  });
});
