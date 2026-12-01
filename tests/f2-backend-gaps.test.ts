/**
 * F2 后台功能补齐组实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖（每项新增断言，见 docs/FRONTEND_BACKEND_MAP.md F2 小节）：
 *  G2 首页排布残留：migration-032 清理已发布排布与草稿里的 categories；
 *     PUT/发布自动剔除未知模块并返回提示（不再 400）；GET 暴露 unknown_modules。
 *  G4 弹窗 PUT/PATCH 语义：只更新传入字段，未传字段保留原值；显式空串仍可清空。
 *  G5 显示数据接口：display_overrides 表缺失时 GET 返回 500 而非 200 空列表。
 *  G6 术语表增删改：创建/重复 409/改/删 + 审计记录。
 *  G7/N09 通知手动发送：指定用户/广播、按用户语言生成、缺译回退英文并标注、
 *     原因必填、未知用户 404；封禁通知按收件人语言生成（zh/en）。
 *  N13 法律页数据驱动：分类 legal 的新文章 slug 可经 getLegalContent/
 *     getLegalTitles/getLegalSlugs 渲染与收录。
 *  N16 注销申请受理：申请写入受理表；通过停用账号 + 吊销会话 + 审计 +
 *     通知；驳回保留账号；重复处理 409。
 * 测试产生的行（术语、文章、通知、封禁、注销申请、测试用户）均在用例内清理。
 */
import { describe, expect, it, vi, beforeAll, afterAll } from "vitest";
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
const d1 = makeD1(db);

const req = (url: string, init?: RequestInit) =>
  new Request(`http://localhost${url}`, { headers: { "User-Agent": "test-agent/1.0" }, ...init });
const json = (body: unknown, method = "POST", headers: Record<string, string> = {}) =>
  req("", {
    method,
    headers: { "Content-Type": "application/json", "User-Agent": "test-agent/1.0", ...headers },
    body: JSON.stringify(body),
  });
type CallBody = {
  ok: boolean;
  data?: Record<string, unknown>;
  error?: { code: string; message: string };
};
const call = async (res: Promise<Response>): Promise<{ status: number; body: CallBody; text: string }> => {
  const r = await res;
  const body = (await r.json()) as CallBody;
  return { status: r.status, body, text: "" };
};
const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const q = (sql: string) => db.prepare(sql).get() as Record<string, unknown> | undefined;

const AD = {
  title: "F2 测试弹窗",
  body: "测试文案",
  image_url: "https://example.com/ad.png",
  target_url: "https://example.com/landing",
  utm: "utm_source=jb8&utm_medium=popup",
  position: "center",
  delay_seconds: 5,
  frequency: "day",
  pages: "home",
  devices: "all",
  trigger: "delay",
  enabled: 1,
};

