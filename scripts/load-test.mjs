#!/usr/bin/env node
/**
 * JB8.ai 轻量负载测试（B 轮 2026-11-28）。
 *
 * 原生 fetch + 简单并发池，无新依赖（不装 k6）。
 * 用法：
 *   node scripts/load-test.mjs [--base http://127.0.0.1:8787] [--out docs/LOAD_TEST_B_ROUND.json]
 *
 * 目标（均为本地预览服务，禁止指线上）：
 *   1. GET /zh-CN（首页，next start / wrangler dev 均可）
 *   2. GET /api/health
 *   3. GET /api/blockchain?chain=btc&query=<创世地址>&type=address
 * 并发档位 5 / 20 / 50，每档记录：总请求、成功、平均/p50/p95 延迟、
 * 错误率、429 与 5xx 计数。BTC 档请求数减半，避免向上游打太多请求；
 * 本沙箱 workerd 出站受限时 BTC 只会测到 502 错误路径，如实记录。
 */
import { writeFile } from "node:fs/promises";

const GENESIS = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const BASE = (opt("--base", "http://127.0.0.1:8787") ?? "").replace(/\/$/, "");
const OUT = opt("--out", "");
const LEVELS = [5, 20, 50];

const TARGETS = [
  { name: "home zh-CN", path: "/zh-CN", perLevel: (c) => c * 6 },
  { name: "api/health", path: "/api/health", perLevel: (c) => c * 6 },
  {
    name: "btc genesis address",
    path: `/api/blockchain?chain=btc&query=${GENESIS}&type=address`,
    perLevel: (c) => c * 2,
  },
];

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  const i = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, i)];
}

async function runLevel(url, concurrency, total) {
  const latencies = [];
  let ok = 0;
  let status429 = 0;
  let status5xx = 0;
  let otherErr = 0;
  const statusCounts = {};
  let next = 0;
  const startedAt = Date.now();
  async function worker() {
    while (next < total) {
      const n = next++;
      void n;
      const t0 = Date.now();
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
        await res.arrayBuffer().catch(() => undefined);
        latencies.push(Date.now() - t0);
        statusCounts[res.status] = (statusCounts[res.status] ?? 0) + 1;
        if (res.status === 200) ok++;
        else if (res.status === 429) status429++;
        else if (res.status >= 500) status5xx++;
        else otherErr++;
      } catch {
        latencies.push(Date.now() - t0);
        otherErr++;
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const wallMs = Date.now() - startedAt;
  latencies.sort((a, b) => a - b);
  const avg = latencies.length ? latencies.reduce((s, v) => s + v, 0) / latencies.length : null;
  return {
    concurrency,
    total,
    ok,
    errorRate: total ? +((1 - ok / total) * 100).toFixed(1) : null,
    status429,
    status5xx,
    otherErrors: otherErr,
    statusCounts,
    avgMs: avg === null ? null : Math.round(avg),
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    maxMs: latencies.length ? latencies[latencies.length - 1] : null,
    wallMs,
    rps: wallMs ? +(total / (wallMs / 1000)).toFixed(1) : null,
  };
}

async function main() {
  console.log(`base=${BASE}`);
  const results = [];
  for (const t of TARGETS) {
    for (const c of LEVELS) {
      const total = t.perLevel(c);
      console.log(`\n== ${t.name}  并发=${c}  请求=${total} ==`);
      const r = await runLevel(BASE + t.path, c, total);
      results.push({ target: t.name, path: t.path, ...r });
      console.log(
        `ok=${r.ok}/${r.total}  错误率=${r.errorRate}%  avg=${r.avgMs}ms  p50=${r.p50Ms}ms  p95=${r.p95Ms}ms  max=${r.maxMs}ms  429=${r.status429}  5xx=${r.status5xx}  其它错误=${r.otherErrors}  rps=${r.rps}`,
      );
      console.log(`status分布: ${JSON.stringify(r.statusCounts)}`);
    }
  }
  const payload = { base: BASE, at: new Date().toISOString(), results };
  if (OUT) {
    await writeFile(OUT, JSON.stringify(payload, null, 2) + "\n", "utf8");
    console.log(`\n结果已写入 ${OUT}`);
  } else {
    console.log("\n" + JSON.stringify(payload, null, 2));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
