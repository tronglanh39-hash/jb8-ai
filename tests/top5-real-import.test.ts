/**
 * JB8.ai 专题《2026年亚洲五大在线赌场》真实内容集成验证（2026-11-28 集成测试组）。
 * 与 tests/cms-top5-feature.test.ts 的夹具测试不同：本文件用写作组交付的
 * 真实中文主稿 + 8 份真实翻译（docs/drafts/top5-asian-casinos-2026*.json），
 * 走真实导入接口 → 逐语言发布 → 提交审核 → 审核通过全流程，再回读核对。
 * 内存 D1（tests/fake-d1.ts，node:sqlite）：database/d1-schema.sql +
 * database/cms/migration-001 + migration-030 + migration-038。
 * 不碰线上 D1、不部署。广告种子另见本文件第二组（内存库 + migration-003）。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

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

const { db, cookieJar } = await import("./fake-d1");
import { makeD1 } from "./fake-d1";

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown> & { items?: Array<Record<string, unknown>>; total?: number };
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

const LOCALES = ["zh-CN", "zh-TW", "en", "ja", "ko", "es", "ar", "th", "fr"] as const;
const loadDraft = (locale: string) => {
  const name = locale === "zh-CN" ? "top5-asian-casinos-2026.json" : `top5-asian-casinos-2026.${locale}.json`;
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), "docs/drafts", name), "utf8")) as Record<string, unknown>;
};

/**
 * 发布前置条件（设计 §8.4）：九语言逐个跑原创检测并断言低风险，拦截关逐 locale
 * 过关才放行。须在文章最后一次改动之后调用（检测后文章再改动会触发“须重新检测”拦截）。
 */
const passOriginality = async (id: string) => {
  const { runOriginalityCheck } = await import("@/lib/seo/originality");
  for (const locale of LOCALES) {
    const report = await runOriginalityCheck(makeD1(db), id, locale);
    expect(report.overall_risk, locale).toBe("low");
  }
};

