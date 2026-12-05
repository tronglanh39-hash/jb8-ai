/**
 * 资讯主题频道定向测试（2026-12-02，migration-077）。
 * 覆盖：种子频道定义（10 频道×10 语种、排序、仅 legal 非公开）、标签回退链、
 * module↔频道双向映射、有表/无表两种回退口径、后台列表使用计数、
 * getLiveFeaturedItems 的 channel 过滤（文章+动态，不过滤帖子）与缺省全量行为不变、
 * parseImportBody 的 allowedCategories。
 * 内存 D1（tests/fake-d1 + 迁移 066 / cms 001 / community 003 / 077）；不碰线上 D1、不部署。
 */
import fs from "node:fs";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import {
  CHANNEL_LOCALES,
  channelLabel,
  channelLabelsBySlug,
  channelToUpdateModule,
  DEFAULT_CHANNELS,
  getArticleCategoryCounts,
  getArticleCategorySlugsForValidation,
  getArticleChannels,
  getPublicArticleCategorySlugs,
  listCategoriesAdmin,
  MODULE_TO_CHANNEL,
  updateModuleToChannel,
} from "@/lib/cms-categories";
import { CMS_CATEGORIES, CMS_PUBLIC_CATEGORIES, parseImportBody } from "@/lib/cms-articles";
import { getLiveFeaturedItems } from "@/lib/featured-feed";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

const { db, makeD1 } = await import("./fake-d1");
const d1 = makeD1(db);

/** 无表库：cms_categories 不存在时的回退口径。 */
const bareDb = new DatabaseSync(":memory:");
const bareD1 = makeD1(bareDb);

beforeAll(() => {
  // d1-schema.sql 开了 PRAGMA foreign_keys = ON，但生产 D1 默认不开 FK 强制
  //（052 已在生产应用成功即为证）；重建 cms_articles 要 DROP 父表，
  // 测试里先关 FK 再跑迁移链，跑完恢复。
  db.exec("PRAGMA foreign_keys = OFF");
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
  // 生产链路：030 合并重建（9 值 CHECK）→ 038 加专题列 → 052 重建（11 值 CHECK），
  // 再跑 077（去 CHECK + 建频道表 + 映射）。缺了这链，077 的重建测不到真 CHECK。
  db.exec(
    fs.readFileSync(
      path.join(process.cwd(), "database/migration-030-articles-merge.sql"),
      "utf8",
    ),
  );
  db.exec(
    fs.readFileSync(
      path.join(process.cwd(), "database/migration-038-cms-top5-feature-20261128.sql"),
      "utf8",
    ),
  );
  db.exec(
    fs.readFileSync(
      path.join(process.cwd(), "database/migration-052-cms-new-categories-20261130.sql"),
      "utf8",
    ),
  );
  // 本次迁移：去 CHECK 重建 + 建表 + 种子 + 映射。
  db.exec(
    fs.readFileSync(
      path.join(process.cwd(), "database/migration-077-cms-categories-20261202.sql"),
      "utf8",
    ),
  );
  db.exec("PRAGMA foreign_keys = ON");
});

const TABLES = [
  "evaluation_updates",
  "cms_article_translations",
  "cms_articles",
  "platforms",
  "platform_categories",
];

const seedArticle = (over: { slug?: string; category?: string; status?: string; publishAt?: string; title?: string } = {}) => {
  const slug = over.slug ?? "test-article";
  const category = over.category ?? "casino";
  const status = over.status ?? "published";
  const publishAt = over.publishAt ?? "2026-12-01T10:00:00.000Z";
  const title = over.title ?? "文章标题";
  db.prepare(
    "INSERT INTO cms_articles (id, slug, category, status, publish_at, deleted_at) VALUES (?, ?, ?, ?, ?, NULL)",
  ).run(slug, slug, category, status, publishAt);
  db.prepare(
    "INSERT INTO cms_article_translations (article_id, locale, seo_title, meta_description, h1, status) VALUES (?, 'zh-CN', '', '文章摘要', ?, 'published')",
  ).run(slug, title);
};

