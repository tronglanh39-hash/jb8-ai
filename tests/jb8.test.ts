import { describe, expect, it } from "vitest";
import { PLATFORMS, getPlatform, getPlatformsByCategory } from "@/lib/data/platforms";
import { COMMUNITIES, getEnabledCommunities } from "@/lib/data/communities";
import { AD_SLOTS, ADS_SAMPLE } from "@/lib/data/ads";
import { LOCALES, getDictionary } from "@/lib/i18n";
import { buildAffiliateUrl, SOURCES } from "@/lib/affiliate";
import { CHAINS, CHAIN_IDS, detectQuery } from "@/lib/blockchain/types";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

describe("平台（需求书第4节：43家真实平台 = 30家原有 + 2026-11-27 扩容14家；GMGN 已于 2026-11-27 下线，BK8 已于 2026-11-28 下线）", () => {
  it("平台总数=43，41 家在线（coinex 已关闭、sportsbet 已下架，D 修复 2026-12-03）", () => {
    expect(PLATFORMS).toHaveLength(43);
    expect(PLATFORMS.filter((p) => p.active)).toHaveLength(41);
    expect(PLATFORMS.filter((p) => !p.active).map((p) => p.slug).sort()).toEqual([
      "coinex",
      "sportsbet",
    ]);
    const slugs = PLATFORMS.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(43);
  });
  it("GMGN 已下线（2026-11-27 用户决定），不在平台列表中；Aster 保留", () => {
    expect(getPlatform("gmgn")).toBeUndefined();
    expect(PLATFORMS.map((p) => p.slug)).not.toContain("gmgn");
    expect(getPlatform("aster")).toBeDefined();
  });
  it("BK8 已下线（2026-11-28 用户决定），不在平台列表中", () => {
    expect(getPlatform("bk8")).toBeUndefined();
    expect(PLATFORMS.map((p) => p.slug)).not.toContain("bk8");
  });
  it("分类数量：CEX 15 / DEX 13 / Casino 15", () => {
    expect(getPlatformsByCategory("cex", true)).toHaveLength(15);
    expect(getPlatformsByCategory("dex", true)).toHaveLength(13);
    expect(getPlatformsByCategory("casino", true)).toHaveLength(15);
    expect(getPlatformsByCategory("dex")).toHaveLength(13);
  });
  it("DEX第10家 Aster 已确认（用户 2026-11-25 决定）", () => {
    const aster = getPlatform("aster");
    expect(aster).toBeDefined();
    expect(aster?.active).toBe(true);
    expect(aster?.officialUrl).toBe("https://www.asterdex.com");
    expect(aster?.category).toBe("dex");
  });
  it("每家真实平台都有官方链接", () => {
    for (const p of PLATFORMS.filter((x) => x.active)) {
      expect(p.officialUrl.startsWith("https://")).toBe(true);
    }
  });
  it("原有10家CEX与10家Casino slug齐全", () => {
    for (const s of ["binance","okx","bybit","coinbase","kraken","upbit","bitget","kucoin","gate-io","cwallet"])
      expect(getPlatform(s)).toBeDefined();
    for (const s of ["bc-game","stake","shuffle","thrill","betfury","betpanda","rainbet","cloudbet","dexsport","roobet"])
      expect(getPlatform(s)).toBeDefined();
  });
});

describe("社区（用户 2026-11-28 决定：只显示五家）", () => {
  it("社区=8 行；五家启用且有链接，TikTok/Facebook/Instagram 禁用无链接", () => {
    expect(COMMUNITIES).toHaveLength(8);
    expect(COMMUNITIES.map((c) => c.slug)).toEqual([
      "telegram", "youtube", "x", "whatsapp", "threads", "tiktok", "facebook", "instagram",
    ]);
    // 五家：Telegram 真实链接，其余四家为官方首页占位链接（用户授权占位）。
    expect(getEnabledCommunities().map((c) => [c.slug, c.url])).toEqual([
      ["telegram", "https://t.me/wwnn"],
      ["youtube", "https://www.youtube.com"],
      ["x", "https://x.com"],
      ["whatsapp", "https://www.whatsapp.com"],
      ["threads", "https://www.threads.net"],
    ]);
    for (const c of COMMUNITIES) {
      expect(c.icon).toBe(`/communities/${c.slug}.svg`);
    }
    for (const slug of ["tiktok", "facebook", "instagram"]) {
      const c = COMMUNITIES.find((x) => x.slug === slug);
      expect(c?.url).toBeNull();
      expect(c?.enabled).toBe(false);
    }
  });
});

