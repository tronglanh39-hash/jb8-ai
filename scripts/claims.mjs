#!/usr/bin/env node
/**
 * Shared file-claim registry.
 *
 * Two lanes must not write the same file at the same time. Before
 * starting work, each lane registers the files it will change in
 * `.claims.json` at the project root. A claim on a file already
 * claimed by another lane is a conflict — wait or coordinate first.
 *
 * Usage:
 *   node scripts/claims.mjs claim <lane> <file...> [--zone=<file>=<text> ...]
 *   node scripts/claims.mjs zone <lane> <file> <zone text...>  # annotate a claimed file
 *   node scripts/claims.mjs release <lane>           # drop a lane's claims
 *   node scripts/claims.mjs check <file...>          # exit 1 if claimed by another lane
 *   node scripts/claims.mjs list                     # show all claims (stale ones flagged)
 *   node scripts/claims.mjs audit                    # exit 1 if the tree has changes no claim covers
 *
 * Zones: a claim can carry a zone annotation per file — the region or
 * line range the lane may touch, e.g. "JSON-LD only" or "lines 1-120,
 * reward-card header excluded". CTO partition rulings are written into
 * the registry with `zone` (or `claim --zone=`), and `list`/`check`
 * show them so the next lane can see the partition instead of
 * colliding and finding out afterwards. Entry shape:
 *   { "lane": "...", "files": [...], "at": "ISO", "note": "",
 *     "zones": { "app/...": "JSON-LD only" } }
 * `zones` is optional and only holds files the lane actually claimed.
 *
 * Audit (hard gate): `audit` runs `git status --porcelain` and alarms
 * (exit 1) for every changed file no claim covers. Run it before
 * writing: a changed-but-unclaimed file means someone wrote without
 * claiming. `.claims.json` itself is excluded (the registry is never
 * claimed). Stale claims still count as claims for audit purposes.
 *
 * Canonical registry format (.claims.json):
 *   { "claims": [ { "lane": "six-dim", "files": ["app/..."], "at": "ISO", "note": "" } ] }
 *
 * Legacy entries written as
 *   { "id": "...", "owner": "six-dim", "created": "ISO", "files": [...] }
 * are accepted on read and normalized to the canonical format on the
 * next write (owner -> lane, created -> at). After any write the file
 * holds exactly one format. Before the fix, legacy entries broke
 * `list` (showed "undefined"), could never be released (release only
 * matched `lane`), and re-claims by the same owner duplicated rows.
 *
 * Stale: `list` flags a claim older than 2h as STALE. A stale claim
 * still blocks `claim`/`check` — it must be released explicitly with
 * `release <lane>` after confirming the lane is actually dead (age is
 * the only signal this script can compute; "no live agent" is a
 * human/CTO check before releasing someone else's claim).
 *
 * Safety: if the registry file exists but is unreadable (invalid JSON
 * or an unexpected shape), every command fails loudly instead of
 * starting from an empty registry — silently starting fresh is how
 * registrations were wiped on deploy/restart. Before each write the
 * previous registry is copied to `.claims.json.bak`. `claim` also
 * rejects flag-like lane/file arguments (anything starting with `--`):
 * this tool takes no --lane/--files flags, and the space form
 * `--zone <file>=<text>` is not a zone — the only zone form is
 * `--zone=<file>=<text>`. Accepting them used to write a lane literally
 * named "--lane" plus bogus files into the registry.
 *
 * Paths are repo-relative (e.g. app/admin/page.tsx). Writes are atomic
 * (temp file + rename) so concurrent claims cannot corrupt the registry.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.cwd());
const REGISTRY = path.join(root, ".claims.json");
const BACKUP = `${REGISTRY}.bak`;
const STALE_MS = 2 * 60 * 60 * 1000; // 2 hours

function fail(msg) {
  console.error(`claims: ${msg}`);
  process.exit(1);
}

/**
 * Normalize one registry entry to the canonical format.
 * Accepts the canonical { lane, files, at, note } shape and the legacy
 * { id, owner, created, files } shape. Returns null for junk rows
 * (no lane/owner, or not an object) so they cannot break list/check.
 */
function normalizeEntry(c) {
  if (!c || typeof c !== "object" || Array.isArray(c)) return null;
  const lane =
    typeof c.lane === "string" && c.lane
      ? c.lane
      : typeof c.owner === "string" && c.owner
        ? c.owner
        : null;
  if (!lane) return null;
  const files = Array.isArray(c.files)
    ? [...new Set(c.files.filter((f) => typeof f === "string" && f))]
    : [];
  const rawAt = c.at ?? c.created ?? null;
  let at = null;
  if (rawAt !== null && rawAt !== undefined) {
    const d = new Date(rawAt);
    if (!Number.isNaN(d.getTime())) at = d.toISOString();
  }
  // Zones are optional: { "app/...": "JSON-LD only" }. Keep only
  // string->string pairs, and only for files this entry actually claims.
  const zones = {};
  if (c.zones && typeof c.zones === "object" && !Array.isArray(c.zones)) {
    for (const [f, z] of Object.entries(c.zones)) {
      if (typeof z === "string" && z && files.includes(f)) zones[f] = z;
    }
  }
  const entry = {
    lane,
    files,
    at,
    note: typeof c.note === "string" ? c.note : "",
  };
  if (Object.keys(zones).length > 0) entry.zones = zones;
  return entry;
}

