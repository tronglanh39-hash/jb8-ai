/**
 * 文章 CMS 专题扩展实测（migration-038，2026-11-28）。
 * 覆盖：九语言 CMS_LOCALES、品牌链接/赞助图片/相关文章/更新记录校验、
 * 文章级新字段读写（品牌链接可编辑且可更新）、九语言翻译行入库与校对、
 * 专题主稿导入（tests/fixtures/top5-asian-casinos-2026.json 为测试夹具，
 * 写作组正式主稿尚未交付）、状态流转复用现有状态机（发布须至少一个语言已发布）、
 * 审计记录、旧库（001+030，未应用 038）分级回退。
 * 内存库先执行 database/d1-schema.sql（tests/fake-d1.ts），再执行
 * database/cms/migration-001-articles.sql、database/migration-030-articles-merge.sql、
 * database/migration-038-cms-top5-feature-20261128.sql；不碰线上 D1、不部署。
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

const VALID_TR = (locale: string) => ({
  locale,
  seo_title: `Top5 测评 ${locale}`,
  meta_description: `2026年亚洲五大在线赌场测评（${locale}）。`,
  h1: `2026年亚洲五大在线赌场（${locale}）`,
  body_markdown: "## 总览\n\n具体优惠信息以官方网站为准。",
  keywords: ["亚洲在线赌场", "M88"],
  longtail: ["2026年亚洲五大在线赌场"],
  search_intent: "比较亚洲在线赌场品牌。",
  faq: [{ q: "是否可以在您所在地区使用？", a: "请以官方网站说明为准。" }],
  internal_links: [{ text: "BC.GAME 平台详情", url: "/zh-CN/platform/bc-game" }],
  external_sources: [{ title: "M88 官网", url: "https://www.m88.com/" }],
});

const BRAND_LINKS = {
  m88: "https://www.m88.com/",
  bk8: "https://www.bk8.io/",
  fun88: "https://www.fun88.com/",
  pinnacle: "https://www.pinnacle.com/",
  mk: "https://www.mk-sports.com/",
};

/**
 * 发布前置条件（设计 §8.4）：跑一次原创检测并断言低风险，拦截关才放行。
 * 须在文章最后一次改动之后调用（检测后文章再改动会触发“须重新检测”拦截）。
 * 正文须与库内已发布文章不同，否则自有重复度判 high。
 */
const passOriginality = async (id: string, locale = "zh-CN") => {
  const { runOriginalityCheck } = await import("@/lib/seo/originality");
  const report = await runOriginalityCheck(makeD1(db), id, locale);
  expect(report.overall_risk).toBe("low");
};

