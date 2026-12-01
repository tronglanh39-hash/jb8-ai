/**
 * 平台评分评论 / 资讯评论 API 实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：校验（评分/内容/昵称）、pending 不计入综合评分、审核通过后计入
 * （平均分与分布）、重复提交 409、“有用”去重、举报、管理员回复鉴权、
 * 资讯评论提交与读取。频率限制的内存部分（5 条/小时）不在此测 429，
 * 由 60 秒库内去重覆盖同类行为。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import { createHash } from "node:crypto";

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
    headers: async () => ({ get: () => null }),
  };
});

const { db, cookieJar } = await import("./fake-d1");

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const post = (body: unknown) =>
  req("", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as Record<string, unknown>;
  return { status: r.status, body };
};
const ctx = (params: { id: string }) => ({ params: Promise.resolve(params) });

describe("平台评分评论", () => {
  beforeAll(() => {
    db.exec(
      "INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES ('cex', 'CEX', '', 1, 1)",
    );
    db.exec(
      "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url) VALUES ('seed_binance', 'binance', 'Binance', 'cex', 'https://www.binance.com')",
    );
    // P1 A-5：提交评价须登录。建一个前台用户 + 有效会话（jb8-user Cookie），
    // display_name 为阿明（与旧测试的昵称一致）；user_bans 表须存在，
    // 否则 getUserByToken 的封禁检查会抛错。
    db.exec(`CREATE TABLE IF NOT EXISTS user_sessions (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')), revoked_at TEXT
    )`);
    db.exec(`CREATE TABLE IF NOT EXISTS user_bans (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at TEXT, revoked_at TEXT
    )`);
    db.exec(
      "INSERT OR IGNORE INTO users (id, provider, provider_id, email, display_name, status) VALUES " +
        "('user_aming', 'email', 'aming@test.local', 'aming@test.local', '阿明', 'active')",
    );
    const hash = createHash("sha256").update("aming-test-token").digest("hex");
    db.exec(
      "INSERT OR IGNORE INTO user_sessions (id, user_id, token_hash, expires_at) VALUES " +
        `('sess_aming', 'user_aming', '${hash}', '2099-01-01T00:00:00.000Z')`,
    );
    cookieJar.set("jb8-user", "aming-test-token");
  });

  it("未登录提交 401 LOGIN_REQUIRED；登录后校验仍生效", async () => {
    const route = await import("@/app/api/platform-reviews/route");
    cookieJar.delete("jb8-user");
    const anon = await call(
      route.POST(post({ slug: "binance", rating: 5, body: "很好用，推荐大家试试", displayName: "阿明" })),
    );
    expect(anon.status).toBe(401);
    expect((anon.body.error as { code?: string }).code).toBe("LOGIN_REQUIRED");
    cookieJar.set("jb8-user", "aming-test-token");
  });

  it("校验：评分越界 400；内容过短 400；含链接 400；未知平台 404（昵称取会话，不再校验客户端 displayName）", async () => {
    const route = await import("@/app/api/platform-reviews/route");
    const badRating = await call(route.POST(post({ slug: "binance", rating: 6, body: "很好用，推荐大家试试", displayName: "阿明" })));
    expect(badRating.status).toBe(400);
    const short = await call(route.POST(post({ slug: "binance", rating: 5, body: "好", displayName: "阿明" })));
    expect(short.status).toBe(400);
    const link = await call(route.POST(post({ slug: "binance", rating: 5, body: "很好用，见 https://example.com", displayName: "阿明" })));
    expect(link.status).toBe(400);
    const unknown = await call(route.POST(post({ slug: "no-such", rating: 5, body: "很好用，推荐大家试试", displayName: "阿明" })));
    expect(unknown.status).toBe(404);
  });

  it("提交为 pending：不计入综合评分；审核通过后计入分布；满 5 条后计入平均分", async () => {
    const route = await import("@/app/api/platform-reviews/route");
    const ok = await call(
      route.POST(post({ slug: "binance", rating: 5, body: "界面清晰，出入金顺畅，推荐使用。", displayName: "阿明" })),
    );
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe("pending_review");
    const before = await call(route.GET(req("http://localhost/api/platform-reviews?slug=binance")));
    // pending 不计入；P0-2 新规则：无 approved 真实评价时汇总为 average null / 0 条 / 全零分布（前台显示评价不足）。
    expect((before.body.summary as { count: number }).count).toBe(0);
    expect((before.body.summary as { average: number | null }).average).toBeNull();
    expect((before.body.summary as { distribution: Record<string, number> }).distribution["5"]).toBe(0);
    expect((before.body.reviews as unknown[]).length).toBe(0);
    db.exec("UPDATE platform_reviews SET status = 'approved' WHERE platform_slug = 'binance'");
    const after = await call(route.GET(req("http://localhost/api/platform-reviews?slug=binance")));
    const summary = after.body.summary as { average: number | null; count: number; distribution: Record<string, number> };
    expect(summary.count).toBe(1);
    // 1 条 <5 条：平均分仍为 null（评价不足），分布已计入。
    expect(summary.average).toBeNull();
    expect(summary.distribution["5"]).toBe(1);
    expect((after.body.reviews as { rating: number }[])[0].rating).toBe(5);
    // 再补 4 条 approved（4/5/4/5）：满 5 条后真实平均分 4.6、分布 5 星 3 条 + 4 星 2 条。
    db.exec(
      "INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status) VALUES " +
        "('rv-b', 'binance', 4, '补充评价：功能齐全，客服响应及时。', '用户B', 'approved')," +
        "('rv-c', 'binance', 5, '补充评价：出入金速度快，体验很好。', '用户C', 'approved')," +
        "('rv-d', 'binance', 4, '补充评价：界面友好，新手也能上手。', '用户D', 'approved')," +
        "('rv-e', 'binance', 5, '补充评价：币种丰富，交易深度足够。', '用户E', 'approved')",
    );
    const after5 = await call(route.GET(req("http://localhost/api/platform-reviews?slug=binance")));
    const summary5 = after5.body.summary as { average: number | null; count: number; distribution: Record<string, number> };
    expect(summary5.count).toBe(5);
    expect(summary5.average).toBe(4.6);
    expect(summary5.distribution["5"]).toBe(3);
    expect(summary5.distribution["4"]).toBe(2);
  });

  it("60 秒内重复提交 429；24 小时内相同内容 409", async () => {
    const route = await import("@/app/api/platform-reviews/route");
    const again = await call(
      route.POST(post({ slug: "binance", rating: 4, body: "另一条不同的评价内容，足够长。", displayName: "阿明" })),
    );
    expect(again.status).toBe(429);
    // 把已有行的 created_at 推到 2 小时前：60 秒规则放过，24 小时相同内容规则命中。
    db.exec("UPDATE platform_reviews SET created_at = datetime('now', '-2 hours')");
    const dup = await call(
      route.POST(post({ slug: "binance", rating: 5, body: "界面清晰，出入金顺畅，推荐使用。", displayName: "阿明" })),
    );
    expect(dup.status).toBe(409);
  });

  it("有用：首次 +1，再次 409 不重复计数；举报 200；管理员回复需登录", async () => {
    const route = await import("@/app/api/platform-reviews/route");
    const list = await call(route.GET(req("http://localhost/api/platform-reviews?slug=binance")));
    const id = (list.body.reviews as { id: string }[])[0].id;
    const helpful = await import("@/app/api/platform-reviews/[id]/helpful/route");
    const first = await call(helpful.POST(req("", { method: "POST" }), ctx({ id })));
    expect(first.status).toBe(200);
    expect(first.body.helpfulCount).toBe(1);
    const second = await call(helpful.POST(req("", { method: "POST" }), ctx({ id })));
    expect(second.status).toBe(409);
    const report = await import("@/app/api/platform-reviews/[id]/report/route");
    const rep = await call(report.POST(post({ reason: "疑似广告内容" }), ctx({ id })));
    expect(rep.status).toBe(200);
    const reply = await import("@/app/api/platform-reviews/[id]/reply/route");
    const noAuth = await call(reply.POST(post({ body: "感谢反馈" }), ctx({ id })));
    expect(noAuth.status).toBe(401);
  });
});

describe("资讯评论", () => {
  it("提交为 pending 不展示；审核通过后可读；有用去重", async () => {
    const route = await import("@/app/api/news-comments/route");
    const ok = await call(
      route.POST(post({ slug: "welcome", body: "这篇公告写得很清楚，期待后续更新内容。", displayName: "小李" })),
    );
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe("pending_review");
    const before = await call(route.GET(req("http://localhost/api/news-comments?slug=welcome")));
    expect((before.body.comments as unknown[]).length).toBe(0);
    db.exec("UPDATE news_comments SET status = 'approved' WHERE article_slug = 'welcome'");
    const after = await call(route.GET(req("http://localhost/api/news-comments?slug=welcome")));
    const comments = after.body.comments as { id: string; body: string }[];
    expect(comments.length).toBe(1);
    expect(comments[0].body).toContain("公告写得很清楚");
    const helpful = await import("@/app/api/news-comments/[id]/helpful/route");
    const first = await call(helpful.POST(req("", { method: "POST" }), ctx({ id: comments[0].id })));
    expect(first.status).toBe(200);
    const second = await call(helpful.POST(req("", { method: "POST" }), ctx({ id: comments[0].id })));
    expect(second.status).toBe(409);
  });
});

describe("评分汇总纯函数", () => {
  it("空列表 / <5 条 → average null、count 为真实数、分布为真实分布；opts 默认值不再影响结果；≥5 条按真实平均分", async () => {
    const { summarizeRatings, validateRating, validateReviewBody } = await import("@/lib/reviews");
    // P0-2 新规则（用户 2026-11-30 决定，取代 2026-11-27 默认 10×5★）：<5 条 approved
    // 真实评价时前台显示"评价不足"，不再回落默认 5.0/10 条。
    expect(summarizeRatings([])).toEqual({
      average: null,
      count: 0,
      distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    });
    // 后台默认值参数保留仅为调用兼容，已被忽略。
    expect(summarizeRatings([], { defaultRating: 4.5, defaultReviewCount: 20 })).toEqual({
      average: null,
      count: 0,
      distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    });
    const s = summarizeRatings([{ rating: 5 }, { rating: 4 }, { rating: 3 }]);
    expect(s.average).toBeNull();
    expect(s.count).toBe(3);
    expect(s.distribution).toEqual({ 1: 0, 2: 0, 3: 1, 4: 1, 5: 1 });
    const s5 = summarizeRatings([{ rating: 5 }, { rating: 4 }, { rating: 3 }, { rating: 5 }, { rating: 4 }]);
    expect(s5.average).toBe(4.2);
    expect(s5.count).toBe(5);
    expect(s5.distribution).toEqual({ 1: 0, 2: 0, 3: 1, 4: 2, 5: 2 });
    expect(validateRating(0)).not.toBeNull();
    expect(validateRating(3)).toBeNull();
    expect(validateReviewBody("短")).not.toBeNull();
    expect(validateReviewBody("这是一条有效的评价内容。")).toBeNull();
  });
});
