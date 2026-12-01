import { test, expect, type Browser } from "playwright/test";
import { E2E_ADMIN, E2E_ANALYST } from "./test-admins";

async function loginApi(browser: Browser, email: string, password: string) {
  const ctx = await browser.newContext();
  // 本地预览的 workerd 会在并行代理重建 .open-next/worker.js 时热重载，
  // 在途请求偶发 500（已实测 3 次、重试即恢复，与产品逻辑无关）：
  // 登录 500 时重试一次，仍非 200 才如实失败。
  let res = await ctx.request.post("/api/admin/auth/login", { data: { email, password } });
  if (res.status() === 500) {
    await new Promise((r) => setTimeout(r, 2000));
    res = await ctx.request.post("/api/admin/auth/login", { data: { email, password } });
  }
  expect(res.status(), await res.text()).toBe(200);
  return ctx;
}

/** 后台关键 CRUD 冒烟：登录后打开 /admin、平台列表渲染、建/改/删一轮。 */
test.describe("后台 CRUD 冒烟", () => {
  test("登录后 /admin 与 /admin/platforms 渲染", async ({ browser }) => {
    const ctx = await loginApi(browser, E2E_ADMIN.email, E2E_ADMIN.password);
    const page = await ctx.newPage();
    await page.goto("/admin/platforms");
    await expect(page.locator("text=平台管理").first()).toBeVisible({ timeout: 20_000 });
    await ctx.close();
  });

  test("平台建/查/改/删一轮（测完即删）", async ({ browser }) => {
    const ctx = await loginApi(browser, E2E_ADMIN.email, E2E_ADMIN.password);
    const slug = `e2e-smoke-${Date.now().toString(36)}`;
    const created = await ctx.request.post("/api/admin/platforms", {
      data: {
        slug,
        name: "E2E Smoke Platform",
        category: "cex",
        official_url: "https://example.com",
        tagline: "E2E 冒烟测试平台",
        description: "E2E 冒烟测试用，跑完即删。",
      },
    });
    expect(created.status(), await created.text()).toBe(201);
    const createdBody = await created.json();
    const id = createdBody.data.id as string;

    const list = await ctx.request.get(`/api/admin/platforms?q=${slug}`);
    expect(list.status()).toBe(200);
    const listBody = await list.json();
    expect(listBody.data.total).toBe(1);
    expect(listBody.data.items[0].slug).toBe(slug);

    const patched = await ctx.request.patch(`/api/admin/platforms/${id}`, {
      data: { tagline: "E2E 冒烟测试平台（已改）" },
    });
    expect(patched.status(), await patched.text()).toBe(200);

    const gone = await ctx.request.delete(`/api/admin/platforms/${id}`);
    expect(gone.status(), await gone.text()).toBe(200);
    const after = await ctx.request.get(`/api/admin/platforms/${id}`);
    expect([404, 200]).toContain(after.status());
    if (after.status() === 200) {
      const b = await after.json();
      expect(b.data.deleted_at ?? b.data.active).toBeTruthy();
    }
    await ctx.close();
  });

  test("低权限 analyst：写平台 403，读总览 200", async ({ browser }) => {
    const ctx = await loginApi(browser, E2E_ANALYST.email, E2E_ANALYST.password);
    const denied = await ctx.request.post("/api/admin/platforms", {
      data: { slug: "e2e-should-fail", name: "X", category: "cex", official_url: "https://example.com" },
    });
    expect(denied.status()).toBe(403);
    const dash = await ctx.request.get("/api/admin/dashboard");
    expect(dash.status()).toBe(200);
    await ctx.close();
  });
});
