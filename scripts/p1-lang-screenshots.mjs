// P1 语言与社区组：改前/改后截图脚本（Playwright，读共享 dev 服务器，不启动新 server）。
// 用法：BASE=http://localhost:3100 node scripts/p1-lang-screenshots.mjs before|after
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const tag = process.argv[2] || "before";
const base = process.env.BASE || "http://localhost:3100";
const outDir = `docs/p1-lang-screenshots/${tag}`;
mkdirSync(outDir, { recursive: true });

const pages = [
  { name: "en-home", url: "/en" },
  { name: "zh-home", url: "/zh-CN" },
  { name: "en-apps", url: "/en/apps" },
  { name: "zh-apps", url: "/zh-CN/apps" },
  { name: "en-apps-dex", url: "/en/apps/dex" },
  { name: "en-platform-bybit", url: "/en/platform/bybit" },
  { name: "zh-platform-bybit", url: "/zh-CN/platform/bybit" },
  { name: "en-community", url: "/en/community" },
  { name: "zh-community", url: "/zh-CN/community" },
  { name: "en-community-new", url: "/en/community/new" },
  { name: "ar-apps", url: "/ar/apps" },
  { name: "en-login", url: "/en/login" },
];

const browser = await chromium.launch();
const results = [];
for (const p of pages) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  try {
    const resp = await page.goto(base + p.url, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(800);
    const path = `${outDir}/${p.name}.png`;
    await page.screenshot({ path, fullPage: false });
    const htmlLang = await page.evaluate(() => document.documentElement.lang);
    const htmlDir = await page.evaluate(() => document.documentElement.dir);
    results.push({ page: p.name, url: p.url, status: resp?.status() ?? 0, htmlLang, htmlDir, shot: path });
    console.log(p.name, resp?.status(), "lang=" + htmlLang, "dir=" + htmlDir);
  } catch (e) {
    results.push({ page: p.name, url: p.url, status: 0, error: String(e) });
    console.log(p.name, "ERROR", String(e).slice(0, 200));
  }
  await ctx.close();
}
await browser.close();
writeFileSync(`${outDir}/manifest.json`, JSON.stringify(results, null, 2));
console.log("done ->", outDir);
