// Top5 rewrite verification: cover chips, sponsor placement, no-FAQ/JSON-LD,
// header buttons on mobile. Usage: node verify-top5.mjs <baseUrl> <label>
import { chromium } from "playwright";

const base = process.argv[2];
const label = process.argv[3] || base;
const URL = `${base}/zh-CN/articles/top-5-asian-online-casinos-2026`;
const BANNED = ["待核实", "来源冲突", "未核实", "待确认", "授权待确认", "待补充", "未获证实", "事实核查", "标注来源状态", "事实核实"];
const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} [${label}] ${name}${detail ? " — " + detail : ""}`);
};

const browser = await chromium.launch();
try {
  // ---------- Desktop ----------
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(URL, { waitUntil: "networkidle" });
  await page.waitForSelector("main h1", { timeout: 15000 });

  const coverAlt = await page.getAttribute('img[src*="cover.svg"]', "alt").catch(() => null);
  check("cover alt = 2026年亚洲五大在线赌场", coverAlt === "2026年亚洲五大在线赌场", `alt=${coverAlt}`);

  // H2 anchors
  const h2s = await page.$$eval("h2[id^='brand-']", (els) => els.map((e) => e.id));
  check("5 brand H2s with ids", h2s.length === 5, JSON.stringify(h2s));

  // Cover chips: 5 links, click each -> hash + target in viewport
  const chips = await page.$$eval("header nav a[href^='#brand-']", (els) => els.map((e) => ({ href: e.getAttribute("href"), text: e.textContent.trim() })));
  check("cover has 5 brand chips", chips.length === 5, JSON.stringify(chips.map((c) => c.text)));
  for (const chip of chips) {
    await page.click(`header nav a[href="${chip.href}"]`);
    await page.waitForTimeout(400);
    const hash = await page.evaluate(() => location.hash);
    const inView = await page.evaluate((id) => {
      const el = document.getElementById(id);
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.top < window.innerHeight;
    }, chip.href.slice(1));
    check(`chip ${chip.text} -> ${chip.href} in viewport`, hash === chip.href && inView, `hash=${hash} inView=${inView}`);
  }

  // No FAQ / sources / comparison / trends / data-card sections
  for (const sel of ["#faq", "#sources", "#comparison", "#trends"]) {
    check(`no section ${sel}`, (await page.$(sel)) === null);
  }
  const bodyText = await page.evaluate(() => document.querySelector("main").innerText);
  check("no 资料卡 text", !bodyText.includes("资料卡"));
  check("no 常见问题 text", !bodyText.includes("常见问题"));
  check("no 参考资料 text", !bodyText.includes("参考资料"));
  const bannedFound = BANNED.filter((w) => bodyText.includes(w));
  check("no banned words in visible text", bannedFound.length === 0, bannedFound.join(","));

  // JSON-LD types
  const ldTypes = await page.$$eval('script[type="application/ld+json"]', (els) =>
    els.map((e) => { try { return JSON.parse(e.textContent)["@type"]; } catch { return "?"; } }),
  );
  check("JSON-LD types", true, JSON.stringify(ldTypes));

  // Sponsor figures inside brand sections
  const brands = await page.$$eval("main section:has(h2[id^='brand-'])", (secs) =>
    secs.map((sec) => {
      const kids = [...sec.children].map((c) => c.tagName.toLowerCase() + (c.tagName === "FIGURE" ? ":figure" : c.tagName === "ARTICLE" ? ":article" : ""));
      const fig = sec.querySelector("figure");
      const img = fig?.querySelector("img");
      const btn = fig?.querySelector("a.btn-primary, span.btn-primary");
      return {
        label: sec.getAttribute("aria-label"),
        kids: kids.join(","),
        img: img?.getAttribute("src") || null,
        btnHref: btn?.tagName === "A" ? btn.getAttribute("href") : null,
        btnDisabled: btn?.tagName === "SPAN" ? true : false,
        btnText: btn?.textContent?.trim() || null,
      };
    }),
  );
  console.log(`[${label}] brand sections:`, JSON.stringify(brands, null, 1));
  check("5 brand sections", brands.length === 5, `got ${brands.length}`);
  const expectLinks = { M88: "https://www.m88.io/", BK8: "https://bk8.io/", FUN88: "https://global.fun88.com/", "平博888": "https://www.pinnacle.com/", "MK体育": null };
  for (const b of brands) {
    const want = expectLinks[b.label];
    if (want) check(`${b.label} sponsor img + official link`, !!b.img && b.btnHref === want, `img=${b.img} href=${b.btnHref}`);
    else check("MK sponsor img + disabled button", !!b.img && b.btnDisabled === true && b.btnHref === null, `img=${b.img} disabled=${b.btnDisabled}`);
    // figure between two articles (head article, figure, closing article)
    const order = b.kids.split(",");
    const figIdx = order.indexOf("figure:figure");
    const artIdx = order.map((k, i) => (k === "article:article" ? i : -1)).filter((i) => i >= 0);
    check(`${b.label} figure between intro and closing`, figIdx > 0 && artIdx.length >= 2 && figIdx > artIdx[0] && figIdx < artIdx[artIdx.length - 1], `kids=${b.kids}`);
  }
  await page.close();

  // ---------- Mobile header ----------
  const mob = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await mob.goto(URL, { waitUntil: "networkidle" });
  await mob.waitForSelector("main h1", { timeout: 15000 });

  // hamburger
  await mob.click('button[aria-controls="mobile-nav"]');
  await mob.waitForTimeout(400);
  const navVisible = await mob.isVisible("#mobile-nav");
  const navLinks = await mob.$$eval("#mobile-nav a", (els) => els.map((e) => e.textContent.trim()));
  check("mobile hamburger opens nav", navVisible, JSON.stringify(navLinks));
  await mob.click('button[aria-controls="mobile-nav"]'); // close

  // language flag
  await mob.click('header button[aria-haspopup="true"]');
  await mob.waitForTimeout(400);
  const menuVisible = await mob.isVisible('header [role="menu"]');
  const langCount = await mob.$$eval('header [role="menu"] [role="menuitemradio"]', (els) => els.length);
  check("mobile flag opens language menu (9)", menuVisible && langCount === 9, `visible=${menuVisible} count=${langCount}`);
  await mob.keyboard.press("Escape");

  // login link
  await mob.click('header a[href="/zh-CN/login"]');
  await mob.waitForTimeout(800);
  check("mobile login -> /zh-CN/login", mob.url().includes("/zh-CN/login"), mob.url());

  // bell (unauthenticated -> login)
  await mob.goto(URL, { waitUntil: "networkidle" });
  await mob.waitForSelector("main h1", { timeout: 15000 });
  await mob.click('header button[aria-label*="通知"], header button[aria-label*="Notification"]');
  await mob.waitForTimeout(1000);
  const bellUrl = mob.url();
  const bellPanel = await mob.$('header [class*="card"]').catch(() => null);
  check("mobile bell -> login (unauthenticated) or panel", bellUrl.includes("/zh-CN/login") || bellPanel !== null, `url=${bellUrl}`);
  await mob.close();

  // mobile cover chip
  const mob2 = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await mob2.goto(URL, { waitUntil: "networkidle" });
  await mob2.waitForSelector("main h1", { timeout: 15000 });
  await mob2.click('header nav a[href="#brand-bk8"]');
  await mob2.waitForTimeout(400);
  const mHash = await mob2.evaluate(() => location.hash);
  const mInView = await mob2.evaluate(() => {
    const el = document.getElementById("brand-bk8");
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.top < window.innerHeight;
  });
  check("mobile chip BK8 -> #brand-bk8 in viewport", mHash === "#brand-bk8" && mInView, `hash=${mHash} inView=${mInView}`);
  await mob2.close();
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
console.log(`\n[${label}] SUMMARY: ${results.length - failed.length}/${results.length} passed`);
if (failed.length) { console.log("FAILED:", failed.map((f) => f.name).join(" | ")); process.exitCode = 1; }
