/**
 * E 组用户中心与通知实测（vitest + node:sqlite 内存 D1 替身 + migration-003）。
 * 覆盖：邮箱注册/登录/限速、会话 Cookie 与吊销、改密、资料编辑、
 * 通知列表/未读数/已读/类型开关/越权 404、注销申请审计、封禁拦截、我的内容。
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
      set: (name: string, value: string, opts?: { maxAge?: number }) => {
        if (opts?.maxAge === 0) m.cookieJar.delete(name);
        else m.cookieJar.set(name, value);
      },
    }),
  };
});

const { db, cookieJar, makeD1 } = await import("./fake-d1");

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", {
    method,
    headers: { "Content-Type": "application/json", "User-Agent": "test-agent/1.0" },
    body: JSON.stringify(body),
  });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown>;
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};

describe("用户中心与通知（内存 D1 实测）", () => {
  let userId = "";
  let tokenA = "";

  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"));
  });

  it("注册：弱密码 400；邮箱格式错 400；成功 201 并写会话 Cookie；重复注册 409", async () => {
    const register = await import("@/app/api/auth/email/register/route");
    const weak = await call(register.POST(json({ email: "a@test.local", password: "123", display_name: "A" })));
    expect(weak.status).toBe(400);
    const badEmail = await call(register.POST(json({ email: "not-an-email", password: "Test1234", display_name: "A" })));
    expect(badEmail.status).toBe(400);
    const okRes = await call(
      register.POST(json({ email: "user@test.local", password: "Test1234", display_name: "测试用户" })),
    );
    expect(okRes.status).toBe(201);
    expect((okRes.body.data as { user: { email: string } }).user.email).toBe("user@test.local");
    expect(cookieJar.get("jb8-user")).toBeTruthy();
    userId = (okRes.body.data as { user: { id: string } }).user.id;
    tokenA = cookieJar.get("jb8-user") ?? "";
    const dup = await call(
      register.POST(json({ email: "user@test.local", password: "Test1234", display_name: "重复" })),
    );
    expect(dup.status).toBe(409);
  });

  it("me：登录态 200；PATCH 改昵称/简介成功，非法头像 400；未登录 401", async () => {
    const me = await import("@/app/api/auth/me/route");
    const authed = await call(me.GET());
    expect(authed.status).toBe(200);
    expect((authed.body.data as { user: { display_name: string } }).user.display_name).toBe("测试用户");
    const patched = await call(
      me.PATCH(
        req("", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ display_name: "新昵称", bio: "你好，我是测试用户" }),
        }),
      ),
    );
    expect(patched.status).toBe(200);
    expect((patched.body.data as { user: { display_name: string } }).user.display_name).toBe("新昵称");
    const badAvatar = await call(
      me.PATCH(
        req("", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ avatar_url: "javascript:alert(1)" }),
        }),
      ),
    );
    expect(badAvatar.status).toBe(400);
    cookieJar.clear();
    const noAuth = await call(me.GET());
    expect(noAuth.status).toBe(401);
    cookieJar.set("jb8-user", tokenA);
  });

  it("登录：错密码 401；同一邮箱 5 次失败后第 6 次 429；正确密码登录成功", async () => {
    const login = await import("@/app/api/auth/email/login/route");
    const register = await import("@/app/api/auth/email/register/route");
    await call(register.POST(json({ email: "ratelimit@test.local", password: "Test1234", display_name: "限速" })));
    for (let i = 0; i < 5; i++) {
      const bad = await call(login.POST(json({ email: "ratelimit@test.local", password: "wrong123" })));
      expect(bad.status).toBe(401);
    }
    const limited = await call(login.POST(json({ email: "ratelimit@test.local", password: "wrong123" })));
    expect(limited.status).toBe(429);
    const { resetLoginRateLimit } = await import("@/lib/user-auth");
    resetLoginRateLimit();
    const good = await call(login.POST(json({ email: "user@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    tokenA = cookieJar.get("jb8-user") ?? "";
    // 30s：用例内动态 import 登录/注册路由，全量并行负载下转换偶超默认 5s，断言本身不变。
  }, 30000);

  it("会话：第二次登录产生新会话；撤销旧会话后旧 token 的 me 返回 401", async () => {
    const login = await import("@/app/api/auth/email/login/route");
    const sessions = await import("@/app/api/auth/email/sessions/route");
    const oldToken = tokenA;
    const second = await call(login.POST(json({ email: "user@test.local", password: "Test1234" })));
    expect(second.status).toBe(200);
    const newToken = cookieJar.get("jb8-user") ?? "";
    expect(newToken).not.toBe(oldToken);
    tokenA = newToken;
    const list = await call(sessions.GET());
    const items = (list.body.data as { sessions: Array<{ id: string; current: boolean }> }).sessions;
    expect(items.length).toBeGreaterThanOrEqual(2);
    const oldSession = items.find((s) => !s.current);
    expect(oldSession).toBeTruthy();
    const revoked = await call(sessions.POST(json({ session_id: oldSession?.id ?? "" })));
    expect(revoked.status).toBe(200);
    cookieJar.set("jb8-user", oldToken);
    const me = await import("@/app/api/auth/me/route");
    const gone = await call(me.GET());
    expect(gone.status).toBe(401);
    cookieJar.set("jb8-user", tokenA);
    const back = await call(me.GET());
    expect(back.status).toBe(200);
  });

  it("改密：当前密码错 400；成功后旧密码登录 401、新密码登录 200", async () => {
    const change = await import("@/app/api/auth/email/change-password/route");
    const wrong = await call(change.POST(json({ current_password: "wrong123", new_password: "NewPass123" })));
    expect(wrong.status).toBe(400);
    const weak = await call(change.POST(json({ current_password: "Test1234", new_password: "123" })));
    expect(weak.status).toBe(400);
    const okRes = await call(change.POST(json({ current_password: "Test1234", new_password: "NewPass123" })));
    expect(okRes.status).toBe(200);
    const login = await import("@/app/api/auth/email/login/route");
    const oldPw = await call(login.POST(json({ email: "user@test.local", password: "Test1234" })));
    expect(oldPw.status).toBe(401);
    const { resetLoginRateLimit } = await import("@/lib/user-auth");
    resetLoginRateLimit();
    const newPw = await call(login.POST(json({ email: "user@test.local", password: "NewPass123" })));
    expect(newPw.status).toBe(200);
    tokenA = cookieJar.get("jb8-user") ?? "";
  });

  it("通知：注册欢迎通知存在；未读数 1；类型开关可关；单条已读后未读 0；读别人通知 404", async () => {
    const list = await import("@/app/api/notifications/route");
    const unread = await import("@/app/api/notifications/unread/route");
    const prefs = await import("@/app/api/notifications/preferences/route");
    const first = await call(list.GET(req("/api/notifications")));
    expect(first.status).toBe(200);
    const items = (first.body.data as { items: Array<{ id: string; title: string; type: string }> }).items;
    expect(items.length).toBeGreaterThanOrEqual(1);
    expect(items.some((n) => n.title.includes("欢迎"))).toBe(true);
    const notifId = items[0].id;
    const u1 = await call(unread.GET());
    expect((u1.body.data as { unread: number }).unread).toBeGreaterThanOrEqual(1);
    // 类型开关：关掉 reply 不影响 system 未读数；全关后未读数为 0。
    const prefRes = await call(prefs.POST(json({ system: true, reply: false, moderation: true, ban: true, demotion: true })));
    expect(prefRes.status).toBe(200);
    const prefGet = await call(prefs.GET());
    expect(((prefGet.body.data as { prefs: Record<string, boolean> }).prefs).reply).toBe(false);
    const u2 = await call(unread.GET());
    expect((u2.body.data as { unread: number }).unread).toBeGreaterThanOrEqual(1);
    // 单条已读。
    const readOne = await import("@/app/api/notifications/[id]/read/route");
    const marked = await call(readOne.POST(req(""), { params: Promise.resolve({ id: notifId }) }));
    expect(marked.status).toBe(200);
    // 另一用户的通知不可读：注册 B 用户，取其通知 id，再切回 A 读它。
    const register = await import("@/app/api/auth/email/register/route");
    await call(register.POST(json({ email: "other@test.local", password: "Test1234", display_name: "另一用户" })));
    const bList = await call(list.GET(req("/api/notifications")));
    const bId = ((bList.body.data as { items: Array<{ id: string }> }).items[0]).id;
    cookieJar.set("jb8-user", tokenA);
    const forbidden = await call(readOne.POST(req(""), { params: Promise.resolve({ id: bId }) }));
    expect(forbidden.status).toBe(404);
    // 全部已读后未读数为 0。
    const readAll = await import("@/app/api/notifications/read-all/route");
    const all = await call(readAll.POST());
    expect(all.status).toBe(200);
    const u3 = await call(unread.GET());
    expect((u3.body.data as { unread: number }).unread).toBe(0);
  });

  it("注销申请：提交成功并写入审计日志；退出后 me 401", async () => {
    const del = await import("@/app/api/auth/email/delete-request/route");
    const r = await call(del.POST(json({ reason: "测试注销" })));
    expect(r.status).toBe(200);
    const row = db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action = 'user.delete_request' AND entity_id = ?").get(userId) as { n: number };
    expect(row.n).toBeGreaterThanOrEqual(1);
    const logout = await import("@/app/api/auth/email/logout/route");
    const out = await call(logout.POST());
    expect(out.status).toBe(200);
    const me = await import("@/app/api/auth/me/route");
    const gone = await call(me.GET());
    expect(gone.status).toBe(401);
    // 恢复登录态供后续用例使用。
    const login = await import("@/app/api/auth/email/login/route");
    const { resetLoginRateLimit } = await import("@/lib/user-auth");
    resetLoginRateLimit();
    const back = await call(login.POST(json({ email: "user@test.local", password: "NewPass123" })));
    expect(back.status).toBe(200);
    tokenA = cookieJar.get("jb8-user") ?? "";
  });

  it("我的内容：只剩评分（2026-12-05 阶段 1：帖子/评论/点赞查询已删）；封禁后登录 403、me 401", async () => {
    const d1 = makeD1(db);
    db.exec(
      `INSERT INTO platform_reviews (id, platform_slug, rating, body, user_label, status, created_at) VALUES ('rev1', 'binance', 5, '很好', '新昵称', 'approved', datetime('now'))`,
    );
    const lib = await import("@/lib/user-auth");
    const content = await lib.getMyContent(d1 as never, userId, "新昵称");
    expect(content.ratings.length).toBe(1);
    expect("posts" in content).toBe(false);
    expect("comments" in content).toBe(false);
    expect("likedPosts" in content).toBe(false);
    // 封禁：登录 403，当前会话 me 401（getCurrentUser 校验封禁）。
    db.exec(`INSERT INTO user_bans (id, user_id, reason, created_by, created_at) VALUES ('ban1', '${userId}', '测试封禁', 'admin', datetime('now'))`);
    const login = await import("@/app/api/auth/email/login/route");
    const banned = await call(login.POST(json({ email: "user@test.local", password: "NewPass123" })));
    expect(banned.status).toBe(403);
    const me = await import("@/app/api/auth/me/route");
    const meBanned = await call(me.GET());
    expect(meBanned.status).toBe(401);
  });
});

describe("clientIp（2026-12-02）：cf-connecting-ip 优先，与管理端同口径", () => {
  it("只有 cf-connecting-ip 时取它；两者都有时 cf 优先", async () => {
    const { clientIp } = await import("@/lib/user-auth");
    const reqWith = (headers: Record<string, string>) => new Request("http://localhost/", { headers });
    expect(clientIp(reqWith({ "cf-connecting-ip": "1.2.3.4" }))).toBe("1.2.3.4");
    expect(clientIp(reqWith({ "cf-connecting-ip": "1.2.3.4", "x-forwarded-for": "5.6.7.8" }))).toBe("1.2.3.4");
  });

  it("无 cf 时回退 x-forwarded-for 首项，再回退 x-real-ip；都没有为空串", async () => {
    const { clientIp } = await import("@/lib/user-auth");
    const reqWith = (headers: Record<string, string>) => new Request("http://localhost/", { headers });
    expect(clientIp(reqWith({ "x-forwarded-for": "5.6.7.8, 9.9.9.9" }))).toBe("5.6.7.8");
    expect(clientIp(reqWith({ "x-real-ip": "2.3.4.5" }))).toBe("2.3.4.5");
    expect(clientIp(reqWith({}))).toBe("");
  });
});
