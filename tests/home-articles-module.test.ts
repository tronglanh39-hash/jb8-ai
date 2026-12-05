/**
 * 首页「最新文章」模块（文章系统决策包第 3 项，推荐 B，用户定 2026-12-05）：
 *  1) DEFAULT_HOME_LAYOUT 含 articles，位置在 official 之后、games 之前；
 *  2) D1 已发布排布含 articles 时 getHomeLayout 返回它（前台渲染该模块），
 *     不含时不返回（不渲染）；
 *  3) 组件：0 篇已发布文章时返回 null（不占位、不放假数据）；
 *     有文章时取最新 6 篇（第 7 篇起不渲染），每条含标题/分类/发布日期、
 *     链接至 /[locale]/articles/[slug]；标题走词典键 home.latestArticles，
 *     未配译文时英文兜底 "Latest Articles"；
 *  4) 后台排布编辑 LAYOUT_MODULES.home 含 articles（可关可排序）；
 *  5) migration-090：REPLACE 式幂等 UPDATE，覆盖现行 7 模块串、games
 *     互换后串、G4 公告块插入后串；重跑改 0 行；回滚还原。
 */
import fs from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi, beforeAll } from "vitest";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

vi.mock("next/headers", async () => {
  const m = await import("./fake-d1");
  return {
    cookies: async () => ({
      get: (name: string) => {
        const v = m.cookieJar.get(name);
        return v === undefined ? undefined : { value: v };
      },
      set: (name: string, value: string) => {
        m.cookieJar.set(name, value);
      },
    }),
  };
});

vi.mock("next/link", async () => {
  const react = await import("react");
  return {
    default: ({ href, children, ...props }: { href: unknown; children: React.ReactNode }) =>
      react.createElement("a", { href: typeof href === "string" ? href : "", ...props }, children),
  };
});

const { db, makeD1 } = await import("./fake-d1");

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

const PAGE_LAYOUTS_DDL = `CREATE TABLE IF NOT EXISTS page_layouts (page TEXT PRIMARY KEY, modules TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'draft', updated_at TEXT NOT NULL DEFAULT (datetime('now')))`;
const setHome = (modules: string) =>
  db
    .prepare("INSERT OR REPLACE INTO page_layouts (page, modules, status) VALUES ('home', ?, 'published')")
    .run(modules);

/** 8 篇已发布 news（publish_at 2026-12-01..08 倒序取前 6）+ 1 草稿 + 1 法律页（均应排除）。 */
function seedArticles() {
  const insArt = db.prepare(
    "INSERT OR REPLACE INTO cms_articles (id, slug, category, status, author, publish_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, 'JB8.ai', ?, ?, NULL)",
  );
  const insTr = db.prepare(
    "INSERT OR REPLACE INTO cms_article_translations (article_id, locale, h1, seo_title, body_markdown, meta_description, status) VALUES (?, 'en', ?, ?, ?, ?, 'published')",
  );
  for (let i = 1; i <= 8; i++) {
    const day = String(i).padStart(2, "0");
    insArt.run(`art-home-${i}`, `home-article-${i}`, "news", "published", `2026-12-${day}T00:00:00Z`, `2026-12-${day}T00:00:00Z`);
    insTr.run(`art-home-${i}`, `Home Article ${i}`, `Home Article ${i}`, `Body ${i}.`, `Summary ${i}.`);
  }
  insArt.run("art-home-draft", "home-article-draft", "news", "draft", "2026-12-09T00:00:00Z", "2026-12-09T00:00:00Z");
  insTr.run("art-home-draft", "Draft Article", "Draft Article", "Draft body.", "Draft summary.");
  insArt.run("art-home-legal", "home-article-legal", "legal", "published", "2026-12-09T00:00:00Z", "2026-12-09T00:00:00Z");
  insTr.run("art-home-legal", "Legal Article", "Legal Article", "Legal body.", "Legal summary.");
}

function clearArticles() {
  db.prepare("DELETE FROM cms_article_translations").run();
  db.prepare("DELETE FROM cms_articles").run();
}

