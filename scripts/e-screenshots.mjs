#!/usr/bin/env node
/** E 组大扩容复查（临时脚本）：首页 / 分类页 / 总览页在 360/390/768/1024/1440
 * 五个断点的截图 + 横向溢出检查。用法：先起 cf:preview（本地 D1），再
 *   JB8_BASE_URL=http://localhost:8787 node /tmp/jb8-e-shots.mjs
 * 输出：~/workspace/jb8-ai/docs/screenshots/e-*.png 与 e-shots.json。
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.JB8_BASE_URL ?? "http://localhost:8787";
const OUT = "/home/hatch/workspace/jb8-ai/docs/screenshots";
const FULL_CHROME = path.join(
  process.env.HOME ?? "",
  ".cache/ms-playwright/chromium-1255/chrome-linux64/chrome",
);

const SHOTS = [
  { name: "e-home-1440", url: "/zh-CN", width: 1440, height: 900 },
  { name: "e-home-1024", url: "/zh-CN", width: 1024, height: 800 },
  { name: "e-home-768", url: "/zh-CN", width: 768, height: 1024 },
  { name: "e-home-390", url: "/zh-CN", width: 390, height: 844 },
  { name: "e-home-360", url: "/zh-CN", width: 360, height: 800 },
  { name: "e-apps-1440", url: "/zh-CN/apps", width: 1440, height: 900 },
  { name: "e-apps-390", url: "/zh-CN/apps", width: 390, height: 844 },
  { name: "e-cex-rating-1440", url: "/zh-CN/apps/cex?sort=rating", width: 1440, height: 900 },
  { name: "e-cex-latest-1440", url: "/zh-CN/apps/cex?sort=latest", width: 1440, height: 900 },
  { name: "e-cex-clicks-1440", url: "/zh-CN/apps/cex?sort=clicks", width: 1440, height: 900 },
  { name: "e-cex-1024", url: "/zh-CN/apps/cex?sort=latest", width: 1024, height: 800 },
  { name: "e-cex-768", url: "/zh-CN/apps/cex?sort=latest", width: 768, height: 1024 },
  { name: "e-cex-390", url: "/zh-CN/apps/cex?sort=latest", width: 390, height: 844 },
  { name: "e-cex-360", url: "/zh-CN/apps/cex?sort=latest", width: 360, height: 800 },
  { name: "e-casino-1440", url: "/zh-CN/apps/casino?sort=rating", width: 1440, height: 900 },
  { name: "e-cex-en-1440", url: "/en/apps/cex?sort=latest", width: 1440, height: 900 },
  { name: "e-home-en-1440", url: "/en", width: 1440, height: 900 },
];

fs.mkdirSync(OUT, { recursive: true });
const launchOpts = { args: ["--no-sandbox", "--disable-dev-shm-usage"] };
if (fs.existsSync(FULL_CHROME)) launchOpts.executablePath = FULL_CHROME;

const browser = await chromium.launch(launchOpts);
const results = [];
for (const shot of SHOTS) {
  const page = await browser.newPage({ viewport: { width: shot.width, height: shot.height } });
  const url = `${BASE}${shot.url}`;
  let status = null;
  try {
    const res = await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
    status = res?.status() ?? null;
  } catch (e) {
    console.log(`${shot.name}: GOTO FAILED ${String(e).slice(0, 120)}`);
    results.push({ ...shot, url, http: null, overflowX: null, error: String(e).slice(0, 200) });
    await page.close();
    continue;
  }
  await page.waitForTimeout(1200);
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
  }));
  const file = path.join(OUT, `${shot.name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  const size = fs.statSync(file).size;
  results.push({ ...shot, url, http: status, bytes: size, ...overflow });
  console.log(
    `${shot.name}: HTTP ${status} ${size} bytes overflowX=${overflow.overflowX} (${overflow.scrollWidth}>${overflow.innerWidth})`,
  );
  await page.close();
}
await browser.close();
fs.writeFileSync(path.join(OUT, "e-shots.json"), JSON.stringify(results, null, 2));
const bad = results.filter((r) => r.http !== 200 || r.overflowX);
if (bad.length > 0) {
  console.error("FAILED shots:", JSON.stringify(bad, null, 2));
  process.exit(1);
}
console.log(`OK: ${results.length} screenshots, no HTTP errors, no horizontal overflow.`);
