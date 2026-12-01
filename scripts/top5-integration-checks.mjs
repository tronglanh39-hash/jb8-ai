/**
 * 专题《2026年亚洲五大在线赌场》集成扩展核查（Playwright，本地服务）。
 * 用法：先起本地服务，再跑 `TOP5_BASE_URL=http://localhost:3001 node scripts/top5-integration-checks.mjs`。
 * 输出：docs/previews/top5-casinos/integration-checks.json。
 * 检查：九语言文章页标题/描述/关键词/H1/dir/JSON-LD(改写后 2 段 Article +
 * BreadcrumbList，FAQ 已删）/canonical/hreflang/OG/
 * 品牌官网链接/回退提示缺席/赞助占位 5 项/目录锚点跳转；首页资讯精选卡片排首位；
 * sitemap 含九语言 URL；H5 390 溢出抽查。
 * 注意：sponsorPendingCount 用 body.textContent 计数，会把内联 RSC/JSON
 * 负载里的词典字符串（如 explorer pendingBlock、platform rewardPending
 * "Pending verification"）也算进去，不是可见文本禁词；可见文本禁词以
 * .top5-rewrite/verify-9lang.mjs 的 main.innerText 核查为准（九语言均为 0）。
 * coverAlt 取页面第一个 img[alt]（站点头图 Logo，alt 为空），不是封面图；
 * 封面 alt 以 verify-9lang.json 的 img[src*="cover.svg"] 为准。
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.TOP5_BASE_URL ?? "http://localhost:3001";
const OUT = path.join(process.cwd(), "docs/previews/top5-casinos");
const LOCALES = ["zh-CN", "zh-TW", "en", "ja", "ko", "es", "ar", "th", "fr"];
const SLUG = "top-5-asian-online-casinos-2026";

const browser = await chromium.launch();
const results = {};
try {
  for (const locale of LOCALES) {
    const url = `/${locale}/articles/${SLUG}`;
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const errors = [];
    const failedReqs = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("response", (r) => {
      if (r.status() >= 400 && !r.url().includes("/api/notifications/unread")) failedReqs.push(`${r.status()} ${r.url()}`);
    });
    page.on("console", (m) => {
      if (m.type() === "error" && !m.text().startsWith("Failed to load resource:")) errors.push(m.text());
    });
    const resp = await page.goto(BASE + url, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(800);
    const info = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const qa = (s) => [...document.querySelectorAll(s)];
      const ld = qa('script[type="application/ld+json"]').map((el) => {
        try { return JSON.parse(el.textContent || ""); } catch { return null; }
      });
      return {
        status: null,
        title: document.title,
        h1: qa("h1").map((h) => h.textContent?.trim()),
        dir: document.documentElement.dir || document.querySelector("div[dir]")?.getAttribute("dir") || null,
        htmlLang: document.documentElement.lang,
        metaDescription: q('meta[name="description"]')?.getAttribute("content") ?? null,
        metaKeywords: q('meta[name="keywords"]')?.getAttribute("content") ?? null,
        canonical: q('link[rel="canonical"]')?.getAttribute("href") ?? null,
        hreflangs: qa('link[rel="alternate"][hreflang]').map((l) => l.getAttribute("hreflang")),
        ogTitle: q('meta[property="og:title"]')?.getAttribute("content") ?? null,
        ogDescription: q('meta[property="og:description"]')?.getAttribute("content") ?? null,
        ogImage: q('meta[property="og:image"]')?.getAttribute("content") ?? null,
        ogType: q('meta[property="og:type"]')?.getAttribute("content") ?? null,
        jsonLdTypes: ld.map((x) => x?.["@type"] ?? null),
        jsonLdFaqCount: (ld.find((x) => x?.["@type"] === "FAQPage")?.mainEntity ?? []).length,
        brandLinks: qa('a[target="_blank"][href*="m88"], a[target="_blank"][href*="bk8"], a[target="_blank"][href*="fun88"], a[target="_blank"][href*="pinnacle"], a[target="_blank"][href*="sportsmk"]')
          .map((a) => a.getAttribute("href")),
        allExternalHrefs: qa('a[target="_blank"]').map((a) => a.getAttribute("href")).filter(Boolean),
        hasFallbackNotice: document.body.textContent?.includes("尚未发布") || document.body.textContent?.includes("not published yet") || document.body.textContent?.includes("لم يتم نشر") || false,
        sponsorPendingCount: (document.body.textContent?.match(/待补充|pending|قيد الانتظار|Pending/g) ?? []).length,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        hasComparison: !!document.querySelector("#comparison"),
        tocLinks: qa('nav a[href^="#"], a[href^="#brand-"], a[href^="#comparison"]').map((a) => a.getAttribute("href")),
        coverAlt: q('img[alt]')?.getAttribute("alt") ?? null,
        coverSrc: [...qa("img")].map((i) => i.getAttribute("src")).find((s) => s?.includes("top5-casinos")) ?? null,
      };
    });
    info.status = resp?.status() ?? null;
    // 目录锚点跳转：点 #brand-bk8，检查 location.hash 与目标可见
    let anchorOk = null;
    try {
      await page.click('a[href="#brand-bk8"]', { timeout: 5000 });
      await page.waitForTimeout(600);
      anchorOk = await page.evaluate(() => location.hash === "#brand-bk8" && !!document.querySelector("#brand-bk8"));
    } catch (e) {
      anchorOk = `click-failed: ${String(e).slice(0, 120)}`;
    }
    results[locale] = { ...info, anchorBrandBk8: anchorOk, jsErrors: errors, failedRequests: failedReqs, overflow: info.scrollWidth > info.innerWidth };
    // eslint-disable-next-line no-console
    console.log(`${locale}: status=${info.status} h1=${info.h1.length} dir=${info.dir} ld=${info.jsonLdTypes.join(",")} faq=${info.jsonLdFaqCount} overflow=${results[locale].overflow} errors=${errors.length}`);
    await context.close();
  }
  // 首页：资讯精选卡片排首位 + 链接到文章页
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto(`${BASE}/zh-CN`, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(800);
    results.homeZhCN = await page.evaluate(() => {
      const card = document.querySelector(`a[href*="/articles/${"top-5-asian-online-casinos-2026"}"]`);
      const section = card?.closest("section") ?? card?.parentElement?.parentElement;
      const siblings = section ? [...section.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")) : [];
      const articleLinks = siblings.filter((href) => href?.includes("/articles/"));
      return {
        featuredCardPresent: !!card,
        cardHref: card?.getAttribute("href") ?? null,
        cardText: card?.textContent?.trim().slice(0, 80) ?? null,
        // “排首位”指文章卡片中的第一张（“查看全部”链接不计入文章卡片）
        firstArticleLinkIsTop5: articleLinks[0]?.includes("top-5-asian-online-casinos-2026") ?? false,
        articleLinksHead: articleLinks.slice(0, 5),
        sectionLinksHead: siblings.slice(0, 5),
      };
    });
    // eslint-disable-next-line no-console
    console.log("home-zh:", JSON.stringify(results.homeZhCN));
    await context.close();
  }
  // sitemap
  {
    const context = await browser.newContext();
    const page = await context.newPage();
    const resp = await page.goto(`${BASE}/sitemap.xml`, { timeout: 60000 });
    const text = (await resp?.text()) ?? "";
    results.sitemap = {
      status: resp?.status() ?? null,
      top5Urls: LOCALES.filter((l) => text.includes(`/${l}/articles/${SLUG}`)),
      count: (text.match(new RegExp(SLUG, "g")) ?? []).length,
    };
    // eslint-disable-next-line no-console
    console.log("sitemap:", JSON.stringify(results.sitemap));
    await context.close();
  }
  // H5 390 溢出抽查：zh / en / ar
  for (const locale of ["zh-CN", "en", "ar"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`${BASE}/${locale}/articles/${SLUG}`, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(800);
    const m = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      h1: [...document.querySelectorAll("h1")].map((h) => h.textContent?.trim()),
      dir: document.documentElement.dir || document.querySelector("div[dir]")?.getAttribute("dir") || null,
    }));
    results[`h5-${locale}`] = { ...m, overflow: m.scrollWidth > m.innerWidth, jsErrors: errors };
    // eslint-disable-next-line no-console
    console.log(`h5-${locale}: overflow=${m.scrollWidth > m.innerWidth} h1=${m.h1.length} dir=${m.dir}`);
    await context.close();
  }
} finally {
  await browser.close();
}
fs.writeFileSync(path.join(OUT, "integration-checks.json"), JSON.stringify(results, null, 2));
// eslint-disable-next-line no-console
console.log("wrote", path.join(OUT, "integration-checks.json"));
