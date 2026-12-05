/**
 * 文章系统决策包 Lane A 实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：第 2 项 publish-due 抽 lib + worker-scheduled 每 30 分钟触发器直调；
 * 第 5 项分级审核——常规类提交即自动批准（即时/排期/门禁不通过三路）、
 * 10% 确定性抽查、法律页审核人非作者本人校验；第 4 项节奏（审核通过
 * 即实时发、排期保留单篇可选）由即时/排期两路共同覆盖。
 * 建库与登录口径与 tests/cms-articles.test.ts 同款；不碰线上 D1、不部署。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";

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

/** 发布前置条件：跑一次原创检测并断言低风险，拦截关才放行。 */
const passOriginality = async (id: string, locale = "zh-CN") => {
  const { runOriginalityCheck } = await import("@/lib/seo/originality");
  const report = await runOriginalityCheck(makeD1(db), id, locale);
  expect(report.overall_risk).toBe("low");
};

const tr = (body: string) => ({
  locale: "zh-CN",
  seo_title: "测试文章标题",
  meta_description: "测试文章摘要：内容运营流程验证。",
  h1: "测试文章标题",
  body_markdown: body,
  keywords: ["测试"],
  longtail: ["测试文章"],
  search_intent: "验证分级审核流程。",
  faq: [{ q: "这是什么？", a: "分级审核流程验证文章。" }],
  internal_links: [],
  external_sources: [],
});

const auditActions = async (id: string): Promise<string[]> => {
  const { results } = await makeD1(db)
    .prepare("SELECT action FROM audit_logs WHERE entity_id = ? ORDER BY created_at ASC")
    .bind(id)
    .all<{ action: string }>();
  return results.map((r) => r.action);
};

describe("分级审核纯逻辑", () => {
  it("常规类/人工类划分：未列入自动表的分类默认人工审", async () => {
    const m = await import("@/lib/cms-articles");
    expect(m.isAutoApproveCategory("news")).toBe(true);
    expect(m.isAutoApproveCategory("tutorial")).toBe(true);
    expect(m.isAutoApproveCategory("community-feature")).toBe(true);
    expect(m.isAutoApproveCategory("community")).toBe(true);
    for (const c of ["cex-review", "casino-review", "legal", "announcements", "security", "web3", "casino", "exchange"]) {
      expect(m.isAutoApproveCategory(c)).toBe(false);
    }
    expect(m.AUTO_APPROVE_REVIEWER).toBe("system:auto");
  });

  it("抽查取模确定性：同一 id 结果稳定，1000 个 id 约 10% 命中", async () => {
    const m = await import("@/lib/cms-articles");
    let hits = 0;
    for (let i = 0; i < 1000; i++) {
      const id = `auto-sample-probe-${i}`;
      if (m.isAutoApproveSample(id)) hits += 1;
      expect(m.isAutoApproveSample(id)).toBe(m.isAutoApproveSample(id));
    }
    expect(hits).toBeGreaterThan(50);
    expect(hits).toBeLessThan(150);
  });
});