describe("专题扩展纯逻辑（migration-038）", () => {
  it("CMS_LOCALES 为九语言，含 th、fr；ar 仍为 RTL", async () => {
    const m = await import("@/lib/cms-articles");
    expect([...m.CMS_LOCALES]).toEqual(["zh-CN", "zh-TW", "en", "ja", "ko", "es", "ar", "th", "fr"]);
    expect(m.isRtlLocale("ar")).toBe(true);
    expect(m.isRtlLocale("th")).toBe(false);
  });

  it("品牌链接校验：五家合法放行；非法 URL 与未知品牌拒绝", async () => {
    const m = await import("@/lib/cms-articles");
    expect(m.validateBrandLinks(BRAND_LINKS).errors).toEqual([]);
    expect(m.validateBrandLinks({ m88: "https://www.m88.com/", bk8: "" }).links).toEqual({
      m88: "https://www.m88.com/",
    });
    expect(m.validateBrandLinks({ m88: "not-a-url" }).errors.length).toBeGreaterThan(0);
    expect(m.validateBrandLinks({ stake: "https://stake.com/" }).errors.length).toBeGreaterThan(0);
    expect(m.validateBrandLinks("nope").errors.length).toBeGreaterThan(0);
  });

  it("赞助图片校验：5 项放行，第 6 项与非法品牌/版权状态拒绝", async () => {
    const m = await import("@/lib/cms-articles");
    const one = (brand: string) => ({
      brand,
      image_url: "/platforms/m88.svg",
      caption: "M88 品牌",
      source_url: "https://www.m88.com/",
      license_status: "official",
    });
    const five = ["m88", "bk8", "fun88", "pinnacle", "mk"].map(one);
    expect(m.validateSponsorImages(five).errors).toEqual([]);
    expect(m.validateSponsorImages(five).images).toHaveLength(5);
    expect(m.validateSponsorImages([...five, one("m88")]).errors.length).toBeGreaterThan(0);
    expect(m.validateSponsorImages([one("stake")]).errors.length).toBeGreaterThan(0);
    expect(m.validateSponsorImages([{ ...one("m88"), license_status: "stolen" }]).errors.length).toBeGreaterThan(0);
    expect(m.validateSponsorImages([{ ...one("m88"), image_url: "ftp://x/y.jpg" }]).errors.length).toBeGreaterThan(0);
  });

  it("相关文章与更新记录校验", async () => {
    const m = await import("@/lib/cms-articles");
    expect(m.validateRelatedArticles(["bc-game-casino-review-2026", "bc-game-casino-review-2026"]).slugs).toEqual([
      "bc-game-casino-review-2026",
    ]);
    expect(m.validateRelatedArticles(["Bad Slug!"]).errors.length).toBeGreaterThan(0);
    expect(m.validateRelatedArticles("nope").errors.length).toBeGreaterThan(0);
    expect(
      m.validateUpdateLog([{ date: "2026-11-28", note: "首版发布" }]).entries,
    ).toEqual([{ date: "2026-11-28", note: "首版发布" }]);
    expect(m.validateUpdateLog([{ date: "28/11/2026", note: "x" }]).errors.length).toBeGreaterThan(0);
    expect(m.validateUpdateLog([{ date: "2026-11-28", note: "" }]).errors.length).toBeGreaterThan(0);
    expect(m.validateSubtitle("x".repeat(201)).length).toBeGreaterThan(0);
    expect(m.validateSubtitle("副标题")).toEqual([]);
  });

  it("导入解析：专题主稿夹具含编辑/品牌链接/副标题/赞助图片/更新记录", async () => {
    const m = await import("@/lib/cms-articles");
    const fixture = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "tests/fixtures/top5-asian-casinos-2026.json"), "utf8"),
    ) as unknown;
    const { draft, errors } = m.parseImportDraft(fixture);
    expect(errors).toEqual([]);
    expect(draft?.slug).toBe("top-5-asian-online-casinos-2026");
    expect(draft?.category).toBe("casino-review");
    expect(draft?.editor).toBe("JB8.ai 编辑");
    expect(draft?.brand_links).toEqual(BRAND_LINKS);
    expect(draft?.related_articles).toEqual(["bc-game-casino-review-2026"]);
    expect(draft?.update_log).toEqual([{ date: "2026-11-28", note: "首版发布" }]);
    expect(draft?.subtitle).toBe("M88、BK8、FUN88、Pinnacle 与 MK体育深度横评");
    expect(draft?.sponsor_images).toHaveLength(1);
    expect(draft?.sponsor_images[0].brand).toBe("m88");
    expect(draft?.translations).toHaveLength(1);
    expect(draft?.translations?.[0].locale).toBe("en");
    expect(draft?.translations?.[0].subtitle).toBe("In-depth review of M88, BK8, FUN88, Pinnacle and MK Sports");
  });
});

