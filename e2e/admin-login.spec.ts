import { test, expect } from "playwright/test";
import { E2E_ADMIN } from "./test-admins";

/**
 * 管理员登录页渲染、错误登录被拒、正确登录进后台。
 *
 * 注意（水合竞态，实测）：登录页是客户端组件，表单 onSubmit 只在 React
 * 水合后才生效；水合前点“登录”会走浏览器原生提交——Field 的 input 没
 * 有 name 属性，于是得到裸 URL `/admin/login?`、不调 API、无错误提示。
 * 因此填表前必须等水合完成：用页面挂载后 useEffect 发出的
 * /api/admin/setup 请求作为水合信号（Promise.all 写法，避免监听迟到）。
 */
test.describe("管理员登录", () => {
  async function gotoLogin(page: import("playwright/test").Page) {
    const setupResp = page.waitForResponse(/\/api\/admin\/setup/, { timeout: 30_000 });
    await page.goto("/admin/login");
    await setupResp;
  }

  test("登录页渲染，错误密码被拒并停留在登录页", async ({ page }) => {
    await gotoLogin(page);
    await expect(page.locator("h2", { hasText: "管理员登录" })).toBeVisible();
    await page.getByLabel("邮箱").fill("e2e-admin@test.local");
    await page.getByLabel("密码").fill("WrongPass999");
    await page.getByRole("button", { name: "登录" }).click();
    // 注意：getByRole('alert') 会同时命中 Next 的 #__next-route-announcer__
    //（空 div），用文本定位才是唯一的那一个错误提示。
    await expect(page.getByText(/账号或密码错误|登录失败次数过多/)).toBeVisible({ timeout: 30_000 });
    expect(page.url()).toContain("/admin/login");
  });

  test("正确登录后进入 /admin", async ({ page }) => {
    await gotoLogin(page);
    await page.getByLabel("邮箱").fill(E2E_ADMIN.email);
    await page.getByLabel("密码").fill(E2E_ADMIN.password);
    await page.getByRole("button", { name: "登录" }).click();
    await expect(page).toHaveURL(/\/admin(\?.*)?$/, { timeout: 20_000 });
    // 后台总览出现（标题或任意后台导航）
    await expect(page.locator("text=/总览|控制台|Dashboard/").first()).toBeVisible({ timeout: 20_000 });
  });
});
