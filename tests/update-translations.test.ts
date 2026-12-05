/**
 * 平台动态多语言翻译定向测试（迁移 080，Workers AI）。
 * 假 AI 绑定（记录调用、返回 [lang]原文）；内存 D1（tests/fake-d1 + 迁移 066 + 080）。
 * 覆盖：源语种检测、目标语种集、同步翻译入库（zh-TW 抄原文）、幂等跳过、
 * AI 失败记 failed 行、空摘要不调 AI、pending 入队、定时扫（窗口/上限/无 AI）、
 * 读路径译文覆盖与回退原文、缺表降级；以及 getLiveFeaturedUpdates 全语种进流。
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getLiveFeaturedUpdates } from "@/lib/featured-feed";
import {
  detectUpdateSourceLocale,
  enqueueUpdateTranslations,
  getUpdateTranslations,
  sweepUpdateTranslations,
  targetLocalesFor,
  translateUpdateToAllLocales,
} from "@/lib/update-translations";
import type { AiBinding } from "@/lib/workers-ai";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

const { db, makeD1 } = await import("./fake-d1");
const d1 = makeD1(db);

beforeAll(() => {
  db.exec(
    fs.readFileSync(
      path.join(process.cwd(), "database/migration-066-evaluation-updates-20261201.sql"),
      "utf8",
    ),
  );
  db.exec(
    fs.readFileSync(
      path.join(
        process.cwd(),
        "database/migration-080-evaluation-update-translations-20261203.sql",
      ),
      "utf8",
    ),
  );
});

beforeEach(() => {
  db.exec("DELETE FROM evaluation_update_translations");
  db.exec("DELETE FROM evaluation_updates");
});

function seedUpdate(over: Record<string, unknown> = {}): { id: number; title: string; summary: string } {
  const row = {
    platformSlug: "binance",
    module: "cex",
    channel: "blog",
    kind: "official",
    title: "Gate.io 完成 37 种代币的下架与回购",
    summary: "Gate.io 已完成下架与回购",
    url: "https://www.binance.com/blog/1",
    mediaUrl: null,
    publishedAt: new Date().toISOString(),
    status: "published",
    ...over,
  };
  const info = db
    .prepare(
      `INSERT INTO evaluation_updates
         (platform_slug, module, channel, kind, title, summary, url, media_url, published_at, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      row.platformSlug,
      row.module,
      row.channel,
      row.kind,
      row.title,
      row.summary,
      row.url,
      row.mediaUrl,
      row.publishedAt,
      row.status,
    );
  return { id: Number(info.lastInsertRowid), title: row.title as string, summary: row.summary as string };
}

function makeFakeAi(failTargets: string[] = []): {
  ai: AiBinding;
  calls: Array<{ text: string; source: string; target: string }>;
} {
  const calls: Array<{ text: string; source: string; target: string }> = [];
  const ai: AiBinding = {
    async run(_model: string, inputs: Record<string, unknown>) {
      const target = String(inputs.target_lang ?? "");
      calls.push({
        text: String(inputs.text ?? ""),
        source: String(inputs.source_lang ?? ""),
        target,
      });
      if (failTargets.includes(target)) throw new Error("boom");
      return { translated_text: `[${target}]${String(inputs.text ?? "")}` };
    },
  };
  return { ai, calls };
}

function countRows(status?: string): number {
  const row = (
    status
      ? db.prepare("SELECT COUNT(*) AS n FROM evaluation_update_translations WHERE status = ?").get(status)
      : db.prepare("SELECT COUNT(*) AS n FROM evaluation_update_translations").get()
  ) as { n: number };
  return row.n;
}

describe("detectUpdateSourceLocale（离线检测，fallback en）", () => {
  it("中文标题 → zh-CN", () => {
    expect(detectUpdateSourceLocale("Gate.io 完成 37 种代币的下架与回购")).toBe("zh-CN");
  });
  it("韩文标题 → ko", () => {
    expect(detectUpdateSourceLocale("에이프코인(APE) 유의 촉구 안내", "Upbit issues a caution notice")).toBe("ko");
  });
  it("英文标题 → en（拉丁短标题无停用词命中时 fallback en，而非 zh-CN）", () => {
    expect(detectUpdateSourceLocale("Gate Completes Delisting and Buyback of 37 Coins")).toBe("en");
  });
  it("空文本 → en", () => {
    expect(detectUpdateSourceLocale("")).toBe("en");
  });
});

describe("targetLocalesFor", () => {
  it("除源语种外恒为 9 个语种", () => {
    const targets = targetLocalesFor("zh-CN");
    expect(targets).toHaveLength(9);
    expect(targets).not.toContain("zh-CN");
    expect(targets).toContain("zh-TW");
    expect(targets).toContain("ru");
    expect(targetLocalesFor("ko")).toHaveLength(9);
    expect(targetLocalesFor("ko")).toContain("zh-CN");
    expect(targetLocalesFor("ko")).not.toContain("ko");
  });
});

describe("translateUpdateToAllLocales（同步翻译入库）", () => {
  it("中文源文：9 行 published，zh-TW 抄原文不调 AI，其余 8 语种标题+摘要各译一次", async () => {
    const u = seedUpdate();
    const { ai, calls } = makeFakeAi();
    const out = await translateUpdateToAllLocales(ai, d1, u);
    expect(out.skipped).toBe(false);
    expect(out.translated).toHaveLength(8);
    expect(out.copied).toEqual(["zh-TW"]);
    expect(out.failed).toEqual([]);
    expect(countRows("published")).toBe(9);
    const tw = db
      .prepare("SELECT title, summary FROM evaluation_update_translations WHERE update_id = ? AND locale = 'zh-TW'")
      .get(u.id) as { title: string; summary: string };
    expect(tw.title).toBe(u.title);
    expect(tw.summary).toBe(u.summary);
    const en = db
      .prepare("SELECT title, summary FROM evaluation_update_translations WHERE update_id = ? AND locale = 'en'")
      .get(u.id) as { title: string; summary: string };
    expect(en.title).toBe(`[en]${u.title}`);
    expect(en.summary).toBe(`[en]${u.summary}`);
    expect(calls).toHaveLength(16);
    expect(calls.filter((c) => c.target === "zh")).toHaveLength(0);
    const provider = db
      .prepare("SELECT DISTINCT provider FROM evaluation_update_translations")
      .all() as Array<{ provider: string }>;
    expect(provider).toEqual([{ provider: "workers-ai" }]);
  });

  it("幂等：第二次调用不重译（已有 published 行跳过，AI 0 次调用）", async () => {
    const u = seedUpdate();
    const first = makeFakeAi();
    await translateUpdateToAllLocales(first.ai, d1, u);
    expect(first.calls).toHaveLength(16);
    const second = makeFakeAi();
    const out = await translateUpdateToAllLocales(second.ai, d1, u);
    expect(out.translated).toEqual([]);
    expect(out.copied).toEqual([]);
    expect(out.failed).toEqual([]);
    expect(second.calls).toHaveLength(0);
    expect(countRows("published")).toBe(9);
  });

  it("AI 失败：该语种记 failed 行，不抛错，其余语种照常入库", async () => {
    const u = seedUpdate();
    const { ai } = makeFakeAi(["ja"]);
    const out = await translateUpdateToAllLocales(ai, d1, u);
    expect(out.failed).toEqual(["ja"]);
    expect(out.translated).toHaveLength(7);
    expect(countRows("published")).toBe(8);
    expect(countRows("failed")).toBe(1);
    const ja = db
      .prepare("SELECT status, error FROM evaluation_update_translations WHERE update_id = ? AND locale = 'ja'")
      .get(u.id) as { status: string; error: string };
    expect(ja.status).toBe("failed");
    expect(ja.error).toBe("AI_TRANSLATE_FAILED");
  });

  it("空摘要：摘要不调 AI，行摘要存空串", async () => {
    const u = seedUpdate({ summary: "" });
    const { ai, calls } = makeFakeAi();
    const out = await translateUpdateToAllLocales(ai, d1, u);
    expect(out.translated).toHaveLength(8);
    expect(calls).toHaveLength(8);
    expect(calls.every((c) => c.text === u.title)).toBe(true);
    const en = db
      .prepare("SELECT summary FROM evaluation_update_translations WHERE update_id = ? AND locale = 'en'")
      .get(u.id) as { summary: string };
    expect(en.summary).toBe("");
  });

  it("空标题：不译不写行", async () => {
    const u = seedUpdate({ title: "" });
    const { ai, calls } = makeFakeAi();
    const out = await translateUpdateToAllLocales(ai, d1, u);
    expect(out.translated).toEqual([]);
    expect(calls).toHaveLength(0);
    expect(countRows()).toBe(0);
  });
});

describe("enqueueUpdateTranslations（pending 入队）", () => {
  it("插 9 行 pending，重复入队不翻倍", async () => {
    const u = seedUpdate();
    expect(await enqueueUpdateTranslations(d1, u)).toBe(9);
    expect(countRows("pending")).toBe(9);
    expect(await enqueueUpdateTranslations(d1, u)).toBe(0);
    expect(countRows("pending")).toBe(9);
  });
});

describe("sweepUpdateTranslations（定时扫）", () => {
  it("补译最近已发布缺译文的动态；7 天外的不碰；已有完整译文的不重译", async () => {
    const missing = seedUpdate({ url: "https://x.com/1" });
    const done = seedUpdate({ url: "https://x.com/2" });
    const old = seedUpdate({
      url: "https://x.com/3",
      publishedAt: new Date(Date.now() - 8 * 24 * 3600 * 1000).toISOString(),
    });
    const { ai } = makeFakeAi();
    await translateUpdateToAllLocales(ai, d1, done);
    const out = await sweepUpdateTranslations(ai, d1);
    expect(out.ok).toBe(true);
    expect(out.checked).toBe(1);
    expect(out.translated).toBe(9);
    expect(out.failed).toBe(0);
    expect(countRows("published")).toBe(18);
    const oldRows = db
      .prepare("SELECT COUNT(*) AS n FROM evaluation_update_translations WHERE update_id = ?")
      .get(old.id) as { n: number };
    expect(oldRows.n).toBe(0);
    expect(missing.id).not.toBe(done.id);
  });

  it("AI 不可用时 ok:false，不写库", async () => {
    seedUpdate();
    const out = await sweepUpdateTranslations(null, d1);
    expect(out.ok).toBe(false);
    expect(out.skipped).toBe("AI_UNAVAILABLE");
    expect(countRows()).toBe(0);
  });
});

describe("getUpdateTranslations（读路径）", () => {
  it("按语种取 published 行；无行返回空 Map", async () => {
    const u = seedUpdate();
    const { ai } = makeFakeAi();
    await translateUpdateToAllLocales(ai, d1, u);
    const en = await getUpdateTranslations(d1, [u.id], "en");
    expect(en.get(u.id)?.title).toBe(`[en]${u.title}`);
    const fr = await getUpdateTranslations(d1, [u.id], "fr");
    expect(fr.get(u.id)?.title).toBe(`[fr]${u.title}`);
    expect(await getUpdateTranslations(d1, [u.id + 999], "en")).toEqual(new Map());
    expect(await getUpdateTranslations(d1, [], "en")).toEqual(new Map());
  });

  it("缺表时返回空 Map，不抛错", async () => {
    const db2 = new DatabaseSync(":memory:");
    db2.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));
    db2.exec(
      fs.readFileSync(
        path.join(process.cwd(), "database/migration-066-evaluation-updates-20261201.sql"),
        "utf8",
      ),
    );
    const d1b = makeD1(db2);
    expect(await getUpdateTranslations(d1b, [1], "en")).toEqual(new Map());
    const { ai } = makeFakeAi();
    const out = await translateUpdateToAllLocales(ai, d1b, { id: 1, title: "标题", summary: null });
    expect(out.skipped).toBe(true);
  });
});

describe("getLiveFeaturedUpdates 全语种进流（迁移 080）", () => {
  it("en / ja 取译文标题；无译文行回退原文；zh-CN 读原文", async () => {
    const u = seedUpdate();
    const { ai } = makeFakeAi();
    await translateUpdateToAllLocales(ai, d1, u);
    const enItems = await getLiveFeaturedUpdates(d1, "en", 6);
    expect(enItems).toHaveLength(1);
    expect(enItems[0].title).toBe(`[en]${u.title}`);
    expect(enItems[0].summary).toBe(`[en]${u.summary}`);
    const jaItems = await getLiveFeaturedUpdates(d1, "ja", 6);
    expect(jaItems[0].title).toBe(`[ja]${u.title}`);
    const zhItems = await getLiveFeaturedUpdates(d1, "zh-CN", 6);
    expect(zhItems[0].title).toBe(u.title);
  });

  it("无译文行时非中文语种仍进流，回退原文", async () => {
    seedUpdate();
    const enItems = await getLiveFeaturedUpdates(d1, "en", 6);
    expect(enItems).toHaveLength(1);
    expect(enItems[0].title).toBe("Gate.io 完成 37 种代币的下架与回购");
  });
});
