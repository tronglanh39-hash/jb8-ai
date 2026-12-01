import { test, expect } from "playwright/test";

/** 首页：zh-CN 200、关键区块、无横向溢出初查（PC + H5 视口）。 */
test.describe("首页", () => {
  test("zh-CN 首页 200，关键区块出现", async ({ page }) => {
    const res = await page.goto("/zh-CN", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBe(200);
    await expect(page.locator("header, nav").first()).toBeVisible();
    // 链上搜索区（首页首屏）
    await expect(page.getByPlaceholder(/地址|交易哈希|区块高度|Address/i).first()).toBeVisible();
    // 品牌/轮播区文案
    await expect(page.locator("text=JB8").first()).toBeVisible();
    // 实时价格区：用 role=heading 精确定位，避免命中隐藏的 <option>BTC</option>
    await expect(page.getByRole("heading", { name: /实时价格|Live Prices/ })).toBeVisible({ timeout: 20_000 });
  });

  test("PC 1280 与 H5 390 视口均无横向溢出", async ({ page }) => {
    // 两次整页加载 + 冷启动，并行构建抢 CPU 时很慢，放宽单测超时。
    test.setTimeout(180_000);
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/zh-CN", { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(1500);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `横向溢出 ${overflow}px @ ${width}px`).toBeLessThanOrEqual(1);
    }
  });

  test("/api/health 正常", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.chains).toBe(21);
    expect(body.platforms).toBe(43);
    expect(body.locales).toBe(9);
  });
});
