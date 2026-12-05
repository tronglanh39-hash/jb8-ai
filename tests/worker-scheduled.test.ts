/**
 * Worker scheduled 处理器 lane 实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：匹配的 cron 跑一轮（写 5 行检测记录 + 运行记录）、无 cron 参数也跑、
 * 非 originality-scan 的 cron 跳过且不写库、DB 缺失返回失败、空库 0 篇；
 * cex-reserves 的 cron 跑轻采集（5 家总额写入快照 + 运行记录）、/tvl 全失败
 * 返回失败、DB 缺失返回失败；两 cron 表达式与 wrangler.toml 一致。
 * 复用 tests/fake-d1.ts 与 tests/originality-scan.test.ts 的建表清单；
 * cex 快照表由迁移 078 + 081 建（CREATE TABLE IF NOT EXISTS / 加列）。
 * fetch 全 mock，不访问真实网络；不碰线上 D1、不部署。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";

vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({ env: {} }),
}));

const { db } = await import("./fake-d1");
import { makeD1 } from "./fake-d1";
import { handleScheduled, CEX_RESERVES_CRON, ORIGINALITY_SCAN_CRON } from "@/lib/worker-scheduled";

const d1 = () => makeD1(db);

const PAST = "2026-12-02T00:00:00.000Z";
const BODY =
  "Solana 生态钱包上手：创建钱包后备份助记词，连接去中心化应用前确认域名，交互失败先检查网络费用是否充足。";

let seq = 0;
async function seedArticle(status: "in_review" | "published"): Promise<{ id: string; slug: string }> {
  seq += 1;
  const id = `sched-art-${seq}`;
  const slug = `sched-article-${seq}`;
  await d1()
    .prepare(
      "INSERT INTO cms_articles (id, slug, category, status, author, created_at, updated_at) VALUES (?, ?, 'news', ?, 'Tester', ?, ?)",
    )
    .bind(id, slug, status, PAST, PAST)
    .run();
  await d1()
    .prepare(
      "INSERT INTO cms_article_translations (article_id, locale, seo_title, meta_description, h1, body_markdown, status, updated_at) VALUES (?, 'zh-CN', 't', 'd', 'h', ?, 'draft', ?)",
    )
    .bind(id, BODY, PAST)
    .run();
  return { id, slug };
}

async function checkRowCount(articleId: string): Promise<number> {
  const row = await d1()
    .prepare("SELECT COUNT(*) AS n FROM seo_originality_checks WHERE article_id = ?")
    .bind(articleId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

async function runCount(): Promise<number> {
  const row = await d1()
    .prepare(
      "SELECT COUNT(*) AS n FROM evaluation_collection_runs WHERE platform_slug = 'originality-scan'",
    )
    .first<{ n: number }>();
  return row?.n ?? 0;
}

beforeAll(async () => {
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
  db.exec(
    fs.readFileSync(path.join(process.cwd(), "database/migration-030-articles-merge.sql"), "utf8"),
  );
  db.exec(
    fs.readFileSync(
      path.join(process.cwd(), "database/migration-038-cms-top5-feature-20261128.sql"),
      "utf8",
    ),
  );
  db.exec(
    fs.readFileSync(
      path.join(process.cwd(), "database/migration-061-seo-intel-free-20261130.sql"),
      "utf8",
    ),
  );
  db.exec(
    fs.readFileSync(
      path.join(process.cwd(), "database/migration-071-platform-major-events-20261201.sql"),
      "utf8",
    ),
  );
  // cex 快照表（078）+ 30D 列（081），供 cex-reserves 分流测试用。
  db.exec(
    fs.readFileSync(
      path.join(process.cwd(), "database/migration-078-cex-reserves-20261202.sql"),
      "utf8",
    ),
  );
  db.exec(
    fs.readFileSync(
      path.join(process.cwd(), "database/migration-081-cex-reserves-30d-20261203.sql"),
      "utf8",
    ),
  );
});

describe("handleScheduled", () => {
  it("匹配的 cron 跑一轮：写 5 行检测记录 + 运行记录", async () => {
    const target = await seedArticle("in_review");
    const out = await handleScheduled({ DB: d1() }, ORIGINALITY_SCAN_CRON);
    expect(out.ok).toBe(true);
    expect(out.skipped).toBeUndefined();
    expect(out.result?.checked.some((c) => c.article_id === target.id)).toBe(true);
    expect(out.result?.run_recorded).toBe(true);
    expect(await checkRowCount(target.id)).toBe(5);
    expect(await runCount()).toBeGreaterThanOrEqual(1);
  });

  it("无 cron 参数也跑（本地/测试调用兜底）", async () => {
    const target = await seedArticle("in_review");
    const out = await handleScheduled({ DB: d1() });
    expect(out.ok).toBe(true);
    expect(out.result?.checked.some((c) => c.article_id === target.id)).toBe(true);
  });

  it("非 originality-scan 的 cron 跳过且不写库", async () => {
    const target = await seedArticle("in_review");
    const runsBefore = await runCount();
    const out = await handleScheduled({ DB: d1() }, "0 * * * *");
    expect(out.ok).toBe(true);
    expect(out.skipped).toContain("0 * * * *");
    expect(out.result).toBeUndefined();
    expect(await checkRowCount(target.id)).toBe(0);
    expect(await runCount()).toBe(runsBefore);
  });

  it("DB 缺失返回失败，不抛错", async () => {
    const out = await handleScheduled({}, ORIGINALITY_SCAN_CRON);
    expect(out.ok).toBe(false);
    expect(out.error).toBe("DB_UNAVAILABLE");
  });

  it("无待检测对：第二轮 pairs_pending 为 0、checked 为空", async () => {
    // 收尾：把本文件种下的待检测对跑完，再验无待检测对路径。
    await handleScheduled({ DB: d1() }, ORIGINALITY_SCAN_CRON);
    const out = await handleScheduled({ DB: d1() }, ORIGINALITY_SCAN_CRON);
    expect(out.ok).toBe(true);
    expect(out.result?.pairs_pending).toBe(0);
    expect(out.result?.checked).toHaveLength(0);
  });

  it("cron 表达式与 wrangler.toml [triggers] 一致：两条 cron", async () => {
    expect(ORIGINALITY_SCAN_CRON).toBe("*/30 * * * *");
    expect(CEX_RESERVES_CRON).toBe("0 2 * * *");
    const toml = fs.readFileSync(path.join(process.cwd(), "wrangler.toml"), "utf8");
    expect(toml).toContain('crons = ["*/30 * * * *", "0 2 * * *"]');
    // 只有一条 crons 配置。
    expect(toml.match(/crons = \[/g)).toHaveLength(1);
  });
});

