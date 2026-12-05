#!/usr/bin/env node
/**
 * Gate check: every custom color token referenced in code must be
 * defined in app/globals.css.
 *
 * Root cause of a near-miss deploy (2026-12-01): a revert deleted the
 * semantic token definitions (bg-brand, bg-surface, text-text, …)
 * from globals.css while 127 lines / 180 references still used them —
 * the site would have shipped unstyled. This check fails (exit 1)
 * if any referenced custom token has no `--color-<name>` definition.
 *
 * How it works:
 * - Definitions: `--color-<name>:` lines in app/globals.css
 *   (Tailwind v4 turns `--color-brand` into utilities like bg-brand).
 * - References: utility classes `<prefix>-<color>` in app/, components/,
 *   lib/. Every line is scanned (classes also live on ternary `? "..."`
 *   continuation lines, not only className lines). Variants (`hover:`,
 *   `md:`) and opacity (`/50`) are stripped. Arbitrary values
 *   (`bg-[#fff]`, `bg-[var(--x)]`) are skipped.
 * - Tailwind built-ins (white/black/transparent/current + the standard
 *   palette red-500, blue-600, …) and non-color utilities sharing a
 *   prefix (text-sm, text-center, border-b, bg-gradient-to-r, ring-inset,
 *   border-collapse, …) are skipped — only custom color names are
 *   checked against globals.css. Prose words that look like a utility
 *   (e.g. "color-to-alpha" in a note, "fill-box" in CSS) are covered
 *   by the same NON_COLOR denylist.
 *
 * Usage: node scripts/check-tokens.mjs
 * Gate: also covered by tests/token-coverage.test.ts (full vitest run).
 */
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.cwd());
const GLOBALS = path.join(root, "app", "globals.css");
const SCAN_DIRS = ["app", "components", "lib"];
const PREFIXES = ["bg", "text", "border", "ring", "divide", "from", "via", "to", "outline", "decoration", "accent", "caret", "fill", "stroke"];

// Tailwind built-in colors: never custom tokens, always available.
const BUILTIN = new Set([
  "white", "black", "transparent", "current", "inherit",
  "slate", "gray", "zinc", "neutral", "stone",
  "red", "orange", "amber", "yellow", "lime", "green", "emerald",
  "teal", "cyan", "sky", "blue", "indigo", "violet", "purple",
  "fuchsia", "pink", "rose",
]);

// Non-color utilities that share a color prefix (font size, alignment,
// border width/side, gradient direction, background behaviour, …).
const NON_COLOR = new Set([
  // font sizes (text-*)
  "xs", "sm", "base", "lg", "xl", "2xl", "3xl", "4xl", "5xl", "6xl", "7xl", "8xl", "9xl",
  // text alignment
  "left", "center", "right", "justify", "start", "end",
  // border width / side (border-*, divide-*)
  "t", "r", "b", "l", "x", "y", "s", "e", "0", "2", "4", "8",
  "t-0", "t-2", "t-4", "t-8", "r-0", "r-2", "r-4", "r-8",
  "b-0", "b-2", "b-4", "b-8", "l-0", "l-2", "l-4", "l-8",
  "x-0", "x-2", "x-4", "x-8", "y-0", "y-2", "y-4", "y-8",
  "s-0", "s-2", "s-4", "s-8", "e-0", "e-2", "e-4", "e-8",
  // border style / table
  "solid", "dashed", "dotted", "double", "hidden", "none", "collapse",
  // gradient direction (bg-gradient-to-*)
  "gradient-to-r", "gradient-to-l", "gradient-to-t", "gradient-to-b",
  "gradient-to-tr", "gradient-to-tl", "gradient-to-br", "gradient-to-bl",
  // background behaviour
  "fixed", "local", "scroll", "clip-text", "clip-border", "clip-padding", "clip-content",
  "origin-border", "origin-padding", "origin-content",
  "repeat", "no-repeat", "repeat-x", "repeat-y", "repeat-round", "repeat-space",
  "cover", "contain", "auto", "top", "bottom",
  // ring
  "inset", "offset-0", "offset-1", "offset-2", "offset-4", "offset-8",
  // misc non-color words that appear in prose/CSS properties
  "box", "alpha",
  // CSS property name, not a color token: `border-color` in the
  // .card-hover transition (app/globals.css) is parsed as prefix
  // `border` + name `color` — there is no --color-color token.
  "color",
]);

function isBuiltinColor(name) {
  if (BUILTIN.has(name)) return true;
  const m = /^([a-z]+)-(\d{2,3})$/.exec(name);
  return m !== null && BUILTIN.has(m[1]);
}

// --- definitions ---
const css = fs.readFileSync(GLOBALS, "utf8");
const defined = new Set([...css.matchAll(/--color-([a-z0-9-]+)\s*:/g)].map((m) => m[1]));

// --- references ---
const referenced = new Map(); // color name -> first file:line
const prefixRe = new RegExp(`^(?:${PREFIXES.join("|")})-([a-z][a-z0-9-]*)$`);

function scanLine(line, file, lineno) {
  for (const token of line.split(/[\s"'`]+/)) {
    if (!token || token.includes("[") || token.includes("(")) continue;
    // strip variants (hover:, md:) and opacity (/50)
    const bare = token.split(":").pop().split("/")[0];
    const m = prefixRe.exec(bare);
    if (!m) continue;
    const color = m[1];
    if (NON_COLOR.has(color) || isBuiltinColor(color)) continue;
    if (!referenced.has(color)) referenced.set(color, `${path.relative(root, file)}:${lineno}`);
  }
}

function scanFile(file) {
  const text = fs.readFileSync(file, "utf8");
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    scanLine(lines[i], file, i + 1);
  }
}

function walk(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!e.name.startsWith(".") && e.name !== "node_modules") walk(p);
    } else if (/\.(tsx?|jsx?|css)$/.test(e.name)) {
      scanFile(p);
    }
  }
}
for (const d of SCAN_DIRS) walk(path.join(root, d));

const missing = [...referenced.entries()].filter(([color]) => !defined.has(color));
if (missing.length > 0) {
  console.error("MISSING TOKEN DEFINITIONS — referenced but not defined in app/globals.css:");
  for (const [color, where] of missing.sort()) {
    console.error(`  --color-${color}  (first use: ${where})`);
  }
  console.error("Fix: add the --color-<name> definition to @theme in app/globals.css.");
  process.exit(1);
}
console.log(`token coverage OK (${defined.size} defined, ${referenced.size} referenced)`);
