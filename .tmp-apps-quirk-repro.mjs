/* 复现 /en/apps 分类 pill 点击后列表是否即时过滤（不刷新）。
 * 用法：node .tmp-apps-quirk-repro.mjs [baseUrl] */
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3100";
const exe = process.env.PW_CHROMIUM || undefined;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();
const failures = [];
page.on("console", (m) => { if (m.type() === "error") console.log("[console.error]", m.text().slice(0, 300)); });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 300)));
page.on("requestfailed", (r) => console.log("[reqfail]", r.url().slice(0, 160), r.failure()?.errorText));
page.on("request", (r) => { if (r.url().includes("/en/apps") && r.headers()["rsc"]) console.log("[rsc-req]", r.url().slice(0, 200)); });
page.on("response", async (res) => {
  const u = res.url();
  if (u.includes("/en/apps") && res.request().headers()["rsc"]) {
    const body = await res.text().catch(() => "");
    const hasFun = /MissAV/.test(body), hasBin = /binance/.test(body);
    console.log(`[rsc-res] ${res.status()} len=${body.length} url=${u.slice(0, 160)} hasMissAV=${hasFun} hasBinance=${hasBin}`);
  }
});

async function browseState(step) {
  const st = await page.evaluate(() => {
    const h2s = [...document.querySelectorAll("h2")].map((h) => h.textContent);
    const target = [...document.querySelectorAll("h2")].find((h) => /platforms/i.test(h.textContent || ""));
    if (!target) return { heading: null, cards: -1, h2s };
    const section = target.closest("section");
    const cards = section ? section.querySelectorAll('a[href*="/platform/"]').length : -1;
    const names = section ? [...section.querySelectorAll('a[href*="/platform/"]')].slice(0, 3).map((a) => a.getAttribute("href")) : [];
    return { heading: target.textContent, cards, h2s, names };
  });
  console.log(`[${step}] url=${page.url()} heading=${JSON.stringify(st.heading)} browseCards=${st.cards} sample=${JSON.stringify(st.names || [])}`);
  return { heading: st.heading, cards: st.cards, url: page.url() };
}

async function clickPill(cat, step) {
  const pill = page.locator(`a[href*="category=${cat}"]`).first();
  const href = await pill.getAttribute("href");
  console.log(`[${step}] pill href=${href}`);
  await pill.scrollIntoViewIfNeeded();
  await pill.click();
  try {
    await page.waitForURL(new RegExp(`category=${cat}`), { timeout: 8000 });
    console.log(`[${step}] url changed OK`);
  } catch {
    console.log(`[${step}] URL DID NOT CHANGE within 8s`);
  }
  await page.waitForTimeout(2500);
  return browseState(step);
}

try {
  await page.goto(`${base}/en/apps`, { waitUntil: "networkidle", timeout: 60000 });
  const before = await browseState("initial");
  const fun = await clickPill("fun-web", "click fun-web");
  const cex = await clickPill("cex", "click cex");
  const dex = await clickPill("dex", "click dex");
  await page.goBack();
  await page.waitForTimeout(2000);
  const back = await browseState("back");
  await page.goForward();
  await page.waitForTimeout(2000);
  const fwd = await browseState("forward");

  const checks = [
    ["fun-web url", /category=fun-web/.test(fun.url)],
    ["cex url", /category=cex/.test(cex.url)],
    ["dex url", /category=dex/.test(dex.url)],
    ["cex filtered (cards < initial)", cex.cards < before.cards],
    ["dex filtered (cards < initial)", dex.cards < before.cards],
    ["cex != dex count", cex.cards !== dex.cards],
    ["back returns to cex", /category=cex/.test(back.url) && back.cards === cex.cards],
    ["forward returns to dex", /category=dex/.test(fwd.url) && fwd.cards === dex.cards],
  ];
  for (const [name, ok] of checks) {
    console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
    if (!ok) failures.push(name);
  }
  console.log(failures.length ? `RESULT: REPRODUCED (${failures.length} failures)` : "RESULT: OK");
} catch (e) {
  console.error("ERROR", e.message);
  failures.push("exception");
} finally {
  await browser.close();
}
process.exit(failures.length ? 1 : 0);
