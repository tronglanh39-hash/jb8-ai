import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("pilot", () => {
  it("en + zh-CN parse 0 errors", async () => {
    const m = await import("@/lib/cms-articles");
    for (const locale of ["zh-CN", "en"]) {
      const name = locale === "zh-CN" ? "top5-asian-casinos-2026.json" : `top5-asian-casinos-2026.${locale}.json`;
      const raw = JSON.parse(
        fs.readFileSync(path.join(process.cwd(), "docs/drafts", name), "utf8"),
      );
      const { draft, errors } = m.parseImportDraft(raw);
      expect(errors).toEqual([]);
      expect(draft?.locale).toBe(locale);
      expect((draft?.faq ?? []).length).toBe(0); // 改写新稿：FAQ 已删除
    }
  });
});
