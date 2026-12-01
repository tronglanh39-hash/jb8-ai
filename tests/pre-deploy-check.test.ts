/**
 * Gate: pre-deploy check functions (scripts/pre-deploy-check.mjs).
 *
 * Positive + negative tests for each check, run against temporary
 * directories — never the real tree. main() itself is not exercised
 * here (it runs the full gate suite); it is verified manually with
 * `node scripts/pre-deploy-check.mjs --fast`.
 */
import { describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkBackup, checkFreeze, runGate } from "../scripts/pre-deploy-check.mjs";

function tempDir() {
  return mkdtempSync(join(tmpdir(), "pdc-test-"));
}

function fakeBackup(dir: string, name: string, ageH: number) {
  const file = join(dir, name);
  writeFileSync(file, "x");
  const mtime = new Date(Date.now() - ageH * 3600000);
  utimesSync(file, mtime, mtime);
}

describe("pre-deploy check: freeze flag", () => {
  it("passes when .freeze is absent", () => {
    const dir = tempDir();
    try {
      const r = checkFreeze(dir);
      expect(r.ok).toBe(true);
      expect(r.detail).toContain("absent");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when .freeze exists", () => {
    const dir = tempDir();
    try {
      writeFileSync(join(dir, ".freeze"), "{}");
      const r = checkFreeze(dir);
      expect(r.ok).toBe(false);
      expect(r.detail).toContain(".freeze exists");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("pre-deploy check: backup", () => {
  it("passes with fresh D1 + code backups", () => {
    const dir = tempDir();
    try {
      fakeBackup(dir, "d1-jb8-ai-20261201-1502.sql", 1);
      fakeBackup(dir, "jb8-ai-code-20261201-1502.tar.gz", 1);
      const r = checkBackup(dir);
      expect(r.ok).toBe(true);
      expect(r.detail).toContain("d1-jb8-ai-20261201-1502.sql");
      expect(r.detail).toContain("jb8-ai-code-20261201-1502.tar.gz");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when no backups exist", () => {
    const dir = tempDir();
    try {
      const r = checkBackup(dir);
      expect(r.ok).toBe(false);
      expect(r.detail).toContain("no D1 backup found");
      expect(r.detail).toContain("no code backup found");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when a backup is stale (> 24h)", () => {
    const dir = tempDir();
    try {
      fakeBackup(dir, "d1-jb8-ai-20261201-1502.sql", 1);
      fakeBackup(dir, "jb8-ai-code-20261130-1502.tar.gz", 30);
      const r = checkBackup(dir);
      expect(r.ok).toBe(false);
      expect(r.detail).toContain("stale");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when the backup dir is missing", () => {
    const r = checkBackup(join(tmpdir(), "pdc-nonexistent-dir-xyz"));
    expect(r.ok).toBe(false);
    expect(r.detail).toContain("missing");
  });
});

describe("pre-deploy check: runGate", () => {
  it("passes when the command exits 0", () => {
    const r = runGate("true", "true");
    expect(r.ok).toBe(true);
  });

  it("fails when the command exits non-zero", () => {
    const r = runGate("false", "false");
    expect(r.ok).toBe(false);
    expect(r.detail).toContain("exit 1");
  });
});
