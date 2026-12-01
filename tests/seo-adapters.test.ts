/**
 * SEO 适配器单测（Step 3，mock fetch，不发真实请求）。
 * 覆盖：DataForSEO/SerpApi 桩返回 not_connected 且无 fetch 调用；未知引擎 /
 * yahoo_jp / yandex 返回 not_connected；无凭证 provider 直接 not_connected；
 * Bright Data 429 指数退避（helper 计时 + 适配器级重试）；Naver 排名推导；
 * GSC 服务账号鉴权与校准行映射；Bing Webmaster 双端点 + 429 退避；
 * 额度 100% 停非核心快照；连续失败 3 次自动停用（复用 providers.recordCall）。
 *
 * 内存库先执行 database/d1-schema.sql（tests/fake-d1.ts），再执行迁移 061；
 * 每个用例前复位服务商行状态与用量表，避免用例间互相污染；不碰线上 D1。
 */
import { describe, expect, it, vi, beforeAll, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { generateKeyPairSync } from "node:crypto";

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

import { db, makeD1 } from "./fake-d1";
import { resolveAdapter, resolveProviderForEngine, fetchWithBackoff } from "@/lib/seo/adapters/index";
import { brightdataAdapter } from "@/lib/seo/adapters/brightdata";
import { naverAdapter } from "@/lib/seo/adapters/naver";
import { gscAdapter } from "@/lib/seo/adapters/gsc";
import { bingWebmasterAdapter } from "@/lib/seo/adapters/bing-webmaster";
import { dataforseoAdapter } from "@/lib/seo/adapters/dataforseo";
import { serpapiAdapter } from "@/lib/seo/adapters/serpapi";
import { getProvider, markProviderConnected } from "@/lib/seo/providers";
import type { SeoProviderRow, SerpTask } from "@/lib/seo/types";

const d1 = makeD1(db);
const ENV_KEYS = [
  "BRIGHTDATA_API_KEY",
  "BRIGHTDATA_SERP_ZONE",
  "NAVER_CLIENT_ID",
  "NAVER_CLIENT_SECRET",
  "GSC_SERVICE_ACCOUNT_JSON",
  "GSC_SITE_URL",
  "BING_WEBMASTER_API_KEY",
  "BING_WEBMASTER_SITE_URL",
];

const task = (over: Partial<SerpTask> = {}): SerpTask => ({
  keyword: "crypto casino",
  engine: "google",
  location_code: "global",
  language_code: "en",
  device: "desktop",
  depth: 10,
  ...over,
});

const jsonRes = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

const providerRow = async (id: string): Promise<SeoProviderRow> => {
  const row = await getProvider(d1, id);
  if (!row) throw new Error(`种子服务商行缺失：${id}`);
  return row;
};

describe("SEO 适配器（Step 3）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-061-seo-intel-free-20261130.sql"), "utf8"));
  });

  beforeEach(() => {
    // 复位：服务商行状态 + 用量表（用例间独立）。
    db.prepare("UPDATE seo_providers SET status='not_connected', fail_count=0, last_error=''").run();
    db.prepare("DELETE FROM seo_provider_usage").run();
    for (const k of ENV_KEYS) delete process.env[k];
  });

  afterEach(() => {
    for (const k of ENV_KEYS) delete process.env[k];
  });

  it("DataForSEO / SerpApi 桩：返回 not_connected 且无 fetch 调用", async () => {
    const fetchSpy = vi.fn<typeof fetch>();
    const provider = await providerRow("dataforseo");
    for (const adapter of [dataforseoAdapter, serpapiAdapter]) {
      const r = await adapter(d1, task(), provider, fetchSpy);
      expect(r.status).toBe("not_connected");
      expect(r.items).toEqual([]);
      expect(r.provider_ref).toBe("");
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("未知引擎 / yahoo_jp / yandex：resolveAdapter 返回的适配器给 not_connected，永不抛错", async () => {
    const fetchSpy = vi.fn<typeof fetch>();
    const provider = await providerRow("brightdata");
    for (const engine of ["unknown_engine", "yahoo_jp", "yandex", ""]) {
      const adapter = resolveAdapter(engine);
      expect(typeof adapter).toBe("function");
      const r = await adapter(d1, task({ engine }), provider, fetchSpy);
      expect(r.status).toBe("not_connected");
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("resolveProviderForEngine：读 seo_providers 表取主/备用", async () => {
    const google = await resolveProviderForEngine(d1, "google");
    expect(google.primary?.id).toBe("brightdata");
    expect(google.fallback).toBeNull();
    const naver = await resolveProviderForEngine(d1, "naver");
    expect(naver.primary?.id).toBe("naver_api_hub");
    expect(naver.fallback?.id).toBe("brightdata");
    const unknown = await resolveProviderForEngine(d1, "nope");
    expect(unknown.primary).toBeNull();
    expect(unknown.fallback).toBeNull();
  });

  it("无凭证 provider 直接 not_connected，不发请求（4 个真实适配器 + null provider）", async () => {
    const fetchSpy = vi.fn<typeof fetch>();
    const cases: Array<[string, (typeof brightdataAdapter)]> = [
      ["brightdata", brightdataAdapter],
      ["naver_api_hub", naverAdapter],
      ["gsc", gscAdapter],
      ["bing_webmaster", bingWebmasterAdapter],
    ];
    for (const [id, adapter] of cases) {
      const provider = await providerRow(id);
      const r = await adapter(d1, task({ engine: id === "naver_api_hub" ? "naver" : "google" }), provider, fetchSpy);
      expect(r.status).toBe("not_connected");
    }
    const rNull = await brightdataAdapter(d1, task(), null as unknown as SeoProviderRow, fetchSpy);
    expect(rNull.status).toBe("not_connected");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("fetchWithBackoff：429 指数退避 1000/2000ms，成功后返回", async () => {
    const sleeps: number[] = [];
    const fetchSpy = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
      .mockResolvedValueOnce(new Response("rate limited", { status: 429 }))
      .mockResolvedValueOnce(jsonRes({ ok: true }));
    const res = await fetchWithBackoff(fetchSpy, "https://example.invalid/x", {}, { sleep: async (ms) => { sleeps.push(ms); } });
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(sleeps).toEqual([1000, 2000]);
  });

  it("fetchWithBackoff：Retry-After 优先于指数退避；耗尽仍 429 则返回最后一次响应", async () => {
    const sleeps: number[] = [];
    const fetchSpy = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("slow down", { status: 429, headers: { "Retry-After": "5" } }))
      .mockResolvedValueOnce(jsonRes({ ok: true }));
    const res = await fetchWithBackoff(fetchSpy, "https://example.invalid/x", {}, { sleep: async (ms) => { sleeps.push(ms); } });
    expect(res.status).toBe(200);
    expect(sleeps).toEqual([5000]);

    const always429 = vi.fn<typeof fetch>().mockResolvedValue(new Response("slow", { status: 429 }));
    const last = await fetchWithBackoff(always429, "https://example.invalid/x", {}, { sleep: async () => {} });
    expect(last.status).toBe(429);
    expect(always429).toHaveBeenCalledTimes(3);
  });

  it("Bright Data：成功解析 organic，域名/排名正确", async () => {
    process.env.BRIGHTDATA_API_KEY = "test-key";
    process.env.BRIGHTDATA_SERP_ZONE = "test-zone";
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(jsonRes({
      organic: [
        { title: "JB8", link: "https://jb8.ai/casino", description: "d1", rank: 1 },
        { title: "Other", link: "https://example.com/x", description: "d2", rank: 2 },
      ],
      related_searches: ["crypto casino bonus"],
      people_also_ask: [{ query: "is it safe?" }],
    }));
    const r = await brightdataAdapter(d1, task(), await providerRow("brightdata"), fetchSpy);
    expect(r.status).toBe("ok");
    expect(r.result_count).toBe(2);
    expect(r.items[0]).toMatchObject({ position: 1, domain: "jb8.ai", is_jb8: true });
    expect(r.items[1]).toMatchObject({ position: 2, domain: "example.com", is_jb8: false });
    expect(r.related_searches).toEqual(["crypto casino bonus"]);
    expect(r.people_also_ask).toEqual(["is it safe?"]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const init = fetchSpy.mock.calls[0]![1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-key");
    expect(String(init.body)).toContain("test-zone");
  });

  it("Bright Data：429 一次后成功（适配器级重试，真实等待 1s）", async () => {
    process.env.BRIGHTDATA_API_KEY = "test-key";
    process.env.BRIGHTDATA_SERP_ZONE = "test-zone";
    const fetchSpy = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("slow", { status: 429 }))
      .mockResolvedValueOnce(jsonRes({ organic: [{ title: "A", link: "https://a.com/", rank: 1 }] }));
    const r = await brightdataAdapter(d1, task(), await providerRow("brightdata"), fetchSpy);
    expect(r.status).toBe("ok");
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  }, 10000);

  it("Bright Data：连续失败 3 次自动停用（status=failed），第 4 次不再发请求", async () => {
    process.env.BRIGHTDATA_API_KEY = "test-key";
    process.env.BRIGHTDATA_SERP_ZONE = "test-zone";
    const fetchSpy = vi.fn<typeof fetch>().mockResolvedValue(new Response("boom", { status: 500 }));
    const provider = await providerRow("brightdata");
    for (let i = 0; i < 3; i++) {
      const r = await brightdataAdapter(d1, task(), provider, fetchSpy);
      expect(r.status).toBe("failed");
    }
    const after = await providerRow("brightdata");
    expect(after.fail_count).toBe(3);
    expect(after.status).toBe("failed");
    expect(after.last_error).toContain("500");
    const blocked = await brightdataAdapter(d1, task(), after, fetchSpy);
    expect(blocked.status).toBe("not_connected");
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it("护栏：月调用达免费额度 100% 时停非核心快照，不发请求", async () => {
    process.env.BRIGHTDATA_API_KEY = "test-key";
    process.env.BRIGHTDATA_SERP_ZONE = "test-zone";
    const today = new Date().toISOString().slice(0, 10);
    db.prepare("INSERT INTO seo_provider_usage (id, provider_id, date, calls, cost_usd) VALUES (?, ?, ?, ?, 0)").run(
      "seouse-test-quota", "brightdata", today, 5000,
    );
    const fetchSpy = vi.fn<typeof fetch>();
    const r = await brightdataAdapter(d1, task(), await providerRow("brightdata"), fetchSpy);
    expect(r.status).toBe("not_connected");
    expect(r.error).toContain("免费额度已用完");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("Naver：排名由 start + 页内序号推导，<b> 高亮被去掉；depth=20 拉两页", async () => {
    process.env.NAVER_CLIENT_ID = "cid";
    process.env.NAVER_CLIENT_SECRET = "csecret";
    const page = (start: number) => jsonRes({
      items: Array.from({ length: 10 }, (_, i) => ({
        title: `<b>crypto</b> casino ${start + i}`,
        link: `https://example${start + i}.com/`,
        description: "desc <b>x</b>",
      })),
    });
    const fetchSpy = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(page(1))
      .mockResolvedValueOnce(page(11));
    const r = await naverAdapter(d1, task({ engine: "naver", depth: 20 }), await providerRow("naver_api_hub"), fetchSpy);
    expect(r.status).toBe("ok");
    expect(r.result_count).toBe(20);
    expect(r.items[0]).toMatchObject({ position: 1, title: "crypto casino 1" });
    expect(r.items[10]).toMatchObject({ position: 11, title: "crypto casino 11" });
    expect(r.items[0].description).toBe("desc x");
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const url0 = fetchSpy.mock.calls[0][0] as string;
    expect(url0).toContain("/v1/search/webkr.json");
    expect(url0).toContain("start=1");
    expect(fetchSpy.mock.calls[1][0] as string).toContain("start=11");
    const headers = (fetchSpy.mock.calls[0]![1] as RequestInit).headers as Record<string, string>;
    expect(headers["X-Naver-Client-Id"]).toBe("cid");
  });

  it("GSC：换 token 失败 → failed；成功后校准行映射平均位置", async () => {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    process.env.GSC_SERVICE_ACCOUNT_JSON = JSON.stringify({
      client_email: "test@proj.iam.gserviceaccount.com",
      private_key: pem,
    });
    const provider = await providerRow("gsc");

    const failFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response("bad", { status: 400 }));
    const failed = await gscAdapter(d1, task({ engine: "google" }), provider, failFetch);
    expect(failed.status).toBe("failed");
    expect(failFetch).toHaveBeenCalledTimes(1);

    const okFetch = vi.fn<typeof fetch>((url) => {
      const u = String(url);
      if (u.includes("oauth2.googleapis.com")) return Promise.resolve(jsonRes({ access_token: "tok123" }));
      return Promise.resolve(jsonRes({
        rows: [
          { keys: ["crypto casino", "https://jb8.ai/casino"], clicks: 5, impressions: 100, position: 3.4 },
          { keys: ["best casino", "https://jb8.ai/best"], clicks: 1, impressions: 20, position: 7.6 },
        ],
      }));
    });
    const ok = await gscAdapter(d1, task({ engine: "google" }), provider, okFetch);
    expect(ok.status).toBe("ok");
    expect(ok.items).toMatchObject([
      { position: 3, domain: "jb8.ai", title: "crypto casino", result_type: "gsc_calibration" },
      { position: 8, domain: "jb8.ai", title: "best casino", result_type: "gsc_calibration" },
    ]);
    expect(okFetch).toHaveBeenCalledTimes(2);
  });

  it("Bing Webmaster：GetQueryStats + GetPageStats 映射校准行；429 退避后成功", async () => {
    process.env.BING_WEBMASTER_API_KEY = "bing-key";
    const provider = await providerRow("bing_webmaster");
    const fetchSpy = vi.fn<typeof fetch>((url) => {
      const u = String(url);
      if (u.includes("GetQueryStats")) {
        // 首次 429，退避后成功。
        if (fetchSpy.mock.calls.filter((c) => String(c[0]).includes("GetQueryStats")).length === 1) {
          return Promise.resolve(new Response("slow", { status: 429 }));
        }
        return Promise.resolve(jsonRes({ d: [{ Query: "crypto casino", Clicks: 3, Impressions: 50, AvgClickPosition: 4.2 }] }));
      }
      return Promise.resolve(jsonRes({ d: [{ Page: "https://jb8.ai/casino", Clicks: 2, Impressions: 30, AvgClickPosition: 6.8 }] }));
    });
    const r = await bingWebmasterAdapter(d1, task({ engine: "bing" }), provider, fetchSpy);
    expect(r.status).toBe("ok");
    expect(r.items).toMatchObject([
      { position: 4, title: "crypto casino", result_type: "bing_query" },
      { position: 7, title: "https://jb8.ai/casino", result_type: "bing_page" },
    ]);
    expect(fetchSpy.mock.calls.filter((c) => String(c[0]).includes("GetQueryStats")).length).toBe(2);
    expect(fetchSpy.mock.calls.filter((c) => String(c[0]).includes("GetPageStats")).length).toBe(1);
  }, 10000);

  it("markProviderConnected：not_connected → connected，写 last_success_at、清 fail_count/last_error", async () => {
    const before = await providerRow("brightdata");
    expect(before.status).toBe("not_connected");
    const r = await markProviderConnected(d1, "brightdata");
    expect(r).toEqual({ providerId: "brightdata", previousStatus: "not_connected", flipped: true, status: "connected" });
    const after = await providerRow("brightdata");
    expect(after.status).toBe("connected");
    expect(after.fail_count).toBe(0);
    expect(after.last_success_at).toBeTruthy();
    expect(after.last_error).toBe("");
  });

  it("markProviderConnected：已 connected 再次调用不重复翻转", async () => {
    await markProviderConnected(d1, "brightdata");
    const again = await markProviderConnected(d1, "brightdata");
    expect(again.flipped).toBe(false);
    expect(again.previousStatus).toBe("connected");
    expect(again.status).toBe("connected");
  });

  it("markProviderConnected：failed 不自动恢复（须人工复核）", async () => {
    db.prepare("UPDATE seo_providers SET status='failed', fail_count=3, last_error='boom' WHERE id='brightdata'").run();
    const r = await markProviderConnected(d1, "brightdata");
    expect(r.flipped).toBe(false);
    expect(r.status).toBe("failed");
    const after = await providerRow("brightdata");
    expect(after.status).toBe("failed");
    expect(after.fail_count).toBe(3);
  });

  it("markProviderConnected：degraded 不动；不存在的服务商返回 flipped=false、status=null", async () => {
    db.prepare("UPDATE seo_providers SET status='degraded' WHERE id='brightdata'").run();
    const d = await markProviderConnected(d1, "brightdata");
    expect(d.flipped).toBe(false);
    expect(d.status).toBe("degraded");
    const missing = await markProviderConnected(d1, "no-such-provider");
    expect(missing).toEqual({ providerId: "no-such-provider", previousStatus: null, flipped: false, status: null });
  });
});
