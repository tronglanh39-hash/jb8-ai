/**
 * Claims registry (scripts/claims.mjs) — directed tests.
 *
 * Regression tests for the 2026-12-02 gate-fix report: .claims.json held
 * two entry formats ({lane,at} and {id,owner,created}); claims.mjs only
 * understood `lane`, so legacy entries showed "undefined" in `list`,
 * could never be released, and re-claims by the same owner duplicated
 * rows. Also covered: stale marking (>2h), and the silent-wipe bug —
 * a corrupt or wrongly-shaped registry used to be treated as empty and
 * overwritten on the next write.
 *
 * Every test runs the real script in a fresh temp dir (cwd = temp dir),
 * so the live .claims.json is never touched.
 */
import { describe, expect, it, afterEach } from "vitest";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SCRIPT = path.resolve(process.cwd(), "scripts", "claims.mjs");
const REGISTRY = ".claims.json";

let dir = "";

afterEach(() => {
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
  dir = "";
});

function freshDir(): string {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "claims-test-"));
  return dir;
}

function run(args: string[]): { code: number; out: string } {
  try {
    const out = execFileSync("node", [SCRIPT, ...args], {
      cwd: dir,
      encoding: "utf8",
    });
    return { code: 0, out };
  } catch (e) {
    const err = e as { status?: number; stdout?: string; stderr?: string };
    return {
      code: err.status ?? 1,
      out: [err.stdout, err.stderr].filter(Boolean).join("\n"),
    };
  }
}

function readRegistry(): unknown {
  return JSON.parse(fs.readFileSync(path.join(dir, REGISTRY), "utf8"));
}

function seedRegistry(data: unknown): void {
  fs.writeFileSync(path.join(dir, REGISTRY), JSON.stringify(data, null, 2) + "\n");
}

function isoHoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600 * 1000).toISOString();
}

