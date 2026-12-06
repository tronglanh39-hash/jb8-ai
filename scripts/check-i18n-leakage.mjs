#!/usr/bin/env node
/**
 * CI / 发布前多语言质检门禁
 * 用法：node scripts/check-i18n-leakage.mjs path/to/d1-export.sql
 */
import fs from "node:fs";

const targetFile = process.argv[2];
if (!targetFile || !fs.existsSync(targetFile)) {
  console.error("Usage: node scripts/check-i18n-leakage.mjs <sql_or_json_file>");
  process.exit(2);
}

const content = fs.readFileSync(targetFile, "utf8");
const errors = [];

// 1. 检查是否残留测试域名硬编码
const workersDevMatches = content.match(/jb8-ai\.tronglanh39\.workers\.dev/g) || [];
if (workersDevMatches.length > 0) {
  errors.push(`[URL 门禁] 检测到 ${workersDevMatches.length} 处硬编码 workers.dev 域名`);
}

// 2. 检查已知拼写错误
if (content.includes("We3 Betting")) {
  errors.push(`[品牌拼写门禁] 检测到拼写错误 "We3 Betting"，应为 "Web3 Betting"`);
}

// 3. 检查非中/日语种的常见中文角标残留
//
// 白名单（引用性中文，非翻译残留）——2026-12-06 收尾 lane 核实：
// evaluation_translations 共 8 行（entity_type=history_snapshot，entity_key=2026-11-30，
// field=note，source=cto-batch-20261202，locale=ar/en/es/fr/ja/ko/ru/th）均为 PDF 报告
// 标题原文引用，句式为 "…scores from the PDF (17 家加密赌场 六维深度评测 v3) as-is…"。
// 只有同时含 "PDF" 与该标题原文的命中才放行；裸中文串（无 PDF 上下文）仍按残留拦截。
const WHITELISTED_CITATIONS = [
  { text: "17 家加密赌场 六维深度评测", requireNearby: "PDF" },
];

const escapeRegExp = (s) => s.replace(/[$()*+.?[\]^{|}]/g, "\\$&");

const leakedSamples = [
  "最高 5,100 USDT",
  "最高 $2,000 BTC",
  "限时活动",
  "免费旋转",
  "17 家加密赌场 六维深度评测",
];
for (const sample of leakedSamples) {
  const re = new RegExp(`'(en|ko|ar|th|es|fr|ru)'[^\n]*${escapeRegExp(sample)}`, "g");
  const hits = content.match(re) || [];
  // 白名单过滤：命中同时含引用标题与 PDF 上下文时放行，其余仍拦截。
  const realHits = hits.filter((hit) => {
    for (const w of WHITELISTED_CITATIONS) {
      if (hit.includes(w.text) && (!w.requireNearby || hit.includes(w.requireNearby))) return false;
    }
    return true;
  });
  if (realHits.length > 0) {
    errors.push(`[中文残留门禁] 在非中/日语种行中检测到 "${sample}" (${realHits.length} 处)`);
  }
}

if (errors.length > 0) {
  console.error("❌ 多语言与 SEO 发布门禁未通过：");
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}

console.log("✅ 多语言与 SEO 质检门禁通过（0 中文残留 / 0 workers.dev 硬编码 / 0 拼写错误）");