describe("十种语言（第11节）", () => {
  it("语言=10（新语言集：ru 为第十语言）", () => {
    expect(LOCALES).toEqual(["zh-CN","en","ja","ko","zh-TW","th","es","fr","ar","ru"]);
    expect(LOCALES).not.toContain("vi");
  });
  it("各语言字典 key 集合一致且无空值", async () => {
    const dicts = await Promise.all(LOCALES.map((l) => getDictionary(l)));
    const keys = Object.keys(dicts[0]).sort();
    expect(keys.length).toBeGreaterThan(0);
    const totalKeys = dicts[0] && Object.values(dicts[0]).reduce((n, s) => n + Object.keys(s).length, 0);
    expect(totalKeys).toBeGreaterThan(0);
    // 字典允许嵌套对象（如 platform.updates.eventType，SEO lane 2026-12-02
    // 补的 18 key）：按叶子路径比对 key 集、叶子值须为非空字符串。
    const leafPaths = (d: unknown, prefix = ""): string[] => {
      if (typeof d === "string") return [prefix];
      if (d && typeof d === "object") {
        return Object.entries(d as Record<string, unknown>).flatMap(([k, v]) =>
          leafPaths(v, prefix ? `${prefix}.${k}` : k),
        );
      }
      return [prefix];
    };
    const leafValues = (d: unknown): unknown[] => {
      if (typeof d === "string") return [d];
      if (d && typeof d === "object") {
        return Object.values(d as Record<string, unknown>).flatMap((v) => leafValues(v));
      }
      return [d];
    };
    const basePaths = leafPaths(dicts[0]).sort();
    expect(basePaths.length).toBeGreaterThan(0);
    for (const d of dicts) {
      expect(Object.keys(d).sort()).toEqual(keys);
      expect(leafPaths(d).sort()).toEqual(basePaths);
      for (const v of leafValues(d)) {
        expect(typeof v).toBe("string");
        expect((v as string).length).toBeGreaterThan(0);
      }
    }
    // 30s：10 语种字典动态 import 在并行负载下偶超默认 5s（实测 1.8s→5s+ 抖动），断言本身不变。
  }, 30000);
});

describe("五链（第7节）", () => {
  it("链=5", () => {
    expect(CHAIN_IDS).toHaveLength(5);
    expect(Object.keys(CHAINS).sort()).toEqual(["bsc","btc","eth","solana","tron"]);
  });
  it("detectQuery 识别 BTC 地址 / 0x 地址 / 区块高度", () => {
    expect(detectQuery("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa")?.chain).toBe("btc");
    expect(detectQuery("0x0000000000000000000000000000000000000000")?.type).toBe("address");
    expect(detectQuery("123456")?.type).toBe("block");
  });
});

describe("广告位（第8节：A-G）", () => {
  it("广告位 A-G 齐全且启用", () => {
    expect(AD_SLOTS.map((s) => s.code)).toEqual(["A","B","C","D","E","F","G"]);
    expect(AD_SLOTS.every((s) => s.active)).toBe(true);
  });
  it("静态示例广告已全部移除（2026-11-25 质量审计：虚构示例广告主不得再种入空库或回退展示）", () => {
    expect(ADS_SAMPLE.length).toBe(0);
  });
  it("浏览器结果页使用真实 AdSlot A", () => {
    // P2-0 拆分后：<AdSlot slot="A"> 在 _components/AddressResult.tsx 内渲染。
    const src = read("app/[locale]/explorer/result/_components/AddressResult.tsx");
    expect(src).toContain('<AdSlot slot="A"');
    expect(src).not.toContain("ad-slot-a");
  });
});

describe("Affiliate（第9节）", () => {
  it("UTM + click_id 生成", () => {
    const url = buildAffiliateUrl("https://www.binance.com", {
      source: "telegram", medium: "affiliate", campaign: "jb8", clickId: "test-id-1",
    });
    expect(url).toContain("utm_source=telegram");
    expect(url).toContain("click_id=test-id-1");
  });
  it("来源渠道齐全", () => {
    expect(SOURCES).toEqual(["telegram","tiktok","x","youtube","organic"]);
  });
  it("Aster 在推广路由中有真实官方链接", () => {
    const src = read("app/api/affiliate/click/route.ts");
    expect(src).toContain("aster");
    expect(src).toContain("https://www.asterdex.com");
    expect(src).not.toContain("dex-10-tbd");
  });
});

