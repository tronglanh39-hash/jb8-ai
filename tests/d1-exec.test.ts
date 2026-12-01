/**
 * Gate: d1-exec.py requires an explicit --database and refuses without one.
 *
 * The script used to hardcode the production database ("jb8-ai"), so a
 * command meant for staging could silently hit production. --database is
 * now required (only jb8-ai / jb8-ai-staging are accepted) and --dry-run
 * prints the wrangler command without fetching credentials or touching D1.
 * These tests spawn the script and assert its exit code + output; no
 * credentials and no network are needed (dry-run never fetches either).
 */
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";

function runD1Exec(args: string[]) {
  return spawnSync("python3", ["scripts/d1-exec.py", ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
  });
}

describe("d1-exec --database", () => {
  it(
    "refuses without --database (exit 2, names the flag)",
    () => {
      const r = runD1Exec(["--file", "x.sql"]);
      expect(r.status).toBe(2);
      expect(r.stderr).toContain("--database");
    },
    15000,
  );

  it(
    "refuses an unknown database name (exit 2)",
    () => {
      const r = runD1Exec(["--database", "jb8-ai-prod", "--file", "x.sql"]);
      expect(r.status).toBe(2);
      expect(r.stderr).toContain("jb8-ai-prod");
    },
    15000,
  );

  it(
    "refuses when no wrangler arguments follow --database (exit 2)",
    () => {
      const r = runD1Exec(["--database", "jb8-ai"]);
      expect(r.status).toBe(2);
    },
    15000,
  );

  it(
    "dry-run prints the production wrangler command (exit 0)",
    () => {
      const r = runD1Exec(["--database", "jb8-ai", "--dry-run", "--file", "database/d1-schema.sql"]);
      expect(r.status).toBe(0);
      expect(r.stdout).toContain("npx wrangler d1 execute jb8-ai --remote --file database/d1-schema.sql");
    },
    15000,
  );

  it(
    "dry-run prints the staging wrangler command (exit 0)",
    () => {
      const r = runD1Exec(["--database", "jb8-ai-staging", "--dry-run", "--command", "SELECT 1"]);
      expect(r.status).toBe(0);
      expect(r.stdout).toContain("npx wrangler d1 execute jb8-ai-staging --remote --command SELECT 1");
    },
    15000,
  );
});
