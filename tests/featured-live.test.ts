/**
 * 资讯精选实时流定向测试（lib/featured-feed.ts 纯函数 + 平台动态取数）。
 * DB 依赖的取数函数（getLiveFeaturedItems / getLiveFeaturedArticles）
 * 是已有取数口（getPublishedCmsArticles）的薄封装，不在此重复测 D1；
 * 平台动态取数（getLiveFeaturedUpdates）与两路合并是本次接入的新逻辑，
 * 用内存 D1（tests/fake-d1 + 迁移 066 / cms 001 / community 003）实测。
 * 2026-12-05 趣社区下架阶段 1：官方帖一路已下线，不再测帖子进流。
 * SSE 路由与客户端组件的行为（游标回放、水位差分、重连退避、降级轮询）与平台动向流
 * 同款，部署后由全新浏览器实测复验。
 */
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import FeaturedLive, { featuredJustNowKeys } from "@/components/home/FeaturedLive";
import {
  buildUpdatesLabels,
  formatResearchDailyAsOf,
  formatUpdateTime,
  isJustNowPublished,
  JUST_NOW_THRESHOLD_MS,
  researchDailyCoveredDate,
} from "@/components/evaluation/updates-labels";
import {
  dedupeFeaturedItems,
  demoteStaleResearchDaily,
  featuredCursorFor,
  getLiveFeaturedItems,
  getLiveFeaturedUpdates,
  isFeaturedAd,
  isNewerThanFeaturedCursor,
  isResearchDaily,
  mergeFeaturedItems,
  parseFeaturedCursor,
  RESEARCH_DAILY_STALE_MS,
  STATIC_FEATURED_ARTICLE_SLUGS,
  type FeaturedFeedItem,
} from "@/lib/featured-feed";
import { GET as featuredGET } from "@/app/api/home/featured/route";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

const { db, makeD1 } = await import("./fake-d1");
const d1 = makeD1(db);

function item(over: Partial<FeaturedFeedItem> & { key: string }): FeaturedFeedItem {
  return {
    kind: "article",
    title: "标题",
    summary: "摘要",
    imageUrl: null,
    date: "2026-12-01T10:00:00.000Z",
    path: "articles/x",
    category: "news",
    ...over,
  };
}

describe("isFeaturedAd（自动过滤：去重与广告过滤，过滤失败不发布）", () => {
  it("空标题 → 广告（滤掉）", () => {
    expect(isFeaturedAd(item({ key: "article:a", title: "" }))).toBe(true);
    expect(isFeaturedAd(item({ key: "article:a", title: "   " }))).toBe(true);
  });

  it("标题仅为 URL → 广告（滤掉）", () => {
    expect(isFeaturedAd(item({ key: "article:a", title: "https://example.com/promo" }))).toBe(true);
  });

  it("摘要仅为 URL → 广告（滤掉）", () => {
    expect(
      isFeaturedAd(item({ key: "article:a", title: "正常标题", summary: "https://example.com/x" })),
    ).toBe(true);
  });

  it("legal 分类 → 广告（滤掉，不进资讯流）", () => {
    expect(isFeaturedAd(item({ key: "article:a", category: "legal" }))).toBe(true);
  });

  it("正常文章 → 不是广告", () => {
    expect(isFeaturedAd(item({ key: "article:a" }))).toBe(false);
  });

  it("标题含 URL 但不是纯 URL → 不是广告", () => {
    expect(
      isFeaturedAd(item({ key: "article:a", title: "新功能上线，详见 https://example.com" })),
    ).toBe(false);
  });
});

describe("dedupeFeaturedItems（按 key 去重，留首个）", () => {
  it("同 key 只留首个", () => {
    const a = item({ key: "article:a", title: "A" });
    const b = item({ key: "article:a", title: "A2" });
    const c = item({ key: "update:u1", kind: "update", title: "U" });
    const out = dedupeFeaturedItems([a, b, c]);
    expect(out).toHaveLength(2);
    expect(out[0].title).toBe("A");
    expect(out[1].key).toBe("update:u1");
  });

  it("不同 key 全保留", () => {
    expect(
      dedupeFeaturedItems([item({ key: "a" }), item({ key: "b" })]),
    ).toHaveLength(2);
  });
});

