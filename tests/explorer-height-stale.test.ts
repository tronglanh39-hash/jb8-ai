/**
 * 高度 stale 回退定向测试（2026-12-05 高度 stale 回退 lane）。
 *
 * 覆盖：applyStaleHeights 的回退两态（≤5 分钟旧值返回 + stale 标记、
 * 超 5 分钟置 null、恰好 5 分钟保留、heightsFetchedAt 取最旧、
 * heightsStale 聚合）、十语言 explorer.heightStale 词典键在位且含 {time}。
 * 说明：lastKnownHeights 是模块级内存（per-isolate），不直接测；回退逻辑
 * 是纯函数 applyStaleHeights，测试传假 Map 覆盖；fetchExplorerHomeData
 * 的接线（成功取数记入 lastKnown、回退在 C-守卫后应用）由 tsc +
 * next build + staging 冷缓存验证覆盖。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  applyStaleHeights,
  EXPLORER_HEIGHTS_MAX_AGE_MS,
} from "@/lib/explorer-home-cache";

const NOW = Date.parse("2026-12-05T10:00:00.000Z");
const iso = (ms: number) => new Date(ms).toISOString();
const LOCALES_10 = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];
const CJK = /[\u4e00-\u9fff]/;
const readJson = (locale: string) =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), "locales", `${locale}.json`), "utf8")) as Record<
    string,
    Record<string, string>
  >;

type Known = Map<string, { height: number; fetchedAt: string }>;

function known(entries: Array<[string, number, number]>): Known {
  return new Map(entries.map(([id, height, fetchedMs]) => [id, { height, fetchedAt: iso(fetchedMs) }]));
}

describe("applyStaleHeights：高度 stale 回退", () => {
  it("回退窗口常量为 5 分钟（与价格口径一致）", () => {
    expect(EXPLORER_HEIGHTS_MAX_AGE_MS).toBe(5 * 60 * 1000);
  });

  it("单链失败 + 旧值 4 分钟前 → 返回旧高度、heightsStale=true、heightsFetchedAt 为旧值时间", () => {
    const out = applyStaleHeights(
      { eth: 12345678, solana: null },
      known([["solana", 300000000, NOW - 4 * 60 * 1000]]),
      NOW,
    );
    expect(out.heights).toEqual({ eth: 12345678, solana: 300000000 });
    expect(out.heightsStale).toBe(true);
    expect(out.heightsFetchedAt).toBe(iso(NOW - 4 * 60 * 1000));
  });

  it("单链失败 + 旧值 6 分钟前 → 置 null、heightsStale=false", () => {
    const out = applyStaleHeights(
      { eth: 12345678, solana: null },
      known([["solana", 300000000, NOW - 6 * 60 * 1000]]),
      NOW,
    );
    expect(out.heights).toEqual({ eth: 12345678, solana: null });
    expect(out.heightsStale).toBe(false);
    expect(out.heightsFetchedAt).toBeNull();
  });

  it("旧值恰好 5 分钟 → 保留（边界含内，与价格口径一致）", () => {
    const out = applyStaleHeights(
      { solana: null },
      known([["solana", 300000000, NOW - 5 * 60 * 1000]]),
      NOW,
    );
    expect(out.heights).toEqual({ solana: 300000000 });
    expect(out.heightsStale).toBe(true);
  });

  it("多链回退时 heightsFetchedAt 取最旧合并值时间", () => {
    const out = applyStaleHeights(
      { eth: null, solana: null, btc: 870000 },
      known([
        ["eth", 12345678, NOW - 2 * 60 * 1000],
        ["solana", 300000000, NOW - 4 * 60 * 1000],
      ]),
      NOW,
    );
    expect(out.heights).toEqual({ eth: 12345678, solana: 300000000, btc: 870000 });
    expect(out.heightsStale).toBe(true);
    expect(out.heightsFetchedAt).toBe(iso(NOW - 4 * 60 * 1000));
  });

  it("全部新鲜 → 原样返回、heightsStale=false、heightsFetchedAt=null", () => {
    const out = applyStaleHeights(
      { eth: 12345678, solana: 300000000 },
      known([["eth", 12345000, NOW - 60 * 1000]]),
      NOW,
    );
    expect(out.heights).toEqual({ eth: 12345678, solana: 300000000 });
    expect(out.heightsStale).toBe(false);
    expect(out.heightsFetchedAt).toBeNull();
  });

  it("无 lastKnown 记录 → 失败链置 null，不崩", () => {
    const out = applyStaleHeights({ eth: null, solana: null }, new Map(), NOW);
    expect(out.heights).toEqual({ eth: null, solana: null });
    expect(out.heightsStale).toBe(false);
    expect(out.heightsFetchedAt).toBeNull();
  });

  it("旧值 fetchedAt 无法解析 → 置 null（不因脏数据误伤）", () => {
    const bad = new Map([["solana", { height: 300000000, fetchedAt: "not-a-date" }]]);
    const out = applyStaleHeights({ solana: null }, bad, NOW);
    expect(out.heights).toEqual({ solana: null });
    expect(out.heightsStale).toBe(false);
  });

  it("成功链的旧记录不影响结果（只在失败时查 lastKnown）", () => {
    const out = applyStaleHeights(
      { eth: 12345678 },
      known([["eth", 1, NOW - 60 * 1000]]),
      NOW,
    );
    expect(out.heights).toEqual({ eth: 12345678 });
    expect(out.heightsStale).toBe(false);
  });
});

describe("词典：十语言 explorer.heightStale 在位", () => {
  it("十语言均有 explorer.heightStale，非空且含 {time} 占位", () => {
    for (const loc of LOCALES_10) {
      const value = readJson(loc).explorer?.heightStale;
      expect(value, `${loc} 缺 explorer.heightStale`).toBeTruthy();
      expect(value, `${loc} explorer.heightStale 缺 {time}`).toContain("{time}");
    }
  });

  it("非 CJK 语言的 explorer.heightStale 不含汉字", () => {
    for (const loc of ["en", "ko", "th", "es", "fr", "ar", "ru"]) {
      expect(CJK.test(readJson(loc).explorer.heightStale), `${loc} explorer.heightStale 含汉字`).toBe(false);
    }
  });

  it("非英文语言的 explorer.heightStale 不等于英文值（实译，非 fallback）", () => {
    const en = readJson("en").explorer.heightStale;
    for (const loc of ["zh-CN", "zh-TW", "ko", "ja", "ar", "th", "es", "fr", "ru"]) {
      expect(readJson(loc).explorer.heightStale, `${loc} explorer.heightStale 仍为英文`).not.toBe(en);
    }
  });
});
