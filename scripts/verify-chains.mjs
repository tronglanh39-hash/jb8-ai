/**
 * JB8.ai 五链真实数据源校验脚本（Node，无外部依赖，用全局 fetch）。
 *
 * 用法：node scripts/verify-chains.mjs
 * 依次真实调用五链公开接口，打印每链 ok/fail、耗时、HTTP 状态与数据摘要，
 * 汇总写入 docs/CHAIN_VERIFY.json（目录不存在则创建）。
 * 退出码：始终 process.exit(0)；脚本不 throw 导致整体失败，失败如实记入
 * JSON 并在控制台明确打印，由人工/验收判断是否可上线。
 *
 * 校验地址（均为 2026-11-25 实测核实的真实地址，绝不编造）：
 * - BTC：1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa（比特币创世地址）
 * - TRON：T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb（Binance 热钱包常用地址，
 *   TronGrid /v1/accounts 实测返回数据）。主地址查询失败时：先打印 HTTP
 *   状态并重试一次同一端点，再用同一地址的 /v1/accounts/{addr}/transactions
 *   作存在性探测并如实输出。注意：不要用 TNPee2u6vXBBmXbX5u3GzZ7JxK2x7vXxX
 *   或 TN3W4H6rK2cevt7q2e3pGf7Y8hV3q5Q6Q 作备用地址——两者只有 33 字符，
 *   不是合法的 34 字符 TRON 地址，TronGrid 实测返回 400
 *   "A valid account address is required."。
 * - Solana：4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM（Solana SDK 文档中
 *   使用的合法 32 字节公钥）；失败时备用系统程序
 *   11111111111111111111111111111111。不要用
 *   vines1vzrYbzLMRdu58ou5XT6az9AiJXtHzxnPErL——它解码后只有 31 字节，
 *   不是合法公钥，RPC 实测返回 "Invalid param: WrongSize"。
 * - ETH/BSC：eth_blockNumber + 零地址 0x0000000000000000000000000000000000000000
 *   的 eth_getBalance。注意：零地址余额不是 0（历史上有人向其转账，
 *   2026-11-25 实测 ETH 零地址余额约为 14156.95 ETH），脚本只如实打印
 *   返回值，不做“余额为 0”的断言。
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TIMEOUT_MS = 15_000;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.join(__dirname, '..', 'docs', 'CHAIN_VERIFY.json');

const results = [];

function fmtUnits(raw, decimals) {
  const v = BigInt(raw);
  const d = 10n ** BigInt(decimals);
  const int = v / d;
  const frac = v % d;
  if (frac === 0n) return int.toString();
  return `${int}.${frac.toString().padStart(decimals, '0').replace(/0+$/, '')}`;
}

async function fetchJson(url, init) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // 非 JSON 响应（如纯文本）时 json 保持 null
  }
  return { status: res.status, ok: res.ok, json, text };
}

async function rpcPost(url, method, params) {
  const { status, ok, json } = await fetchJson(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!ok) throw new Error(`HTTP ${status}`);
  if (json?.error) throw new Error(`RPC error ${json.error.code}: ${json.error.message}`);
  return { status, result: json?.result ?? null };
}

async function check(chain, label, fn) {
  const started = Date.now();
  const entry = { chain, check: label, ok: false, ms: 0, httpStatus: null, summary: null, error: null };
  try {
    const out = await fn();
    entry.ok = true;
    entry.httpStatus = out.httpStatus ?? null;
    entry.summary = out.summary;
  } catch (err) {
    entry.error = err instanceof Error ? err.message : String(err);
    const m = /HTTP (\d{3})/.exec(entry.error);
    if (m) entry.httpStatus = Number(m[1]);
  } finally {
    entry.ms = Date.now() - started;
  }
  results.push(entry);
  const mark = entry.ok ? 'ok  ' : 'FAIL';
  console.log(
    `[${mark}] ${chain} ${label} ${entry.ms}ms` +
      (entry.httpStatus !== null ? ` HTTP ${entry.httpStatus}` : '') +
      (entry.summary ? ` — ${entry.summary}` : '') +
      (entry.error ? ` — ${entry.error}` : ''),
  );
  return entry;
}

// --- BTC：Blockstream 创世地址 ---
await check('btc', 'address 1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa', async () => {
  const { status, ok, json } = await fetchJson(
    'https://blockstream.info/api/address/1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa',
  );
  if (!ok) throw new Error(`HTTP ${status}`);
  const sats = (json.chain_stats?.funded_txo_sum ?? 0) - (json.chain_stats?.spent_txo_sum ?? 0);
  const txCount = (json.chain_stats?.tx_count ?? 0) + (json.mempool_stats?.tx_count ?? 0);
  return { httpStatus: status, summary: `balance ${fmtUnits(sats, 8)} BTC, tx_count ${txCount}` };
});

// --- TRON：TronGrid 主地址，失败时重试 + 同地址交易端点探测 ---
const TRON_ADDR = 'T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb';
await check('tron', `account ${TRON_ADDR}`, async () => {
  let lastError = null;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const { status, ok, json } = await fetchJson(`https://api.trongrid.io/v1/accounts/${TRON_ADDR}`);
      if (!ok) throw new Error(`HTTP ${status}`);
      const rec = json.data?.[0];
      if (!rec) throw new Error('empty data (address has no on-chain record)');
      return {
        httpStatus: status,
        summary: `balance ${fmtUnits(rec.balance ?? 0, 6)} TRX (attempt ${attempt})`,
      };
    } catch (err) {
      lastError = err;
      console.log(`  tron: attempt ${attempt} failed — ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  // 备用探测：同一地址的交易列表端点（不引入未经核实的备用地址）
  try {
    const { status, ok, json } = await fetchJson(
      `https://api.trongrid.io/v1/accounts/${TRON_ADDR}/transactions?limit=1`,
    );
    if (ok && Array.isArray(json.data)) {
      throw new Error(
        `account endpoint failed (${lastError instanceof Error ? lastError.message : String(lastError)}), ` +
          `but transactions endpoint returned HTTP ${status} with ${json.data.length} tx(s) — address exists on TronGrid`,
      );
    }
    throw new Error(`HTTP ${status}`);
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('account endpoint failed')) throw err;
    throw new Error(
      `${lastError instanceof Error ? lastError.message : String(lastError)}; ` +
        `fallback probe also failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
});

// --- Solana：主地址 getBalance，失败时备用系统程序地址 ---
await check('solana', 'getBalance 4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM', async () => {
  const RPC = 'https://api.mainnet-beta.solana.com';
  try {
    const { status, result } = await rpcPost(RPC, 'getBalance', [
      '4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM',
    ]);
    if (result === null || result.value === undefined) throw new Error('empty result');
    return { httpStatus: status, summary: `balance ${fmtUnits(result.value, 9)} SOL` };
  } catch (err) {
    console.log(`  solana: primary failed — ${err instanceof Error ? err.message : String(err)}; trying System Program`);
    const { status, result } = await rpcPost(RPC, 'getBalance', ['11111111111111111111111111111111']);
    if (result === null || result.value === undefined) throw err;
    return {
      httpStatus: status,
      summary: `primary failed (${err instanceof Error ? err.message : String(err)}); fallback System Program balance ${fmtUnits(result.value, 9)} SOL`,
    };
  }
});

// --- ETH：eth_blockNumber + 零地址余额（只打印，不做余额为 0 的断言） ---
await check('eth', 'eth_blockNumber + zero-address balance', async () => {
  const RPC = 'https://ethereum.publicnode.com';
  const block = await rpcPost(RPC, 'eth_blockNumber', []);
  const bal = await rpcPost(RPC, 'eth_getBalance', ['0x0000000000000000000000000000000000000000', 'latest']);
  return {
    httpStatus: block.status,
    summary: `blockNumber ${block.result}, zero-address balance ${fmtUnits(BigInt(bal.result ?? '0x0').toString(), 18)} ETH`,
  };
});

// --- BSC：eth_blockNumber + 零地址余额 ---
await check('bsc', 'eth_blockNumber + zero-address balance', async () => {
  const RPC = 'https://bsc-dataseed.binance.org';
  const block = await rpcPost(RPC, 'eth_blockNumber', []);
  const bal = await rpcPost(RPC, 'eth_getBalance', ['0x0000000000000000000000000000000000000000', 'latest']);
  return {
    httpStatus: block.status,
    summary: `blockNumber ${block.result}, zero-address balance ${fmtUnits(BigInt(bal.result ?? '0x0').toString(), 18)} BNB`,
  };
});

const failed = results.filter((r) => !r.ok);
const report = {
  generatedAt: new Date().toISOString(),
  note: 'Real upstream calls only; no mock data. exit code is always 0; check ok/fail per chain.',
  results,
  summary: { total: results.length, ok: results.length - failed.length, fail: failed.length },
};

await mkdir(path.dirname(OUT_FILE), { recursive: true });
await writeFile(OUT_FILE, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

console.log(`\n${results.length - failed.length}/${results.length} chains ok.`);
if (failed.length > 0) {
  console.log(`FAILED: ${failed.map((f) => `${f.chain} (${f.check})`).join(', ')}`);
}
console.log(`Report written to docs/CHAIN_VERIFY.json`);
process.exit(0);
