/**
 * 平台动向右列空态实测（B4 lane，2026-12-02）。
 * 只呈现、不改行为：标签切换与 SSE/轮询逻辑不动；0 条时右列显空态，
 * 有新推送一到即替换空态（PlatformUpdatesLive 按 items.length 渲染）。
 * 模式与 tests/evaluation-updates-stream.test.ts 相同：vitest + node 环境，
 * 纯函数级验证；组件挂载的浏览器级验证留待部署后真机复验。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { shouldShowUpdatesColumn } from "@/components/evaluation/PlatformUpdatesSection";
import { buildPlatformUpdatesLabels } from "@/components/evaluation/platform-updates-labels";
import {
  mergeLiveItems,
  platformJustNowIds,
} from "@/components/evaluation/PlatformUpdatesLive";
import {
  buildUpdatesLabels,
  formatUpdateTime,
  isJustNowPublished,
  JUST_NOW_THRESHOLD_MS,
} from "@/components/evaluation/updates-labels";
import type { UpdateItem } from "@/lib/evaluation-updates";

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

describe("shouldShowUpdatesColumn：右列是否渲染", () => {
  it("有动态即渲染，无论是否评测品牌", () => {
    expect(shouldShowUpdatesColumn(true, null)).toBe(true);
    expect(shouldShowUpdatesColumn(true, "/zh-CN/evaluation?module=cex&tab=updates&brand=binance")).toBe(true);
  });

  it("无动态时评测品牌也渲染（显空态），非评测品牌不渲染", () => {
    expect(
      shouldShowUpdatesColumn(false, "/zh-CN/evaluation?module=betting&tab=updates&brand=bc-game"),
    ).toBe(true);
    expect(shouldShowUpdatesColumn(false, null)).toBe(false);
  });
});

describe("空态标签（platform.updates.empty / emptyHint）", () => {
  it("builder 缺 key 回退英文", () => {
    const labels = buildPlatformUpdatesLabels((_path, fallback) => fallback);
    expect(labels.empty).toBe("No recent updates yet");
    expect(labels.emptyHint).toContain("as soon as they're published");
  });

  it("十语言字典齐 key 且非空", () => {
    for (const locale of ["en", "zh-CN", "zh-TW", "ko", "ja", "ar", "th", "es", "fr", "ru"]) {
      const dict = JSON.parse(read(`locales/${locale}.json`)) as {
        platform: { updates: Record<string, unknown> };
      };
      const u = dict.platform.updates;
      expect(typeof u.empty === "string" && (u.empty as string).length > 0, `${locale}.empty`).toBe(true);
      expect(
        typeof u.emptyHint === "string" && (u.emptyHint as string).length > 0,
        `${locale}.emptyHint`,
      ).toBe(true);
    }
    const zh = JSON.parse(read("locales/zh-CN.json")) as {
      platform: { updates: { empty: string } };
    };
    expect(zh.platform.updates.empty).toBe("暂无最新动态");
  });
});

describe("空态接线（源码断言）", () => {
  it("PlatformUpdatesLive：0 条显空态卡片，列表与 SSE/轮询逻辑未动", () => {
    const live = read("components/evaluation/PlatformUpdatesLive.tsx");
    expect(live).toContain('data-testid="platform-updates-empty"');
    expect(live).toContain("updatesLabels.empty");
    expect(live).toContain("updatesLabels.emptyHint");
    expect(live).toContain("items.length === 0");
    // 连接逻辑原文未动：EventSource / 退避 / 轮询 / “刚刚”徽章均在。
    expect(live).toContain("new EventSource(");
    expect(live).toContain("MAX_FAILURES_BEFORE_POLL");
    expect(live).toContain("mergeLiveItems");
  });

  it("PlatformUpdatesSection：双空仍隐藏，评测品牌无动态也进右列分支", () => {
    const section = read("components/evaluation/PlatformUpdatesSection.tsx");
    expect(section).toContain("if (!hasMajor && !hasUpdates) return null");
    expect(section).toContain("shouldShowUpdatesColumn(hasUpdates, updatesViewAllHref)");
    expect(section).toContain("viewAllHref !== null");
    expect(section).toContain("{showUpdatesColumn ? (");
  });
});

describe("刚刚徽章口径（platformJustNowIds，与首页 FeaturedLive 同法）", () => {
  const nowMs = Date.parse("2026-12-15T00:20:00.000Z");
  const labels = buildUpdatesLabels((_, fb) => fb, "zh-CN");
  const item = (id: number, publishedAt: string): UpdateItem => ({
    id,
    platformSlug: "binance",
    module: "cex",
    channel: "x",
    kind: "official",
    title: "标题",
    summary: null,
    url: "https://example.com/post",
    mediaUrl: null,
    publishedAt,
    isPinned: false,
    accountHandle: null,
  });

  it("滞后入库条目（18 分钟前发布）推送到达不显刚刚，相对时间显 18 min ago", () => {
    const stale = item(1, new Date(nowMs - 18 * 60_000).toISOString());
    const { items, freshIds } = mergeLiveItems([], [stale]);
    expect(freshIds).toEqual([1]);
    expect(platformJustNowIds(items, freshIds, nowMs)).toEqual([]);
    expect(formatUpdateTime(stale.publishedAt, "zh-CN", labels, nowMs)).toBe("18 min ago");
    expect(isJustNowPublished(stale.publishedAt, nowMs)).toBe(false);
  });

  it("发布时间在阈值内的新条目正常打刚刚徽章", () => {
    const fresh = item(2, new Date(nowMs - 30_000).toISOString());
    const stale = item(3, new Date(nowMs - 18 * 60_000).toISOString());
    const { items, freshIds } = mergeLiveItems([], [stale, fresh]);
    expect(platformJustNowIds(items, freshIds, nowMs)).toEqual([2]);
  });

  it("阈值边界：<60 秒算刚刚，满 60 秒不算（与 formatUpdateTime 同源）", () => {
    const justIn = item(4, new Date(nowMs - JUST_NOW_THRESHOLD_MS + 1).toISOString());
    const justOut = item(5, new Date(nowMs - JUST_NOW_THRESHOLD_MS).toISOString());
    expect(platformJustNowIds([justIn, justOut], [4, 5], nowMs)).toEqual([4]);
    expect(formatUpdateTime(justIn.publishedAt, "zh-CN", labels, nowMs)).toBe(labels.timeJustNow);
    expect(formatUpdateTime(justOut.publishedAt, "zh-CN", labels, nowMs)).toBe("1 min ago");
  });

  it("非法日期与不在列表中的 id 不打徽章", () => {
    const bad = item(6, "not-a-date");
    expect(platformJustNowIds([bad], [6, 999], nowMs)).toEqual([]);
  });
});
