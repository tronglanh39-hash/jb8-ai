#!/usr/bin/env node
/** JB8.ai staging 验收实拍（8c565661）：Playwright + 系统 Chromium，直连 staging。
 * 输出：staging-shots/8c565661-*.png；同时检查横向溢出与 HTTP 状态。 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "staging-shots");
const BASE = "https://jb8-ai-staging.tronglanh39.workers.dev";
fs.mkdirSync(OUT, { recursive: true });

const SHOTS = [
  { name: "8c565661-home-1280", url: "/zh-CN", width: 1280, height: 800, fullPage: false },
  { name: "8c565661-home-390", url: "/zh-CN", width: 390, height: 844, fullPage: false },
  { name: "8c565661-home-390-full", url: "/zh-CN", width: 390, height: 844, fullPage: true },
  { name: "8c565661-explorer-1280", url: "/zh-CN/explorer", width: 1280, height: 800, fullPage: false },
  { name: "8c565661-explorer-390", url: "/zh-CN/explorer", width: 390, height: 844, fullPage: false },
  { name: "8c565661-result-1280", url: "/zh-CN/explorer/result?q=1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa", width: 1280, height: 800, fullPage: false },
  { name: "8c565661-stake-1280", url: "/zh-CN/platform/stake", width: 1280, height: 800, fullPage: false },
  { name: "8c565661-stake-390", url: "/zh-CN/platform/stake", width: 390, height: 844, fullPage: false },
  { name: "8c565661-dex-1280", url: "/zh-CN/category/dex", width: 1280, height: 800, fullPage: false },
  { name: "8c565661-dex-390", url: "/zh-CN/category/dex", width: 390, height: 844, fullPage: false },
  { name: "8c565661-brand-1280", url: "/zh-CN/brand", width: 1280, height: 800, fullPage: false },
];

const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
for (const shot of SHOTS) {
  const page = await browser.newPage({ viewport: { width: shot.width, height: shot.height } });
  const url = `${BASE}${shot.url}`;
  let status = 0;
  try {
    const res = await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
    status = res?.status() ?? 0;
  } catch (e) {
    console.log(`${shot.name}: GOTO FAIL ${String(e).slice(0, 120)}`);
    await page.close();
    continue;
  }
  await page.waitForTimeout(2000);
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
  }));
  const file = path.join(OUT, `${shot.name}.png`);
  await page.screenshot({ path: file, fullPage: shot.fullPage });
  console.log(`${shot.name}: HTTP ${status} overflowX=${overflow.overflowX} (${overflow.scrollWidth}>${overflow.innerWidth}) -> ${file}`);
  await page.close();
}
await browser.close();
console.log("done");
