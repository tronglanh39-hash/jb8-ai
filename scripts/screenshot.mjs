#!/usr/bin/env node
/** JB8.ai — 生产截图脚本（Playwright + 系统 Chromium）。
 * 用法：先 `npm run build && PORT=3100 npm run start`，再 `node scripts/screenshot.mjs`。
 * 输出：docs/screenshots/*.png；同时检查横向溢出（scrollWidth <= innerWidth）。
 * 若默认 headless shell 未安装，改用已下载的完整 Chromium 可执行文件。
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "docs/screenshots");
const BASE = process.env.JB8_BASE_URL ?? "http://localhost:3100";
const FULL_CHROME = path.join(
  process.env.HOME ?? "",
  ".cache/ms-playwright/chromium-1255/chrome-linux64/chrome",
);

const SHOTS = [
  { name: "home-desktop", url: "/zh-CN", width: 1440, height: 900, fullPage: true },
  { name: "home-mobile", url: "/zh-CN", width: 390, height: 844, fullPage: true },
  { name: "explorer-desktop", url: "/zh-CN/explorer", width: 1440, height: 900, fullPage: false },
  { name: "explorer-result-desktop", url: "/zh-CN/explorer/result?q=1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa", width: 1440, height: 900, fullPage: false },
  { name: "explorer-mobile", url: "/zh-CN/explorer", width: 390, height: 844, fullPage: false },
  { name: "admin-desktop", url: "/admin", width: 1440, height: 900, fullPage: false },
  { name: "brand-desktop", url: "/zh-CN/brand", width: 1440, height: 900, fullPage: true },
  { name: "platform-aster-desktop", url: "/zh-CN/platform/aster", width: 1440, height: 900, fullPage: false },
];

fs.mkdirSync(OUT, { recursive: true });

const launchOpts = { args: ["--no-sandbox", "--disable-dev-shm-usage"] };
if (fs.existsSync(FULL_CHROME)) launchOpts.executablePath = FULL_CHROME;

const browser = await chromium.launch(launchOpts);
const results = [];
for (const shot of SHOTS) {
  const page = await browser.newPage({ viewport: { width: shot.width, height: shot.height } });
  const url = `${BASE}${shot.url}`;
  const res = await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1500);
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
  }));
  const file = path.join(OUT, `${shot.name}.png`);
  await page.screenshot({ path: file, fullPage: shot.fullPage });
  const size = fs.statSync(file).size;
  results.push({ ...shot, url, http: res?.status() ?? null, bytes: size, ...overflow });
  console.log(`${shot.name}: HTTP ${res?.status()} ${size} bytes overflowX=${overflow.overflowX} (${overflow.scrollWidth}>${overflow.innerWidth})`);
  await page.close();
}
await browser.close();
fs.writeFileSync(path.join(OUT, "screenshots.json"), JSON.stringify(results, null, 2));
const bad = results.filter((r) => r.http !== 200 || r.overflowX);
if (bad.length > 0) {
  console.error("FAILED shots:", JSON.stringify(bad, null, 2));
  process.exit(1);
}
console.log(`OK: ${results.length} screenshots, no HTTP errors, no horizontal overflow.`);
