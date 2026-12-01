/**
 * SEO 机会推荐 + 引擎/关键词后台（Lane E）实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖 spec §8.9（Naver 韩语缺口用例：机会产出 + 大纲、采纳生成选题并回填
 * topic_id、丢弃须填理由）+ §8.2（seo 键授予：operator/editor 有、analyst 无；
 * 未登录写操作拒绝）+ engines PATCH 切换/停用与 test 端点无凭证返回
 * not_connected + 本 lane 三个页面与总览页的 import smoke。
 * 内存库先执行 database/d1-schema.sql（tests/fake-d1.ts），再执行
 * database/cms/migration-001-articles.sql 与 database/migration-061-seo-intel-free-20261130.sql；
 * 不碰线上 D1、不部署。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";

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
const q1 = <T,>(sql: string, ...args: unknown[]) =>
  db.prepare(sql).get(...(args as never[])) as T | undefined;
const login = async () => {
  const loginRoute = await import("@/app/api/admin/auth/login/route");
  await call(loginRoute.POST(json({ email: "seo@test.local", password: "Test1234" })));
};

// Naver 韩语缺口用例（spec §8.9 / 设计 §9.3）：ko 关键词 + 含韩语问题的
// 快照明细（people_also_ask）+ 一篇过时且偏薄的竞品文章。
const KO_KEYWORD = "암호화폐 카지노 추천";
const KO_QUESTION = "한국에서 암호화폐 카지노 출금은 얼마나 걸리나요?";

describe("SEO 机会推荐（Lane E）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-061-seo-intel-free-20261130.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "seo@test.local", display_name: "SEO Test", password: "Test1234" })));
    expect(r.status).toBe(201);
    await login();
    // ko 关键词 + Naver 目标行 + 最新快照 + PAA 明细。
    db.exec(`
      INSERT INTO cms_article_keywords (id, keyword, locale, category, status) VALUES
        ('kw-ko-1', '${KO_KEYWORD}', 'ko', 'casino-review', 'active');
      INSERT INTO seo_keyword_targets (id, keyword_id, keyword_text, engine, country, locale, device, depth, frequency, provider_id, enabled) VALUES
        ('tgt-ko-1', 'kw-ko-1', '${KO_KEYWORD}', 'naver', 'KR', 'ko', 'desktop', 10, 'weekly', 'naver_api_hub', 1),
        ('tgt-google-1', 'kw-ko-1', '${KO_KEYWORD}', 'google', 'global', 'ko', 'desktop', 10, 'weekly', 'brightdata', 1);
      INSERT INTO seo_snapshots (id, target_id, provider_id, engine, captured_at, status, result_count) VALUES
        ('snap-ko-1', 'tgt-ko-1', 'naver_api_hub', 'naver', '2026-12-01T00:00:00Z', 'ok', 10);
      INSERT INTO seo_snapshot_items (id, snapshot_id, position, domain, url, title, description, result_type) VALUES
        ('item-ko-1', 'snap-ko-1', 1, 'example.com', 'https://example.com/q', '${KO_QUESTION}', '', 'people_also_ask');
      INSERT INTO seo_competitor_domains (id, domain, appearances, label) VALUES
        ('dom-ko-1', 'example-competitor.com', 3, 'competitor');
      INSERT INTO seo_competitor_articles (id, domain_id, url, title, headings_json, word_count, topics_json, first_seen_keyword, fetched_at) VALUES
        ('art-ko-1', 'dom-ko-1', 'https://example-competitor.com/ko-casino', '암호화폐 카지노 가이드',
         '["암호화폐 카지노 선택 기준", "출금 속도 비교"]', 500, '["암호화폐 카지노 출금"]', '${KO_KEYWORD}', '2026-01-01T00:00:00Z');
      INSERT INTO platforms (id, slug, name, category, official_url, active) VALUES
        ('plat-test-1', 'test-casino', 'Test Casino', 'casino', 'https://example.com', 1);
    `);
  }, 60000);

  it("纯逻辑：种子词判定与机会评分公式", async () => {
    const m = await import("@/lib/seo/opportunities");
    const t = await import("@/lib/seo/types");
    // 种子词 = 短核心词；含意图词（推荐/多少/评测）与长词均为长尾词。
    expect(m.isSeedKeyword("加密赌场", "zh-CN")).toBe(true);
    expect(m.isSeedKeyword("比特币", "zh-CN")).toBe(true);
    expect(m.isSeedKeyword("币安手续费多少", "zh-CN")).toBe(false);
    expect(m.isSeedKeyword("BC.GAME 怎么样", "zh-CN")).toBe(false);
    expect(m.isSeedKeyword(KO_KEYWORD, "ko")).toBe(false);
    expect(m.isSeedKeyword("Bitcoin", "en")).toBe(true);
    expect(t.opportunityScore({ volumeScore: 40, gapScore: 30, winnabilityScore: 20, commercialScore: 10 })).toBe(100);
    expect(t.opportunityScore({ volumeScore: 25, gapScore: 5, winnabilityScore: 10, commercialScore: 5 })).toBe(45);
  });

  it("Naver 韩语缺口：analyzeGaps 产出未回答问题机会（含大纲）+ 不完整测评机会", async () => {
    const m = await import("@/lib/seo/opportunities");
    const res = await m.analyzeGaps(makeD1(db), { locale: "ko" });
    expect(res.created.length).toBeGreaterThanOrEqual(2);
    const opp = q1<{ id: string; title: string; outline_json: string; score: number; status: string; created_from: string }>(
      "SELECT * FROM seo_opportunities WHERE gap_type = 'unanswered_question' ORDER BY score DESC LIMIT 1",
    );
    expect(opp).toBeDefined();
    expect(opp!.status).toBe("new");
    expect(opp!.created_from).toBe("snapshot:snap-ko-1");
    expect(opp!.outline_json).toContain(KO_QUESTION);
    // 4 个缺口问题 ×5=20（上限 30）+ 长尾词 25 + 过时/偏薄竞品 20 + 赌场类商业 10 = 75。
    expect(opp!.score).toBe(75);
    const review = q1<{ title: string; gap_type: string; created_from: string }>(
      "SELECT * FROM seo_opportunities WHERE gap_type = 'incomplete_review' AND title LIKE '%Test Casino%'",
    );
    expect(review).toBeDefined();
    expect(review!.created_from.startsWith("platforms:")).toBe(true);
    // 二次分析幂等：同标题机会不再重复建行。
    const again = await m.analyzeGaps(makeD1(db), { locale: "ko" });
    expect(again.created).toHaveLength(0);
    expect(again.skippedExisting).toBeGreaterThanOrEqual(2);
  });

  it("机会列表 API：按评分倒序 + gap_type/status 筛选", async () => {
    const route = await import("@/app/api/admin/seo/opportunities/route");
    const all = await call(route.GET(req("/api/admin/seo/opportunities")));
    expect(all.status).toBe(200);
    expect((all.body.data?.items ?? []).length).toBeGreaterThanOrEqual(2);
    const scores = (all.body.data?.items ?? []).map((i) => Number(i.score));
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    const filtered = await call(route.GET(req("/api/admin/seo/opportunities?gap_type=incomplete_review")));
    expect(filtered.status).toBe(200);
    expect((filtered.body.data?.items ?? []).every((i) => i.gap_type === "incomplete_review")).toBe(true);
  });

  it("采纳：API 生成 cms_article_topics（status='idea'）并回填 topic_id；重复采纳拒绝", async () => {
    const route = await import("@/app/api/admin/seo/opportunities/[id]/adopt/route");
    const opp = q1<{ id: string }>("SELECT id FROM seo_opportunities WHERE gap_type = 'unanswered_question' LIMIT 1");
    const adopted = await call(route.POST(req("", { method: "POST" }), ctx({ id: opp!.id })));
    expect(adopted.status).toBe(200);
    const topicId = String((adopted.body.data as Record<string, unknown>).topic_id);
    expect(topicId).toBeTruthy();
    const topic = q1<{ status: string; title: string }>("SELECT status, title FROM cms_article_topics WHERE id = ?", topicId);
    expect(topic?.status).toBe("idea");
    expect(topic?.title).toContain(KO_KEYWORD);
    const back = q1<{ status: string; topic_id: string }>("SELECT status, topic_id FROM seo_opportunities WHERE id = ?", opp!.id);
    expect(back?.status).toBe("adopted");
    expect(back?.topic_id).toBe(topicId);
    const again = await call(route.POST(req("", { method: "POST" }), ctx({ id: opp!.id })));
    expect(again.status).toBe(400);
  });

  it("丢弃：无理由 400；有理由丢弃成功；lib 层无理由抛错", async () => {
    const m = await import("@/lib/seo/opportunities");
    await expect(m.dropOpportunity(makeD1(db), "no-such-id", "")).rejects.toThrow("丢弃须填写理由");
    const route = await import("@/app/api/admin/seo/opportunities/[id]/drop/route");
    const opp = q1<{ id: string }>("SELECT id FROM seo_opportunities WHERE gap_type = 'incomplete_review' AND status = 'new' LIMIT 1");
    const noReason = await call(route.POST(json({}), ctx({ id: opp!.id })));
    expect(noReason.status).toBe(400);
    const dropped = await call(route.POST(json({ reason: "该平台暂无 Affiliate 合作，暂缓评测" }), ctx({ id: opp!.id })));
    expect(dropped.status).toBe(200);
    expect(q1<{ status: string }>("SELECT status FROM seo_opportunities WHERE id = ?", opp!.id)?.status).toBe("dropped");
  });

  it("关键词量回填：只写定性备注，无对应行跳过，无输入行零结果", async () => {
    const m = await import("@/lib/seo/keyword-volume");
    expect(m.buildVolumeNote("1千–1万/月", "上升")).toContain("1千–1万/月");
    expect(m.buildVolumeNote("1千–1万/月", "上升")).toContain("Naver 趋势：上升");
    expect(m.buildVolumeNote("")).toBe("待实测");
    expect(await m.applyVolumeBackfill(makeD1(db), [])).toEqual({ updated: 0, skipped: [] });
    const res = await m.applyVolumeBackfill(makeD1(db), [
      { keyword: KO_KEYWORD, locale: "ko", volumeNote: "搜索量区间：1千–1万/月；Naver 趋势：上升", difficultyNote: "中" },
      { keyword: "不存在的关键词", locale: "ko", volumeNote: "高", difficultyNote: "低" },
    ]);
    expect(res.updated).toBe(1);
    expect(res.skipped).toHaveLength(1);
    expect(res.skipped[0]).toContain("不存在的关键词");
    const row = q1<{ search_volume_note: string; difficulty_note: string }>(
      "SELECT search_volume_note, difficulty_note FROM cms_article_keywords WHERE keyword = ? AND locale = ?",
      KO_KEYWORD, "ko",
    );
    expect(row?.search_volume_note).toContain("1千–1万/月");
    expect(row?.difficulty_note).toBe("中");
  });

  it("权限 §8.2：seo 键授予 operator/editor，analyst 无；未登录写操作拒绝", async () => {
    const perms = await import("@/lib/role-permissions");
    expect(perms.ROLE_PERMISSIONS.operator).toContain("seo");
    expect(perms.ROLE_PERMISSIONS.editor).toContain("seo");
    expect(perms.ROLE_PERMISSIONS.analyst).not.toContain("seo");
    expect(perms.PERMISSION_LABELS.seo).toBe("SEO 情报");
    const admin = await import("@/lib/admin");
    expect(admin.ADMIN_MENU.find((n) => n.slug === "seo")?.label).toBe("SEO 管理");
    // 未登录写操作拒绝（401）。
    const adopt = await import("@/app/api/admin/seo/opportunities/[id]/adopt/route");
    cookieJar.clear();
    const denied = await call(adopt.POST(req("", { method: "POST" }), ctx({ id: "x" })));
    expect(denied.status).toBe(401);
    expect(denied.body.ok).toBe(false);
    await login();
  });

  it("engines 总览：7 引擎 + 6 服务商；PATCH 切换/停用；付费源切换拒绝", async () => {
    const route = await import("@/app/api/admin/seo/engines/route");
    const overview = await call(route.GET());
    expect(overview.status).toBe(200);
    expect(((overview.body.data as { engines: unknown[] }).engines)).toHaveLength(7);
    expect(((overview.body.data as { providers: unknown[] }).providers)).toHaveLength(6);
    // switch：google 目标行 provider 改为 gsc。
    const switched = await call(route.PATCH(json({ provider_id: "gsc", action: "switch", engine: "google" })));
    expect(switched.status).toBe(200);
    expect(q1<{ provider_id: string }>("SELECT provider_id FROM seo_keyword_targets WHERE id = 'tgt-google-1'")?.provider_id).toBe("gsc");
    // switch 不带 engine → 400；付费源 dataforseo → 400；不存在的 provider → 404。
    expect((await call(route.PATCH(json({ provider_id: "gsc", action: "switch" })))).status).toBe(400);
    expect((await call(route.PATCH(json({ provider_id: "dataforseo", action: "switch", engine: "google" })))).status).toBe(400);
    expect((await call(route.PATCH(json({ provider_id: "no-such", action: "switch", engine: "google" })))).status).toBe(404);
    // disable：brightdata 的目标行 enabled 置 0（先把 google 行切回 brightdata）。
    await call(route.PATCH(json({ provider_id: "brightdata", action: "switch", engine: "google" })));
    const disabled = await call(route.PATCH(json({ provider_id: "brightdata", action: "disable" })));
    expect(disabled.status).toBe(200);
    expect(q1<{ enabled: number }>("SELECT enabled FROM seo_keyword_targets WHERE id = 'tgt-google-1'")?.enabled).toBe(0);
    const enabled = await call(route.PATCH(json({ provider_id: "brightdata", action: "enable" })));
    expect(enabled.status).toBe(200);
    expect(q1<{ enabled: number }>("SELECT enabled FROM seo_keyword_targets WHERE id = 'tgt-google-1'")?.enabled).toBe(1);
  });

  it("engines 连通性测试：无凭证返回 not_connected；未知引擎 404", async () => {
    const test = await import("@/app/api/admin/seo/engines/[engine]/test/route");
    const res = await call(test.POST(req("", { method: "POST" }), ctx({ engine: "naver" })));
    expect(res.status).toBe(200);
    expect((res.body.data as { status: string }).status).toBe("not_connected");
    const missing = await call(test.POST(req("", { method: "POST" }), ctx({ engine: "no-such-engine" })));
    expect(missing.status).toBe(404);
  });

  it("页面 import smoke：三个后台页 + 总览页默认导出为函数", async () => {
    const engines = await import("@/app/admin/seo/engines/page");
    const keywords = await import("@/app/admin/seo/keywords/page");
    const opps = await import("@/app/admin/seo/opportunities/page");
    const overview = await import("@/app/admin/seo/page");
    expect(typeof engines.default).toBe("function");
    expect(typeof keywords.default).toBe("function");
    expect(typeof opps.default).toBe("function");
    expect(typeof overview.default).toBe("function");
  });
});
