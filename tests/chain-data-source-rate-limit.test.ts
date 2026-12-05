/**
 * 链数据源与限速后台可配（迁移 067）定向测试。
 * 内存 D1（tests/fake-d1，node:sqlite）+ 真实路由处理器实测，与
 * tests/admin-api.test.ts 同一 harness：先在 d1-schema.sql 的基线上
 * 应用 migration-067，再建号登录走 guard("chains")。
 * 覆盖：迁移列存在、GET 默认回落、POST/PATCH 写读、校验与钳制、
 * 恢复代码默认、审计记录、getChainConfig 读库、公开链列表读库、
 * resolveEndpoints 停用链报错带 D1 数据源。
 */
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

const { db, cookieJar } = await import("./fake-d1");
import fs from "node:fs";
import path from "node:path";
import { CHAIN_METAS } from "@/lib/chains/types";
import { RATE_LIMIT_PER_MIN } from "@/lib/chains/config";
import { getChainConfig, resolveEndpoints } from "@/lib/chains/config";

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown> & { items?: Array<Record<string, unknown>> };
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

type ChainItem = {
  chain: string;
  source: string;
  data_source: string | null;
  dataSourceConfigured: boolean;
  rateLimitPerMin: number;
  rate_limit_per_min: number | null;
  rateLimitConfigured: boolean;
  configured: boolean;
};

