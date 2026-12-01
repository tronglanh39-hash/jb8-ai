/**
 * SEO 情报 Lane A 实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：目标矩阵 210 词 → 600 行（逐语言核对）、yahoo_jp 行 enabled=0+注记、
 * Naver 行注记、重复生成 0 新增、删关键词联动停用、目标行 PATCH/DELETE、
 * 权限（operator/editor 有 seo 权可写、analyst 无、未登录写操作拒绝）、
 * 护栏（额度 80% 告警、100% 停非核心、连续失败 3 次自动停用、超额度不自动转付费）。
 * 内存库先执行 database/d1-schema.sql（tests/fake-d1.ts），再执行
 * database/cms/migration-001-articles.sql 与 database/migration-061-seo-intel-free-20261130.sql；
 * 不碰线上 D1、不部署。
 *
 * 注意：operator/editor 的 seo 权限由 Step 8 lane 在 lib/role-permissions.ts
 * 落地；若该 lane 尚未落地，对应的正向写测试自动跳过（skipIf），待其
 * 落地后自动恢复执行；analyst 无 seo 权与未登录拒绝的断言不受影响。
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
import { ROLE_PERMISSIONS, type AdminRole } from "@/lib/role-permissions";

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

const hasSeo = (role: AdminRole): boolean =>
  (ROLE_PERMISSIONS[role] ?? []).includes("*") || (ROLE_PERMISSIONS[role] ?? []).includes("seo");

const LOCALES_210 = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "es"] as const;

const loginAs = async (email: string, password: string) => {
  const login = await import("@/app/api/admin/auth/login/route");
  const r = await call(login.POST(json({ email, password })));
  expect(r.status).toBe(200);
};

describe("SEO 目标矩阵（Lane A）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-061-seo-intel-free-20261130.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "seo@test.local", display_name: "SEO Test", password: "Test1234" })));
    expect(r.status).toBe(201);
    await loginAs("seo@test.local", "Test1234");
    // 210 词：7 语言组 × 30（fr/th/ru 词库未建，本轮为 0 行）。
    const insert = db.prepare(
      "INSERT INTO cms_article_keywords (id, keyword, locale, category, status) VALUES (?, ?, ?, 'news', 'active')",
    );
    for (const locale of LOCALES_210) {
      for (let i = 1; i <= 30; i += 1) {
        insert.run(`kw-${locale}-${i}`, `测试关键词 ${locale} ${i}`, locale);
      }
    }
    // 其余角色账号（权限用例）。
    const users = await import("@/app/api/admin/users/route");
    for (const [email, role] of [
      ["seo-op@test.local", "operator"],
      ["seo-ed@test.local", "editor"],
      ["seo-an@test.local", "analyst"],
    ] as const) {
      const created = await call(
        users.POST(json({ email, display_name: role, password: "Test1234", role })),
      );
      expect(created.status).toBe(201);
    }
  }, 60000);

  it("纯函数：未知语言无目标行；ja 含 yahoo_jp 停用行；fr/th/ru 各 2 行", async () => {
    const m = await import("@/lib/seo/targets");
    expect(m.buildTargetRows({ id: "k1", keyword: "词", locale: "xx" })).toEqual([]);
    const ja = m.buildTargetRows({ id: "k1", keyword: "词", locale: "ja" });
    expect(ja).toHaveLength(3);
    const yjp = ja.find((r) => r.engine === "yahoo_jp");
    expect(yjp?.enabled).toBe(0);
    expect(yjp?.engine_support_note).toBe("未接入");
    expect(m.buildTargetRows({ id: "k1", keyword: "词", locale: "fr" })).toHaveLength(2);
    expect(m.buildTargetRows({ id: "k1", keyword: "词", locale: "th" })).toHaveLength(2);
    expect(m.buildTargetRows({ id: "k1", keyword: "词", locale: "ru" })).toHaveLength(2);
    const ko = m.buildTargetRows({ id: "k1", keyword: "词", locale: "ko" });
    const naver = ko.find((r) => r.engine === "naver");
    expect(naver?.provider_id).toBe("naver_api_hub");
    expect(naver?.engine_support_note).toBe("Naver 无设备维度");
    expect(ko.find((r) => r.engine === "google")?.provider_id).toBe("brightdata");
    expect(ja[0].depth).toBe(10);
    expect(ja[0].frequency).toBe("weekly");
    expect(ja[0].device).toBe("desktop");
  });

  it("矩阵：210 词 → 600 行，逐语言核对", async () => {
    const route = await import("@/app/api/admin/seo/keyword-targets/route");
    const gen = await call(route.POST(json({})));
    expect(gen.status).toBe(200);
    expect((gen.body.data as { created: number; skipped: number }).created).toBe(600);
    expect((gen.body.data as { created: number; skipped: number }).skipped).toBe(0);
    const expected: Record<string, number> = {
      "zh-CN": 90,
      "zh-TW": 90,
      en: 120,
      ko: 90,
      ja: 90,
      ar: 60,
      es: 60,
      fr: 0,
      th: 0,
      ru: 0,
    };
    for (const [locale, n] of Object.entries(expected)) {
      const res = await call(route.GET(req(`/api/admin/seo/keyword-targets?locale=${locale}&limit=1`)));
      expect(res.status).toBe(200);
      expect(res.body.data?.total).toBe(n);
    }
    const all = await call(route.GET(req("/api/admin/seo/keyword-targets?limit=1")));
    expect(all.body.data?.total).toBe(600);
  }, 30000);

  it("矩阵细节：yahoo_jp 行 30 行 enabled=0+注记；Naver 行 30 行注记+naver_api_hub", async () => {
    const route = await import("@/app/api/admin/seo/keyword-targets/route");
    const yjp = await call(route.GET(req("/api/admin/seo/keyword-targets?engine=yahoo_jp&limit=100")));
    expect(yjp.body.data?.total).toBe(30);
    for (const row of yjp.body.data?.items ?? []) {
      expect(row.enabled).toBe(0);
      expect(row.engine_support_note).toBe("未接入");
      expect(row.locale).toBe("ja");
    }
    const naver = await call(route.GET(req("/api/admin/seo/keyword-targets?engine=naver&limit=100")));
    expect(naver.body.data?.total).toBe(30);
    for (const row of naver.body.data?.items ?? []) {
      expect(row.engine_support_note).toBe("Naver 无设备维度");
      expect(row.provider_id).toBe("naver_api_hub");
      expect(row.locale).toBe("ko");
    }
    // 抽查一行默认值：depth 10、weekly、desktop、brightdata、keyword_text 冗余原文。
    const one = await call(route.GET(req("/api/admin/seo/keyword-targets?engine=google&locale=en&limit=1")));
    const row = one.body.data?.items?.[0] as Record<string, unknown> | undefined;
    expect(row?.depth).toBe(10);
    expect(row?.frequency).toBe("weekly");
    expect(row?.device).toBe("desktop");
    expect(row?.provider_id).toBe("brightdata");
    expect(row?.keyword_text).toBe("测试关键词 en 1");
    expect(row?.country).toBe("global");
  });

  it("GET 筛选：enabled=0 仅 30 行（yahoo_jp）；keyword 文本筛选命中", async () => {
    const route = await import("@/app/api/admin/seo/keyword-targets/route");
    const disabled = await call(route.GET(req("/api/admin/seo/keyword-targets?enabled=0&limit=1")));
    expect(disabled.body.data?.total).toBe(30);
    const byKeyword = await call(route.GET(req("/api/admin/seo/keyword-targets?keyword=ko%2030&limit=100")));
    expect(byKeyword.body.data?.total).toBe(3);
  });

  it("重复生成 0 新增：全量再跑一次 created=0、skipped=600", async () => {
    const route = await import("@/app/api/admin/seo/keyword-targets/route");
    const again = await call(route.POST(json({})));
    expect(again.status).toBe(200);
    expect((again.body.data as { created: number; skipped: number }).created).toBe(0);
    expect((again.body.data as { created: number; skipped: number }).skipped).toBe(600);
  });

  it("单个关键词生成：新词 3 行；重复 0 新增；不存在 404；非 active 400", async () => {
    const route = await import("@/app/api/admin/seo/keyword-targets/route");
    db.prepare("INSERT INTO cms_article_keywords (id, keyword, locale, category, status) VALUES (?, ?, ?, 'news', 'active')").run(
      "kw-single-1",
      "单个生成测试词",
      "zh-CN",
    );
    const first = await call(route.POST(json({ keyword_id: "kw-single-1" })));
    expect(first.status).toBe(200);
    expect((first.body.data as { created: number }).created).toBe(3);
    const second = await call(route.POST(json({ keyword_id: "kw-single-1" })));
    expect((second.body.data as { created: number; skipped: number }).created).toBe(0);
    expect((second.body.data as { created: number; skipped: number }).skipped).toBe(3);
    const missing = await call(route.POST(json({ keyword_id: "kw-no-such" })));
    expect(missing.status).toBe(404);
    db.prepare("INSERT INTO cms_article_keywords (id, keyword, locale, category, status) VALUES (?, ?, ?, 'news', 'paused')").run(
      "kw-paused-1",
      "暂停词",
      "zh-CN",
    );
    const paused = await call(route.POST(json({ keyword_id: "kw-paused-1" })));
    expect(paused.status).toBe(400);
  });

  it("删关键词联动停用：目标行 enabled=0，不硬删", async () => {
    const m = await import("@/lib/seo/targets");
    const d1 = makeD1(db);
    const before = await d1
      .prepare("SELECT COUNT(*) AS n FROM seo_keyword_targets WHERE keyword_id = ? AND enabled = 1")
      .bind("kw-single-1")
      .first<{ n: number }>();
    expect(before?.n).toBe(3);
    const res = await m.disableTargetsForKeyword(d1, "kw-single-1");
    expect(res.disabled).toBe(3);
    const after = await d1
      .prepare("SELECT COUNT(*) AS n FROM seo_keyword_targets WHERE keyword_id = ? AND enabled = 1")
      .bind("kw-single-1")
      .first<{ n: number }>();
    expect(after?.n).toBe(0);
    const kept = await d1
      .prepare("SELECT COUNT(*) AS n FROM seo_keyword_targets WHERE keyword_id = ?")
      .bind("kw-single-1")
      .first<{ n: number }>();
    expect(kept?.n).toBe(3);
  });

  it("PATCH/DELETE：停用与改 depth 生效；非法值 400；不存在 404；硬删后不再可见", async () => {
    const route = await import("@/app/api/admin/seo/keyword-targets/route");
    const one = await import("@/app/api/admin/seo/keyword-targets/[id]/route");
    const list = await call(route.GET(req("/api/admin/seo/keyword-targets?engine=google&locale=zh-CN&enabled=1&limit=1")));
    const id = String((list.body.data?.items?.[0] as Record<string, unknown> | undefined)?.id ?? "");
    expect(id).toBeTruthy();
    const patched = await call(one.PATCH(json({ enabled: false, depth: 20 }, "PATCH"), ctx({ id })));
    expect(patched.status).toBe(200);
    expect((patched.body.data as Record<string, unknown>).enabled).toBe(0);
    expect((patched.body.data as Record<string, unknown>).depth).toBe(20);
    const badFreq = await call(one.PATCH(json({ frequency: "hourly" }, "PATCH"), ctx({ id })));
    expect(badFreq.status).toBe(400);
    const badDepth = await call(one.PATCH(json({ depth: 30 }, "PATCH"), ctx({ id })));
    expect(badDepth.status).toBe(400);
    const badProvider = await call(one.PATCH(json({ provider_id: "no-such-provider" }, "PATCH"), ctx({ id })));
    expect(badProvider.status).toBe(400);
    const missing = await call(one.PATCH(json({ enabled: true }, "PATCH"), ctx({ id: "seotgt-no-such" })));
    expect(missing.status).toBe(404);
    const deleted = await call(one.DELETE(req("", { method: "DELETE" }), ctx({ id })));
    expect(deleted.status).toBe(200);
    const gone = await call(one.DELETE(req("", { method: "DELETE" }), ctx({ id })));
    expect(gone.status).toBe(404);
    const d1 = makeD1(db);
    const count = await d1
      .prepare("SELECT COUNT(*) AS n FROM seo_keyword_targets WHERE id = ?")
      .bind(id)
      .first<{ n: number }>();
    expect(count?.n).toBe(0);
  });

  it("权限：未登录写操作拒绝（401）；analyst 写操作拒绝（403）", async () => {
    const route = await import("@/app/api/admin/seo/keyword-targets/route");
    cookieJar.clear();
    const denied = await call(route.POST(json({})));
    expect(denied.status).toBe(401);
    expect(denied.body.ok).toBe(false);
    await loginAs("seo-an@test.local", "Test1234");
    const analystDenied = await call(route.POST(json({})));
    expect(analystDenied.status).toBe(403);
    expect(analystDenied.body.ok).toBe(false);
    // analyst 权限表本身也不含 seo（Step 8 lane 不授 analyst）。
    expect(hasSeo("analyst")).toBe(false);
    await loginAs("seo@test.local", "Test1234");
  }, 30000);

  it.skipIf(!hasSeo("operator"))("权限：operator 有 seo 权可写", async () => {
    const route = await import("@/app/api/admin/seo/keyword-targets/route");
    await loginAs("seo-op@test.local", "Test1234");
    const res = await call(route.POST(json({})));
    expect(res.status).toBe(200);
    await loginAs("seo@test.local", "Test1234");
  }, 30000);

  it.skipIf(!hasSeo("editor"))("权限：editor 有 seo 权可写", async () => {
    const route = await import("@/app/api/admin/seo/keyword-targets/route");
    await loginAs("seo-ed@test.local", "Test1234");
    const res = await call(route.POST(json({})));
    expect(res.status).toBe(200);
    await loginAs("seo@test.local", "Test1234");
  }, 30000);
});

describe("SEO 服务商记账与护栏（Lane A）", () => {
  it("recordCall：日汇总按 (provider_id, date) 累加，成本日汇总 2 位小数；单次 6 位小数不丢", async () => {
    const m = await import("@/lib/seo/providers");
    const d1 = makeD1(db);
    const one = await m.recordCall(d1, { providerId: "gsc", calls: 3, costUsd: 0.1, providerRef: "ref-1", ok: true });
    expect(one.costUsd).toBe(0.1);
    expect(one.failCount).toBe(0);
    const tiny = await m.recordCall(d1, { providerId: "gsc", calls: 1, costUsd: 0.0006, providerRef: "ref-2", ok: true });
    expect(tiny.costUsd).toBe(0.0006);
    await m.recordCall(d1, { providerId: "gsc", calls: 2, costUsd: 0.2, providerRef: "ref-3", ok: true });
    const usage = await d1
      .prepare("SELECT calls, cost_usd FROM seo_provider_usage WHERE provider_id = 'gsc'")
      .first<{ calls: number; cost_usd: number }>();
    expect(usage?.calls).toBe(6);
    expect(usage?.cost_usd).toBeCloseTo(0.3, 10);
  });

  it("护栏：额度 80% 告警、100% 停非核心；超额度不自动转付费、不改服务商状态", async () => {
    const m = await import("@/lib/seo/providers");
    const d1 = makeD1(db);
    // brightdata 月免费额度 5000：先到 4000（80%）。
    await m.recordCall(d1, { providerId: "brightdata", calls: 4000, costUsd: 0, providerRef: "", ok: true });
    const at80 = await m.getQuotaState(d1, "brightdata");
    expect(at80).not.toBeNull();
    expect(at80?.used).toBe(4000);
    expect(at80?.quota).toBe(5000);
    expect(at80?.ratio).toBeCloseTo(0.8, 10);
    expect(at80?.warn).toBe(true);
    expect(at80?.stop).toBe(false);
    // 再到 5000（100%）：停非核心，但记账本身不抛错、不自动切服务商。
    await m.recordCall(d1, { providerId: "brightdata", calls: 1000, costUsd: 0, providerRef: "", ok: true });
    const at100 = await m.getQuotaState(d1, "brightdata");
    expect(at100?.used).toBe(5000);
    expect(at100?.ratio).toBeCloseTo(1, 10);
    expect(at100?.warn).toBe(true);
    expect(at100?.stop).toBe(true);
    const after = await m.recordCall(d1, { providerId: "brightdata", calls: 1, costUsd: 0, providerRef: "", ok: true });
    expect(after.status).toBe("not_connected");
    const provider = await m.getProvider(d1, "brightdata");
    expect(provider?.status).toBe("not_connected");
    // 目标行仍指向 brightdata，未被自动改到别的服务商（本用例自备一行，不依赖矩阵用例）。
    db.prepare(
      "INSERT INTO seo_keyword_targets (id, keyword_id, keyword_text, engine, country, locale, device, depth, frequency, provider_id, enabled) VALUES ('seotgt-guard-1', 'kw-guard-1', '护栏测试词', 'google', 'global', 'en', 'desktop', 10, 'weekly', 'brightdata', 1)",
    ).run();
    const target = await d1
      .prepare("SELECT provider_id FROM seo_keyword_targets WHERE id = 'seotgt-guard-1'")
      .first<{ provider_id: string }>();
    expect(target?.provider_id).toBe("brightdata");
  });

  it("护栏：连续失败 3 次自动停用；成功清 fail_count、写 last_success_at，状态须人工恢复", async () => {
    const m = await import("@/lib/seo/providers");
    const d1 = makeD1(db);
    const f1 = await m.recordCall(d1, { providerId: "serpapi", calls: 1, costUsd: 0, providerRef: "", ok: false, error: "timeout" });
    expect(f1.failCount).toBe(1);
    expect(f1.status).toBe("not_connected");
    await m.recordCall(d1, { providerId: "serpapi", calls: 1, costUsd: 0, providerRef: "", ok: false, error: "timeout" });
    const f3 = await m.recordCall(d1, { providerId: "serpapi", calls: 1, costUsd: 0, providerRef: "", ok: false, error: "timeout" });
    expect(f3.failCount).toBe(3);
    expect(f3.status).toBe("failed");
    const row = await m.getProvider(d1, "serpapi");
    expect(row?.fail_count).toBe(3);
    expect(row?.status).toBe("failed");
    expect(row?.last_error).toBe("timeout");
    const okAfter = await m.recordCall(d1, { providerId: "serpapi", calls: 1, costUsd: 0, providerRef: "ref-ok", ok: true });
    expect(okAfter.failCount).toBe(0);
    const rowAfter = await m.getProvider(d1, "serpapi");
    expect(rowAfter?.fail_count).toBe(0);
    expect(rowAfter?.last_success_at).toBeTruthy();
    expect(rowAfter?.status).toBe("failed");
  });

  it("getQuotaState/getProvider：不存在返回 null；quota 为 0 的服务商不限额", async () => {
    const m = await import("@/lib/seo/providers");
    const d1 = makeD1(db);
    expect(await m.getProvider(d1, "no-such")).toBeNull();
    expect(await m.getQuotaState(d1, "no-such")).toBeNull();
    const gsc = await m.getQuotaState(d1, "gsc");
    expect(gsc?.quota).toBe(0);
    expect(gsc?.warn).toBe(false);
    expect(gsc?.stop).toBe(false);
    expect((await m.listProviders(d1)).map((p) => p.id)).toEqual([
      "bing_webmaster",
      "brightdata",
      "dataforseo",
      "gsc",
      "naver_api_hub",
      "serpapi",
    ]);
  });
});
