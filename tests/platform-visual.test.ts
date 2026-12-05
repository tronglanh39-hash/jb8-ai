import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

/**
 * D 组视觉修复回归测试（2026-11-25 线上复验问题）：
 *  1) /zh-CN/apps 推荐卡片右上方的“重度模糊灰色碎片”——根因是 31 张品牌牌
 *     SVG 里的径向辉光圆 r=95（fill=url(#gl)）与右缘脱离主 lockup 的装饰；
 *  2) 首页 Partners 轮播首卡左缘被裁切 + logo 模糊光晕——根因一是
 *     .h-scroll 的 overflow-x: auto（非分层样式）覆盖了 Tailwind 的
 *     md:overflow-hidden，根因二是跑马灯滚动中卡片在左缘被硬切，根因三
 *     同 (1) 的 SVG 辉光。
 * 本文件只做静态断言：SVG 内容、组件 eager 加载、轮播 CSS 修复。
 */
const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const PLATFORM_DIR = path.join(root, "public", "platforms");

function platformSvgs(): { slug: string; content: string }[] {
  return fs
    .readdirSync(PLATFORM_DIR)
    .filter((f) => f.endsWith(".svg"))
    .sort()
    .map((f) => ({ slug: f.replace(/\.svg$/, ""), content: read(`public/platforms/${f}`) }));
}

/**
 * 官方 Logo（B 组 Fun Web，2026-11-27，用户口径“官方为准，同时二次设计”）：
 * 能取到官方发布资源时原样使用，不套 480×160 二次设计模板。清单与来源见
 * docs/FUN_WEB_RESEARCH_20261127.md；DB 里的 logo_kind 须与此一致
 * （tests/fun-web.test.ts 交叉断言）。
 */
const OFFICIAL_SLUGS = ["pornhub", "xhamster", "xvideos"];

/**
 * 已下线归档的 Fun Web 品牌牌（B 组 round-2，2026-11-27 用户决定软删除
 * Brazzers / JavDB / OnlyFans）：文件保留在 public/platforms 备查，
 * 前台不再引用；不得计入官方 / 二次设计清单（官方 SVG 不套二次设计模板断言）。
 */
const ARCHIVED_SLUGS = ["brazzers", "javdb", "onlyfans"];

/**
 * VPN 官方 Logo（G 组，2026-11-27，migration-018）：NordVPN / Surfshark
 * 官方发布资源原样使用（Wikimedia Commons），不套二次设计模板。
 */
const VPN_OFFICIAL_SLUGS = ["nordvpn", "surfshark"];

/**
 * 平台官方 Logo（地球仪素材 lane-1，2026-12-04）：PancakeSwap 官方品牌包
 * bunny mark SVG 原样使用，不套 480×160 二次设计模板。二次设计已于
 * 2026-11-30 退役，旧 SVG 已归档 docs/archive/pancakeswap-jb8-secondary-20261129.svg。
 * 此文件为地球仪模块所用官方资产，不得删除、不得改回二次设计版。
 */
const PLATFORM_OFFICIAL_SLUGS = ["pancakeswap"];

/**
 * 扩容候选官方 Logo（A 组，2026-11-27，用户口径“官方为准，同时二次设计”）：
 * 能取到官方发布资源时原样使用或仅取官方图形（Phemex / dYdX / Lighter 为
 * mark + 白字重排），不套二次设计渐变模板。清单与来源见
 * docs/EXPANSION_CANDIDATES_20261127.md 与同名 .json；DB 里的 logo_kind
 * 须与此一致（本文件下方交叉断言）。
 */
const EXPANSION_OFFICIAL_SLUGS = [
  "coinex",
  "dydx",
  "gamdom",
  "jupiter",
  "lighter",
  "phemex",
];

/** 扩容候选二次设计（A 组，2026-11-27）：官方资源取不到的 7 家 + Paradex（G 组
 * 2026-11-27：Media Kit 条款禁用于自有产品服务，官方文件改用二次设计）。 */
const EXPANSION_JB8_SLUGS = [
  "mexc",
  "htx",
  "bingx",
  "duelbits",
  "rollbit",
  "sportsbet",
  "fortunejack",
  "paradex",
];

