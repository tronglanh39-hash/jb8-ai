/**
 * 六维“最新动态”前端实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：公开读契约（只读已发布、置顶在前、三段游标分页、筛选、缺表回退）、
 * 公开 API（total 恒为 null、非法参数 400、草稿不可见）、相对时间与渠道
 * 文案、接线（hub 第三 tab、详情页 updatesFeed prop、分品牌空态不渲染）、
 * 词典 updates.* 十语言齐 key、紫色 token（无写死色值）。
 * 模式与 tests/evaluation-admin.test.ts 相同：共享 fake-d1 内存库 + 直接
 * 调用路由处理器；迁移 066 用仓库真实迁移文件建表。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

const { db, makeD1 } = await import("./fake-d1");
import { listPublishedUpdates, type UpdateItem } from "@/lib/evaluation-updates";
import UpdateCard from "@/components/evaluation/UpdateCard";
import { GET as getUpdates } from "@/app/api/evaluation/updates/route";
import {
  buildUpdatesLabels,
  channelLabel,
  formatUpdateTime,
  type UpdatesLabels,
} from "@/components/evaluation/updates-labels";

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

beforeAll(() => {
  db.exec(read("database/migration-066-evaluation-updates-20261201.sql"));
});

let seedCounter = 0;
function seedUpdate(overrides: Record<string, unknown> = {}) {
  const n = seedCounter++;
  const row = {
    platform_slug: "stake",
    module: "betting",
    account_id: null,
    channel: "x",
    kind: "official",
    title: `动态标题 ${n}`,
    summary: `摘要 ${n}`,
    url: `https://x.com/stake/status/${1000 + n}`,
    media_url: null,
    published_at: "2026-12-01T10:00:00.000Z",
    status: "published",
    sort_order: 0,
    is_pinned: 0,
    source_batch: "20261201-13",
    verified: 1,
    ...overrides,
  };
  db.prepare(
    `INSERT INTO evaluation_updates
     (platform_slug, module, account_id, channel, kind, title, summary, url,
      media_url, published_at, status, sort_order, is_pinned, source_batch, verified)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    row.platform_slug,
    row.module,
    row.account_id,
    row.channel,
    row.kind,
    row.title,
    row.summary,
    row.url,
    row.media_url,
    row.published_at,
    row.status,
    row.sort_order,
    row.is_pinned,
    row.source_batch,
    row.verified,
  );
  return row;
}

function zhLabels(): UpdatesLabels {
  const dict = JSON.parse(read("locales/zh-CN.json")) as Record<string, Record<string, string>>;
  // 传 locale="zh-CN"：词典未补键时 fallback 按中文兜底（如 researchDaily）。
  return buildUpdatesLabels(
    (p, f) => dict[p.split(".")[0]]?.[p.split(".")[1]] ?? f,
    "zh-CN",
  );
}

describe("公开读契约 listPublishedUpdates", () => {
  it("只读已发布：草稿/归档不可见", async () => {
    seedUpdate({ url: "https://x.com/stake/status/draft-one", status: "draft" });
    seedUpdate({ url: "https://x.com/stake/status/archived-one", status: "archived" });
    seedUpdate({ url: "https://x.com/stake/status/visible-one", status: "published" });
    const page = await listPublishedUpdates(makeD1(db), { brand: "stake", module: "betting" });
    const urls = page.items.map((i) => i.url);
    expect(urls).toContain("https://x.com/stake/status/visible-one");
    expect(urls).not.toContain("https://x.com/stake/status/draft-one");
    expect(urls).not.toContain("https://x.com/stake/status/archived-one");
  });

  it("置顶在前（最多 3 条，不计入 limit），时间流随后", async () => {
    seedUpdate({ url: "https://x.com/stake/status/pin-a", is_pinned: 1, published_at: "2026-12-01T08:00:00.000Z" });
    seedUpdate({ url: "https://x.com/stake/status/pin-b", is_pinned: 1, published_at: "2026-12-01T09:00:00.000Z" });
    seedUpdate({ url: "https://x.com/stake/status/time-new", published_at: "2026-12-01T11:00:00.000Z" });
    const page = await listPublishedUpdates(makeD1(db), { brand: "stake", module: "betting", limit: 10 });
    expect(page.items[0].isPinned).toBe(true);
    expect(page.items[1].isPinned).toBe(true);
    expect(page.items[0].url).toBe("https://x.com/stake/status/pin-b");
    expect(page.items[2].isPinned).toBe(false);
  });

  it("游标分页：PAGE_SIZE=10，nextCursor 正确，无更多时为 null", async () => {
    for (let i = 0; i < 12; i++) {
      seedUpdate({
        platform_slug: "binance",
        module: "cex",
        url: `https://binance.com/blog/post-${i}`,
        published_at: `2026-12-01T${String(i).padStart(2, "0")}:00:00.000Z`,
      });
    }
    const first = await listPublishedUpdates(makeD1(db), { brand: "binance", module: "cex", limit: 10 });
    expect(first.items).toHaveLength(10);
    expect(first.nextCursor).not.toBeNull();
    expect(first.items[0].publishedAt).toBe("2026-12-01T11:00:00.000Z");
    const second = await listPublishedUpdates(makeD1(db), {
      brand: "binance",
      module: "cex",
      limit: 10,
      cursor: first.nextCursor,
    });
    expect(second.items).toHaveLength(2);
    expect(second.nextCursor).toBeNull();
    const seen = new Set([...first.items, ...second.items].map((i) => i.id));
    expect(seen.size).toBe(12);
  });

  it("同时间按 sort_order 倒序，三段游标不跳条", async () => {
    for (const sortOrder of [0, 1, 2]) {
      seedUpdate({
        platform_slug: "okx",
        module: "cex",
        url: `https://okx.com/blog/same-time-${sortOrder}`,
        published_at: "2026-12-01T12:00:00.000Z",
        sort_order: sortOrder,
      });
    }
    const first = await listPublishedUpdates(makeD1(db), { brand: "okx", module: "cex", limit: 2 });
    expect(first.items.map((i) => i.url)).toEqual([
      "https://okx.com/blog/same-time-2",
      "https://okx.com/blog/same-time-1",
    ]);
    expect(first.nextCursor).not.toBeNull();
    const second = await listPublishedUpdates(makeD1(db), {
      brand: "okx",
      module: "cex",
      limit: 2,
      cursor: first.nextCursor,
    });
    expect(second.items.map((i) => i.url)).toEqual(["https://okx.com/blog/same-time-0"]);
    expect(second.nextCursor).toBeNull();
  });

  it("筛选：模块 / 品牌 / 渠道 / 类型", async () => {
    seedUpdate({ platform_slug: "stake", module: "betting", channel: "telegram", kind: "official", url: "https://t.me/stake/1" });
    seedUpdate({ platform_slug: "stake", module: "betting", channel: "blog", kind: "hot", url: "https://example.com/hot-1" });
    const byChannel = await listPublishedUpdates(makeD1(db), { brand: "stake", channel: "telegram" });
    expect(byChannel.items.every((i) => i.channel === "telegram")).toBe(true);
    expect(byChannel.items.length).toBeGreaterThan(0);
    const byKind = await listPublishedUpdates(makeD1(db), { brand: "stake", kind: "hot" });
    expect(byKind.items.every((i) => i.kind === "hot")).toBe(true);
    const byModule = await listPublishedUpdates(makeD1(db), { module: "cex" });
    expect(byModule.items.every((i) => i.module === "cex")).toBe(true);
  });

  it("缺表回退空页，不抛错", async () => {
    const fresh = new DatabaseSync(":memory:");
    const page = await listPublishedUpdates(makeD1(fresh), {});
    expect(page).toEqual({ items: [], nextCursor: null });
  });

  it("非法游标不抛错（后端实现：非法游标按非首屏处理，时间流从头取、不含置顶）", async () => {
    const page = await listPublishedUpdates(makeD1(db), { brand: "stake", cursor: "not-a-cursor" });
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.every((i) => !i.isPinned)).toBe(true);
  });
});

describe("公开 API GET /api/evaluation/updates", () => {
  it("返回 items + nextCursor + total null（总数未知，绝不编造）", async () => {
    // 本用例自种 3 条（无置顶），与前面用例的 stake 种子隔离，结果确定。
    for (let i = 0; i < 3; i++) {
      seedUpdate({
        platform_slug: "uniswap",
        module: "dex",
        url: `https://uniswap.org/blog/api-test-${i}`,
        published_at: `2026-12-01T0${i}:00:00.000Z`,
      });
    }
    const res = await getUpdates(
      new Request("http://localhost/api/evaluation/updates?module=dex&brand=uniswap&limit=2"),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      data: { items: unknown[]; nextCursor: string | null; total: unknown };
    };
    expect(body.ok).toBe(true);
    expect(body.data.items).toHaveLength(2);
    expect(body.data.total).toBeNull();
    expect(body.data.nextCursor).not.toBeNull();
  });

  it("非法 channel 返回 400", async () => {
    const res = await getUpdates(
      new Request("http://localhost/api/evaluation/updates?channel=tiktok"),
    );
    expect(res.status).toBe(400);
  });

  it("非法 module 返回 400", async () => {
    const res = await getUpdates(
      new Request("http://localhost/api/evaluation/updates?module=fun"),
    );
    expect(res.status).toBe(400);
  });
});

describe("相对时间与渠道文案", () => {
  const NOW = Date.parse("2026-12-01T12:00:00.000Z");
  it("刚刚 / 分钟 / 小时 / 天 / 绝对日期", () => {
    const labels = zhLabels();
    expect(formatUpdateTime("2026-12-01T11:59:30.000Z", "zh-CN", labels, NOW)).toBe("刚刚");
    expect(formatUpdateTime("2026-12-01T11:55:00.000Z", "zh-CN", labels, NOW)).toBe("5 分钟前");
    expect(formatUpdateTime("2026-12-01T09:00:00.000Z", "zh-CN", labels, NOW)).toBe("3 小时前");
    expect(formatUpdateTime("2026-11-29T12:00:00.000Z", "zh-CN", labels, NOW)).toBe("2 天前");
    expect(formatUpdateTime("2026-11-21T12:00:00.000Z", "zh-CN", labels, NOW)).toContain("2026");
    expect(formatUpdateTime("not-a-date", "zh-CN", labels, NOW)).toBe("not-a-date");
  });

  it("8 个渠道均有文字徽章名", () => {
    const labels = zhLabels();
    expect(
      (["x", "telegram", "youtube", "blog", "discord", "medium", "reddit", "other"] as const).map(
        (c) => channelLabel(c, labels),
      ),
    ).toEqual(["X", "Telegram", "YouTube", "博客", "Discord", "Medium", "Reddit", "其他"]);
  });
});

describe("接线（hub 第三 tab / 详情页 prop / 分品牌空态）", () => {
  it("hub 页含 ?tab=updates 第三 tab + UpdatesFeed 首屏取数", () => {
    const hub = read("app/[locale]/evaluation/page.tsx");
    expect(hub).toContain('tabHref("updates"');
    expect(hub).toContain("UpdatesFeed");
    expect(hub).toContain("listPublishedUpdates");
    expect(hub).toContain("SELECT DISTINCT platform_slug");
  });

  it("详情页：updatesFeed 插槽已留空（2026-12-01 平台动向替换平台事实，设计文档 §4.1/§6.1），右列改由 PlatformUpdatesSection 渲染，不改 EvaluationArticle.tsx", () => {
    const detail = read("app/[locale]/platform/[slug]/page.tsx");
    expect(detail).not.toContain("updatesFeed={");
    expect(detail).not.toContain("BrandUpdatesFeed");
    expect(detail).toContain("listPublishedUpdates");
    expect(detail).toContain("listPublishedMajorEvents");
    expect(detail).toContain("<PlatformUpdatesSection");
  });

  it("分品牌流默认 5 条 + 无动态不渲染", () => {
    const feed = read("components/evaluation/BrandUpdatesFeed.tsx");
    expect(feed).toContain("BRAND_FEED_LIMIT = 5");
    expect(feed).toContain("if (items.length === 0) return null");
    expect(feed).toContain("viewAllHref");
  });

  it("全站流“加载更多”走公开 API 游标分页", () => {
    const feed = read("components/evaluation/UpdatesFeed.tsx");
    expect(feed).toContain("/api/evaluation/updates?");
    expect(feed).toContain("nextCursor");
    expect(feed).toContain("loadMore");
  });

  it("公开 API 总数恒为 null", () => {
    expect(read("app/api/evaluation/updates/route.ts")).toContain("total: null");
  });

  it("hub 动态 tab 默认全站：无 ?module= 不过滤模块（首屏即 9 条已发布）", () => {
    // 验收 FAIL 1：旧实现动态 tab 沿用排行默认 module=betting，而首批 9 条
    // 已发布全是 cex/dex、betting 为 0，首屏恒空。现 tabModule 在动态 tab
    // 无显式 ?module= 时为 null，listPublishedUpdates 不传 module（全站）。
    const hub = read("app/[locale]/evaluation/page.tsx");
    expect(hub).toContain("module: tabModule ?? undefined");
    expect(hub).toContain("filters={{ module: tabModule,");
    expect(hub).toContain('key={`${tabModule ?? "all"}');
    // 显式 ?module= 仍按该模块过滤；模块 pill 高亮跟当前 tab 生效的模块走。
    expect(hub).toContain("tabModule === m.module");
    expect(hub).toContain("updatesLabels.filterAll");
  });

  it("全站流筛选 module 可为空：全站时 href 与加载更多不传 module 参数", () => {
    const feed = read("components/evaluation/UpdatesFeed.tsx");
    expect(feed).toContain("module: ModuleId | null");
    expect(feed).toContain('if (f.module) q.set("module", f.module)');
    expect(feed).toContain('if (filters.module) q.set("module", filters.module)');
  });

  it("hub 排行 tab 的 ?brand= 深链打开详情页（站内品牌跳转，站外不跳）", () => {
    // 验收 FAIL 4b：旧实现 ?brand= 只高亮排行行，不打开详情页。现排行 tab
    // 上站内品牌直接 redirect 到详情页；最新动态 tab 的 ?brand= 是品牌筛选，
    // 不跳转（viewAllHref 仍进品牌筛选流）。
    const hub = read("app/[locale]/evaluation/page.tsx");
    expect(hub).toContain('tab === "ranking" && brand');
    expect(hub).toContain("getPlatform(locale, brand)");
    expect(hub).toContain("redirect(`/${locale}/platform/${brand}`)");
  });
});

describe("词典 updates.* 十语言齐 key（已实译，不机翻充数）", () => {
  it("10 语种均有 28 个 updates.* 键且非空", () => {
    const en = JSON.parse(read("locales/en.json")) as Record<string, Record<string, string>>;
    const keys = Object.keys(en.updates);
    expect(keys).toHaveLength(28);
    for (const locale of ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"]) {
      const dict = JSON.parse(read(`locales/${locale}.json`)) as Record<
        string,
        Record<string, string>
      >;
      for (const key of keys) {
        expect(typeof dict.updates?.[key] === "string" && dict.updates[key].length > 0, `${locale}.updates.${key}`).toBe(true);
      }
    }
  });

  it("zh-TW 为繁体中文（非简体原文），其余 7 语种已有实译（非英文回退值）", () => {
    const tw = JSON.parse(read("locales/zh-TW.json")) as Record<string, Record<string, string>>;
    const zh = JSON.parse(read("locales/zh-CN.json")) as Record<string, Record<string, string>>;
    const en = JSON.parse(read("locales/en.json")) as Record<string, Record<string, string>>;
    expect(tw.updates.title).toBe("最新動態");
    expect(tw.updates.title).not.toBe(zh.updates.title);
    for (const locale of ["ko", "ar", "th", "es", "fr", "ru"]) {
      const dict = JSON.parse(read(`locales/${locale}.json`)) as Record<
        string,
        Record<string, string>
      >;
      expect(dict.updates.title).not.toBe(en.updates.title);
      expect(dict.updates.title, `${locale}.updates.title 含汉字`).not.toMatch(/[\u4e00-\u9fff]/);
    }
    const ja = JSON.parse(read("locales/ja.json")) as Record<string, Record<string, string>>;
    expect(ja.updates.title).not.toBe(en.updates.title);
    expect(ja.updates.title).not.toBe(zh.updates.title);
  });
});

describe("紫色 token（无写死色值）", () => {
  it("动态流新文件无十六进制色值、无 --grade-*、无黄黑 token", () => {
    const files = [
      "components/evaluation/UpdateCard.tsx",
      "components/evaluation/UpdatesFeed.tsx",
      "components/evaluation/BrandUpdatesFeed.tsx",
      "components/evaluation/updates-labels.ts",
      "app/api/evaluation/updates/route.ts",
    ];
    for (const f of files) {
      const src = read(f);
      expect(src, `${f} 含十六进制色值`).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, `${f} 含 --grade-*`).not.toContain("--grade-");
      expect(src, `${f} 含 F0B90B`).not.toContain("F0B90B");
    }
  });
});

describe("研报日报徽章（UpdateCard，与首页动态流一致）", () => {
  const GATE_DAILY_TITLE =
    "Gate Research: Quantum Fears Intensify, BTC Falls Toward 53,000 USDT";
  const GATE_DAILY_SUMMARY =
    "Gate Research daily: BTC fell to about 52,999 USDT (-10.74% in 24h) ...";
  const MEXC_FLASH_TITLE = "MEXC Lists XYZ Token";
  const MEXC_FLASH_SUMMARY = "Trading is now live.";

  const renderCard = (item: UpdateItem, locale: string, brandName: string) =>
    renderToStaticMarkup(
      createElement(UpdateCard, { item, brandName, locale, labels: zhLabels() }),
    );

  const dailyItem = (overrides: Partial<UpdateItem> = {}): UpdateItem => ({
    id: 193,
    platformSlug: "gate-io",
    module: "cex",
    channel: "blog",
    kind: "official",
    title: GATE_DAILY_TITLE,
    summary: GATE_DAILY_SUMMARY,
    url: "https://www.gate.io/announcements/article/103150",
    mediaUrl: null,
    publishedAt: "2026-12-04T03:47:44.000Z",
    isPinned: false,
    accountHandle: "Gate.io",
    isResearchDaily: true,
    ...overrides,
  });

  it("取数透传：listPublishedUpdates 给日报打 isResearchDaily=true、快讯为 false", async () => {
    seedUpdate({
      platform_slug: "gate-io",
      module: "cex",
      channel: "blog",
      title: GATE_DAILY_TITLE,
      summary: GATE_DAILY_SUMMARY,
      url: "https://www.gate.io/announcements/article/103150",
      published_at: "2026-12-04T03:47:44.000Z",
    });
    seedUpdate({
      platform_slug: "mexc",
      module: "cex",
      channel: "telegram",
      title: MEXC_FLASH_TITLE,
      summary: MEXC_FLASH_SUMMARY,
      url: "https://t.me/MEXC_OfficialAnnouncements/5451",
      published_at: "2026-12-04T04:31:01.000Z",
    });
    const gate = await listPublishedUpdates(makeD1(db), { brand: "gate-io", module: "cex" });
    expect(
      gate.items.find((i) => i.url === "https://www.gate.io/announcements/article/103150")
        ?.isResearchDaily,
    ).toBe(true);
    const mexc = await listPublishedUpdates(makeD1(db), { brand: "mexc", module: "cex" });
    expect(
      mexc.items.find((i) => i.url === "https://t.me/MEXC_OfficialAnnouncements/5451")
        ?.isResearchDaily,
    ).toBe(false);
  });

  it("日报条目 UpdateCard 带徽章 + 覆盖日", () => {
    const html = renderCard(dailyItem(), "zh-CN", "Gate.io");
    expect(html).toContain("日报 · 昨日回顾");
    expect(html).toContain("截至 12月3日 收盘");
    expect(html).toContain("-10.74% in 24h");
  });

  it("快讯条目 UpdateCard 无徽章、无覆盖日", () => {
    const html = renderCard(
      dailyItem({
        id: 199,
        platformSlug: "mexc",
        channel: "telegram",
        title: MEXC_FLASH_TITLE,
        summary: MEXC_FLASH_SUMMARY,
        url: "https://t.me/MEXC_OfficialAnnouncements/5451",
        publishedAt: "2026-12-04T04:31:01.000Z",
        isResearchDaily: false,
      }),
      "zh-CN",
      "MEXC",
    );
    expect(html).not.toContain("日报 · 昨日回顾");
    expect(html).not.toContain("Daily recap");
    expect(html).not.toContain("截至");
    expect(html).not.toContain("Data as of");
  });

  it("buildUpdatesLabels locale 感知 fallback：不传 locale 时静默走英文（页面调用须传 locale）", () => {
    // 词典未补键时 pick 恒回 fallback；此测试锁定：zh 传 locale 得中文、en 得英文、
    // 漏传 locale 得英文——/evaluation 与 /platform/[slug] 两页曾漏传 locale，
    // 致中文页徽章显示英文（与传 locale 的首页不一致），回归即为此。
    const pickFallback = (_p: string, f: string) => f;
    const zh = buildUpdatesLabels(pickFallback, "zh-CN");
    expect(zh.researchDaily).toBe("日报 · 昨日回顾");
    expect(zh.researchDailyAsOf).toBe("截至 {date} 收盘");
    const en = buildUpdatesLabels(pickFallback, "en");
    expect(en.researchDaily).toBe("Daily recap");
    expect(en.researchDailyAsOf).toBe("Data as of {date}");
    const noLocale = buildUpdatesLabels(pickFallback);
    expect(noLocale.researchDaily).toBe("Daily recap");
  });
});
