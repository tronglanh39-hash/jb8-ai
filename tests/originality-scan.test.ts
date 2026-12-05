/**
 * in_review 原创检测自动队列 Lane 实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：待检测对列举（只扫 in_review × 有正文译文，扣新鲜对）、扫描写
 * 入 5 行检测记录 + 运行记录、第二轮跳过新鲜对、文章更新后重测、
 * 单次上限截断与续跑、无内容篇跳过、多语言逐对检测、cron 路由鉴权
 *（无 secret 503 / 错 secret 401 / 对 secret 200）与 GET 干跑只读。
 *
 * 内存库执行：database/d1-schema.sql → database/cms/migration-001-articles.sql
 * → database/migration-030-articles-merge.sql → database/migration-038-cms-top5-feature-20261128.sql
 * → database/migration-061-seo-intel-free-20261130.sql → database/migration-071-platform-major-events-20261201.sql
 *（071 只为 evaluation_collection_runs 运行记录表；与 tests/seo-originality.test.ts
 * 的 harness 一致，另加 071）。不碰线上 D1、不部署。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";

const testEnv = vi.hoisted(() => ({ CRON_SECRET: "test-cron-secret" as string | undefined }));

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return {
    getCloudflareContext: () => ({
      env: { DB: m.makeD1(m.db), CRON_SECRET: testEnv.CRON_SECRET },
    }),
  };
});

const { db } = await import("./fake-d1");
import { makeD1 } from "./fake-d1";
import {
  findPendingPairs,
  scanInReviewOriginality,
  MAX_CHECKS_PER_RUN,
} from "@/lib/seo/originality-scan";

const d1 = () => makeD1(db);
const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);

const PAST = "2026-12-02T00:00:00.000Z";

const BODIES: Record<string, string> = {
  sol: "Solana 生态钱包上手：创建钱包后备份助记词，连接去中心化应用前确认域名，交互失败先检查网络费用是否充足。",
  btc: "比特币现货ETF持仓跟踪：资金流入放缓，机构持仓占比小幅上升，短期波动仍受宏观利率预期影响。",
  ltc: "莱特币减半周期观察：矿工收益随区块奖励调整，算力分布保持分散，长期走势仍取决于实际使用需求。",
  doge: "狗狗币社区动态：开发者会议讨论手续费优化，商户接受度缓慢提升，价格波动主要跟随大盘情绪。",
  xrp: "瑞波币跨境支付进展：银行合作试点扩大，结算速度以分钟计，合规进展仍是关键变量。",
  dot: "波卡平行链插槽拍卖观察：竞拍锁定代币两年，结束后原数返还，参与前比较各项目的奖励比例与解锁安排。",
  eth: "以太坊质押收益指南，质押年化与风险说明。钱包安全从助记词保管开始，离线抄写并分开存放，绝不截图上传云端。",
  ada: "卡尔达诺治理投票进展：国库资金分配方案进入社区投票，质押池运营商参与率小幅上升，升级路线图保持不变。",
};

let seq = 0;
async function seedArticle(
  status: "draft" | "in_review" | "published",
  locales: Record<string, string>,
  updatedAt = PAST,
): Promise<{ id: string; slug: string }> {
  seq += 1;
  const id = `scan-art-${seq}`;
  const slug = `scan-article-${seq}`;
  await d1()
    .prepare(
      "INSERT INTO cms_articles (id, slug, category, status, author, created_at, updated_at) VALUES (?, ?, 'news', ?, 'Tester', ?, ?)",
    )
    .bind(id, slug, status, updatedAt, updatedAt)
    .run();
  for (const [locale, body] of Object.entries(locales)) {
    await d1()
      .prepare(
        "INSERT INTO cms_article_translations (article_id, locale, seo_title, meta_description, h1, body_markdown, status, updated_at) VALUES (?, ?, 't', 'd', 'h', ?, 'draft', ?)",
      )
      .bind(id, locale, body, updatedAt)
      .run();
  }
  return { id, slug };
}

async function checkRowCount(articleId: string, locale?: string): Promise<number> {
  const row = await d1()
    .prepare(
      locale
        ? "SELECT COUNT(*) AS n FROM seo_originality_checks WHERE article_id = ? AND locale = ?"
        : "SELECT COUNT(*) AS n FROM seo_originality_checks WHERE article_id = ?",
    )
    .bind(articleId, ...(locale ? [locale] : []))
    .first<{ n: number }>();
  return row?.n ?? 0;
}

async function latestRun(): Promise<{
  platform_slug: string;
  status: string;
  items_published: number;
  items_skipped: number;
  run_by: string;
} | null> {
  return d1()
    .prepare(
      "SELECT platform_slug, status, items_published, items_skipped, run_by FROM evaluation_collection_runs WHERE platform_slug = 'originality-scan' ORDER BY id DESC LIMIT 1",
    )
    .first<{
      platform_slug: string;
      status: string;
      items_published: number;
      items_skipped: number;
      run_by: string;
    }>();
}

beforeAll(async () => {
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
  db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-030-articles-merge.sql"), "utf8"));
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
});

describe("findPendingPairs", () => {
  it("只列 in_review × 有正文译文，published/draft/空正文不入队", async () => {
    const target = await seedArticle("in_review", { "zh-CN": BODIES.sol });
    await seedArticle("published", { "zh-CN": BODIES.btc });
    await seedArticle("draft", { "zh-CN": BODIES.ltc });
    await seedArticle("in_review", { "zh-CN": "" });
    const pairs = await findPendingPairs(d1());
    expect(pairs).toContainEqual({ article_id: target.id, slug: target.slug, locale: "zh-CN" });
    expect(pairs.some((p) => p.slug.includes("scan-article-2"))).toBe(false);
    expect(pairs.some((p) => p.slug.includes("scan-article-3"))).toBe(false);
    expect(pairs.some((p) => p.slug.includes("scan-article-4"))).toBe(false);
    // 本用例收尾：把目标篇跑完，避免残留待检测对干扰后续用例。
    const res = await scanInReviewOriginality(d1());
    expect(res.checked.some((c) => c.article_id === target.id)).toBe(true);
  });

  it("多语言文章逐对列举（zh-CN + en 各一对）", async () => {
    const target = await seedArticle("in_review", {
      "zh-CN": BODIES.doge,
      en: "Dogecoin community update: developers discuss fee optimization, merchant adoption rises slowly, and price moves mostly with market sentiment.",
    });
    const pairs = await findPendingPairs(d1());
    const mine = pairs.filter((p) => p.article_id === target.id);
    expect(mine.map((p) => p.locale).sort()).toEqual(["en", "zh-CN"]);
    const res = await scanInReviewOriginality(d1());
    expect(res.checked.filter((c) => c.article_id === target.id).map((c) => c.locale).sort()).toEqual([
      "en",
      "zh-CN",
    ]);
  });
});

describe("scanInReviewOriginality", () => {
  it("扫描写 5 行检测记录 + 运行记录，读回核实", async () => {
    const target = await seedArticle("in_review", { "zh-CN": BODIES.xrp });
    const res = await scanInReviewOriginality(d1());
    expect(res.articles_found).toBeGreaterThanOrEqual(1);
    const mine = res.checked.filter((c) => c.article_id === target.id);
    expect(mine).toHaveLength(1);
    expect(mine[0].locale).toBe("zh-CN");
    expect(typeof mine[0].overall_risk).toBe("string");
    // 写后读回：每对 5 行（competitor_text/self_duplication/structure/source/image）。
    expect(await checkRowCount(target.id, "zh-CN")).toBe(5);
    const types = await d1()
      .prepare("SELECT check_type FROM seo_originality_checks WHERE article_id = ? AND locale = 'zh-CN'")
      .bind(target.id)
      .all<{ check_type: string }>();
    expect(types.results.map((r) => r.check_type).sort()).toEqual([
      "competitor_text",
      "image",
      "self_duplication",
      "source",
      "structure",
    ]);
    const run = await latestRun();
    expect(run?.platform_slug).toBe("originality-scan");
    expect(run?.status).toBe("success");
    expect(run?.run_by).toBe("agent-cron");
    expect(run?.items_published).toBe(res.checked.length);
  });

  it("第二轮跳过新鲜对，不写新行", async () => {
    const target = await seedArticle("in_review", { "zh-CN": BODIES.dot });
    const first = await scanInReviewOriginality(d1());
    expect(first.checked.some((c) => c.article_id === target.id)).toBe(true);
    const rowsAfterFirst = await checkRowCount(target.id, "zh-CN");
    const second = await scanInReviewOriginality(d1());
    expect(second.checked.some((c) => c.article_id === target.id)).toBe(false);
    expect(second.skipped.some((s) => s.article_id === target.id && s.reason === "已有新检测")).toBe(true);
    expect(await checkRowCount(target.id, "zh-CN")).toBe(rowsAfterFirst);
  });

  it("文章更新后重测（updated_at 晚于 checked_at 即 stale）", async () => {
    const target = await seedArticle("in_review", { "zh-CN": BODIES.eth });
    const first = await scanInReviewOriginality(d1());
    expect(first.checked.some((c) => c.article_id === target.id)).toBe(true);
    // 2026-12-05 修：原固定 FUTURE=2026-12-02T23:00 已随时间推移早于真实
    // checked_at（检测写 nowIso()），“更新晚于检测”的前提不再成立，属用例
    // 日期腐烂、非 stale 逻辑错。改为读首轮实际 checked_at 再 +1h，保证
    // 更新时刻恒晚于检测时刻。
    const firstChecked = await d1()
      .prepare(
        "SELECT checked_at FROM seo_originality_checks WHERE article_id = ? AND locale = 'zh-CN' AND check_type = 'competitor_text' ORDER BY checked_at DESC LIMIT 1",
      )
      .bind(target.id)
      .first<{ checked_at: string }>();
    const updatedAfterCheck = new Date(
      Date.parse(firstChecked?.checked_at ?? "") + 3600_000,
    ).toISOString();
    await d1()
      .prepare("UPDATE cms_articles SET updated_at = ? WHERE id = ?")
      .bind(updatedAfterCheck, target.id)
      .run();
    const second = await scanInReviewOriginality(d1());
    expect(second.checked.some((c) => c.article_id === target.id)).toBe(true);
    expect(await checkRowCount(target.id, "zh-CN")).toBe(10);
    // 收尾：把 updated_at 恢复为过去时间，避免这篇永久 stale、干扰后续用例。
    await d1()
      .prepare("UPDATE cms_articles SET updated_at = ? WHERE id = ?")
      .bind(PAST, target.id)
      .run();
  });

  it("无内容篇跳过、不写行，理由为无可检测的译文", async () => {
    const target = await seedArticle("in_review", { "zh-CN": "   " });
    const res = await scanInReviewOriginality(d1());
    expect(res.checked.some((c) => c.article_id === target.id)).toBe(false);
    expect(
      res.skipped.some((s) => s.article_id === target.id && s.reason === "无可检测的译文"),
    ).toBe(true);
    expect(await checkRowCount(target.id)).toBe(0);
  });

  it("单次上限截断：7 对待检测只跑 5 对，下一轮续跑剩余", async () => {
    const keys = ["sol", "btc", "ltc", "doge", "xrp", "dot", "eth"] as const;
    const targets = [];
    for (const k of keys) {
      targets.push(await seedArticle("in_review", { "zh-CN": BODIES[k] }));
    }
    const first = await scanInReviewOriginality(d1());
    expect(first.pairs_pending).toBe(7);
    expect(first.checked).toHaveLength(MAX_CHECKS_PER_RUN);
    expect(first.capped).toBe(true);
    const second = await scanInReviewOriginality(d1());
    expect(second.checked).toHaveLength(2);
    expect(second.capped).toBe(false);
    for (const t of targets) {
      expect(await checkRowCount(t.id, "zh-CN")).toBe(5);
    }
    expect(MAX_CHECKS_PER_RUN).toBe(5);
  });
});

describe("cron 路由鉴权与干跑", () => {
  it("POST 无 Authorization → 401；错 secret → 401", async () => {
    const route = await import("@/app/api/cron/originality-scan/route");
    const noAuth = await route.POST(req("/api/cron/originality-scan", { method: "POST" }));
    expect(noAuth.status).toBe(401);
    const wrong = await route.POST(
      req("/api/cron/originality-scan", {
        method: "POST",
        headers: { Authorization: "Bearer wrong-secret" },
      }),
    );
    expect(wrong.status).toBe(401);
  });

  it("POST 无 CRON_SECRET → 503 fail closed", async () => {
    const route = await import("@/app/api/cron/originality-scan/route");
    const saved = testEnv.CRON_SECRET;
    testEnv.CRON_SECRET = undefined;
    try {
      const res = await route.POST(
        req("/api/cron/originality-scan", {
          method: "POST",
          headers: { Authorization: "Bearer test-cron-secret" },
        }),
      );
      expect(res.status).toBe(503);
      const body = (await res.json()) as { error?: { code?: string } };
      expect(body.error?.code).toBe("CRON_NOT_CONFIGURED");
    } finally {
      testEnv.CRON_SECRET = saved;
    }
  });

  it("GET 干跑：列出待检测对、不写库", async () => {
    const route = await import("@/app/api/cron/originality-scan/route");
    const target = await seedArticle("in_review", { "zh-CN": BODIES.ada });
    const before = await checkRowCount(target.id);
    const res = await route.GET(
      req("/api/cron/originality-scan", {
        headers: { Authorization: "Bearer test-cron-secret" },
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      data: { pairs: Array<{ article_id: string }>; pairs_pending: number; dry_run: boolean };
    };
    expect(body.ok).toBe(true);
    expect(body.data.dry_run).toBe(true);
    expect(body.data.pairs.some((p) => p.article_id === target.id)).toBe(true);
    expect(await checkRowCount(target.id)).toBe(before);
    // 收尾：把本用例的待检测对跑完，不留残留。
    await scanInReviewOriginality(d1());
  });

  it("POST 对 secret → 200，跑一轮并返回汇总", async () => {
    const route = await import("@/app/api/cron/originality-scan/route");
    const target = await seedArticle("in_review", { "zh-CN": BODIES.sol });
    const res = await route.POST(
      req("/api/cron/originality-scan", {
        method: "POST",
        headers: { Authorization: "Bearer test-cron-secret" },
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      data: { checked: Array<{ article_id: string }>; run_recorded: boolean };
    };
    expect(body.ok).toBe(true);
    expect(body.data.checked.some((c) => c.article_id === target.id)).toBe(true);
    expect(body.data.run_recorded).toBe(true);
    expect(await checkRowCount(target.id, "zh-CN")).toBe(5);
  });
});
