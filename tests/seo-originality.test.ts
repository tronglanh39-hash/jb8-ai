/**
 * SEO 原创检测 Lane D 实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖 spec §8.7（抄袭/轻微改写/拼接/机翻冒充样本高风险拦截；自有重复
 * 命中；details_json 只含截断片段与 URL；阈值“初值待校准”标注）与 §8.8
 * （单篇发布拦截、publish-due 跳过、medium 复核放行、batch 拦截）+ 后台页 import smoke。
 *
 * 内存库执行：database/d1-schema.sql → database/cms/migration-001-articles.sql
 * → database/migration-030-articles-merge.sql → database/migration-038-cms-top5-feature-20261128.sql
 * → database/migration-061-seo-intel-free-20261130.sql。
 * 注：030/038 不在任务原文清单里，但既有文章路由（selectArticleById / 翻译 PUT）
 * 依赖 030 的 deleted_at 列与 038 的回退查询——与 tests/cms-articles.test.ts
 * 的 harness 一致，否则被测的发布拦截路由本身无法在测试库上跑通。
 * 不碰线上 D1、不部署。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

vi.mock("next/headers", async () => {
  const m = await import("./fake-d1");
  return {
    cookies: async () => ({
      get: (name: string) => {
        const v = m.cookieJar.get(name);
        return v === undefined ? undefined : { value: v };
      },
      set: (name: string, value: string) => {
        m.cookieJar.set(name, value);
      },
    }),
  };
});

const { db, cookieJar } = await import("./fake-d1");
import { makeD1 } from "./fake-d1";

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown> & { items?: Array<Record<string, unknown>>; total?: number };
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

const d1 = () => makeD1(db);

/** 竞品语料：提款指南（中文）。 */
const COMPETITOR_WD = {
  url: "https://example-competitor.test/withdrawal-guide",
  title: "加密赌场提款指南",
  description: "提款到账时间与手续费说明",
  headings_json: JSON.stringify(["提款多久到账", "手续费说明"]),
  topics_json: JSON.stringify(["提款", "手续费"]),
};
/** 竞品语料：以太坊质押（中文，中风险样本对照）。 */
const COMPETITOR_STAKING = {
  url: "https://example-competitor.test/eth-staking-guide",
  title: "以太坊质押收益指南",
  description: "质押年化收益与风险说明",
  headings_json: JSON.stringify(["如何开始质押", "收益如何计算"]),
  topics_json: JSON.stringify(["质押", "年化收益"]),
};
/** 竞品语料：提款指南（英文，机翻冒充样本对照）。 */
const COMPETITOR_EN = {
  url: "https://example-competitor.test/en/withdrawal-guide",
  title: "Crypto Casino Withdrawal Guide",
  description: "Withdrawal times and fees explained",
  headings_json: JSON.stringify(["How long do withdrawals take", "Fee details"]),
  topics_json: JSON.stringify(["withdrawal", "fees"]),
};

const BODY_Plagiarism =
  "加密赌场提款指南。提款到账时间与手续费说明：提款多久到账，一般需要等待审核。手续费说明请以官方网站为准。";
const BODY_PARAPHRASE =
  "加密赌场提款指南：提款到账时间与手续费说明。提款多久到账，一般要等待审核完成。手续费说明请以官方网站为准。";
const BODY_SPLICE =
  "加密赌场提款指南。提款到账时间与手续费说明：提款多久到账，一般需要等待审核。手续费说明请以官方网站为准。以太坊质押收益指南。质押年化收益与风险说明：如何开始质押，收益如何计算。";
const BODY_MT =
  "Crypto Casino Withdrawal Guide. Withdrawal times and fees explained: how long do withdrawals take? Fee details are available on the official website.";
/** 中风险样本：只搬运一句竞品标题/描述，其余为原创内容（校准后分数约 0.23）。 */
const BODY_MEDIUM =
  "以太坊质押收益指南，质押年化与风险说明。钱包安全从助记词保管开始，离线抄写并分开存放，绝不截图上传云端。转账前核对收款地址首尾字符，大额先小额试转。授权合约前阅读权限范围，不定期清理闲置授权。行情波动时避免追涨杀跌，分批建仓并设置止损。关注项目官方公告与审计报告，警惕高收益承诺。冷钱包适合长期存放大额资产，热钱包只留日常额度。交易所提币先核对网络类型，选错链可能丢币。参与空投先验证官方渠道，陌生链接不要点。新项目上线先看代币分配与解锁节奏，避免接盘。";
