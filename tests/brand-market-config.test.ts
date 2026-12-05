/**
 * G1 品牌主题前台接线 + G3 市场行情后台可配（D 组，2026-11-26）。
 *
 * 覆盖：
 * - parseBrandTheme / isSafeLogoUrl / brandCustomLogoUrl：字段校验、夹取、Logo 安全规则；
 * - getBrandTheme（内存 D1）：已存主题生效、缺键/损坏回默认；
 * - parseMarketCoinDef / parseMarketCoins / parseMarketCoinLines / parseRefreshSeconds；
 * - getMarketConfig（内存 D1）：三键生效、缺键/损坏回默认、间隔夹取；
 * - getMarketSnapshot(config)：快照按后台清单出币、refreshSeconds 回传、缓存键含币种指纹；
 * - 静态接线断言：布局注入变量、Logo/PriceBoard/settings 页接了新配置。
 *
 * 不测：/api/admin/settings PUT 的服务端校验（需管理员守卫，见 tests/admin-api.test.ts
 * 的守卫模式）与真实浏览器渲染——由总协调人上线验证（后台改主题/改清单后看前台）。
 */
import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { makeD1 } from "./fake-d1";
import {
  parseBrandTheme,
  isSafeLogoUrl,
  brandCustomLogoUrl,
  getBrandTheme,
  DEFAULT_BRAND_THEME,
  DEFAULT_LOGO_URL,
} from "@/lib/site-config";
import {
  parseMarketCoinDef,
  parseMarketCoins,
  parseMarketCoinLines,
  parseRefreshSeconds,
  getMarketConfig,
  DEFAULT_COINS,
  EXPANDED_COINS,
  DEFAULT_REFRESH_SECONDS,
} from "@/lib/market";

function freshDb() {
  const database = new DatabaseSync(":memory:");
  database.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));
  return { database, db: makeD1(database) };
}