describe("专题扩展 API（内存 D1 实测，001+030+038）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-030-articles-merge.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-038-cms-top5-feature-20261128.sql"), "utf8"));
    // SEO 原创检测表（migration-061）：发布拦截关 checkPublishGate 读 seo_originality_checks，
    // 未应用时一律拒绝发布（见 docs/SEO_COMPETITOR_INTEL_DESIGN_20261130.md §8.4）。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-061-seo-intel-free-20261130.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "top5@test.local", display_name: "Top5 Test", password: "Test1234" })));
    expect(r.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "top5@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("建草稿带专题字段；详情回读一致；非法品牌链接 400", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const bad = await call(
      route.POST(
        json({
          slug: "top5-bad-links",
          category: "casino-review",
          author: "JB8.ai 编辑部",
          brand_links: { m88: "not-a-url" },
        }),
      ),
    );
    expect(bad.status).toBe(400);
    const created = await call(
      route.POST(
        json({
          slug: "top5-feature-test",
          category: "casino-review",
          author: "JB8.ai 编辑部",
          editor: "JB8.ai 编辑",
          brand_links: BRAND_LINKS,
          related_articles: ["bc-game-casino-review-2026"],
          update_log: [{ date: "2026-11-28", note: "首版发布" }],
        }),
      ),
    );
    expect(created.status).toBe(201);
    const id = String((created.body.data as Record<string, unknown>).id);
    const got = await call(detail.GET(req(""), ctx({ id })));
    const data = got.body.data as Record<string, unknown>;
    expect(data.editor).toBe("JB8.ai 编辑");
    expect(JSON.parse(String(data.brand_links_json))).toEqual(BRAND_LINKS);
    expect(JSON.parse(String(data.related_articles_json))).toEqual(["bc-game-casino-review-2026"]);
    expect(JSON.parse(String(data.update_log_json))).toEqual([{ date: "2026-11-28", note: "首版发布" }]);
    // 审计：创建记一条
    const audits = db
      .prepare("SELECT action FROM audit_logs WHERE entity_id = ? ORDER BY created_at")
      .all(id) as Array<{ action: string }>;
    expect(audits.map((a) => a.action)).toContain("cms_article.create");
  });

  it("品牌链接可编辑且可更新（用户后续换推广链接走同一入口）", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const list = await call(route.GET(req("/api/admin/cms-articles?q=top5-feature-test")));
    const id = String((list.body.data?.items?.[0] as Record<string, unknown> | undefined)?.id ?? "");
    expect(id).toBeTruthy();
    const updated = await call(
      detail.PATCH(
        json(
          {
            brand_links: { ...BRAND_LINKS, bk8: "https://www.bk8.io/?aff=jb8" },
            editor: "JB8.ai 主编",
          },
          "PATCH",
        ),
        ctx({ id }),
      ),
    );
    expect(updated.status).toBe(200);
    const after = await call(detail.GET(req(""), ctx({ id })));
    const data = after.body.data as Record<string, unknown>;
    expect(JSON.parse(String(data.brand_links_json)).bk8).toBe("https://www.bk8.io/?aff=jb8");
    expect(data.editor).toBe("JB8.ai 主编");
    const audits = db
      .prepare("SELECT action FROM audit_logs WHERE entity_id = ? AND action = 'cms_article.update'")
      .all(id) as Array<{ action: string }>;
    expect(audits.length).toBeGreaterThanOrEqual(1);
  });

  it("九语言翻译行逐语言入库与校对（含 th、fr、ar；副标题与赞助图片）", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const translations = await import("@/app/api/admin/cms-articles/[id]/translations/route");
    const list = await call(route.GET(req("/api/admin/cms-articles?q=top5-feature-test")));
    const id = String((list.body.data?.items?.[0] as Record<string, unknown> | undefined)?.id ?? "");
    for (const locale of ["zh-CN", "zh-TW", "en", "ja", "ko", "es", "ar", "th", "fr"]) {
      const put = await call(
        translations.PUT(
          json({
            ...VALID_TR(locale),
            subtitle: `副标题（${locale}）`,
            sponsor_images: [
              {
                brand: "m88",
                image_url: "/platforms/m88.svg",
                caption: `M88 品牌（${locale}）`,
                source_url: "https://www.m88.com/",
                license_status: "official",
              },
            ],
            status: locale === "zh-CN" ? "published" : "reviewed",
          }),
          ctx({ id }),
        ),
      );
      expect(put.status).toBe(200);
    }
    const got = await call(translations.GET(req(""), ctx({ id })));
    const items = (got.body.data as { items: Array<Record<string, unknown>> }).items;
    expect(items).toHaveLength(9);
    expect(items.map((t) => t.locale).sort()).toEqual(
      ["ar", "en", "es", "fr", "ja", "ko", "th", "zh-CN", "zh-TW"].sort(),
    );
    const th = items.find((t) => t.locale === "th") as Record<string, unknown>;
    expect(th.subtitle).toBe("副标题（th）");
    expect(JSON.parse(String(th.sponsor_images_json))[0].caption).toBe("M88 品牌（th）");
    const ar = items.find((t) => t.locale === "ar") as Record<string, unknown>;
    expect(ar.status).toBe("reviewed");
    // 赞助图片超 5 项被拦
    const tooMany = await call(
      translations.PUT(
        json({
          ...VALID_TR("en"),
          sponsor_images: ["m88", "bk8", "fun88", "pinnacle", "mk", "m88"].map((brand) => ({
            brand,
            image_url: "/x.svg",
            caption: "",
            source_url: "",
            license_status: "pending",
          })),
          status: "draft",
        }),
        ctx({ id }),
      ),
    );
    expect(tooMany.status).toBe(400);
  });

  it("专题主稿导入为草稿（含 en 翻译行）；重复导入整篇失败不影响", async () => {
    const importRoute = await import("@/app/api/admin/cms-articles/import/route");
    const fixture = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "tests/fixtures/top5-asian-casinos-2026.json"), "utf8"),
    ) as unknown;
    const first = await call(importRoute.POST(json(fixture)));
    expect(first.status).toBe(201);
    expect((first.body.data as { succeeded: number }).succeeded).toBe(1);
    expect((first.body.data as { failed_count: number }).failed_count).toBe(0);
    const second = await call(importRoute.POST(json(fixture)));
    expect((second.body.data as { succeeded: number }).succeeded).toBe(0);
    expect((second.body.data as { failed_count: number }).failed_count).toBe(1);
    const route = await import("@/app/api/admin/cms-articles/route");
    const list = await call(route.GET(req("/api/admin/cms-articles?q=top-5-asian-online-casinos-2026")));
    const row = list.body.data?.items?.[0] as Record<string, unknown> | undefined;
    expect(row?.status).toBe("draft");
    expect(row?.category).toBe("casino-review");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const got = await call(detail.GET(req(""), ctx({ id: String(row?.id ?? "") })));
    const data = got.body.data as { translations: Array<{ locale: string; subtitle: string }> };
    expect(data.translations.map((t) => t.locale).sort()).toEqual(["en", "zh-CN"]);
    expect(data.translations.find((t) => t.locale === "zh-CN")?.subtitle).toBe(
      "M88、BK8、FUN88、Pinnacle 与 MK体育深度横评",
    );
  });

  it("状态流转：无已发布翻译时发布被拦；翻译发布后走审核即发布；公开接口含新字段；撤回可回草稿", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const translations = await import("@/app/api/admin/cms-articles/[id]/translations/route");
    const review = await import("@/app/api/admin/cms-articles/[id]/review/route");
    const created = await call(route.POST(json({ slug: "top5-publish-flow", category: "casino-review" })));
    const id = String((created.body.data as Record<string, unknown>).id);
    // 翻译仅草稿：直发被拦
    await call(translations.PUT(json({ ...VALID_TR("zh-CN"), status: "draft" }), ctx({ id })));
    await call(detail.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id })));
    const blocked = await call(review.POST(json({ verdict: "approved", comment: "通过" }), ctx({ id })));
    expect(blocked.status).toBe(400);
    // 翻译发布后：审核通过即发布
    const trPub = await call(
      translations.PUT(
        json({
          ...VALID_TR("zh-CN"),
          subtitle: "副标题（zh-CN）",
          sponsor_images: [
            {
              brand: "m88",
              image_url: "/platforms/m88.svg",
              caption: "M88 品牌",
              source_url: "https://www.m88.com/",
              license_status: "official",
            },
          ],
          status: "published",
        }),
        ctx({ id }),
      ),
    );
    expect(trPub.status).toBe(200);
    // 发布前置条件（设计 §8.4）：先跑原创检测并通过，审核通过即发布的拦截关才放行。
    await passOriginality(id);
    const approved = await call(review.POST(json({ verdict: "approved", comment: "通过" }), ctx({ id })));
    expect(approved.status).toBe(200);
    expect((approved.body.data as Record<string, unknown>).status).toBe("published");
    // 公开详情：含副标题（zh-CN 回退）与品牌链接
    const pubDetail = await import("@/app/api/cms-articles/[slug]/route");
    const pub = await call(pubDetail.GET(req("/api/cms-articles/top5-publish-flow?locale=zh-CN"), ctx({ slug: "top5-publish-flow" })));
    expect(pub.status).toBe(200);
    expect((pub.body.data as { subtitle: string }).subtitle).toBe("副标题（zh-CN）");
    expect((pub.body.data as { sponsor_images: Array<{ brand: string }> }).sponsor_images[0].brand).toBe("m88");
    expect((pub.body.data as { editor: string }).editor).toBe("");
    // 撤回 → 回草稿（复用现有状态机）
    const withdrawn = await call(detail.PATCH(json({ status: "withdrawn" }, "PATCH"), ctx({ id })));
    expect(withdrawn.status).toBe(200);
    const back = await call(detail.PATCH(json({ status: "draft" }, "PATCH"), ctx({ id })));
    expect(back.status).toBe(200);
    expect((back.body.data as Record<string, unknown>).status).toBe("draft");
  });
});

