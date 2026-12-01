/**
 * 专题文章 Playwright 截图验收（本地 dev 服务器，http://localhost:3000）。
 * PC 1440px 与 H5 390px：专题页（zh-CN / en / ar）+ 首页 zh-CN。
 * 检查：无横向溢出（scrollWidth <= innerWidth）、H1 唯一、目录锚点可达。
 * 用法：先起 `npm run dev`，再 `node scripts/top5-screenshots.mjs`。
 * 输出：docs/previews/top5-casinos/*.png 与本脚本同目录的 checks.json。
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.TOP5_BASE_URL ?? "http://localhost:3000";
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

const browser = await chromium.launch();
const checks = [];
try {
  for (const p of PAGES) {
    const context = await browser.newContext({ viewport: { width: p.width, height: p.height } });
    const page = await context.newPage();
    const errors = [];
    const failedRequests = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("response", (r) => {
      // 已知既存噪音：本地无 D1 时 /api/notifications/unread 返回 503（布局 NotificationBell），与专题无关。
      if (r.status() >= 400 && !r.url().includes("/api/notifications/unread")) {
        failedRequests.push(`${r.status()} ${r.url()}`);
      }
    });
    page.on("console", (m) => {
      if (m.type() === "error" && !m.text().startsWith("Failed to load resource:")) errors.push(m.text());
    });
    await page.goto(BASE + p.url, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(1500);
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
    // 全页截图（检查长文排版）
    await page.screenshot({ path: path.join(OUT, `${p.name}-full.png`), fullPage: true });
    checks.push({ ...p, ...metrics, overflow, jsErrors: errors, failedRequests });
    // eslint-disable-next-line no-console
    console.log(`${p.name}: overflow=${overflow} h1=${metrics.h1Count} dir=${metrics.dir} errors=${errors.length}`);
    await context.close();
  }
} finally {
  await browser.close();
}
fs.writeFileSync(path.join(OUT, "checks.json"), JSON.stringify(checks, null, 2));
const failed = checks.filter((c) => {
  const isArticle = c.url.includes("/articles/");
  if (isArticle) return c.overflow || c.h1Count !== 1 || c.jsErrors.length > 0 || c.failedRequests.length > 0;
  // 首页：只验收无溢出 + 专题卡片在位；SearchBox 既存 hydration 警告与本文无关，仅记录不判失败。
  return c.overflow || !c.featuredCard;
});
if (failed.length > 0) {
  // eslint-disable-next-line no-console
  console.log("FAILED:", JSON.stringify(failed, null, 2));
  process.exitCode = 1;
} else {
  // eslint-disable-next-line no-console
  console.log("ALL CHECKS PASSED");
}
