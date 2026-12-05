/**
 * P1 语言与社区组（L-1 / L-3 / L-4 / L-5）词典与 CI 缺 key 检查。
 *
 * 约定（写进测试文件头，供后人遵守）：
 * - 十语言严格齐 key：任一语言缺 key 即失败（CI 兜底检查——缺 key 在
 *   CI 报错，禁止静默回退中文进页面）。
 * - en/ko/th/es/fr/ar/ru 字典不得含汉字（CJK）；ja 含日文汉字合法，不纳入
 *   该断言（与 tests/a-group-i18n.test.ts 同款口径）。
 * - community 组新 key 在 ja/ko/th/es/fr/ar 行填英文等效回退值：
 *   社区只做 zh-CN/en 渲染，这些行永不显示；与 lib/i18n.ts
 *   getDictionary 对非中文语言缺 key 回退 en 的行为一致。
 * - platform.reward* 7 个 key 九语言全部实译（结构化奖励金额文案）。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { LOCALES, getDictionary } from "@/lib/i18n";

const root = process.cwd();
const CJK = /[\u4e00-\u9fff]/;
const readJson = (locale: string) =>
  JSON.parse(fs.readFileSync(path.join(root, "locales", `${locale}.json`), "utf8")) as Record<
    string,
    Record<string, string>
  >;

// 递归展平为 `section.key[.subkey]` 叶子映射（platform.updates.eventType.*
// 为三层嵌套；其余两层）。中间对象不进 map，叶子一律为字符串。
function flatten(dict: Record<string, unknown>, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(dict)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      for (const [k, v] of flatten(value as Record<string, unknown>, path)) out.set(k, v);
    } else {
      out.set(path, value as string);
    }
  }
  return out;
}

describe("词典十语言齐 key（缺 key 在 CI 报错）", () => {
  it("十语言 key 集合完全一致，无空值", async () => {
    const base = flatten(readJson("zh-CN"));
    expect(base.size).toBeGreaterThan(600);
    for (const locale of LOCALES) {
      const dict = flatten(readJson(locale));
      const missing = [...base.keys()].filter((k) => !dict.has(k));
      const extra = [...dict.keys()].filter((k) => !base.has(k));
      expect(missing, `${locale} 缺 key`).toEqual([]);
      expect(extra, `${locale} 多余 key`).toEqual([]);
      for (const [key, value] of dict) {
        expect(typeof value === "string" && value.trim().length > 0, `${locale}.${key} 为空`).toBe(
          true,
        );
      }
    }
  });

  it("getDictionary 合并后仍齐 key（运行时口径）", async () => {
    const counts = new Set<number>();
    for (const locale of LOCALES) {
      const dict = await getDictionary(locale);
      counts.add(Object.values(dict).reduce((n, s) => n + Object.keys(s).length, 0));
    }
    expect(counts.size).toBe(1);
  });

  it("A/E 组 40 个新 key 无英文 fallback（P1 跨组衔接）", async () => {
    // A 组 compare*/clearSearch/smallSample/login*（16 key）+ E 组
    // explorer/home 新 key（24 key）：非英文语言行不得与英文值相同。
    // 合法例外：timezoneUtc 在所有语言均为 "UTC"（通用缩写）；
    // timezoneLocal 在 es/fr 与英文同形（"Local"/"Locale" 本就是该语言的词）。
    const NEW_KEYS: Array<[string, string]> = [
      ...["compare", "compareSelected", "compareMax", "compareHint", "compareTitle", "compareRating", "compareReviews", "compareClicks", "compareReward", "compareOfficial", "compareClear", "compareVisit", "clearSearch"].map(
        (k) => ["apps", k] as [string, string],
      ),
      ["leaderboard", "smallSample"],
      ["reviews", "loginRequired"],
      ["reviews", "loginAction"],
      ...["incompatFormat", "incompatTx", "incompatToken", "incompatTokenUtxo", "incompatWhy", "spamWarningTitle", "spamSignalSpamToken", "spamSignalDust", "spamSignalSimilarSenders", "spamWarningNote", "spamTokenBadge", "copyVerifyAddress", "precisionUnavailable", "showingOf", "showingLatest", "filtersMatched", "loadMore", "showLess", "csvScopeNote", "timezone", "timezoneUtc", "timezoneLocal"].map(
        (k) => ["explorer", k] as [string, string],
      ),
      ["home", "entryExplorer"],
      ["home", "entryExplorerDesc"],
    ];
    expect(NEW_KEYS.length).toBe(40);
    const en = readJson("en");
    for (const locale of ["zh-CN", "zh-TW", "ko", "ja", "ar", "th", "es", "fr", "ru"] as const) {
      const dict = readJson(locale);
      for (const [section, key] of NEW_KEYS) {
        const value = dict[section][key];
        expect(value, `${locale}.${section}.${key} 缺 key`).toBeTruthy();
        if (key === "timezoneUtc") continue;
        if (key === "timezoneLocal" && (locale === "es" || locale === "fr")) continue;
        expect(value, `${locale}.${section}.${key} 仍为英文 fallback`).not.toBe(en[section][key]);
      }
    }
  });

  it("en/es/fr/ar/th/ru 词典不得含汉字；platform.reward* 十语言全部实译", async () => {
    for (const locale of ["en", "ko", "th", "es", "fr", "ar", "ru"] as const) {
      const dict = readJson(locale);
      // 递归展平后逐叶子检查（含 platform.updates.eventType.* 三层嵌套值）。
      for (const [key, value] of flatten(dict)) {
        // 合法例外：evaluation.methodology 是用户决定的方法论声明原文
        // （D7，2026-11-30 18:16：一字不改，各语种均展示中文原文），
        // 不是漏翻，故不在此断言内。
        if (key === "evaluation.methodology") continue;
        expect(CJK.test(value), `${locale}.${key} 不应含汉字: ${value}`).toBe(false);
      }
    }
    for (const locale of LOCALES) {
      const dict = readJson(locale);
      const rewardKeys = [
        "rewardUpTo",
        "rewardLimitedTime",
        "rewardPercentUpTo",
        // migration-048：rewardRebateUpTo / rewardReferral 已删除（返佣不展示，
        // 含 badge 与结构化模板），十语言词典同步删除，此处不再要求这两 key。
        "rewardPoints",
        "rewardToken",
      ];
      for (const key of rewardKeys) {
        expect(dict.platform[key], `${locale}.platform.${key}`).toBeTruthy();
      }
    }
  });
});
