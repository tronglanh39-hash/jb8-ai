// Top5 rewrite round: 9-language CMS verification + image checks (scroll-triggered).
// Usage: TOP5_BASE_URL=http://localhost:3002 node /tmp/top5-verify-9lang.mjs
// Writes docs/previews/top5-casinos/verify-9lang.json and image-checks-9lang.json
// (same shape as the previous round's image-checks-9lang.json).
// Banned-word lists: zh terms from the task; per-language equivalents grounded
// in the OLD D1 text (each confirmed present in the old translations before
// this round's import): en to be verified/fact-check/conflicting sources;
// ja 未確認/未解決; ko 미확인; th ยังไม่ได้รับการยืนยัน/ตรวจสอบข้อเท็จจริง;
// es pendiente de verificación/verificación de hechos; fr à vérifier/
// vérification des faits; ar التحقق من الحقائق/بحاجة إلى تحقق.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.TOP5_BASE_URL ?? "http://localhost:3002";
const OUT = path.join(process.cwd(), "docs/previews/top5-casinos");
const SLUG = "top-5-asian-online-casinos-2026";
const LOCALES = ["zh-CN", "zh-TW", "en", "ja", "ko", "es", "ar", "th", "fr"];
const BANNED = {
  "zh-CN": ["待核实", "来源冲突", "未核实", "待确认", "授权待确认", "待补充", "未获证实", "事实核查", "标注来源状态"],
  "zh-TW": ["待核實", "來源衝突", "未核實", "待確認", "授權待確認", "待補充", "未獲證實", "事實核查", "標註來源狀態"],
  en: ["to be verified", "pending verification", "unverified", "not verified", "fact-check", "fact check", "source status", "awaiting verification", "yet to be verified", "to be confirmed", "conflicting sources"],
  ja: ["未確認", "確認待ち", "未検証", "要確認", "ファクトチェック", "未解決", "出典の状態"],
  ko: ["미확인", "확인 대기", "검증되지 않은", "팩트체크", "아직 확인되지"],
  th: ["ยังไม่ได้รับการยืนยัน", "รอการยืนยัน", "ตรวจสอบข้อเท็จจริง", "ยังไม่ได้ตรวจสอบ"],
  es: ["por verificar", "pendiente de verificación", "no verificado", "verificación de hechos", "sin verificar", "aún no verificado"],
  fr: ["à vérifier", "en attente de vérification", "non vérifié", "vérification des faits", "pas encore vérifié"],
  ar: ["قيد التحقق", "لم يتم التحقق", "غير موثّق", "التحقق من الحقائق", "بحاجة إلى تحقق"],
};
const FAQ_WORDS = {
  "zh-CN": ["常见问题"], "zh-TW": ["常見問題"], en: ["Frequently asked", "FAQ"],
  ja: ["よくある質問"], ko: ["자주 묻는 질문"], th: ["คำถามที่พบบ่อย"],
  es: ["Preguntas frecuentes"], fr: ["Questions fréquentes"], ar: ["الأسئلة الشائعة"],
};
const EXPECT_LINKS = {
  m88: "https://www.m88.io/", bk8: "https://bk8.io/",
  fun88: "https://global.fun88.com/", pinnacle: "https://www.pinnacle.com/", mk: null,
};