function setSetting(database: DatabaseSync, key: string, value: string) {
  database
    .prepare("INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(key, value, "2026-11-26T00:00:00.000Z");
}

/* ---------------- G1：品牌主题解析 ---------------- */

describe("G1 parseBrandTheme", () => {
  it("缺失/损坏输入回默认主题", () => {
    expect(parseBrandTheme(null)).toEqual(DEFAULT_BRAND_THEME);
    expect(parseBrandTheme(undefined)).toEqual(DEFAULT_BRAND_THEME);
    expect(parseBrandTheme("")).toEqual(DEFAULT_BRAND_THEME);
    expect(parseBrandTheme("{not json")).toEqual(DEFAULT_BRAND_THEME);
    expect(parseBrandTheme(42)).toEqual(DEFAULT_BRAND_THEME);
    expect(parseBrandTheme([])).toEqual(DEFAULT_BRAND_THEME);
  });

  it("合法全字段 JSON 逐项生效", () => {
    const t = parseBrandTheme(
      JSON.stringify({
        logo_url: "/brand/custom.png",
        logo_dark_url: "/brand/custom-dark.png",
        logo_icon_url: "/brand/custom-icon.png",
        favicon_url: "/brand/custom-favicon.png",
        animation_enabled: false,
        animation_speed_s: 6,
        primary_color: "#ff0000",
        button_style: "pill",
        radius: "20",
        font: "serif",
      }),
    );
    expect(t).toEqual({
      logo_url: "/brand/custom.png",
      logo_dark_url: "/brand/custom-dark.png",
      logo_icon_url: "/brand/custom-icon.png",
      favicon_url: "/brand/custom-favicon.png",
      animation_enabled: false,
      animation_speed_s: 6,
      primary_color: "#FF0000",
      button_style: "pill",
      radius: "20",
      font: "serif",
    });
  });

  it("非法字段逐项回默认，合法字段保留", () => {
    const t = parseBrandTheme({
      logo_url: "javascript:alert(1)",
      animation_speed_s: 99,
      primary_color: "purple",
      button_style: "round",
      radius: "abc",
      font: "comic",
    });
    expect(t.logo_url).toBe(DEFAULT_BRAND_THEME.logo_url);
    expect(t.animation_speed_s).toBe(30);
    expect(t.primary_color).toBe(DEFAULT_BRAND_THEME.primary_color);
    expect(t.button_style).toBe(DEFAULT_BRAND_THEME.button_style);
    expect(t.radius).toBe(DEFAULT_BRAND_THEME.radius);
    expect(t.font).toBe(DEFAULT_BRAND_THEME.font);
  });

  it("动效速度夹取 4–30（数字与字符串均可）", () => {
    expect(parseBrandTheme({ animation_speed_s: 2 }).animation_speed_s).toBe(4);
    expect(parseBrandTheme({ animation_speed_s: 99 }).animation_speed_s).toBe(30);
    expect(parseBrandTheme({ animation_speed_s: "15" }).animation_speed_s).toBe(15);
    expect(parseBrandTheme({ animation_speed_s: "fast" }).animation_speed_s).toBe(10);
  });

  it("圆角夹取 0–32", () => {
    expect(parseBrandTheme({ radius: "99" }).radius).toBe("32");
    expect(parseBrandTheme({ radius: -5 }).radius).toBe("0");
    expect(parseBrandTheme({ radius: "abc" }).radius).toBe("12");
  });
});

describe("G1 Logo 地址安全规则", () => {
  it("站内相对路径与 https 外链通过", () => {
    expect(isSafeLogoUrl("")).toBe(true);
    expect(isSafeLogoUrl("/brand/custom.png")).toBe(true);
    expect(isSafeLogoUrl("https://cdn.example.com/logo.svg")).toBe(true);
  });

  it("javascript:/data:/协议相对地址拒绝", () => {
    expect(isSafeLogoUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeLogoUrl("data:image/png;base64,AAA")).toBe(false);
    expect(isSafeLogoUrl("//evil.example.com/x.png")).toBe(false);
    expect(isSafeLogoUrl("http://example.com/logo.png")).toBe(false);
  });

  it("空/默认/旧默认/非法地址一律回发光款默认地址，只有非默认有效地址才换图", () => {
    // 2026-12-04 全站换发光款：brandCustomLogoUrl 永不返回 null；空、默认、
    // 旧默认 /brand/logo.svg（生产库历史值）、非法地址全部回发光款默认地址。
    expect(brandCustomLogoUrl({ ...DEFAULT_BRAND_THEME, logo_url: "" })).toBe(DEFAULT_LOGO_URL);
    expect(brandCustomLogoUrl({ ...DEFAULT_BRAND_THEME, logo_url: "/brand/logo.svg" })).toBe(DEFAULT_LOGO_URL);
    expect(brandCustomLogoUrl({ ...DEFAULT_BRAND_THEME, logo_url: "/brand/custom.png" })).toBe("/brand/custom.png");
    expect(brandCustomLogoUrl({ ...DEFAULT_BRAND_THEME, logo_url: "https://cdn.example.com/l.svg" })).toBe(
      "https://cdn.example.com/l.svg",
    );
    expect(brandCustomLogoUrl({ ...DEFAULT_BRAND_THEME, logo_url: "javascript:alert(1)" })).toBe(DEFAULT_LOGO_URL);
  });
});

describe("G1 getBrandTheme（内存 D1）", () => {
  it("无键时回默认", async () => {
    const { db } = freshDb();
    expect(await getBrandTheme(db)).toEqual(DEFAULT_BRAND_THEME);
  });

  it("已存主题生效", async () => {
    const { database, db } = freshDb();
    setSetting(
      database,
      "brand_theme",
      JSON.stringify({ primary_color: "#123456", animation_speed_s: 7, button_style: "square", radius: "4" }),
    );
    const t = await getBrandTheme(db);
    expect(t.primary_color).toBe("#123456");
    expect(t.animation_speed_s).toBe(7);
    expect(t.button_style).toBe("square");
    expect(t.radius).toBe("4");
    expect(t.font).toBe("system");
  });

  it("损坏的已存 JSON 回默认", async () => {
    const { database, db } = freshDb();
    setSetting(database, "brand_theme", "{broken");
    expect(await getBrandTheme(db)).toEqual(DEFAULT_BRAND_THEME);
  });

  it("无 D1 时回默认", async () => {
    expect(await getBrandTheme(null)).toEqual(DEFAULT_BRAND_THEME);
  });
});

/* ---------------- G3：市场币种解析 ---------------- */

describe("G3 parseMarketCoinDef", () => {
  it("合法币种清洗：id 小写、symbol 大写、去空格", () => {
    expect(parseMarketCoinDef({ id: " Bitcoin ", symbol: "btc", name: " Bitcoin " })).toEqual({
      id: "bitcoin",
      symbol: "BTC",
      name: "Bitcoin",
    });
  });

  it("缺字段/空字段/非法 id 返回 null", () => {
    expect(parseMarketCoinDef({ id: "bitcoin", symbol: "BTC" })).toBeNull();
    expect(parseMarketCoinDef({ id: "", symbol: "BTC", name: "Bitcoin" })).toBeNull();
    expect(parseMarketCoinDef({ id: "BTC!", symbol: "BTC", name: "Bitcoin" })).toBeNull();
    expect(parseMarketCoinDef({ id: "bitcoin", symbol: "", name: "Bitcoin" })).toBeNull();
    expect(parseMarketCoinDef(null)).toBeNull();
    expect(parseMarketCoinDef("bitcoin")).toBeNull();
  });
});

describe("G3 parseMarketCoins", () => {
  const fallback = [{ id: "bitcoin", symbol: "BTC", name: "Bitcoin" }];

  it("合法 JSON 数组生效", () => {
    const out = parseMarketCoins(
      JSON.stringify([
        { id: "dogecoin", symbol: "DOGE", name: "Dogecoin" },
        { id: "ethereum", symbol: "ETH", name: "Ethereum" },
      ]),
      fallback,
    );
    expect(out).toHaveLength(2);
    expect(out[0].id).toBe("dogecoin");
  });

  it("非法 JSON/空数组/全非法时回 fallback", () => {
    expect(parseMarketCoins("{bad", fallback)).toEqual(fallback);
    expect(parseMarketCoins("[]", fallback)).toEqual(fallback);
    expect(parseMarketCoins([{ id: "", symbol: "X", name: "Y" }], fallback)).toEqual(fallback);
    expect(parseMarketCoins(42, fallback)).toEqual(fallback);
  });

  it("部分非法条目丢弃、重复 id 去重", () => {
    const out = parseMarketCoins(
      [
        { id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
        { id: "bitcoin", symbol: "BTC", name: "Bitcoin 2" },
        { id: "bad id!", symbol: "X", name: "Bad" },
        { id: "solana", symbol: "SOL", name: "Solana" },
      ],
      fallback,
    );
    expect(out.map((c) => c.id)).toEqual(["bitcoin", "solana"]);
  });

  it("超过 50 截断", () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ id: `coin-${i}`, symbol: `C${i}`, name: `Coin ${i}` }));
    expect(parseMarketCoins(many, fallback)).toHaveLength(50);
  });
});

