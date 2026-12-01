/**
 * Gate: same-level dynamic route segments must share one name.
 *
 * Regression test for the 2026-12-01 production 500 (5d44ad10):
 * app/api/admin/seo/originality/ had sibling dynamic segments with
 * different names ([article_id] vs [check_id]) — Next.js refuses this
 * and the whole site 500s. The check itself lives in
 * scripts/check-route-slugs.mjs; this test gates the full vitest run
 * on it (also runnable standalone: npm run check:route-slugs).
 */
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";

describe("route slugs", () => {
  it(
    "no same-level dynamic segments with different names",
    () => {
      let out = "";
      try {
        out = execFileSync("node", ["scripts/check-route-slugs.mjs"], {
          cwd: process.cwd(),
          encoding: "utf8",
        });
      } catch (e) {
        const err = e as { stdout?: string; stderr?: string };
        const detail = [err.stdout, err.stderr].filter(Boolean).join("\n");
        expect.fail(`route slug check failed:\n${detail}`);
      }
      expect(out).toContain("route slugs OK");
    },
    15000,
  );
});