const seedUpdate = (over: Record<string, unknown> = {}) => {
  const row = {
    platformSlug: "binance",
    module: "cex",
    kind: "official",
    title: "动态标题",
    summary: "动态摘要",
    url: "https://www.binance.com/blog/1",
    publishedAt: "2026-12-02T08:00:00.000Z",
    status: "published",
    ...over,
  };
  db.prepare(
    `INSERT INTO evaluation_updates
       (platform_slug, module, channel, kind, title, summary, url, media_url, published_at, status)
     VALUES (?, ?, 'blog', ?, ?, ?, ?, NULL, ?, ?)`,
  ).run(
    row.platformSlug,
    row.module,
    row.kind,
    row.title,
    row.summary,
    row.url,
    row.publishedAt,
    row.status,
  );
  return row;
};

describe("migration-077（重建去 CHECK + 映射）", () => {
  it("cms_articles 的 category CHECK 已去掉（新频道可写），status CHECK 保留", () => {
    const row = db.prepare("SELECT sql FROM sqlite_master WHERE name = 'cms_articles'").get() as { sql: string };
    expect(row.sql).not.toContain("CHECK (category");
    expect(row.sql).toContain("CHECK (status IN ('draft', 'in_review', 'scheduled', 'published', 'withdrawn', 'rejected'))");
    const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'cms_articles'").all() as Array<{ name: string }>;
    const names = indexes.map((i) => i.name);
    expect(names).toContain("idx_cms_articles_status");
    expect(names).toContain("idx_cms_articles_category");
    expect(names).toContain("idx_cms_articles_scheduled");
    expect(names).toContain("idx_cms_articles_publish");
  });

  it("030 静态种子已映射：security-reminder news → security", () => {
    const row = db.prepare("SELECT category FROM cms_articles WHERE slug = 'security-reminder'").get() as { category: string };
    expect(row.category).toBe("security");
    const ann = db.prepare("SELECT category FROM cms_articles WHERE slug = 'welcome-to-jb8'").get() as { category: string };
    expect(ann.category).toBe("announcements");
  });
});

describe("DEFAULT_CHANNELS（种子定义）", () => {
  it("10 个频道、slug 唯一、排序升序、仅 legal 非公开", () => {
    expect(DEFAULT_CHANNELS).toHaveLength(10);
    expect(new Set(DEFAULT_CHANNELS.map((c) => c.slug)).size).toBe(10);
    const orders = DEFAULT_CHANNELS.map((c) => c.sortOrder);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
    expect(DEFAULT_CHANNELS.map((c) => c.slug)).toEqual([
      "casino", "exchange", "dex", "web3", "news",
      "tutorial", "security", "community", "announcements", "legal",
    ]);
    expect(DEFAULT_CHANNELS.filter((c) => !c.isPublic).map((c) => c.slug)).toEqual(["legal"]);
    expect(DEFAULT_CHANNELS.every((c) => c.isActive)).toBe(true);
  });

  it("每频道 10 语种标签齐全且非空", () => {
    for (const c of DEFAULT_CHANNELS) {
      expect(Object.keys(c.labels).sort()).toEqual([...CHANNEL_LOCALES].sort());
      for (const locale of CHANNEL_LOCALES) {
        expect(c.labels[locale]?.trim().length).toBeGreaterThan(0);
      }
    }
    expect(DEFAULT_CHANNELS.find((c) => c.slug === "casino")?.labels["zh-CN"]).toBe("加密赌场");
    expect(DEFAULT_CHANNELS.find((c) => c.slug === "exchange")?.labels.en).toBe("Exchange");
  });
});