describe("G3 parseMarketCoinLines（后台编辑框格式）", () => {
  it("合法行解析，空行跳过", () => {
    const { coins, invalidLines } = parseMarketCoinLines(
      "bitcoin,BTC,Bitcoin\n\nethereum,ETH,Ethereum\n",
    );
    expect(coins).toHaveLength(2);
    expect(invalidLines).toEqual([]);
  });

  it("非法行号逐行报出（缺段、空字段、重复 id）", () => {
    const { coins, invalidLines } = parseMarketCoinLines(
      "bitcoin,BTC,Bitcoin\nonly-two-parts\n,ETH,Ethereum\nbitcoin,BTC,Bitcoin again",
    );
    expect(coins.map((c) => c.id)).toEqual(["bitcoin"]);
    expect(invalidLines).toEqual([2, 3, 4]);
  });
});

describe("G3 parseRefreshSeconds", () => {
  it("合法值直通，非法夹取 10–300，缺省 30", () => {
    expect(parseRefreshSeconds(60)).toBe(60);
    expect(parseRefreshSeconds("45")).toBe(45);
    expect(parseRefreshSeconds(5)).toBe(10);
    expect(parseRefreshSeconds(999)).toBe(300);
    expect(parseRefreshSeconds("abc")).toBe(DEFAULT_REFRESH_SECONDS);
    expect(parseRefreshSeconds(null)).toBe(DEFAULT_REFRESH_SECONDS);
    expect(parseRefreshSeconds(undefined)).toBe(DEFAULT_REFRESH_SECONDS);
  });
});