const BODY_SELF_SOURCE =
  "BC.GAME 平台奖励体系解析：返水比例按等级浮动，任务奖励每周刷新，贵宾权益包含专属客服与定制活动。参与前请阅读官方规则，奖励到账以平台页面显示为准。";
const BODY_SELF_DUP =
  "BC.GAME 平台奖励体系解析：返水比例按等级浮动，任务奖励每周刷新，贵宾权益包含专属客服与定制活动。参与前请先阅读官方规则，奖励到账以平台页面显示为准。";
const BODY_LOW_SOL =
  "Solana 生态钱包上手：创建钱包后备份助记词，连接去中心化应用前确认域名，交互失败先检查网络费用是否充足。";
const BODY_LOW_BTC =
  "比特币现货ETF持仓跟踪：资金流入放缓，机构持仓占比小幅上升，短期波动仍受宏观利率预期影响。";
const BODY_LOW_LTC =
  "莱特币减半周期观察：矿工收益随区块奖励调整，算力分布保持分散，长期走势仍取决于实际使用需求。";
const BODY_LOW_DOGE =
  "狗狗币社区动态：开发者会议讨论手续费优化，商户接受度缓慢提升，价格波动主要跟随大盘情绪。";
const BODY_LOW_XRP =
  "瑞波币跨境支付进展：银行合作试点扩大，结算速度以分钟计，合规进展仍是关键变量。";
/** 审核路由用例专用低风险样本：全新话题，与此前已发布译文无重叠（避免自有重复误判）。 */
const BODY_LOW_DOT =
  "波卡平行链插槽拍卖观察：竞拍锁定代币两年，结束后原数返还，参与前比较各项目的奖励比例与解锁安排。";
/** 审核路由用例专用中风险样本：与 BODY_MEDIUM 同款竞品首句，其余为矿机托管原创内容。
 * 实测：竞品相似度 0.216（medium 带 0.15–0.25）、与已发布译文最高相似度 0.192（low），
 * 整体 medium。勿改首句与正文（字符级分词，换词会改变分数）。 */
const BODY_MEDIUM2 =
  "以太坊质押收益指南，质押年化与风险说明。比特币矿机托管考察：先看矿场电价与上架费，算清回本周期再签合同。实地查看散热与噪音处理，夏天高温容易降频。问清断电赔付条款，停电天数要写进合同。对比多家托管商的运维响应速度，半夜宕机有人处理才行。矿机残值随币价波动，入手前算好最坏情况。不要轻信包回本的宣传，收益跟着币价走。定期查看矿池算力曲线，异常掉线及时排查。托管合同要写明电费结算方式，按月还是按度。";

const fixtures: Record<string, string> = {};
let adminUserId = "";

async function insertCompetitor(
  id: string,
  c: { url: string; title: string; description: string; headings_json: string; topics_json: string },
  fetchedAt: string,
) {
  await d1()
    .prepare(
      "INSERT INTO seo_competitor_articles (id, domain_id, url, title, description, headings_json, topics_json, first_seen_keyword, fetched_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(id, "dom-test", c.url, c.title, c.description, c.headings_json, c.topics_json, "", fetchedAt, fetchedAt, fetchedAt)
    .run();
}

async function createArticle(slug: string, scheduledAt?: string) {
  const route = await import("@/app/api/admin/cms-articles/route");
  // 用评测类（仍走人工审核）：本文件测的是原创检测关本身，流程为
  // 提交审核 → 跑检测 → 发布/拦截；常规类（news）提交时已同步自动批准
  // （分级审核，2026-12-05），未检测就提交会被退回 draft，走不通本
  // 文件的流程，故不用 news。分类本身不是本文件的断言对象。
  const body: Record<string, unknown> = { slug, category: "casino-review", author: "Tester" };
  if (scheduledAt) body.scheduled_at = scheduledAt;
  const created = await call(route.POST(json(body)));
  expect(created.status).toBe(201);
  return String((created.body.data as Record<string, unknown>).id);
}

async function putPublishedTranslation(articleId: string, bodyMarkdown: string, locale = "zh-CN") {
  const translations = await import("@/app/api/admin/cms-articles/[id]/translations/route");
  const res = await call(
    translations.PUT(
      json({
        locale,
        seo_title: "测试文章标题",
        meta_description: "测试文章描述，用于原创检测。",
        h1: "测试文章标题",
        body_markdown: bodyMarkdown,
        keywords: ["测试"],
        longtail: ["测试长尾词"],
        search_intent: "测试意图。",
        faq: [{ q: "测试问题？", a: "测试回答。" }],
        internal_links: [{ text: "测试内链", url: "/zh-CN/platform/bc-game" }],
        external_sources: [{ title: "测试来源", url: "https://example.test/" }],
        status: "published",
      }),
      ctx({ id: articleId }),
    ),
  );
  expect(res.status).toBe(200);
}

async function toInReview(articleId: string) {
  const detail = await import("@/app/api/admin/cms-articles/[id]/route");
  const res = await call(detail.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id: articleId })));
  expect(res.status).toBe(200);
}