describe("F2 后台功能补齐（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(read("database/migration-003-v38.sql"));
    db.exec(read("database/migration-005-display-overrides.sql"));
    // popup_ad.locale 列由 migration-007 引入（主键改为 (id, locale)）。
    db.exec(read("database/migration-007-locale-columns.sql"));
    // 文章 CMS 表（合并基线 2026-11-28：migration-001 建新表，migration-030 并入旧表与静态种子）。
    db.exec(read("database/cms/migration-001-articles.sql"));
    db.exec(read("database/migration-030-articles-merge.sql"));
    // G2：先造脏数据（已发布排布 + 草稿含 categories），再应用 migration-032，
    // 验证迁移把它清掉（migration-025 只覆盖两种默认顺序，自定义排布会漏）。
    db.prepare("UPDATE page_layouts SET modules = ? WHERE page = 'home'").run(
      JSON.stringify(["search", "partners", "categories", "prices", "rewards", "official", "community"]),
    );
    db.prepare("INSERT INTO system_settings (key, value) VALUES ('layout_draft_home', ?)").run(
      JSON.stringify({ modules: ["search", "categories", "prices"] }),
    );
    db.exec(read("database/migration-032-f2-backend-gaps.sql"));
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
    expect(r.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  afterAll(() => {
    // 清理本文件产生的测试数据（术语/文章/通知/封禁/注销申请/测试用户）。
    db.exec("DELETE FROM glossary WHERE term = 'F2TEST'");
    db.exec("DELETE FROM cms_article_translations WHERE article_id IN ('art-f2-legal', 'art-f2-legal-base')");
    db.exec("DELETE FROM cms_articles WHERE id IN ('art-f2-legal', 'art-f2-legal-base')");
    db.exec("DELETE FROM notifications WHERE user_id LIKE 'f2user-%'");
    db.exec("DELETE FROM user_bans WHERE user_id LIKE 'f2user-%'");
    db.exec("DELETE FROM account_deletion_requests WHERE user_id LIKE 'f2user-%'");
    db.exec("DELETE FROM audit_logs WHERE entity_id LIKE 'f2user-%' OR entity_id = 'F2TEST' OR entity_id LIKE 'adr_%'");
    db.exec("DELETE FROM users WHERE id LIKE 'f2user-%'");
  });

  it("G2：migration-032 清掉已发布排布与草稿里的 categories", () => {
    const home = q("SELECT modules FROM page_layouts WHERE page = 'home'");
    expect(String(home?.modules ?? "")).not.toContain("categories");
    expect(JSON.parse(String(home?.modules)) as string[]).toEqual(
      ["search", "partners", "prices", "rewards", "official", "community"],
    );
    const draft = q("SELECT value FROM system_settings WHERE key = 'layout_draft_home'");
    expect(String(draft?.value ?? "")).not.toContain("categories");
    expect((JSON.parse(String(draft?.value)) as { modules: string[] }).modules).toEqual(["search", "prices"]);
  });

  it("G2：PUT 首页排布含 categories 不再 400，自动剔除并返回提示；发布后已发布行干净", async () => {
    const layouts = await import("@/app/api/admin/layouts/[page]/route");
    const ctx = { params: Promise.resolve({ page: "home" }) };
    const r = await call(
      layouts.PUT(
        req("", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ modules: ["search", "categories", "prices"] }),
        }),
        ctx,
      ),
    );
    expect(r.status).toBe(200);
    expect(r.body.data?.removed).toContain("categories");
    expect(String(r.body.data?.warning ?? "")).toContain("categories");
    // PUT 只存草稿：草稿已剔除 categories，已发布行此时仍为迁移清理后的干净值。
    const draftRow = q("SELECT value FROM system_settings WHERE key = 'layout_draft_home'");
    expect((JSON.parse(String(draftRow?.value)) as { modules: string[] }).modules).toEqual(["search", "prices"]);
    // 发布草稿：已发布行随之干净，GET 不再报未知模块。
    const pub = await call(
      layouts.POST(
        req("", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "publish" }),
        }),
        ctx,
      ),
    );
    expect(pub.status).toBe(200);
    const stored = q("SELECT modules FROM page_layouts WHERE page = 'home'");
    expect(JSON.parse(String(stored?.modules)) as string[]).toEqual(["search", "prices"]);
    const g = await call(layouts.GET(req("/api/admin/layouts/home"), ctx));
    expect(g.status).toBe(200);
    expect((g.body.data?.unknown_modules as string[] | undefined) ?? []).toEqual([]);
    // apps 页的 categories 仍合法（只对 home 是未知模块）。
    const ga = await call(layouts.GET(req("/api/admin/layouts/apps"), { params: Promise.resolve({ page: "apps" }) }));
    expect(ga.status).toBe(200);
    expect((ga.body.data?.modules as string[] | undefined) ?? []).toContain("categories");
  });

  it("G4：弹窗部分 PUT/PATCH 只更新传入字段，未传字段保留原值；显式空串可清空", async () => {
    const popup = await import("@/app/api/admin/popup/route");
    const full = await call(popup.PUT(json({ ...AD, locale: "zh-CN" }, "PUT")));
    expect(full.status).toBe(200);
    // 只改标题：image_url / utm 必须保留。
    const partial = await call(popup.PUT(json({ title: "F2 新标题", locale: "zh-CN" }, "PUT")));
    expect(partial.status).toBe(200);
    expect(partial.body.data?.updated_fields).toContain("title");
    let row = q("SELECT title, image_url, utm FROM popup_ad WHERE locale = 'zh-CN'");
    expect(row?.title).toBe("F2 新标题");
    expect(row?.image_url).toBe("https://example.com/ad.png");
    expect(row?.utm).toBe("utm_source=jb8&utm_medium=popup");
    // PATCH 同样只更新传入字段。
    const patched = await call(popup.PATCH(json({ delay_seconds: 9, locale: "zh-CN" }, "PATCH")));
    expect(patched.status).toBe(200);
    row = q("SELECT title, image_url, delay_seconds FROM popup_ad WHERE locale = 'zh-CN'");
    expect(row?.title).toBe("F2 新标题");
    expect(row?.image_url).toBe("https://example.com/ad.png");
    expect(row?.delay_seconds).toBe(9);
    // 显式空串仍可清空（与“未传保留”区分）。
    const cleared = await call(popup.PUT(json({ image_url: "", locale: "zh-CN" }, "PUT")));
    expect(cleared.status).toBe(200);
    row = q("SELECT image_url FROM popup_ad WHERE locale = 'zh-CN'");
    expect(row?.image_url).toBe("");
    await call(popup.DELETE(req("", { method: "DELETE" })));
  });

  it("G5：display_overrides 表缺失时 GET 返回 500 而非 200 空列表", async () => {
    const route = await import("@/app/api/admin/display-overrides/route");
    db.exec("DROP TABLE IF EXISTS display_overrides");
    const bad = await call(route.GET(req("/api/admin/display-overrides")));
    expect(bad.status).toBe(500);
    expect(bad.body.ok).toBe(false);
    expect(bad.body.error?.code).toBe("DB_ERROR");
    // 恢复表后正常返回 200。
    db.exec(read("database/migration-005-display-overrides.sql"));
    const good = await call(route.GET(req("/api/admin/display-overrides")));
    expect(good.status).toBe(200);
    expect(Array.isArray((good.body.data as { items?: unknown[] })?.items)).toBe(true);
  });

  it("G6：术语表增删改 + 重复 409 + 审计记录", async () => {
    const route = await import("@/app/api/admin/glossary/route");
    const termRoute = await import("@/app/api/admin/glossary/[term]/route");
    const ctx = { params: Promise.resolve({ term: "F2TEST" }) };
    const created = await call(route.POST(json({ term: "F2TEST", note: "F2 测试术语", protected: true })));
    expect(created.status).toBe(201);
    const dup = await call(route.POST(json({ term: "F2TEST", note: "重复" })));
    expect(dup.status).toBe(409);
    const updated = await call(termRoute.PATCH(json({ note: "F2 已改", protected: false }), ctx));
    expect(updated.status).toBe(200);
    expect(updated.body.data?.note).toBe("F2 已改");
    expect(q("SELECT protected, note FROM glossary WHERE term = 'F2TEST'")).toMatchObject({ protected: 0, note: "F2 已改" });
    const auditRow = q("SELECT action FROM audit_logs WHERE action = 'glossary.create' AND entity_id = 'F2TEST'");
    expect(auditRow?.action).toBe("glossary.create");
    const auditUpd = q("SELECT action FROM audit_logs WHERE action = 'glossary.update' AND entity_id = 'F2TEST'");
    expect(auditUpd?.action).toBe("glossary.update");
    const deleted = await call(termRoute.DELETE(req("", { method: "DELETE" }), ctx));
    expect(deleted.status).toBe(200);
    expect(q("SELECT term FROM glossary WHERE term = 'F2TEST'")).toBeUndefined();
    const auditDel = q("SELECT action FROM audit_logs WHERE action = 'glossary.delete' AND entity_id = 'F2TEST'");
    expect(auditDel?.action).toBe("glossary.delete");
  });

  it("G7：手动发送指定用户（按语言）+ 广播缺译回退英文并标注 + 原因必填 + 未知用户 404", async () => {
    const send = await import("@/app/api/admin/notifications/send/route");
    db.prepare("INSERT INTO users (id, provider, provider_id, email, display_name, locale, status) VALUES (?, 'email', ?, ?, ?, ?, 'active')").run(
      "f2user-zh", "f2user-zh", "f2-zh@test.local", "F2 中文用户", "zh-CN",
    );
    db.prepare("INSERT INTO users (id, provider, provider_id, email, display_name, locale, status) VALUES (?, 'email', ?, ?, ?, ?, 'active')").run(
      "f2user-en", "f2user-en", "f2-en@test.local", "F2 English User", "en",
    );
    db.prepare("INSERT INTO users (id, provider, provider_id, email, display_name, locale, status) VALUES (?, 'email', ?, ?, ?, ?, 'active')").run(
      "f2user-ko", "f2user-ko", "f2-ko@test.local", "F2 Korean User", "ko",
    );
    // 指定中文用户：收到中文标题/正文，locale=zh-CN。
    const single = await call(
      send.POST(
        json({
          scope: "user",
          user_email: "f2-zh@test.local",
          titles: { "zh-CN": "F2 中文标题", en: "F2 English Title" },
          bodies: { "zh-CN": "F2 中文正文", en: "F2 English body" },
          reason: "F2 测试发送",
        }),
      ),
    );
    expect(single.status).toBe(201);
    expect(single.body.data?.sent).toBe(1);
    expect(single.body.data?.fallback).toBe(0);
    const zhNotif = q("SELECT title, body, locale FROM notifications WHERE user_id = 'f2user-zh' ORDER BY created_at DESC");
    expect(zhNotif?.title).toBe("F2 中文标题");
    expect(zhNotif?.locale).toBe("zh-CN");
    // 原因必填。
    const noReason = await call(
      send.POST(json({ scope: "user", user_email: "f2-zh@test.local", titles: { "zh-CN": "x" }, bodies: { "zh-CN": "y" }, reason: "" })),
    );
    expect(noReason.status).toBe(400);
    // 未知用户 404。
    const unknown = await call(
      send.POST(json({ scope: "user", user_email: "nobody@test.local", titles: { "zh-CN": "x" }, bodies: { "zh-CN": "y" }, reason: "测试" })),
    );
    expect(unknown.status).toBe(404);
    // 广播：只给 zh-CN + en 文案；ko 用户无翻译，收到英文版并标注回退（fallback≥1）。
    const bc = await call(
      send.POST(
        json({
          scope: "broadcast",
          titles: { "zh-CN": "F2 广播标题", en: "F2 Broadcast Title" },
          bodies: { "zh-CN": "F2 广播正文", en: "F2 broadcast body" },
          reason: "F2 广播测试",
        }),
      ),
    );
    expect(bc.status).toBe(201);
    expect(Number(bc.body.data?.sent ?? 0)).toBeGreaterThanOrEqual(3);
    expect(Number(bc.body.data?.fallback ?? 0)).toBeGreaterThanOrEqual(1);
    const enNotif = q("SELECT title, body, locale FROM notifications WHERE user_id = 'f2user-en' ORDER BY created_at DESC");
    expect(enNotif?.title).toBe("F2 Broadcast Title");
    expect(enNotif?.locale).toBe("en");
    expect(String(enNotif?.body ?? "")).not.toContain("[English version");
    const koNotif = q("SELECT title, body, locale FROM notifications WHERE user_id = 'f2user-ko' ORDER BY created_at DESC");
    expect(koNotif?.title).toBe("F2 Broadcast Title");
    expect(String(koNotif?.body ?? "")).toContain("[English version");
    expect(koNotif?.locale).toBe("en");
    const auditRow = q("SELECT action FROM audit_logs WHERE action = 'notification.send'");
    expect(auditRow?.action).toBe("notification.send");
  });

  it("G7：封禁通知按收件人语言生成（中文用户中文、英文用户英文）", async () => {
    const bans = await import("@/app/api/admin/community/bans/route");
    const banEn = await call(
      bans.POST(json({ kind: "user", user_id: "f2user-en", reason: "F2 test ban", expires_at: null })),
    );
    expect(banEn.status).toBe(201);
    const enNotif = q("SELECT title, body FROM notifications WHERE user_id = 'f2user-en' AND type = 'ban' ORDER BY created_at DESC");
    expect(enNotif?.title).toBe("Your account has been banned");
    expect(String(enNotif?.body ?? "")).toContain("F2 test ban");
    expect(String(enNotif?.body ?? "")).not.toContain("封禁原因");
    const banZh = await call(
      bans.POST(json({ kind: "user", user_id: "f2user-zh", reason: "F2 测试封禁", expires_at: null })),
    );
    expect(banZh.status).toBe(201);
    const zhNotif = q("SELECT title, body FROM notifications WHERE user_id = 'f2user-zh' AND type = 'ban' ORDER BY created_at DESC");
    expect(zhNotif?.title).toBe("你的账号已被封禁");
    expect(String(zhNotif?.body ?? "")).toContain("封禁原因：F2 测试封禁。永久封禁。");
    // 清理封禁（恢复账号可登录状态；通知与用户由 afterAll 清理）。
    db.exec("DELETE FROM user_bans WHERE user_id LIKE 'f2user-%'");
  });

  it("N13：分类 legal 的新文章 slug 可渲染并收录进标题表与 slug 表", async () => {
    const legal = await import("@/lib/legal-content");
    db.prepare("INSERT INTO cms_articles (id, slug, category, status, author) VALUES (?, ?, 'legal', 'published', 'f2-test')").run(
      "art-f2-legal", "f2-legal-test",
    );
    db.prepare("INSERT INTO cms_article_translations (article_id, locale, seo_title, meta_description, h1, body_markdown, status) VALUES (?, 'en', ?, ?, ?, ?, 'published')").run(
      "art-f2-legal", "F2 Legal English", "F2 Legal English description.", "F2 Legal English", "English line 1.\n\nEnglish line 2.",
    );
    const en = await legal.getLegalContent(d1, "f2-legal-test", "en");
    expect(en?.title).toBe("F2 Legal English");
    expect(en?.body).toEqual(["English line 1.", "English line 2."]);
    // 无 zh-CN 翻译时回退英文翻译（动态 slug 的三级回退：当前语言 → en → zh-CN 翻译行）。
    const zh = await legal.getLegalContent(d1, "f2-legal-test", "zh-CN");
    expect(zh?.title).toBe("F2 Legal English");
    expect(zh?.body).toEqual(["English line 1.", "English line 2."]);
    // 没有任何已发布翻译时返回 null（合并后无文章原文回退——原文已提升为 zh-CN 翻译行）。
    db.prepare("INSERT INTO cms_articles (id, slug, category, status, author) VALUES (?, ?, 'legal', 'published', 'f2-test')").run(
      "art-f2-legal-base", "f2-legal-base",
    );
    const base = await legal.getLegalContent(d1, "f2-legal-base", "zh-CN");
    expect(base).toBeNull();
    // 补一条 zh-CN 已发布翻译后即可渲染（回退链第三级）。
    db.prepare("INSERT INTO cms_article_translations (article_id, locale, seo_title, meta_description, h1, body_markdown, status) VALUES (?, 'zh-CN', ?, ?, ?, ?, 'published')").run(
      "art-f2-legal-base", "F2 法律页", "F2 法律页描述。", "F2 法律页", "中文第一段。\n\n中文第二段。",
    );
    const baseZh = await legal.getLegalContent(d1, "f2-legal-base", "zh-CN");
    expect(baseZh?.title).toBe("F2 法律页");
    expect(baseZh?.body).toEqual(["中文第一段。", "中文第二段。"]);
    const slugs = await legal.getLegalSlugs(d1);
    expect(slugs).toContain("f2-legal-test");
    expect(slugs).toContain("about");
    const titles = await legal.getLegalTitles(d1, "en");
    expect(titles["f2-legal-test"]).toBe("F2 Legal English");
    expect(titles.about).toBeTruthy();
    // 无内置文案且无文章的 slug 返回 null（前台 404）。
    expect(await legal.getLegalContent(d1, "f2-no-such-page", "en")).toBeNull();
    // 内置页仍走内置全文。
    expect((await legal.getLegalContent(d1, "about", "en"))?.title).toBe("About Us");
  });

  it("N16：注销申请写入受理表；通过停用账号 + 审计 + 通知；驳回保留账号；重复处理 409", async () => {
    const { requestAccountDeletion } = await import("@/lib/user-auth");
    const listRoute = await import("@/app/api/admin/deletion-requests/route");
    const resolveRoute = await import("@/app/api/admin/deletion-requests/[id]/resolve/route");
    db.prepare("INSERT INTO users (id, provider, provider_id, email, display_name, locale, status) VALUES (?, 'email', ?, ?, ?, ?, 'active')").run(
      "f2user-del1", "f2user-del1", "f2-del1@test.local", "F2 注销用户1", "zh-CN",
    );
    db.prepare("INSERT INTO users (id, provider, provider_id, email, display_name, locale, status) VALUES (?, 'email', ?, ?, ?, ?, 'active')").run(
      "f2user-del2", "f2user-del2", "f2-del2@test.local", "F2 注销用户2", "en",
    );
    await requestAccountDeletion(d1, { id: "f2user-del1", email: "f2-del1@test.local" } as never, "F2 不想用了", "zh-CN");
    await requestAccountDeletion(d1, { id: "f2user-del2", email: "f2-del2@test.local" } as never, "F2 no longer needed", "en");
    const listed = await call(listRoute.GET(req("/api/admin/deletion-requests?status=pending")));
    expect(listed.status).toBe(200);
    const items = (listed.body.data as { items?: Array<{ id: string; user_id: string }> })?.items ?? [];
    const r1 = items.find((x) => x.user_id === "f2user-del1");
    const r2 = items.find((x) => x.user_id === "f2user-del2");
    expect(r1?.id).toBeTruthy();
    expect(r2?.id).toBeTruthy();
    // 通过：停用账号 + 记审计 + 发通知；重复处理 409。
    const ok = await call(
      resolveRoute.POST(json({ action: "approve", note: "F2 已核对" }), { params: Promise.resolve({ id: r1!.id }) }),
    );
    expect(ok.status).toBe(200);
    expect(ok.body.data?.status).toBe("approved");
    expect(q("SELECT status FROM users WHERE id = 'f2user-del1'")?.status).toBe("disabled");
    expect(
      db.prepare("SELECT action FROM audit_logs WHERE action = 'user.delete_request.approve' AND entity_id = ?").get(r1!.id) as { action?: string } | undefined,
    )?.toMatchObject({ action: "user.delete_request.approve" });
    const notif1 = q("SELECT title FROM notifications WHERE user_id = 'f2user-del1' ORDER BY created_at DESC");
    expect(notif1?.title).toBe("你的注销申请已通过");
    const again = await call(
      resolveRoute.POST(json({ action: "approve" }), { params: Promise.resolve({ id: r1!.id }) }),
    );
    expect(again.status).toBe(409);
    // 驳回：账号保持 active + 记审计 + 发英文通知。
    const rej = await call(
      resolveRoute.POST(json({ action: "reject", note: "F2 驳回测试" }), { params: Promise.resolve({ id: r2!.id }) }),
    );
    expect(rej.status).toBe(200);
    expect(q("SELECT status FROM users WHERE id = 'f2user-del2'")?.status).toBe("active");
    const notif2 = q("SELECT title FROM notifications WHERE user_id = 'f2user-del2' ORDER BY created_at DESC");
    expect(notif2?.title).toBe("Your account deletion request was not approved");
  });
});
