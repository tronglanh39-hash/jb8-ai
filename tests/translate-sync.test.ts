/**
 * P7 §32 翻译重试同步 — 定向测试。
 * 覆盖：platform / fun_site 同步写前台表、community_post 不写表、未知 entity /
 * 不支持字段跳过、已人工审校行不覆盖、幂等、缺失前台实体跳过、同步失败不影响 job。
 * 用 tests/fake-d1.ts 内存库（真实 schema），MyMemory 用 stub fetch，不碰外网。
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { makeD1, db } from "./fake-d1";
import {
  createTranslationJob,
  getTranslationJob,
  runTranslationJob,
  syncTranslationToFrontend,
  type TranslationJobRow,
} from "@/lib/translate";
import type { D1Like } from "@/lib/d1";

const d1 = makeD1(db);

let seq = 0;
function uniq(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}`;
}

let sortSeq = 0;
async function seedPlatform(id: string) {
  // platforms.category 外键引用 platform_categories(slug)，内存库需先有分类行；
  // platforms 上有 UNIQUE(category, sort_order)，每个种子给递增 sort_order。
  await d1
    .prepare("INSERT OR IGNORE INTO platform_categories (slug, name) VALUES ('cex', 'CEX')")
    .run();
  sortSeq += 1;
  await d1
    .prepare(
      "INSERT INTO platforms (id, slug, name, category, tagline, description, official_url, sort_order) VALUES (?, ?, ?, 'cex', '', '', 'https://example.com', ?)",
    )
    .bind(id, `slug-${id}`, `Name ${id}`, sortSeq)
    .run();
}

async function seedFunSite(id: string) {
  await d1
    .prepare(
      "INSERT INTO fun_sites (id, slug, title, summary, url, category, status) VALUES (?, ?, ?, '', 'https://example.com', 'tools', 'approved')",
    )
    .bind(id, `slug-${id}`, `Title ${id}`)
    .run();
}

async function makeJob(
  entity: string,
  entityId: string,
  field: string,
  sourceText: string,
  targetLocale = "ar",
): Promise<TranslationJobRow> {
  return createTranslationJob(d1, {
    entity,
    entityId,
    field,
    sourceLocale: "zh-CN",
    targetLocale,
    sourceText,
  });
}

async function platformRow(platformId: string, locale: string) {
  return d1
    .prepare(
      "SELECT platform_id, locale, name, tagline, description, status, reviewed FROM platform_translations WHERE platform_id = ? AND locale = ?",
    )
    .bind(platformId, locale)
    .first<{
      platform_id: string;
      locale: string;
      name: string;
      tagline: string;
      description: string;
      status: string;
      reviewed: number;
    }>();
}

async function funSiteRow(siteId: string, locale: string) {
  return d1
    .prepare(
      "SELECT site_id, locale, title, summary, status, reviewed FROM fun_site_translations WHERE site_id = ? AND locale = ?",
    )
    .bind(siteId, locale)
    .first<{
      site_id: string;
      locale: string;
      title: string;
      summary: string;
      status: string;
      reviewed: number;
    }>();
}

/** MyMemory stub：固定返回 "AR:<原文>"，responseStatus 200。 */
function stubMyMemory() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const q = new URL(url).searchParams.get("q") ?? "";
      return {
        ok: true,
        status: 200,
        json: async () => ({
          responseData: { translatedText: `AR:${decodeURIComponent(q)}`, match: 1 },
          responseStatus: 200,
          responseDetails: "",
        }),
      };
    }),
  );
}

