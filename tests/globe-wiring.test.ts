/**
 * 地球仪接线 lane（lane 5）定向测试：
 * G11（33 家硬上限与黑名单写入拒绝）、流星配置校验、种子回退、
 * 177 国名单、10 语种 globe 键齐全、CN/KH/MY 旗帜在位。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  GLOBE_BLACKLIST,
  GLOBE_MEMBER_CAP,
  parseMeteorConfig,
  validateMemberInsert,
  validateMeteorConfig,
} from "@/lib/globe/admin";
import { GLOBE_COUNTRIES_177 } from "@/lib/globe/countries-177";
import { getGlobeData } from "@/lib/globe/server";
import { getAdminDict } from "@/lib/admin-i18n";

const root = process.cwd();
const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];
const CJK = /[\u4e00-\u9fff]/;

/** GlobeSection 实际消费的全部词条键（ZH/EN 内置映射 + 两面板 t() 调用并集）。 */
const GLOBE_KEYS = [
  "title", "subtitle", "searchPlaceholder", "searchHint", "filterAll", "filterCex",
  "filterCasino", "filterDex", "sunLabel", "sunManual", "sunRealtime", "pause", "resume",
  "reset", "launchMeteor", "meteorBusy", "meteorLocked", "pausedBadge", "postSuccess", "postFailed",
  "postsLoadFailed", "top5Asian", "close", "offlineVenues", "onlineRegulation",
  "web3Availability", "groupCasino", "groupCex", "groupDex", "groupRestricted",
  "groupUnconfirmed", "restrictedBadge", "unconfirmedBadge", "noneInGroup", "web3Loading",
  "communityPosts", "loading", "noPosts", "likes", "postReview", "checkingLogin",
  "loginToPost", "yourRating", "postTitlePh", "postBodyPh", "postSubmit", "posting",
  "postInvalid", "score", "noScore", "lastVerified", "about", "noDescription",
  "viewReview", "viewCommunity", "officialSite", "fallbackOffline", "fallbackOnline",
];

describe("G11：33 家硬上限与黑名单（写路径服务端校验）", () => {
  it("T1+T2+T3 已满 33 家时第 34 家拒绝写入", () => {
    expect(
      validateMemberInsert({
        slug: "mexc",
        layerSlug: "cex",
        currentCappedTotal: 33,
        existingSlugs: [],
      }),
    ).toMatch(/33/);
  });

  it("未满 33 家时可写入", () => {
    expect(
      validateMemberInsert({
        slug: "mexc",
        layerSlug: "cex",
        currentCappedTotal: 32,
        existingSlugs: [],
      }),
    ).toBeNull();
  });

  it("黑名单四家永远不可入轨（即使未满 33 家）", () => {
    for (const slug of GLOBE_BLACKLIST) {
      expect(
        validateMemberInsert({
          slug,
          layerSlug: "casino",
          currentCappedTotal: 0,
          existingSlugs: [],
        }),
      ).toMatch(/黑名单/);
    }
  });

  it("已在轨的平台不可重复入轨", () => {
    expect(
      validateMemberInsert({
        slug: "stake",
        layerSlug: "casino",
        currentCappedTotal: 10,
        existingSlugs: ["stake"],
      }),
    ).toMatch(/已在轨道/);
  });

  it("预留轨（expand1/expand2）不计入 33 上限", () => {
    expect(
      validateMemberInsert({
        slug: "mexc",
        layerSlug: "expand1",
        currentCappedTotal: 33,
        existingSlugs: [],
      }),
    ).toBeNull();
  });

  it("上限常量为 33", () => {
    expect(GLOBE_MEMBER_CAP).toBe(33);
  });
});

describe("流星配置校验", () => {
  it("非法间隔夹回范围、非法 slug 回默认", () => {
    const { config, fixed } = validateMeteorConfig({
      casinoCadenceSec: 5,
      asianCadenceSec: 9999,
      asianArticleSlug: "Bad Slug!",
    });
    expect(config.casinoCadenceSec).toBe(10);
    expect(config.asianCadenceSec).toBe(600);
    expect(config.asianArticleSlug).toBe("top-5-asian-online-casinos-2026");
    expect(fixed).toBe(true);
  });

  it("合法配置原样通过", () => {
    const { config, fixed } = validateMeteorConfig({
      casinoCadenceSec: 30,
      asianCadenceSec: 90,
      asianArticleSlug: "top-5-asian-online-casinos-2026",
    });
    expect(config).toEqual({
      casinoCadenceSec: 30,
      asianCadenceSec: 90,
      asianArticleSlug: "top-5-asian-online-casinos-2026",
    });
    expect(fixed).toBe(false);
  });

  it("非法 JSON 回默认配置", () => {
    expect(parseMeteorConfig("{not json")).toEqual({
      casinoCadenceSec: 30,
      asianCadenceSec: 90,
      asianArticleSlug: "top-5-asian-online-casinos-2026",
    });
    expect(parseMeteorConfig(null)).toEqual({
      casinoCadenceSec: 30,
      asianCadenceSec: 90,
      asianArticleSlug: "top-5-asian-online-casinos-2026",
    });
  });
});