describe("游标（date|key，两段式）", () => {
  it("featuredCursorFor 取最新（date 大者；同 date 取 key 大者）", () => {
    const items = [
      item({ key: "article:a", date: "2026-12-01T10:00:00.000Z" }),
      item({ key: "article:b", date: "2026-12-01T12:00:00.000Z" }),
      item({ key: "update:u1", kind: "update", date: "2026-12-01T12:00:00.000Z" }),
    ];
    // 同 date 时 update:u1 的 key 大于 article:b
    expect(featuredCursorFor(items)).toBe("2026-12-01T12:00:00.000Z|update:u1");
  });

  it("featuredCursorFor 空列表 → 空串", () => {
    expect(featuredCursorFor([])).toBe("");
  });

  it("parseFeaturedCursor 正常解析", () => {
    expect(parseFeaturedCursor("2026-12-01T12:00:00.000Z|post:p1")).toEqual({
      date: "2026-12-01T12:00:00.000Z",
      key: "post:p1",
    });
  });

  it("parseFeaturedCursor 非法输入 → null", () => {
    expect(parseFeaturedCursor(null)).toBeNull();
    expect(parseFeaturedCursor("")).toBeNull();
    expect(parseFeaturedCursor("no-pipe")).toBeNull();
    expect(parseFeaturedCursor("|key")).toBeNull();
    expect(parseFeaturedCursor("date|")).toBeNull();
  });

  it("isNewerThanFeaturedCursor：date 更大 / 同 date key 更大 → 新；否则不新", () => {
    const cur = { date: "2026-12-01T12:00:00.000Z", key: "article:b" };
    expect(
      isNewerThanFeaturedCursor(item({ key: "article:c", date: "2026-12-01T13:00:00.000Z" }), cur),
    ).toBe(true);
    expect(
      isNewerThanFeaturedCursor(item({ key: "article:c", date: "2026-12-01T12:00:00.000Z" }), cur),
    ).toBe(true);
    expect(
      isNewerThanFeaturedCursor(item({ key: "article:a", date: "2026-12-01T12:00:00.000Z" }), cur),
    ).toBe(false);
    expect(
      isNewerThanFeaturedCursor(item({ key: "article:z", date: "2026-12-01T11:00:00.000Z" }), cur),
    ).toBe(false);
  });
});

describe("mergeFeaturedItems（合并去重、date DESC、恒 limit 条、返回 freshKeys）", () => {
  it("新条目插到顶部、按 date DESC、返回 freshKeys", () => {
    const prev = [item({ key: "article:a", date: "2026-12-01T10:00:00.000Z" })];
    const incoming = [item({ key: "article:b", date: "2026-12-01T12:00:00.000Z" })];
    const { items, freshKeys } = mergeFeaturedItems(prev, incoming, 6);
    expect(items.map((i) => i.key)).toEqual(["article:b", "article:a"]);
    expect(freshKeys).toEqual(["article:b"]);
  });

  it("已存在的 key 不重复、不标 fresh", () => {
    const prev = [item({ key: "article:a", date: "2026-12-01T10:00:00.000Z" })];
    const incoming = [item({ key: "article:a", date: "2026-12-01T10:00:00.000Z", title: "新标题" })];
    const { items, freshKeys } = mergeFeaturedItems(prev, incoming, 6);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe("标题");
    expect(freshKeys).toEqual([]);
  });

  it("超限时末尾最旧一条移出", () => {
    const prev = [
      item({ key: "article:a", date: "2026-12-01T10:00:00.000Z" }),
      item({ key: "article:b", date: "2026-12-01T09:00:00.000Z" }),
    ];
    const incoming = [item({ key: "article:c", date: "2026-12-01T12:00:00.000Z" })];
    const { items } = mergeFeaturedItems(prev, incoming, 2);
    expect(items.map((i) => i.key)).toEqual(["article:c", "article:a"]);
  });

  it("空 incoming 原样返回、无 freshKeys", () => {
    const prev = [item({ key: "article:a" })];
    const { items, freshKeys } = mergeFeaturedItems(prev, [], 6);
    expect(items).toEqual(prev);
    expect(freshKeys).toEqual([]);
  });
});

describe("静态例外集（STATIC_FEATURED_ARTICLE_SLUGS）", () => {
  it("正好三篇 top-5：亚洲在线赌场 / 交易所 / 加密赌场（按此顺序置顶）", () => {
    expect([...STATIC_FEATURED_ARTICLE_SLUGS]).toEqual([
      "top-5-asian-online-casinos-2026",
      "top-5-crypto-exchanges-2026",
      "top-5-crypto-casinos-2026",
    ]);
  });

  it("五大成人视频不在静态例外集里（不置顶、进实时流）", () => {
    expect(STATIC_FEATURED_ARTICLE_SLUGS).not.toContain("top-5-adult-video-sites-2026");
  });

  it("B3 三篇评测不再置顶（以普通文章流入实时流、按时间老化，不另加排除）", () => {
    expect(STATIC_FEATURED_ARTICLE_SLUGS).not.toContain("binance-review-2026");
    expect(STATIC_FEATURED_ARTICLE_SLUGS).not.toContain("okx-review-2026");
    expect(STATIC_FEATURED_ARTICLE_SLUGS).not.toContain("bc-game-review-2026");
    expect(STATIC_FEATURED_ARTICLE_SLUGS).toHaveLength(3);
  });
});

/* ------------------------------------------------------------------ */
/* 平台动态接入（内存 D1 实测）：只读已发布官方动态，全语种进流          */
/* （迁移 080：按语种取译文、缺译文回退原文）                            */
/* ------------------------------------------------------------------ */