describe("G3 getMarketConfig（内存 D1）", () => {
  it("无键时回内置默认（6/20/30 秒）", async () => {
    const { db } = freshDb();
    const cfg = await getMarketConfig(db);
    expect(cfg.defaultCoins).toEqual(DEFAULT_COINS);
    expect(cfg.expandedCoins).toEqual(EXPANDED_COINS);
    expect(cfg.refreshSeconds).toBe(30);
  });

  it("三键已存时生效", async () => {
    const { database, db } = freshDb();
    setSetting(
      database,
      "market_coins_default",
      JSON.stringify([{ id: "dogecoin", symbol: "DOGE", name: "Dogecoin" }]),
    );
    setSetting(
      database,
      "market_coins_expanded",
      JSON.stringify([
        { id: "dogecoin", symbol: "DOGE", name: "Dogecoin" },
        { id: "cardano", symbol: "ADA", name: "Cardano" },
      ]),
    );
    setSetting(database, "market_refresh_seconds", "60");
    const cfg = await getMarketConfig(db);
    expect(cfg.defaultCoins.map((c) => c.id)).toEqual(["dogecoin"]);
    expect(cfg.expandedCoins.map((c) => c.id)).toEqual(["dogecoin", "cardano"]);
    expect(cfg.refreshSeconds).toBe(60);
  });

  it("损坏的清单 JSON 回默认，间隔越界夹取", async () => {
    const { database, db } = freshDb();
    setSetting(database, "market_coins_default", "{broken");
    setSetting(database, "market_refresh_seconds", "5");
    const cfg = await getMarketConfig(db);
    expect(cfg.defaultCoins).toEqual(DEFAULT_COINS);
    expect(cfg.refreshSeconds).toBe(10);
  });

  it("无 D1 时回默认", async () => {
    const cfg = await getMarketConfig(null);
    expect(cfg.defaultCoins).toEqual(DEFAULT_COINS);
    expect(cfg.refreshSeconds).toBe(30);
  });
});

/* ---------------- G3：快照按后台清单出币 ---------------- */

describe("G3 getMarketSnapshot(config)", () => {
  beforeEach(() => {
    // 上游全断：只验证“按配置出币 + 不编造价格”，不依赖真实网络。
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("快照币种与顺序与后台清单一致，无价时 price 为 null（不编造）", async () => {
    const m = await import("@/lib/market");
    const snap = await m.getMarketSnapshot(false, {
      defaultCoins: [
        { id: "dogecoin", symbol: "DOGE", name: "Dogecoin" },
        { id: "cardano", symbol: "ADA", name: "Cardano" },
      ],
      expandedCoins: [{ id: "dogecoin", symbol: "DOGE", name: "Dogecoin" }],
      refreshSeconds: 60,
    });
    expect(snap.items.map((c) => c.id)).toEqual(["dogecoin", "cardano"]);
    expect(snap.items.every((c) => c.price === null)).toBe(true);
    expect(snap.refreshSeconds).toBe(60);
    expect(snap.source).toBe("none");
  });

  it("同一清单命中缓存；统一清单内不同清单共享同一快照（2026-12-05 行情统一）", async () => {
    // 本用例覆盖全局 beforeEach 的全断桩：成功取数才能验证缓存命中。
    // 旧写法断言两次空快照 updatedAt 相同——空快照按设计不缓存，只在两次
    // 组装落入同一毫秒时偶然通过（既存时序 flaky）；统一快照每调用做更多
    // 取数工作后不再同毫秒，改以成功取数验证缓存语义。
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("coins/markets")) {
          return new Response(
            JSON.stringify([
              { id: "dogecoin", current_price: 0.3, price_change_percentage_24h: 1, total_volume: 1 },
              { id: "cardano", current_price: 0.9, price_change_percentage_24h: 1, total_volume: 1 },
            ]),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        throw new Error("network down");
      }),
    );
    const m = await import("@/lib/market");
    const cfgA = {
      defaultCoins: [{ id: "dogecoin", symbol: "DOGE", name: "Dogecoin" }],
      expandedCoins: [{ id: "dogecoin", symbol: "DOGE", name: "Dogecoin" }],
      refreshSeconds: 60,
    };
    const first = await m.getMarketSnapshot(false, cfgA);
    expect(first.items[0]?.price).toBe(0.3);
    const second = await m.getMarketSnapshot(false, cfgA);
    expect(second.updatedAt).toBe(first.updatedAt);
    // 换清单（仍在统一清单内）：投影不同币种，但底层统一快照只取一次。
    const cfgB = {
      ...cfgA,
      defaultCoins: [{ id: "cardano", symbol: "ADA", name: "Cardano" }],
    };
    const third = await m.getMarketSnapshot(false, cfgB);
    expect(third.items.map((c) => c.id)).toEqual(["cardano"]);
    expect(third.items[0]?.price).toBe(0.9);
    expect(third.updatedAt).toBe(first.updatedAt);
  });

  it("未传 config 时用内置默认清单", async () => {
    const m = await import("@/lib/market");
    const snap = await m.getMarketSnapshot(false);
    expect(snap.items.map((c) => c.id)).toEqual(DEFAULT_COINS.map((c) => c.id));
    expect(snap.refreshSeconds).toBe(30);
  });
});

