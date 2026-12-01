#!/usr/bin/env node
/** JB8.ai Lighthouse + axe 合并门槛（P2-3）。
 *
 * 用法（先起生产服务，不要用 dev 测性能）：
 *   npm run build && npm run start -- -p 3000 &
 *   JB8_BASE_URL=http://localhost:3000 npm run lh
 * 或 cf:build 后 cf:preview（端口 8787，带本地 D1）：
 *   JB8_BASE_URL=http://localhost:8787 npm run lh
 *
 * 阈值唯一来源：lighthouse-budget.json 的 thresholds（LCP < 2500ms、
 * CLS < 0.1、axe critical/serious 各 0）。任一页不达标即 exit 1。
 * 报告写到 docs/screenshots-p2/p2-3/：每页 lighthouse .html/.json、
 * axe .json，以及汇总 p2-3-summary.json。
 *
 * 注意：本地分数受本机硬件（共享 CPU）影响，不等于线上 Workers 分数；
 * 本脚本只保证“本地生产构建”的门槛，线上实测须另行在 workers.dev 上跑。
 */
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const BUDGET = JSON.parse(
  fs.readFileSync(path.join(ROOT, "lighthouse-budget.json"), "utf8"),
);
const BASE = (process.env.JB8_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const OUT = process.env.LH_OUT
  ? path.resolve(process.env.LH_OUT)
  : path.join(ROOT, "docs", "screenshots-p2", "p2-3");
fs.mkdirSync(OUT, { recursive: true });

const PAGES = BUDGET.pages;
const { lcpMs: LCP_MAX, cls: CLS_MAX, axeCriticalMax, axeSeriousMax } = BUDGET.thresholds;

const FULL_CHROME = path.join(
  process.env.HOME ?? "",
  ".cache/ms-playwright/chromium-1255/chrome-linux64/chrome",
);
const CHROME_PATH = process.env.CHROME_PATH
  || (fs.existsSync(FULL_CHROME) ? FULL_CHROME : undefined);

const slug = (p) => p.replace(/^\//, "").replace(/\//g, "-") || "home";

function lhValue(audits, id) {
  const a = audits[id];
  return a ? a.numericValue ?? a.displayValue ?? null : null;
}

async function runLighthouse(pagePath) {
  const url = BASE + pagePath;
  const chrome = await chromeLauncher.launch({
    chromePath: CHROME_PATH,
    chromeFlags: ["--no-sandbox", "--disable-dev-shm-usage", "--headless=new"],
  });
  try {
    const result = await lighthouse(url, {
      port: chrome.port,
      output: ["json", "html"],
      logLevel: "error",
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
    }, {
      extends: "lighthouse:default",
      settings: { budgetPath: path.join(ROOT, "lighthouse-budget.json") },
    });
    const lhr = result.lhr;
    const name = slug(pagePath);
    fs.writeFileSync(path.join(OUT, `lh-${name}.json`), result.report[0]);
    fs.writeFileSync(path.join(OUT, `lh-${name}.html`), result.report[1]);
    const lcp = lhValue(lhr.audits, "largest-contentful-paint");
    const cls = lhValue(lhr.audits, "cumulative-layout-shift");
    return {
      page: pagePath,
      url,
      perf: Math.round((lhr.categories.performance?.score ?? 0) * 100),
      a11y: Math.round((lhr.categories.accessibility?.score ?? 0) * 100),
      bp: Math.round((lhr.categories["best-practices"]?.score ?? 0) * 100),
      seo: Math.round((lhr.categories.seo?.score ?? 0) * 100),
      lcpMs: lcp == null ? null : Math.round(lcp),
      cls: cls == null ? null : Math.round(cls * 1000) / 1000,
      fcpMs: Math.round(lhValue(lhr.audits, "first-contentful-paint") ?? 0),
      tbtMs: Math.round(lhValue(lhr.audits, "total-blocking-time") ?? 0),
      pass: (lcp ?? Infinity) < LCP_MAX && (cls ?? Infinity) < CLS_MAX,
    };
  } finally {
    await chrome.kill();
  }
}

async function runAxe(pagePath) {
  const browser = await chromium.launch({
    ...(CHROME_PATH ? { executablePath: CHROME_PATH } : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(BASE + pagePath, { waitUntil: "networkidle", timeout: 60000 });
    const results = await new AxeBuilder({ page }).analyze();
    const name = slug(pagePath);
    fs.writeFileSync(path.join(OUT, `axe-${name}.json`), JSON.stringify(results, null, 2));
    const byImpact = {};
    for (const v of results.violations) byImpact[v.impact ?? "unknown"] = (byImpact[v.impact ?? "unknown"] ?? 0) + 1;
    return {
      page: pagePath,
      violations: results.violations.length,
      critical: byImpact.critical ?? 0,
      serious: byImpact.serious ?? 0,
      moderate: byImpact.moderate ?? 0,
      minor: byImpact.minor ?? 0,
      pass: (byImpact.critical ?? 0) <= axeCriticalMax && (byImpact.serious ?? 0) <= axeSeriousMax,
      top: results.violations.slice(0, 5).map((v) => `${v.id}(${v.impact})×${v.nodes.length}`),
    };
  } finally {
    await browser.close();
  }
}

const summary = { base: BASE, thresholds: BUDGET.thresholds, at: new Date().toISOString(), lighthouse: [], axe: [] };
let failed = false;
const onlyAxe = process.argv.includes("--axe-only");
const onlyLh = process.argv.includes("--lh-only");
if (!onlyAxe) for (const p of PAGES) {
  const lh = await runLighthouse(p);
  summary.lighthouse.push(lh);
  console.log(`LH ${p}: perf=${lh.perf} a11y=${lh.a11y} LCP=${lh.lcpMs}ms CLS=${lh.cls} FCP=${lh.fcpMs}ms TBT=${lh.tbtMs}ms ${lh.pass ? "PASS" : "FAIL"}`);
  if (!lh.pass) failed = true;
}
if (!onlyLh) for (const p of PAGES) {
  const ax = await runAxe(p);
  summary.axe.push(ax);
  console.log(`AXE ${p}: violations=${ax.violations} critical=${ax.critical} serious=${ax.serious} moderate=${ax.moderate} minor=${ax.minor} ${ax.pass ? "PASS" : "FAIL"} ${ax.top.join(" ")}`);
  if (!ax.pass) failed = true;
}
summary.overallPass = !failed;
fs.writeFileSync(path.join(OUT, "p2-3-summary.json"), JSON.stringify(summary, null, 2));
console.log(`\nOverall: ${failed ? "FAIL" : "PASS"} — reports in ${OUT}`);
process.exit(failed ? 1 : 0);
