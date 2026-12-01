/**
 * 六维前端基础设施回归（2026-12-01，前端 coordinator）：
 * slot G 定义 + 细长条变体 + C/D 移除 + 综合分排序键。
 * 只测与后端/组件无关的独立改动；文章/排行榜/雷达等组件测试另见
 * tests/evaluation-components.test.ts（组件 lane）。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { AD_SLOTS } from "@/lib/data/ads";
import { parseSortParam, sortPlatformItems } from "@/lib/platform-sort";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

describe("slot G（六维文章细长条）", () => {
  it("AD_SLOTS 含 G 位（slot-g，启用，长条尺寸）", () => {
    expect(AD_SLOTS.map((s) => s.code)).toContain("G");
    const g = AD_SLOTS.find((s) => s.code === "G");
    expect(g?.id).toBe("slot-g");
    expect(g?.active).toBe(true);
    expect(g?.sizes).toEqual(["728x90", "970x90"]);
  });
  it("AdSlot / AdSlotClient 支持 strip 变体（约 50px）", () => {
    const shell = read("components/AdSlot.tsx");
    expect(shell).toContain('"G"');
    expect(shell).toContain('variant');
    const client = read("components/AdSlotClient.tsx");
    expect(client).toContain('variant === "strip"');
    expect(client).toContain("h-[50px]");
    // 细长条只用共享 token，不写死色值（卡片变体的旧硬编码色值不在此断言内：
    // 只取 strip 分支块，即 `if (variant === "strip") {` 到其后第一个卡片 return 之前）。
    const stripStart = client.indexOf('if (variant === "strip")');
    const cardReturn = client.indexOf("\n  return (", stripStart);
    const stripBlock = client.slice(stripStart, cardReturn);
    expect(stripBlock).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
  });
  it("迁移 065 文件存在（INSERT OR IGNORE + 回滚 DELETE）", () => {
    const mig = read("database/migration-065-ad-slot-g-20261201.sql");
    expect(mig).toContain("INSERT OR IGNORE INTO ad_slots");
    expect(mig).toContain("'slot-g'");
    expect(mig).toContain("'G'");
    const rb = read("database/migration-065-ad-slot-g-20261201-ROLLBACK.sql");
    expect(rb).toContain("DELETE FROM ad_slots WHERE code = 'G'");
    const queue = read("docs/MIGRATION_QUEUE_20261130.md");
    expect(queue).toContain("## 065");
    expect(queue).toContain("migration-065-ad-slot-g-20261201.sql");
  });
});

describe("C/D 广告位已移除（D5）", () => {
  it("分类页无 slot C 渲染", () => {
    const src = read("app/[locale]/apps/[category]/page.tsx");
    expect(src).not.toContain('<AdSlot slot="C"');
    expect(src).not.toContain("components/AdSlot");
  });
  it("详情页无 slot D 渲染，头部文章区全宽", () => {
    const src = read("app/[locale]/platform/[slug]/page.tsx");
    expect(src).not.toContain('<AdSlot slot="D"');
    expect(src).not.toContain("components/AdSlot");
    expect(src).toContain("lg:col-span-3");
  });
});

describe("综合分排序键（composite）", () => {
  it("parseSortParam 认 composite，非法值回落 rating", () => {
    expect(parseSortParam("composite")).toBe("composite");
    expect(parseSortParam("bogus")).toBe("rating");
    expect(parseSortParam(undefined)).toBe("rating");
  });
  it("sortPlatformItems 按综合分降序，无评测排最后", () => {
    const items = [
      { rating: 4.5, reviewCount: 10, clicks: 5, sortOrder: 2, updatedAt: null, name: "B", composite: 80.3 },
      { rating: 4.8, reviewCount: 30, clicks: 9, sortOrder: 1, updatedAt: null, name: "A", composite: null },
      { rating: 4.0, reviewCount: 5, clicks: 1, sortOrder: 3, updatedAt: null, name: "C", composite: 85.6 },
    ];
    const sorted = sortPlatformItems(items, "composite");
    expect(sorted.map((p) => p.name)).toEqual(["C", "B", "A"]);
  });
});
