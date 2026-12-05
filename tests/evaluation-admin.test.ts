/**
 * 六维评测后台 API 实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：导入（dryRun/提交/整批拒绝/已发布整批拒绝）→ 发布/下架两态 →
 * 发布锁定（改分不生效，下架后生效）→ 权重改动重算 + 审计 → 审计列表 →
 * 无表回退（F3：未迁移的库返回 pending 空态，不 500）。
 * 模式与 tests/admin-api.test.ts 相同：直接调用路由处理器。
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

const { db, cookieJar, makeD1 } = await import("./fake-d1");
import { computeComposite } from "@/lib/evaluation";
import { listPublishedRanking, getPublishedDetail } from "@/lib/evaluation";

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown>;
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });
const count = (sql: string) => (db.prepare(sql).get() as { c: number }).c;

const IMPORT_PATH = path.resolve(process.cwd(), "../data-files/six-dim-impl-20261201/import-betting-15.json");
const importDoc = () => JSON.parse(fs.readFileSync(IMPORT_PATH, "utf8")) as Record<string, unknown>;

describe("六维评测后台 API（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-063-six-dim-evaluation-20261201.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-064-six-dim-evaluation-meta-notes-20261201.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    expect(r.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("公开排行：无数据时 pending 空态，不 500", async () => {
    const ranking = await import("@/app/api/evaluation/route");
    const r = await call(ranking.GET(req("/api/evaluation?module=betting")));
    expect(r.status).toBe(200);
    const d = r.body.data as { status: string; items: unknown[]; total: number };
    expect(d.status).toBe("pending");
    expect(d.items).toEqual([]);
    expect(d.total).toBe(0);
  });

  it("导入 dryRun：17 品牌 / 15 可发布 / 2 草稿 / 497 受限 / 25 支持，不写库", async () => {
    const imp = await import("@/app/api/admin/evaluation/import/route");
    const r = await call(imp.POST(json({ doc: importDoc(), dryRun: true })));
    expect(r.status).toBe(200);
    const d = r.body.data as { brands: number; publishEligible: number; drafts: number; restrictedRows: number; supportedRows: number };
    expect(d.brands).toBe(17);
    expect(d.publishEligible).toBe(15);
    expect(d.drafts).toBe(2);
    expect(d.restrictedRows).toBe(497);
    expect(d.supportedRows).toBe(25);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_meta")).toBe(0);
  });

  it("导入提交：17 meta 草稿 / 102 分数行 / 522 国家行；Stake 84.6 A-", async () => {
    const imp = await import("@/app/api/admin/evaluation/import/route");
    const r = await call(imp.POST(json(importDoc())));
    expect(r.status).toBe(200);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_meta")).toBe(17);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_scores")).toBe(102);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_countries")).toBe(522);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_meta WHERE status = 'draft'")).toBe(17);
    const stake = db.prepare("SELECT composite, grade FROM evaluation_meta WHERE platform_slug = 'stake'").get() as { composite: number; grade: string };
    // 导入文件已重评（license 82→77，巴西禁令）：Stake 综合分 84.6 A-，非旧 PDF 的 85.6 A。
    expect(stake.composite).toBe(84.6);
    expect(stake.grade).toBe("A-");
    const bitstarz = db.prepare("SELECT composite, grade FROM evaluation_meta WHERE platform_slug = 'bitstarz'").get() as { composite: number; grade: string };
    expect(bitstarz.composite).toBe(83.4);
    expect(bitstarz.grade).toBe("A-");
  });

  it("导入校验：综合分与维度分重算不一致 → 400，整批不写", async () => {
    const imp = await import("@/app/api/admin/evaluation/import/route");
    const bad = importDoc();
    const brands = bad.brands as Array<Record<string, unknown>>;
    brands[0].composite = 99.9;
    const r = await call(imp.POST(json(bad)));
    expect(r.status).toBe(400);
    expect(r.body.error?.message).toContain("composite");
    expect(count("SELECT COUNT(*) AS c FROM evaluation_meta")).toBe(17);
  });

  it("发布 Stake：版本 1；公开排行出现；草稿 BitStarz 详情 404", async () => {
    const publish = await import("@/app/api/admin/evaluation/brands/[slug]/publish/route");
    const r = await call(publish.POST(req("/x"), ctx({ slug: "stake" })));
    expect(r.status).toBe(200);
    expect((r.body.data as { version: number }).version).toBe(1);
    expect((r.body.data as { composite: number }).composite).toBe(84.6);
    const ranking = await import("@/app/api/evaluation/route");
    const list = await call(ranking.GET(req("/api/evaluation?module=betting")));
    const d = list.body.data as { status: string; items: Array<{ slug: string }> };
    expect(d.status).toBe("active");
    expect(d.items.map((i) => i.slug)).toEqual(["stake"]);
    const detail = await import("@/app/api/evaluation/[slug]/route");
    const okDetail = await call(detail.GET(req("/x"), ctx({ slug: "stake" })));
    expect(okDetail.status).toBe(200);
    expect((okDetail.body.data as { composite: number }).composite).toBe(84.6);
    const draftDetail = await call(detail.GET(req("/x"), ctx({ slug: "bitstarz" })));
    expect(draftDetail.status).toBe(404);
  });

  it("发布 BitStarz：未上架本站 → 400", async () => {
    const publish = await import("@/app/api/admin/evaluation/brands/[slug]/publish/route");
    const r = await call(publish.POST(req("/x"), ctx({ slug: "bitstarz" })));
    expect(r.status).toBe(400);
    expect(r.body.error?.message).toContain("尚未上架");
  });

  it("发布锁定：已发布改分不生效（返回锁定值），下架后改分生效，审计有行", async () => {
    const brandRoute = await import("@/app/api/admin/evaluation/brands/[slug]/route");
    const got = await call(brandRoute.GET(req("/api/admin/evaluation/brands/stake"), ctx({ slug: "stake" })));
    expect(got.status).toBe(200);
    const dims = (got.body.data as { dimensions: Array<{ key: string; score: number; evidence: string; source: string }> }).dimensions;
    expect(dims).toHaveLength(6);
    const changedDims: Record<string, { score: number; evidence: string; source: string }> = {};
    for (const d of dims) changedDims[d.key] = { score: d.score, evidence: d.evidence, source: d.source };
    changedDims.rewards = { ...changedDims.rewards, score: changedDims.rewards.score + 2 };
    // 已发布：PUT 返回锁定值 84.6，库中综合分不变，但分数行已更新。
    const locked = await call(brandRoute.PUT(json({ dims: changedDims }), ctx({ slug: "stake" })));
    expect(locked.status).toBe(200);
    expect((locked.body.data as { locked: boolean }).locked).toBe(true);
    expect((locked.body.data as { composite: number }).composite).toBe(84.6);
    const metaLocked = db.prepare("SELECT composite FROM evaluation_meta WHERE platform_slug = 'stake'").get() as { composite: number };
    expect(metaLocked.composite).toBe(84.6);
    const scoreRow = db.prepare("SELECT score FROM evaluation_scores WHERE platform_slug = 'stake' AND dimension_key = 'rewards'").get() as { score: number };
    expect(scoreRow.score).toBe(changedDims.rewards.score);
    // 下架后再改同一分：综合分重算生效。
    const unpublish = await import("@/app/api/admin/evaluation/brands/[slug]/unpublish/route");
    const un = await call(unpublish.POST(req("/x"), ctx({ slug: "stake" })));
    expect(un.status).toBe(200);
    const unlocked = await call(brandRoute.PUT(json({ dims: changedDims }), ctx({ slug: "stake" })));
    expect((unlocked.body.data as { locked: boolean }).locked).toBe(false);
    const expected = computeComposite(
      dims.map((d) => ({
        score: d.key === "rewards" ? changedDims.rewards.score : d.score,
        weight: { kyc: 15, license: 20, ui: 10, service: 10, games: 20, rewards: 25 }[d.key] ?? 0,
      })),
    );
    expect((unlocked.body.data as { composite: number }).composite).toBe(expected);
    const metaAfter = db.prepare("SELECT composite FROM evaluation_meta WHERE platform_slug = 'stake'").get() as { composite: number };
    expect(metaAfter.composite).toBe(expected);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_audit WHERE action = 'score_update' AND platform_slug = 'stake'")).toBeGreaterThan(0);
  });

  it("已发布品牌在导入批次内 → 整批拒绝并点名，库不变（末尾下架，权重测试需草稿）", async () => {
    const publish = await import("@/app/api/admin/evaluation/brands/[slug]/publish/route");
    const p = await call(publish.POST(req("/x"), ctx({ slug: "stake" })));
    expect(p.status).toBe(200);
    const imp = await import("@/app/api/admin/evaluation/import/route");
    const r = await call(imp.POST(json(importDoc())));
    expect(r.status).toBe(400);
    expect(r.body.error?.message).toContain("stake");
    expect(count("SELECT COUNT(*) AS c FROM evaluation_meta")).toBe(17);
    const unpublish = await import("@/app/api/admin/evaluation/brands/[slug]/unpublish/route");
    const un = await call(unpublish.POST(req("/x"), ctx({ slug: "stake" })));
    expect(un.status).toBe(200);
  });

  it("权重改动：草稿重算 + 审计行", async () => {
    const modules = await import("@/app/api/admin/evaluation/modules/route");
    const got = await call(modules.GET());
    const betting = (got.body.data as { items: Array<{ module: string; dimensions: Array<{ key: string; name: string; weight: number }> }> }).items.find((m) => m.module === "betting");
    expect(betting).toBeTruthy();
    const dims = betting!.dimensions.map((d) => ({ ...d, weight: d.key === "kyc" ? 20 : d.key === "rewards" ? 20 : d.weight }));
    expect(dims.reduce((n, d) => n + d.weight, 0)).toBe(100);
    const r = await call(modules.PUT(json({ module: "betting", dimensions: dims })));
    expect(r.status).toBe(200);
    expect((r.body.data as { recomputed: number }).recomputed).toBeGreaterThan(0);
    // Stake 此时为草稿：综合分按新权重重算。
    const stake = db.prepare("SELECT composite, grade FROM evaluation_meta WHERE platform_slug = 'stake'").get() as { composite: number; grade: string };
    const brandRoute = await import("@/app/api/admin/evaluation/brands/[slug]/route");
    const detail = await call(brandRoute.GET(req("/api/admin/evaluation/brands/stake"), ctx({ slug: "stake" })));
    const scores = (detail.body.data as { dimensions: Array<{ key: string; score: number }> }).dimensions;
    const expected = computeComposite(scores.map((s) => ({ score: s.score, weight: dims.find((d) => d.key === s.key)!.weight })));
    expect(stake.composite).toBe(expected);
    expect(count("SELECT COUNT(*) AS c FROM evaluation_audit WHERE action = 'weights_update'")).toBe(1);
    // 权重合计 ≠100 → 400。
    const bad = await call(modules.PUT(json({ module: "betting", dimensions: dims.map((d) => ({ ...d, weight: 10 })) })));
    expect(bad.status).toBe(400);
  });

  it("审计列表：最新在前，含 import/publish/weights_update", async () => {
    const auditRoute = await import("@/app/api/admin/evaluation/audit/route");
    const r = await call(auditRoute.GET(req("/api/admin/evaluation/audit?limit=100")));
    expect(r.status).toBe(200);
    const items = (r.body.data as { items: Array<{ action: string }> }).items;
    expect(items.length).toBeGreaterThan(0);
    const actions = new Set(items.map((i) => i.action));
    expect(actions.has("import")).toBe(true);
    expect(actions.has("publish")).toBe(true);
    expect(actions.has("weights_update")).toBe(true);
    const ids = items.map((i) => (i as unknown as { id: number }).id);
    expect([...ids].sort((a, b) => b - a)).toEqual(ids);
  });

  it("无表回退（F3）：未迁移的库返回空态，不抛错", async () => {
    const fresh = new DatabaseSync(":memory:");
    fresh.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));
    const d1 = makeD1(fresh);
    const ranking = await listPublishedRanking(d1 as never, "betting");
    expect(ranking).toEqual([]);
    const detail = await getPublishedDetail(d1 as never, "betting", "stake");
    expect(detail).toBeNull();
  });
});
