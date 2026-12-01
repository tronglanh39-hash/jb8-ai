import { chromium } from "playwright";
for (const base of ["http://127.0.0.1:3000", "http://127.0.0.1:8787"]) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
  page.on("console", (m) => { if (["error","warning"].includes(m.type())) console.log(`[${base}] console.${m.type()}:`, m.text().slice(0, 300)); });
  page.on("pageerror", (e) => console.log(`[${base}] pageerror:`, String(e).slice(0, 500)));
  page.on("requestfailed", (r) => console.log(`[${base}] reqfail:`, r.url().slice(0, 120), r.failure()?.errorText));
  await page.goto(`${base}/zh-CN/articles/top-5-asian-online-casinos-2026`, { waitUntil: "networkidle" });
  await page.waitForTimeout(4000);
  const hydrated = await page.evaluate(() => {
    // React 19: check for react root props key on body children
    const root = document.querySelector("body > *");
    const keys = root ? Object.keys(root).filter((k) => k.startsWith("__react")) : [];
    return { reactKeys: keys.length, hasNextData: !!document.getElementById("__next_f"), scripts: [...document.scripts].map((s) => s.src.split("/").pop()).filter(Boolean).slice(0, 8) };
  });
  console.log(`[${base}] hydration probe:`, JSON.stringify(hydrated));
  await page.click('button[aria-controls="mobile-nav"]');
  await page.waitForTimeout(600);
  console.log(`[${base}] after PW ham click, nav present:`, await page.evaluate(() => !!document.querySelector("#mobile-nav")));
  await browser.close();
}
