#!/usr/bin/env node
/**
 * D 组 V3.2：趣站 + 平台 ar 译文生成（MyMemory 免费接口，走现有翻译任务语义）。
 * 输入：/tmp/funsites.json 与 /tmp/platforms.json（d1-exec.py 只读查询导出）。
 * 输出：/tmp/ar-translations.sql（INSERT translation_jobs + *_translations），
 * 由人工审阅后用 python3 scripts/d1-exec.py --file 导入。
 * 术语保护：品牌名（title/name）不翻译，直接沿用原文；只翻译 summary /
 * tagline / description。MyMemory 匿名配额约 5000 字符/天，本批
 * （趣站 9 条 summary + 平台 31 条 tagline/description）约 2500 字符。
 * 失败的条目不写入 SQL（留空缺，不编造），脚本退出码非 0 并打印失败项。
 */
import fs from "node:fs";

const ENDPOINT = "https://api.mymemory.translated.net/get";

function esc(s) {
  return String(s).replace(/'/g, "''");
}

let counter = 0;
function jobId() {
  counter += 1;
  return `trjob_d_ar_${Date.now().toString(36)}_${counter}`;
}

async function translate(text, sourceLocale = "zh-CN", targetLocale = "ar") {
  const url =
    `${ENDPOINT}?q=${encodeURIComponent(text)}` +
    `&langpair=${encodeURIComponent(sourceLocale)}|${encodeURIComponent(targetLocale)}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 429) throw new Error("MyMemory 429 配额已用完");
  if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
  const json = await res.json();
  const out = json?.responseData?.translatedText ?? "";
  if (
    json?.responseStatus !== 200 ||
    !out ||
    /MYMEMORY WARNING|QUERY LENGTH LIMIT EXCEEDED|NO QUERY SPECIFIED/i.test(out)
  ) {
    throw new Error(`MyMemory 翻译失败：${json?.responseDetails || out || "?"}`);
  }
  return out;
}

async function main() {
  const fun = JSON.parse(fs.readFileSync("/tmp/funsites.json", "utf8"))[0].results;
  const plats = JSON.parse(fs.readFileSync("/tmp/platforms.json", "utf8"))[0].results;
  const sql = [];
  const failed = [];
  const now = new Date().toISOString();
  let jobs = 0;
  let siteRows = 0;
  let platformRows = 0;

  sql.push("-- JB8.ai ar 动态内容翻译（MyMemory，2026-11-25 D 组）");
  sql.push("-- 趣站 summary + 平台 tagline/description；品牌名受术语保护不翻译。");
  sql.push("-- translation_jobs 记 done；*_translations status='published', reviewed=0（待人工审校）。");

  for (const s of fun) {
    try {
      const ar = await translate(s.summary);
      sql.push(
        `INSERT INTO translation_jobs (id, entity, entity_id, field, source_locale, target_locale, source_text, translated_text, status, provider, error, created_at, updated_at) VALUES ('${jobId()}', 'fun_site', '${esc(s.id)}', 'summary', 'zh-CN', 'ar', '${esc(s.summary)}', '${esc(ar)}', 'done', 'mymemory', '', '${now}', '${now}');`,
      );
      sql.push(
        `INSERT OR REPLACE INTO fun_site_translations (site_id, locale, title, summary, status, reviewed, updated_at) VALUES ('${esc(s.id)}', 'ar', '${esc(s.title)}', '${esc(ar)}', 'published', 0, '${now}');`,
      );
      jobs += 1;
      siteRows += 1;
      console.log(`fun_site ${s.slug}: OK`);
    } catch (e) {
      failed.push(`fun_site ${s.slug}: ${e.message}`);
      console.log(`fun_site ${s.slug}: FAIL ${e.message}`);
    }
  }

  for (const p of plats) {
    const tr = {};
    let ok = true;
    for (const field of ["tagline", "description"]) {
      const text = p[field];
      if (!text) {
        tr[field] = "";
        continue;
      }
      try {
        tr[field] = await translate(text);
        sql.push(
          `INSERT INTO translation_jobs (id, entity, entity_id, field, source_locale, target_locale, source_text, translated_text, status, provider, error, created_at, updated_at) VALUES ('${jobId()}', 'platform', '${esc(p.id)}', '${field}', 'zh-CN', 'ar', '${esc(text)}', '${esc(tr[field])}', 'done', 'mymemory', '', '${now}', '${now}');`,
        );
        jobs += 1;
      } catch (e) {
        failed.push(`platform ${p.slug}.${field}: ${e.message}`);
        console.log(`platform ${p.slug}.${field}: FAIL ${e.message}`);
        ok = false;
      }
    }
    // 两字段都成功才写平台翻译行；任一失败则该平台本轮不入库（job 行也不应入库，
    // 但为简单起见：失败平台的 job 行已进 sql 数组，此处将其移除）。
    if (ok) {
      sql.push(
        `INSERT OR REPLACE INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed, updated_at) VALUES ('${esc(p.id)}', 'ar', '${esc(p.name)}', '${esc(tr.tagline ?? "")}', '${esc(tr.description ?? "")}', 'published', 0, '${now}');`,
      );
      platformRows += 1;
      console.log(`platform ${p.slug}: OK`);
    } else {
      const before = sql.length;
      for (let i = sql.length - 1; i >= 0; i--) {
        if (sql[i].includes(`'platform', '${esc(p.id)}'`)) sql.splice(i, 1);
      }
      console.log(`platform ${p.slug}: SKIPPED (removed ${before - sql.length} job rows)`);
    }
  }

  if (failed.length > 0) {
    console.log(`\nFAILED (${failed.length}):`);
    for (const f of failed) console.log(` - ${f}`);
  }
  fs.writeFileSync("/tmp/ar-translations.sql", sql.join("\n") + "\n", "utf8");
  console.log(`\nWROTE /tmp/ar-translations.sql: jobs=${jobs} siteRows=${siteRows} platformRows=${platformRows} failed=${failed.length}`);
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
