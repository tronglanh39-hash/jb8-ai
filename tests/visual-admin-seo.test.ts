/**
 * visual-admin-seo 集成实测（2026-12-06）。
 * 覆盖：lib/admin-config-schema.ts（发布门禁、字段 diff、Zod Schema）、
 * lib/page-jsonld.ts platformFaqJsonLd、lib/edge-snapshot.ts rebuildEdgeSnapshot
 *（内存 D1 替身 + 桩 KV，不碰线上 D1、不部署）。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

import { db, makeD1 } from "./fake-d1";
import {
  AdCampaignConfigSchema,
  EvaluationModuleConfigSchema,
  PageLayoutConfigSchema,
  computeFieldDiff,
  validatePublishGate,
} from "@/lib/admin-config-schema";
import { platformFaqJsonLd } from "@/lib/page-jsonld";
import { getEdgeEnv, rebuildEdgeSnapshot, type KvLike } from "@/lib/edge-snapshot";

describe("validatePublishGate", () => {
  it("非中/日语种含中文字符时拦截", () => {
    const r = validatePublishGate({ locale: "en", texts: { title: "最高 5,100 USDT" } });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain("中文残留拦截");
  });
  it("zh-CN 与 ja 含中文不拦截", () => {
    expect(validatePublishGate({ locale: "zh-CN", texts: { title: "最高 5,100 USDT" } }).ok).toBe(true);
    expect(validatePublishGate({ locale: "ja", texts: { title: "最高 5,100 USDT" } }).ok).toBe(true);
  });
  it("含 workers.dev 的链接拦截", () => {
    const r = validatePublishGate({ locale: "en", texts: {}, urls: ["https://jb8-ai.tronglanh39.workers.dev/en/apps"] });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain("测试域名拦截");
  });
});

describe("computeFieldDiff", () => {
  it("只列出变化的键", () => {
    const d = computeFieldDiff({ a: 1, b: "x" }, { a: 2, b: "x", c: true });
    expect(Object.keys(d).sort()).toEqual(["a", "c"]);
    expect(d.a).toEqual({ before: 1, after: 2 });
  });
});

describe("PageLayoutConfigSchema", () => {
  const base = {
    page: "home",
    version: 1,
    blocks: [{ id: "hero", type: "hero_galactic", sortOrder: 0, props: {} }],
  };
  it("合法排布通过", () => {
    expect(PageLayoutConfigSchema.safeParse(base).success).toBe(true);
  });
  it("空 blocks 拒绝", () => {
    expect(PageLayoutConfigSchema.safeParse({ ...base, blocks: [] }).success).toBe(false);
  });
  it("不存在的 news 页拒绝", () => {
    expect(PageLayoutConfigSchema.safeParse({ ...base, page: "news" }).success).toBe(false);
  });
});

describe("EvaluationModuleConfigSchema", () => {
  const dims = (weights: number[]) =>
    weights.map((w, i) => ({ key: `d${i}`, name: `维度${i}`, weight: w }));
  it("六维权重和为 100 通过", () => {
    const r = EvaluationModuleConfigSchema.safeParse({ module: "cex", name: "CEX", dimensions: dims([20, 20, 20, 15, 15, 10]), reason: "权重调整" });
    expect(r.success).toBe(true);
  });
  it("权重和不为 100 拒绝", () => {
    const r = EvaluationModuleConfigSchema.safeParse({ module: "cex", name: "CEX", dimensions: dims([20, 20, 20, 15, 15, 9]), reason: "权重调整" });
    expect(r.success).toBe(false);
  });
});

describe("AdCampaignConfigSchema", () => {
  it("结束时间不晚于开始时间拒绝", () => {
    const r = AdCampaignConfigSchema.safeParse({
      id: "c1", name: "x", slotId: "s1", creativeId: "cr1", status: "draft",
      billingModel: "cpt", unitPriceUsd: 0, startsAt: "2026-12-06T00:00:00.000Z", endsAt: "2026-12-06T00:00:00.000Z",
    });
    expect(r.success).toBe(false);
  });
});

describe("platformFaqJsonLd", () => {
  it("空 FAQ 返回 null", () => {
    expect(platformFaqJsonLd([])).toBeNull();
  });
  it("输出 FAQPage 且只含问答", () => {
    const out = platformFaqJsonLd([{ question: "Q1", answer: "A1" }]);
    expect(out?.["@type"]).toBe("FAQPage");
    const main = out?.mainEntity as Array<Record<string, unknown>>;
    expect(main).toHaveLength(1);
    expect(main[0].name).toBe("Q1");
  });
  it("超过 10 条截断", () => {
    const faqs = Array.from({ length: 12 }, (_, i) => ({ question: `Q${i}`, answer: `A${i}` }));
    const out = platformFaqJsonLd(faqs);
    expect((out?.mainEntity as unknown[]).length).toBe(10);
  });
});

describe("rebuildEdgeSnapshot", () => {
  const puts: Array<{ key: string; value: string }> = [];
  const kv: KvLike = {
    get: async () => null,
    put: async (key, value) => {
      puts.push({ key, value });
    },
  };

  beforeAll(() => {
    db.exec(`CREATE TABLE IF NOT EXISTS nav_items (id TEXT PRIMARY KEY, labels TEXT NOT NULL DEFAULT '{}', href TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, visible INTEGER NOT NULL DEFAULT 1, devices TEXT NOT NULL DEFAULT 'all', auth_state TEXT NOT NULL DEFAULT 'all', updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
    // 注意：rebuildEdgeSnapshot 读 published_json，要求迁移 095 已应用（部署顺序：先应用迁移再部署代码，见 lib/d1.ts）。
    // 此处按 095 后的 schema 建表；published_json 为 NULL 的行不进 layouts。
    db.exec(`CREATE TABLE IF NOT EXISTS page_layouts (page TEXT PRIMARY KEY, modules TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL DEFAULT 'published', updated_at TEXT NOT NULL DEFAULT (datetime('now')), draft_json TEXT, published_json TEXT, version INTEGER NOT NULL DEFAULT 1, updated_by TEXT, published_by TEXT, published_at TEXT)`);
    db.exec(`CREATE TABLE IF NOT EXISTS site_texts (id TEXT PRIMARY KEY, page TEXT NOT NULL, key TEXT NOT NULL, locale TEXT NOT NULL, value TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'published', updated_by TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
    db.exec(`CREATE TABLE IF NOT EXISTS system_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT (datetime('now')))`);
    db.exec(`CREATE TABLE IF NOT EXISTS edge_snapshot_versions (locale TEXT PRIMARY KEY, bundle_version INTEGER NOT NULL DEFAULT 1, kv_key TEXT NOT NULL, checksum TEXT NOT NULL, published_by TEXT NOT NULL, published_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')))`);
    // 真实数据口径：9 语种标签（缺 ru），partialRecord 须通过。
    db.exec(`INSERT INTO nav_items (id, labels, href, sort_order, visible) VALUES ('home', '{"zh-CN":"首页","zh-TW":"首頁","en":"Home","ko":"홈","ja":"ホーム","ar":"الرئيسية","th":"หน้าแรก","es":"Inicio","fr":"Accueil"}', '/', 0, 1)`);
    db.exec(`INSERT INTO page_layouts (page, modules, status, published_json, version) VALUES ('home', '["hero"]', 'published', '{"page":"home","version":2,"blocks":[{"id":"hero","type":"hero_galactic","sortOrder":0,"props":{}}]}', 2)`);
    db.exec(`INSERT INTO site_texts (id, page, key, locale, value, status) VALUES ('t1', 'home', 'hero_title', 'en', 'Hello', 'published')`);
  });

  it("编译快照并写 KV + 版本表（published_json 进 layouts）", async () => {
    const d1 = makeD1(db);
    const snap = await rebuildEdgeSnapshot({ DB: d1, EDGE_CONFIG_KV: kv }, "en", "tester@jb8.ai");
    expect(snap.locale).toBe("en");
    expect(snap.bundleVersion).toBe(1);
    expect(snap.navItems).toHaveLength(1);
    expect(snap.navItems[0].id).toBe("home");
    expect(snap.siteTexts["home.hero_title"]).toBe("Hello");
    expect(snap.layouts["home"]).toEqual({ page: "home", version: 2, blocks: [{ id: "hero", type: "hero_galactic", enabled: true, sortOrder: 0, devices: "all", props: {} }] });
    expect(puts).toHaveLength(1);
    expect(puts[0].key).toBe("jb8:edge:snapshot:v1:en");
    const row = db.prepare("SELECT bundle_version, kv_key FROM edge_snapshot_versions WHERE locale = ?").get("en") as { bundle_version: number; kv_key: string };
    expect(row.bundle_version).toBe(1);
    expect(row.kv_key).toBe("jb8:edge:snapshot:v1:en");
  });
});

describe("rebuildEdgeSnapshot checksum 一致性（收尾 lane：KV 命名空间已建后本地验证）", () => {
  const store = new Map<string, string>();
  const kv: KvLike = {
    get: async (key) => {
      const raw = store.get(key);
      return raw ? JSON.parse(raw) : null;
    },
    put: async (key, value) => {
      store.set(key, value);
    },
  };

  it("KV 写入的 payload 与 edge_snapshot_versions.checksum 一致，且 KV 可读回", async () => {
    const d1 = makeD1(db);
    const snap = await rebuildEdgeSnapshot({ DB: d1, EDGE_CONFIG_KV: kv }, "ja", "tester@jb8.ai");
    expect(snap.locale).toBe("ja");
    const payload = store.get("jb8:edge:snapshot:v1:ja");
    expect(payload).toBeTruthy();
    const digestBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload!));
    const checksum = Array.from(new Uint8Array(digestBuf)).slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
    const row = db.prepare("SELECT bundle_version, kv_key, checksum FROM edge_snapshot_versions WHERE locale = ?").get("ja") as { bundle_version: number; kv_key: string; checksum: string };
    expect(row.kv_key).toBe("jb8:edge:snapshot:v1:ja");
    expect(row.checksum).toBe(checksum);
    expect(row.bundle_version).toBe(snap.bundleVersion);
    const roundTrip = (await kv.get("jb8:edge:snapshot:v1:ja", "json")) as { bundleVersion: number };
    expect(roundTrip.bundleVersion).toBe(snap.bundleVersion);
  });
});

describe("KV 缺失时 fail-closed（收尾 lane）", () => {
  it("getEdgeEnv 未绑定 KV 时返回 kv null 且不抛错", () => {
    let env: { db: unknown; kv: unknown } | null = null;
    expect(() => {
      env = getEdgeEnv();
    }).not.toThrow();
    expect(env!.kv).toBeNull();
    expect(env!.db).not.toBeNull();
  });

  it("未调用 rebuild 时不写 edge_snapshot_versions（无脏数据）", () => {
    const row = db.prepare("SELECT COUNT(*) AS n FROM edge_snapshot_versions WHERE locale = ?").get("fr") as { n: number };
    expect(row.n).toBe(0);
  });
});
