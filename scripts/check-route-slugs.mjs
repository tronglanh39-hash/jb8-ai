#!/usr/bin/env node
/**
 * Gate check: same-level dynamic route segments must share one name.
 *
 * Root cause of the 2026-12-01 production 500 (5d44ad10): under
 * app/api/admin/seo/originality/ there were two sibling dynamic
 * segments with different names — [article_id] and [check_id].
 * Next.js refuses this ("different slug names for the same dynamic
 * path") and the whole site 500s.
 *
 * This script walks app/ and fails (exit 1) if any directory has two
 * or more dynamic-segment children ([name], [...name], [[...name]])
 * with different names. Static siblings (e.g. `run`) are fine.
 *
 * Usage: node scripts/check-route-slugs.mjs
 * Gate: also covered by tests/route-slugs.test.ts (full vitest run).
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.cwd());
const APP = path.join(root, "app");

function isDynamic(name) {
  return name.startsWith("[") && name.endsWith("]");
}

function slugName(name) {
  // [id] -> id, [...slug] -> slug, [[...slug]] -> slug
  return name.replace(/^\[\[?\.?\.?\.?/, "").replace(/\]\]?$/, "");
}

function* walk(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  yield dir;
  for (const e of entries) {
    if (e.isDirectory() && !e.name.startsWith(".") && e.name !== "node_modules") {
      yield* walk(path.join(dir, e.name));
    }
  }
}

const conflicts = [];
for (const dir of walk(APP)) {
  let children;
  try {
    children = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory());
  } catch {
    continue;
  }
  const dyn = children.filter((e) => isDynamic(e.name));
  if (dyn.length < 2) continue;
  const names = [...new Set(dyn.map((e) => slugName(e.name)))];
  if (names.length > 1) {
    conflicts.push({
      dir: path.relative(root, dir),
      segments: dyn.map((e) => e.name).sort(),
    });
  }
}

if (conflicts.length > 0) {
  console.error("ROUTE SLUG CONFLICTS — same-level dynamic segments with different names:");
  for (const c of conflicts) {
    console.error(`  ${c.dir}: ${c.segments.join(", ")}`);
  }
  console.error("Fix: give the siblings one shared slug name (merge the routes).");
  process.exit(1);
}
console.log("route slugs OK");
