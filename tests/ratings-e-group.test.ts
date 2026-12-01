/**
 * JB8.ai 评分系统 E 组实测（V3.8 §2 + 用户 2026-11-25 追加要求）。
 * 在 reviews-api.test.ts / ratings.test.ts / admin-v38.test.ts 已覆盖项之外补测：
 * - 管理员回复正向路径（登录后回复 200，列表中带 isAdmin 展示）；
 * - 手动锁定期间新增 approved 评价不改变有效分，改回自动后恢复；
 * - 前台有效评分接口 /api/apps/rating 的响应不含任何来源标识字段；
 * - 防刷：内存 5 条/小时上限；同一昵称多次评不同内容可提交（见报告 F1）；
 * - 评分分布百分比计算；pending 评价不计入有效分。
 * E2 组补缺口（F1/F5）：每人每平台只限一条评价（再次评分更新已有评价，
 * 不新增行，更新后回 pending 待重审）；普通用户可回复评价（user-reply
 * 接口 + 回复串展示，管理员回复与用户回复共存，回复不改变评分）。
 * 内存 D1（node:sqlite）+ migration-003，直接调用路由处理器实测。
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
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
db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"));

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const post = (body: unknown) =>
  req("", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as Record<string, unknown>;
  return { status: r.status, body, text: JSON.stringify(body) };
};
const ctx = (params: { id: string }) => ({ params: Promise.resolve(params) });

async function loginAsAdmin() {
  const setup = await import("@/app/api/admin/setup/route");
  await call(setup.GET());
  const created = await call(
    setup.POST(post({ email: "e-admin@test.local", display_name: "E Admin", password: "Test1234" })),
  );
  expect(created.status).toBe(201);
  const login = await import("@/app/api/admin/auth/login/route");
  const r = await call(login.POST(post({ email: "e-admin@test.local", password: "Test1234" })));
  expect(r.status).toBe(200);
}

async function submitReview(slug: string, rating: number, body: string, displayName: string, ip?: string) {
  // P1 A-5：提交评价须登录。按昵称建前台用户并换 Cookie——不同昵称仍为不同账号，
  // 与旧口径“同一昵称一条评价（再次评分更新、不新增）”保持一致。
  loginAsReviewer(displayName);
  const route = await import("@/app/api/platform-reviews/route");
  const init: RequestInit = {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(ip ? { "x-forwarded-for": ip } : {}) },
    body: JSON.stringify({ slug, rating, body, displayName }),
  };
  return call(route.POST(req("", init)));
}

function loginAsReviewer(displayName: string) {
  const id = `e-user-${createHash("sha256").update(displayName).digest("hex").slice(0, 16)}`;
  const token = `e-token-${id}`;
  db.exec(
    "INSERT OR IGNORE INTO users (id, provider, provider_id, email, display_name, status) VALUES " +
      `('${id}', 'email', '${id}@test.local', '${id}@test.local', '${displayName.replace(/'/g, "''")}', 'active')`,
  );
  const hash = createHash("sha256").update(token).digest("hex");
  db.exec(
    "INSERT OR IGNORE INTO user_sessions (id, user_id, token_hash, expires_at) VALUES " +
      `('sess-${id}', '${id}', '${hash}', '2099-01-01T00:00:00.000Z')`,
  );
  cookieJar.set("jb8-user", token);
}

function approveAll(slug: string) {
  db.exec(`UPDATE platform_reviews SET status = 'approved' WHERE platform_slug = '${slug}'`);
}

async function postUserReply(id: string, body: string, displayName: string, ip?: string) {
  const route = await import("@/app/api/platform-reviews/[id]/user-reply/route");
  const init: RequestInit = {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(ip ? { "x-forwarded-for": ip } : {}) },
    body: JSON.stringify({ body, displayName }),
  };
  return call(route.POST(req("", init), ctx({ id })));
}

describe("评分系统 E 组实测", () => {
  beforeAll(async () => {
    db.exec(
      "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'CEX', '', 1, 1)",
    );
    db.exec(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url) VALUES ('seed_binance', 'binance', 'Binance', 'cex', 'https://www.binance.com')",
    );
    await loginAsAdmin();
  });

  it("1–5 星提交：各星级均可提交；pending 不计入有效分，审核后计入", async () => {
    for (const [rating, body] of [
      [5, "出入金顺畅，App 稳定，客服响应也快。"],
      [4, "功能齐全，手续费中等，整体体验不错。"],
      [3, "能用，但高峰期偶尔卡顿，希望优化。"],
    ] as const) {
      const r = await submitReview("binance", rating, body, `用户${rating}星`);
      expect(r.status).toBe(200);
      expect(r.body.status).toBe("pending_review");
      // 60 秒内重复提交限制：把刚提交的行推回 2 小时前再继续。
      db.exec("UPDATE platform_reviews SET created_at = datetime('now', '-2 hours')");
    }
    const ratingApi = await import("@/app/api/apps/rating/route");
    const before = await call(ratingApi.GET(req("http://localhost/api/apps/rating?slug=binance")));
    expect(before.body.rating).toBeNull(); // pending 不计入有效分；无有效评价时显示“评价不足”（P0-2 新规则），不再显示默认五星与默认 10 条
    expect(before.body.reviewCount).toBe(0);
    approveAll("binance");
    const after = await call(ratingApi.GET(req("http://localhost/api/apps/rating?slug=binance")));
    expect(after.body.rating).toBeNull(); // 3 条 approved（< 5 条）仍为评价不足
    expect(after.body.reviewCount).toBe(3);
  });

  it("管理员回复：未登录 401；登录后 200，列表中带管理员标识展示", async () => {
    const route = await import("@/app/api/platform-reviews/route");
    const reply = await import("@/app/api/platform-reviews/[id]/reply/route");
    const list = await call(route.GET(req("http://localhost/api/platform-reviews?slug=binance")));
    const id = (list.body.reviews as { id: string }[])[0].id;
    cookieJar.clear();
    const noAuth = await call(reply.POST(post({ body: "感谢反馈" }), ctx({ id })));
    expect(noAuth.status).toBe(401);
    await loginAsAdmin().catch(() => {
      // 管理员已存在时 setup POST 会失败，改走登录。
    });
    const login = await import("@/app/api/admin/auth/login/route");
    const again = await call(login.POST(post({ email: "e-admin@test.local", password: "Test1234" })));
    expect(again.status).toBe(200);
    const ok = await call(reply.POST(post({ body: "感谢您的反馈，卡顿问题已转交技术团队跟进。" }), ctx({ id })));
    expect(ok.status).toBe(200);
    const after = await call(route.GET(req("http://localhost/api/platform-reviews?slug=binance")));
    const target = (after.body.reviews as { id: string; replies: { isAdmin: boolean; body: string }[] }[]).find(
      (r) => r.id === id,
    );
    expect(target?.replies).toHaveLength(1);
    expect(target?.replies[0].isAdmin).toBe(true);
    expect(target?.replies[0].body).toContain("卡顿问题");
    // 回复不改变评分（3 条 approved，< 5 条，仍为评价不足）。
    const ratingApi = await import("@/app/api/apps/rating/route");
    const eff = await call(ratingApi.GET(req("http://localhost/api/apps/rating?slug=binance")));
    expect(eff.body.rating).toBeNull();
  });

  it("手动调整锁定：新增 approved 评价不改变有效分；改回自动后恢复自动分", async () => {
    const ratingAdmin = await import("@/app/api/admin/platforms/[id]/rating/route");
    const ratingApi = await import("@/app/api/apps/rating/route");
    const list = await import("@/app/api/admin/platforms/route");
    const found = await call(list.GET(req("/api/admin/platforms?q=binance&limit=1")));
    const id = ((found.body?.data as { items: Array<{ id: string }> }).items[0]).id;
    const set = await call(ratingAdmin.POST(post({ rating: 4.8, reason: "E 组实测锁定" }), ctx({ id })));
    expect(set.status).toBe(200);
    const locked = await call(ratingApi.GET(req("http://localhost/api/apps/rating?slug=binance")));
    expect(locked.body.rating).toBe(4.8);
    expect(locked.body.reviewCount).toBe(3);
    // 新增一条 1 星 approved 评价：自动分（4 条，< 5 条）为 null，但有效分仍锁定 4.8。
    const r = await submitReview("binance", 1, "这次体验很差，提币等了很久才到账。", "新用户1星");
    expect(r.status).toBe(200);
    approveAll("binance");
    const stillLocked = await call(ratingApi.GET(req("http://localhost/api/apps/rating?slug=binance")));
    expect(stillLocked.body.rating).toBe(4.8);
    expect(stillLocked.body.reviewCount).toBe(4);
    const revert = await call(ratingAdmin.POST(post({ action: "revert" }), ctx({ id })));
    expect(revert.status).toBe(200);
    const auto = await call(ratingApi.GET(req("http://localhost/api/apps/rating?slug=binance")));
    expect(auto.body.rating).toBeNull(); // 改回自动：4 条 approved（< 5 条）仍为评价不足，不再显示 (5+4+3+1)/4 = 3.3
    expect(auto.body.reviewCount).toBe(4);
  });

  it("前台有效评分响应不含任何来源标识（无 manual/edited/adjusted/locked 字段）", async () => {
    const ratingApi = await import("@/app/api/apps/rating/route");
    const r = await call(ratingApi.GET(req("http://localhost/api/apps/rating?slug=binance")));
    expect(r.status).toBe(200);
    expect(r.text).not.toMatch(/manual|edited|adjust|locked|admin/i);
    expect(Object.keys(r.body).sort()).toEqual(["ok", "rating", "reviewCount", "slug"]);
  });

  it("防刷：同一标识 1 小时 5 条内存上限；第 6 条拒绝", async () => {
    const { checkRateLimit } = await import("@/lib/reviews");
    const key = `e-test:${Date.now()}`;
    for (let i = 0; i < 5; i++) expect(checkRateLimit(key, 5, 60 * 60 * 1000)).toBe(true);
    expect(checkRateLimit(key, 5, 60 * 60 * 1000)).toBe(false);
  });

  it("F1：每人每平台只限一条评价——再次评分更新已有评价，不新增行", async () => {
    // 用新平台 okx 隔离计数，不受前面 binance 的 4 条 approved 评价影响。
    db.exec(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, sort_order) VALUES ('seed_okx', 'okx', 'OKX', 'cex', 'https://www.okx.com', 100)",
    );
    const ratingApi = await import("@/app/api/apps/rating/route");
    const countRows = (slug: string, label: string) =>
      (
        db
          .prepare("SELECT COUNT(*) AS n FROM platform_reviews WHERE platform_slug = ? AND user_label = ?")
          .get(slug, label) as unknown as { n: number } | undefined
      )?.n;
    const first = await submitReview("okx", 5, "出入金很快，App 也很稳定，推荐使用。", "限评用户", "10.0.1.1");
    expect(first.status).toBe(200);
    expect(first.body.updated).toBeFalsy();
    expect(first.body.status).toBe("pending_review");
    approveAll("okx");
    const afterFirst = await call(ratingApi.GET(req("http://localhost/api/apps/rating?slug=okx")));
    expect(afterFirst.body.rating).toBeNull(); // 1 条 approved（< 5 条）为评价不足
    expect(afterFirst.body.reviewCount).toBe(1);
    // 60 秒内重复提交限制：把已有行推回 2 小时前再更新。
    db.exec("UPDATE platform_reviews SET created_at = datetime('now', '-2 hours') WHERE platform_slug = 'okx'");
    // 同一昵称、不同内容、不同星级再次评分 → 更新同一条（id 不变），不新增。
    const second = await submitReview("okx", 2, "改一下评价：这次客服回复很慢，不太满意。", "限评用户", "10.0.1.1");
    expect(second.status).toBe(200);
    expect(second.body.updated).toBe(true);
    expect(second.body.id).toBe(first.body.id);
    expect(countRows("okx", "限评用户")).toBe(1);
    // 更新后回到 pending：重审前不计入综合评分（新内容未经审核不得沿用旧 approved 状态），
    // 无有效评价时显示评价不足（P0-2 新规则），不再显示默认五星与默认 10 条。
    const pending = await call(ratingApi.GET(req("http://localhost/api/apps/rating?slug=okx")));
    expect(pending.body.rating).toBeNull();
    expect(pending.body.reviewCount).toBe(0);
    approveAll("okx");
    const afterUpdate = await call(ratingApi.GET(req("http://localhost/api/apps/rating?slug=okx")));
    expect(afterUpdate.body.rating).toBeNull(); // 只有更新后的 2 星一条（< 5 条），不是 (5+2)/2=3.5
    expect(afterUpdate.body.reviewCount).toBe(1);
    // 完全相同的评价重提 → 409，不产生新行。
    db.exec("UPDATE platform_reviews SET created_at = datetime('now', '-2 hours') WHERE platform_slug = 'okx'");
    const dup = await submitReview("okx", 2, "改一下评价：这次客服回复很慢，不太满意。", "限评用户", "10.0.1.1");
    expect(dup.status).toBe(409);
    expect(countRows("okx", "限评用户")).toBe(1);
    // 不同昵称仍可各评一条：再加 4 星，平均分 (2+4)/2=3，但 2 条（< 5 条）仍为评价不足，评价数 2。
    const other = await submitReview("okx", 4, "我用着还行，功能挺全的，整体体验不错。", "另一用户", "10.0.1.1");
    expect(other.status).toBe(200);
    expect(other.body.updated).toBeFalsy();
    approveAll("okx");
    const afterOther = await call(ratingApi.GET(req("http://localhost/api/apps/rating?slug=okx")));
    expect(afterOther.body.rating).toBeNull();
    expect(afterOther.body.reviewCount).toBe(2);
  });

  it("评分分布：只算 approved，百分比之和为 100%", async () => {
    const { getRatingDistribution } = await import("@/lib/ratings");
    const { makeD1 } = await import("./fake-d1");
    // binance 的 approved 仍为最初的 4 条（5,4,3,1）；F1 用例改在 okx 上，不影响此处。
    const dist = await getRatingDistribution(makeD1(db), "binance");
    // approved：5,4,3,1 各 1 条。
    expect(dist).toEqual({ 1: 1, 2: 0, 3: 1, 4: 1, 5: 1 });
    const total = Object.values(dist).reduce((a, b) => a + b, 0);
    expect(total).toBe(4);
    const pcts = Object.values(dist).map((n) => Math.round((n / total) * 100));
    expect(pcts.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it("F5：普通用户可回复评价——回复串展示、校验与管理员回复共存", async () => {
    // 用新平台 bybit 隔离；先清会话，证明用户回复无需管理员登录。
    db.exec(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, sort_order) VALUES ('seed_bybit', 'bybit', 'Bybit', 'cex', 'https://www.bybit.com', 101)",
    );
    cookieJar.clear();
    const route = await import("@/app/api/platform-reviews/route");
    const submitted = await submitReview("bybit", 5, "合约深度不错，下单基本不滑点，推荐使用。", "深度用户", "10.0.1.2");
    expect(submitted.status).toBe(200);
    approveAll("bybit");
    const list = await call(route.GET(req("http://localhost/api/platform-reviews?slug=bybit")));
    const id = (list.body.reviews as { id: string }[])[0].id;
    // 校验：昵称为空 400；内容为空 400；含链接 400；不存在的评价 404。
    expect((await postUserReply(id, "说得对，我也遇到过同样情况。", "", "10.0.1.2")).status).toBe(400);
    expect((await postUserReply(id, "", "路人甲", "10.0.1.2")).status).toBe(400);
    expect((await postUserReply(id, "详情见 https://example.com", "路人甲", "10.0.1.2")).status).toBe(400);
    expect((await postUserReply("no-such-review", "说得对，我也遇到过同样情况。", "路人甲", "10.0.1.2")).status).toBe(404);
    // 两位用户先后回复：回复串按时间顺序展示，均为非管理员。
    const first = await postUserReply(id, "说得对，我也遇到过同样情况，补充一点细节。", "路人甲", "10.0.1.2");
    expect(first.status).toBe(200);
    expect(typeof first.body.id).toBe("string");
    const second = await postUserReply(id, "同感，客服响应也很快，点个赞。", "路人乙", "10.0.1.2");
    expect(second.status).toBe(200);
    const after = await call(route.GET(req("http://localhost/api/platform-reviews?slug=bybit")));
    const target = (after.body.reviews as { id: string; replies: { isAdmin: boolean; authorLabel: string; body: string }[] }[]).find(
      (r) => r.id === id,
    );
    expect(target?.replies).toHaveLength(2);
    expect(target?.replies[0]).toMatchObject({ isAdmin: false, authorLabel: "路人甲" });
    expect(target?.replies[0].body).toContain("同样情况");
    expect(target?.replies[1]).toMatchObject({ isAdmin: false, authorLabel: "路人乙" });
    // 回复不改变评分与评价数（1 条 approved，< 5 条，仍为评价不足）。
    const ratingApi = await import("@/app/api/apps/rating/route");
    const eff = await call(ratingApi.GET(req("http://localhost/api/apps/rating?slug=bybit")));
    expect(eff.body.rating).toBeNull();
    expect(eff.body.reviewCount).toBe(1);
    // 管理员回复与用户回复共存于同一回复串。
    await loginAsAdmin().catch(() => {
      // 管理员已存在时 setup POST 会失败，改走登录。
    });
    const login = await import("@/app/api/admin/auth/login/route");
    const again = await call(login.POST(post({ email: "e-admin@test.local", password: "Test1234" })));
    expect(again.status).toBe(200);
    const adminReply = await import("@/app/api/platform-reviews/[id]/reply/route");
    const admin = await call(adminReply.POST(post({ body: "感谢反馈，已记录相关建议。" }), ctx({ id })));
    expect(admin.status).toBe(200);
    const mixed = await call(route.GET(req("http://localhost/api/platform-reviews?slug=bybit")));
    const mixedTarget = (mixed.body.reviews as { id: string; replies: { isAdmin: boolean; authorLabel: string }[] }[]).find(
      (r) => r.id === id,
    );
    expect(mixedTarget?.replies).toHaveLength(3);
    expect(mixedTarget?.replies.map((r) => r.isAdmin)).toEqual([false, false, true]);
  });
});