describe("channelLabel 回退链（locale → en → zh-CN → slug）", () => {
  it("DB 频道：中文/英文/未知语言", async () => {
    const channels = await getArticleChannels(d1);
    expect(channelLabel(channels, "casino", "zh-CN")).toBe("加密赌场");
    expect(channelLabel(channels, "casino", "en")).toBe("Crypto Casino");
    expect(channelLabel(channels, "casino", "xx")).toBe("Crypto Casino");
    expect(channelLabel(channels, "no-such-channel", "en")).toBe("no-such-channel");
  });

  it("缺 en 时回退 zh-CN；标签全空时回退 slug", async () => {
    db.prepare("INSERT INTO cms_categories (slug, labels_json, sort_order) VALUES ('test-x', ?, 999)").run(
      JSON.stringify({ "zh-CN": "测试频道" }),
    );
    db.prepare("INSERT INTO cms_categories (slug, labels_json, sort_order) VALUES ('test-y', '{}', 998)").run();
    try {
      const channels = await getArticleChannels(d1);
      expect(channelLabel(channels, "test-x", "en")).toBe("测试频道");
      expect(channelLabel(channels, "test-x", "ko")).toBe("测试频道");
      expect(channelLabel(channels, "test-y", "en")).toBe("test-y");
    } finally {
      db.prepare("DELETE FROM cms_categories WHERE slug IN ('test-x', 'test-y')").run();
    }
  });

  it("channelLabelsBySlug 一次组装整表标签", async () => {
    const labels = channelLabelsBySlug(await getArticleChannels(d1), "zh-CN");
    expect(labels.casino).toBe("加密赌场");
    expect(labels.exchange).toBe("交易所");
    expect(labels.legal).toBe("法律页");
  });
});

describe("module↔频道双向映射", () => {
  it("betting/cex/dex → casino/exchange/dex；其余 module 无频道", () => {
    expect(MODULE_TO_CHANNEL).toEqual({ betting: "casino", cex: "exchange", dex: "dex" });
    expect(updateModuleToChannel("betting")).toBe("casino");
    expect(updateModuleToChannel("cex")).toBe("exchange");
    expect(updateModuleToChannel("dex")).toBe("dex");
    expect(updateModuleToChannel("other")).toBeNull();
  });

  it("频道→module：casino/exchange/dex 有，其余无", () => {
    expect(channelToUpdateModule("casino")).toBe("betting");
    expect(channelToUpdateModule("exchange")).toBe("cex");
    expect(channelToUpdateModule("dex")).toBe("dex");
    expect(channelToUpdateModule("news")).toBeNull();
    expect(channelToUpdateModule("web3")).toBeNull();
    expect(channelToUpdateModule("security")).toBeNull();
    expect(channelToUpdateModule("no-such")).toBeNull();
  });
});

describe("getArticleChannels（有表读 DB / 无表回退种子）", () => {
  it("有表：077 种子 10 行，顺序与种子一致", async () => {
    const channels = await getArticleChannels(d1);
    expect(channels).toHaveLength(10);
    expect(channels[0].slug).toBe("casino");
    expect(channels[0].sortOrder).toBe(10);
    expect(channels[9].slug).toBe("legal");
    expect(channels.find((c) => c.slug === "legal")?.isPublic).toBe(false);
  });

  it("无表：回退 DEFAULT_CHANNELS", async () => {
    const channels = await getArticleChannels(bareD1);
    expect(channels).toHaveLength(10);
    expect(channels.map((c) => c.slug)).toEqual(DEFAULT_CHANNELS.map((c) => c.slug));
  });

  it("无库（null）：回退 DEFAULT_CHANNELS", async () => {
    expect(await getArticleChannels(null)).toEqual(DEFAULT_CHANNELS);
  });
});

describe("校验函数（有表读 DB / 无表回退旧常量）", () => {
  it("getPublicArticleCategorySlugs：有表 9 个（无 legal），无表回退旧公开分类", async () => {
    const slugs = await getPublicArticleCategorySlugs(d1);
    expect(slugs).toHaveLength(9);
    expect(slugs).not.toContain("legal");
    expect(slugs).toContain("casino");
    expect(await getPublicArticleCategorySlugs(bareD1)).toEqual([...CMS_PUBLIC_CATEGORIES]);
    expect(await getPublicArticleCategorySlugs(null)).toEqual([...CMS_PUBLIC_CATEGORIES]);
  });

  it("getArticleCategorySlugsForValidation：有表 10 个（含 legal），无表回退旧 CMS_CATEGORIES", async () => {
    const slugs = await getArticleCategorySlugsForValidation(d1);
    expect(slugs).toHaveLength(10);
    expect(slugs).toContain("legal");
    expect(await getArticleCategorySlugsForValidation(bareD1)).toEqual([...CMS_CATEGORIES]);
    expect(await getArticleCategorySlugsForValidation(null)).toEqual([...CMS_CATEGORIES]);
  });
});

