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
 *   node scripts/claims.mjs claim <lane> <file...>   # register files
 *   node scripts/claims.mjs release <lane>           # drop a lane's claims
 *   node scripts/claims.mjs check <file...>          # exit 1 if claimed by another lane
 *   node scripts/claims.mjs list                     # show all claims
 *
 * Registry format (.claims.json):
 *   { "claims": [ { "lane": "six-dim", "files": ["app/..."], "at": "ISO", "note": "" } ] }
 *
 * Paths are repo-relative (e.g. app/admin/page.tsx). Writes are atomic
 * (temp file + rename) so concurrent claims cannot corrupt the registry.
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.cwd());
const REGISTRY = path.join(root, ".claims.json");

function load() {
  try {
    const data = JSON.parse(fs.readFileSync(REGISTRY, "utf8"));
    if (Array.isArray(data.claims)) return data;
  } catch {
    // missing or corrupt — start fresh
  }
  return { claims: [] };
}

function save(data) {
  const tmp = `${REGISTRY}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n");
  fs.renameSync(tmp, REGISTRY);
}

const cmd = process.argv[2];

if (cmd === "claim") {
  const lane = process.argv[3];
  const files = [...new Set(process.argv.slice(4))];
  if (!lane || files.length === 0) {
    console.error("usage: node scripts/claims.mjs claim <lane> <file...>");
    process.exit(2);
  }
  const data = load();
  const conflicts = [];
  for (const f of files) {
    const holder = data.claims.find((c) => c.lane !== lane && c.files.includes(f));
    if (holder) conflicts.push(`${f} (claimed by ${holder.lane})`);
  }
  if (conflicts.length > 0) {
    console.error("CONFLICT — already claimed:\n" + conflicts.map((c) => `  ${c}`).join("\n"));
    process.exit(1);
  }
  const entry = data.claims.find((c) => c.lane === lane);
  if (entry) {
    entry.files = [...new Set([...entry.files, ...files])];
    entry.at = new Date().toISOString();
  } else {
    data.claims.push({ lane, files, at: new Date().toISOString(), note: "" });
  }
  save(data);
  console.log(`claimed ${files.length} file(s) for ${lane}`);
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
    if (holder) hits.push(`${f} (claimed by ${holder.lane})`);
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
    for (const c of data.claims) {
      console.log(`${c.lane} (${c.at}):`);
      for (const f of c.files) console.log(`  ${f}`);
    }
  }
} else {
  console.error("usage: node scripts/claims.mjs <claim <lane> <file...>|release <lane>|check <file...>|list>");
  process.exit(2);
}
