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
  // 1. 新鲜状态：浮条在 5 秒触发后出现（30s 宽限：文件首个用例承担冷
  // workerd isolate 的首屏 SSR 成本，15s 在冷启动边界上两次超时）。
  await page.goto("/zh-CN", { waitUntil: "domcontentloaded" });
  await expect(page.locator(BAR)).toBeVisible({ timeout: 30_000 });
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
  // 30s 宽限：与步骤 1 同理，重载后冷 isolate 的 SSR + 5s 触发常贴近 15s 边界。
  await expect(page.locator(BAR)).toBeVisible({ timeout: 30_000 });
});

/**
 * 390px 几何断言（2026-12-02 前端 P1）：弹窗/浮条关闭 × 触摸区 44×44，
 * 浮条视觉徽记仍为 20px；“今天不再显示”勾选后跨 tab 当天抑制。
 */
const POPUP_AD = {
  id: "popup-e2e-390",
  title: "E2E 弹窗",
  body: "几何断言用广告",
  image_url: "",
  target_url: "https://example.com/",
  position: "center",
  delay_seconds: 0,
  trigger: "immediate",
  frequency: "session",
};

test("390px: floating bar close button hit area is 44x44, visual badge stays 20px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/zh-CN", { waitUntil: "domcontentloaded" });
  await expect(page.locator(BAR)).toBeVisible({ timeout: 15_000 });
  const closeBtn = page.locator(`${BAR} > button`).first();
  const box = await closeBtn.boundingBox();
  expect(box, "floating close hit area").not.toBeNull();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
  // 视觉徽记仍是 20px 小圆（内层 span），位置不变。
  const badge = await page.locator(`${BAR} > button > span`).first().boundingBox();
  expect(badge, "floating close visual badge").not.toBeNull();
  expect(badge!.width).toBe(20);
  expect(badge!.height).toBe(20);
});

/**
 * 遮挡回归（2026-12-02 悬浮条遮挡修复）：根因是 2026-12-01 走查改用
 * html padding-bottom 补偿，但 Chromium 下它不扩展滚动区（Playwright
 * 实测：设 160px 时 scrollHeight 变化为 0），页尾 16–20px 被条盖住。
 * 修复改回文档末尾 in-flow 占位 div（.floating-ad-spacer，高 = 条高 +
 * 底偏移 + 安全区；桌面端含 md:bottom-5 的 20px）。本用例滚动到底后
 * 断言无任何正文叶子元素与条相交：桌面端 + 390px 各一遍。
 */
async function expectNoContentUnderBar(page: import("playwright/test").Page) {
  await expect(page.locator(BAR)).toBeVisible({ timeout: 15_000 });
  // 滚到底：用 documentElement.scrollHeight + settle 循环。单次 scrollTo
  // 到 body.scrollHeight 会欠 41px（390px 实测：body 比 documentElement
  // 少 41px，且滚动后迟加载内容还会再长），停在半途会误判版权行被盖。
  await page.evaluate(async () => {
    for (let i = 0; i < 5; i++) {
      window.scrollTo(0, document.documentElement.scrollHeight);
      await new Promise((r) => setTimeout(r, 300));
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) break;
    }
  });
  await page.waitForTimeout(500);
  const hits = await page.evaluate(() => {
    const bar = document.querySelector('aside[role="region"]');
    if (!bar) return ["bar missing"];
    const br = bar.getBoundingClientRect();
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll("body *:not(aside):not(aside *)"))) {
      const st = getComputedStyle(el);
      if (st.position === "fixed" || st.position === "sticky") continue;
      if (el.children.length > 0) continue;
      const rc = el.getBoundingClientRect();
      if (rc.width === 0 || rc.height === 0) continue;
      const text = (el.textContent || "").trim();
      if (!text) continue;
      if (!(rc.bottom <= br.top || rc.top >= br.bottom || rc.right <= br.left || rc.left >= br.right)) {
        out.push(text.slice(0, 40));
      }
    }
    return out;
  });
  expect(hits, "正文不得被浮条盖住").toEqual([]);
}

test("floating bar never covers page content at max scroll (desktop)", async ({ page }) => {
  await page.goto("/zh-CN/platform/binance", { waitUntil: "domcontentloaded" });
  await expectNoContentUnderBar(page);
});

test("floating bar never covers page content at max scroll (390px)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/zh-CN/platform/binance", { waitUntil: "domcontentloaded" });
  await expectNoContentUnderBar(page);
});

test("390px: popup close button is 44x44 and dontShowToday suppresses it in a new tab", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // 本用例弹弹窗：后注册的 route 覆盖 beforeEach 的 ad:null mock。
  await page.route("**/api/ads/popup/serve**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, data: { ad: POPUP_AD } }),
    }),
  );
  await page.goto("/zh-CN", { waitUntil: "domcontentloaded" });
  const dialog = page.locator('div[role="dialog"]').first();
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  const closeBtn = dialog.locator("button").first();
  const box = await closeBtn.boundingBox();
  expect(box, "popup close hit area").not.toBeNull();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
  // 勾选“今天不再显示”后关闭：新 tab（新会话）当天也不再弹。
  await dialog.locator('input[type="checkbox"]').check();
  await closeBtn.click();
  await expect(dialog).toBeHidden({ timeout: 5_000 });
  const tab2 = await context.newPage();
  await tab2.setViewportSize({ width: 390, height: 844 });
  // 新 tab 也喂同一个弹窗（route mock 是按页注册的）：若今天不再显示
  // 未生效，新会话会再次弹出；生效时 localStorage 抑制使其不出现。
  await tab2.route("**/api/ads/popup/serve**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, data: { ad: POPUP_AD } }),
    }),
  );
  await tab2.goto("/zh-CN", { waitUntil: "domcontentloaded" });
  await tab2.waitForTimeout(3000);
  await expect(tab2.locator('div[role="dialog"]')).toHaveCount(0);
  await tab2.close();
});