describe("数据库（第14节）", () => {
  const TABLES = ["profiles","platforms","platform_categories","platform_links","community_links","site_categories","site_submissions","site_comments","user_favorites","click_events","ad_slots","advertisers","ad_campaigns","ad_creatives","ad_impressions","ad_clicks","ad_billing_records","news_articles","announcements","translations","analytics_events","admin_roles","admin_audit_logs","api_configs"];
  it("schema.sql 含全部24张表", () => {
    const sql = read("database/schema.sql");
    for (const t of TABLES) expect(sql).toContain(`CREATE TABLE IF NOT EXISTS public.${t}`);
  });
  it("schema.sql 含 RLS：启用 + 公开只读策略", () => {
    const sql = read("database/schema.sql");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
    expect(sql).toContain("CREATE POLICY");
    expect(sql).toContain("service_role");
  });
  it("seed.sql 含43家平台（含 Aster、不含 GMGN 与 BK8）与8社区", () => {
    const seed = read("database/seed.sql");
    expect(seed).toContain("'aster'");
    expect(seed).not.toContain("dex-10-tbd");
    for (const p of PLATFORMS) expect(seed).toContain(`'${p.slug}'`);
    for (const c of COMMUNITIES) expect(seed).toContain(`'${c.slug}'`);
  });
});

describe("品牌牌（用户 2026-11-25 决定：直接二次设计，无需等待授权；2026-11-27 决定：官方为准、二次设计并行）", () => {
  it("43 个平台品牌文件齐全：二次设计 SVG 含平台名与品牌主色，官方 Logo 原样展示（无二次设计 SVG 的官方品牌走 PNG）", () => {
    for (const p of PLATFORMS) {
      const f = path.join(root, "public/platforms", `${p.slug}.svg`);
      // 官方品牌若无二次设计 SVG（如 Pancake 2026-11-30 改名后旧 SVG 归档），
      // 改走官方 PNG，断言 PNG 在位即可。
      if ((p.logoKind ?? "jb8") === "official" && !fs.existsSync(f)) {
        expect(fs.existsSync(path.join(root, "public/platforms", `${p.slug}.png`))).toBe(true);
        continue;
      }
      expect(fs.existsSync(f)).toBe(true);
      const svg = fs.readFileSync(f, "utf8");
      expect(svg.length).toBeGreaterThan(100);
      expect(svg).toContain("<svg");
      if ((p.logoKind ?? "jb8") === "jb8") {
        expect(svg).toContain(p.name);
        expect(svg).toContain(p.brandColor);
        expect(svg).toContain("JB8.ai");
      }
      // 官方 Logo 的品牌色/字标细节由 tests/platform-visual.test.ts 按官方来源逐家断言。
    }
  });
  it("JB8.ai 自有品牌资产齐全", () => {
    for (const f of ["logo.svg","logo-icon.svg","favicon.svg","logo-dark.svg","logo-light.svg"])
      expect(fs.existsSync(path.join(root, "public/brand", f))).toBe(true);
    // 2026-12-04 发光款（全站 Logo）：横版 lockup + 独立图标裁切 + 动态版视频。
    for (const f of ["logo-luminous.png","logo-icon-luminous.png","logo-luminous-animated.mp4"])
      expect(fs.existsSync(path.join(root, "public/brand", f))).toBe(true);
  });
  it("轨道、Web3 App、详情页引用品牌牌 SVG（V3.8：旧分类页已下线，改为 /apps；Logo 替换轮 B 组：回退集中到 lib/logo-manifest.ts）", () => {
    // 渲染处统一走 resolveLogoPath（manifest 内 ready 品牌走新 PNG，其余回退原地址）
    expect(read("components/LogoTrack.tsx")).toContain("resolveLogoPath(platform.slug, platform.logoPath)");
    expect(read("app/[locale]/apps/PlatformCard.tsx")).toContain("resolveLogoPath(platform.slug, platform.logoPath)");
    expect(read("app/[locale]/platform/[slug]/page.tsx")).toContain("resolveLogoPath(platform.slug, platform.logoPath)");
    // 回退本身仍在：manifest 内非 ready 品牌回退原 logo_path 或 `/platforms/${slug}.svg`
    expect(read("lib/logo-manifest.ts")).toContain("`/platforms/${slug}.svg`");
    // A 组 2026-11-26 翻译修复：品牌牌说明不再写死在页面里，改走字典 platform.brandNote
    //（docs/i18n-patch-a.json，九语言）；页面只保留 key 引用。
    expect(read("app/[locale]/platform/[slug]/page.tsx")).toContain("platform.brandNote");
    const patch = JSON.parse(fs.readFileSync(path.join(root, "docs/i18n-patch-a.json"), "utf8")) as Record<string, Record<string, Record<string, string>>>;
    expect(patch["zh-CN"].platform.brandNote).toContain("商标归各自权利人所有");
  });
  it("品牌总览页与文档齐全", () => {
    expect(fs.existsSync(path.join(root, "app/[locale]/brand/page.tsx"))).toBe(true);
    expect(fs.existsSync(path.join(root, "docs/BRAND_CARDS.md"))).toBe(true);
    expect(read("docs/TRADEMARK.md")).toContain("无需等待授权");
    expect(read("docs/BRAND.md")).toContain("JB8.ai");
  });
});

