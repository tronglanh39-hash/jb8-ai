#!/usr/bin/env node
/** P1 A-group before/after screenshots + DOM probes (Playwright, system Chromium).
 * Usage: JB8_BASE_URL=http://localhost:3100 P1_TAG=before node /tmp/p1-shots.mjs
 * Output: ~/workspace/jb8-ai/docs/screenshots/p1-a-group/<tag>-*.png + <tag>-probe.json
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.JB8_BASE_URL ?? "http://localhost:3100";
const TAG = process.env.P1_TAG ?? "before";
const OUT = path.join(process.env.HOME ?? "", "workspace/jb8-ai/docs/screenshots/p1-a-group");
fs.mkdirSync(OUT, { recursive: true });
const FULL_CHROME = path.join(process.env.HOME ?? "", ".cache/ms-playwright/chromium-1255/chrome-linux64/chrome");
const launchOpts = { args: ["--no-sandbox", "--disable-dev-shm-usage"] };
if (fs.existsSync(FULL_CHROME)) launchOpts.executablePath = FULL_CHROME;

const SHOTS = [
  { name: `${TAG}-casino-en`, url: "/en/apps/casino", width: 1440, height: 900, fullPage: true },
  { name: `${TAG}-casino-zh`, url: "/zh-CN/apps/casino", width: 1440, height: 900, fullPage: true },
  { name: `${TAG}-casino-zh-mobile`, url: "/zh-CN/apps/casino", width: 390, height: 844, fullPage: true },
  { name: `${TAG}-stake-en`, url: "/en/platform/stake", width: 1440, height: 900, fullPage: true },
  { name: `${TAG}-stake-zh`, url: "/zh-CN/platform/stake", width: 1440, height: 900, fullPage: true },
  { name: `${TAG}-bcgame-en`, url: "/en/platform/bc-game", width: 1440, height: 900, fullPage: false },
  { name: `${TAG}-apps-en`, url: "/en/apps", width: 1440, height: 900, fullPage: true },
  { name: `${TAG}-casino-empty-en`, url: "/en/apps/casino?q=zzzznotfound", width: 1440, height: 900, fullPage: false },
];

const browser = await chromium.launch(launchOpts);
const probe = {};
for (const shot of SHOTS) {
  const page = await browser.newPage({ viewport: { width: shot.width, height: shot.height } });
  const res = await page.goto(`${BASE}${shot.url}`, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1200);
  const file = path.join(OUT, `${shot.name}.png`);
  await page.screenshot({ path: file, fullPage: shot.fullPage });
  const info = await page.evaluate(() => {
    const text = document.body.innerText;
    const countOcc = (s) => (text.split(s).length - 1);
    const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute("content") ?? "";
    const btns = [...document.querySelectorAll("a.btn-primary, button.btn-primary")].map((b) => b.textContent?.trim());
    const insufficientEn = countOcc("Not enough reviews");
    const insufficientZh = countOcc("评价不足");
    return {
      title: document.title, metaDesc, btns,
      insufficientEn, insufficientZh,
      hasCompare: /Compare/i.test(text),
      hasEmptyState: /No platforms match|没有符合|no match/i.test(text),
      leaderboardText: document.querySelector('section[aria-label*="Leaderboard"], section[aria-label*="点击榜"]')?.innerText?.slice(0, 400) ?? "",
    };
  });
  probe[shot.name] = { url: shot.url, http: res?.status() ?? null, bytes: fs.statSync(file).size, ...info };
  console.log(`${shot.name}: HTTP ${res?.status()} ${info.bytes} bytes`);
  await page.close();
}
await browser.close();
fs.writeFileSync(path.join(OUT, `${TAG}-probe.json`), JSON.stringify(probe, null, 2));
console.log(`OK: ${SHOTS.length} shots -> ${OUT}`);
