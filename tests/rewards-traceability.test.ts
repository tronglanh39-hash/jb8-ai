/**
 * 奖励落地 C 组（2026-11-27）实测：migration-011 可追溯性字段与五态 status、
 * 后台校验（HTTPS 来源 / YYYY-MM-DD 核验日期 / 非草稿三项齐全）、公开读取
 * 四种非草稿状态、核验日期按语言格式化。内存 D1（node:sqlite）+ migration-006
 * + migration-011；与 tests/platform-rewards.test.ts 同款鉴权 mock。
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

const { db } = await import("./fake-d1");

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as { ok: boolean; data?: Record<string, unknown> & { items?: Array<Record<string, unknown>> }; error?: { code: string; message: string } };
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

const TRACE = {
  source_url: "https://example.com/rewards/testex",
  verified_at: "2026-11-27",
  verified_by: "rewards-research-20261127",
};

let platformId = "";

describe("奖励可追溯性 migration-011（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-006-platform-rewards.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-011-rewards-traceability.sql"), "utf8"));
    // 迁移可重复执行（幂等）。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-011-rewards-traceability.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    await call(setup.GET());
    await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'CEX', '', 1, 1)").run();
    const platforms = await import("@/app/api/admin/platforms/route");
    const created = await call(platforms.POST(json({
      slug: "testex2", name: "TestEx2", category: "cex",
      official_url: "https://example.com", tagline: "Test exchange", description: "测试平台中文简介",
    })));
    expect(created.status).toBe(201);
    platformId = String((created.body.data as { id: string }).id);
  });

  it("迁移后新列存在、旧数据保留、CHECK 放宽到五态且仍拒绝非法值", async () => {
    const cols = db.prepare("PRAGMA table_info(platform_rewards)").all() as Array<{ name: string }>;
    const names = cols.map((c) => c.name);
    expect(names).toContain("source_url");
    expect(names).toContain("verified_at");
    expect(names).toContain("verified_by");
    // 五态可写入。
    for (const s of ["pending_verification", "ended", "no_activity"]) {
      db.prepare("INSERT INTO platform_rewards (id, platform_id, locale, title, body, status) VALUES (?, ?, ?, 't', 'b', ?)")
        .run(`raw-${s}`, platformId, s.slice(0, 2), s);
    }
    // 非法状态仍被 CHECK 拒绝。
    expect(() =>
      db.prepare("INSERT INTO platform_rewards (id, platform_id, locale, title, body, status) VALUES ('raw-bogus', ?, 'xx', 't', 'b', 'bogus')").run(platformId),
    ).toThrow();
    // 清理直插行（后续用 API 行）。
    db.prepare("DELETE FROM platform_rewards WHERE id LIKE 'raw-%'").run();
  });

  it("后台 upsert 校验：HTTP 来源、非法日期、非草稿缺三项均 400；草稿可缺、齐全可存", async () => {
    const rewards = await import("@/app/api/admin/platform-rewards/route");
    const post = (body: unknown) => call(rewards.POST(json(body)));
    const base = { platform_id: platformId, title: "T", body: "B", terms: "T" };
    const http = await post({ ...base, locale: "zh-CN", status: "published", source_url: "http://example.com/x", verified_at: "2026-11-27", verified_by: "test" });
    expect(http.status).toBe(400);
    expect(http.body.error?.message).toContain("HTTPS");
    const badDate = await post({ ...base, locale: "zh-CN", status: "published", source_url: TRACE.source_url, verified_at: "2026-13-40", verified_by: "test" });
    expect(badDate.status).toBe(400);
    const missing = await post({ ...base, locale: "zh-CN", status: "published", title: "T", body: "B" });
    expect(missing.status).toBe(400);
    const missingPending = await post({ ...base, locale: "en", status: "pending_verification" });
    expect(missingPending.status).toBe(400);
    const draft = await post({ ...base, locale: "zh-TW", status: "draft" });
    expect(draft.status).toBe(201);
    const pub = await post({ ...base, locale: "zh-CN", status: "published", ...TRACE });
    expect(pub.status).toBe(201);
    const pubData = pub.body.data as { source_url: string; verified_at: string; verified_by: string };
    expect(pubData.source_url).toBe(TRACE.source_url);
    expect(pubData.verified_at).toBe("2026-11-27");
    expect(pubData.verified_by).toBe(TRACE.verified_by);
    // 审计：新建（create）与 upsert 已记（含新字段前后值）。
    const audits = db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action LIKE 'platform_reward.%'").get() as { n: number };
    expect(audits.n).toBeGreaterThanOrEqual(2);
  });

  it("待核实豁免（F 组 2026-11-27 集成定夺）：pending 只须核验人，来源可空；published 缺来源允许通过（2026-12-01 放宽：非草稿只要求核验日期 + 核验人）", async () => {
    const rewards = await import("@/app/api/admin/platform-rewards/route");
    const post = (body: unknown) => call(rewards.POST(json(body)));
    const base = { platform_id: platformId, title: "T", body: "B", terms: "T" };
    // ESLive 口径：用户提供内容、官网未核实、来源留空，verified_by='用户提供'。
    // 注意：用 ar 语言，避免与本文件其他测试（fr / zh-TW 等）同平台同语言冲突。
    const pendingNoSource = await post({
      ...base,
      locale: "ar",
      status: "pending_verification",
      source_url: "",
      verified_at: "2026-11-27",
      verified_by: "用户提供",
    });
    expect(pendingNoSource.status).toBe(201);
    // 待核实连核验人都没有 → 仍 400。
    const pendingNoVerifier = await post({ ...base, locale: "th", status: "pending_verification", source_url: "", verified_at: "", verified_by: "" });
    expect(pendingNoVerifier.status).toBe(400);
    // published 缺来源 → 允许通过（2026-12-01 放宽：非草稿只要求核验日期 + 核验人，来源不再必填）。
    const pubNoSource = await post({ ...base, locale: "es", status: "published", source_url: "", verified_at: "2026-11-27", verified_by: "test" });
    expect(pubNoSource.status).toBe(201);
    // 已填来源仍须为 HTTPS：非 HTTPS 来源 → 仍 400。
    const pubHttpSource = await post({ ...base, locale: "de", status: "published", source_url: "http://example.com/x", verified_at: "2026-11-27", verified_by: "test" });
    expect(pubHttpSource.status).toBe(400);
    // 直接校验函数同款口径。
    const { validateRewardTraceability } = await import("@/lib/rewards");
    expect(validateRewardTraceability({ status: "pending_verification", source_url: "", verified_at: "2026-11-27", verified_by: "用户提供" })).toBeNull();
    expect(validateRewardTraceability({ status: "published", source_url: "", verified_at: "2026-11-27", verified_by: "test" })).toBeNull();
    expect(validateRewardTraceability({ status: "published", source_url: "http://example.com/x", verified_at: "2026-11-27", verified_by: "test" })).toContain("HTTPS");
  });

  it("公开读取返回四种非草稿状态（含来源与核验字段），草稿 404", async () => {
    const rewards = await import("@/app/api/admin/platform-rewards/route");
    const post = (body: unknown) => call(rewards.POST(json(body)));
    await post({ platform_id: platformId, locale: "en", title: "Pending", body: "Verifying", status: "pending_verification", ...TRACE });
    await post({ platform_id: platformId, locale: "ja", title: "Ended", body: "Ended", status: "ended", ...TRACE });
    await post({ platform_id: platformId, locale: "ko", title: "No activity", body: "No activity", status: "no_activity", ...TRACE });
    const pub = await import("@/app/api/platforms/[slug]/rewards/route");
    for (const [loc, status] of [["en", "pending_verification"], ["ja", "ended"], ["ko", "no_activity"]] as const) {
      const r = await call(pub.GET(req(`/api/platforms/testex2/rewards?locale=${loc}`), ctx({ slug: "testex2" })));
      expect(r.status).toBe(200);
      const d = r.body.data as { status: string; source_url: string; verified_at: string; verified_by: string };
      expect(d.status).toBe(status);
      expect(d.source_url).toBe(TRACE.source_url);
      expect(d.verified_at).toBe("2026-11-27");
      expect(d.verified_by).toBe(TRACE.verified_by);
    }
    // 只有草稿行的平台公开读 404（无英文行可回退）。
    const platforms = await import("@/app/api/admin/platforms/route");
    const created = await call(platforms.POST(json({
      slug: "testex3", name: "TestEx3", category: "cex",
      official_url: "https://example.com", tagline: "Draft only", description: "仅草稿",
    })));
    expect(created.status).toBe(201);
    const draftOnlyId = String((created.body.data as { id: string }).id);
    await call(rewards.POST(json({
      platform_id: draftOnlyId, locale: "zh-CN", title: "草稿", body: "草稿", status: "draft",
    })));
    const draft = await call(pub.GET(req("/api/platforms/testex3/rewards?locale=zh-CN"), ctx({ slug: "testex3" })));
    expect(draft.status).toBe(404);
  });

  it("PATCH 可改来源/核验/状态；改成已核实缺三项时拒绝", async () => {
    const rewards = await import("@/app/api/admin/platform-rewards/route");
    const byId = await import("@/app/api/admin/platform-rewards/[id]/route");
    const created = await call(rewards.POST(json({
      platform_id: platformId, locale: "fr", title: "T", body: "B", status: "draft",
    })));
    expect(created.status).toBe(201);
    const id = String((created.body.data as { id: string }).id);
    // 草稿改已核实但不给三项 → 400。
    const bad = await call(byId.PATCH(json({ status: "published" }, "PATCH"), ctx({ id })));
    expect(bad.status).toBe(400);
    // 补齐三项并改已结束 → 200，审计已记。
    const patched = await call(byId.PATCH(json({ status: "ended", ...TRACE }, "PATCH"), ctx({ id })));
    expect(patched.status).toBe(200);
    const d = patched.body.data as { status: string; verified_at: string };
    expect(d.status).toBe("ended");
    expect(d.verified_at).toBe("2026-11-27");
    const audits = db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'platform_reward.update'").get() as { n: number };
    expect(audits.n).toBeGreaterThanOrEqual(1);
  });

  it("核验日期按语言格式化；校验 helper 行为正确", async () => {
    const { formatVerifiedDate, isHttpsUrl, isValidVerifiedDate } = await import("@/lib/rewards");
    expect(formatVerifiedDate("2026-11-27", "zh-CN")).toContain("2026");
    expect(formatVerifiedDate("2026-11-27", "zh-CN")).toContain("11");
    expect(formatVerifiedDate("2026-11-27", "en")).toContain("2026");
    expect(formatVerifiedDate("2026-11-27", "en")).toMatch(/Nov|11/);
    expect(formatVerifiedDate(null, "en")).toBeNull();
    expect(formatVerifiedDate("2026-13-01", "en")).toBeNull();
    expect(isHttpsUrl("https://example.com/x")).toBe(true);
    expect(isHttpsUrl("http://example.com/x")).toBe(false);
    expect(isHttpsUrl("not-a-url")).toBe(false);
    expect(isValidVerifiedDate("2026-11-27")).toBe(true);
    expect(isValidVerifiedDate("2026-02-30")).toBe(false);
    expect(isValidVerifiedDate("27/11/2026")).toBe(false);
  });

  it("完整性：待核实/已结束/无公开活动计入齐全，草稿不计", async () => {
    const { platformCompleteness } = await import("@/lib/completeness");
    const { makeD1 } = await import("./fake-d1");
    const comp = await platformCompleteness(makeD1(db), platformId);
    // en/ja/ko/fr 四种公开状态行齐全；zh-TW 仅草稿 → 应出现在 incomplete。
    expect(comp.rewards.complete).toEqual(expect.arrayContaining(["en", "ja", "ko", "fr"]));
    expect(comp.rewards.incomplete["zh-TW"]).toBeDefined();
  });
});