describe("语言路由与健康检查（回归：vi 已下线；AD-7（2026-11-30）曾以 proxy.ts 写 <html lang>，因 OpenNext 1.20.18 中间件转换层带 Cookie 即崩溃（ab5b3674 回归：全部已登录 /api/* 500）已删除、永不再建；<html lang> 改由根布局按 Cookie > Accept-Language 判定，URL 语言由 [locale]/layout 的外层 div 与 DocumentLocale 承担；语言校验仍由 [locale]/layout.tsx 承担）", () => {
  it("[locale]/layout 对非法语言（含 vi）重定向到 /zh-CN，i18n 清单不含 vi", () => {
    const src = read("app/[locale]/layout.tsx");
    // 2026-12-05 行情统一修复 E：非法语言的重定向目标改由
    // invalidLocaleRedirectTarget 统一算（裸顶级 slug 保留、其余回首页），
    // 不再是写死的 redirect(`/${DEFAULT_LOCALE}`)；目标值本身由
    // tests/market-unify.test.ts E 节断言（非法语言 → /zh-CN）。
    expect(src).toContain("redirect(invalidLocaleRedirectTarget(raw))");
    expect(src).toContain("LOCALES");
    expect(read("lib/i18n.ts")).not.toContain('"vi"');
    // AD-7 回归底线：proxy.ts / middleware.ts 均不存在——OpenNext 1.20.18
    // 的中间件转换层在请求带 Cookie 时崩溃（cookie.default.parse 未定义），
    // worker 入口对所有请求都先过中间件，任何中间件文件都会让已登录 /api/* 500
    //（2026-11-30 ab5b3674 回归）。根布局与 resolveLocale 不得再读中间件请求头。
    expect(fs.existsSync(path.join(root, "proxy.ts"))).toBe(false);
    expect(fs.existsSync(path.join(root, "middleware.ts"))).toBe(false);
    // 2026-12-02 lang 修复（多根布局）：顶层 app/layout.tsx 已删除，根布局现为
    // app/[locale]/layout.tsx 与 app/(root)/layout.tsx，两处均不得读中间件请求头。
    expect(read("app/[locale]/layout.tsx")).not.toContain("x-jb8-locale");
    expect(read("app/(root)/layout.tsx")).not.toContain("x-jb8-locale");
    expect(read("lib/i18n.ts")).not.toContain("x-jb8-locale");
    expect(read("lib/i18n.ts")).not.toContain("headerLocale");
  });
  it("健康检查由真实数据源计数，不硬编码 locales: 8；链数以 V3.8 的 21 条链注册表为准", () => {
    const src = read("app/api/health/route.ts");
    expect(src).not.toContain("locales: 8");
    expect(src).toContain("LOCALES.length");
    expect(src).toContain("CHAIN_IDS20.length");
    // D 修复（2026-12-03）：平台数以 D1 在线 COUNT 为准（与 /apps 的 49 一致），
    // D1 不可用时回退注册表 active 数并在响应里注明来源；不再用 PLATFORMS.length
    //（静态注册表 43 家含已下线的 coinex、sportsbet，缺 8 趣站）。
    expect(src).toContain("active = 1 AND deleted_at IS NULL");
    expect(src).toContain("platformsSource");
    expect(src).not.toContain("PLATFORMS.length");
  });
});

describe("路由与后台", () => {
  it("后台一级菜单文件齐全", () => {
    for (const p of ["app/admin/page.tsx","app/admin/platforms/page.tsx","app/admin/communities/page.tsx","app/admin/sites/page.tsx","app/admin/ads/page.tsx","app/admin/affiliate/page.tsx","app/admin/chains/page.tsx","app/admin/users/page.tsx","app/admin/settings/page.tsx"])
      expect(fs.existsSync(path.join(root, p))).toBe(true);
  });
  it("首页无登录表单，登录只在独立页", () => {
    const home = read("app/[locale]/(home)/page.tsx");
    expect(home.toLowerCase()).not.toContain("google");
    expect(fs.existsSync(path.join(root, "app/[locale]/login/page.tsx"))).toBe(true);
  });
  it("无钱包监控/余额提醒/Webhook 实现（仅有“不含”声明注释）", () => {
    const all = ["lib/blockchain/index.ts","lib/blockchain/btc.ts","app/api/blockchain/route.ts"]
      .map(read).join("\n");
    expect(all).not.toMatch(/webhook_url|Webhook\(|setInterval|subscribe/i);
    expect(all).toContain("不含任何监控");
  });
});
