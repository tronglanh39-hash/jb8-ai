#!/usr/bin/env node
/**
 * JB8.ai 定时备份（2026-12-02 后端审计 P1：无定期自动备份）。
 *
 * 用法（在仓库根目录）：
 *   node scripts/backup-d1.mjs [--skip-d1] [--out-dir <dir>] [--keep <n>]
 *
 * 默认做两件：① 生产 D1 完整导出（wrangler d1 export --remote，经
 * scripts/cf-run.py）+ 载入 scratch sqlite 校验 0 报错；② 工作树完整快照
 * tar.gz（不含 node_modules/.next/.open-next/.wrangler/.git）。每件都算
 * sha256，写一份 manifest JSON；daily 文件只保留最近 --keep 份（默认 7）。
 *
 * 政策注意：D1 导出在后台/主动会话被运行时策略拒绝（2026-11-30 实测，
 * 2026-12-02 07:05 确认交互式 CTO 侧聊天可跑）。因此定时 cron 以
 * --skip-d1 模式运行：只做代码包 + 检查最新 D1 备份的新鲜度（>24h 即警告，
 * 需人工在交互式会话跑本脚本补一次 D1 导出）；部署前 D1 备份仍由
 * scripts/pre-deploy-check.mjs 强制（<24h）。交互式运行本脚本默认做全套。
 * 每日备份用 daily 前缀，与部署前手动备份（d1-jb8-ai-YYYYMMDD-HHMM.sql）
 * 区分开，清理时只删 daily 文件，绝不动手动备份。
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  createReadStream,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_OUT_DIR = resolve(REPO_ROOT, "..", "jb8-ai-backups");
const D1_DATABASE = "jb8-ai";
const KEEP_DEFAULT = 7;
const FRESH_HOURS = 24;

function stamp() {
  // 与既有备份同口径：用 Asia/Shanghai（用户时区）而不是 VM 本地 UTC。
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type)?.value ?? "00";
  return `${get("year")}${get("month")}${get("day")}-${get("hour")}${get("minute")}`;
}

async function sha256(file) {
  const hash = createHash("sha256");
  await new Promise((resolvePromise, reject) => {
    const stream = createReadStream(file);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", resolvePromise);
    stream.on("error", reject);
  });
  return hash.digest("hex");
}

async function run(cmd, args, opts = {}) {
  const { stdout, stderr } = await execFileAsync(cmd, args, {
    cwd: REPO_ROOT,
    timeout: 600_000,
    maxBuffer: 64 * 1024 * 1024,
    ...opts,
  });
  return { stdout, stderr };
}

function countInserts(sqlPath) {
  const text = readFileSync(sqlPath, "utf8");
  return (text.match(/^INSERT INTO /gm) || []).length;
}

async function verifySqlite(sqlPath) {
  const tmpDb = join(tmpdir(), `jb8-backup-verify-${Date.now()}.db`);
  try {
    await run("sqlite3", [tmpDb, `.read ${sqlPath}`]);
    const { stdout } = await run("sqlite3", [
      tmpDb,
      "SELECT COUNT(*) FROM sqlite_master WHERE type='table';",
    ]);
    const tables = Number.parseInt(stdout.trim(), 10);
    if (!Number.isFinite(tables) || tables <= 0) {
      throw new Error(`scratch 库表数为 ${stdout.trim()}，导出疑似为空`);
    }
    return { tables, inserts: countInserts(sqlPath) };
  } finally {
    try {
      rmSync(tmpDb, { force: true });
    } catch {
      // 临时库删不掉不影响备份结果。
    }
  }
}

function newestD1Backup(outDir) {
  const files = readdirSync(outDir)
    .filter((f) => /^d1-jb8-ai-.*\.sql$/.test(f))
    .map((f) => ({ file: f, mtimeMs: statSync(join(outDir, f)).mtimeMs }))
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  return files[0] ?? null;
}

function pruneDaily(outDir, keep, manifest) {
  const pruned = [];
  for (const pattern of [/^d1-jb8-ai-daily-.*\.sql$/, /^jb8-ai-code-daily-.*\.tar\.gz$/, /^backup-manifest-daily-.*\.json$/]) {
    const files = readdirSync(outDir)
      .filter((f) => pattern.test(f))
      .sort();
    for (const f of files.slice(0, Math.max(0, files.length - keep))) {
      try {
        rmSync(join(outDir, f), { force: true });
        pruned.push(f);
      } catch (err) {
        manifest.warnings.push(`清理旧备份失败 ${f}：${err.message}`);
      }
    }
  }
  return pruned;
}

function flagValue(args, flag) {
  const i = args.indexOf(flag);
  return i === -1 ? undefined : args[i + 1];
}

async function main() {
  const args = process.argv.slice(2);
  const skipD1 = args.includes("--skip-d1");
  const outDirArg = flagValue(args, "--out-dir");
  const keepArg = flagValue(args, "--keep");
  const outDir = resolve(outDirArg || DEFAULT_OUT_DIR);
  const keep = Number.parseInt(keepArg ?? "", 10) || KEEP_DEFAULT;
  mkdirSync(outDir, { recursive: true });

  const stampStr = stamp();
  const manifest = {
    stamp: stampStr,
    startedAt: new Date().toISOString(),
    mode: skipD1 ? "code-only (cron)" : "full",
    d1: null,
    code: null,
    d1Freshness: null,
    pruned: [],
    warnings: [],
    finishedAt: null,
  };
  let exitCode = 0;

  // ① D1 导出 + 校验（交互式全量模式；cron 用 --skip-d1 跳过，见文件头）。
  if (!skipD1) {
    const d1File = join(outDir, `d1-jb8-ai-daily-${stampStr}.sql`);
    try {
      console.log(`[backup] D1 导出中：${d1File}`);
      await run("python3", [
        "scripts/cf-run.py",
        "d1",
        "export",
        D1_DATABASE,
        "--remote",
        "--output",
        d1File,
      ]);
      const bytes = statSync(d1File).size;
      const { tables, inserts } = await verifySqlite(d1File);
      manifest.d1 = {
        ok: true,
        file: d1File,
        bytes,
        sha256: await sha256(d1File),
        tables,
        inserts,
      };
      console.log(`[backup] D1 导出完成：${bytes} 字节，${tables} 表，${inserts} 行 INSERT`);
    } catch (err) {
      exitCode = 1;
      manifest.d1 = { ok: false, file: d1File, error: String(err.message ?? err).slice(0, 500) };
      console.error(`[backup] D1 导出失败（代码包继续做）：${err.message ?? err}`);
    }
  } else {
    // cron 模式：不尝试导出（后台会话会被策略拒绝），只报新鲜度。
    const newest = newestD1Backup(outDir);
    if (newest) {
      const ageHours = (Date.now() - newest.mtimeMs) / 3_600_000;
      manifest.d1Freshness = { file: newest.file, ageHours: Math.round(ageHours * 10) / 10 };
      if (ageHours > FRESH_HOURS) {
        const warn = `最新 D1 备份 ${newest.file} 已 ${manifest.d1Freshness.ageHours} 小时，超过 ${FRESH_HOURS} 小时，请在交互式会话跑 node scripts/backup-d1.mjs 补一次`;
        manifest.warnings.push(warn);
        console.warn(`[backup] 警告：${warn}`);
      } else {
        console.log(`[backup] D1 备份新鲜：${newest.file}（${manifest.d1Freshness.ageHours} 小时前）`);
      }
    } else {
      manifest.warnings.push("备份目录里没有任何 D1 导出文件，请在交互式会话跑一次全量备份");
      console.warn("[backup] 警告：备份目录里没有任何 D1 导出文件");
    }
  }

  // ② 代码包（不含 node_modules/.next/.open-next/.wrangler/.git，与部署前备份同口径）。
  // --warning=no-file-changed：定时备份时其他 lane 可能正在写树，个别文件
  // 在打包中途变化会让 tar 以 exit 1 报错；快照允许点时间内的新旧混杂
  // （下次备份即干净），不要因此整单失败。部署前备份在冻结期跑，天然干净。
  const codeFile = join(outDir, `jb8-ai-code-daily-${stampStr}.tar.gz`);
  try {
    console.log(`[backup] 代码打包中：${codeFile}`);
    await run("tar", [
      "--warning=no-file-changed",
      "--exclude=node_modules",
      "--exclude=.next",
      "--exclude=.open-next",
      "--exclude=.wrangler",
      "--exclude=.git",
      "-czf",
      codeFile,
      "-C",
      REPO_ROOT,
      ".",
    ]);
    manifest.code = {
      ok: true,
      file: codeFile,
      bytes: statSync(codeFile).size,
      sha256: await sha256(codeFile),
    };
    console.log(`[backup] 代码包完成：${manifest.code.bytes} 字节`);
  } catch (err) {
    exitCode = 2;
    manifest.code = { ok: false, file: codeFile, error: String(err.message ?? err).slice(0, 500) };
    console.error(`[backup] 代码打包失败：${err.message ?? err}`);
  }

  // ③ 只清理 daily 文件，保留最近 keep 份；手动部署前备份绝不动。
  manifest.pruned = pruneDaily(outDir, keep, manifest);

  manifest.finishedAt = new Date().toISOString();
  const manifestFile = join(outDir, `backup-manifest-daily-${stampStr}.json`);
  writeFileSync(manifestFile, JSON.stringify(manifest, null, 2));
  console.log(`[backup] manifest：${manifestFile}`);
  if (manifest.warnings.length > 0) {
    for (const w of manifest.warnings) console.warn(`[backup] 警告：${w}`);
  }
  process.exit(exitCode);
}

main().catch((err) => {
  console.error(`[backup] 未捕获错误：${err.message ?? err}`);
  process.exit(2);
});
