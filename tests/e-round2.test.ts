/**
 * E 组：后台对应补齐（2026-11-27，expansion round-2）实测。
 * 标签后台 CRUD + 平台打标（migration-016）/ Fun Web 子类目后台
 * （migration-019）/ is_adult + logo_kind 'user' 平台 API
 * （migration-015）/ 交易所奖励可编辑 + 表单提示（I 组口径）/
 * 18+ 徽章以 isAdult 为准。
 * 内存 D1（node:sqlite）+ 各迁移文件实测；只用本地库，不动线上 D1。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeAll } from "vitest";
import { getAdminDict } from "@/lib/admin-i18n";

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

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown> & { items?: Array<Record<string, unknown>>; item?: Record<string, unknown> };
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });
const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

describe("E 组：后台对应补齐（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(read("database/migration-003-v38.sql"));
    db.exec(read("database/migration-006-platform-rewards.sql"));
    db.exec(read("database/migration-008-default-rating.sql"));
    db.exec(read("database/migration-011-rewards-traceability.sql"));
    db.exec(read("database/migration-012-detail-sections.sql"));
    db.exec(read("database/migration-013-platform-i18n-seed.sql"));
    db.exec(read("database/migration-014-home-modules.sql"));
    db.exec(read("database/migration-017-default-ratings.sql"));
    const { seedIfEmpty } = await import("@/lib/d1");
    const { makeD1 } = await import("./fake-d1");
    await seedIfEmpty(makeD1(db));
    db.exec(read("database/migration-015-funweb-adjust.sql"));
    db.exec(read("database/seed-fun-web.sql"));
    db.exec(read("database/migration-016-tags.sql"));
    db.exec(read("database/migration-018-funweb-vpn.sql"));
    db.exec(read("database/migration-019-funweb-subcategories.sql"));
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "admin@test.local", display_name: "E Test", password: "Test1234" })));
    expect(r.body.ok).toBe(true);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("标签后台：新增/改名/停用走 API 且记审计；使用中的标签拒绝删除", async () => {
    const tags = await import("@/app/api/admin/tags/route");
    const tagById = await import("@/app/api/admin/tags/[id]/route");
    const created = await call(
      tags.POST(json({ slug: "e-test-tag", names: { en: "E Test", "zh-CN": "E 测试" }, sort_order: 90, active: true })),
    );
    expect(created.status, `新增标签失败：${JSON.stringify(created.body)}`).toBe(201);
    const list = await call(tags.GET());
    const row = (list.body.data?.items ?? []).find((t) => t.slug === "e-test-tag") as Record<string, unknown> | undefined;
    expect(row, "新增后列表须含该标签").toBeTruthy();
    const id = String(row!.id);
    const auditBefore = (db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE entity = 'tags' AND entity_id = ?").get(id) as { n: number }).n;
    expect(auditBefore).toBeGreaterThan(0);
    const renamed = await call(tagById.PATCH(json({ names: { en: "E Test Renamed", "zh-CN": "E 测试改名" } }), ctx({ id })));
    expect(renamed.status).toBe(200);
    // 打标后删除须被拦截。
    const assign = await import("@/app/api/admin/platforms/[id]/tags/route");
    const binance = db.prepare("SELECT id FROM platforms WHERE slug = 'binance'").get() as { id: string };
    const put = await call(assign.PUT(json({ tagIds: [id] }), ctx({ id: binance.id })));
    expect(put.status, `打标失败：${JSON.stringify(put.body)}`).toBe(200);
    const blocked = await call(tagById.DELETE(req("", { method: "DELETE" }), ctx({ id })));
    expect(blocked.status, "使用中的标签删除须被拒绝").toBe(409);
    // 取消打标后可删除。
    const unput = await call(assign.PUT(json({ tagIds: [] }), ctx({ id: binance.id })));
    expect(unput.status).toBe(200);
    const gone = await call(tagById.DELETE(req("", { method: "DELETE" }), ctx({ id })));
    expect(gone.status).toBe(200);
  });

  it("平台打标：PUT 全量替换且记审计；停用/未知标签拒绝", async () => {
    const tags = await import("@/app/api/admin/tags/route");
    const tagById = await import("@/app/api/admin/tags/[id]/route");
    const assign = await import("@/app/api/admin/platforms/[id]/tags/route");
    const mk = async (slug: string) => {
      await call(tags.POST(json({ slug, names: { en: slug, "zh-CN": slug }, sort_order: 91, active: true })));
      const list = await call(tags.GET());
      return String((list.body.data?.items ?? []).find((t) => t.slug === slug)?.id);
    };
    const a = await mk("e-tag-a");
    const b = await mk("e-tag-b");
    const binance = db.prepare("SELECT id FROM platforms WHERE slug = 'binance'").get() as { id: string };
    const auditBefore = (db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action LIKE '%tag%'").get() as { n: number }).n;
    const put = await call(assign.PUT(json({ tagIds: [a, b] }), ctx({ id: binance.id })));
    expect(put.status).toBe(200);
    const got = await call(assign.GET(req(""), ctx({ id: binance.id })));
    expect((got.body.data?.assigned as string[]).sort()).toEqual([a, b].sort());
    const auditAfter = (db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action LIKE '%tag%'").get() as { n: number }).n;
    expect(auditAfter).toBeGreaterThan(auditBefore);
    // 停用标签拒绝。
    await call(tagById.PATCH(json({ active: false }), ctx({ id: b })));
    const bad = await call(assign.PUT(json({ tagIds: [a, b] }), ctx({ id: binance.id })));
    expect(bad.status, "停用标签打标须被拒绝").toBe(400);
    const unknown = await call(assign.PUT(json({ tagIds: ["tag_does_not_exist"] }), ctx({ id: binance.id })));
    expect(unknown.status, "未知标签打标须被拒绝").toBe(400);
    // 清理：取消打标并删除两标签。
    await call(assign.PUT(json({ tagIds: [] }), ctx({ id: binance.id })));
    await call(tagById.DELETE(req("", { method: "DELETE" }), ctx({ id: a })));
    await call(tagById.DELETE(req("", { method: "DELETE" }), ctx({ id: b })));
  });

  it("18+ 判定：ESLive / VPN 非成人，成人视频站为成人（lib/content.isAdult）", async () => {
    const { getPlatform } = await import("@/lib/content");
    const eslive = await getPlatform("en", "eslive");
    expect(eslive?.isAdult).toBe(false);
    const missav = await getPlatform("en", "missav");
    expect(missav?.isAdult).toBe(true);
    const nord = await getPlatform("en", "nordvpn");
    expect(nord?.isAdult).toBe(false);
    // 前台卡片与详情页以 isAdult 为准（静态断言，不再以 fun-web 分类一刀切）。
    const card = read("app/[locale]/apps/PlatformCard.tsx");
    expect(card).toContain("platform.isAdult");
    expect(card).not.toContain('platform.category === "fun-web"');
    const detail = read("app/[locale]/platform/[slug]/page.tsx");
    expect(detail).toContain("platform.isAdult");
  });

  it("Fun Web 子类目后台：新增/改名/归属/有站点不可删", async () => {
    const subs = await import("@/app/api/admin/fun-web-subcategories/route");
    const subById = await import("@/app/api/admin/fun-web-subcategories/[id]/route");
    const assign = await import("@/app/api/admin/fun-web-subcategories/assign/route");
    const created = await call(
      subs.POST(json({ slug: "e-test-sub", name: "E Test Sub", sort_order: 99, names: { en: "E Test Sub", "zh-CN": "E 测试子类目" } })),
    );
    expect(created.status, `新增子类目失败：${JSON.stringify(created.body)}`).toBe(201);
    const list = await call(subs.GET(req("/api/admin/fun-web-subcategories")));
    const row = (list.body.data?.items ?? []).find((s) => s.slug === "e-test-sub") as Record<string, unknown> | undefined;
    expect(row).toBeTruthy();
    const id = String(row!.id);
    const renamed = await call(subById.PATCH(json({ name: "E Test Sub Renamed" }), ctx({ id })));
    expect(renamed.status).toBe(200);
    // 归属：把 ESLive 指派到新建子类目，再移回体育直播。
    const eslive = db.prepare("SELECT id FROM platforms WHERE slug = 'eslive'").get() as { id: string };
    const sports = (list.body.data?.items ?? []).find((s) => s.slug === "sports-live") as Record<string, unknown> | undefined;
    expect(sports).toBeTruthy();
    const a1 = await call(assign.POST(json({ platform_id: eslive.id, subcategory_ids: [id] })));
    expect(a1.status, `归属指派失败：${JSON.stringify(a1.body)}`).toBe(200);
    const blocked = await call(subById.DELETE(req("", { method: "DELETE" }), ctx({ id })));
    expect(blocked.status, "有站点的子类目删除须被拒绝").toBe(409);
    const a2 = await call(assign.POST(json({ platform_id: eslive.id, subcategory_ids: [String(sports!.id)] })));
    expect(a2.status).toBe(200);
    const gone = await call(subById.DELETE(req("", { method: "DELETE" }), ctx({ id })));
    expect(gone.status).toBe(200);
  });

  it("平台 API：is_adult 可调；logo_kind 'user' 须填来源；官网可留空", async () => {
    const byId = await import("@/app/api/admin/platforms/[id]/route");
    const list = await import("@/app/api/admin/platforms/route");
    const binance = db.prepare("SELECT id FROM platforms WHERE slug = 'binance'").get() as { id: string };
    const patched = await call(byId.PATCH(json({ is_adult: true }), ctx({ id: binance.id })));
    expect(patched.status).toBe(200);
    expect((db.prepare("SELECT is_adult AS n FROM platforms WHERE id = ?").get(binance.id) as { n: number }).n).toBe(1);
    await call(byId.PATCH(json({ is_adult: false }), ctx({ id: binance.id })));
    expect((db.prepare("SELECT is_adult AS n FROM platforms WHERE id = ?").get(binance.id) as { n: number }).n).toBe(0);
    // 先建一个无 Logo 来源的平台：改 user 且不给来源须被拒绝；给了来源才放行。
    const created = await call(
      list.POST(json({
        slug: "e-test-platform", name: "E Test Platform", category: "fun-web",
        official_url: "", tagline: "test", description: "test", brand_color: "#000000",
        logo_path: "/platforms/x.svg", logo_kind: "jb8", logo_source: "", sort_order: 999,
      })),
    );
    expect(created.status, `新增测试平台失败：${JSON.stringify(created.body)}`).toBe(201);
    expect((db.prepare("SELECT official_url AS u FROM platforms WHERE slug = 'e-test-platform'").get() as { u: string }).u).toBe("");
    const testId = String((created.body.data as Record<string, unknown>)?.id ?? "");
    const noSource = await call(byId.PATCH(json({ logo_kind: "user" }), ctx({ id: testId })));
    expect(noSource.status, "user Logo 无来源（新旧皆无）须被拒绝").toBe(400);
    const withSource = await call(
      byId.PATCH(json({ logo_kind: "user", logo_source: "E 测试：用户提供" }), ctx({ id: testId })),
    );
    expect(withSource.status).toBe(200);
    // 已有来源的行：只改 kind 不给来源时沿用旧来源，放行（不清空来源）。
    const keepSource = await call(byId.PATCH(json({ logo_kind: "user" }), ctx({ id: binance.id })));
    expect(keepSource.status, "已有 Logo 来源的行改 kind 应沿用旧来源").toBe(200);
    await call(byId.PATCH(json({ logo_kind: "jb8", logo_source: "" }), ctx({ id: binance.id })));
  });

  it("交易所奖励可编辑（I 组口径）：改写后的用户向奖励 upsert 往返", async () => {
    const rewards = await import("@/app/api/admin/platform-rewards/route");
    const binance = db.prepare("SELECT id FROM platforms WHERE slug = 'binance'").get() as { id: string };
    const saved = await call(
      rewards.POST(json({
        platform_id: binance.id, locale: "zh-CN",
        title: "Binance 新用户奖励", body: "新用户注册即得迎新奖励，首存再享专属礼遇。", terms: "仅限新用户；以官方规则为准。",
        cta_label: "领取奖励", badge: "新用户专享", disclaimer: "具体优惠信息以官方网站为准。",
        status: "published", source_url: "https://www.binance.com", verified_at: "2026-11-27", verified_by: "e-round2-test",
      })),
    );
    expect(saved.status, `奖励保存失败：${JSON.stringify(saved.body)}`).toBe(201);
    const row = db.prepare("SELECT title, body, badge FROM platform_rewards WHERE platform_id = ? AND locale = 'zh-CN'").get(binance.id) as { title: string; body: string; badge: string };
    expect(row.title).toBe("Binance 新用户奖励");
    expect(`${row.body}${row.badge}`).not.toMatch(/返佣|佣金/);
    // 再改一次即再次保存（可编辑性往返）。
    const saved2 = await call(
      rewards.POST(json({
        platform_id: binance.id, locale: "zh-CN",
        title: "Binance 新用户奖励", body: "新用户注册即得迎新奖励（已更新）。", terms: "仅限新用户；以官方规则为准。",
        cta_label: "领取奖励", badge: "新用户专享", disclaimer: "具体优惠信息以官方网站为准。",
        status: "published", source_url: "https://www.binance.com", verified_at: "2026-11-27", verified_by: "e-round2-test",
      })),
    );
    expect([200, 201]).toContain(saved2.status);
    const row2 = db.prepare("SELECT body FROM platform_rewards WHERE platform_id = ? AND locale = 'zh-CN'").get(binance.id) as { body: string };
    expect(row2.body).toContain("已更新");
  });

  it("奖励表单提示（I 组口径，静态）：CEX/DEX 显示返佣禁写提示与用户向占位文案", () => {
    const src = read("app/admin/platforms/rewards/page.tsx");
    // 词典迁移（wave ③B）后提示文案住在词典 rewards 分区、页面只走 t.* 接线：
    // 断言页面接线 + 词典 zh 值（同 admin-high4 修法，不改回页面硬编码中文）。
    expect(src).toContain("t.exchangeTitle");
    expect(src).toContain("t.exchangeDesc");
    expect(src).toContain("t.bodyPlaceholderExchange");
    expect(src).toContain('current?.category === "cex"');
    expect(src).toContain('current?.category === "dex"');
    const zh = getAdminDict("zh").rewards;
    expect(zh.exchangeTitle).toContain("交易所奖励展示口径");
    expect(zh.exchangeDesc).toContain("返佣 / 佣金分成计划不在前台展示");
    expect(zh.bodyPlaceholderExchange).toContain("不要写返佣 / 佣金分成");
  });
});