function load() {
  let raw;
  try {
    raw = fs.readFileSync(REGISTRY, "utf8");
  } catch (err) {
    if (err && err.code === "ENOENT") return { claims: [] };
    fail(`cannot read ${REGISTRY}: ${err.message}`);
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    fail(
      `registry ${REGISTRY} is corrupt (invalid JSON) — refusing to touch it. ` +
        `Restore from backup (.claims.json.bak or ~/workspace/jb8-ai-backups/claims-backup-20261202.json); do not delete it.`,
    );
  }
  if (!data || !Array.isArray(data.claims)) {
    fail(
      `registry ${REGISTRY} has an unexpected shape (expected { "claims": [...] }) — refusing to touch it. ` +
        `Restore from backup (.claims.json.bak or ~/workspace/jb8-ai-backups/claims-backup-20261202.json); do not delete it.`,
    );
  }
  return { claims: data.claims.map(normalizeEntry).filter(Boolean) };
}

function save(data) {
  // Keep the previous registry so a bad write can always be rolled back.
  try {
    if (fs.existsSync(REGISTRY)) fs.copyFileSync(REGISTRY, BACKUP);
  } catch {
    // Backup is best-effort; the atomic write below is what must not fail.
  }
  const tmp = `${REGISTRY}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n");
  fs.renameSync(tmp, REGISTRY);
}

function isStale(c) {
  if (!c.at) return true; // unknown age: cannot prove it is fresh
  return Date.now() - Date.parse(c.at) > STALE_MS;
}

function ageLabel(c) {
  if (!c.at) return "age unknown";
  const ms = Date.now() - Date.parse(c.at);
  if (ms < 0) return "in the future";
  const m = Math.floor(ms / 60000);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return `${h}h${m % 60}m ago`;
}

const cmd = process.argv[2];

if (cmd === "claim") {
  const lane = process.argv[3];
  // Zone flags look like --zone=<file>=<text> and may repeat; anything
  // else after the lane is a file to claim.
  const files = [];
  const zones = {};
  for (const arg of process.argv.slice(4)) {
    if (arg.startsWith("--zone=")) {
      const spec = arg.slice("--zone=".length);
      const eq = spec.indexOf("=");
      if (eq <= 0 || !spec.slice(eq + 1)) {
        console.error("usage: --zone=<file>=<zone text>");
        process.exit(2);
      }
      zones[spec.slice(0, eq)] = spec.slice(eq + 1);
    } else {
      files.push(arg);
    }
  }
  const uniqFiles = [...new Set(files)];
  if (!lane || uniqFiles.length === 0) {
    console.error("usage: node scripts/claims.mjs claim <lane> <file...> [--zone=<file>=<text> ...]");
    process.exit(2);
  }
  // Flag-like lane/files (e.g. --lane/--files, which this tool does not
  // take) used to be swallowed as a lane literally named "--lane" plus
  // bogus files. Reject them loudly instead of writing junk into the
  // registry. (--zone=<file>=<text> args never reach here: the parser
  // above consumes them as zones.)
  if (lane.startsWith("--") || uniqFiles.some((f) => f.startsWith("--"))) {
    console.error("claims: lane and file names must not start with -- (no --lane/--files flags; zones are --zone=<file>=<text>)");
    console.error("usage: node scripts/claims.mjs claim <lane> <file...> [--zone=<file>=<text> ...]");
    process.exit(2);
  }
  for (const f of Object.keys(zones)) {
    if (!uniqFiles.includes(f)) {
      console.error(`--zone ${f} is not among the claimed files`);
      process.exit(2);
    }
  }
  const data = load();
  const conflicts = [];
  for (const f of uniqFiles) {
    const holder = data.claims.find((c) => c.lane !== lane && c.files.includes(f));
    if (holder) conflicts.push(`${f} (claimed by ${holder.lane})`);
  }
  if (conflicts.length > 0) {
    console.error("CONFLICT — already claimed:\n" + conflicts.map((c) => `  ${c}`).join("\n"));
    process.exit(1);
  }
  const entry = data.claims.find((c) => c.lane === lane);
  if (entry) {
    entry.files = [...new Set([...entry.files, ...uniqFiles])];
    entry.at = new Date().toISOString();
    entry.zones = { ...(entry.zones ?? {}), ...zones };
    if (Object.keys(entry.zones).length === 0) delete entry.zones;
  } else {
    const fresh = { lane, files: uniqFiles, at: new Date().toISOString(), note: "" };
    if (Object.keys(zones).length > 0) fresh.zones = zones;
    data.claims.push(fresh);
  }
  save(data);
  console.log(`claimed ${uniqFiles.length} file(s) for ${lane}`);
} else if (cmd === "zone") {
  // Write a CTO partition ruling (or a lane's own zone) into the registry:
  //   node scripts/claims.mjs zone <lane> <file> <zone text...>
  const lane = process.argv[3];
  const file = process.argv[4];
  const text = process.argv.slice(5).join(" ").trim();
  if (!lane || !file || !text) {
    console.error("usage: node scripts/claims.mjs zone <lane> <file> <zone text...>");
    process.exit(2);
  }
  const data = load();
  const entry = data.claims.find((c) => c.lane === lane);
  if (!entry || !entry.files.includes(file)) {
    console.error(`${lane} has no claim on ${file} — claim the file first`);
    process.exit(1);
  }
  entry.zones = { ...(entry.zones ?? {}), [file]: text };
  entry.at = new Date().toISOString();
  save(data);
  console.log(`zone set for ${lane} on ${file}: ${text}`);
} else if (cmd === "release") {
  const lane = process.argv[3];
  if (!lane) {
    console.error("usage: node scripts/claims.mjs release <lane>");
    process.exit(2);
  }
  const data = load();
  const before = data.claims.length;
  data.claims = data.claims.filter((c) => c.lane !== lane);
  save(data);
  console.log(data.claims.length < before ? `released ${lane}` : `${lane} had no claims`);
} else if (cmd === "check") {
  const files = [...new Set(process.argv.slice(3))];
  if (files.length === 0) {
    console.error("usage: node scripts/claims.mjs check <file...>");
    process.exit(2);
  }
  const data = load();
  const hits = [];
  for (const f of files) {
    const holder = data.claims.find((c) => c.files.includes(f));
    if (holder) {
      const zone = holder.zones?.[f] ? `, zone: ${holder.zones[f]}` : "";
      hits.push(`${f} (claimed by ${holder.lane}${isStale(holder) ? ", STALE" : ""}${zone})`);
    }
  }
  if (hits.length > 0) {
    console.error("CLAIMED:\n" + hits.map((h) => `  ${h}`).join("\n"));
    process.exit(1);
  }
  console.log("all clear");
} else if (cmd === "list") {
  const data = load();
  if (data.claims.length === 0) {
    console.log("no claims");
  } else {
    let staleCount = 0;
    for (const c of data.claims) {
      const stale = isStale(c);
      if (stale) staleCount += 1;
      console.log(`${c.lane} (${c.at ?? "no timestamp"}, ${ageLabel(c)})${stale ? " [STALE]" : ""}:`);
      for (const f of c.files) {
        const zone = c.zones?.[f] ? ` [zone: ${c.zones[f]}]` : "";
        console.log(`  ${f}${zone}`);
      }
    }
    if (staleCount > 0) {
      console.log(
        `${staleCount} stale claim(s) (over 2h old) — confirm the lane is dead, then release with: node scripts/claims.mjs release <lane>`,
      );
    }
  }
} else if (cmd === "audit") {
  // Hard gate: every file changed in the working tree must be covered
  // by a claim. Exit 1 and list the uncovered files.
  let status;
  try {
    status = execFileSync("git", ["status", "--porcelain"], {
      cwd: root,
      encoding: "utf8",
    });
  } catch {
    fail("audit needs a git work tree (git status failed)");
  }
  const data = load();
  const claimed = new Set(data.claims.flatMap((c) => c.files));
  const uncovered = [];
  for (const line of status.split("\n")) {
    if (!line.trim()) continue;
    // Porcelain v1: XY + space + path (renames: "R  old -> new").
    const rawPath = line.slice(3);
    const file = rawPath.includes(" -> ") ? rawPath.split(" -> ").pop() : rawPath;
    const p = file.trim().replace(/^"(.*)"$/, "$1");
    if (p === ".claims.json" || p === ".claims.json.bak") continue;
    if (!claimed.has(p)) uncovered.push(p);
  }
  if (uncovered.length > 0) {
    console.error(
      `AUDIT FAIL — ${uncovered.length} changed file(s) with no claim:\n` +
        uncovered.map((f) => `  ${f}`).join("\n") +
        `\nClaim them first (node scripts/claims.mjs claim <lane> <file...>) or release nothing — unclaimed writes are how files get clobbered.`,
    );
    process.exit(1);
  }
  console.log("audit OK — every changed file is claimed");
} else {
  console.error(
    "usage: node scripts/claims.mjs <claim <lane> <file...> [--zone=<file>=<text> ...]|zone <lane> <file> <zone text...>|release <lane>|check <file...>|list|audit>",
  );
  process.exit(2);
}