async function runDetection(articleId: string, locale = "zh-CN") {
  const route = await import("@/app/api/admin/seo/originality/run/route");
  const res = await call(route.POST(json({ article_id: articleId, locale })));
  expect(res.status).toBe(200);
  return res.body.data as {
    article_id: string;
    locale: string;
    overall_risk: string;
    items: Array<{ check_type: string; score: number; risk_level: string; details: Record<string, unknown> }>;
    checked_at: string;
  };
}

async function articleStatus(articleId: string): Promise<string> {
  const detail = await import("@/app/api/admin/cms-articles/[id]/route");
  const res = await call(detail.GET(req(""), ctx({ id: articleId })));
  expect(res.status).toBe(200);
  return String((res.body.data as Record<string, unknown>).status);
}

async function publishPatch(articleId: string) {
  const detail = await import("@/app/api/admin/cms-articles/[id]/route");
  return call(detail.PATCH(json({ status: "published" }, "PATCH"), ctx({ id: articleId })));
}

describe("原创检测纯函数", () => {
  it("shingleJaccard：相同文本为 1，无交集为 0", async () => {
    const m = await import("@/lib/seo/originality");
    expect(m.shingleJaccard("加密赌场提款指南", "加密赌场提款指南")).toBeCloseTo(1, 6);
    expect(m.shingleJaccard("加密赌场提款指南", "以太坊质押收益完全不同内容")).toBeLessThan(0.1);
    expect(m.shingleJaccard("", "有内容")).toBe(0);
  });

  it("tfidfCosine：相同文本约 1，无交集为 0", async () => {
    const m = await import("@/lib/seo/originality");
    expect(m.tfidfCosine("加密赌场提款指南", "加密赌场提款指南")).toBeCloseTo(1, 6);
    expect(m.tfidfCosine("加密赌场提款指南", "以太坊质押收益完全不同内容")).toBe(0);
    expect(m.tfidfCosine("", "有内容")).toBe(0);
  });

  it("buildCompetitorCorpus：拼接标题/描述/ headings/topics，不含正文", async () => {
    const m = await import("@/lib/seo/originality");
    const corpus = m.buildCompetitorCorpus(COMPETITOR_WD);
    expect(corpus).toContain("加密赌场提款指南");
    expect(corpus).toContain("提款到账时间与手续费说明");
    expect(corpus).toContain("提款多久到账");
    expect(corpus).toContain("手续费");
    expect(m.buildCompetitorCorpus({ ...COMPETITOR_WD, headings_json: "not-json" })).toContain("加密赌场提款指南");
  });

  it("分词剔除停用词：的/了/是等虚词不计入相似度", async () => {
    const m = await import("@/lib/seo/originality");
    expect(m.tokenize("这是的了一个")).not.toContain("的");
    expect(m.tokenize("这是的了一个")).not.toContain("了");
  });
});

