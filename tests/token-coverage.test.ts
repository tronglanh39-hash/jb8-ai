/**
 * Gate: every custom color token referenced in code must be defined
 * in app/globals.css.
 *
 * Regression test for the 2026-12-01 near-miss: a revert deleted the
 * semantic token definitions (bg-brand, bg-surface, text-text, …)
 * from globals.css while 127 lines / 180 references still used them.
 * The check itself lives in scripts/check-tokens.mjs; this test gates
 * the full vitest run on it (also runnable standalone:
 * npm run check:tokens).
 */
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";

describe("token coverage", () => {
  it(
    "all referenced custom tokens are defined in globals.css",
    () => {
      let out = "";
      try {
        out = execFileSync("node", ["scripts/check-tokens.mjs"], {
          cwd: process.cwd(),
          encoding: "utf8",
        });
      } catch (e) {
        const err = e as { stdout?: string; stderr?: string };
        const detail = [err.stdout, err.stderr].filter(Boolean).join("\n");
        expect.fail(`token coverage check failed:\n${detail}`);
      }
      expect(out).toContain("token coverage OK");
    },
    30000,
  );
});
