// Top5 rewrite round: split screenshot run (one browser per page, to avoid the
// OOM the single-browser run hit in the previous round). Same pages, checks and
// output filenames as scripts/top5-screenshots.mjs; checks.json is written
// incrementally per page. Usage: TOP5_BASE_URL=http://localhost:3002 node .top5-rewrite/screenshots-split.mjs
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.TOP5_BASE_URL ?? "http://localhost:3002";
const OUT = path.join(process.cwd(), "docs/previews/top5-casinos");
fs.mkdirSync(OUT, { recursive: true });

const PAGES = [
  { name: "article-zh-pc", url: "/zh-CN/articles/top-5-asian-online-casinos-2026", width: 1440, height: 900 },
  { name: "article-zh-h5", url: "/zh-CN/articles/top-5-asian-online-casinos-2026", width: 390, height: 844 },
  { name: "article-en-pc", url: "/en/articles/top-5-asian-online-casinos-2026", width: 1440, height: 900 },
  { name: "article-en-h5", url: "/en/articles/top-5-asian-online-casinos-2026", width: 390, height: 844 },
  { name: "article-ar-pc", url: "/ar/articles/top-5-asian-online-casinos-2026", width: 1440, height: 900 },
  { name: "article-ar-h5", url: "/ar/articles/top-5-asian-online-casinos-2026", width: 390, height: 844 },
  { name: "home-zh-pc", url: "/zh-CN", width: 1440, height: 900 },
  { name: "home-zh-h5", url: "/zh-CN", width: 390, height: 844 },
];

const checks = [];
for (const p of PAGES) {
  const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
  try {
    const context = await browser.newContext({ viewport: { width: p.width, height: p.height } });
    const page = await context.newPage();
    const errors = [];
    const failedRequests = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("response", (r) => {
      if (r.status() >= 400 && !r.url().includes("/api/notifications/unread")) {
        failedRequests.push(`${r.status()} ${r.url()}`);
      }
    });
    page.on("console", (m) => {
      if (m.type() === "error" && !m.text().startsWith("Failed to load resource:")) errors.push(m.text());
    });
    await page.goto(BASE + p.url, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(1500);
    // Scroll through once so lazy images load before the full-page shot.
    await page.evaluate(async () => {
      for (let y = 0; y <= document.body.scrollHeight; y += 800) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 100)); }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(800);
    const metrics = await page.evaluate(() => {
      const h1s = [...document.querySelectorAll("h1")].map((h) => h.textContent?.trim() ?? "");
      const main = document.querySelector("main");
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        h1Count: h1s.length,
        h1: h1s[0] ?? "",
        dir: main ? getComputedStyle(main).direction : null,
        title: document.title,
        featuredCard: !!document.querySelector('a[href*="/articles/top-5-asian-online-casinos-2026"]'),
      };
    });
    const overflow = metrics.scrollWidth > metrics.innerWidth;
    await page.screenshot({ path: path.join(OUT, `${p.name}.png`), fullPage: false });
    await page.screenshot({ path: path.join(OUT, `${p.name}-full.png`), fullPage: true });
    checks.push({ ...p, ...metrics, overflow, jsErrors: errors, failedRequests });
    console.log(`${p.name}: overflow=${overflow} h1=${metrics.h1Count} dir=${metrics.dir} errors=${errors.length} failedReq=${failedRequests.length}`);
    await context.close();
  } finally {
    await browser.close();
  }
  fs.writeFileSync(path.join(OUT, "checks.json"), JSON.stringify(checks, null, 2));
}
const failed = checks.filter((c) => {
  const isArticle = c.url.includes("/articles/");
  if (isArticle) return c.overflow || c.h1Count !== 1 || c.jsErrors.length > 0 || c.failedRequests.length > 0;
  return c.overflow || !c.featuredCard;
});
console.log(failed.length ? `FAILED: ${failed.map((f) => f.name).join(", ")}` : "ALL CHECKS PASSED");
if (failed.length) process.exitCode = 1;
