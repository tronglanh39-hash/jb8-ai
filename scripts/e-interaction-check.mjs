#!/usr/bin/env node
/** E 组交互复查（临时脚本）：分类页排序切换写 URL；语言切换保留查询串；
 * 浏览器返回恢复排序。输出 JSON 到 stdout。
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.JB8_BASE_URL ?? "http://localhost:8787";
const FULL_CHROME = path.join(
  process.env.HOME ?? "",
  ".cache/ms-playwright/chromium-1255/chrome-linux64/chrome",
);
const launchOpts = { args: ["--no-sandbox", "--disable-dev-shm-usage"] };
if (fs.existsSync(FULL_CHROME)) launchOpts.executablePath = FULL_CHROME;

const browser = await chromium.launch(launchOpts);
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const out = {};

// 1) 打开默认排序页，点“最新” pill → URL 带 sort=latest，最新卡片在前
await page.goto(`${BASE}/zh-CN/apps/cex`, { waitUntil: "networkidle", timeout: 60000 });
await page.waitForTimeout(800);
const latestPill = page.getByRole("link", { name: "Latest", exact: true });
out.latestPillFound = (await latestPill.count()) > 0;
if (out.latestPillFound) {
  await latestPill.click();
  await page.waitForURL("**/apps/cex?sort=latest", { timeout: 15000 });
}
out.urlAfterLatestClick = page.url();
out.firstCardAfterLatest = await page.locator("article h2").first().innerText().catch(() => null);

// 2) 语言切换：点国旗按钮（唯一 aria-haspopup 按钮）→ 选 English → URL 应为 /en/apps/cex?sort=latest
await page.locator('button[aria-haspopup="true"]').first().click();
await page.waitForTimeout(500);
await page.getByRole("menuitemradio", { name: "English" }).click();
await page.waitForURL("**/en/apps/cex?sort=latest", { timeout: 15000 });
out.urlAfterLangSwitch = page.url();
out.langSwitchKeepsSort = page.url().includes("sort=latest");

// 3) 返回：浏览器 back → 回到 zh-CN 且 sort=latest 仍在
await page.goBack();
await page.waitForURL("**/zh-CN/apps/cex?sort=latest", { timeout: 15000 });
out.urlAfterBack = page.url();

// 4) 键盘焦点：Tab 到卡片详情按钮，检查 outline 可见
await page.goto(`${BASE}/zh-CN/apps/cex?sort=rating`, { waitUntil: "networkidle", timeout: 60000 });
await page.keyboard.press("Tab");
for (let i = 0; i < 12; i++) {
  const focused = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { tag: el.tagName, text: (el.textContent ?? "").trim().slice(0, 20), outline: cs.outlineStyle, outlineWidth: cs.outlineWidth };
  });
  if (focused && focused.tag === "A" && /查看详情|View details/.test(focused.text)) {
    out.focusOnDetailsButton = focused;
    break;
  }
  await page.keyboard.press("Tab");
}
out.focusOnDetailsButton = out.focusOnDetailsButton ?? null;

// 5) 触控尺寸：移动端详情按钮与排序 pill 高度 ≥ 44px
const mob = await browser.newPage({ viewport: { width: 390, height: 844 } });
await mob.goto(`${BASE}/zh-CN/apps/cex?sort=latest`, { waitUntil: "networkidle", timeout: 60000 });
await mob.waitForTimeout(800);
out.touchSizes = await mob.evaluate(() => {
  const btn = document.querySelector("article a.btn-ghost");
  const pill = [...document.querySelectorAll("a")].find((a) => a.textContent?.trim() === "Latest" || a.getAttribute("aria-current") === "true");
  const r = (el) => (el ? Math.round(el.getBoundingClientRect().height) : null);
  return { detailsButtonH: r(btn), sortPillH: r(pill) };
});
await mob.close();
await browser.close();
console.log(JSON.stringify(out, null, 2));