beforeEach(() => {
  stubMyMemory();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("syncTranslationToFrontend（P7 §32）", () => {
  it("platform description：重试成功写进 platform_translations（新建行，published/reviewed=0）", async () => {
    const pid = uniq("sync-plat-desc");
    await seedPlatform(pid);
    const job = await makeJob("platform", pid, "description", "A short platform description for testing.");
    const { job: finished, sync } = await runTranslationJob(d1, job.id);
    expect(finished.status).toBe("done");
    expect(sync.attempted).toBe(true);
    expect(sync.applied).toBe(true);
    expect(sync.target).toContain("platform_translations");
    const row = await platformRow(pid, "ar");
    expect(row).not.toBeNull();
    expect(row!.description).toBe("AR:A short platform description for testing.");
    expect(row!.status).toBe("published");
    expect(row!.reviewed).toBe(0);
    expect(row!.name).toBe(`Name ${pid}`);
    expect(row!.tagline).toBe("");
  });

  it("platform tagline：已有行只改本次字段，其余字段不动", async () => {
    const pid = uniq("sync-plat-tag");
    await seedPlatform(pid);
    await d1
      .prepare(
        "INSERT INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed, updated_at) VALUES (?, 'ar', ?, '', 'OLD DESC', 'published', 0, '2026-01-01T00:00:00.000Z')",
      )
      .bind(pid, `Name ${pid}`)
      .run();
    const job = await makeJob("platform", pid, "tagline", "A short tagline for testing.");
    const { sync } = await runTranslationJob(d1, job.id);
    expect(sync.applied).toBe(true);
    const row = await platformRow(pid, "ar");
    expect(row!.tagline).toBe("AR:A short tagline for testing.");
    expect(row!.description).toBe("OLD DESC");
  });

  it("fun_site summary：写进 fun_site_translations（title 沿用原文）", async () => {
    const sid = uniq("sync-site-sum");
    await seedFunSite(sid);
    const job = await makeJob("fun_site", sid, "summary", "A short site summary for testing.");
    const { sync } = await runTranslationJob(d1, job.id);
    expect(sync.applied).toBe(true);
    const row = await funSiteRow(sid, "ar");
    expect(row).not.toBeNull();
    expect(row!.summary).toBe("AR:A short site summary for testing.");
    expect(row!.title).toBe(`Title ${sid}`);
    expect(row!.status).toBe("published");
  });

  it("community_post：不写前台表（走 translateEntity 缓存），job 仍 done", async () => {
    const job = await makeJob("community_post", uniq("sync-post"), "title", "A post title for testing.");
    const { job: finished, sync } = await runTranslationJob(d1, job.id);
    expect(finished.status).toBe("done");
    expect(sync.attempted).toBe(false);
    expect(sync.applied).toBe(false);
    const rows = await d1
      .prepare("SELECT COUNT(*) AS n FROM platform_translations WHERE platform_id = ?")
      .bind(job.entity_id)
      .first<{ n: number }>();
    expect(rows!.n).toBe(0);
  });

  it("未知 entity：跳过不写库，job 仍 done", async () => {
    const job = await makeJob("article", uniq("sync-art"), "title", "An article title for testing.");
    const { job: finished, sync } = await runTranslationJob(d1, job.id);
    expect(finished.status).toBe("done");
    expect(sync.attempted).toBe(false);
    expect(sync.skipped).toContain("Unknown entity");
  });

  it("不支持的字段：跳过不写库，job 仍 done", async () => {
    const pid = uniq("sync-plat-badfield");
    await seedPlatform(pid);
    const job = await makeJob("platform", pid, "official_url", "https://example.com");
    const { job: finished, sync } = await runTranslationJob(d1, job.id);
    expect(finished.status).toBe("done");
    expect(sync.attempted).toBe(false);
    expect(sync.skipped).toContain("Unsupported field");
    expect(await platformRow(pid, "ar")).toBeNull();
  });

  it("已人工审校的行（reviewed=1）：不覆盖，job 仍 done", async () => {
    const pid = uniq("sync-plat-reviewed");
    await seedPlatform(pid);
    await d1
      .prepare(
        "INSERT INTO platform_translations (platform_id, locale, name, tagline, description, status, reviewed, updated_at) VALUES (?, 'ar', ?, '', 'HUMAN REVIEWED', 'published', 1, '2026-01-01T00:00:00.000Z')",
      )
      .bind(pid, `Name ${pid}`)
      .run();
    const job = await makeJob("platform", pid, "description", "A new description for testing.");
    const { job: finished, sync } = await runTranslationJob(d1, job.id);
    expect(finished.status).toBe("done");
    expect(sync.applied).toBe(false);
    expect(sync.skipped).toContain("already human-reviewed");
    const row = await platformRow(pid, "ar");
    expect(row!.description).toBe("HUMAN REVIEWED");
  });

  it("幂等：同一 done job 重复同步，仍只有一行、值不变", async () => {
    const pid = uniq("sync-plat-idem");
    await seedPlatform(pid);
    const job = await makeJob("platform", pid, "description", "A description for idempotency testing.");
    const { job: finished } = await runTranslationJob(d1, job.id);
    expect(finished.status).toBe("done");
    const first = await syncTranslationToFrontend(d1, finished);
    const second = await syncTranslationToFrontend(d1, finished);
    expect(first.applied).toBe(true);
    expect(second.applied).toBe(true);
    const count = await d1
      .prepare("SELECT COUNT(*) AS n FROM platform_translations WHERE platform_id = ? AND locale = 'ar'")
      .bind(pid)
      .first<{ n: number }>();
    expect(count!.n).toBe(1);
    const row = await platformRow(pid, "ar");
    expect(row!.description).toBe("AR:A description for idempotency testing.");
  });

  it("前台实体不存在：不建孤儿翻译行，job 仍 done", async () => {
    const job = await makeJob("platform", uniq("sync-plat-missing"), "description", "A description for a missing platform.");
    const { job: finished, sync } = await runTranslationJob(d1, job.id);
    expect(finished.status).toBe("done");
    expect(sync.applied).toBe(false);
    expect(sync.skipped).toContain("does not exist");
    expect(await platformRow(job.entity_id, "ar")).toBeNull();
  });

  it("同步写库失败：返回 error 不抛错；job 仍为 done", async () => {
    const job = await makeJob("platform", uniq("sync-plat-boom"), "description", "A description for failure testing.");
    const doneJob = (await getTranslationJob(d1, job.id))!;
    const throwingDb = {
      prepare: () => {
        throw new Error("boom");
      },
      batch: async () => [],
    } as unknown as D1Like;
    const sync = await syncTranslationToFrontend(throwingDb, {
      ...doneJob,
      translated_text: "AR:text",
      status: "done",
    });
    expect(sync.attempted).toBe(true);
    expect(sync.applied).toBe(false);
    expect(sync.error).toContain("boom");
  });

  it("retry 场景：failed job 重试成功后同步写表（端到端）", async () => {
    const pid = uniq("sync-plat-retry");
    await seedPlatform(pid);
    // 先让翻译失败一次：fetch 返回 429，使 job 变 failed。
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: false,
        status: 429,
        json: async () => ({}),
      })),
    );
    const job = await makeJob("platform", pid, "description", "A description for retry testing.");
    const first = await runTranslationJob(d1, job.id);
    expect(first.job.status).toBe("failed");
    expect(first.sync.attempted).toBe(false);
    expect(await platformRow(pid, "ar")).toBeNull();
    // 重试：恢复正常 fetch，成功后同步写表。
    stubMyMemory();
    const retried = await runTranslationJob(d1, job.id);
    expect(retried.job.status).toBe("done");
    expect(retried.sync.applied).toBe(true);
    const row = await platformRow(pid, "ar");
    expect(row!.description).toBe("AR:A description for retry testing.");
  });
});
