/**
 * 趣社区 P0-3 实测（vitest + node:sqlite 内存 D1 替身）。
 * 加载 database/d1-schema.sql + migration-003-v38.sql + migration-004-points.sql
 * + migration-007-locale-columns.sql（community_posts.locale 列，发帖 INSERT 写入；
 * F 组 2026-11-26 补：发帖时记录语言）。
 * 覆盖：发帖/审核/屏蔽词、点赞去重与浏览去重、评论回复、搜索、官方帖、
 * 签到与连续奖励、积分与每日上限、V5 免审、封禁（吊销会话）、举报处理、
 * 后台积分/等级手动调整与审计、置顶横幅未配置隐藏。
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

const { db, cookieJar } = await import("./fake-d1");
const { sha256Hex } = await import("@/lib/auth");

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const post = (body: unknown) => req("", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as Record<string, unknown>;
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });
const data = (b: Record<string, unknown>) => b.data as Record<string, unknown>;

async function makeUser(id: string, email: string, name: string): Promise<string> {
  db.exec(`INSERT OR IGNORE INTO users (id, provider, provider_id, email, display_name) VALUES ('${id}', 'google', '${id}', '${email}', '${name}')`);
  const token = `token-${id}-${Date.now()}`;
  const hash = await sha256Hex(token);
  db.exec(
    `INSERT INTO user_sessions (id, user_id, token_hash, expires_at) VALUES ('sess-${id}', '${id}', '${hash}', '2099-01-01T00:00:00.000Z')`,
  );
  return token;
}
function asUser(token: string) {
  cookieJar.set("jb8-user", token);
}
async function adminAdjustPoints(userId: string, change: number, reason: string) {
  const route = await import("@/app/api/admin/community/points/adjust/route");
  return call(route.POST(post({ user_id: userId, change, reason })));
}

describe("趣社区 P0-3（积分/签到/等级）", () => {
  let user1 = "";
  let user2 = "";
  let user3 = "";
  let postId = "";

  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-004-points.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-007-locale-columns.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const created = await call(setup.POST(post({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    expect(created.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const logged = await call(login.POST(post({ email: "admin@test.local", password: "Test1234" })));
    expect(logged.status).toBe(200);
    user1 = await makeUser("u1", "u1@test.local", "阿明");
    user2 = await makeUser("u2", "u2@test.local", "小红");
    user3 = await makeUser("u3", "u3@test.local", "老王");
  });

  it("migration-004：等级 10 档、积分默认规则、社区设置默认先发后审", async () => {
    const levels = db.prepare("SELECT COUNT(*) AS n FROM level_config").get() as { n: number };
    expect(levels.n).toBe(10);
    const v5 = db.prepare("SELECT min_points AS m FROM level_config WHERE level = 5").get() as { m: number };
    expect(v5.m).toBe(1000);
    const cfg = db.prepare("SELECT checkin_points AS c, daily_cap AS d FROM points_config WHERE id = 'default'").get() as { c: number; d: number };
    expect(cfg.c).toBe(10);
    expect(cfg.d).toBe(100);
    const settings = db.prepare("SELECT review_mode AS r FROM community_settings WHERE id = 'default'").get() as { r: string };
    expect(settings.r).toBe("post");
  });

  it("未登录发帖 401；登录发帖 201 已发布并记 20 积分；列表与站内搜索即时可查", async () => {
    const route = await import("@/app/api/community/posts/route");
    cookieJar.delete("jb8-user");
    const anon = await call(route.POST(post({ title: "匿名帖", body: "内容足够长的内容", category: "daily" })));
    expect(anon.status).toBe(401);
    asUser(user1);
    const created = await call(route.POST(post({ title: "我的第一篇 Web3 分享", body: "今天体验了一个新的去中心化应用，界面清晰，值得推荐。", category: "daily", tags: ["Web3"] })));
    expect(created.status).toBe(201);
    postId = (data(created.body).post as { id: string }).id;
    expect(data(created.body).pointsAwarded).toBe(20);
    const list = await call(route.GET(req("http://localhost/api/community/posts?category=daily")));
    expect((data(list.body).items as unknown[]).length).toBe(1);
    const search = await import("@/app/api/community/search/route");
    const found = await call(search.GET(req("http://localhost/api/community/search?q=去中心化")));
    expect((data(found.body).items as unknown[]).length).toBe(1);
    // Google 未启用时不返回任何配置状态或提示文案，只用站内搜索。
    expect(data(found.body).google).toBeNull();
    expect(JSON.stringify(found.body)).not.toMatch(/configured|GOOGLE_|CSE|未配置|待配置|密钥/);
    // Google 已启用时也只返回跳转链接，不返回配置状态或 CSE ID 字段。
    db.exec("UPDATE community_settings SET google_cse_id = 'test-cse-id', google_cse_configured = 1 WHERE id = 'default'");
    const withGoogle = await call(search.GET(req("http://localhost/api/community/search?q=去中心化")));
    expect(Object.keys(data(withGoogle.body).google as Record<string, unknown>)).toEqual(["url"]);
    expect((data(withGoogle.body).google as { url: string }).url).toContain("cse.google.com/cse");
    expect(JSON.stringify(withGoogle.body)).not.toMatch(/configured|未配置|待配置|密钥/);
    db.exec("UPDATE community_settings SET google_cse_id = '', google_cse_configured = 0 WHERE id = 'default'");
    const me = await import("@/app/api/community/points/me/route");
    const points = await call(me.GET());
    expect((data(points.body) as { pointsTotal: number }).pointsTotal).toBe(20);
    expect((data(points.body) as { level: number }).level).toBe(1);
  });

  it("屏蔽词帖进待审不公开；点赞切换与浏览去重；评论与回复", async () => {
    const route = await import("@/app/api/community/posts/route");
    asUser(user1);
    // 把上条帖子的 created_at 推到 2 分钟前，绕开发帖 60 秒间隔。
    db.exec("UPDATE community_posts SET created_at = datetime('now', '-2 minutes')");
    const blocked = await call(route.POST(post({ title: "小心诈骗", body: "这是一个诈骗案例分享，请大家注意防范。", category: "daily" })));
    expect(blocked.status).toBe(202);
    expect((data(blocked.body).post as { status: string }).status).toBe("pending");
    const list = await call(route.GET(req("http://localhost/api/community/posts?category=daily")));
    expect((data(list.body).items as unknown[]).length).toBe(1); // 待审帖不公开

    const like = await import("@/app/api/community/posts/[id]/like/route");
    asUser(user2);
    const liked = await call(like.POST(req(""), ctx({ id: postId })));
    expect(liked.status).toBe(200);
    expect((data(liked.body) as { likesCount: number }).likesCount).toBe(1);
    const unliked = await call(like.POST(req(""), ctx({ id: postId })));
    expect((data(unliked.body) as { likesCount: number }).likesCount).toBe(0);
    await call(like.POST(req(""), ctx({ id: postId }))); // 再次点赞，作者只记一次被点赞积分
    const authorPoints = db.prepare("SELECT points_total AS t FROM user_points WHERE user_id = 'u1'").get() as { t: number };
    expect(authorPoints.t).toBe(22); // 发帖 20 + 被点赞 2（只计一次）

    const detail = await import("@/app/api/community/posts/[id]/route");
    const first = await call(detail.GET(req("http://localhost/x", { headers: { "user-agent": "test-ua" } }), ctx({ id: postId })));
    expect((data(first.body).post as { viewsCount: number }).viewsCount).toBe(1);
    const second = await call(detail.GET(req("http://localhost/x", { headers: { "user-agent": "test-ua" } }), ctx({ id: postId })));
    expect((data(second.body).post as { viewsCount: number }).viewsCount).toBe(1); // 同浏览者同日只计一次

    const comments = await import("@/app/api/community/posts/[id]/comments/route");
    asUser(user2);
    const c1 = await call(comments.POST(post({ body: "写得很好，学习了，感谢分享。" }), ctx({ id: postId })));
    expect(c1.status).toBe(201);
    const commentId = (data(c1.body).comment as { id: string }).id;
    db.exec("UPDATE community_comments SET created_at = datetime('now', '-1 minute')"); // 绕开评论 10 秒间隔
    const reply = await call(comments.POST(post({ body: "同感，补充一点自己的体验。", parent_id: commentId }), ctx({ id: postId })));
    expect(reply.status).toBe(201);
    const list2 = await call(comments.GET(req(""), ctx({ id: postId })));
    const items = data(list2.body).items as Array<{ replies: unknown[] }>;
    expect(items.length).toBe(1);
    expect(items[0].replies.length).toBe(1);
  });

  it("签到：首次 +10 积分；同日再签已签到；昨天签过则连续 2 天 +12", async () => {
    const checkin = await import("@/app/api/community/checkin/route");
    asUser(user1);
    const first = await call(checkin.POST());
    expect(first.status).toBe(201);
    expect((data(first.body) as { streak: number }).streak).toBe(1);
    expect((data(first.body) as { pointsAwarded: number }).pointsAwarded).toBe(10);
    const again = await call(checkin.POST());
    expect((data(again.body) as { alreadyToday: boolean }).alreadyToday).toBe(true);
    // u3：先补一条昨天的签到记录（streak=1），今天签到应连续 2 天、奖励 10+2。
    db.exec("INSERT INTO checkins (user_id, check_date, streak, points_awarded) VALUES ('u3', date('now', '-1 day'), 1, 10)");
    asUser(user3);
    const second = await call(checkin.POST());
    expect((data(second.body) as { streak: number }).streak).toBe(2);
    expect((data(second.body) as { pointsAwarded: number }).pointsAwarded).toBe(12);
  });

  it("先审后发模式：V5 发帖直接发布，V1 进待审", async () => {
    const settings = await import("@/app/api/admin/community/settings/route");
    const setPre = await call(settings.POST(post({ review_mode: "pre" })));
    expect(setPre.status).toBe(200);
    // u2 手动加 1000 分 → 累计 1000+（评论已得 10 分）→ V5。
    const adj = await adminAdjustPoints("u2", 1000, "测试升级");
    expect(adj.status).toBe(200);
    expect((data(adj.body) as { level: number }).level).toBe(5);
    const route = await import("@/app/api/community/posts/route");
    asUser(user2);
    const v5post = await call(route.POST(post({ title: "V5 用户的分享", body: "我是 V5 用户，先审后发模式下也应直接发布。", category: "deals" })));
    expect(v5post.status).toBe(201);
    expect((data(v5post.body).post as { status: string }).status).toBe("published");
    asUser(user1);
    db.exec("UPDATE community_posts SET created_at = datetime('now', '-2 minutes') WHERE author_user_id = 'u1'");
    const v1post = await call(route.POST(post({ title: "V1 用户的分享", body: "我是 V1 用户，先审后发模式下应进待审队列。", category: "deals" })));
    expect(v1post.status).toBe(202);
    expect((data(v1post.body).post as { status: string }).status).toBe("pending");
    // 恢复先发后审，避免影响后续测试。
    await call(settings.POST(post({ review_mode: "post" })));
  });

  it("官方帖：official 接口返回官方置顶帖；收藏与我的收藏", async () => {
    db.exec(
      "INSERT INTO community_posts (id, category, title, body, author_user_id, author_label, status, official, pinned_home, created_at) VALUES ('official-a1', 'home', '官方公告：欢迎来到趣社区', '这是官方公告正文。', '', 'JB8.ai 官方', 'published', 1, 1, '2026-11-25T10:00:00.000Z')",
    );
    const official = await import("@/app/api/community/official/route");
    const r = await call(official.GET(req("http://localhost/api/community/official")));
    expect((data(r.body).items as Array<{ id: string }>).map((p) => p.id)).toContain("official-a1");
    const fav = await import("@/app/api/community/posts/[id]/favorite/route");
    asUser(user1);
    const f1 = await call(fav.POST(req(""), ctx({ id: postId })));
    expect((data(f1.body) as { favorited: boolean }).favorited).toBe(true);
    const mine = await import("@/app/api/community/mine/route");
    const m = await call(mine.GET(req("http://localhost/api/community/mine?type=favorites")));
    expect((data(m.body).items as Array<{ id: string }>).map((p) => p.id)).toContain(postId);
  });

  it("举报成立扣 20 分并通知作者；后台审核下架扣违规分并记审计", async () => {
    const report = await import("@/app/api/community/posts/[id]/report/route");
    asUser(user3);
    const rep = await call(report.POST(post({ reason: "内容疑似违规" }), ctx({ id: postId })));
    expect(rep.status).toBe(201);
    const reportId = (db.prepare("SELECT id FROM community_reports WHERE target_id = ?").get(postId) as { id: string }).id;
    const before = (db.prepare("SELECT points_available AS a FROM user_points WHERE user_id = 'u1'").get() as { a: number }).a;
    const resolve = await import("@/app/api/admin/community/reports/[id]/resolve/route");
    const resolved = await call(resolve.POST(post({ action: "upheld" }), ctx({ id: reportId })));
    expect(resolved.status).toBe(200);
    const after = (db.prepare("SELECT points_available AS a FROM user_points WHERE user_id = 'u1'").get() as { a: number }).a;
    expect(after).toBe(before - 20);

    const pendingId = (db.prepare("SELECT id FROM community_posts WHERE author_user_id = 'u1' AND status = 'pending' LIMIT 1").get() as { id: string }).id;
    const moderate = await import("@/app/api/admin/community/posts/[id]/moderate/route");
    const noReason = await call(moderate.POST(post({ action: "reject" }), ctx({ id: pendingId })));
    expect(noReason.status).toBe(400); // 下架须填原因
    const rejected = await call(moderate.POST(post({ action: "reject", reason: "含屏蔽词" }), ctx({ id: pendingId })));
    expect(rejected.status).toBe(200);
    const audits = db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE entity = 'community_post'").get() as { n: number };
    expect(audits.n).toBeGreaterThan(0);
  });

  it("封禁用户：吊销全部会话，之后发帖 403；解封后恢复", async () => {
    const bans = await import("@/app/api/admin/community/bans/route");
    const created = await call(bans.POST(post({ kind: "user", user_id: "u3", reason: "测试封禁" })));
    expect(created.status).toBe(201);
    const sess = db.prepare("SELECT revoked_at AS r FROM user_sessions WHERE user_id = 'u3'").get() as { r: string | null };
    expect(sess.r).not.toBeNull();
    // 封禁已吊销旧会话；为验证封禁拦截本身，给 u3 建一个新会话
    //（模拟登录未查封禁的情形；登录入口应由 E 组补封禁校验，见汇报）。
    const freshToken = `token-u3-fresh-${Date.now()}`;
    const freshHash = await sha256Hex(freshToken);
    db.exec(
      `INSERT INTO user_sessions (id, user_id, token_hash, expires_at) VALUES ('sess-u3-fresh', 'u3', '${freshHash}', '2099-01-01T00:00:00.000Z')`,
    );
    const route = await import("@/app/api/community/posts/route");
    asUser(freshToken);
    const blocked = await call(route.POST(post({ title: "封禁后发帖", body: "应被拒绝的内容，足够长。", category: "daily" })));
    expect(blocked.status).toBe(403);
    const banId = (db.prepare("SELECT id FROM user_bans WHERE user_id = 'u3'").get() as { id: string }).id;
    const revoke = await import("@/app/api/admin/community/bans/[id]/revoke/route");
    const ok = await call(revoke.POST(post({ kind: "user" }), ctx({ id: banId })));
    expect(ok.status).toBe(200);
    // 解封后会话仍被吊销（须重新登录），这是符合预期的安全行为：仅验证封禁记录已解除。
    const banRow = db.prepare("SELECT revoked_at AS r FROM user_bans WHERE id = ?").get(banId) as { r: string | null };
    expect(banRow.r).not.toBeNull();
  });

  it("手动加减分须填原因；手动降级锁定等级，解除锁定后恢复自动", async () => {
    const noReason = await adminAdjustPoints("u1", 50, "");
    expect(noReason.status).toBe(400);
    const withReason = await adminAdjustPoints("u1", 50, "活动奖励");
    expect(withReason.status).toBe(200);
    const levels = await import("@/app/api/admin/community/levels/adjust/route");
    const demote = await call(levels.POST(post({ user_id: "u2", level: 1, reason: "违规降级测试" })));
    expect(demote.status).toBe(200);
    // u2 累计已超 1000 分，但手动锁定后自动升级不再把它升回去。
    await adminAdjustPoints("u2", 10, "锁定验证");
    const me = await import("@/app/api/community/points/me/route");
    asUser(user2);
    const locked = await call(me.GET());
    expect((data(locked.body) as { level: number }).level).toBe(1);
    expect((data(locked.body) as { manualLock: boolean }).manualLock).toBe(true);
    const unlock = await call(levels.POST(post({ user_id: "u2", level: null, reason: "恢复自动" })));
    expect(unlock.status).toBe(200);
    const restored = await call(me.GET());
    expect((data(restored.body) as { level: number }).level).toBeGreaterThanOrEqual(5);
  });

  it("等级接口返回 10 档；置顶横幅未配置时 GET 返回 null；积分明细可查", async () => {
    const levels = await import("@/app/api/community/levels/route");
    const r = await call(levels.GET());
    expect((data(r.body).items as unknown[]).length).toBe(10);
    const banner = await import("@/app/api/community/banner/route");
    const b = await call(banner.GET(req("http://localhost/api/community/banner")));
    expect((data(b.body) as { banner: unknown }).banner).toBeNull();
    const ledger = await import("@/app/api/admin/community/points/ledger/route");
    const l = await call(ledger.GET(req("http://localhost/api/admin/community/points/ledger?user_id=u1")));
    expect((data(l.body) as { total: number }).total).toBeGreaterThan(0);
  });

  it("后台编辑帖子（F 组 2026-11-26）：PATCH 改标题/正文/语言须填原因，记审计并通知作者；删除须填原因且软删除", async () => {
    const route = await import("@/app/api/community/posts/route");
    asUser(user1);
    db.exec("UPDATE community_posts SET created_at = datetime('now', '-2 minutes')");
    const created = await call(route.POST(post({ title: "待编辑的帖子", body: "原始正文内容足够长。", category: "daily" })));
    expect(created.status).toBe(201);
    const id = (data(created.body).post as { id: string }).id;
    expect((data(created.body).post as { locale: string }).locale).toBe("zh-CN");
    const patchRoute = await import("@/app/api/admin/community/posts/[id]/route");
    const patchReq = (body: unknown) =>
      req("", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const noReason = await call(patchRoute.PATCH(patchReq({ title: "改后标题" }), ctx({ id })));
    expect(noReason.status).toBe(400);
    const badLocale = await call(patchRoute.PATCH(patchReq({ locale: "xx", reason: "改语言" }), ctx({ id })));
    expect(badLocale.status).toBe(400);
    const edited = await call(patchRoute.PATCH(
      patchReq({ title: "改后标题", body: "改后正文内容足够长。", locale: "en", reason: "修正错别字" }),
      ctx({ id }),
    ));
    expect(edited.status).toBe(200);
    const editedPost = data(edited.body).post as { title: string; body: string; locale: string };
    expect(editedPost.title).toBe("改后标题");
    expect(editedPost.body).toBe("改后正文内容足够长。");
    expect(editedPost.locale).toBe("en");
    const auditRow = db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'community.post.edit' AND entity_id = ?").get(id) as { n: number };
    expect(auditRow.n).toBe(1);
    const editNotif = db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id = 'u1' AND type = 'moderation' AND title LIKE '%已被管理员编辑%'").get() as { n: number };
    expect(editNotif.n).toBe(1);
    const modRoute = await import("@/app/api/admin/community/posts/[id]/moderate/route");
    const delNoReason = await call(modRoute.POST(post({ action: "delete" }), ctx({ id })));
    expect(delNoReason.status).toBe(400);
    const deleted = await call(modRoute.POST(post({ action: "delete", reason: "违规内容" }), ctx({ id })));
    expect(deleted.status).toBe(200);
    const list = await call(route.GET(req("http://localhost/api/community/posts?category=daily")));
    expect((data(list.body).items as Array<{ id: string }>).some((p) => p.id === id)).toBe(false);
    const delNotif = db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id = 'u1' AND type = 'moderation' AND title LIKE '%已被删除%'").get() as { n: number };
    expect(delNotif.n).toBe(1);
  });
});

describe("clientIpFromHeaders（2026-12-02）：cf-connecting-ip 优先，与管理端同口径", () => {
  it("只有 cf-connecting-ip 时取它；两者都有时 cf 优先", async () => {
    const { clientIpFromHeaders } = await import("@/lib/community");
    const reqWith = (headers: Record<string, string>) => new Request("http://localhost/", { headers });
    expect(clientIpFromHeaders(reqWith({ "cf-connecting-ip": "1.2.3.4" }))).toBe("1.2.3.4");
    expect(clientIpFromHeaders(reqWith({ "cf-connecting-ip": "1.2.3.4", "x-forwarded-for": "5.6.7.8" }))).toBe("1.2.3.4");
  });

  it("无 cf 时回退 x-forwarded-for 首项，再回退 x-real-ip；都没有为空串", async () => {
    const { clientIpFromHeaders } = await import("@/lib/community");
    const reqWith = (headers: Record<string, string>) => new Request("http://localhost/", { headers });
    expect(clientIpFromHeaders(reqWith({ "x-forwarded-for": "5.6.7.8, 9.9.9.9" }))).toBe("5.6.7.8");
    expect(clientIpFromHeaders(reqWith({ "x-real-ip": "2.3.4.5" }))).toBe("2.3.4.5");
    expect(clientIpFromHeaders(reqWith({}))).toBe("");
  });
});