describe("claims registry", () => {
  it("claim/list/check/release round-trip on a fresh registry", () => {
    freshDir();
    expect(run(["claim", "lane-a", "a.ts", "b.ts"]).code).toBe(0);
    const list = run(["list"]);
    expect(list.code).toBe(0);
    expect(list.out).toContain("lane-a");
    expect(list.out).toContain("a.ts");
    expect(list.out).toContain("b.ts");
    expect(list.out).not.toContain("undefined");

    expect(run(["check", "c.ts"]).code).toBe(0);

    const checkA = run(["check", "a.ts"]);
    expect(checkA.code).toBe(1);
    expect(checkA.out).toContain("claimed by lane-a");

    const rel = run(["release", "lane-a"]);
    expect(rel.code).toBe(0);
    expect(rel.out).toContain("released lane-a");
    expect(run(["list"]).out).toContain("no claims");
    // The release wrote over the claimed registry, so a .bak must exist.
    expect(fs.existsSync(path.join(dir, ".claims.json.bak"))).toBe(true);
  });

  it("legacy {id,owner,created} entries list, check and release by owner", () => {
    freshDir();
    seedRegistry({
      claims: [
        {
          id: "x1",
          owner: "lane-b",
          created: new Date().toISOString(),
          files: ["a.ts"],
        },
      ],
    });
    const list = run(["list"]);
    expect(list.code).toBe(0);
    expect(list.out).toContain("lane-b");
    expect(list.out).not.toContain("undefined");

    const check = run(["check", "a.ts"]);
    expect(check.code).toBe(1);
    expect(check.out).toContain("claimed by lane-b");

    const rel = run(["release", "lane-b"]);
    expect(rel.code).toBe(0);
    expect(rel.out).toContain("released lane-b");
    expect(run(["list"]).out).toContain("no claims");
  });

  it("a write normalizes legacy entries to the single canonical format", () => {
    freshDir();
    seedRegistry({
      claims: [
        {
          id: "x1",
          owner: "lane-b",
          created: new Date().toISOString(),
          files: ["a.ts"],
        },
      ],
    });
    expect(run(["claim", "lane-c", "b.ts"]).code).toBe(0);
    const data = readRegistry() as {
      claims: Record<string, unknown>[];
    };
    expect(data.claims).toHaveLength(2);
    for (const c of data.claims) {
      expect(c).toHaveProperty("lane");
      expect(c).toHaveProperty("files");
      expect(c).toHaveProperty("at");
      expect(c).not.toHaveProperty("owner");
      expect(c).not.toHaveProperty("created");
      expect(c).not.toHaveProperty("id");
    }
    expect(data.claims.map((c) => c.lane).sort()).toEqual(["lane-b", "lane-c"]);
  });

  it("re-claim by the same lane merges instead of duplicating", () => {
    freshDir();
    seedRegistry({
      claims: [
        {
          id: "x1",
          owner: "lane-b",
          created: new Date().toISOString(),
          files: ["a.ts"],
        },
      ],
    });
    expect(run(["claim", "lane-b", "b.ts"]).code).toBe(0);
    const data = readRegistry() as {
      claims: { lane: string; files: string[] }[];
    };
    expect(data.claims).toHaveLength(1);
    expect(data.claims[0].lane).toBe("lane-b");
    expect(data.claims[0].files.sort()).toEqual(["a.ts", "b.ts"]);
  });

  it("conflicting claim is refused and leaves the registry untouched", () => {
    freshDir();
    expect(run(["claim", "lane-a", "a.ts"]).code).toBe(0);
    const before = fs.readFileSync(path.join(dir, REGISTRY), "utf8");
    const res = run(["claim", "lane-b", "a.ts"]);
    expect(res.code).toBe(1);
    expect(res.out).toContain("CONFLICT");
    expect(res.out).toContain("claimed by lane-a");
    expect(fs.readFileSync(path.join(dir, REGISTRY), "utf8")).toBe(before);
  });

  it("flag-like lane/files (--lane/--files) are rejected, registry untouched", () => {
    freshDir();
    // The wave-① lane called `claim --lane <name> --files <file...>`:
    // the tool takes no such flags, and the old parser swallowed them
    // as a lane literally named "--lane" plus bogus files.
    const res = run(["claim", "--lane", "lane-x", "--files", "a.ts"]);
    expect(res.code).toBe(2);
    expect(res.out).toContain("must not start with --");
    expect(fs.existsSync(path.join(dir, REGISTRY))).toBe(false);

    // The space form --zone is not a zone either (only --zone=<file>=<text>
    // is): it must fail loudly instead of claiming "--zone" as a file.
    const res2 = run(["claim", "lane-y", "a.ts", "--zone", "a.ts=somewhere"]);
    expect(res2.code).toBe(2);
    expect(res2.out).toContain("must not start with --");
    expect(fs.existsSync(path.join(dir, REGISTRY))).toBe(false);
  });

  it("claims older than 2h are flagged STALE in list (fresh ones are not)", () => {
    freshDir();
    seedRegistry({
      claims: [
        {
          lane: "old-lane",
          files: ["old.ts"],
          at: isoHoursAgo(3),
          note: "",
        },
        {
          lane: "new-lane",
          files: ["new.ts"],
          at: new Date().toISOString(),
          note: "",
        },
      ],
    });
    const list = run(["list"]);
    expect(list.code).toBe(0);
    expect(list.out).toContain("old-lane");
    expect(list.out).toContain("[STALE]");
    expect(list.out).toContain("stale claim(s)");
    // The fresh lane's own line must not carry the flag.
    const newLine = list.out
      .split("\n")
      .find((l) => l.startsWith("new-lane"));
    expect(newLine).toBeDefined();
    expect(newLine).not.toContain("[STALE]");
    // A stale claim still blocks check, and says so.
    const check = run(["check", "old.ts"]);
    expect(check.code).toBe(1);
    expect(check.out).toContain("STALE");
  });

  it("a corrupt registry fails loudly and is NOT overwritten", () => {
    freshDir();
    const bad = "{ not json";
    fs.writeFileSync(path.join(dir, REGISTRY), bad);
    const list = run(["list"]);
    expect(list.code).toBe(1);
    expect(list.out).toContain("corrupt");
    expect(fs.readFileSync(path.join(dir, REGISTRY), "utf8")).toBe(bad);

    const claim = run(["claim", "lane-a", "a.ts"]);
    expect(claim.code).toBe(1);
    expect(claim.out).toContain("corrupt");
    expect(fs.readFileSync(path.join(dir, REGISTRY), "utf8")).toBe(bad);
  });

  it("a wrongly-shaped registry fails loudly and is NOT overwritten", () => {
    freshDir();
    const wrong = JSON.stringify({ registry: [] }, null, 2);
    fs.writeFileSync(path.join(dir, REGISTRY), wrong + "\n");
    const list = run(["list"]);
    expect(list.code).toBe(1);
    expect(list.out).toContain("unexpected shape");
    expect(fs.readFileSync(path.join(dir, REGISTRY), "utf8")).toBe(wrong + "\n");
  });

  it("claim --zone and the zone command record and show the partition", () => {
    freshDir();
    const claimed = run([
      "claim",
      "seo-p1",
      "page.tsx",
      "--zone=page.tsx=JSON-LD only",
    ]);
    expect(claimed.code).toBe(0);
    const list = run(["list"]);
    expect(list.out).toContain("page.tsx [zone: JSON-LD only]");
    const check = run(["check", "page.tsx"]);
    expect(check.code).toBe(1);
    expect(check.out).toContain("zone: JSON-LD only");

    // CTO partition ruling written after the claim.
    const zoned = run([
      "zone",
      "seo-p1",
      "page.tsx",
      "JSON-LD only, reward-card header excluded",
    ]);
    expect(zoned.code).toBe(0);
    expect(run(["list"]).out).toContain(
      "page.tsx [zone: JSON-LD only, reward-card header excluded]",
    );

    // Zone on a file the lane never claimed is refused.
    const bad = run(["zone", "seo-p1", "other.tsx", "anywhere"]);
    expect(bad.code).toBe(1);
    expect(bad.out).toContain("has no claim");

    // Zone flag for a file outside the claim list is refused.
    const badFlag = run([
      "claim",
      "seo-p2",
      "x.tsx",
      "--zone=y.tsx=somewhere",
    ]);
    expect(badFlag.code).toBe(2);
  });

  it("zones survive normalization of a legacy entry", () => {
    freshDir();
    seedRegistry({
      claims: [
        {
          id: "x1",
          owner: "lane-b",
          created: new Date().toISOString(),
          files: ["a.ts"],
        },
      ],
    });
    expect(run(["zone", "lane-b", "a.ts", "lines 1-50"]).code).toBe(0);
    const data = readRegistry() as {
      claims: { lane: string; zones?: Record<string, string> }[];
    };
    expect(data.claims).toHaveLength(1);
    expect(data.claims[0].lane).toBe("lane-b");
    expect(data.claims[0].zones).toEqual({ "a.ts": "lines 1-50" });
    expect(data.claims[0]).not.toHaveProperty("owner");
  });

  it("audit fails outside a git work tree", () => {
    freshDir();
    const res = run(["audit"]);
    expect(res.code).toBe(1);
    expect(res.out).toContain("git work tree");
  });

  it("audit alarms on changed files with no claim, passes once claimed", () => {
    freshDir();
    const git = (args: string[]) =>
      execFileSync("git", args, { cwd: dir, encoding: "utf8" });
    git(["init", "-q"]);
    git(["config", "user.email", "claims@test"]);
    git(["config", "user.name", "claims-test"]);
    fs.writeFileSync(path.join(dir, "a.ts"), "v1\n");
    git(["add", "a.ts"]);
    git(["commit", "-qm", "base"]);
    fs.writeFileSync(path.join(dir, "a.ts"), "v2\n");
    fs.writeFileSync(path.join(dir, "b.ts"), "new\n");

    seedRegistry({
      claims: [{ lane: "lane-a", files: ["a.ts"], at: new Date().toISOString(), note: "" }],
    });
    const failing = run(["audit"]);
    expect(failing.code).toBe(1);
    expect(failing.out).toContain("b.ts");
    expect(failing.out).not.toContain("a.ts");
    // The registry file itself is untracked in the temp repo but excluded.
    expect(failing.out).not.toContain(".claims.json");

    expect(run(["claim", "lane-a", "b.ts"]).code).toBe(0);
    const passing = run(["audit"]);
    expect(passing.code).toBe(0);
    expect(passing.out).toContain("audit OK");
  });
}, 30000);
