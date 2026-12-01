#!/usr/bin/env node
/**
 * Shared deploy-freeze flag.
 *
 * A deploy build window freezes tree writes. The deploy lead creates
 * `.freeze` at the project root when a deploy starts and deletes it
 * when the deploy ends. Every lane checks the flag before writing.
 *
 * Usage:
 *   node scripts/freeze.mjs on [reason]   # start a freeze (deploy lead)
 *   node scripts/freeze.mjs off           # end a freeze (deploy lead)
 *   node scripts/freeze.mjs status        # show freeze state (anyone)
 *   node scripts/freeze.mjs check         # exit 0 = not frozen, 1 = frozen
 *
 * `.freeze` content is JSON: { by, at, reason }.
 * Never edit `.freeze` by hand; use this script. Never leave a stale
 * `.freeze` behind after a deploy ends.
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.cwd());
const FLAG = path.join(root, ".freeze");

const cmd = process.argv[2];
const reason = process.argv.slice(3).join(" ") || "deploy";

function readFlag() {
  try {
    return JSON.parse(fs.readFileSync(FLAG, "utf8"));
  } catch {
    return null;
  }
}

if (cmd === "on") {
  if (fs.existsSync(FLAG)) {
    const cur = readFlag();
    console.error(`already frozen${cur?.at ? ` since ${cur.at}` : ""}${cur?.reason ? ` (${cur.reason})` : ""}`);
    process.exit(1);
  }
  const data = { by: process.env.USER || "deploy-lead", at: new Date().toISOString(), reason };
  fs.writeFileSync(FLAG, JSON.stringify(data, null, 2) + "\n");
  console.log(`freeze ON (${reason})`);
} else if (cmd === "off") {
  if (!fs.existsSync(FLAG)) {
    console.error("not frozen");
    process.exit(1);
  }
  fs.unlinkSync(FLAG);
  console.log("freeze OFF");
} else if (cmd === "status") {
  const cur = readFlag();
  if (cur) {
    console.log(`FROZEN since ${cur.at} by ${cur.by} (${cur.reason})`);
  } else {
    console.log("not frozen");
  }
} else if (cmd === "check") {
  if (fs.existsSync(FLAG)) {
    const cur = readFlag();
    console.error(`FROZEN${cur?.reason ? `: ${cur.reason}` : ""}${cur?.at ? ` (since ${cur.at})` : ""} — read-only work only`);
    process.exit(1);
  }
  console.log("not frozen");
} else {
  console.error("usage: node scripts/freeze.mjs <on [reason]|off|status|check>");
  process.exit(2);
}