describe("原创检测 API（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-030-articles-merge.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-038-cms-top5-feature-20261128.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-061-seo-intel-free-20261130.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "orig@test.local", display_name: "Orig Test", password: "Test1234" })));
    expect(r.status).toBe(201);
    adminUserId = String((r.body.data as { user: { id: string } }).user.id);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "orig@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
    await insertCompetitor("comp-wd", COMPETITOR_WD, "2026-11-30T10:00:00Z");
    await insertCompetitor("comp-staking", COMPETITOR_STAKING, "2026-11-30T10:01:00Z");
    await insertCompetitor("comp-en", COMPETITOR_EN, "2026-11-30T10:02:00Z");
  });

  it("未登录时检测接口拒绝（401），登录后可调", async () => {
    const route = await import("@/app/api/admin/seo/originality/run/route");
    cookieJar.clear();
    const denied = await call(route.POST(json({ article_id: "x", locale: "zh-CN" })));
    expect(denied.status).toBe(401);
    const login = await import("@/app/api/admin/auth/login/route");
    await call(login.POST(json({ email: "orig@test.local", password: "Test1234" })));
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("§8.7 抄袭样本：逐句搬运竞品语料须为高风险", async () => {
    const id = await createArticle("orig-plagiarism");
    fixtures.plagiarism = id;
    await putPublishedTranslation(id, BODY_Plagiarism);
    await toInReview(id);
    const report = await runDetection(id);
    expect(report.overall_risk).toBe("high");
    const item1 = report.items.find((i) => i.check_type === "competitor_text");
    expect(item1).toBeDefined();
    expect(item1!.score).toBeGreaterThan(0.25);
    expect(item1!.risk_level).toBe("high");
    expect(String(item1!.details.threshold_note ?? "")).toContain("初值待校准");
    // 第 3–5 项为二期占位
    for (const t of ["structure", "source", "image"] as const) {
      const item = report.items.find((i) => i.check_type === t);
      expect(item?.score).toBe(0);
      expect(item?.risk_level).toBe("low");
      expect(String(item?.details.note ?? "")).toContain("二期实现");
    }
    expect(report.items).toHaveLength(5);
  });

  it("§8.7 轻微改写样本：同义词/语序微调仍须高风险", async () => {
    const id = await createArticle("orig-paraphrase");
    await putPublishedTranslation(id, BODY_PARAPHRASE);
    await toInReview(id);
    const report = await runDetection(id);
    expect(report.overall_risk).toBe("high");
    expect(report.items.find((i) => i.check_type === "competitor_text")!.score).toBeGreaterThan(0.25);
  });

  it("§8.7 拼接样本：两篇竞品语料拼接仍须高风险", async () => {
    const id = await createArticle("orig-splice");
    fixtures.splice = id;
    await putPublishedTranslation(id, BODY_SPLICE);
    await toInReview(id);
    const report = await runDetection(id);
    expect(report.overall_risk).toBe("high");
    expect(report.items.find((i) => i.check_type === "competitor_text")!.score).toBeGreaterThan(0.25);
  });

  it("§8.7 机翻冒充样本：英文竞品逐句搬运须高风险", async () => {
    const id = await createArticle("orig-mt");
    await putPublishedTranslation(id, BODY_MT, "en");
    await toInReview(id);
    const report = await runDetection(id, "en");
    expect(report.overall_risk).toBe("high");
    expect(report.items.find((i) => i.check_type === "competitor_text")!.score).toBeGreaterThan(0.25);
  });

  it("§8.7 自有重复样本：与站内已发布文章近乎相同须命中（第 2 项高风险）", async () => {
    // 源文章 P1：直接置为已发布（夹具，不走发布拦截）。
    const p1 = await createArticle("orig-self-source");
    await putPublishedTranslation(p1, BODY_SELF_SOURCE);
    await d1().prepare("UPDATE cms_articles SET status = 'published' WHERE id = ?").bind(p1).run();
    expect(await articleStatus(p1)).toBe("published");
    const p2 = await createArticle("orig-self-dup");
    await putPublishedTranslation(p2, BODY_SELF_DUP);
    await toInReview(p2);
    const report = await runDetection(p2);
    expect(report.overall_risk).toBe("high");
    const item2 = report.items.find((i) => i.check_type === "self_duplication");
    expect(item2).toBeDefined();
    expect(item2!.score).toBeGreaterThan(0.3);
    expect(item2!.risk_level).toBe("high");
    expect(String(item2!.details.threshold_note ?? "")).toContain("初值待校准");
  });

  it("§8.7 details_json 只含截断片段与 URL（每片段 ≤120 字），阈值标注存在", async () => {
    const id = fixtures.splice;
    const { results } = await d1()
      .prepare("SELECT details_json FROM seo_originality_checks WHERE article_id = ?")
      .bind(id)
      .all<{ details_json: string }>();
    expect(results.length).toBe(5);
    for (const row of results) {
      const details = JSON.parse(row.details_json) as Record<string, unknown>;
      expect(String(details.threshold_note ?? "")).toContain("初值待校准");
      expect(details).not.toHaveProperty("body_markdown");
      const snippets: string[] = [];
      const best = details.best_match as { snippet?: string } | null;
      if (best?.snippet) snippets.push(best.snippet);
      const matches = details.matches as Array<{ snippet?: string }> | undefined;
      for (const m of matches ?? []) if (m.snippet) snippets.push(m.snippet);
      for (const s of snippets) expect(Array.from(s).length).toBeLessThanOrEqual(120);
      // 不含整篇正文：details 文本里不得出现拼接样本的完整长句
      expect(row.details_json).not.toContain("手续费说明请以官方网站为准。以太坊质押收益指南");
    }
    // 低风险文章的第 1 项行 passed=1（总体通过标记记在第 1 项行）
    const lowId = await createArticle("orig-low-passed-flag");
    await putPublishedTranslation(lowId, BODY_LOW_SOL);
    await toInReview(lowId);
    const report = await runDetection(lowId);
    expect(report.overall_risk).toBe("low");
    const row = await d1()
      .prepare("SELECT passed FROM seo_originality_checks WHERE article_id = ? AND check_type = 'competitor_text'")
      .bind(lowId)
      .first<{ passed: number }>();
    expect(row?.passed).toBe(1);
  });

  it("§8.7 无译文：返回 block 且不写检测行", async () => {
    const id = await createArticle("orig-no-translation");
    await toInReview(id);
    const route = await import("@/app/api/admin/seo/originality/run/route");
    const res = await call(route.POST(json({ article_id: id, locale: "zh-CN" })));
    expect(res.status).toBe(200);
    expect((res.body.data as { overall_risk: string }).overall_risk).toBe("block");
    expect((res.body.data as { reason?: string }).reason).toBe("无可检测的译文");
    const count = await d1()
      .prepare("SELECT COUNT(*) AS n FROM seo_originality_checks WHERE article_id = ?")
      .bind(id)
      .first<{ n: number }>();
    expect(count?.n).toBe(0);
  });

  it("§8.8 低风险文章单篇发布放行", async () => {
    const id = await createArticle("orig-low-publish");
    await putPublishedTranslation(id, BODY_LOW_SOL);
    await toInReview(id);
    const report = await runDetection(id);
    expect(report.overall_risk).toBe("low");
    const res = await publishPatch(id);
    expect(res.status).toBe(200);
    expect(await articleStatus(id)).toBe("published");
  });

  it("§8.8 高风险文章单篇发布被拒绝并返回明确原因、文章回 draft", async () => {
    const id = await createArticle("orig-high-publish");
    await putPublishedTranslation(id, BODY_Plagiarism);
    await toInReview(id);
    const report = await runDetection(id);
    expect(report.overall_risk).toBe("high");
    const res = await publishPatch(id);
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.error?.message ?? "").toContain("high/block");
    expect(await articleStatus(id)).toBe("draft");
  });

  it("§8.8 检测后文章有更新：发布须重新检测", async () => {
    const id = await createArticle("orig-stale");
    await putPublishedTranslation(id, BODY_LOW_DOGE);
    await toInReview(id);
    const report = await runDetection(id);
    expect(report.overall_risk).toBe("low");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const edited = await call(detail.PATCH(json({ author: "Someone Else" }, "PATCH"), ctx({ id })));
    expect(edited.status).toBe(200);
    const res = await publishPatch(id);
    expect(res.status).toBe(400);
    expect(res.body.error?.message ?? "").toContain("重新检测");
    expect(await articleStatus(id)).toBe("draft");
  });

  it("§8.8 未检测文章单篇发布被拒绝（尚未完成原创检测）", async () => {
    const id = await createArticle("orig-no-check");
    await putPublishedTranslation(id, BODY_LOW_XRP);
    await toInReview(id);
    const res = await publishPatch(id);
    expect(res.status).toBe(400);
    expect(res.body.error?.message ?? "").toContain("尚未完成原创检测");
    expect(await articleStatus(id)).toBe("draft");
  });

  it("§8.8 medium：无复核记录时拒绝；人工复核通过后放行", async () => {
    const id = await createArticle("orig-medium");
    await putPublishedTranslation(id, BODY_MEDIUM);
    await toInReview(id);
    const report = await runDetection(id);
    expect(report.overall_risk).toBe("medium");
    const item1 = report.items.find((i) => i.check_type === "competitor_text")!;
    expect(item1.score).toBeGreaterThanOrEqual(0.15);
    expect(item1.score).toBeLessThanOrEqual(0.25);
    // 无复核记录 → 拒绝，文章回 draft
    const blocked = await publishPatch(id);
    expect(blocked.status).toBe(400);
    expect(blocked.body.error?.message ?? "").toContain("人工复核");
    expect(await articleStatus(id)).toBe("draft");
    // 重新提交审核 → 重新检测（仍为 medium）→ 人工复核通过 → 放行
    await toInReview(id);
    const report2 = await runDetection(id);
    expect(report2.overall_risk).toBe("medium");
    const agg = await import("@/app/api/admin/seo/originality/[article_id]/route");
    const got = await call(agg.GET(req(""), ctx({ article_id: id })));
    expect(got.status).toBe(200);
    const latest = (got.body.data as { latest: Record<string, { items: Array<{ id: string; check_type: string }> }> }).latest["zh-CN"];
    const checkId = latest.items.find((i) => i.check_type === "competitor_text")!.id;
    const review = await import("@/app/api/admin/seo/originality/[article_id]/review/route");
    const approved = await call(review.POST(json({ verdict: "approved", comment: "人工复核：引用部分已改写，通过" }), ctx({ article_id: checkId })));
    expect(approved.status).toBe(200);
    const allowed = await publishPatch(id);
    expect(allowed.status).toBe(200);
    expect(await articleStatus(id)).toBe("published");
  });

  it("§8.8 publish-due：跳过未通过文章并记入 skipped，通过的照常发布", async () => {
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const past = new Date(Date.now() - 60 * 1000).toISOString();
    // 高风险排期文章
    const bad = await createArticle("orig-due-bad", future);
    await putPublishedTranslation(bad, BODY_Plagiarism);
    await toInReview(bad);
    const reviewRoute = await import("@/app/api/admin/cms-articles/[id]/review/route");
    const approvedBad = await call(reviewRoute.POST(json({ verdict: "approved", comment: "排期通过" }), ctx({ id: bad })));
    expect((approvedBad.body.data as Record<string, unknown>).status).toBe("scheduled");
    const badReport = await runDetection(bad);
    expect(badReport.overall_risk).toBe("high");
    // 低风险排期文章（对照组）
    const good = await createArticle("orig-due-good", future);
    await putPublishedTranslation(good, BODY_LOW_LTC);
    await toInReview(good);
    const approvedGood = await call(reviewRoute.POST(json({ verdict: "approved", comment: "排期通过" }), ctx({ id: good })));
    expect((approvedGood.body.data as Record<string, unknown>).status).toBe("scheduled");
    const goodReport = await runDetection(good);
    expect(goodReport.overall_risk).toBe("low");
    // 把排期改到过去（只改 scheduled_at，不动 updated_at，避免触发“检测后更新”）
    await d1().prepare("UPDATE cms_articles SET scheduled_at = ? WHERE id = ?").bind(past, bad).run();
    await d1().prepare("UPDATE cms_articles SET scheduled_at = ? WHERE id = ?").bind(past, good).run();
    const due = await import("@/app/api/admin/cms-articles/publish-due/route");
    const res = await call(due.POST(req("")));
    expect(res.status).toBe(200);
    const data = res.body.data as { published: Array<{ slug: string }>; skipped: Array<{ slug: string; reason: string }> };
    expect(data.published.map((p) => p.slug)).toContain("orig-due-good");
    const skippedBad = data.skipped.find((s) => s.slug === "orig-due-bad");
    expect(skippedBad).toBeDefined();
    expect(skippedBad!.reason).toContain("high/block");
    expect(await articleStatus(bad)).toBe("scheduled");
    expect(await articleStatus(good)).toBe("published");
  });

  it("§8.8 batch publish 同样拦截：高风险回 draft，低风险放行", async () => {
    const bad = await createArticle("orig-batch-bad");
    await putPublishedTranslation(bad, BODY_Plagiarism);
    await toInReview(bad);
    const badReport = await runDetection(bad);
    expect(badReport.overall_risk).toBe("high");
    const good = await createArticle("orig-batch-good");
    await putPublishedTranslation(good, BODY_LOW_BTC);
    await toInReview(good);
    const goodReport = await runDetection(good);
    expect(goodReport.overall_risk).toBe("low");
    const batch = await import("@/app/api/admin/cms-articles/batch/route");
    const res = await call(batch.POST(json({ ids: [bad, good], action: "publish" })));
    expect(res.status).toBe(200);
    const data = res.body.data as { succeeded: number; failed: number; results: Array<{ id: string; ok: boolean; error?: string }> };
    expect(data.succeeded).toBe(1);
    expect(data.failed).toBe(1);
    const badResult = data.results.find((r) => r.id === bad)!;
    expect(badResult.ok).toBe(false);
    expect(badResult.error ?? "").toContain("high/block");
    expect(await articleStatus(bad)).toBe("draft");
    expect(await articleStatus(good)).toBe("published");
  });

  it("审核路由原创关：低风险立即发布过关（in_review → published）", async () => {
    const id = await createArticle("orig-review-low");
    await putPublishedTranslation(id, BODY_LOW_DOT);
    await toInReview(id);
    const report = await runDetection(id);
    expect(report.overall_risk).toBe("low");
    const reviewRoute = await import("@/app/api/admin/cms-articles/[id]/review/route");
    const res = await call(reviewRoute.POST(json({ verdict: "approved", comment: "审核通过" }), ctx({ id })));
    expect(res.status).toBe(200);
    expect((res.body.data as Record<string, unknown>).status).toBe("published");
    expect(await articleStatus(id)).toBe("published");
  });

  it("审核路由原创关：高风险排期分支不走立即发布关，到期后 publish-due 被拦", async () => {
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const past = new Date(Date.now() - 60 * 1000).toISOString();
    const id = await createArticle("orig-review-scheduled", future);
    await putPublishedTranslation(id, BODY_Plagiarism);
    await toInReview(id);
    const reviewRoute = await import("@/app/api/admin/cms-articles/[id]/review/route");
    // 排期分支不挂原创关：审核通过只进 scheduled，不回 draft、不发布。
    // 检测在批准之后跑（与 §8.8 publish-due 用例同款顺序：审核写入的 updated_at
    // 若晚于 checked_at，publish-due 的关会报“检测后更新”）。
    const approved = await call(reviewRoute.POST(json({ verdict: "approved", comment: "排期通过" }), ctx({ id })));
    expect(approved.status).toBe(200);
    expect((approved.body.data as Record<string, unknown>).status).toBe("scheduled");
    expect(await articleStatus(id)).toBe("scheduled");
    const report = await runDetection(id);
    expect(report.overall_risk).toBe("high");
    // 到期后 publish-due 的关拦住，仍为 scheduled
    await d1().prepare("UPDATE cms_articles SET scheduled_at = ? WHERE id = ?").bind(past, id).run();
    const due = await import("@/app/api/admin/cms-articles/publish-due/route");
    const res = await call(due.POST(req("")));
    expect(res.status).toBe(200);
    const data = res.body.data as { published: Array<{ slug: string }>; skipped: Array<{ slug: string; reason: string }> };
    const skipped = data.skipped.find((s) => s.slug === "orig-review-scheduled");
    expect(skipped).toBeDefined();
    expect(skipped!.reason).toContain("high/block");
    expect(await articleStatus(id)).toBe("scheduled");
  });

  it("审核路由原创关：medium 无复核记录时拒绝，文章回 draft", async () => {
    const id = await createArticle("orig-review-medium-block");
    await putPublishedTranslation(id, BODY_MEDIUM2);
    await toInReview(id);
    const report = await runDetection(id);
    expect(report.overall_risk).toBe("medium");
    const reviewRoute = await import("@/app/api/admin/cms-articles/[id]/review/route");
    const res = await call(reviewRoute.POST(json({ verdict: "approved", comment: "审核通过" }), ctx({ id })));
    expect(res.status).toBe(400);
    expect(res.body.error?.message ?? "").toContain("人工复核");
    expect(await articleStatus(id)).toBe("draft");
  });

  it("审核路由原创关：medium 人工复核通过后放行", async () => {
    const id = await createArticle("orig-review-medium-pass");
    await putPublishedTranslation(id, BODY_MEDIUM2);
    await toInReview(id);
    const report = await runDetection(id);
    expect(report.overall_risk).toBe("medium");
    const agg = await import("@/app/api/admin/seo/originality/[article_id]/route");
    const got = await call(agg.GET(req(""), ctx({ article_id: id })));
    expect(got.status).toBe(200);
    const latest = (got.body.data as { latest: Record<string, { items: Array<{ id: string; check_type: string }> }> }).latest["zh-CN"];
    const checkId = latest.items.find((i) => i.check_type === "competitor_text")!.id;
    const origReview = await import("@/app/api/admin/seo/originality/[article_id]/review/route");
    const approved = await call(origReview.POST(json({ verdict: "approved", comment: "人工复核：引用部分已改写，通过" }), ctx({ article_id: checkId })));
    expect(approved.status).toBe(200);
    const reviewRoute = await import("@/app/api/admin/cms-articles/[id]/review/route");
    const res = await call(reviewRoute.POST(json({ verdict: "approved", comment: "审核通过" }), ctx({ id })));
    expect(res.status).toBe(200);
    expect((res.body.data as Record<string, unknown>).status).toBe("published");
    expect(await articleStatus(id)).toBe("published");
  });

  it("审核路由原创关：high 立即发布被拒绝，文章回 draft 并记 publish_blocked 审计", async () => {
    const id = await createArticle("orig-review-high");
    await putPublishedTranslation(id, BODY_Plagiarism);
    await toInReview(id);
    const report = await runDetection(id);
    expect(report.overall_risk).toBe("high");
    const reviewRoute = await import("@/app/api/admin/cms-articles/[id]/review/route");
    const res = await call(reviewRoute.POST(json({ verdict: "approved", comment: "审核通过" }), ctx({ id })));
    expect(res.status).toBe(400);
    expect(res.body.error?.message ?? "").toContain("high/block");
    expect(await articleStatus(id)).toBe("draft");
    const row = await d1()
      .prepare("SELECT action FROM audit_logs WHERE entity_id = ? AND action = 'cms_article.publish_blocked' ORDER BY created_at DESC LIMIT 1")
      .bind(id)
      .first<{ action: string }>();
    expect(row?.action).toBe("cms_article.publish_blocked");
  });

  it("人工复核路由：high 只能驳回（approved 400）；驳回无理由 400；有理由驳回 200 且 reviewer 为当前用户", async () => {
    const id = fixtures.plagiarism;
    const agg = await import("@/app/api/admin/seo/originality/[article_id]/route");
    const got = await call(agg.GET(req(""), ctx({ article_id: id })));
    expect(got.status).toBe(200);
    const data = got.body.data as {
      latest: Record<string, { items: Array<{ id: string; check_type: string }> }>;
      history: Array<{ locale: string; overall_risk: string }>;
    };
    expect(data.history).toHaveLength(1);
    expect(data.history[0].overall_risk).toBe("high");
    const checkId = data.latest["zh-CN"].items.find((i) => i.check_type === "competitor_text")!.id;
    const review = await import("@/app/api/admin/seo/originality/[article_id]/review/route");
    const approveHigh = await call(review.POST(json({ verdict: "approved", comment: "放行" }), ctx({ article_id: checkId })));
    expect(approveHigh.status).toBe(400);
    expect(approveHigh.body.error?.message ?? "").toContain("只能驳回");
    const rejectNoComment = await call(review.POST(json({ verdict: "rejected", comment: "" }), ctx({ article_id: checkId })));
    expect(rejectNoComment.status).toBe(400);
    const rejected = await call(review.POST(json({ verdict: "rejected", comment: "抄袭竞品提款指南，须重写" }), ctx({ article_id: checkId })));
    expect(rejected.status).toBe(200);
    const row = await d1()
      .prepare("SELECT reviewer, verdict FROM cms_article_reviews WHERE article_id = ? ORDER BY created_at DESC LIMIT 1")
      .bind(id)
      .first<{ reviewer: string; verdict: string }>();
    expect(row?.verdict).toBe("rejected");
    expect(row?.reviewer).toBe(adminUserId);
  });

  it("发布拦截关：seo_originality_checks 表不存在时拒绝放行（须先应用 migration-061）", async () => {
    const fresh = new DatabaseSync(":memory:");
    fresh.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));
    fresh.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
    const { checkPublishGate } = await import("@/lib/seo/originality");
    const gate = await checkPublishGate(makeD1(fresh), "any-article", "zh-CN");
    expect(gate.allowed).toBe(false);
    expect(gate.reason ?? "").toContain("migration-061");
  });

  it("后台页 import smoke：默认导出为函数", async () => {
    const page = await import("@/app/admin/seo/originality/page");
    expect(typeof page.default).toBe("function");
  });
});
