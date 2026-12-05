/**
 * SSE 首字节加速（E3 潜伏缺陷）：资讯精选流 start() 开头先发 heartbeat。
 * 覆盖：首个事件即 heartbeat（不等 D1 初始化）；带 since 回放时 heartbeat
 * 仍先于 update。模式与 tests/evaluation-updates-stream.test.ts 相同：
 * 共享 fake-d1 内存库 + 直接调用路由处理器；建表用仓库真实迁移文件。
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

const { db } = await import("./fake-d1");
import { GET as streamGET, resetFeaturedStreamLimitsForTests } from "@/app/api/home/featured/stream/route";

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);

/** 读 SSE 流直到 predicate(累计文本) 为真或超时；返回累计文本与取消函数。 */
async function readStreamUntil(
  res: Response,
  predicate: (text: string) => boolean,
  timeoutMs = 5000,
): Promise<{ text: string; cancel: () => void }> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let done = false;
  const cancel = () => {
    done = true;
    void reader.cancel().catch(() => undefined);
  };
  const deadline = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error(`SSE 超时未等到目标事件，已收到：${text.slice(0, 500)}`)), timeoutMs);
  });
  const pump = (async () => {
    while (!done) {
      const { value, done: readerDone } = await reader.read();
      if (readerDone) break;
      text += decoder.decode(value, { stream: true });
      if (predicate(text)) break;
    }
    reader.releaseLock();
    return text;
  })();
  const out = await Promise.race([pump, deadline]).catch((e) => {
    cancel();
    throw e;
  });
  return { text: out, cancel };
}

const seedArticle = (over: { slug?: string; title?: string; publishAt?: string } = {}) => {
  const slug = over.slug ?? "test-article";
  const title = over.title ?? "文章标题";
  const publishAt = over.publishAt ?? "2026-12-01T10:00:00.000Z";
  db.prepare(
    "INSERT INTO cms_articles (id, slug, category, status, publish_at, deleted_at) VALUES (?, ?, 'news', 'published', ?, NULL)",
  ).run(slug, slug, publishAt);
  db.prepare(
    "INSERT INTO cms_article_translations (article_id, locale, seo_title, meta_description, h1, status) VALUES (?, 'zh-CN', '', '文章摘要', ?, 'published')",
  ).run(slug, title);
};

describe("SSE 首字节加速：资讯精选流", () => {
  beforeAll(() => {
    db.exec(
      fs.readFileSync(
        path.join(process.cwd(), "database/migration-066-evaluation-updates-20261201.sql"),
        "utf8",
      ),
    );
    db.exec(
      fs.readFileSync(
        path.join(process.cwd(), "database/cms/migration-001-articles.sql"),
        "utf8",
      ),
    );
    db.exec(
      fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"),
    );
    // migration-001 的 cms_articles 缺 deleted_at 列（getPublishedCmsArticles 的 WHERE 要用），测试里补上。
    db.exec("ALTER TABLE cms_articles ADD COLUMN deleted_at TEXT");
    // 测试用计时：轮询 50ms、TTL 60 秒、心跳 60 秒（各用例按需覆盖 TTL）。
    process.env.FEATURED_STREAM_POLL_MS = "50";
    process.env.FEATURED_STREAM_TTL_MS = "60000";
    process.env.FEATURED_STREAM_HEARTBEAT_MS = "60000";
  });

  afterEach(() => {
    resetFeaturedStreamLimitsForTests();
    delete process.env.FEATURED_STREAM_MAX_PER_IP;
    delete process.env.FEATURED_STREAM_GLOBAL_MAX;
    process.env.FEATURED_STREAM_TTL_MS = "60000";
  });

  it("首个事件即 heartbeat，不等 D1 初始化", async () => {
    const ac = new AbortController();
    const res = await streamGET(
      req("/api/home/featured/stream?locale=zh-CN", { signal: ac.signal }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const { text, cancel } = await readStreamUntil(
      res,
      (t) => t.includes("event: heartbeat"),
      5000,
    );
    // 首个事件就是 heartbeat：流一建立即发出，不等回放/D1 初始化。
    // 修前首字节是 25 秒后的 heartbeat（D1 慢时 28–31 秒）。
    expect(text.startsWith("event: heartbeat")).toBe(true);
    cancel();
    ac.abort();
  });

  it("带 since 回放时 heartbeat 仍先于 update", async () => {
    seedArticle({ slug: "replay-target", title: "回放目标文章", publishAt: "2026-12-01T11:00:00.000Z" });
    const since = encodeURIComponent("2026-12-01T09:00:00.000Z|article:zzz");
    const ac = new AbortController();
    const res = await streamGET(
      req(`/api/home/featured/stream?locale=zh-CN&since=${since}`, { signal: ac.signal }),
    );
    expect(res.status).toBe(200);
    const { text, cancel } = await readStreamUntil(
      res,
      (t) => t.includes("回放目标文章"),
      5000,
    );
    expect(text.indexOf("event: heartbeat")).toBeGreaterThanOrEqual(0);
    expect(text.indexOf("event: heartbeat")).toBeLessThan(text.indexOf("event: update"));
    cancel();
    ac.abort();
  });
});