const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
const verify = {};
const imageChecks = {};
try {
  for (const locale of LOCALES) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors = [];
    const failedReqs = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("response", (r) => {
      if (r.status() >= 400 && !r.url().includes("/api/notifications/unread")) failedReqs.push(`${r.status()} ${r.url()}`);
    });
    const resp = await page.goto(`${BASE}/${locale}/articles/${SLUG}`, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForSelector("main h1", { timeout: 15000 });
    // Scroll through the page so lazy sponsor images load.
    await page.evaluate(async () => {
      for (let y = 0; y <= document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)); }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(800);
    const info = await page.evaluate(({ banned, faqWords }) => {
      const q = (s) => document.querySelector(s);
      const qa = (s) => [...document.querySelectorAll(s)];
      const mainText = document.querySelector("main")?.innerText ?? "";
      const ld = qa('script[type="application/ld+json"]').map((el) => {
        try { return JSON.parse(el.textContent || ""); } catch { return null; }
      });
      const sections = qa("main section").map((s) => ({
        id: s.id || null, label: s.getAttribute("aria-label") || null,
        figure: !!s.querySelector("figure"),
      }));
      const brands = qa("main section:has(h2[id^='brand-'])").map((sec) => {
        const fig = sec.querySelector("figure");
        const img = fig?.querySelector("img");
        const btn = fig?.querySelector("a.btn-primary, span.btn-primary");
        const kids = [...sec.children].map((c) => c.tagName.toLowerCase());
        const figIdx = kids.indexOf("figure");
        const artIdx = kids.map((k, i) => (k === "article" ? i : -1)).filter((i) => i >= 0);
        return {
          id: sec.querySelector("h2")?.id ?? null,
          imgSrc: img?.getAttribute("src") ?? null,
          imgComplete: img ? img.complete && img.naturalWidth > 0 : false,
          naturalWidth: img?.naturalWidth ?? 0,
          caption: fig?.querySelector("figcaption")?.textContent?.trim().slice(0, 120) ?? null,
          btnHref: btn?.tagName === "A" ? btn.getAttribute("href") : null,
          btnDisabled: btn?.tagName === "SPAN",
          figureBetweenIntroAndClosing: figIdx > 0 && artIdx.length >= 2 && figIdx > artIdx[0] && figIdx < artIdx[artIdx.length - 1],
        };
      });
      return {
        status: null,
        title: document.title,
        h1: qa("h1").map((h) => h.textContent?.trim()),
        dir: document.documentElement.dir || document.querySelector("div[dir]")?.getAttribute("dir") || null,
        coverAlt: q('img[src*="cover.svg"]')?.getAttribute("alt") ?? null,
        subtitle: q("main p")?.textContent?.trim().slice(0, 160) ?? null,
        jsonLdTypes: ld.map((x) => x?.["@type"] ?? null),
        hasFaqPage: ld.some((x) => x?.["@type"] === "FAQPage"),
        bannedHits: banned.filter((w) => mainText.includes(w)),
        faqWordsHit: faqWords.filter((w) => mainText.includes(w)),
        hasFaqSection: !!q("#faq"),
        hasSourcesSection: !!q("#sources"),
        hasComparisonSection: !!q("#comparison"),
        hasTrendsSection: !!q("#trends"),
        hasDataCardText: mainText.includes("资料卡") || mainText.includes("資料卡"),
        chips: qa("header nav a[href^='#brand-']").map((a) => ({ href: a.getAttribute("href"), text: a.textContent.trim() })),
        brands,
        sections: sections.map((s) => s.id ?? s.label),
        bodyChars: mainText.length,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
    }, { banned: BANNED[locale], faqWords: FAQ_WORDS[locale] });
    info.status = resp?.status() ?? null;
    // Anchor check: click #brand-bk8 chip.
    let anchorOk = null;
    try {
      await page.click('a[href="#brand-bk8"]', { timeout: 5000 });
      await page.waitForTimeout(500);
      anchorOk = await page.evaluate(() => location.hash === "#brand-bk8" && !!document.querySelector("#brand-bk8"));
    } catch (e) { anchorOk = `click-failed: ${String(e).slice(0, 100)}`; }
    // Image-check format (same shape as previous round's image-checks-9lang.json).
    const images = await page.evaluate(() => [...document.querySelectorAll("main figure img")].map((img) => {
      const fig = img.closest("figure");
      return {
        src: img.getAttribute("src"),
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        complete: img.complete,
        alt: img.getAttribute("alt"),
        caption: fig?.querySelector("figcaption")?.textContent?.trim() ?? null,
        captionLen: (fig?.querySelector("figcaption")?.textContent?.trim() ?? "").length,
        sourceUrl: fig?.querySelector("a[target='_blank']")?.getAttribute("href") ?? fig?.querySelector("a")?.getAttribute("href") ?? null,
      };
    }));
    const linkOk = info.brands.every((b) => {
      const key = b.id?.replace("brand-", "");
      const want = EXPECT_LINKS[key];
      return want ? b.btnHref === want : b.btnDisabled === true && b.btnHref === null;
    });
    const pass = info.status === 200 && info.h1.length === 1 && info.jsonLdTypes.length === 2 &&
      !info.hasFaqPage && info.bannedHits.length === 0 && info.faqWordsHit.length === 0 &&
      !info.hasFaqSection && !info.hasSourcesSection && !info.hasComparisonSection && !info.hasTrendsSection &&
      !info.hasDataCardText && info.chips.length === 5 && anchorOk === true &&
      info.brands.length === 5 && info.brands.every((b) => b.imgComplete && b.figureBetweenIntroAndClosing) &&
      linkOk && errors.length === 0 && failedReqs.length === 0 && info.scrollWidth <= info.innerWidth;
    verify[locale] = { ...info, anchorBrandBk8: anchorOk, linkOk, jsErrors: errors, failedRequests: failedReqs, overflow: info.scrollWidth > info.innerWidth, pass };
    imageChecks[locale] = { status: info.status, h1Count: info.h1.length, dir: info.dir, images };
    console.log(`${locale}: ${pass ? "PASS" : "FAIL"} status=${info.status} h1=${info.h1.length} ld=${JSON.stringify(info.jsonLdTypes)} banned=${JSON.stringify(info.bannedHits)} faqWords=${JSON.stringify(info.faqWordsHit)} brands=${info.brands.length} imgsOk=${info.brands.every((b) => b.imgComplete)} linksOk=${linkOk} anchor=${anchorOk} errors=${errors.length} failedReq=${failedReqs.length}`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
fs.writeFileSync(path.join(OUT, "verify-9lang.json"), JSON.stringify(verify, null, 2));
fs.writeFileSync(path.join(OUT, "image-checks-9lang.json"), JSON.stringify(imageChecks, null, 2));
const failed = Object.entries(verify).filter(([, v]) => !v.pass);
console.log(`\nSUMMARY: ${Object.keys(verify).length - failed.length}/${Object.keys(verify).length} locales passed`);
if (failed.length) { console.log("FAILED:", failed.map(([k]) => k).join(", ")); process.exitCode = 1; }