describe("专题真实内容导入 → 审核 → 发布（九语言实稿）", () => {
  let articleId = "";

  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-030-articles-merge.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-038-cms-top5-feature-20261128.sql"), "utf8"));
    // SEO 原创检测表（migration-061）：发布拦截关 checkPublishGate 读 seo_originality_checks，
    // 未应用时一律拒绝发布（见 docs/SEO_COMPETITOR_INTEL_DESIGN_20261130.md §8.4）。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-061-seo-intel-free-20261130.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "top5-real@test.local", display_name: "Top5 Real", password: "Test1234" })));
    expect(r.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "top5-real@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("导入真实九语言稿件为草稿：1 篇 + 9 翻译行，0 校验错误", async () => {
    const main = loadDraft("zh-CN");
    const payload = { ...main, translations: LOCALES.filter((l) => l !== "zh-CN").map((l) => loadDraft(l)) };
    const importRoute = await import("@/app/api/admin/cms-articles/import/route");
    const res = await call(importRoute.POST(json({ drafts: [payload] })));
    expect(res.status).toBe(201);
    expect(res.body.ok).toBe(true);
    expect(res.body.data?.succeeded).toBe(1);
    expect(res.body.data?.failed_count).toBe(0);
    expect(res.body.data?.validation_errors).toEqual([]);
    const created = res.body.data?.created as Array<{ id: string; locales: string[] }>;
    expect(created).toHaveLength(1);
    expect([...created[0].locales].sort()).toEqual([...LOCALES].sort());
    articleId = created[0].id;
    const row = db.prepare("SELECT slug, category, status, author, editor, brand_links_json FROM cms_articles WHERE id = ?").get(articleId) as Record<string, unknown>;
    expect(row.slug).toBe("top-5-asian-online-casinos-2026");
    expect(row.category).toBe("casino-review");
    expect(row.status).toBe("draft");
    // 主稿无 brand_links 键：导入层按设计忽略翻译行的 brand_links，文章级存 '{}'，
    // 渲染时回退 lib/top5-casinos.ts 的已核实默认值（见本文件回读断言）。
    expect(row.brand_links_json).toBe("{}");
    const n = (db.prepare("SELECT COUNT(*) AS n FROM cms_article_translations WHERE article_id = ?").get(articleId) as { n: number }).n;
    expect(n).toBe(9);
  });

  it("逐语言发布 9 个翻译行：SEO/FAQ/正文与实稿逐字一致", async () => {
    const translations = await import("@/app/api/admin/cms-articles/[id]/translations/route");
    for (const locale of LOCALES) {
      const d = loadDraft(locale);
      const res = await call(
        translations.PUT(
          json({
            locale,
            seo_title: d.seo_title,
            meta_description: d.meta_description,
            h1: d.h1,
            subtitle: d.subtitle ?? "",
            sponsor_images: d.sponsor_images ?? [],
            body_markdown: d.body_markdown,
            faq: d.faq,
            keywords: d.keywords,
            longtail: d.longtail,
            internal_links: d.internal_links,
            external_sources: d.external_sources,
            search_intent: d.search_intent,
            status: "published",
          }),
          ctx({ id: articleId }),
        ),
      );
      expect(res.status, `${locale}: ${JSON.stringify(res.body)}`).toBe(200);
    }
    for (const locale of LOCALES) {
      const d = loadDraft(locale);
      const row = db
        .prepare("SELECT seo_title, meta_description, h1, subtitle, body_markdown, faq_json, status FROM cms_article_translations WHERE article_id = ? AND locale = ?")
        .get(articleId, locale) as Record<string, unknown>;
      expect(row.status).toBe("published");
      expect(row.seo_title).toBe(d.seo_title);
      expect(row.meta_description).toBe(d.meta_description);
      expect(row.h1).toBe(d.h1);
      expect(String(row.body_markdown).length).toBe(String(d.body_markdown).trim().length);
      expect(row.body_markdown).toBe(String(d.body_markdown).trim()); // 导入/保存层 asStr trim，首尾空白不入库
      expect((JSON.parse(String(row.faq_json)) as unknown[]).length).toBe(0); // 改写新稿：FAQ 已删除
      // 占位值不得作为链接目标：正文散文提及 m88.com（另有域名口径说明）是内容本身，
      // 此处只查 Markdown 链接目标与 /platform/bk8
      const dump = JSON.stringify(row);
      expect(dump.includes("/platform/bk8")).toBe(false);
      for (const bad of ["](https://www.m88.com", "](https://m88.com", "](https://www.fun88.com", "](https://fun88.com", "](https://bk8.com", "](https://www.bk8.com", "](https://www.mk-sports.com", "](https://mk-sports.com"]) {
        expect(dump.includes(bad), bad).toBe(false);
      }
    }
  });

  it("审核流：未提交时通过被拦；提交 in_review 后批准即发布", async () => {
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const review = await import("@/app/api/admin/cms-articles/[id]/review/route");
    const early = await call(review.POST(json({ verdict: "approved", comment: "通过" }), ctx({ id: articleId })));
    expect(early.status).toBe(400);
    const toReview = await call(detail.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id: articleId })));
    expect(toReview.status).toBe(200);
    // 发布前置条件（设计 §8.4）：九语言先跑原创检测并通过，审核通过即发布的拦截关才放行。
    await passOriginality(articleId);
    const approved = await call(review.POST(json({ verdict: "approved", comment: "实稿九语言核对通过" }), ctx({ id: articleId })));
    expect(approved.status).toBe(200);
    expect((approved.body.data as Record<string, unknown>).status).toBe("published");
    const row = db.prepare("SELECT status FROM cms_articles WHERE id = ?").get(articleId) as { status: string };
    expect(row.status).toBe("published");
  });

  it("公开回读：九语言均取到已发布翻译（无回退），渲染解析用 CMS 内容", async () => {
    const store = await import("@/lib/cms-store");
    const top5 = await import("@/lib/top5-casinos");
    const d1 = makeD1(db);
    for (const locale of LOCALES) {
      const found = await store.getPublishedCmsArticleBySlug(d1 as never, "top-5-asian-online-casinos-2026", locale);
      expect(found, locale).not.toBeNull();
      expect(found?.translation, locale).not.toBeNull();
      expect(found?.fallbackLocale, locale).toBeNull();
      const d = loadDraft(locale);
      expect(found?.translation?.seo_title).toBe(d.seo_title);
      expect(found?.translation?.h1).toBe(d.h1);
      const extra = await store.getTop5ExtraFields(d1 as never, articleId, locale);
      const resolved = top5.resolveTop5Content({
        locale,
        cmsSeo: {
          title: found?.translation?.seo_title,
          description: found?.translation?.meta_description,
          keywords: JSON.parse(String(found?.translation?.keywords_json ?? "[]")),
        },
        cmsBody: found?.translation?.body_markdown,
        cmsFaq: JSON.parse(String(found?.translation?.faq_json ?? "[]")),
        extra: extra
          ? {
              brand_links: top5.parseBrandLinks(extra.brand_links_json),
              related_slugs: top5.parseStringArray(extra.related_articles_json),
              update_log: top5.parseUpdateLog(extra.update_log_json),
              subtitle: extra.subtitle ?? "",
              sponsor_images: top5.parseSponsorImages(extra.sponsor_images_json),
            }
          : null,
      });
      // CMS 正文已切分出品牌章节，不再是 mock 正文兜底
      expect(resolved.bodyFallback, locale).toBe(false);
      // 改写新稿无 FAQ：解析结果 FAQ 为空，JSON-LD 只有 Article + BreadcrumbList
      expect(resolved.faq).toHaveLength(0);
      expect(
        top5.top5JsonLd({
          siteUrl: "https://jb8.ai",
          locale,
          seo: resolved.seo,
          publishDate: resolved.publishDate,
          modifiedDate: resolved.modifiedDate,
          author: resolved.author,
          faq: resolved.faq,
        }),
      ).toHaveLength(2);
      // SEO 来自 CMS 实稿
      expect(resolved.seo.title).toBe(d.seo_title);
      expect(resolved.seo.description).toBe(d.meta_description);
      // 品牌链接取默认值（CMS 存 '{}' 故回退）：m88.io / bk8.io / global.fun88.com / pinnacle.com / mkusdt.com
      expect(resolved.brandLinks.m88).toBe("https://www.m88.io/");
      expect(resolved.brandLinks.bk8).toBe("https://bk8.io/");
      expect(resolved.brandLinks.fun88).toBe("https://global.fun88.com/");
      expect(resolved.brandLinks.pinnacle).toBe("https://www.pinnacle.com/");
      expect(resolved.brandLinks.mk).toBe("https://mkusdt.com/");
      expect(JSON.stringify(resolved.brandLinks).includes("m88.com")).toBe(false);
      expect(JSON.stringify(resolved.brandLinks)).not.toContain("sportsmk");
      // 赞助图片：实稿 sponsor_images 已补齐 5 项（站内路径、official、图注按语言本地化）
      expect(resolved.sponsorImages).toHaveLength(5);
      for (const img of resolved.sponsorImages) {
        expect(img.image_url).toMatch(/^\/articles\/top5-casinos-2026\/\w+-sponsorship\.(png|jpg)$/);
        expect(img.license_status).toBe("official");
        expect(img.caption.length).toBeGreaterThan(5);
        expect(img.source_url).toMatch(/^https:\/\//);
      }
    }
  });
});