/** 二次设计 SVG：全部 30 张旧牌（Pancake 二次设计 2026-11-30 退役，旧 SVG 已归档 docs/archive，改走官方 PNG）+ Fun Web 一张新牌（missav）+ 扩容 8 张。 */
function secondarySvgs(): { slug: string; content: string }[] {
  return platformSvgs().filter(
    (s) =>
      !OFFICIAL_SLUGS.includes(s.slug) &&
      !EXPANSION_OFFICIAL_SLUGS.includes(s.slug) &&
      !VPN_OFFICIAL_SLUGS.includes(s.slug) &&
      !PLATFORM_OFFICIAL_SLUGS.includes(s.slug) &&
      !ARCHIVED_SLUGS.includes(s.slug),
  );
}

describe("平台品牌牌 SVG：无辉光碎片、无右缘脱离装饰（D 组）", () => {
  it("29 家在营平台各有一张品牌牌（+ GMGN 下线归档 1 张 + Fun Web 二次设计 1 张 + 扩容候选二次设计 8 张，共 39 个文件）", () => {
    expect(secondarySvgs()).toHaveLength(39);
    // Pancake 二次设计已退役：旧 SVG 归档 docs/archive，改走官方 PNG，不计入二次设计清单。
    expect(secondarySvgs().map((s) => s.slug)).not.toContain("pancakeswap");
    expect(secondarySvgs().map((s) => s.slug)).toContain("gmgn"); // 下线归档文件，保留备查
    expect(secondarySvgs().map((s) => s.slug)).toContain("missav");
    // 下线归档的 javdb 不计入二次设计清单（文件保留备查，前台不再引用）。
    expect(secondarySvgs().map((s) => s.slug)).not.toContain("javdb");
    for (const slug of EXPANSION_JB8_SLUGS) {
      expect(secondarySvgs().map((s) => s.slug)).toContain(slug);
    }
  });

  it("没有任何辉光/模糊源：无 url(#gl)、无 r=95 辉光圆、无 feGaussianBlur", () => {
    for (const { slug, content } of secondarySvgs()) {
      expect(content, `${slug}: 仍有辉光渐变引用`).not.toContain("url(#gl)");
      expect(content, `${slug}: 仍有辉光渐变定义`).not.toContain('id="gl"');
      expect(content, `${slug}: 仍有 r=95 辉光圆`).not.toMatch(/r="95"/);
      expect(content, `${slug}: 仍有高斯模糊滤镜`).not.toContain("feGaussianBlur");
    }
  });

  it("主 lockup 之外无右缘装饰碎片（图标组与字标除外）", () => {
    for (const { slug, content } of secondarySvgs()) {
      // 去掉图标 <g> 组与字标 <text>：只检查与主 lockup 脱离的顶层元素。
      const stripped = content
        .replace(/<g\b[\s\S]*?<\/g>/g, "")
        .replace(/<text\b[\s\S]*?<\/text>/g, "")
        .replace(/<!--[\s\S]*?-->/g, "");
      expect(stripped, `${slug}: 仍有右缘圆/点 (cx>=400)`).not.toMatch(/cx="4\d\d"/);
      expect(stripped, `${slug}: 仍有右缘线 (x1>=400)`).not.toMatch(/x1="4\d\d"/);
      expect(stripped, `${slug}: 仍有右缘多边形`).not.toMatch(/points="4\d\d,/);
      expect(stripped, `${slug}: 仍有右缘路径`).not.toMatch(/d="M4\d\d /);
      expect(stripped, `${slug}: 仍有横贯顶部的半透明带`).not.toContain(
        'points="28,28 452,28 428,52 28,52"',
      );
    }
  });

  it("品牌内容未动：每张仍有差异化图标组、字标与品牌渐变，39 张 SHA-256 互不相同（29 在营 + GMGN 归档 + 1 张 Fun Web 二次设计 + 8 张扩容候选二次设计）", () => {
    const hashes = new Set<string>();
    for (const { slug, content } of secondarySvgs()) {
      expect(content, `${slug}: 图标组被删`).toContain("<g transform=");
      expect(content, `${slug}: 字标被删`).toContain("<text ");
      expect(content, `${slug}: 品牌渐变被删`).toContain('id="g"');
      expect(content, `${slug}: 画布尺寸被改`).toContain('viewBox="0 0 480 160"');
      hashes.add(crypto.createHash("sha256").update(content).digest("hex"));
    }
    expect(hashes.size).toBe(39);
  });
});

describe("扩容候选官方 Logo（A 组，2026-11-27）：官方为准，同时二次设计", () => {
  const EXPANSION_OFFICIAL_COLORS: Record<string, string[]> = {
    coinex: ["#00c1ce"], // 官网白字 lockup 的 C 形渐变（品牌主色 #0EAD98 见品牌指引）
    dydx: ["#6966ff"],
    gamdom: ["#00ff77"],
    jupiter: ["#c7f284"],
    lighter: ["#fff"], // 官网白字 mark
    phemex: ["#87ec26", "#59d9d9"], // 官方新版双烛台渐变
  };

  it("6 张官方 SVG 俱在，SVG 俱为有效 XML 结构，含官方品牌色", () => {
    expect(platformSvgs().map((s) => s.slug).filter((s) => EXPANSION_OFFICIAL_SLUGS.includes(s))).toHaveLength(6);
    for (const slug of EXPANSION_OFFICIAL_SLUGS) {
      const content = read(`public/platforms/${slug}.svg`);
      expect(content.length, `${slug}: 官方 SVG 为空`).toBeGreaterThan(100);
      expect(content, `${slug}: 不是 SVG`).toContain("<svg");
      expect(content, `${slug}: 画布尺寸被改`).toContain('viewBox="0 0 480 160"');
      for (const hex of EXPANSION_OFFICIAL_COLORS[slug]) {
        expect(content.toLowerCase(), `${slug}: 官方品牌色 ${hex} 缺失`).toContain(hex);
      }
    }
  });

  it("官方 Logo 不得冒充二次设计、二次设计不得冒充官方（扩容候选）", () => {
    for (const slug of EXPANSION_OFFICIAL_SLUGS) {
      expect(read(`public/platforms/${slug}.svg`), `${slug}: 官方文件含二次设计标注`).not.toContain("二次设计");
    }
    for (const slug of EXPANSION_JB8_SLUGS) {
      expect(read(`public/platforms/${slug}.svg`), `${slug}: 二次设计缺标注`).toContain("JB8.ai 二次设计");
    }
  });

  it("logo_kind 与扩容候选 JSON 一致（official 6 家 / jb8 8 家，无 Trust），且与落库种子一致", () => {
    const doc = JSON.parse(read("docs/EXPANSION_CANDIDATES_20261127.json")) as {
      candidates: { slug: string; logo_kind: string }[];
    };
    const kind = new Map(doc.candidates.map((c) => [c.slug, c.logo_kind]));
    expect(doc.candidates).toHaveLength(14);
    expect(kind.has("trust"), "候选清单不得出现 Trust").toBe(false);
    for (const slug of EXPANSION_OFFICIAL_SLUGS) {
      expect(kind.get(slug), `${slug}: JSON 中 logo_kind 应为 official`).toBe("official");
    }
    for (const slug of EXPANSION_JB8_SLUGS) {
      expect(kind.get(slug), `${slug}: JSON 中 logo_kind 应为 jb8`).toBe("jb8");
    }
    // 与落库种子交叉核对：种子里 paradex 须为 jb8（Media Kit 条款原因），其余与 JSON 一致。
    const seed = read("database/seed-expansion-candidates-20261127.sql");
    for (const [slug, want] of kind) {
      const m = seed.match(new RegExp(`\\('cand_${slug}'[^;]*?'(jb8|official)'`, "s"));
      expect(m?.[1], `${slug}: 种子 logo_kind 应为 ${want}`).toBe(want);
    }
  });

  it("Paradex 改用二次设计：文件含二次设计标注与品牌主色 #CC38FF，不含官方文件痕迹", () => {
    const svg = read("public/platforms/paradex.svg");
    expect(svg).toContain("JB8.ai 二次设计");
    expect(svg.toLowerCase()).toContain("#cc38ff");
    expect(svg).not.toContain("paradex.trade/media-kit");
    expect(svg).not.toContain("paradex-white");
  });
});

describe("Fun Web 官方 Logo（B 组，2026-11-27）：原样采用官方资源，不套二次设计模板", () => {
  const OFFICIAL_COLORS: Record<string, string[]> = {
    pornhub: ["#f7971d"],
    xvideos: ["#e1351f"],
    xhamster: ["#e14449"],
  };

  it("3 张官方 SVG + 1 张官方 PNG 俱在，SVG 俱为有效 XML 结构", () => {
    expect(platformSvgs().map((s) => s.slug).filter((s) => OFFICIAL_SLUGS.includes(s))).toHaveLength(3);
    for (const slug of OFFICIAL_SLUGS) {
      const content = read(`public/platforms/${slug}.svg`);
      expect(content.length, `${slug}: 官方 SVG 为空`).toBeGreaterThan(100);
      expect(content, `${slug}: 不是 SVG`).toContain("<svg");
      expect(content, `${slug}: 无尺寸信息`).toMatch(/viewBox="[^"]+"|width="[^"]+"/);
      for (const hex of OFFICIAL_COLORS[slug]) {
        expect(content.toLowerCase(), `${slug}: 品牌主色 ${hex} 缺失`).toContain(hex);
      }
    }
    const png = fs.readFileSync(path.join(PLATFORM_DIR, "xnxx.png"));
    expect(png.length, "xnxx.png 为空").toBeGreaterThan(1000);
    expect(png.subarray(0, 8).toString("hex"), "xnxx.png 不是 PNG").toBe("89504e470d0a1a0a");
  });

  it("深色适配只改了填色、未动图形：xhamster", () => {
    const xhamster = read("public/platforms/xhamster.svg");
    expect(xhamster, "xhamster: 深灰字标未改白").toContain("#FFFFFF");
    expect(xhamster, "xhamster: 仍有深灰字标").not.toContain("#4c4c4e");
    // brazzers 已下线归档（文件保留备查），不再断言其深色适配。
  });

  it("官方 Logo 不得冒充二次设计、二次设计不得冒充官方", () => {
    for (const slug of OFFICIAL_SLUGS) {
      expect(read(`public/platforms/${slug}.svg`), `${slug}: 官方文件含二次设计标注`).not.toContain("二次设计");
    }
    for (const slug of ["missav"]) {
      expect(read(`public/platforms/${slug}.svg`), `${slug}: 二次设计缺标注`).toContain("JB8.ai 二次设计");
    }
  });

  it("下线归档文件仍在仓库备查（brazzers / javdb / onlyfans），但 DB 与前台不再引用", () => {
    for (const slug of ARCHIVED_SLUGS) {
      expect(fs.existsSync(path.join(PLATFORM_DIR, `${slug}.svg`)), `${slug}.svg 应保留备查`).toBe(true);
    }
    expect(read("database/seed-fun-web.sql")).not.toContain("brazzers");
    expect(read("database/seed-fun-web.sql")).not.toContain("javdb");
    expect(read("database/seed-fun-web.sql")).not.toContain("onlyfans");
  });
});

describe("首屏品牌牌立即加载，不留 pending 占位（D 组）", () => {
  it("PlatformCard 支持 eager：推荐卡片立即加载，其余仍 lazy", () => {
    const card = read("app/[locale]/apps/PlatformCard.tsx");
    expect(card).toContain('loading={eager ? "eager" : "lazy"}');
    expect(card).toContain('fetchPriority={eager ? "high" : "auto"}');
    expect(read("app/[locale]/apps/page.tsx")).toContain("eager");
  });

  it("LogoTrack 首屏可见卡片 eager 加载，其余仍 lazy", () => {
    const track = read("components/LogoTrack.tsx");
    expect(track).toContain("eager={i < 8}");
    expect(track).toContain('loading={eager ? "eager" : "lazy"}');
  });
});

describe("Partners 轨道：桌面端可横向滚动 + 边缘淡出（home-lag 静态化）", () => {
  it("rtl.css 在桌面 LTR 下轨道 overflow 为 auto（静态滚动条 + 箭头，不再 hidden）", () => {
    const css = read("app/[locale]/rtl.css");
    expect(css).toContain('[dir="ltr"] .logo-track.h-scroll');
    expect(css).toContain("overflow-x: auto");
  });

  it("轨道两侧有淡出遮罩，边缘卡片淡出而非硬切", () => {
    const css = read("app/[locale]/rtl.css");
    expect(css).toContain("mask-image: linear-gradient(");
  });
});
