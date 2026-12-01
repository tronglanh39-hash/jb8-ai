/* P1 A-group acceptance probes (local dev server, read-only). */
import { chromium } from "playwright";

const BASE = process.env.JB8_BASE_URL || "http://localhost:3100";
const out = {};

async function probe(browser, tag, url, fn) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const res = await page.goto(`${BASE}${url}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  out[tag] = { url, http: res?.status() ?? 0, ...(await fn(page)) };
  await page.close();
}

const browser = await chromium.launch();

// A-2: visible search label + compare table with 3 selected
await probe(browser, "compare-en", "/en/apps/casino?compare=stake,bc-game,shuffle", async (page) => {
  const label = await page.locator('label[for="category-search"]').first();
  return {
    visibleSearchLabel: (await label.count()) > 0 ? (await label.first().innerText()) : null,
    compareTable: (await page.locator("table").count()) > 0,
    compareCaption: (await page.locator("table").first().innerText().catch(() => "")).slice(0, 400),
    compareSelectedCount: await page.locator('a[aria-label*="Compare"], [data-testid="compare-table"]').count(),
  };
});

// A-1: metric aria-labels on casino cards
await probe(browser, "metrics-en", "/en/apps/casino", async (page) => {
  const labelled = await page.$$eval("[aria-label]", (els) =>
    els.map((e) => e.getAttribute("aria-label")).filter((s) => /click|hotness|review/i.test(s ?? "")).slice(0, 12),
  );
  const body = await page.locator("main").innerText();
  return { labelled, hasRunTogether1021643: body.includes("1021643"), has4522: body.includes("4.522") };
});

// A-5: review form logged out -> login prompt
await probe(browser, "review-loggedout-en", "/en/platform/stake", async (page) => {
  const body = await page.locator("main").innerText();
  const m = body.match(/Write a review[\s\S]{0,400}/);
  return {
    hasLoginPrompt: /sign in to write|log in to write|Sign in to/i.test(body),
    reviewSnippet: m ? m[0].slice(0, 400) : null,
    hasClaimReward: body.includes("Claim reward"),
    visitButtons: (body.match(/Visit platform/g) || []).length,
  };
});

// A-6: related platform blurbs on stake page
await probe(browser, "related-en", "/en/platform/stake", async (page) => {
  const body = await page.locator("main").innerText();
  const idx = body.indexOf("Related");
  return { relatedSnippet: idx >= 0 ? body.slice(idx, idx + 1200) : null };
});

await browser.close();
console.log(JSON.stringify(out, null, 2));
