#!/usr/bin/env node
/**
 * Pre-deploy check — run by the main session before a deploy.
 *
 * Checks, in order:
 *   1. Freeze flag: .freeze must NOT exist (a deploy starts by creating it;
 *      if it exists, another deploy is in progress or a stale freeze was
 *      never cleared).
 *   2. Backup: the latest D1 export (d1-jb8-ai-*.sql) and code tarball
 *      (jb8-ai-code-*.tar.gz) in ~/workspace/jb8-ai-backups must both exist
 *      and be less than 24h old.
 *   3. Gates: tsc, ESLint, route-slugs check, tokens check, full vitest,
 *      next build. --fast skips vitest + build (quick sanity check only).
 *
 * Exit 0 when every check passes, 1 otherwise. Prints one PASS/FAIL line
 * per check plus a summary.
 *
 * Usage: node scripts/pre-deploy-check.mjs [--fast]
 *
 * The check functions are exported so tests can exercise them against
 * temporary directories without touching the real tree.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BACKUP_DIR = join(process.env.HOME ?? "", "workspace", "jb8-ai-backups");
const MAX_BACKUP_AGE_MS = 24 * 60 * 60 * 1000; // 24h

/** 1. Freeze flag: .freeze must NOT exist. */
export function checkFreeze(root = REPO_ROOT) {
  const freezeFile = join(root, ".freeze");
  if (!existsSync(freezeFile)) {
    return { ok: true, detail: ".freeze absent — no deploy in progress" };
  }
  return {
    ok: false,
    detail: `.freeze exists — another deploy is in progress or a stale freeze was never cleared (see ${freezeFile})`,
  };
}

/** Latest file in dir matching a prefix + suffix, or null. */
function latestBackupFile(dir, prefix, suffix) {
  let latest = null;
  let latestMtime = 0;
  for (const name of readdirSync(dir)) {
    if (!name.startsWith(prefix) || !name.endsWith(suffix)) continue;
    const mtime = statSync(join(dir, name)).mtimeMs;
    if (mtime > latestMtime) {
      latest = name;
      latestMtime = mtime;
    }
  }
  return latest ? { name: latest, mtimeMs: latestMtime } : null;
}

/** 2. Backup: latest D1 SQL + code tarball must both exist and be < 24h old. */
export function checkBackup(backupDir = BACKUP_DIR, maxAgeMs = MAX_BACKUP_AGE_MS, nowMs = Date.now()) {
  if (!existsSync(backupDir)) {
    return { ok: false, detail: `backup dir missing: ${backupDir}` };
  }
  const d1 = latestBackupFile(backupDir, "d1-jb8-ai-", ".sql");
  const code = latestBackupFile(backupDir, "jb8-ai-code-", ".tar.gz");
  const problems = [];
  const details = [];
  for (const [label, file] of [
    ["D1", d1],
    ["code", code],
  ]) {
    if (!file) {
      problems.push(`no ${label} backup found`);
      continue;
    }
    const ageH = (nowMs - file.mtimeMs) / 3600000;
    details.push(`${label} ${file.name} (${ageH.toFixed(1)}h old)`);
    if (nowMs - file.mtimeMs > maxAgeMs) {
      problems.push(`${label} backup is stale (${ageH.toFixed(1)}h > 24h): ${file.name}`);
    }
  }
  if (problems.length > 0) {
    return { ok: false, detail: problems.join("; ") + (details.length ? ` — ${details.join(", ")}` : "") };
  }
  return { ok: true, detail: details.join(", ") };
}

/** Run one gate command; ok when it exits 0. */
export function runGate(name, cmd, args = [], opts = {}) {
  const result = spawnSync(cmd, args, { encoding: "utf8", ...opts });
  const code = result.status ?? -1;
  return {
    ok: code === 0,
    detail: code === 0 ? `${name} passed` : `${name} failed (exit ${code})`,
  };
}

const GATES = [
  { name: "tsc", cmd: "npx", args: ["tsc", "--noEmit"] },
  { name: "eslint", cmd: "npm", args: ["run", "lint"] },
  { name: "route-slugs", cmd: "node", args: ["scripts/check-route-slugs.mjs"] },
  { name: "tokens", cmd: "node", args: ["scripts/check-tokens.mjs"] },
  { name: "vitest", cmd: "npx", args: ["vitest", "run"], slow: true },
  { name: "build", cmd: "npm", args: ["run", "build"], slow: true },
];

export function main(argv = process.argv.slice(2), root = REPO_ROOT) {
  const fast = argv.includes("--fast");
  const results = [];

  const freeze = checkFreeze(root);
  results.push({ label: "freeze flag (must be absent)", ...freeze });

  const backup = checkBackup();
  results.push({ label: "backup (D1 + code, < 24h)", ...backup });

  for (const gate of GATES) {
    if (fast && gate.slow) {
      results.push({ label: `gate: ${gate.name}`, ok: true, detail: "skipped (--fast)" });
      continue;
    }
    results.push({ label: `gate: ${gate.name}`, ...runGate(gate.name, gate.cmd, gate.args, { cwd: root }) });
  }

  let allOk = true;
  for (const r of results) {
    console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.label} — ${r.detail}`);
    if (!r.ok) allOk = false;
  }
  console.log(allOk ? "\npre-deploy check: ALL PASS — safe to deploy" : "\npre-deploy check: FAILED — do not deploy until every FAIL is fixed");
  return allOk ? 0 : 1;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exit(main());
}