describe("专题广告种子核对（内存库，d1-schema + migration-003）", () => {
  it("9 创意 + 36 活动 + 1 弹窗；弹窗 id='popup'，投放接口可取到；活动 priority 20 高于测试 10", async () => {
    const fresh = new DatabaseSync(":memory:");
    fresh.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));
    fresh.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"));
    // P1 收尾补：种子现写 popup_ad.locale 列（migration-007 新增，九语言弹窗），
    // 只应用 003 的内存库无此列会报 "table popup_ad has no column named locale"
    //（P0 遗留的 1 个失败）；007 前置仅为 003 的表，本用例已满足。
    fresh.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-007-locale-columns.sql"), "utf8"));
    // 059：frequency CHECK 拓宽到 session（种子弹窗行现为 session）。
    fresh.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-059-popup-frequency-session-20261130.sql"), "utf8"));
    for (const [id, code] of [["slot-a", "A"], ["slot-b", "B"], ["slot-c", "C"], ["slot-d", "D"], ["slot-e", "E"]] as const) {
      // D1 强制外键：创意/活动引用 slot_id，故须先有广告位行（真实库由 setup 的 seedIfEmpty 创建）
      fresh.prepare("INSERT OR IGNORE INTO ad_slots (id, code, name, placement, sizes, device, active) VALUES (?, ?, ?, '', '[]', 'all', 1)").run(id, code, `广告位 ${code}`);
    }
    fresh.exec(fs.readFileSync(path.join(process.cwd(), "database/seed-top5-casinos-ads.sql"), "utf8"));
    const d1 = makeD1(fresh);
    const nCre = (await d1.prepare("SELECT COUNT(*) AS n FROM ad_creatives WHERE id LIKE 'crea-top5-%'").first<{ n: number }>())?.n;
    const nCamp = (await d1.prepare("SELECT COUNT(*) AS n FROM ad_campaigns WHERE id LIKE 'camp-top5-%' AND status='active'").first<{ n: number }>())?.n;
    expect(nCre).toBe(9);
    // B 位已退役（2026-11-30 第二阶段）：种子内 9 条 camp-top5-b-* INSERT 已注释，
    // 活动数由 45（A–E × 9 语言）降为 36（A/C/D/E × 9 语言）；staging D1 的 B 行已删。
    expect(nCamp).toBe(36);
    // 专题活动 priority 须高于测试活动（10），serveAd 按 priority 降序取首条
    const minPri = (await d1.prepare("SELECT MIN(priority) AS n FROM ad_campaigns WHERE id LIKE 'camp-top5-%'").first<{ n: number }>())?.n;
    expect(minPri).toBe(20);
    // 旧的错误 id 不再出现；弹窗写在投放读路径认的 id='popup' 上
    const stale = await d1.prepare("SELECT * FROM popup_ad WHERE id = 'popup-top5-2026'").first<Record<string, unknown>>();
    expect(stale).toBeNull();
    const popup = await d1.prepare("SELECT * FROM popup_ad WHERE id = 'popup' AND locale = 'zh-CN'").first<Record<string, unknown>>();
    expect(popup).not.toBeNull();
    expect(popup?.position).toBe("center");
    expect(popup?.delay_seconds).toBe(5);
    expect(popup?.frequency).toBe("session");
    expect(popup?.enabled).toBe(1);
    expect(popup?.target_url).toBe("https://jb8-ai.tronglanh39.workers.dev/zh-CN/articles/top-5-asian-online-casinos-2026");
    // 投放读路径按 UTC 年积日 mod 4 轮换取行（当日 id 无行时回退旧 id='popup'）：
    // 种子弹窗现可被 serve 取到
    const popupLib = await import("@/lib/popup");
    const served = await popupLib.getPopupAd(d1 as never, "zh-CN");
    expect(served).not.toBeNull();
    expect(served?.target_url).toBe("https://jb8-ai.tronglanh39.workers.dev/zh-CN/articles/top-5-asian-online-casinos-2026");
  });
});