beforeAll(() => {
  db.exec(read("database/cms/migration-001-articles.sql"));
  db.exec(read("database/migration-030-articles-merge.sql"));
  db.exec(PAGE_LAYOUTS_DDL);
  seedArticles();
});

async function renderSection(dict: Record<string, unknown> = {}) {
  const { default: LatestArticlesSection } = await import("@/components/home/LatestArticlesSection");
  const el = await LatestArticlesSection({ locale: "en", dict, channelLabels: { news: "News" } });
  return el ? renderToStaticMarkup(el) : "";
}

describe("首页默认排布含 articles（official 之后、games 之前）", () => {
  it("DEFAULT_HOME_LAYOUT：九模块，announcements 在 official 之后、articles 之前", async () => {
    const { DEFAULT_HOME_LAYOUT } = await import("@/lib/site-config");
    expect([...DEFAULT_HOME_LAYOUT]).toEqual([
      "search", "partners", "prices", "chains", "rewards", "official", "announcements", "articles", "games",
    ]);
    expect(DEFAULT_HOME_LAYOUT.indexOf("official")).toBeLessThan(DEFAULT_HOME_LAYOUT.indexOf("announcements"));
    expect(DEFAULT_HOME_LAYOUT.indexOf("announcements")).toBeLessThan(DEFAULT_HOME_LAYOUT.indexOf("articles"));
    expect(DEFAULT_HOME_LAYOUT.indexOf("official")).toBeLessThan(DEFAULT_HOME_LAYOUT.indexOf("articles"));
    expect(DEFAULT_HOME_LAYOUT.indexOf("articles")).toBeLessThan(DEFAULT_HOME_LAYOUT.indexOf("games"));
  });

  it("getHomeLayout：无配置行时回默认（含 articles）", async () => {
    const { getHomeLayout } = await import("@/lib/site-config");
    db.prepare("DELETE FROM page_layouts WHERE page = 'home'").run();
    expect(await getHomeLayout(makeD1(db))).toContain("articles");
    expect(await getHomeLayout(null)).toContain("articles");
  });

  it("getHomeLayout：已发布排布含 articles 时返回它，不含时不返回", async () => {
    const { getHomeLayout } = await import("@/lib/site-config");
    const d1 = makeD1(db);
    setHome('["search","partners","prices","chains","rewards","official","articles","community"]');
    expect(await getHomeLayout(d1)).toContain("articles");
    setHome('["search","partners","prices","chains","rewards","official","community"]');
    expect(await getHomeLayout(d1)).not.toContain("articles");
    // games 已由下架 lane 加入 DEFAULT_HOME_LAYOUT（末位，位置不变），
    // 读出时保留；相对位置在原始排布串上断言（D-A5）。
    setHome('["search","partners","prices","chains","rewards","official","articles","games"]');
    const layout = await getHomeLayout(d1);
    expect(layout).toContain("articles");
    expect(layout).toContain("games");
    const raw = (db.prepare("SELECT modules FROM page_layouts WHERE page = 'home'").get() as { modules: string }).modules;
    const rawArr = JSON.parse(raw) as string[];
    expect(rawArr.indexOf("articles")).toBeLessThan(rawArr.indexOf("games"));
  });
});

describe("LatestArticlesSection 渲染", () => {
  it("0 篇已发布文章时返回 null（不占位、不放假数据）", async () => {
    clearArticles();
    try {
      const html = await renderSection();
      expect(html).toBe("");
    } finally {
      seedArticles();
    }
  });

  it("取最新 6 篇：第 7/8 篇不渲染，草稿与法律页不渲染", async () => {
    const html = await renderSection();
    // publish_at 最新的 6 篇（12-08..12-03）在位。
    for (let i = 3; i <= 8; i++) expect(html).toContain(`Home Article ${i}`);
    expect(html).toContain("/en/articles/home-article-8");
    // 最旧 2 篇（12-02、12-01）超出 6 篇上限，不渲染。
    expect(html).not.toContain("Home Article 2");
    expect(html).not.toContain("Home Article 1");
    expect(html).not.toContain("Draft Article");
    expect(html).not.toContain("Legal Article");
    // 每条含分类与发布日期。
    expect(html).toContain("News");
    expect(html).toContain("2026");
    // 「查看更多」链向文章列表页。
    expect(html).toContain('href="/en/articles"');
  });

  it("标题走词典键 home.latestArticles：未配译文时英文兜底，已配时用词典值", async () => {
    const fallbackHtml = await renderSection({});
    expect(fallbackHtml).toContain("Latest Articles");
    const dictHtml = await renderSection({ home: { latestArticles: "最新文章" } });
    expect(dictHtml).toContain("最新文章");
    expect(dictHtml).not.toContain("Latest Articles");
  });
});

