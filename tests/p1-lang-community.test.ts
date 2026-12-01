/**
 * P1 语言与社区组（L-1 / L-2 / L-3 / L-4 / L-5 / L-6 / C-1）单元回归。
 * 覆盖：Intl 日期数字、句边界摘要、语言检测、切换路径、登录回跳校验、
 * 标签去重、结构化奖励金额、帖子语言解析与过滤、迁移 045 回填。
 * D1 用 tests/fake-d1.ts 的 node:sqlite 内存替身；迁移 045 在内存库上
 * 现建最小表（platforms / platform_rewards / community_categories）
 * 后应用整文件 SQL 验证（不碰共享本地库与线上库）。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { formatDate, formatDateTime, formatNumber, truncateAtBoundary } from "@/lib/format";
import { detectTextLanguage } from "@/lib/translate";
import { replaceLocaleInPath, safeNextPath } from "@/lib/i18n";
import { dedupeTags, normalizeTagName, startsWithNormalizedName } from "@/lib/tags";
import {
  formatRewardAmount,
  rewardAmountTemplatesFromDict,
  type RewardAmountTemplates,
} from "@/lib/rewards";
import { encodeCommunityTag, listPublishedPosts, resolvePostLocale } from "@/lib/community";
import { makeD1 } from "./fake-d1";

const root = process.cwd();
const TEMPLATES: RewardAmountTemplates = {
  upTo: "Up to {amount}",
  limitedTime: "Limited-time event",
  percentUpTo: "Up to {amount}%",
  points: "Points rewards",
  token: "{currency} rewards",
};

describe("L-3 Intl 日期数字", () => {
  it("九语言日期格式各异且正确", () => {
    const d = "2026-11-30T10:00:00Z";
    // numeric 年月日：en 11/30/2026、zh-CN 2026/11/30、ar 30/11/2026 各异；
    // ja 与 zh-CN 同为 2026/11/30（Intl 行为），只断言含年。
    const got = new Set(["zh-CN", "en", "ar"].map((l) => formatDate(d, l)));
    expect(got.size).toBe(3);
    expect(formatDate(d, "en")).toBe("11/30/2026");
    expect(formatDate(d, "zh-CN")).toBe("2026/11/30");
    expect(formatDate(d, "ja")).toMatch(/2026/);
    expect(formatDateTime(d, "en")).toMatch(/2026/);
    expect(formatDate("not-a-date", "en")).toBeNull();
  });
  it("数字千分位按 locale", () => {
    expect(formatNumber(1234567, "en")).toBe("1,234,567");
    expect(formatNumber(1234567, "zh-CN")).toBe("1,234,567");
    expect(formatNumber(1234567, "de")).toBe("1.234.567");
    // Node ICU 里 "ar" 默认拉丁数字；ar-EG 用阿拉伯-印度数字。
    expect(formatNumber(1234567, "ar-EG")).toBe("١٬٢٣٤٬٥٦٧");
    expect(formatNumber(null, "en")).toBe("0");
  });
});

describe("L-5 句/词边界摘要", () => {
  it("英文按句边界截断并加省略号", () => {
    const out = truncateAtBoundary("Hello world. This is a second sentence that is long.", 20);
    expect(out.endsWith("…")).toBe(true);
    expect(out).toBe("Hello world.…");
  });
  it("CJK 按句边界截断，不断句中断", () => {
    // 第一句 17 字（含 。），maxLen 20 时截到句末标点后 + 省略号。
    const out = truncateAtBoundary("本站的平台评分与社区帖子都很活跃。欢迎大家来交流。", 20);
    expect(out).toBe("本站的平台评分与社区帖子都很活跃。…");
  });
  it("短文本不截断不加省略号", () => {
    expect(truncateAtBoundary("Short.", 200)).toBe("Short.");
  });
});

describe("L-2 语言检测", () => {
  it("各书写系统判定正确", () => {
    expect(detectTextLanguage("这是一个中文帖子，欢迎大家交流", "en")).toBe("zh-CN");
    expect(detectTextLanguage("This is an English post about Web3 exchanges", "zh-CN")).toBe("en");
    expect(detectTextLanguage("これは日本語の投稿です、よろしくお願いします", "en")).toBe("ja");
    expect(detectTextLanguage("이것은 한국어 게시물입니다, 반갑습니다", "en")).toBe("ko");
    expect(detectTextLanguage("هذا منشور باللغة العربية عن الويب", "en")).toBe("ar");
    expect(detectTextLanguage("นี่คือโพสต์ภาษาไทยครับ สวัสดีครับ", "en")).toBe("th");
  });
  it("西里尔字母判定为 ru（2026-11-30 俄语轮：ru 加入翻译语言后不再回退 fallback）", () => {
    expect(detectTextLanguage("Это пост на русском языке", "en")).toBe("ru");
    expect(detectTextLanguage("Это пост на русском языке", "zh-CN")).toBe("ru");
  });
  it("空文本与无法判定的拉丁短文本回退发帖页面语言", () => {
    expect(detectTextLanguage("", "en")).toBe("en");
    expect(detectTextLanguage("OK", "zh-CN")).toBe("zh-CN");
    expect(resolvePostLocale("你好世界", "欢迎来到社区", "en")).toBe("zh-CN");
  });
  it("标签 URL 无中文原文", () => {
    const enc = encodeCommunityTag("Web3 空投");
    expect(enc).not.toMatch(/[\u4e00-\u9fff]/);
    expect(decodeURIComponent(enc)).toBe("Web3 空投");
  });
});

describe("L-4 切换路径与 C-1 登录回跳", () => {
  it("replaceLocaleInPath 保留路径与查询串（查询串由调用方保留）", () => {
    expect(replaceLocaleInPath("/en/platform/bybit", "zh-CN")).toBe("/zh-CN/platform/bybit");
    expect(replaceLocaleInPath("/zh-CN/community/abc", "en")).toBe("/en/community/abc");
    expect(replaceLocaleInPath("/", "en")).toBe("/en");
  });
  it("safeNextPath 只接受同语言本站前台路径", () => {
    expect(safeNextPath("/zh-CN/community/new", "zh-CN")).toBe("/zh-CN/community/new");
    expect(safeNextPath("/zh-CN/community/mine?type=favorites", "zh-CN")).toBe(
      "/zh-CN/community/mine?type=favorites",
    );
    expect(safeNextPath("/en/community/new", "zh-CN")).toBeNull();
    expect(safeNextPath("//evil.com/x", "zh-CN")).toBeNull();
    expect(safeNextPath("https://evil.com", "zh-CN")).toBeNull();
    expect(safeNextPath("/zh-CN/login?next=/x", "zh-CN")).toBeNull();
    expect(safeNextPath("/zh-CN/admin", "zh-CN")).toBeNull();
    expect(safeNextPath(null, "zh-CN")).toBeNull();
  });
});

describe("L-6 标签去重", () => {
  const tags = [
    { slug: "dex", name: "Decentralized Exchange", fallback: false },
    { slug: "dex-2", name: "Decentralized exchanges", fallback: false },
    { slug: "cex", name: "Centralized Exchange", fallback: false },
  ];
  it("与分类名/子类目名归一化相等者去掉，slug 去重", () => {
    expect(normalizeTagName("Decentralized exchanges")).toBe(
      normalizeTagName("Decentralized Exchange"),
    );
    const out = dedupeTags(tags, ["Chain DEX", "Decentralized Exchange"]);
    expect(out.map((t) => t.slug)).toEqual(["cex"]);
  });
  it("描述以分类短名开头时判定为重复", () => {
    expect(startsWithNormalizedName("Decentralized exchanges & wallets", "Decentralized Exchange")).toBe(
      true,
    );
    expect(startsWithNormalizedName("Centralized exchanges", "Decentralized Exchange")).toBe(false);
  });
});

describe("L-1 结构化奖励金额", () => {
  it("各 qualifier 按 locale 渲染", () => {
    expect(formatRewardAmount({ amount: 5100, currency: "USDT", qualifier: "up_to" }, "en", TEMPLATES)).toBe(
      "Up to 5,100 USDT",
    );
    expect(formatRewardAmount({ amount: 2000, currency: "USD", qualifier: "up_to" }, "en", TEMPLATES)).toBe(
      "Up to $2,000",
    );
    // migration-048：rebate_up_to / referral 两档已删除，不再渲染结构化返佣文案——
    // 旧值返回 null（调用方回退 badge，badge 已清则隐藏），绝不输出返佣字样。
    expect(formatRewardAmount({ amount: 30, currency: "", qualifier: "rebate_up_to" }, "en", TEMPLATES)).toBeNull();
    expect(formatRewardAmount({ amount: 10, currency: "", qualifier: "referral" }, "en", TEMPLATES)).toBeNull();
    expect(formatRewardAmount({ amount: null, currency: "", qualifier: "limited_time" }, "en", TEMPLATES)).toBe(
      "Limited-time event",
    );
    expect(formatRewardAmount({ amount: null, currency: "UNI", qualifier: "token_reward" }, "en", TEMPLATES)).toBe(
      "UNI rewards",
    );
    expect(formatRewardAmount({ amount: null, currency: "", qualifier: null }, "en", TEMPLATES)).toBeNull();
  });
  it("非法币代码回退千分位 + 代码，不抛错", () => {
    expect(formatRewardAmount({ amount: 1, currency: "BTC", qualifier: "up_to" }, "en", TEMPLATES)).toBe(
      "Up to 1 BTC",
    );
  });
  it("模板从字典组装，缺 key 英文兜底", () => {
    const t = rewardAmountTemplatesFromDict({ platform: { rewardUpTo: "最高 {amount}" } });
    expect(t.upTo).toBe("最高 {amount}");
    expect(t.points).toBe("Points rewards");
  });
});

describe("L-2 列表语言过滤", () => {
  it("默认按界面语言过滤，lang=all 见全部", async () => {
    const sqlite = new DatabaseSync(":memory:");
    sqlite.exec(`
      CREATE TABLE community_posts (
        id TEXT PRIMARY KEY, title TEXT, body TEXT, category TEXT, locale TEXT,
        status TEXT, deleted_at TEXT, pinned_home INTEGER, official INTEGER,
        pinned_category INTEGER, likes_count INTEGER, comments_count INTEGER, created_at TEXT
      );
    `);
    sqlite.exec(`
      INSERT INTO community_posts (id, title, body, category, locale, status, deleted_at, pinned_home, official, pinned_category, likes_count, comments_count, created_at) VALUES
      ('p1','Hello','English post','daily','en','published',NULL,0,0,0,0,0,'2026-11-30'),
      ('p2','你好','中文帖子','daily','zh-CN','published',NULL,0,0,0,0,0,'2026-11-30');
    `);
    const d1 = makeD1(sqlite);
    const enOnly = await listPublishedPosts(d1 as never, { lang: "en" });
    expect(enOnly.map((p) => p.id)).toEqual(["p1"]);
    const all = await listPublishedPosts(d1 as never, { lang: "all" });
    expect(all.map((p) => p.id).sort()).toEqual(["p1", "p2"]);
  });
});

describe("迁移 045 回填", () => {
  it("在内存库应用整文件 SQL：三列新增 + 回填值 + home 改名 Web3", () => {
    const sqlite = new DatabaseSync(":memory:");
    sqlite.exec(`
      CREATE TABLE platforms (id TEXT PRIMARY KEY, slug TEXT);
      CREATE TABLE platform_rewards (id TEXT PRIMARY KEY, platform_id TEXT, locale TEXT, badge TEXT);
      CREATE TABLE community_categories (slug TEXT PRIMARY KEY, name_zh TEXT, name_en TEXT);
    `);
    sqlite.exec(`
      INSERT INTO platforms (id, slug) VALUES ('pl-bybit','bybit'), ('pl-coinbase','coinbase'), ('pl-upbit','upbit'), ('pl-aster','aster'), ('pl-uniswap','uniswap');
      INSERT INTO platform_rewards (id, platform_id, locale, badge) VALUES
        ('r1','pl-bybit','zh-CN','最高 5,100 USDT'),
        ('r2','pl-bybit','en','最高 5,100 USDT'),
        ('r3','pl-coinbase','en','最高 $2,000 BTC'),
        ('r4','pl-upbit','zh-CN','限时活动'),
        ('r5','pl-aster','en','最高 30% 返佣'),
        ('r6','pl-uniswap','en','UNI 奖励');
      INSERT INTO community_categories (slug, name_zh, name_en) VALUES ('home','首页推荐','Home');
    `);
    const sql = fs.readFileSync(path.join(root, "database/migration-045-p1-rewards-i18n-community-20261130.sql"), "utf8");
    sqlite.exec(sql);
    const q = (s: string) => sqlite.prepare(s).all() as Record<string, unknown>[];
    expect(q("SELECT amount, currency, qualifier FROM platform_rewards WHERE id='r1'")).toEqual([
      { amount: 5100, currency: "USDT", qualifier: "up_to" },
    ]);
    expect(q("SELECT amount, currency, qualifier FROM platform_rewards WHERE id='r3'")).toEqual([
      { amount: 2000, currency: "USD", qualifier: "up_to" },
    ]);
    expect(q("SELECT amount, currency, qualifier FROM platform_rewards WHERE id='r4'")).toEqual([
      { amount: null, currency: null, qualifier: "limited_time" },
    ]);
    expect(q("SELECT amount, currency, qualifier FROM platform_rewards WHERE id='r5'")).toEqual([
      { amount: 30, currency: null, qualifier: "rebate_up_to" },
    ]);
    expect(q("SELECT amount, currency, qualifier FROM platform_rewards WHERE id='r6'")).toEqual([
      { amount: null, currency: "UNI", qualifier: "token_reward" },
    ]);
    expect(q("SELECT name_zh, name_en FROM community_categories WHERE slug='home'")).toEqual([
      { name_zh: "Web3", name_en: "Web3" },
    ]);
  });
});