const seedUpdate = (over: Record<string, unknown> = {}) => {
  const row = {
    platformSlug: "binance",
    module: "cex",
    channel: "blog",
    kind: "official",
    title: "Binance 动态标题",
    summary: "动态摘要",
    url: "https://www.binance.com/blog/1",
    mediaUrl: null,
    publishedAt: "2026-12-02T08:00:00.000Z",
    status: "published",
    ...over,
  };
  db.prepare(
    `INSERT INTO evaluation_updates
       (platform_slug, module, channel, kind, title, summary, url, media_url, published_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    row.platformSlug,
    row.module,
    row.channel,
    row.kind,
    row.title,
    row.summary,
    row.url,
    row.mediaUrl,
    row.publishedAt,
    row.status,
  );
  return row;
};

const seedPlatform = (slug = "binance", name = "Binance") => {
  db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name) VALUES ('cex', 'CEX')").run();
  db.prepare(
    "INSERT INTO platforms (id, slug, name, category, official_url) VALUES (?, ?, ?, 'cex', 'https://example.com')",
  ).run(slug, slug, name);
};

const seedArticle = (over: { slug?: string; title?: string; publishAt?: string } = {}) => {
  const slug = over.slug ?? "test-article";
  const title = over.title ?? "文章标题";
  const publishAt = over.publishAt ?? "2026-12-01T10:00:00.000Z";
  db.prepare(
    "INSERT INTO cms_articles (id, slug, category, status, publish_at, deleted_at) VALUES (?, ?, 'news', 'published', ?, NULL)",
  ).run(slug, slug, publishAt);
  db.prepare(
    "INSERT INTO cms_article_translations (article_id, locale, seo_title, meta_description, h1, status) VALUES (?, 'zh-CN', '', '文章摘要', ?, 'published')",
  ).run(slug, title);
};

/** DB 测试建表（只做一次）：动态表 066 + 文章表 cms 001 + 帖子表 003。 */
beforeAll(() => {
  db.exec(
    fs.readFileSync(
      path.join(process.cwd(), "database/migration-066-evaluation-updates-20261201.sql"),
      "utf8",
    ),
  );
  db.exec(
    fs.readFileSync(
      path.join(process.cwd(), "database/cms/migration-001-articles.sql"),
      "utf8",
    ),
  );
  db.exec(
    fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"),
  );
  // migration-001 的 cms_articles 缺 deleted_at 列（getPublishedCmsArticles 的 WHERE 要用），测试里补上。
  db.exec("ALTER TABLE cms_articles ADD COLUMN deleted_at TEXT");
});

describe("getLiveFeaturedUpdates（平台动态进实时流，内存 D1）", () => {
  beforeEach(() => {
    for (const t of [
      "evaluation_updates",
      "cms_article_translations",
      "cms_articles",
      "platforms",
      "platform_categories",
    ]) {
      db.exec(`DELETE FROM ${t}`);
    }
  });

  it("只读已发布官方动态：草稿 / 热帖 / 已归档不进流", async () => {
    seedUpdate({ title: "官方已发布", url: "https://x.com/1" });
    seedUpdate({ title: "草稿", status: "draft", url: "https://x.com/2" });
    seedUpdate({ title: "热帖", kind: "hot", url: "https://x.com/3" });
    seedUpdate({ title: "已归档", status: "archived", url: "https://x.com/4" });
    const items = await getLiveFeaturedUpdates(d1, "zh-CN", 6);
    expect(items.map((i) => i.title)).toEqual(["官方已发布"]);
  });

  it("按 published_at DESC、限 limit 条", async () => {
    seedUpdate({ title: "旧", publishedAt: "2026-12-01T08:00:00.000Z", url: "https://x.com/1" });
    seedUpdate({ title: "新", publishedAt: "2026-12-02T08:00:00.000Z", url: "https://x.com/2" });
    seedUpdate({ title: "中", publishedAt: "2026-12-01T20:00:00.000Z", url: "https://x.com/3" });
    const items = await getLiveFeaturedUpdates(d1, "zh-CN", 2);
    expect(items.map((i) => i.title)).toEqual(["新", "中"]);
  });

  it("全语种进流（迁移 080）：无译文行时回退原文", async () => {
    seedUpdate();
    expect(await getLiveFeaturedUpdates(d1, "en", 6)).toHaveLength(1);
    expect(await getLiveFeaturedUpdates(d1, "ja", 6)).toHaveLength(1);
    expect(await getLiveFeaturedUpdates(d1, "zh-TW", 6)).toHaveLength(1);
    const en = await getLiveFeaturedUpdates(d1, "en", 6);
    expect(en[0].title).toBe("Binance 动态标题");
  });

  it("广告过滤：空标题 / 纯 URL 标题不进流", async () => {
    seedUpdate({ title: "", url: "https://x.com/1" });
    seedUpdate({ title: "https://example.com/promo", url: "https://x.com/2" });
    seedUpdate({ title: "正常动态", url: "https://x.com/3" });
    const items = await getLiveFeaturedUpdates(d1, "zh-CN", 6);
    expect(items.map((i) => i.title)).toEqual(["正常动态"]);
  });

  it("平台名取 platforms.name，查不到回退 slug；卡片链平台详情页", async () => {
    seedPlatform("binance", "Binance");
    seedUpdate({ platformSlug: "binance", url: "https://x.com/1" });
    seedUpdate({ platformSlug: "okx", title: "OKX 动态", url: "https://x.com/2" });
    const items = await getLiveFeaturedUpdates(d1, "zh-CN", 6);
    const binance = items.find((i) => i.path === "platform/binance");
    expect(binance?.platformName).toBe("Binance");
    const okx = items.find((i) => i.path === "platform/okx");
    expect(okx?.platformName).toBe("okx");
    expect(items.every((i) => i.kind === "update" && i.path.startsWith("platform/"))).toBe(true);
  });

  it("返回 sourceUrl = 官方公告 URL（卡片外链用；path 保留作 sourceUrl 为空时的回退）", async () => {
    seedPlatform("upbit", "Upbit");
    seedUpdate({
      platformSlug: "upbit",
      url: "https://www.upbit.com/service_center/notice?id=17315",
    });
    const items = await getLiveFeaturedUpdates(d1, "zh-CN", 6);
    expect(items).toHaveLength(1);
    expect(items[0].sourceUrl).toBe("https://www.upbit.com/service_center/notice?id=17315");
    expect(items[0].path).toBe("platform/upbit");
  });
});

describe("getLiveFeaturedItems 两路合并（文章 + 平台动态）", () => {
  beforeEach(() => {
    for (const t of [
      "evaluation_updates",
      "cms_article_translations",
      "cms_articles",
      "platforms",
      "platform_categories",
    ]) {
      db.exec(`DELETE FROM ${t}`);
    }
  });

  it("文章 + 动态按 date DESC 合并", async () => {
    seedArticle({ title: "文章标题", publishAt: "2026-12-01T10:00:00.000Z" });
    seedUpdate({ title: "动态标题", publishedAt: "2026-12-02T08:00:00.000Z", url: "https://x.com/1" });
    const items = await getLiveFeaturedItems(d1, "zh-CN", 6);
    expect(items.map((i) => i.title)).toEqual(["动态标题", "文章标题"]);
    expect(items.map((i) => i.kind)).toEqual(["update", "article"]);
  });

  it("与文章同题的动态不重复出现（只留文章）", async () => {
    seedArticle({ title: "同题标题", publishAt: "2026-12-01T10:00:00.000Z" });
    seedUpdate({ title: "同题标题", publishedAt: "2026-12-02T08:00:00.000Z", url: "https://x.com/1" });
    seedUpdate({ title: "另一动态", publishedAt: "2026-12-02T09:00:00.000Z", url: "https://x.com/2" });
    const items = await getLiveFeaturedItems(d1, "zh-CN", 6);
    expect(items.map((i) => i.title)).toEqual(["另一动态", "同题标题"]);
    expect(items.find((i) => i.title === "同题标题")?.kind).toBe("article");
  });

  it("en 语种含动态（迁移 080：无译文行时回退原文）", async () => {
    seedUpdate({ title: "动态标题", url: "https://x.com/1" });
    const items = await getLiveFeaturedItems(d1, "en", 6);
    expect(items.some((i) => i.kind === "update")).toBe(true);
    expect(items.find((i) => i.kind === "update")?.title).toBe("动态标题");
  });

  it("超限时只留最新 limit 条", async () => {
    for (let n = 0; n < 8; n++) {
      seedUpdate({
        title: `动态${n}`,
        publishedAt: `2026-12-02T0${n}:00:00.000Z`,
        url: `https://x.com/${n}`,
      });
    }
    const items = await getLiveFeaturedItems(d1, "zh-CN", 6);
    expect(items).toHaveLength(6);
    expect(items[0].title).toBe("动态7");
  });
});

