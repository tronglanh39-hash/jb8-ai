/**
 * 文章 CMS 实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：状态机流转、定时发布判断、FAQ/SEO 字段校验、未登录写操作拒绝、
 * 样稿导入、审核通过/退回、定时发布端到端、ar RTL、前台已发布读取与回退。
 * 内存库先执行 database/d1-schema.sql（tests/fake-d1.ts），再执行
 * database/cms/migration-001-articles.sql 与 database/migration-030-articles-merge.sql
 *（2026-11-28 合并基线：旧表并入统一表 + 静态种子并入草稿）；不碰线上 D1、不部署。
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

const VALID_TRANSLATION = {
  locale: "zh-CN",
  seo_title: "BC.GAME 赌场评测 2026",
  meta_description: "BC.GAME 赌场评测：奖励、游戏与合规注意事项。",
  h1: "BC.GAME 赌场评测",
  body_markdown: "## 奖励\n\n具体优惠信息以官方网站为准。",
  keywords: ["BC.GAME", "赌场评测"],
  longtail: ["BC.GAME 注册奖励"],
  search_intent: "用户想了解 BC.GAME 奖励与合规风险。",
  faq: [{ q: "BC.GAME 是否可以使用？", a: "请以官方网站说明为准。" }],
  internal_links: [{ text: "BC.GAME 平台详情", url: "/zh-CN/platform/bc-game" }],
  external_sources: [{ title: "BC.GAME 官网", url: "https://bc.game/" }],
};

describe("文章 CMS 纯逻辑", () => {
  it("状态机：合法流转放行，非法流转拒绝", async () => {
    const m = await import("@/lib/cms-articles");
    expect(m.canTransition("draft", "in_review")).toBe(true);
    expect(m.canTransition("in_review", "scheduled")).toBe(true);
    expect(m.canTransition("in_review", "published")).toBe(true);
    expect(m.canTransition("in_review", "rejected")).toBe(true);
    expect(m.canTransition("published", "withdrawn")).toBe(true);
    expect(m.canTransition("withdrawn", "draft")).toBe(true);
    expect(m.canTransition("rejected", "draft")).toBe(true);
    expect(m.canTransition("draft", "published")).toBe(false);
    expect(m.canTransition("published", "draft")).toBe(false);
    expect(m.canTransition("draft", "withdrawn")).toBe(false);
    expect(m.canTransition("scheduled", "rejected")).toBe(false);
  });

  it("定时发布判断：仅 scheduled 且排期已到才到期", async () => {
    const m = await import("@/lib/cms-articles");
    const now = new Date("2026-11-28T12:00:00Z");
    expect(m.isDueForPublish("scheduled", "2026-11-28T11:00:00Z", now)).toBe(true);
    expect(m.isDueForPublish("scheduled", "2026-11-28T12:00:00Z", now)).toBe(true);
    expect(m.isDueForPublish("scheduled", "2026-11-28T13:00:00Z", now)).toBe(false);
    expect(m.isDueForPublish("draft", "2026-11-28T11:00:00Z", now)).toBe(false);
    expect(m.isDueForPublish("scheduled", null, now)).toBe(false);
    expect(m.isDueForPublish("scheduled", "not-a-date", now)).toBe(false);
  });

  it("失效与未核验判断", async () => {
    const m = await import("@/lib/cms-articles");
    const now = new Date("2026-11-28T12:00:00Z");
    expect(m.isExpired("published", "2026-11-01T00:00:00Z", now)).toBe(true);
    expect(m.isExpired("published", "2026-12-01T00:00:00Z", now)).toBe(false);
    expect(m.isExpired("draft", "2026-11-01T00:00:00Z", now)).toBe(false);
    expect(m.isStaleVerification("published", null, now)).toBe(true);
    expect(m.isStaleVerification("published", "2026-08-01T00:00:00Z", now)).toBe(true);
    expect(m.isStaleVerification("published", "2026-11-01T00:00:00Z", now)).toBe(false);
  });

  it("SEO/FAQ 校验：缺字段报错，超长报错，合法通过", async () => {
    const m = await import("@/lib/cms-articles");
    expect(m.validateSeo({})).toContain("seo_title 为必填");
    expect(m.validateSeo({})).toContain("meta_description 为必填");
    expect(m.validateSeo({})).toContain("h1 为必填");
    expect(m.validateSeo({})).toContain("keywords 至少 1 个");
    expect(m.validateSeo({ seo_title: "x".repeat(71), meta_description: "m", h1: "h", keywords: ["k"] })).toContain(
      "seo_title 不超过 70 字",
    );
    expect(
      m.validateSeo({ seo_title: "t", meta_description: "m", h1: "h", keywords: ["k"], faq: [{ q: "", a: "a" }] }),
    ).toContain("faq[0].q 为必填");
    expect(
      m.validateSeo({
        seo_title: "t", meta_description: "m", h1: "h", keywords: ["k"],
        faq: [{ q: "q", a: "a" }],
      }),
    ).toEqual([]);
  });

  it("样稿解析：合法样稿通过，非法 slug 与缺 SEO 报错；样稿文件可解析", async () => {
    const m = await import("@/lib/cms-articles");
    const bad = m.parseImportDraft({ slug: "Bad Slug!", locale: "zh-CN" });
    expect(bad.draft).toBeNull();
    expect(bad.errors.length).toBeGreaterThan(0);
    const sample = JSON.parse(fs.readFileSync(path.join(process.cwd(), "database/cms/sample-drafts.json"), "utf8")) as unknown;
    const parsed = m.parseImportBody(sample);
    expect(parsed.errors).toEqual([]);
    expect(parsed.drafts).toHaveLength(2);
    expect(parsed.drafts[0].slug).toBe("bc-game-casino-review-2026");
    expect(parsed.drafts[0].translations).toHaveLength(1);
    expect(parsed.drafts[0].translations?.[0].locale).toBe("en");
    expect(parsed.drafts[1].slug).toBe("binance-cex-review-2026");
  });

  it("Markdown 渲染：H2/列表/链接渲染，原始 HTML 被转义", async () => {
    const m = await import("@/lib/cms-articles");
    const html = m.renderMarkdownToHtml("## 奖励\n\n- 一\n- 二\n\n<script>alert(1)</script>\n\n[官网](https://bc.game/)");
    expect(html).toContain("<h2>奖励</h2>");
    expect(html).toContain("<li>一</li>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain('<a href="https://bc.game/">官网</a>');
  });

  it("Markdown 渲染：整行图片语法渲染为 img，非法 src 与 alt 转义", async () => {
    const m = await import("@/lib/cms-articles");
    const html = m.renderMarkdownToHtml(
      "![时间线一览](/api/uploads/file/uploads/article/2026/12/0123456789abcdef0123456789abcdef.png)\n\n![外链图](https://example.com/timeline.png)\n\n![坏图](javascript:alert(1))\n\n![协议相对](//evil.example.com/x.png)\n\n![<script>](/api/uploads/file/uploads/article/2026/12/0123456789abcdef0123456789abcdef.png)",
    );
    expect(html).toContain(
      '<img src="/api/uploads/file/uploads/article/2026/12/0123456789abcdef0123456789abcdef.png" alt="时间线一览"',
    );
    expect(html).toContain('<img src="https://example.com/timeline.png" alt="外链图"');
    expect(html).toContain('loading="lazy"');
    // 危险 src 不会成为 img 的 src（回退为纯文本段落，不会形成可点击/可加载的资源）；
    // 注意：正文链接渲染器本身会把 [文本](//host/…) 转成 <a href="//host/…">（既有行为，
    // 与图片路径无关），因此这里只断言图片 src 层面不含危险值。
    expect(html).not.toContain('src="javascript:');
    expect(html).not.toContain('src="//evil');
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("ar 为 RTL，其他语言为 LTR", async () => {
    const m = await import("@/lib/cms-articles");
    expect(m.isRtlLocale("ar")).toBe(true);
    expect(m.isRtlLocale("zh-CN")).toBe(false);
    expect(m.isRtlLocale("en")).toBe(false);
  });
});

describe("文章 CMS API（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
    // 合并基线（2026-11-28）：重建 cms_articles（9 值分类 + deleted_at）并把旧表与静态种子并入。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-030-articles-merge.sql"), "utf8"));
    // 专题扩展（2026-11-28）：editor / brand_links / related_articles / update_log / subtitle / sponsor_images。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-038-cms-top5-feature-20261128.sql"), "utf8"));
    // SEO 原创检测表（migration-061）：发布拦截关 checkPublishGate 读 seo_originality_checks，
    // 未应用时一律拒绝发布（见 docs/SEO_COMPETITOR_INTEL_DESIGN_20261130.md §8.4）。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-061-seo-intel-free-20261130.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "cms@test.local", display_name: "CMS Test", password: "Test1234" })));
    expect(r.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "cms@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("未登录写操作被拒绝（401），登录后可写", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    cookieJar.clear();
    const denied = await call(route.POST(json({ slug: "no-auth-test", category: "news" })));
    expect(denied.status).toBe(401);
    expect(denied.body.ok).toBe(false);
    const login = await import("@/app/api/admin/auth/login/route");
    await call(login.POST(json({ email: "cms@test.local", password: "Test1234" })));
    const allowed = await call(route.POST(json({ slug: "no-auth-test", category: "news", author: "Tester" })));
    expect(allowed.status).toBe(201);
  });

  it("建草稿：slug 重复 409；draft 不能直跳 published", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const dup = await call(route.POST(json({ slug: "no-auth-test", category: "news" })));
    expect(dup.status).toBe(409);
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const list = await call(route.GET(req("/api/admin/cms-articles?q=no-auth-test")));
    const id = String((list.body.data?.items?.[0] as Record<string, unknown> | undefined)?.id ?? "");
    expect(id).toBeTruthy();
    const jump = await call(detail.PATCH(json({ status: "published" }, "PATCH"), ctx({ id })));
    expect(jump.status).toBe(400);
  });

  it("审核流：翻译未发布时通过被拦；翻译发布后通过即发布；退回须填理由", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const translations = await import("@/app/api/admin/cms-articles/[id]/translations/route");
    const review = await import("@/app/api/admin/cms-articles/[id]/review/route");
    // 文章 A：走完整通过流程
    const created = await call(route.POST(json({ slug: "review-flow-a", category: "casino-review", author: "Tester" })));
    const idA = String((created.body.data as Record<string, unknown>).id);
    // 翻译先存草稿，再以 published 提交但缺 SEO 字段应 400
    const badPub = await call(translations.PUT(json({ locale: "zh-CN", status: "published" }), ctx({ id: idA })));
    expect(badPub.status).toBe(400);
    const tr = await call(translations.PUT(json({ ...VALID_TRANSLATION, status: "published" }), ctx({ id: idA })));
    expect(tr.status).toBe(200);
    const toReview = await call(detail.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id: idA })));
    expect(toReview.status).toBe(200);
    // 发布前置条件（设计 §8.4）：先跑原创检测并通过，审核通过即发布的拦截关才放行。
    await passOriginality(idA);
    const approved = await call(review.POST(json({ verdict: "approved", comment: "通过" }), ctx({ id: idA })));
    expect(approved.status).toBe(200);
    expect((approved.body.data as Record<string, unknown>).status).toBe("published");
    // 文章 B：退回流程
    const createdB = await call(route.POST(json({ slug: "review-flow-b", category: "news", author: "Tester" })));
    const idB = String((createdB.body.data as Record<string, unknown>).id);
    await call(detail.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id: idB })));
    const noReason = await call(review.POST(json({ verdict: "rejected", comment: "" }), ctx({ id: idB })));
    expect(noReason.status).toBe(400);
    const rejected = await call(review.POST(json({ verdict: "rejected", comment: "奖励数字无来源" }), ctx({ id: idB })));
    expect(rejected.status).toBe(200);
    expect((rejected.body.data as Record<string, unknown>).status).toBe("rejected");
    const backToDraft = await call(detail.PATCH(json({ status: "draft" }, "PATCH"), ctx({ id: idB })));
    expect(backToDraft.status).toBe(200);
    // 审核记录可查
    const reviews = await call(review.GET(req(""), ctx({ id: idB })));
    expect((reviews.body.data as { items: Array<{ verdict: string }> }).items[0].verdict).toBe("rejected");
  });

  it("定时发布：排期未到不发布，到期后 publish-due 发布", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const translations = await import("@/app/api/admin/cms-articles/[id]/translations/route");
    const review = await import("@/app/api/admin/cms-articles/[id]/review/route");
    const due = await import("@/app/api/admin/cms-articles/publish-due/route");
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    // 手动排期流程用评测类（casino-review 仍走人工审核）：常规类（news）
    // 提交审核时已同步自动批准（分级审核，2026-12-05），到这里已是
    // scheduled，无法再走 review.POST，故本用例不用 news。
    const created = await call(
      route.POST(json({ slug: "scheduled-flow", category: "casino-review", author: "Tester", scheduled_at: future })),
    );
    const id = String((created.body.data as Record<string, unknown>).id);
    // 正文须与已发布的 review-flow-a 不同，否则自有重复度判 high、拦截关拒绝发布。
    await call(translations.PUT(json({ ...VALID_TRANSLATION, body_markdown: "## 定时发布\n\n排期到达后由 publish-due 自动发布；本段为定时发布流程专用正文，与其他文章不同。", status: "published" }), ctx({ id })));
    await call(detail.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id })));
    const approved = await call(review.POST(json({ verdict: "approved", comment: "排期通过" }), ctx({ id })));
    expect((approved.body.data as Record<string, unknown>).status).toBe("scheduled");
    const notDue = await call(due.GET());
    expect((notDue.body.data as { count: number }).count).toBe(0);
    // 把排期改到过去，再跑 publish-due
    const past = new Date(Date.now() - 60 * 1000).toISOString();
    await call(detail.PATCH(json({ scheduled_at: past }, "PATCH"), ctx({ id })));
    // 发布前置条件（设计 §8.4）：先跑原创检测并通过，publish-due 的拦截关才放行。
    await passOriginality(id);
    const dueNow = await call(due.GET());
    expect((dueNow.body.data as { count: number }).count).toBe(1);
    const published = await call(due.POST(req("")));
    expect((published.body.data as { published: Array<{ slug: string }> }).published.map((p) => p.slug)).toContain("scheduled-flow");
    const after = await call(detail.GET(req(""), ctx({ id })));
    expect((after.body.data as Record<string, unknown>).status).toBe("published");
  });

  it("样稿导入：sample-drafts.json 两篇建草稿；重复导入整篇失败不影响", async () => {
    const importRoute = await import("@/app/api/admin/cms-articles/import/route");
    const sample = JSON.parse(fs.readFileSync(path.join(process.cwd(), "database/cms/sample-drafts.json"), "utf8")) as unknown;
    const first = await call(importRoute.POST(json(sample)));
    expect(first.status).toBe(201);
    expect((first.body.data as { succeeded: number }).succeeded).toBe(2);
    expect((first.body.data as { failed_count: number }).failed_count).toBe(0);
    const second = await call(importRoute.POST(json(sample)));
    expect((second.body.data as { succeeded: number }).succeeded).toBe(0);
    expect((second.body.data as { failed_count: number }).failed_count).toBe(2);
    // 导入的文章为草稿，带 en 翻译行
    const list = await import("@/app/api/admin/cms-articles/route");
    const res = await call(list.GET(req("/api/admin/cms-articles?q=bc-game-casino-review-2026")));
    const row = res.body.data?.items?.[0] as Record<string, unknown> | undefined;
    expect(row?.status).toBe("draft");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const got = await call(detail.GET(req(""), ctx({ id: String(row?.id ?? "") })));
    const translations = (got.body.data as { translations: Array<{ locale: string }> }).translations;
    expect(translations.map((t) => t.locale)).toContain("en");
  });

  it("选题与关键词 CRUD", async () => {
    const topics = await import("@/app/api/admin/cms-topics/route");
    const topicOne = await import("@/app/api/admin/cms-topics/[id]/route");
    const created = await call(topics.POST(json({ title: "BC.GAME 评测选题", category: "casino-review", target_platform: "bc-game", keywords: "BC.GAME" })));
    expect(created.status).toBe(201);
    const topicId = String((created.body.data as Record<string, unknown>).id);
    const patched = await call(topicOne.PATCH(json({ status: "drafting" }, "PATCH"), ctx({ id: topicId })));
    expect((patched.body.data as Record<string, unknown>).status).toBe("drafting");
    const keywords = await import("@/app/api/admin/cms-keywords/route");
    const kwOne = await import("@/app/api/admin/cms-keywords/[id]/route");
    const kw = await call(keywords.POST(json({ keyword: "BC.GAME 评测", locale: "zh-CN", category: "casino-review", search_volume_note: "高" })));
    expect(kw.status).toBe(201);
    const kwDup = await call(keywords.POST(json({ keyword: "BC.GAME 评测", locale: "zh-CN", category: "casino-review" })));
    expect(kwDup.status).toBe(409);
    const kwId = String((kw.body.data as Record<string, unknown>).id);
    const deleted = await call(kwOne.DELETE(req("", { method: "DELETE" }), ctx({ id: kwId })));
    expect(deleted.status).toBe(200);
    const topicDeleted = await call(topicOne.DELETE(req("", { method: "DELETE" }), ctx({ id: topicId })));
    expect(topicDeleted.status).toBe(200);
  });

  it("统计写入与读取；公开接口只返回已发布文章，ar 请求不再回退 zh-CN（新回退链 [ar, \"en\"]，无 en 行时 fallback_locale 为 null）", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const list = await call(route.GET(req("/api/admin/cms-articles?q=review-flow-a")));
    const id = String((list.body.data?.items?.[0] as Record<string, unknown> | undefined)?.id ?? "");
    const stats = await import("@/app/api/admin/cms-articles/[id]/stats/route");
    const written = await call(stats.POST(json({ date: "2026-11-28", views: 10, clicks: 2 }), ctx({ id })));
    expect(written.status).toBe(200);
    const read = await call(stats.GET(req(""), ctx({ id })));
    expect((read.body.data as { items: Array<{ views: number }> }).items[0].views).toBe(10);
    // 公开列表：已发布的 review-flow-a 与 scheduled-flow 在列，草稿不在列
    const pub = await import("@/app/api/cms-articles/route");
    const pubList = await call(pub.GET(req("/api/cms-articles?locale=zh-CN&limit=50")));
    const slugs = ((pubList.body.data as { items: Array<{ slug: string }> }).items).map((i) => i.slug);
    expect(slugs).toContain("review-flow-a");
    expect(slugs).toContain("scheduled-flow");
    expect(slugs).not.toContain("review-flow-b");
    expect(slugs).not.toContain("no-auth-test");
    // 公开详情：ar 无翻译时按新回退链 [ar, "en"] 取行；该文只有 zh-CN 行，
    // 故无翻译行、fallback_locale 为 null（绝不回退中文）。浏览计数累加
    const pubDetail = await import("@/app/api/cms-articles/[slug]/route");
    const ar = await call(pubDetail.GET(req("/api/cms-articles/review-flow-a?locale=ar"), ctx({ slug: "review-flow-a" })));
    expect((ar.body.data as { fallback_locale: string | null }).fallback_locale).toBeNull();
    const view = await import("@/app/api/cms-articles/[slug]/view/route");
    const counted = await call(view.POST(req("", { method: "POST" }), ctx({ slug: "review-flow-a" })));
    expect(counted.status).toBe(200);
    const after = await call(pubDetail.GET(req("/api/cms-articles/review-flow-a?locale=zh-CN"), ctx({ slug: "review-flow-a" })));
    expect((after.body.data as { view_count: number }).view_count).toBeGreaterThanOrEqual(1);
  });

  it("平台收录卡片：bc-game 可取到平台数据（旧库无 is_adult 列时回退查询）", async () => {
    const store = await import("@/lib/cms-store");
    const card = await store.getCmsPlatformCard(makeD1(db), "bc-game", "zh-CN");
    expect(card).not.toBeNull();
    expect(card?.slug).toBe("bc-game");
    expect(card?.name).toBe("BC.GAME");
    expect(await store.getCmsPlatformCard(makeD1(db), "no-such-platform", "zh-CN")).toBeNull();
  });
});

describe("文章合并 migration-030（内存库实测）", () => {
  it("迁移：旧数据零丢失、新旧状态映射正确、静态种子并入草稿", () => {
    const fresh = new DatabaseSync(":memory:");
    const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
    fresh.exec(read("database/d1-schema.sql"));
    fresh.exec(read("database/cms/migration-001-articles.sql"));
    // 7 条旧表测试行（覆盖已发布/无翻译/已归档/已删除/草稿/超长标题/法律页）。
    fresh.exec(`
      INSERT INTO articles (id, slug, title, body, category, status, published_at, created_by) VALUES
        ('art-old-pub','old-pub','旧已发布公告','旧已发布正文。','announcements','published','2026-11-20T00:00:00Z','old-admin'),
        ('art-old-notr','old-notr','旧无翻译公告','旧无翻译正文。','announcements','published','2026-11-21T00:00:00Z','old-admin'),
        ('art-old-arch','old-arch','旧已归档公告','旧已归档正文。','announcements','archived','2026-11-19T00:00:00Z','old-admin'),
        ('art-old-del','old-del','旧已删除公告','旧已删除正文。','announcements','published','2026-11-18T00:00:00Z','old-admin'),
        ('art-old-draft','old-draft','旧草稿公告','旧草稿正文。','announcements','draft',NULL,'old-admin'),
        ('art-old-long','old-long','这是一个超过七十个字的旧公告标题用于验证迁移后seo_title超长清单与前台展示不受影响的情况说明请注意迁移不会截断标题超长清单须由编辑人工逐条复核处理','旧超长正文。','announcements','published','2026-11-22T00:00:00Z','old-admin'),
        ('art-old-legal','old-legal','旧法律页','旧法律页正文第一段。\n\n第二段。','legal','published','2026-11-20T00:00:00Z','old-admin');
      INSERT INTO article_translations (article_id, locale, title, body, status, reviewed) VALUES
        ('art-old-pub','en','Old Published EN','Old published body EN.','published',1),
        ('art-old-pub','zh-CN','旧已发布公告','旧已发布正文。','published',1),
        ('art-old-arch','zh-CN','旧已归档公告','旧已归档正文。','reviewed',1),
        ('art-old-del','zh-CN','旧已删除公告','旧已删除正文。','published',1),
        ('art-old-legal','en','Old Legal EN','Old legal body EN.','published',1);
      UPDATE articles SET deleted_at = '2026-11-23T00:00:00Z' WHERE id = 'art-old-del';
    `);
    fresh.exec(read("database/migration-030-articles-merge.sql"));
    const q = (sql: string) => (fresh.prepare(sql).get() as Record<string, unknown> | undefined)?.n as number;
    expect(q("SELECT COUNT(*) n FROM cms_articles")).toBe(15); // 7 旧行 + 8 静态种子
    expect(q("SELECT COUNT(*) n FROM cms_articles WHERE status = 'draft'")).toBe(9); // 1 旧草稿 + 8 种子
    expect(q("SELECT COUNT(*) n FROM cms_articles WHERE status = 'published'")).toBe(5);
    expect(q("SELECT COUNT(*) n FROM cms_articles WHERE status = 'withdrawn'")).toBe(1); // archived → withdrawn
    expect(q("SELECT COUNT(*) n FROM cms_articles WHERE deleted_at IS NOT NULL")).toBe(1);
    expect(q("SELECT COUNT(*) n FROM cms_articles WHERE category = 'announcements'")).toBe(8);
    expect(q("SELECT COUNT(*) n FROM cms_articles WHERE category = 'news'")).toBe(6);
    expect(q("SELECT COUNT(*) n FROM cms_articles WHERE category = 'legal'")).toBe(1);
    expect(q("SELECT COUNT(*) n FROM cms_article_translations")).toBe(16); // 5 旧翻译 + 3 提升 + 8 种子
    expect(q("SELECT COUNT(*) n FROM cms_article_translations WHERE status = 'published'")).toBe(6);
    expect(q("SELECT COUNT(*) n FROM cms_article_translations WHERE status = 'reviewed'")).toBe(1);
    // 已发布集合：legal 行有 en 已发布翻译行在列；无翻译的已发布行提升为 zh-CN 已发布行。
    expect(q("SELECT COUNT(*) n FROM cms_articles a JOIN cms_article_translations t ON t.article_id = a.id AND t.locale = 'en' AND t.status = 'published' WHERE a.category = 'legal'")).toBe(1);
    expect(q("SELECT COUNT(*) n FROM cms_article_translations WHERE article_id = 'art-old-notr' AND locale = 'zh-CN' AND status = 'published'")).toBe(1);
    // slug 唯一、审核人不可考（全部 NULL，不伪造）、CHECK 含 9 值。
    expect(q("SELECT COUNT(*) n FROM (SELECT slug FROM cms_articles GROUP BY slug HAVING COUNT(*) > 1)")).toBe(0);
    expect(q("SELECT COUNT(*) n FROM cms_article_translations WHERE reviewed_by IS NOT NULL")).toBe(0);
    const chk = fresh.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'cms_articles'").get() as { sql: string };
    expect(chk.sql).toContain("'announcements'");
    expect(chk.sql).toContain("'legal'");
    // 超长标题原样保留（迁移不截断；清单由上线后人工复核）。
    const longRow = fresh.prepare("SELECT seo_title FROM cms_article_translations WHERE article_id = 'art-old-long'").get() as { seo_title: string };
    expect(longRow.seo_title.length).toBeGreaterThan(70);
  });

  it("合并后 API：软删除/恢复、批量新语义、翻译完整性", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const one = await import("@/app/api/admin/cms-articles/[id]/route");
    const batch = await import("@/app/api/admin/cms-articles/batch/route");
    const trRoute = await import("@/app/api/admin/cms-articles/[id]/translations/route");
    // 软删除与恢复：默认列表不含已删除行，?deleted=1 只含已删除行；已删除行不可编辑。
    const created = await call(route.POST(json({ slug: "merge-del-test", category: "announcements" })));
    expect(created.status).toBe(201);
    const id = String((created.body.data as { id: string }).id);
    const del = await call(one.DELETE(req("", { method: "DELETE" }), ctx({ id })));
    expect(del.status).toBe(200);
    const listDefault = await call(route.GET(req("/api/admin/cms-articles?q=merge-del-test")));
    expect((listDefault.body.data?.items as Array<unknown>).length).toBe(0);
    const listDeleted = await call(route.GET(req("/api/admin/cms-articles?q=merge-del-test&deleted=1")));
    expect((listDeleted.body.data?.items as Array<Record<string, unknown>>).map((i) => i.slug)).toContain("merge-del-test");
    const editDeleted = await call(one.PATCH(json({ author: "x" }, "PATCH"), ctx({ id })));
    expect(editDeleted.status).toBe(400);
    const restore = await import("@/app/api/admin/cms-articles/[id]/restore/route");
    const restored = await call(restore.POST(req("", { method: "POST" }), ctx({ id })));
    expect(restored.status).toBe(200);
    const listBack = await call(route.GET(req("/api/admin/cms-articles?q=merge-del-test")));
    expect((listBack.body.data?.items as Array<Record<string, unknown>>).map((i) => i.slug)).toContain("merge-del-test");
    // 批量新语义：草稿批量发布失败（须先提交审核）；走通流程后批量发布成功。
    const a = await call(route.POST(json({ slug: "merge-batch-a", category: "news" })));
    const b = await call(route.POST(json({ slug: "merge-batch-b", category: "news" })));
    const idA = String((a.body.data as { id: string }).id);
    const idB = String((b.body.data as { id: string }).id);
    const badBatch = await call(batch.POST(json({ ids: [idA, idB], action: "publish" })));
    expect((badBatch.body.data as { succeeded: number }).succeeded).toBe(0);
    expect(((badBatch.body.data as { results: Array<{ error?: string }> }).results)[0].error).toContain("须先提交审核");
    await call(one.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id: idA })));
    // 正文须与已发布的 review-flow-a / scheduled-flow 主题完全不同，否则自有重复度判 high、拦截关拒绝发布。
    await call(trRoute.PUT(json({ ...VALID_TRANSLATION, body_markdown: "## 交易所安全\n\n本文介绍中心化交易所的资产托管与冷钱包管理，覆盖多签审批、提币地址白名单与风控流程。", locale: "zh-CN", status: "published" }, "PUT"), ctx({ id: idA })));
    // 发布前置条件（设计 §8.4）：先跑原创检测并通过，批量发布的拦截关才放行。
    await passOriginality(idA);
    const goodBatch = await call(batch.POST(json({ ids: [idA, idB], action: "publish" })));
    expect((goodBatch.body.data as { succeeded: number }).succeeded).toBe(1);
    expect((goodBatch.body.data as { failed: number }).failed).toBe(1);
    // 已发布文章批量转草稿失败（须先撤回）；归档成功。
    const toDraft = await call(batch.POST(json({ ids: [idA], action: "draft" })));
    expect((toDraft.body.data as { succeeded: number }).succeeded).toBe(0);
    const archived = await call(batch.POST(json({ ids: [idA], action: "archive" })));
    expect((archived.body.data as { succeeded: number }).succeeded).toBe(1);
    // 翻译 GET 返回 completeness：草稿翻译（有 h1/body、无 SEO）列为未完成并提示缺失项。
    await call(trRoute.PUT(json({ locale: "zh-CN", h1: "合并测试标题", body_markdown: "合并测试正文。", status: "draft" }, "PUT"), ctx({ id: idB })));
    const trGet = await call(trRoute.GET(req(""), ctx({ id: idB })));
    const comp = (trGet.body.data as { completeness: { incomplete: Record<string, string[]> } }).completeness;
    expect(comp.incomplete["zh-CN"]).toContain("status=published");
    expect(comp.incomplete["zh-CN"]).toContain("seo_title");
    expect(comp.incomplete["zh-CN"]).toContain("meta_description");
  });
});
