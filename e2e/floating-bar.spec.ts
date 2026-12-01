/**
 * JB8.ai — 底部悬浮广告条 E2E（2026-11-30，浮条缺失调查后补）。
 *
 * 背景：2026-11-30 17:50 云端实拍（staging 3c016f48）报浮条全站不显示，
 * 本地对照实验证实代码本身正确——新鲜 profile 下浮条正常出现（关弹窗后
 * 切页、干净重载均出现），缺失是浏览器 profile 里浮条自身的持久状态
 * （关闭记忆 7 天 / 每日展示上限 3 次，localStorage + Cookie 双写）
 * 在起作用，不是组件/取数 bug。本文件把该行为锁进测试，防止日后误诊
 * 为“浮条坏了”又去改互斥逻辑。
 *
 * 用 page.route  mock 两个投放接口（不依赖 D1 数据）：
 * - /api/ads/popup/serve → ad:null（直接进 floating 分支，不弹弹窗）；
 * - /api/ads/serve?slot=F → F 位创意（Top-5 亚洲篇）。
 * 断言：新鲜状态浮条可见；当日展示计满 3 次后不出现；关闭记忆有效期内
 * 不出现；清掉两者后重新出现。
 */
import { expect, test } from "playwright/test";

const BAR = 'aside[role="region"]';
const F_AD = {
  campaignId: "camp-top5-f-zh-cn",
  creativeId: "crea-top5-f-zh-cn",
  title: "2026年亚洲五大在线赌场评测",
  body: "M88、BK8、FUN88、平博与MK体育：品牌实力、体育赞助与市场评测。",
  imageUrl: "/articles/top5-casinos-2026/cover.svg",
  targetUrl: "https://jb8-ai.tronglanh39.workers.dev/zh-CN/articles/top-5-asian-online-casinos-2026",
  advertiser: "JB8.ai",
};

test.beforeEach(async ({ page }) => {
  await page.route("**/api/ads/popup/serve**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, data: { ad: null, reason: "no_popup" } }) }),
  );
  await page.route("**/api/ads/serve?slot=F**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, slot: "F", ad: F_AD }) }),
  );
});

test("floating bar: fresh state shows, daily cap and dismiss hide it, clearing restores it", async ({ page }) => {
  // 1. 新鲜状态：浮条在 5 秒触发后出现。
  await page.goto("/zh-CN", { waitUntil: "domcontentloaded" });
  await expect(page.locator(BAR)).toBeVisible({ timeout: 15_000 });
  await expect(page.locator(BAR)).toContainText("2026年亚洲五大在线赌场评测");

  // 2. 当日展示计满 3 次：重载后浮条不再出现（频控，与弹窗无关）。
  await page.evaluate(() => {
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem("jb8_floating_ad_shown_v1", JSON.stringify({ date: today, count: 3 }));
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(7000);
  await expect(page.locator(BAR)).toHaveCount(0);

  // 3. 关闭记忆有效期内：重载后浮条不再出现。
  await page.evaluate(() => {
    localStorage.removeItem("jb8_floating_ad_shown_v1");
    localStorage.setItem(
      "jb8_floating_ad_dismissed_v1",
      JSON.stringify({ dismissedAt: new Date().toISOString(), creativeId: "crea-top5-f-zh-cn" }),
    );
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(7000);
  await expect(page.locator(BAR)).toHaveCount(0);

  // 4. 清掉两者（localStorage + Cookie 双写都要清）：浮条重新出现。
  await page.evaluate(() => {
    localStorage.removeItem("jb8_floating_ad_shown_v1");
    localStorage.removeItem("jb8_floating_ad_dismissed_v1");
    document.cookie.split(";").forEach((c) => {
      const k = c.trim().split("=")[0];
      if (k.startsWith("jb8_floating_ad")) document.cookie = `${k}=; path=/; max-age=0`;
    });
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.locator(BAR)).toBeVisible({ timeout: 15_000 });
});