describe("分级审核 API（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-030-articles-merge.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-038-cms-top5-feature-20261128.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-061-seo-intel-free-20261130.sql"), "utf8"));
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: "lane-a@test.local", display_name: "Lane A Test", password: "Test1234" })));
    expect(r.status).toBe(201);
    const login = await import("@/app/api/admin/auth/login/route");
    const good = await call(login.POST(json({ email: "lane-a@test.local", password: "Test1234" })));
    expect(good.status).toBe(200);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
  });

  it("常规类即时自动批准：提交审核即 published，审核记录 reviewer=system:auto", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const translations = await import("@/app/api/admin/cms-articles/[id]/translations/route");
    const review = await import("@/app/api/admin/cms-articles/[id]/review/route");
    const created = await call(route.POST(json({ slug: "auto-now", category: "news", author: "Tester" })));
    const id = String((created.body.data as Record<string, unknown>).id);
    await call(translations.PUT(json({ ...tr("## 比特币现货 ETF 资金流向\n\n本周比特币现货 ETF 净流入连续三个交易日为正，贝莱德与富达旗下产品合计吸纳超过两万枚比特币。链上数据显示，交易所余额同步下降，长期持有者地址数量创下年内新高。分析师指出，机构配置需求仍是本轮行情的主要边际力量，但短期波动仍受宏观利率预期扰动。"), status: "published" }), ctx({ id })));
    await passOriginality(id);
    const submitted = await call(detail.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id })));
    expect(submitted.status).toBe(200);
    expect((submitted.body.data as Record<string, unknown>).status).toBe("published");
    const reviews = await call(review.GET(req(""), ctx({ id })));
    const items = (reviews.body.data as { items: Array<Record<string, unknown>> }).items;
    expect(items).toHaveLength(1);
    expect(items[0].reviewer).toBe("system:auto");
    expect(items[0].verdict).toBe("approved");
    expect(String(items[0].comment)).toContain("自动发布");
    expect(await auditActions(id)).toContain("cms_article.auto_approve");
  });

  it("常规类排期自动批准：未来排期进 scheduled（不挂原创关），审核记录注明排期", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const translations = await import("@/app/api/admin/cms-articles/[id]/translations/route");
    const review = await import("@/app/api/admin/cms-articles/[id]/review/route");
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const created = await call(route.POST(json({ slug: "auto-scheduled", category: "tutorial", author: "Tester", scheduled_at: future })));
    const id = String((created.body.data as Record<string, unknown>).id);
    await call(translations.PUT(json({ ...tr("## 以太坊质押入门：从选节点到领奖励\n\n以太坊质押要求验证者锁定 32 枚 ETH 并保持节点在线，质押者可通过自建节点或加入流动性质押协议参与。选择服务商时应比较佣金比例、罚没保障与退出排队时长，质押奖励按网络参与率浮动，目前年化约在百分之三附近。操作前务必备份助记词并核对合约地址。"), status: "published" }), ctx({ id })));
    // 注意：排期分支不跑原创检测（与手动审核同款，publish-due 的关会管），故不调 passOriginality。
    const submitted = await call(detail.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id })));
    expect(submitted.status).toBe(200);
    expect((submitted.body.data as Record<string, unknown>).status).toBe("scheduled");
    const reviews = await call(review.GET(req(""), ctx({ id })));
    const items = (reviews.body.data as { items: Array<Record<string, unknown>> }).items;
    expect(items).toHaveLength(1);
    expect(items[0].reviewer).toBe("system:auto");
    expect(String(items[0].comment)).toContain("排期");
  });

  it("门禁不通过之一：无已发布翻译行时拒绝自动批准、留在 in_review", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const review = await import("@/app/api/admin/cms-articles/[id]/review/route");
    const created = await call(route.POST(json({ slug: "auto-no-tr", category: "news", author: "Tester" })));
    const id = String((created.body.data as Record<string, unknown>).id);
    const submitted = await call(detail.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id })));
    expect(submitted.status).toBe(200);
    expect((submitted.body.data as Record<string, unknown>).status).toBe("in_review");
    const reviews = await call(review.GET(req(""), ctx({ id })));
    expect((reviews.body.data as { items: Array<unknown> }).items).toHaveLength(0);
    expect(await auditActions(id)).toContain("cms_article.auto_approve_skipped");
  });

  it("门禁不通过之二：原创检测未跑时退回 draft 并 400", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const translations = await import("@/app/api/admin/cms-articles/[id]/translations/route");
    const created = await call(route.POST(json({ slug: "auto-no-gate", category: "news", author: "Tester" })));
    const id = String((created.body.data as Record<string, unknown>).id);
    await call(translations.PUT(json({ ...tr("## 稳定币法案进展：发行方储备审计趋严\n\n多国立法机构正在推进稳定币监管框架，核心要求包括发行方持有足额高流动性储备、按月披露第三方审计报告、建立赎回应急安排。业内预计，合规成本上升将加速中小发行方出清，头部美元稳定币的市场份额可能进一步集中。"), status: "published" }), ctx({ id })));
    const submitted = await call(detail.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id })));
    expect(submitted.status).toBe(400);
    expect(String(submitted.body.error?.message)).toContain("原创检测");
    const after = await call(detail.GET(req(""), ctx({ id })));
    expect((after.body.data as Record<string, unknown>).status).toBe("draft");
  });

  it("抽查样本：取模命中的文章审核记录标注“抽查样本”且写 auto_sample 审计", async () => {
    const m = await import("@/lib/cms-articles");
    let sampleId = "";
    for (let i = 0; i < 200; i++) {
      const candidate = `auto-sample-${i}`;
      if (m.isAutoApproveSample(candidate)) {
        sampleId = candidate;
        break;
      }
    }
    expect(sampleId).toBeTruthy();
    const route = await import("@/app/api/admin/cms-articles/route");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const translations = await import("@/app/api/admin/cms-articles/[id]/translations/route");
    const review = await import("@/app/api/admin/cms-articles/[id]/review/route");
    const created = await call(route.POST(json({ slug: "auto-sample", category: "news", author: "Tester" })));
    const rawId = String((created.body.data as Record<string, unknown>).id);
    await makeD1(db).prepare("UPDATE cms_articles SET id = ? WHERE id = ?").bind(sampleId, rawId).run();
    await call(translations.PUT(json({ ...tr("## 硬件钱包冷存储指南：离线保管私钥\n\n硬件钱包把私钥保存在隔离芯片内，交易签名在设备本地完成，助记词永不触网。初次使用应通过官方渠道购买并核验防拆封条，抄写助记词后存放在防火防水的金属板上，切勿拍照或存入云端。大额资产建议配合多签方案，把单点失窃风险降到最低。"), status: "published" }), ctx({ id: sampleId })));
    await passOriginality(sampleId);
    const submitted = await call(detail.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id: sampleId })));
    expect((submitted.body.data as Record<string, unknown>).status).toBe("published");
    const reviews = await call(review.GET(req(""), ctx({ id: sampleId })));
    const items = (reviews.body.data as { items: Array<Record<string, unknown>> }).items;
    expect(items).toHaveLength(1);
    expect(String(items[0].comment)).toContain("抽查样本");
    expect(await auditActions(sampleId)).toContain("cms_article.auto_sample");
  });

  it("法律页：作者本人审核被 400 拦截，状态仍为 in_review", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const review = await import("@/app/api/admin/cms-articles/[id]/review/route");
    const created = await call(route.POST(json({ slug: "legal-self", category: "legal", author: "Tester" })));
    const id = String((created.body.data as Record<string, unknown>).id);
    const submitted = await call(detail.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id })));
    expect((submitted.body.data as Record<string, unknown>).status).toBe("in_review");
    const blocked = await call(review.POST(json({ verdict: "approved", comment: "通过" }), ctx({ id })));
    expect(blocked.status).toBe(400);
    expect(String(blocked.body.error?.message)).toContain("法律页审核人不得为作者本人");
    const after = await call(detail.GET(req(""), ctx({ id })));
    expect((after.body.data as Record<string, unknown>).status).toBe("in_review");
    expect(await auditActions(id)).toContain("cms_article.review_self_legal_blocked");
  });

  it("法律页对照：作者为他人时自审校验通过（走到翻译行门禁才拦）", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const review = await import("@/app/api/admin/cms-articles/[id]/review/route");
    const created = await call(route.POST(json({ slug: "legal-other", category: "legal", author: "Tester" })));
    const id = String((created.body.data as Record<string, unknown>).id);
    await makeD1(db).prepare("UPDATE cms_articles SET created_by = ? WHERE id = ?").bind("someone-else", id).run();
    await call(detail.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id })));
    const res = await call(review.POST(json({ verdict: "approved", comment: "通过" }), ctx({ id })));
    expect(res.status).toBe(400);
    expect(String(res.body.error?.message)).toContain("至少有一个语言版本已发布");
    expect(String(res.body.error?.message)).not.toContain("不得为作者本人");
  });

  it("publish-due 直调：lib 函数发布到期排期；worker */30 触发器内同样发布且不影响 ok", async () => {
    const route = await import("@/app/api/admin/cms-articles/route");
    const detail = await import("@/app/api/admin/cms-articles/[id]/route");
    const translations = await import("@/app/api/admin/cms-articles/[id]/translations/route");
    const dueRoute = await import("@/app/api/admin/cms-articles/publish-due/route");
    const { publishDueArticles, PUBLISH_DUE_SCHEDULER_ACTOR } = await import("@/lib/cms-publish-due");
    const { handleScheduled, ORIGINALITY_SCAN_CRON } = await import("@/lib/worker-scheduled");
    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const past = new Date(Date.now() - 60 * 1000).toISOString();

    // 文章 1：走 lib 直调发布。
    const c1 = await call(route.POST(json({ slug: "due-lib", category: "news", author: "Tester", scheduled_at: future })));
    const id1 = String((c1.body.data as Record<string, unknown>).id);
    await call(translations.PUT(json({ ...tr("## 交易所储备金证明：默克尔树如何验资\n\n储备金证明用默克尔树把全部用户余额汇总成一个根哈希，任何用户都能凭自己的叶子节点验证余额被计入总额。审计方再核对链上钱包余额是否覆盖负债总额，两者一致即完成偿付能力验证。需要注意的是，该方法只验证资产端，不覆盖表外负债。"), status: "published" }), ctx({ id: id1 })));
    await call(detail.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id: id1 })));
    await call(detail.PATCH(json({ scheduled_at: past }, "PATCH"), ctx({ id: id1 })));
    // 检测须在文章最后一次改动之后跑（检测后文章再改动会触发“须重新检测”拦截）。
    await passOriginality(id1);
    const libOut = await publishDueArticles(makeD1(db), PUBLISH_DUE_SCHEDULER_ACTOR);
    expect(libOut.published.map((p) => p.slug)).toContain("due-lib");
    const after1 = await call(detail.GET(req(""), ctx({ id: id1 })));
    expect((after1.body.data as Record<string, unknown>).status).toBe("published");

    // 文章 2：走 worker-scheduled */30 触发器发布。
    const c2 = await call(route.POST(json({ slug: "due-worker", category: "tutorial", author: "Tester", scheduled_at: future })));
    const id2 = String((c2.body.data as Record<string, unknown>).id);
    await call(translations.PUT(json({ ...tr("## 去中心化交易所聚合器原理：拆单与路由\n\n聚合器把一笔大额兑换拆分到多个流动性池，按实时报价寻找最优路径，滑点与手续费共同决定最终成交价。路由算法会比较各池深度与跨池跳数，拆单过细反而可能被多次手续费侵蚀收益。用户下单前应核对报价有效期与最小到手数量。"), status: "published" }), ctx({ id: id2 })));
    await call(detail.PATCH(json({ status: "in_review" }, "PATCH"), ctx({ id: id2 })));
    await call(detail.PATCH(json({ scheduled_at: past }, "PATCH"), ctx({ id: id2 })));
    // 检测须在文章最后一次改动之后跑（同上）。
    await passOriginality(id2);
    const out = await handleScheduled({ DB: makeD1(db) }, ORIGINALITY_SCAN_CRON);
    expect(out.ok).toBe(true);
    expect((out.publishDue as { published?: Array<{ slug: string }> } | undefined)?.published?.map((p) => p.slug)).toContain("due-worker");
    const after2 = await call(detail.GET(req(""), ctx({ id: id2 })));
    expect((after2.body.data as Record<string, unknown>).status).toBe("published");

    // 路由 GET dry-run 与 POST 手动补发口径不变（此时无到期文章）。
    const dry = await call(dueRoute.GET());
    expect((dry.body.data as { count: number }).count).toBe(0);
  });
});
