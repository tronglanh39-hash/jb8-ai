/**
 * 页面缓存（2026-12-01，page-cache lane）回归测试。
 *
 * 覆盖：
 * 1. OpenNext 缓存三件套已启用（R2 增量缓存 + DO 队列 + D1 标签缓存），
 *    且 wrangler（生产 + staging）绑定与 DO 迁移齐全、两只 R2 桶名正确。
 * 2. 迁移 069 的 revalidations 表结构与 @opennextjs/cloudflare 的
 *    d1-next-tag-cache 适配器一致（列 + UNIQUE(tag) ON CONFLICT REPLACE），
 *    回滚只删该表。
 * 3. next.config.ts 边缘缓存正则含第十语言 ru。
 * 4. 布局数据跨请求缓存包装存在（layout-data 标签、revalidate 60），且
 *    无 D1 时返回与原函数一致的默认值（不崩、不返回脏数据）。
 * 5. revalidateHome() 内含 revalidateTag("layout-data", { expire: 0 })（后台保存后
 *    布局缓存立即失效，“改完立即生效”）。
 * 6. 浏览器首页上游取数走 getExplorerHomeData（60 秒缓存），页内不再
 *    直调 getLatestHeight20 / queryChain20 / getPrices。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_BRAND_THEME,
  DEFAULT_LANGUAGE_SETTINGS,
  defaultNavItems,
  getBrandTheme,
  getLanguageSettings,
  getNavItems,
  getPublishedSiteTexts,
  getSetting,
} from "@/lib/site-config";
import { getLegalTitles } from "@/lib/legal-content";
import { LEGAL_PAGE_SLUGS } from "@/lib/legal-content";
import { getExplorerHomeData } from "@/lib/explorer-home-cache";

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

describe("OpenNext 缓存三件套配置", () => {
  it("open-next.config.ts 启用 R2 增量缓存 + DO 队列 + D1 标签缓存", () => {
    const src = read("open-next.config.ts");
    expect(src).toContain("r2IncrementalCache");
    expect(src).toContain("doQueue");
    expect(src).toContain("d1NextTagCache");
    expect(src).toContain("incrementalCache: r2IncrementalCache");
    expect(src).toContain("queue: doQueue");
    expect(src).toContain("tagCache: d1NextTagCache");
  });

  it("wrangler.toml 与 wrangler.staging.toml 绑定与 DO 迁移齐全", () => {
    for (const file of ["wrangler.toml", "wrangler.staging.toml"]) {
      const src = read(file);
      expect(src).toContain('binding = "NEXT_INC_CACHE_R2_BUCKET"');
      expect(src).toContain('name = "NEXT_CACHE_DO_QUEUE"');
      expect(src).toContain('class_name = "DOQueueHandler"');
      expect(src).toContain('binding = "NEXT_TAG_CACHE_D1"');
      expect(src).toContain('new_sqlite_classes = ["DOQueueHandler"]');
    }
    expect(read("wrangler.toml")).toContain('bucket_name = "jb8-ai-opennext-cache"');
    expect(read("wrangler.staging.toml")).toContain(
      'bucket_name = "jb8-ai-staging-opennext-cache"',
    );
    // 标签缓存复用运营库（与 DB 同库、不同绑定名），不另建库。
    expect(read("wrangler.toml")).toContain('database_id = "31ac45d1-16c7-4019-9e15-c8cfbe007b0f"');
    expect(read("wrangler.staging.toml")).toContain(
      'database_id = "afb2bf95-25b1-4820-a561-6387b6ce2c1c"',
    );
  });

  it("迁移 069 的 revalidations 表与 d1-next-tag-cache 适配器一致", () => {
    const src = read("database/migration-069-tag-cache-revalidations-20261201.sql");
    expect(src).toContain("CREATE TABLE IF NOT EXISTS revalidations");
    expect(src).toContain("tag TEXT NOT NULL");
    expect(src).toContain("revalidatedAt INTEGER NOT NULL");
    expect(src).toContain("stale INTEGER");
    expect(src).toContain("expire INTEGER default NULL");
    expect(src).toContain("UNIQUE(tag) ON CONFLICT REPLACE");
    const rollback = read(
      "database/migration-069-tag-cache-revalidations-20261201-ROLLBACK.sql",
    );
    expect(rollback).toContain("DROP TABLE IF EXISTS revalidations");
  });

  it("next.config.ts 边缘缓存正则含第十语言 ru", () => {
    const src = read("next.config.ts");
    expect(src).toContain("zh-CN|zh-TW|en|ko|ja|ar|th|es|fr|ru");
  });
});

describe("布局数据跨请求缓存", () => {
  it("包装函数带 layout-data 标签与 revalidate 60", () => {
    for (const file of ["lib/site-config.ts", "lib/legal-content.ts"]) {
      const src = read(file);
      expect(src).toContain('tags: ["layout-data"]');
      expect(src).toContain("revalidate: 60");
    }
    const siteConfig = read("lib/site-config.ts");
    for (const name of [
      "getCachedNavItems",
      "getCachedSiteTexts",
      "getCachedBrandTheme",
      "getCachedLanguageSettings",
      "getCachedSetting",
    ]) {
      expect(siteConfig).toContain(name);
    }
    expect(read("lib/legal-content.ts")).toContain("getCachedLegalTitles");
  });

  it("无 D1 时包装的委托目标返回与原函数一致的默认值", async () => {
    // 注意：unstable_cache 包装本身不能在 vitest 里调用（无 Next 增量缓存，
    // 会抛 "incrementalCache missing"——这是测试环境限制，Worker 内有 R2
    // 缓存时正常）。这里验包装委托的目标函数：包装内 getDb() 为 null 时
    // 调的正是它们，行为一致即包装在无库时返回默认值、不崩。
    expect(await getNavItems(null, "en")).toEqual(defaultNavItems("en"));
    expect(await getPublishedSiteTexts(null, "en")).toEqual(new Map());
    expect(await getBrandTheme(null)).toEqual(DEFAULT_BRAND_THEME);
    expect(await getLanguageSettings(null)).toEqual(DEFAULT_LANGUAGE_SETTINGS);
    expect(await getSetting(null, "no_such_key_20261201")).toBeNull();
    const titles = await getLegalTitles(null, "en");
    for (const slug of LEGAL_PAGE_SLUGS) {
      expect(typeof titles[slug]).toBe("string");
      expect(titles[slug].length).toBeGreaterThan(0);
    }
  });

  it("revalidateHome() 内含 revalidateTag(layout-data, { expire: 0 })", () => {
    const src = read("app/api/admin/_lib.ts");
    // { expire: 0 }：下一请求阻塞重验证、直接返回新值（“改完立即生效”）；
    // 单参形式在 Next 16 已废弃且 tsc 报错，故须带第二参数。
    expect(src).toContain('revalidateTag("layout-data", { expire: 0 })');
  });

  it("根布局七路数据走缓存包装，不再直调原函数", () => {
    const src = read("app/[locale]/layout.tsx");
    for (const name of [
      "getCachedNavItems",
      "getCachedSiteTexts",
      "getCachedBrandTheme",
      "getCachedLegalTitles",
      "getCachedLanguageSettings",
      "getCachedSetting",
    ]) {
      expect(src).toContain(name);
    }
    expect(src).not.toContain("getNavItems(getDb()");
    expect(src).not.toContain("getSiteTexts(getDb()");
    expect(src).not.toContain("getBrandThemeCached(getDb()");
    expect(src).not.toContain("getLegalTitles(getDb()");
    expect(src).not.toContain("getLanguageSettingsCached(getDb()");
    expect(src).not.toContain('getSetting(getDb()');
  });
});

describe("浏览器首页上游数据缓存", () => {
  it("getExplorerHomeData 存在且为 60 秒缓存", () => {
    expect(typeof getExplorerHomeData).toBe("function");
    const src = read("lib/explorer-home-cache.ts");
    expect(src).toContain("revalidate: 60");
    expect(src).toContain('["explorer-home"]');
  });

  it("浏览器页走缓存调用，不再直调上游取数", () => {
    const src = read("app/[locale]/explorer/page.tsx");
    expect(src).toContain("getExplorerHomeData(");
    expect(src).not.toContain("getLatestHeight20(");
    expect(src).not.toContain("queryChain20(");
    expect(src).not.toContain("getPrices(");
    expect(src).toContain("export const dynamic = 'force-dynamic'");
  });
});

describe("部署阻塞 1 号：getCachedSiteTexts 的 Map 不可进 unstable_cache", () => {
  it("缓存层只存可序列化条目，出口处还原为 Map", () => {
    // 根因：unstable_cache 会序列化缓存值，Map 序列化后变 {}（JSON 无
    // Map 口径），缓存命中后 Footer 的 siteTexts.get() 抛错、全站 500
    // （首次 200、之后每次 500）。修法：缓存层只存 [key, value][]，
    // 出口处 new Map() 还原；缓存键加 v2，避免旧缓存里的 {} 被读回。
    const src = read("lib/site-config.ts");
    // 缓存的 unstable_cache 回调返回条目数组（可序列化），不是 Map。
    expect(src).toContain("Promise<[string, string][]>");
    expect(src).toContain("[...m.entries()]");
    // 出口处把条目还原为 Map，调用方（layout/Footer）拿到的仍是 Map。
    expect(src).toContain("new Map(await getCachedSiteTextEntries(locale))");
    // getCachedSiteTexts 不再是 unstable_cache 的直接赋值（不再把 Map
    // 交给缓存序列化），而是普通 async 函数。
    expect(src).not.toMatch(
      /export const getCachedSiteTexts = unstable_cache\(/,
    );
    // 缓存键已换 v2，旧缓存里的 {} 不会被读回。
    expect(src).toContain('"layout-site-texts-v2"');
  });

  it("条目数组经 JSON 往返仍可还原为可用 Map（Map 本身不行）", () => {
    // 直接钉住根因的序列化口径：Map → JSON → {}（丢数据且无 .get），
    // 而 [k, v][] → JSON → 原样，可 new Map() 还原且 .get() 正常。
    const map = new Map([
      ["footer:copyright", "© 2026 JB8.ai"],
      ["footer:risk_notice", "Risk disclosure"],
    ]);
    expect(JSON.parse(JSON.stringify(map))).toEqual({});
    const entries: [string, string][] = [...map.entries()];
    const roundTripped = JSON.parse(JSON.stringify(entries)) as [string, string][];
    const restored = new Map(roundTripped);
    expect(restored.get("footer:copyright")).toBe("© 2026 JB8.ai");
    expect(restored.get("footer:risk_notice")).toBe("Risk disclosure");
    expect(restored.get("footer:missing")).toBeUndefined();
  });
});