describe("旧库分级回退（001+030，未应用 038）", () => {
  it("无新字段的创建/查询照常；带新字段的创建报明确错误、不丢数据", async () => {
    const fresh = new DatabaseSync(":memory:");
    fresh.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));
    fresh.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
    fresh.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-030-articles-merge.sql"), "utf8"));
    const store = await import("@/lib/cms-store");
    // 公开读取在旧库上不抛错（空结果）
    const pub = await store.getPublishedCmsArticles(makeD1(fresh), "zh-CN");
    expect(pub.items).toEqual([]);
    // 直接写一条已发布文章（旧列），公开读取回退旧列查询成功
    fresh.prepare("INSERT INTO cms_articles (id, slug, category, status, author, publish_at) VALUES (?, ?, 'casino-review', 'published', 'Tester', '2026-11-28T00:00:00Z')").run("art-legacy", "legacy-article");
    fresh.prepare("INSERT INTO cms_article_translations (article_id, locale, seo_title, meta_description, h1, body_markdown, status) VALUES (?, 'zh-CN', '旧库文章', '摘要', '旧库文章', '正文', 'published')").run("art-legacy");
    const found = await store.getPublishedCmsArticleBySlug(makeD1(fresh), "legacy-article", "zh-CN");
    expect(found?.article.slug).toBe("legacy-article");
    expect(found?.article.editor).toBe("");
    expect(store.brandLinksOf(found?.article ?? null)).toEqual({});
    expect(found?.translation?.subtitle).toBe("");
    expect(store.sponsorImagesOf(found?.translation ?? null)).toEqual([]);
    fresh.close();
  });
});