describe("handleScheduled cex-reserves 分流", () => {
  const TVL_BY_SLUG: Record<string, number> = {
    "binance-cex": 101678372363.84,
    okx: 24885600965.38,
    bybit: 12524946765.39,
    bitget: 5262269943.88,
    gate: 4926923424.52,
  };
  const todayUtc = () => new Date().toISOString().slice(0, 10);

  function mockTvlFetch() {
    return vi.fn(async (url: string) => {
      const slug = String(url).split("/tvl/")[1] ?? "";
      const value = TVL_BY_SLUG[slug];
      if (value === undefined) return { ok: false, status: 404, json: async () => null };
      return { ok: true, status: 200, json: async () => value };
    });
  }

  async function okSnapshotCount(date: string): Promise<number> {
    const row = await d1()
      .prepare(
        "SELECT COUNT(*) AS n FROM cex_reserves_snapshots WHERE snapshot_date = ? AND status = 'ok'",
      )
      .bind(date)
      .first<{ n: number }>();
    return row?.n ?? 0;
  }

  async function binanceTotal(date: string): Promise<number | null> {
    const row = await d1()
      .prepare(
        "SELECT total_assets_usd AS v FROM cex_reserves_snapshots WHERE slug = 'binance-cex' AND snapshot_date = ?",
      )
      .bind(date)
      .first<{ v: number | null }>();
    return row?.v ?? null;
  }

  async function cexRunCount(): Promise<number> {
    const row = await d1()
      .prepare(
        "SELECT COUNT(*) AS n FROM evaluation_collection_runs WHERE platform_slug = 'cex-reserves'",
      )
      .first<{ n: number }>();
    return row?.n ?? 0;
  }

  it("cex-reserves 的 cron 跑一轮：5 家总额写入快照 + 运行记录", async () => {
    const fetchMock = mockTvlFetch();
    vi.stubGlobal("fetch", fetchMock);
    try {
      const runsBefore = await cexRunCount();
      const out = await handleScheduled({ DB: d1() }, CEX_RESERVES_CRON);
      expect(out.ok).toBe(true);
      expect(out.skipped).toBeUndefined();
      expect(out.cexReserves?.ok).toBe(true);
      expect(out.cexReserves?.updated).toHaveLength(5);
      expect(out.cexReserves?.snapshotDate).toBe(todayUtc());
      expect(fetchMock).toHaveBeenCalledTimes(5);
      expect(await okSnapshotCount(todayUtc())).toBe(5);
      expect(await binanceTotal(todayUtc())).toBeCloseTo(101678372363.84, 2);
      expect(await cexRunCount()).toBeGreaterThan(runsBefore);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("cex-reserves 的 cron：/tvl 全失败返回失败，不抛错", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 500, json: async () => null })),
    );
    try {
      const out = await handleScheduled({ DB: d1() }, CEX_RESERVES_CRON);
      expect(out.ok).toBe(false);
      expect(out.error).toBeTruthy();
      expect(out.cexReserves?.ok).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("cex-reserves 的 cron：DB 缺失返回失败，不抛错", async () => {
    const out = await handleScheduled({}, CEX_RESERVES_CRON);
    expect(out.ok).toBe(false);
    expect(out.error).toBe("DB_UNAVAILABLE");
  });
});