/* ---------------- 静态接线断言 ---------------- */

describe("G1/G3 前台接线（静态）", () => {
  it("根布局注入品牌主题变量并传 logoUrl 给 Header/Footer", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "app/[locale]/layout.tsx"), "utf8");
    // 页面缓存（2026-12-01）：布局改走跨请求缓存包装 getCachedBrandTheme
    //（内调 getBrandTheme；旧名 getBrandThemeCached 只在请求内去重）。
    expect(src).toContain("getCachedBrandTheme");
    expect(src).toContain("--jb8-primary");
    expect(src).toContain("--jb8-radius");
    expect(src).toContain("--jb8-logo-speed");
    expect(src).toContain("data-button-style");
    expect(src).toContain("data-logo-animation");
    expect(src).toContain("logoUrl={logoUrl}");
  });

  it("Logo 用 CSS 变量主色并支持自定义图片", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "components/Logo.tsx"), "utf8");
    expect(src).toContain("var(--jb8-primary");
    expect(src).toContain("logoUrl");
  });

  it("globals.css 的按钮/卡片/Logo 动效接主题变量", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8");
    expect(src).toContain("var(--jb8-logo-speed");
    expect(src).toContain('[data-logo-animation="off"]');
    expect(src).toContain("var(--jb8-primary");
    expect(src).toContain("var(--jb8-radius");
    expect(src).toContain('[data-button-style="pill"]');
  });

  it("PriceBoard 刷新间隔由 refreshMs prop 驱动", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "components/PriceBoard.tsx"), "utf8");
    expect(src).toContain("refreshMs");
    expect(src).toContain("setInterval(() => void load(expanded), refreshMs)");
    expect(src).not.toContain("const REFRESH_MS");
  });

  it("首页把后台刷新间隔传给 PriceBoard", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "app/[locale]/(home)/page.tsx"), "utf8");
    expect(src).toContain("getMarketConfig");
    expect(src).toContain("refreshMs={refreshMs}");
  });

  it("/api/market 按后台配置取快照并按间隔设缓存头", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "app/api/market/route.ts"), "utf8");
    expect(src).toContain("getMarketConfig");
    expect(src).toContain("getMarketSnapshot(expanded, config)");
    expect(src).toContain("s-maxage=${s}");
  });

  it("后台设置页有市场行情编辑区并写三键", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "app/admin/settings/page.tsx"), "utf8");
    expect(src).toContain("market_coins_default");
    expect(src).toContain("market_coins_expanded");
    expect(src).toContain("market_refresh_seconds");
  });

  it("settings 写接口保存后失效布局缓存", () => {
    // F 组 2026-11-26（任务 7）：写接口改走共享 revalidateHome()（各语言
    // 首页 page + layout），不再直接调 revalidatePath；helper 本身须失效 layout。
    const src = fs.readFileSync(path.join(process.cwd(), "app/api/admin/settings/route.ts"), "utf8");
    expect(src).toContain("revalidateHome()");
    const lib = fs.readFileSync(path.join(process.cwd(), "app/api/admin/_lib.ts"), "utf8");
    expect(lib).toContain("revalidatePath");
    expect(lib).toContain('"layout"');
  });
});