describe("后台排布编辑含 articles", () => {
  it("LAYOUT_MODULES.home 含 articles（official 之后、games 之前），可关可排序", async () => {
    const { LAYOUT_MODULES } = await import("@/app/api/admin/layouts/[page]/route");
    const ids = LAYOUT_MODULES.home.map((m) => m.id);
    expect(ids).toContain("articles");
    expect(ids.indexOf("official")).toBeLessThan(ids.indexOf("articles"));
    expect(ids.indexOf("articles")).toBeLessThan(ids.indexOf("games"));
    expect(LAYOUT_MODULES.home.find((m) => m.id === "articles")?.label).toBe("最新文章");
    expect(LAYOUT_MODULES.home.find((m) => m.id === "games")?.label).toBe("JB8 游戏");
  });

  it("LAYOUT_MODULES.home 含 announcements（official 之后、articles 之前），可关可排序", async () => {
    const { LAYOUT_MODULES } = await import("@/app/api/admin/layouts/[page]/route");
    const ids = LAYOUT_MODULES.home.map((m) => m.id);
    expect(ids).toContain("announcements");
    expect(ids.indexOf("official")).toBeLessThan(ids.indexOf("announcements"));
    expect(ids.indexOf("announcements")).toBeLessThan(ids.indexOf("articles"));
    expect(LAYOUT_MODULES.home.find((m) => m.id === "announcements")?.label).toBe("平台公告");
  });
});

describe("migration-090（内存库实测各变体）", () => {
  const mig090 = () => read("database/migration-090-home-articles-module-20261205.sql");
  const mig090Rb = () => read("database/migration-090-home-articles-module-20261205-ROLLBACK.sql");
  const getModules = () =>
    (db.prepare("SELECT modules FROM page_layouts WHERE page = 'home'").get() as { modules: string }).modules;

  it.each([
    [
      "现行 7 模块串",
      '["search","partners","prices","chains","rewards","official","community"]',
      '["search","partners","prices","chains","rewards","official","articles","community"]',
    ],
    [
      "games 互换后串",
      '["search","partners","prices","chains","rewards","official","games"]',
      '["search","partners","prices","chains","rewards","official","articles","games"]',
    ],
    [
      "G4 公告块插入后串",
      '["search","partners","prices","chains","rewards","official","announcements","community"]',
      '["search","partners","prices","chains","rewards","official","articles","announcements","community"]',
    ],
    [
      "G4 公告块 + games 组合串",
      '["search","partners","prices","chains","rewards","official","announcements","games"]',
      '["search","partners","prices","chains","rewards","official","articles","announcements","games"]',
    ],
  ])("%s → articles 插到 official 之后", (_label, start, expected) => {
    setHome(start);
    db.exec(mig090());
    const after = getModules();
    expect(after).toBe(expected);
    expect(JSON.parse(after)).toEqual([...new Set(JSON.parse(after))]);
    // 幂等：重跑改 0 行。
    db.exec(mig090());
    expect(getModules()).toBe(expected);
    // 回滚还原为插入前。
    db.exec(mig090Rb());
    expect(getModules()).toBe(start);
  });

  it("已含 articles 的行不动（不重复插入）", () => {
    const start = '["search","partners","prices","chains","rewards","official","articles","community"]';
    setHome(start);
    db.exec(mig090());
    expect(getModules()).toBe(start);
  });
});
