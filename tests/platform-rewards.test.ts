/**
 * 后台深化（2026-11-26）实测：奖励信息 / 平台翻译 / FAQ / 公告 /
 * 多语言完整性 / 文章翻译 + 公开读取的英文回退标注。
 * 内存 D1（node:sqlite）+ migration-006；与 tests/admin-api.test.ts 同款鉴权 mock。
 */
import fs from "node:fs";
import path from "node:path";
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

const { cookieJar, db } = await import("./fake-d1");

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as { ok: boolean; data?: Record<string, unknown> & { items?: Array<Record<string, unknown>> }; error?: { code: string; message: string } };
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

let platformId = "";

describe("奖励信息与平台多语言后台（migration-006，内存 D1 实测）", () => {
  beforeAll(async () => {
    // 应用 migration-006（新表 + platform_translations 链接列）+ migration-011
    // （奖励可追溯性字段 + 五态 status；路由按 011 后的表结构读写）。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-006-platform-rewards.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-011-rewards-traceability.sql"), "utf8"));
    // 文章 CMS 表（合并基线 2026-11-28：migration-001 建新表，migration-030 并入旧表与静态种子）。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-030-articles-merge.sql"), "utf8"));
    // 建号 + 登录（super_admin）。
    const setup = await import("@/app/api/admin/setup/route");
    await call(setup.GET());
    await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    // 分类行（平台创建须引用已存在的分类）。
    db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'CEX', '', 1, 1)").run();
    const platforms = await import("@/app/api/admin/platforms/route");
    const created = await call(platforms.POST(json({
      slug: "testex", name: "TestEx", category: "cex",
      official_url: "https://example.com", tagline: "Test exchange", description: "测试平台中文简介",
    })));
    expect(created.status).toBe(201);
    platformId = String((created.body.data as { id: string }).id);
  });

  it("未登录时管理接口 401", async () => {
    cookieJar.clear();
    const rewards = await import("@/app/api/admin/platform-rewards/route");
    const r = await call(rewards.GET(req("/api/admin/platform-rewards?platform_id=x")));
    expect(r.status).toBe(401);
    const login = await import("@/app/api/admin/auth/login/route");
    await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
  });

  it("平台翻译 upsert + 完整性警告（显式 ctx）", async () => {
    const tr = await import("@/app/api/admin/platforms/[id]/translations/route");
    const put = (body: unknown) =>
      call(tr.PUT(json(body, "PUT"), ctx({ id: platformId })));
    const zh = await put({
      locale: "zh-CN", name: "TestEx", tagline: "测试交易所", description: "测试平台中文简介",
      official_url: "https://example.com/zh", affiliate_url: "https://example.com/aff", status: "published",
    });
    expect(zh.status).toBe(200);
    expect((zh.body.data as { item: { official_url: string } }).item.official_url).toBe("https://example.com/zh");
    const en = await put({ locale: "en", name: "TestEx", tagline: "Test exchange", description: "Test platform description", status: "published" });
    expect(en.status).toBe(200);
    const bad = await put({ locale: "xx", name: "x" });
    expect(bad.status).toBe(400);
    const got = await call(tr.GET(req(""), ctx({ id: platformId })));
    expect(got.status).toBe(200);
    expect((got.body.data as { items: unknown[] }).items).toHaveLength(2);
    const comp = (got.body.data as { completeness: { translations: { missing: string[] }; warnings: string[] } }).completeness;
    expect(comp.translations.missing).toEqual(["ja", "ko", "zh-TW", "th", "es", "fr", "ar", "ru"]);
    expect(comp.warnings.some((w) => w.includes("平台翻译") && w.includes("ko"))).toBe(true);
    // 持久化：直接查 D1。
    const row = db.prepare("SELECT description, affiliate_url FROM platform_translations WHERE platform_id = ? AND locale = 'zh-CN'").get(platformId) as { description: string; affiliate_url: string };
    expect(row.description).toBe("测试平台中文简介");
    expect(row.affiliate_url).toBe("https://example.com/aff");
  });

  it("奖励：未填 disclaimer 按语言回填默认文案；公开读取缺语言只回退英文并标注", async () => {
    const rewards = await import("@/app/api/admin/platform-rewards/route");
    const created = await call(rewards.POST(json({
      platform_id: platformId, locale: "zh-CN", title: "新用户奖励", body: "首存送 100 USDT",
      terms: "需完成 KYC", cta_label: "立即领取", badge: "限时", status: "published",
      source_url: "https://example.com/rewards/testex", verified_at: "2026-11-27", verified_by: "test",
    })));
    expect(created.status).toBe(201);
    const data = created.body.data as { disclaimer: string };
    expect(data.disclaimer).toBe("具体优惠信息以官方网站为准。");
    await call(rewards.POST(json({
      platform_id: platformId, locale: "en", title: "New user bonus", body: "Get 100 USDT on first deposit",
      terms: "KYC required", cta_label: "Claim now", badge: "Limited", disclaimer: "Custom EN disclaimer.", status: "published",
      source_url: "https://example.com/rewards/testex", verified_at: "2026-11-27", verified_by: "test",
    })));
    // 公开读取：ja 无行 → 先回退中文行（fallback_zh），不再直接回退英文。
    const pub = await import("@/app/api/platforms/[slug]/rewards/route");
    const ja = await call(pub.GET(req("/api/platforms/testex/rewards?locale=ja"), ctx({ slug: "testex" })));
    expect(ja.status).toBe(200);
    const jaData = ja.body.data as { locale: string; title: string; translation_status: string; fallback_locale: string; machine_translated: boolean };
    expect(jaData.locale).toBe("zh-CN");
    expect(jaData.title).toBe("新用户奖励");
    expect(jaData.translation_status).toBe("fallback_zh");
    expect(jaData.fallback_locale).toBe("zh-CN");
    expect(jaData.machine_translated).toBe(true);
    const zh = await call(pub.GET(req("/api/platforms/testex/rewards?locale=zh-CN"), ctx({ slug: "testex" })));
    const zhData = zh.body.data as { translation_status: string; machine_translated: boolean };
    expect(zhData.translation_status).toBe("native");
    expect(zhData.machine_translated).toBe(false);
    // 无奖励的平台公开读 404（不编造）。
    const none = await call(pub.GET(req("/api/platforms/nope/rewards?locale=en"), ctx({ slug: "nope" })));
    expect(none.status).toBe(404);
    // 审计：奖励创建已记。
    const audits = db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action LIKE 'platform_reward.%'").get() as { n: number };
    expect(audits.n).toBeGreaterThanOrEqual(2);
  });

  it("FAQ 与公告：CRUD + 公开读取英文回退", async () => {
    const faqs = await import("@/app/api/admin/platforms/[id]/faqs/route");
    const faqIdRoute = await import("@/app/api/admin/platforms/[id]/faqs/[faqId]/route");
    const created = await call(faqs.POST(json({
      locale: "en", question: "What is TestEx?", answer: "A test exchange.", status: "published",
    }), ctx({ id: platformId })));
    expect(created.status).toBe(201);
    const faqId = String((created.body.data as { id: string }).id);
    const patched = await call(faqIdRoute.PATCH(json({ answer: "A test exchange (updated)." }, "PATCH"), ctx({ id: platformId, faqId })));
    expect(patched.status).toBe(200);
    const pubFaqs = await import("@/app/api/platforms/[slug]/faqs/route");
    const ja = await call(pubFaqs.GET(req("/api/platforms/testex/faqs?locale=ja"), ctx({ slug: "testex" })));
    const jaData = ja.body.data as { items: Array<{ question: string; machine_translated: boolean }>; translation_status: string };
    expect(jaData.translation_status).toBe("fallback_en");
    expect(jaData.items[0].question).toBe("What is TestEx?");
    expect(jaData.items[0].machine_translated).toBe(true);
    const deleted = await call(faqIdRoute.DELETE(req("", { method: "DELETE" }), ctx({ id: platformId, faqId })));
    expect(deleted.status).toBe(200);

    const anns = await import("@/app/api/admin/platforms/[id]/announcements/route");
    const annCreated = await call(anns.POST(json({
      locale: "en", title: "Maintenance", body: "Scheduled maintenance.", status: "published",
    }), ctx({ id: platformId })));
    expect(annCreated.status).toBe(201);
    expect((annCreated.body.data as { published_at: string | null }).published_at).toBeTruthy();
    const pubAnns = await import("@/app/api/platforms/[slug]/announcements/route");
    const annJa = await call(pubAnns.GET(req("/api/platforms/testex/announcements?locale=fr"), ctx({ slug: "testex" })));
    const annData = annJa.body.data as { items: Array<{ title: string }>; translation_status: string };
    expect(annData.translation_status).toBe("fallback_en");
    expect(annData.items[0].title).toBe("Maintenance");
  });

  it("完整性接口：四组缺失清单齐全；文章翻译 upsert 可写", async () => {
    const comp = await import("@/app/api/admin/platforms/[id]/completeness/route");
    const r = await call(comp.GET(req(""), ctx({ id: platformId })));
    expect(r.status).toBe(200);
    const d = r.body.data as { allComplete: boolean; warnings: string[]; rewards: { missing: string[] } };
    expect(d.allComplete).toBe(false);
    expect(d.rewards.missing).toEqual(["ja", "ko", "zh-TW", "th", "es", "fr", "ar", "ru"]);
    expect(d.warnings.length).toBeGreaterThan(0);

    const articles = await import("@/app/api/admin/cms-articles/route");
    const art = await call(articles.POST(json({ slug: "test-notice", category: "announcements" })));
    expect(art.status).toBe(201);
    const artId = String((art.body.data as { id: string }).id);
    const artTr = await import("@/app/api/admin/cms-articles/[id]/translations/route");
    const saved = await call(artTr.PUT(json({
      locale: "en", seo_title: "Test notice", meta_description: "Body.",
      h1: "Test notice", body_markdown: "Body", keywords: ["test"], status: "published",
    }, "PUT"), ctx({ id: artId })));
    expect(saved.status).toBe(200);
    const row = db.prepare("SELECT h1 FROM cms_article_translations WHERE article_id = ? AND locale = 'en'").get(artId) as { h1: string };
    expect(row.h1).toBe("Test notice");
  });
});