describe("迁移 067：browser_chains 补 data_source / rate_limit_per_min", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-067-chain-data-source-rate-limit-20261201.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const created = await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    expect(created.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("迁移后两列存在（pragma 核对）", () => {
    const cols = db.prepare("SELECT name FROM pragma_table_info('browser_chains')").all() as Array<{ name: string }>;
    const names = cols.map((c) => c.name);
    expect(names).toContain("data_source");
    expect(names).toContain("rate_limit_per_min");
  });

  it("GET 列表：种子行 data_source/rate_limit_per_min 为 NULL 时走代码默认", async () => {
    const list = await import("@/app/api/admin/chains/route");
    const r = await call(list.GET());
    expect(r.status).toBe(200);
    const items = r.body.data?.items as ChainItem[];
    expect(items).toHaveLength(21);
    const btc = items.find((c) => c.chain === "btc") as ChainItem;
    expect(btc.configured).toBe(true);
    expect(btc.source).toBe(CHAIN_METAS.btc.source);
    expect(btc.data_source).toBeNull();
    expect(btc.dataSourceConfigured).toBe(false);
    expect(btc.rateLimitPerMin).toBe(RATE_LIMIT_PER_MIN.btc);
    expect(btc.rate_limit_per_min).toBeNull();
    expect(btc.rateLimitConfigured).toBe(false);
  });

  it("POST 新增链可带数据源与限速；GET 单链读回；审计有 chain.create", async () => {
    // 种子已配全部 21 条链：先删 sui 行，POST 才能走新建分支。
    db.prepare("DELETE FROM browser_chains WHERE chain = 'sui'").run();
    const list = await import("@/app/api/admin/chains/route");
    const created = await call(
      list.POST(
        json({
          chain: "sui",
          name: "Sui",
          status: "active",
          timeout_ms: 8000,
          cache_ttl_s: 30,
          rpc_urls: ["https://graphql.mainnet.sui.io/graphql"],
          data_source: "Sui GraphQL Custom",
          rate_limit_per_min: 45,
        }),
      ),
    );
    expect(created.status).toBe(201);
    const one = await import("@/app/api/admin/chains/[chain]/route");
    const got = await call(one.GET(req("/x"), ctx({ chain: "sui" })));
    expect(got.status).toBe(200);
    const d = got.body.data as unknown as ChainItem;
    expect(d.source).toBe("Sui GraphQL Custom");
    expect(d.data_source).toBe("Sui GraphQL Custom");
    expect(d.dataSourceConfigured).toBe(true);
    expect(d.rateLimitPerMin).toBe(45);
    expect(d.rate_limit_per_min).toBe(45);
    expect(d.rateLimitConfigured).toBe(true);
    const audits = db
      .prepare("SELECT action FROM audit_logs WHERE entity = 'browser_chains' AND entity_id = 'sui' AND action = 'chain.create'")
      .all() as Array<{ action: string }>;
    expect(audits.length).toBeGreaterThanOrEqual(1);
  });

  it("POST 重复链 409", async () => {
    const list = await import("@/app/api/admin/chains/route");
    const dup = await call(
      list.POST(
        json({
          chain: "sui",
          name: "Sui",
          rpc_urls: ["https://graphql.mainnet.sui.io/graphql"],
        }),
      ),
    );
    expect(dup.status).toBe(409);
  });

  it("PATCH 改数据源与限速；审计有 chain.update", async () => {
    // eth 行由种子提供，直接 PATCH。
    const one = await import("@/app/api/admin/chains/[chain]/route");
    const patched = await call(
      one.PATCH(json({ data_source: "My ETH RPC", rate_limit_per_min: 120 }, "PATCH"), ctx({ chain: "eth" })),
    );
    expect(patched.status).toBe(200);
    const got = await call(one.GET(req("/x"), ctx({ chain: "eth" })));
    const d = got.body.data as unknown as ChainItem;
    expect(d.source).toBe("My ETH RPC");
    expect(d.rateLimitPerMin).toBe(120);
    const audits = db
      .prepare("SELECT action FROM audit_logs WHERE entity = 'browser_chains' AND entity_id = 'eth' AND action = 'chain.update'")
      .all() as Array<{ action: string }>;
    expect(audits.length).toBeGreaterThanOrEqual(1);
  });

  it("PATCH 限速 5000 钳制到 1000；非法字符串 400；超长数据源 400", async () => {
    const one = await import("@/app/api/admin/chains/[chain]/route");
    const big = await call(one.PATCH(json({ rate_limit_per_min: 5000 }, "PATCH"), ctx({ chain: "eth" })));
    expect(big.status).toBe(200);
    const got = await call(one.GET(req("/x"), ctx({ chain: "eth" })));
    expect((got.body.data as unknown as ChainItem).rateLimitPerMin).toBe(1000);
    const bad = await call(one.PATCH(json({ rate_limit_per_min: "abc" }, "PATCH"), ctx({ chain: "eth" })));
    expect(bad.status).toBe(400);
    const long = await call(one.PATCH(json({ data_source: "x".repeat(121) }, "PATCH"), ctx({ chain: "eth" })));
    expect(long.status).toBe(400);
    const nonStr = await call(one.PATCH(json({ data_source: 123 }, "PATCH"), ctx({ chain: "eth" })));
    expect(nonStr.status).toBe(400);
  });

  it("PATCH null / 空串恢复代码默认", async () => {
    const one = await import("@/app/api/admin/chains/[chain]/route");
    const restored = await call(
      one.PATCH(json({ data_source: "", rate_limit_per_min: null }, "PATCH"), ctx({ chain: "eth" })),
    );
    expect(restored.status).toBe(200);
    const got = await call(one.GET(req("/x"), ctx({ chain: "eth" })));
    const d = got.body.data as unknown as ChainItem;
    expect(d.source).toBe(CHAIN_METAS.eth.source);
    expect(d.data_source).toBeNull();
    expect(d.dataSourceConfigured).toBe(false);
    expect(d.rateLimitPerMin).toBe(RATE_LIMIT_PER_MIN.eth);
    expect(d.rate_limit_per_min).toBeNull();
    expect(d.rateLimitConfigured).toBe(false);
  });

  it("PATCH 未配置的链 404", async () => {
    // btc 行在 GET 列表用例已验过：删行后 PATCH 应 404。
    db.prepare("DELETE FROM browser_chains WHERE chain = 'btc'").run();
    const one = await import("@/app/api/admin/chains/[chain]/route");
    const r = await call(one.PATCH(json({ data_source: "X" }, "PATCH"), ctx({ chain: "btc" })));
    expect(r.status).toBe(404);
  });

  it("getChainConfig：D1 值优先，NULL 行 / 无行时代码默认", async () => {
    // tron 行由种子提供，UPDATE 改值；cosmos 未种行，INSERT 一行 NULL 值；
    // 二者在本文件内此前未被 getChainConfig 读过（避 60s 缓存）。
    db.prepare(
      "UPDATE browser_chains SET data_source = 'TronGrid Custom', rate_limit_per_min = 25 WHERE chain = 'tron'",
    ).run();
    db.prepare(
      "INSERT INTO browser_chains (chain, name, rpc_urls, status, timeout_ms, cache_ttl_s, data_source, rate_limit_per_min, updated_at) VALUES ('cosmos', 'Cosmos', ?, 'active', 8000, 30, NULL, NULL, datetime('now'))",
    ).run(JSON.stringify(["https://cosmos-rest.publicnode.com"]));
    const tron = await getChainConfig("tron");
    expect(tron.dataSource).toBe("TronGrid Custom");
    expect(tron.rateLimitPerMin).toBe(25);
    expect(tron.configSource).toBe("d1");
    const cosmos = await getChainConfig("cosmos");
    expect(cosmos.dataSource).toBe(CHAIN_METAS.cosmos.source);
    expect(cosmos.rateLimitPerMin).toBe(RATE_LIMIT_PER_MIN.cosmos);
    expect(cosmos.configSource).toBe("d1");
    // 无行的链：代码默认，configSource 为 default。
    const xrp = await getChainConfig("xrp");
    expect(xrp.dataSource).toBe(CHAIN_METAS.xrp.source);
    expect(xrp.rateLimitPerMin).toBe(RATE_LIMIT_PER_MIN.xrp);
    expect(xrp.configSource).toBe("default");
  });

  // 注意：getChainConfig 有 60s 内存缓存，公开链列表会一次读走全部 21 条链的配置；
  // 本用例须在公开列表用例之前跑，否则 near 的缓存还是“未配置行”时的旧值。
  it("resolveEndpoints：停用链报错的 source 取 D1 数据源", async () => {
    // near 未种行：先 POST 建行（带自定义数据源），再 PATCH 为停用。
    const list = await import("@/app/api/admin/chains/route");
    const one = await import("@/app/api/admin/chains/[chain]/route");
    const created = await call(
      list.POST(
        json({
          chain: "near",
          name: "NEAR",
          rpc_urls: ["https://rpc.mainnet.near.org"],
          data_source: "NearCustom",
        }),
      ),
    );
    expect(created.status).toBe(201);
    const patched = await call(one.PATCH(json({ status: "disabled" }, "PATCH"), ctx({ chain: "near" })));
    expect(patched.status).toBe(200);
    await expect(resolveEndpoints("near")).rejects.toMatchObject({
      code: "CHAIN_DISABLED",
      status: 503,
      source: "NearCustom",
    });
  });

  it("公开链列表读 D1 的数据源与限速", async () => {
    // solana 行由种子提供，直接 PATCH 新值再读公开接口。
    const one = await import("@/app/api/admin/chains/[chain]/route");
    const patched = await call(
      one.PATCH(json({ data_source: "Solana Custom RPC", rate_limit_per_min: 33 }, "PATCH"), ctx({ chain: "solana" })),
    );
    expect(patched.status).toBe(200);
    const pub = await import("@/app/api/blockchain/chains/route");
    const r = await pub.GET();
    expect(r.status).toBe(200);
    const body = (await r.json()) as {
      chains: Array<{ id: string; source: string; rateLimitPerMin: number }>;
    };
    const sol = body.chains.find((c) => c.id === "solana");
    expect(sol?.source).toBe("Solana Custom RPC");
    expect(sol?.rateLimitPerMin).toBe(33);
  });
});
