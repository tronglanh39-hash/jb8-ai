#!/usr/bin/env node
/** P0 轮前后对比截图（Playwright + 系统 Chromium），本地 dev 用。
 * 用法：JB8_BASE_URL=http://localhost:3100 node scripts/p0-screenshots.mjs before|after
 * 输出：docs/screenshots-p0/<before|after>/*.png
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const STAGE = process.argv[2] === "after" ? "after" : "before";
const OUT = path.join(ROOT, "docs/screenshots-p0", STAGE);
const BASE = process.env.JB8_BASE_URL ?? "http://localhost:3100";
const FULL_CHROME = path.join(
  process.env.HOME ?? "",
  ".cache/ms-playwright/chromium-1255/chrome-linux64/chrome",
);

const SHOTS = [
  { name: "en-home", url: "/en", width: 1440, height: 900, fullPage: false },
  { name: "en-community", url: "/en/community", width: 1440, height: 900, fullPage: false },
  { name: "en-apps", url: "/en/apps", width: 1440, height: 900, fullPage: false },
  { name: "en-platform-bc-game", url: "/en/platform/bc-game", width: 1440, height: 900, fullPage: false },
  { name: "en-platform-binance", url: "/en/platform/binance", width: 1440, height: 900, fullPage: false },
  { name: "en-explorer-result", url: "/en/explorer/result?q=1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa", width: 1440, height: 900, fullPage: false },
  { name: "zh-home", url: "/zh-CN", width: 1440, height: 900, fullPage: false },
  { name: "zh-platform-bc-game", url: "/zh-CN/platform/bc-game", width: 1440, height: 900, fullPage: false },
];

fs.mkdirSync(OUT, { recursive: true });
const launchOpts = { args: ["--no-sandbox", "--disable-dev-shm-usage"] };
if (fs.existsSync(FULL_CHROME)) launchOpts.executablePath = FULL_CHROME;
const browser = await chromium.launch(launchOpts);
const results = [];
for (const shot of SHOTS) {
  const page = await browser.newPage({ viewport: { width: shot.width, height: shot.height } });
  const url = `${BASE}${shot.url}`;
  let res = null;
  try {
    res = await page.goto(url, { waitUntil: "networkidle", timeout: 90000 });
  } catch (e) {
    console.log(`${shot.name}: GOTO FAIL ${String(e).slice(0, 120)}`);
  }
  await page.waitForTimeout(2000);
  const file = path.join(OUT, `${shot.name}.png`);
  await page.screenshot({ path: file, fullPage: shot.fullPage });
  const size = fs.statSync(file).size;
  results.push({ ...shot, url, http: res?.status() ?? null, bytes: size });
  console.log(`${shot.name}: HTTP ${res?.status()} ${size} bytes`);
  await page.close();
}
await browser.close();
fs.writeFileSync(path.join(OUT, "shots.json"), JSON.stringify(results, null, 2));
console.log(`done -> ${OUT}`);