describe("listCategoriesAdmin / getArticleCategoryCounts（使用计数）", () => {
  beforeEach(() => {
    for (const t of TABLES) db.exec(`DELETE FROM ${t}`);
  });

  it("使用计数计全部未删除文章（含草稿）；已发布计数只计 published", async () => {
    seedArticle({ slug: "a1", category: "casino" });
    seedArticle({ slug: "a2", category: "casino" });
    seedArticle({ slug: "a3", category: "exchange", status: "draft" });
    const items = await listCategoriesAdmin(d1);
    expect(items.find((c) => c.slug === "casino")?.usageCount).toBe(2);
    expect(items.find((c) => c.slug === "exchange")?.usageCount).toBe(1);
    expect(items.find((c) => c.slug === "news")?.usageCount).toBe(0);
    const counts = await getArticleCategoryCounts(d1);
    expect(counts).toEqual({ casino: 2 });
  });
});

describe("getLiveFeaturedItems 的 channel 过滤", () => {
  beforeEach(() => {
    for (const t of TABLES) db.exec(`DELETE FROM ${t}`);
    seedArticle({ slug: "art-casino", category: "casino", title: "赌场文章", publishAt: "2026-12-01T10:00:00.000Z" });
    seedArticle({ slug: "art-exchange", category: "exchange", title: "交易所文章", publishAt: "2026-12-01T11:00:00.000Z" });
    seedUpdate({ module: "betting", title: "博彩动态", url: "https://www.binance.com/blog/betting-1", publishedAt: "2026-12-02T08:00:00.000Z" });
    seedUpdate({ module: "cex", title: "交易所动态", url: "https://www.binance.com/blog/cex-1", publishedAt: "2026-12-02T09:00:00.000Z" });
  });

  // 2026-12-05 趣社区下架阶段 1：官方帖一路已下线，不再进实时流。
  it("缺省：文章 + 动态全量", async () => {
    const items = await getLiveFeaturedItems(d1, "zh-CN", 6);
    expect(items.map((i) => i.title)).toEqual(["交易所动态", "博彩动态", "交易所文章", "赌场文章"]);
    expect(items.map((i) => i.kind)).toEqual(["update", "update", "article", "article"]);
  });

  it("channel=casino：只取赌场文章 + betting 动态，不取帖子", async () => {
    const items = await getLiveFeaturedItems(d1, "zh-CN", 6, { channel: "casino" });
    expect(items.map((i) => i.title)).toEqual(["博彩动态", "赌场文章"]);
    expect(items.every((i) => i.kind === "update" || i.kind === "article")).toBe(true);
  });

  it("channel=exchange：只取交易所文章 + cex 动态", async () => {
    const items = await getLiveFeaturedItems(d1, "zh-CN", 6, { channel: "exchange" });
    expect(items.map((i) => i.title)).toEqual(["交易所动态", "交易所文章"]);
  });

  it("channel=news：无对应 module 的频道只取文章（无新闻文章时为空）", async () => {
    const items = await getLiveFeaturedItems(d1, "zh-CN", 6, { channel: "news" });
    expect(items).toEqual([]);
  });
});

describe("parseImportBody 的 allowedCategories", () => {
  const draft = (slug: string, category: string) => ({
    slug,
    category,
    locale: "zh-CN",
    seo_title: "测试标题",
    meta_description: "测试摘要",
    h1: "测试标题",
    keywords: ["测试"],
    body_markdown: "正文",
  });

  it("缺省认旧分类；传新频道列表时旧值被拒、新值通过", () => {
    expect(parseImportBody({ drafts: [draft("x1", "cex-review")] }).drafts).toHaveLength(1);
    expect(parseImportBody({ drafts: [draft("x1", "cex-review")] }, ["casino", "exchange"]).drafts).toHaveLength(0);
    expect(parseImportBody({ drafts: [draft("x2", "exchange")] }, ["casino", "exchange"]).drafts).toHaveLength(1);
    expect(parseImportBody({ drafts: [draft("x2", "exchange")] }).drafts).toHaveLength(0);
  });
});