describe("种子回退（public/globe/seed.json，D1 未接通）", () => {
  it("种子 5 轨 33 成员，黑名单 0 命中", () => {
    const seed = JSON.parse(
      fs.readFileSync(path.join(root, "public/globe/seed.json"), "utf8"),
    ) as {
      layers: Array<{ slug: string; members: Array<{ slug: string }> }>;
      countries: Array<{ iso2: string }>;
      meteor: { casinoCadenceSec: number; asianCadenceSec: number };
    };
    expect(seed.layers).toHaveLength(5);
    const members = seed.layers.flatMap((l) => l.members.map((m) => m.slug));
    expect(members).toHaveLength(33);
    expect(new Set(members).size).toBe(33);
    for (const slug of GLOBE_BLACKLIST) {
      expect(members).not.toContain(slug);
    }
    expect(seed.countries).toHaveLength(13);
    expect(seed.meteor).toEqual({
      casinoCadenceSec: 30,
      asianCadenceSec: 90,
      asianArticleSlug: "top-5-asian-online-casinos-2026",
    });
  });

  it("getGlobeData(null) 走种子回退：demo=true，33 成员，175 国，分数全 null", async () => {
    const data = await getGlobeData(null, "en");
    expect(data.demo).toBe(true);
    expect(data.layers.flatMap((l) => l.members)).toHaveLength(33);
    expect(data.countries).toHaveLength(175);
    expect(data.layers.flatMap((l) => l.members).every((m) => m.score === null)).toBe(true);
    expect(data.meteor.casinoCadenceSec).toBe(30);
    expect(data.meteor.asianCadenceSec).toBe(90);
  });
});

describe("177 国名单（TopoJSON 生成）", () => {
  it("175 条有 ISO2 码，唯一，含 CN/KH/MY/XK", () => {
    expect(GLOBE_COUNTRIES_177).toHaveLength(175);
    const iso2s = GLOBE_COUNTRIES_177.map((c) => c.iso2);
    expect(new Set(iso2s).size).toBe(175);
    for (const iso of ["CN", "KH", "MY", "US", "XK"]) {
      expect(iso2s).toContain(iso);
    }
    for (const c of GLOBE_COUNTRIES_177) {
      expect(c.nameEn.trim().length).toBeGreaterThan(0);
    }
  });
});

describe("10 语种 globe 词条齐全", () => {
  // followup 改写原因：手动发射被拒新增 meteorBusy 词条
  // （GlobeSection 按钮“飞行中，稍后再试”），57→58。
  it("58 键全量、键集一致、无空值", () => {
    expect(GLOBE_KEYS).toHaveLength(58);
    let base: string[] | null = null;
    for (const locale of LOCALES) {
      const dict = JSON.parse(
        fs.readFileSync(path.join(root, "locales", `${locale}.json`), "utf8"),
      ) as { globe?: Record<string, string> };
      expect(dict.globe, `${locale} 缺 globe 分区`).toBeDefined();
      const keys = Object.keys(dict.globe ?? {}).sort();
      if (!base) base = keys;
      expect(keys).toEqual(base);
      for (const key of GLOBE_KEYS) {
        expect(dict.globe?.[key], `${locale}.globe.${key}`).toBeTruthy();
        expect(typeof dict.globe?.[key]).toBe("string");
        expect((dict.globe?.[key] ?? "").trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("en/ko/th/es/fr/ar/ru 的 globe 词条不含汉字", () => {
    for (const locale of ["en", "ko", "th", "es", "fr", "ar", "ru"]) {
      const dict = JSON.parse(
        fs.readFileSync(path.join(root, "locales", `${locale}.json`), "utf8"),
      ) as { globe: Record<string, string> };
      for (const [key, value] of Object.entries(dict.globe)) {
        expect(CJK.test(value), `${locale}.globe.${key} 含汉字`).toBe(false);
      }
    }
  });
});

describe("旗帜：CN/KH/MY 真实旗帜在位", () => {
  it.each(["cn", "kh", "my"])("%s.svg 存在且为 640×480 旗帜 SVG", (code) => {
    const file = fs.readFileSync(path.join(root, "public/flags", `${code}.svg`), "utf8");
    expect(file).toContain("<svg");
    expect(file).toContain('viewBox="0 0 640 480"');
    expect(file).not.toContain("TODO");
  });
});

describe("后台 globe 词典分区中英齐 key", () => {
  it("zh/en globe 分区键集一致", () => {
    const zh = getAdminDict("zh").globe as Record<string, unknown>;
    const en = getAdminDict("en").globe as Record<string, unknown>;
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
    for (const key of Object.keys(zh)) {
      expect(typeof zh[key] === "string" || Array.isArray(zh[key]) || typeof zh[key] === "function").toBe(true);
    }
  });
});