describe("GET /api/home/featured limit 缺省（路由）", () => {
  beforeEach(() => {
    for (const t of [
      "evaluation_updates",
      "cms_article_translations",
      "cms_articles",
      "platforms",
      "platform_categories",
    ]) {
      db.exec(`DELETE FROM ${t}`);
    }
  });

  const getJson = async (url: string) => {
    const res = await featuredGET(new Request(`http://localhost${url}`));
    return (await res.json()) as {
      ok: boolean;
      data: { items: FeaturedFeedItem[]; lastPublishedAt: string | null };
    };
  };

  it("无 limit 参数时默认取 FEATURED_LIVE_LIMIT 条，不只返回 1 条", async () => {
    seedUpdate({ title: "动态一", publishedAt: "2026-12-02T08:00:00.000Z", url: "https://x.com/1" });
    seedUpdate({ title: "动态二", publishedAt: "2026-12-02T07:00:00.000Z", url: "https://x.com/2" });
    const body = await getJson("/api/home/featured?locale=zh-CN");
    expect(body.ok).toBe(true);
    expect(body.data.items.map((i) => i.title)).toEqual(["动态一", "动态二"]);
  });

  it("limit=1 只返回 1 条；非法 limit 回退默认", async () => {
    seedUpdate({ title: "动态一", publishedAt: "2026-12-02T08:00:00.000Z", url: "https://x.com/1" });
    seedUpdate({ title: "动态二", publishedAt: "2026-12-02T07:00:00.000Z", url: "https://x.com/2" });
    const one = await getJson("/api/home/featured?locale=zh-CN&limit=1");
    expect(one.data.items).toHaveLength(1);
    const bad = await getJson("/api/home/featured?locale=zh-CN&limit=abc");
    expect(bad.data.items.map((i) => i.title)).toEqual(["动态一", "动态二"]);
  });
});

/* ------------------------------------------------------------------ */
/* FeaturedLive 渲染（renderToStaticMarkup 首屏 HTML）：动态整卡外链     */
/* 官方原文，文章/帖子站内链；无 mt-4 子块 framing（与静态区同一节）      */
/* ------------------------------------------------------------------ */

describe("FeaturedLive 渲染（首屏 HTML）", () => {
  const renderLive = (items: FeaturedFeedItem[]) =>
    renderToStaticMarkup(
      createElement(FeaturedLive, {
        locale: "zh-CN",
        labels: buildUpdatesLabels((_, fb) => fb),
        liveLabel: "实时更新中",
        pausedLabel: "已暂停",
        featuredPrefix: "JB8.ai 专题",
        categoryLabels: { news: "资讯" },
        initialItems: items,
      }),
    );

  const updateItem = (over: Partial<FeaturedFeedItem> = {}): FeaturedFeedItem =>
    item({
      key: "update:1",
      kind: "update",
      title: "Upbit 动态标题",
      summary: "动态摘要",
      imageUrl: null,
      path: "platform/upbit",
      category: "cex",
      platformName: "Upbit",
      sourceUrl: "https://www.upbit.com/service_center/notice?id=17315",
      ...over,
    });

  it("动态卡片整卡外链官方原文（新标签页），不链平台详情页", () => {
    const html = renderLive([updateItem()]);
    expect(html).toContain('href="https://www.upbit.com/service_center/notice?id=17315"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain("/zh-CN/platform/upbit");
    expect(html).toContain("Upbit 动态标题");
  });

  it("动态 sourceUrl 为空时回退平台详情页（仍为整卡外链）", () => {
    const html = renderLive([updateItem({ key: "update:2", sourceUrl: null })]);
    expect(html).toContain('href="/zh-CN/platform/upbit"');
    expect(html).toContain('target="_blank"');
  });

  it("文章卡片站内链 /articles/<slug>，不新开标签", () => {
    const html = renderLive([
      item({ key: "article:test-article", path: "articles/test-article", title: "文章标题" }),
    ]);
    expect(html).toContain('href="/zh-CN/articles/test-article"');
    expect(html).not.toContain('target="_blank"');
  });

  it("无 mt-4 子块 framing：状态行直接贴在直播网格上方，与静态区同一节", () => {
    const html = renderLive([updateItem()]);
    expect(html).toContain("实时更新中");
    expect(html).not.toContain("mt-4");
  });

  it("空列表不渲染", () => {
    expect(renderLive([])).toBe("");
  });
});

/* ------------------------------------------------------------------ */
/* 研报日报（2026-12-04，Gate Research 日报 update:193 呈现层错位）：   */
/* 标题/摘要里的 24h 涨跌数字是昨日收盘口径，展示层打标签 + 标覆盖日 +   */
/* 超 2 小时降权；不改采集、不改原文数字。地面真值取自 12-04 生产站      */
/* /api/home/featured 实测（update:193 / 192 / 199）。                   */
/* ------------------------------------------------------------------ */

describe("研报日报（isResearchDaily / 降权 / 标签）", () => {
  beforeEach(() => {
    for (const t of [
      "evaluation_updates",
      "cms_article_translations",
      "cms_articles",
      "platforms",
      "platform_categories",
    ]) {
      db.exec(`DELETE FROM ${t}`);
    }
  });

  // 线上实测 update:193（Gate Research 日报，2026-12-04T03:47:44Z）。
  const GATE_DAILY_TITLE =
    "Gate Research: Quantum Fears Intensify, BTC Falls Toward 53,000 USDT";
  const GATE_DAILY_SUMMARY =
    "Gate Research daily: BTC fell to about 52,999 USDT (-10.74% in 24h), ETH 1,610.63 USDT (-3.14%), total crypto market cap about $1.923T (-9.50%), Fear & Greed Index 6";
  // 线上实测 update:192（同平台非日报，2026-12-04T03:37:52Z）。
  const GATE_TRENCHES_TITLE =
    "Gate Trenches has Initial Listed Tokens: MRV (Minerva), CELL (Cellframe Token), LEASH (Leash), EVERMOR (Evermor), Jordglob (Jordglob)";
  // 线上实测 update:199（快讯，2026-12-04T04:31:01Z）。
  const MEXC_FLASH_TITLE = "MEXC Cash Dividend Settlement for WMT, BKNG and 6 Other Stock Futures";

  describe("isResearchDaily（标题含 X Research: 且摘要含 daily）", () => {
    it("Gate Research 日报命中", () => {
      expect(isResearchDaily(GATE_DAILY_TITLE, GATE_DAILY_SUMMARY)).toBe(true);
    });

    it("同平台 Gate Trenches 不命中（标题无 Research:）", () => {
      expect(isResearchDaily(GATE_TRENCHES_TITLE, "Gate Trenches lists MRV, CELL, LEASH.")).toBe(
        false,
      );
    });

    it("MEXC 分红快讯不命中", () => {
      expect(
        isResearchDaily(MEXC_FLASH_TITLE, "MEXC announced the cash dividend settlement."),
      ).toBe(false);
    });

    it("标题有 Research: 但摘要无 daily 不命中", () => {
      expect(isResearchDaily("Binance Research: Weekly Outlook", "BTC outlook for next week.")).toBe(
        false,
      );
    });

    it("空标题/空摘要不命中、不抛错", () => {
      expect(isResearchDaily("", "")).toBe(false);
      expect(isResearchDaily(null, null)).toBe(false);
      expect(isResearchDaily(undefined, undefined)).toBe(false);
    });
  });

  describe("demoteStaleResearchDaily / mergeFeaturedItems（超 2 小时沉底）", () => {
    const nowMs = Date.parse("2026-12-04T12:00:00.000Z");

    it("陈旧日报（4 小时前）沉到快讯之后，哪怕日期更新", () => {
      const flash = item({ key: "update:flash", date: "2026-12-04T07:00:00.000Z" });
      const daily = item({
        key: "update:daily",
        kind: "update",
        date: "2026-12-04T08:00:00.000Z",
        isResearchDaily: true,
      });
      const { items } = mergeFeaturedItems([flash], [daily], 6, nowMs);
      expect(items.map((i) => i.key)).toEqual(["update:flash", "update:daily"]);
    });

    it("新鲜日报（1 小时内）不动，按 date DESC 正常置顶", () => {
      const flash = item({ key: "update:flash", date: "2026-12-04T07:00:00.000Z" });
      const daily = item({
        key: "update:daily",
        kind: "update",
        date: "2026-12-04T11:00:00.000Z",
        isResearchDaily: true,
      });
      const { items } = mergeFeaturedItems([flash], [daily], 6, nowMs);
      expect(items.map((i) => i.key)).toEqual(["update:daily", "update:flash"]);
    });

    it("两条陈旧日报之间保持原顺序（调用方已按 date DESC 排好）", () => {
      const items = demoteStaleResearchDaily(
        [
          item({ key: "update:d2", kind: "update", date: "2026-12-04T09:00:00.000Z", isResearchDaily: true }),
          item({ key: "update:d1", kind: "update", date: "2026-12-04T06:00:00.000Z", isResearchDaily: true }),
          item({ key: "update:f", date: "2026-12-04T05:00:00.000Z" }),
        ],
        nowMs,
      );
      expect(items.map((i) => i.key)).toEqual(["update:f", "update:d2", "update:d1"]);
    });

    it("非法日期的日报不降权（不丢条目）", () => {
      const items = demoteStaleResearchDaily(
        [item({ key: "update:bad", kind: "update", date: "not-a-date", isResearchDaily: true })],
        nowMs,
      );
      expect(items.map((i) => i.key)).toEqual(["update:bad"]);
    });

    it("降权时限为 2 小时", () => {
      expect(RESEARCH_DAILY_STALE_MS).toBe(2 * 60 * 60 * 1000);
    });
  });

  describe("getLiveFeaturedUpdates（日报打 flag，非日报不打）", () => {
    it("Gate 日报 isResearchDaily=true，Trenches/快讯为 false", async () => {
      seedUpdate({
        platformSlug: "gate-io",
        title: GATE_DAILY_TITLE,
        summary: GATE_DAILY_SUMMARY,
        url: "https://www.gate.io/announcements/article/103150",
        publishedAt: "2026-12-04T03:47:44.000Z",
      });
      seedUpdate({
        platformSlug: "gate-io",
        title: GATE_TRENCHES_TITLE,
        summary: "Gate Trenches lists MRV, CELL, LEASH, EVERMOR and Jordglob.",
        url: "https://www.gate.io/announcements/article/103149",
        publishedAt: "2026-12-04T03:37:52.000Z",
      });
      seedUpdate({
        platformSlug: "mexc",
        title: MEXC_FLASH_TITLE,
        summary: "MEXC announced the cash dividend settlement.",
        url: "https://t.me/MEXC_OfficialAnnouncements/5451",
        publishedAt: "2026-12-04T04:31:01.000Z",
      });
      const items = await getLiveFeaturedUpdates(d1, "en", 6);
      const byTitle = new Map(items.map((i) => [i.title, i]));
      expect(byTitle.get(GATE_DAILY_TITLE)?.isResearchDaily).toBe(true);
      expect(byTitle.get(GATE_TRENCHES_TITLE)?.isResearchDaily).toBe(false);
      expect(byTitle.get(MEXC_FLASH_TITLE)?.isResearchDaily).toBe(false);
    });
  });

  describe("getLiveFeaturedItems（两路合并时陈旧日报沉底）", () => {
    it("3 小时前的日报排在 4 小时前的快讯之后", async () => {
      const now = Date.now();
      seedUpdate({
        platformSlug: "gate-io",
        title: GATE_DAILY_TITLE,
        summary: GATE_DAILY_SUMMARY,
        url: "https://www.gate.io/announcements/article/103150",
        publishedAt: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
      });
      seedUpdate({
        platformSlug: "mexc",
        title: MEXC_FLASH_TITLE,
        summary: "MEXC announced the cash dividend settlement.",
        url: "https://t.me/MEXC_OfficialAnnouncements/5451",
        publishedAt: new Date(now - 4 * 60 * 60 * 1000).toISOString(),
      });
      const items = await getLiveFeaturedItems(d1, "zh-CN", 6);
      expect(items.map((i) => i.title)).toEqual([MEXC_FLASH_TITLE, GATE_DAILY_TITLE]);
    });
  });

  describe("researchDailyCoveredDate / formatResearchDailyAsOf（覆盖日 = 发布日 − 1 天）", () => {
    const enLabels = buildUpdatesLabels((_, fb) => fb, "en");
    const zhLabels = buildUpdatesLabels((_, fb) => fb, "zh-CN");

    it("2026-12-04 发布的日报覆盖 12-03（UTC 口径，与读者时区无关）", () => {
      const covered = researchDailyCoveredDate("2026-12-04T03:47:44.000Z");
      expect(covered?.getUTCFullYear()).toBe(2026);
      expect(covered?.getUTCMonth()).toBe(11);
      expect(covered?.getUTCDate()).toBe(3);
    });

    it("英文：Data as of Dec 3；中文：截至 12月3日 收盘", () => {
      expect(formatResearchDailyAsOf("2026-12-04T03:47:44.000Z", "en", enLabels)).toBe(
        "Data as of Dec 3",
      );
      expect(formatResearchDailyAsOf("2026-12-04T03:47:44.000Z", "zh-CN", zhLabels)).toBe(
        "截至 12月3日 收盘",
      );
    });

    it("labels fallback：中文 locale 给中文、英文 locale 给英文", () => {
      expect(zhLabels.researchDaily).toBe("日报 · 昨日回顾");
      expect(enLabels.researchDaily).toBe("Daily recap");
      expect(zhLabels.researchDailyAsOf).toBe("截至 {date} 收盘");
      expect(enLabels.researchDailyAsOf).toBe("Data as of {date}");
    });

    it("非法日期返回空串", () => {
      expect(formatResearchDailyAsOf("not-a-date", "en", enLabels)).toBe("");
      expect(researchDailyCoveredDate("not-a-date")).toBeNull();
    });
  });

  describe("FeaturedLive 渲染（日报徽章 + 覆盖日，快讯不受影响）", () => {
    const renderLive = (items: FeaturedFeedItem[], locale: string) =>
      renderToStaticMarkup(
        createElement(FeaturedLive, {
          locale,
          labels: buildUpdatesLabels((_, fb) => fb, locale),
          liveLabel: locale === "zh-CN" ? "实时更新中" : "Live updates",
          pausedLabel: locale === "zh-CN" ? "已暂停" : "Paused",
          featuredPrefix: "JB8.ai 专题",
          categoryLabels: { cex: "交易所" },
          initialItems: items,
        }),
      );

    const dailyItem = (): FeaturedFeedItem =>
      item({
        key: "update:193",
        kind: "update",
        title: GATE_DAILY_TITLE,
        summary: GATE_DAILY_SUMMARY,
        imageUrl: null,
        date: "2026-12-04T03:47:44.000Z",
        path: "platform/gate-io",
        sourceUrl: "https://www.gate.io/announcements/article/103150",
        category: "cex",
        platformName: "Gate.io",
        isResearchDaily: true,
      });

    const flashItem = (): FeaturedFeedItem =>
      item({
        key: "update:199",
        kind: "update",
        title: MEXC_FLASH_TITLE,
        summary: "MEXC announced the cash dividend settlement.",
        imageUrl: null,
        date: "2026-12-04T04:31:01.000Z",
        path: "platform/mexc",
        sourceUrl: "https://t.me/MEXC_OfficialAnnouncements/5451",
        category: "cex",
        platformName: "MEXC",
        isResearchDaily: false,
      });

    it("中文：日报卡片带“日报 · 昨日回顾”徽章 + “截至 12月3日 收盘”", () => {
      const html = renderLive([dailyItem()], "zh-CN");
      expect(html).toContain("日报 · 昨日回顾");
      expect(html).toContain("截至 12月3日 收盘");
      expect(html).toContain("Gate.io");
    });

    it("英文：日报卡片带 Daily recap + Data as of Dec 3", () => {
      const html = renderLive([dailyItem()], "en");
      expect(html).toContain("Daily recap");
      expect(html).toContain("Data as of Dec 3");
    });

    it("快讯卡片无日报徽章、无覆盖日", () => {
      const html = renderLive([flashItem()], "zh-CN");
      expect(html).not.toContain("日报 · 昨日回顾");
      expect(html).not.toContain("Daily recap");
      expect(html).not.toContain("截至");
      expect(html).not.toContain("Data as of");
    });

    it("原文数字与标题不动（不改写 -10.74%）", () => {
      const html = renderLive([dailyItem()], "zh-CN");
      expect(html).toContain("Gate Research: Quantum Fears Intensify, BTC Falls Toward 53,000 USDT");
      expect(html).toContain("-10.74% in 24h");
    });
  });
  describe("词典：十语言 updates.researchDaily / researchDailyAsOf 在位", () => {
    const LOCALES_10 = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];
    const updatesDict = (loc: string) =>
      (
        JSON.parse(
          fs.readFileSync(path.join(process.cwd(), `locales/${loc}.json`), "utf8"),
        ) as Record<string, Record<string, string>>
      ).updates ?? {};

    it("两键十语言均在位、非空", () => {
      for (const loc of LOCALES_10) {
        const u = updatesDict(loc);
        expect(u.researchDaily, `${loc} 缺 researchDaily`).toBeTruthy();
        expect(u.researchDailyAsOf, `${loc} 缺 researchDailyAsOf`).toBeTruthy();
      }
    });

    it("researchDailyAsOf 含 {date} 占位符，researchDaily 不含占位符", () => {
      for (const loc of LOCALES_10) {
        const u = updatesDict(loc);
        expect(u.researchDailyAsOf).toContain("{date}");
        expect(u.researchDaily).not.toContain("{date}");
      }
    });

    it("中/英文逐字正确", () => {
      expect(updatesDict("zh-CN").researchDaily).toBe("日报 · 昨日回顾");
      expect(updatesDict("zh-CN").researchDailyAsOf).toBe("截至 {date} 收盘");
      expect(updatesDict("en").researchDaily).toBe("Daily recap");
      expect(updatesDict("en").researchDailyAsOf).toBe("Data as of {date}");
    });
  });

  describe("词典：十语言 market.expanding / market.noMoreCoins 在位", () => {
    const LOCALES_10 = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];
    const marketDict = (loc: string) =>
      (
        JSON.parse(
          fs.readFileSync(path.join(process.cwd(), `locales/${loc}.json`), "utf8"),
        ) as Record<string, Record<string, string>>
      ).market ?? {};

    it("两键十语言均在位、非空", () => {
      for (const loc of LOCALES_10) {
        const m = marketDict(loc);
        expect(m.expanding, `${loc} 缺 market.expanding`).toBeTruthy();
        expect(m.noMoreCoins, `${loc} 缺 market.noMoreCoins`).toBeTruthy();
      }
    });

    it("中/英文逐字正确", () => {
      expect(marketDict("zh-CN").expanding).toBe("正在加载…");
      expect(marketDict("zh-CN").noMoreCoins).toBe("暂无更多币种。");
      expect(marketDict("en").expanding).toBe("Loading…");
      expect(marketDict("en").noMoreCoins).toBe("No more coins available right now.");
    });
  });
});

/* ------------------------------------------------------------------ */
/* “刚刚”徽章与相对时间同一口径（2026-12-15 gap-scan：首页首条同时显    */
/* “18 分钟前”与“刚刚”徽章——徽章原按推送到达时刻打标、相对时间按       */
/* publishedAt，滞后入库条目两徽标并存。统一到 publishedAt 阈值。）     */
/* ------------------------------------------------------------------ */

describe("刚刚徽章口径（isJustNowPublished / featuredJustNowKeys）", () => {
  const nowMs = Date.parse("2026-12-15T00:20:00.000Z");
  const labels = buildUpdatesLabels((_, fb) => fb, "zh-CN");

  it("18 分钟前发布的条目：相对时间显 18 min ago，且不算刚刚", () => {
    const publishedAt = new Date(nowMs - 18 * 60_000).toISOString();
    expect(formatUpdateTime(publishedAt, "zh-CN", labels, nowMs)).toBe("18 min ago");
    expect(isJustNowPublished(publishedAt, nowMs)).toBe(false);
  });

  it("推送刚到达但发布已 18 分钟的条目不打刚刚徽章", () => {
    const stale = item({
      key: "update:stale",
      kind: "update",
      date: new Date(nowMs - 18 * 60_000).toISOString(),
    });
    const fresh = item({
      key: "update:fresh",
      kind: "update",
      date: new Date(nowMs - 30_000).toISOString(),
    });
    expect(featuredJustNowKeys([stale, fresh], ["update:stale", "update:fresh"], nowMs)).toEqual([
      "update:fresh",
    ]);
  });

  it("阈值内（<60 秒）与未来时间算刚刚，恰满 60 秒不算", () => {
    expect(isJustNowPublished(new Date(nowMs - 59_999).toISOString(), nowMs)).toBe(true);
    expect(isJustNowPublished(new Date(nowMs + 5_000).toISOString(), nowMs)).toBe(true);
    expect(isJustNowPublished(new Date(nowMs - JUST_NOW_THRESHOLD_MS).toISOString(), nowMs)).toBe(
      false,
    );
    expect(JUST_NOW_THRESHOLD_MS).toBe(60_000);
  });

  it("非法日期不算刚刚、不打徽章", () => {
    expect(isJustNowPublished("not-a-date", nowMs)).toBe(false);
    const bad = item({ key: "update:bad", kind: "update", date: "not-a-date" });
    expect(featuredJustNowKeys([bad], ["update:bad"], nowMs)).toEqual([]);
  });

  it("freshKeys 中不在列表内的 key 不打徽章", () => {
    expect(featuredJustNowKeys([], ["update:gone"], nowMs)).toEqual([]);
  });
});
