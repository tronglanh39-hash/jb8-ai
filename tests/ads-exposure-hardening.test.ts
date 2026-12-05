/**
 * 曝光/点击接口开关加固测试（2026-12-03，广告全关 lane 残留缺口②）。
 * vitest + node:sqlite 内存 D1 替身 + migration-026-test-ads.sql。
 * 覆盖：
 *  - 关闭态 + 显式 campaignId：impression 返回 counted:false、
 *    reason="ads_disabled"，ad_events 行数不变；
 *  - 关闭态 + 显式 campaignId：click 返回 404 NO_AD，ad_events 行数不变；
 *  - 关闭态 + 只传 adId（创意解析路径）：impression 同样被挡，不记事件；
 *  - 关闭态 + 只传 slot：impression 同样返回 ads_disabled；
 *  - 开启态 + 显式 campaignId：impression / click 行为不变（counted:true，
 *    click 返回 targetUrl，ad_events 各 +1 行）。
 * 开关用法与 tests/ads-shutdown.test.ts 一致：默认关闭，开启态用例内
 * setAdsEnabled(true)，afterEach 关回默认。
 */
import { describe, expect, it, vi, beforeAll, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { setAdsEnabled } from "@/lib/ads";
import { POST as impressionPOST } from "@/app/api/ads/impression/route";
import { POST as clickPOST } from "@/app/api/ads/click/route";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

const { db } = await import("./fake-d1");

const req = (body: unknown, ip: string) =>
  new Request("http://localhost/api/ads", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as Record<string, unknown> & {
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};

const apply = (file: string) =>
  db.exec(fs.readFileSync(path.join(process.cwd(), "database", file), "utf8"));

/** 指定活动 + 事件类型的 ad_events 行数（直接读内存 D1）。 */
function countEvents(eventType: "impression" | "click", campaignId: string): number {
  const row = db
    .prepare("SELECT COUNT(*) AS n FROM ad_events WHERE event_type = ? AND campaign_id = ?")
    .get(eventType, campaignId) as { n: number };
  return row.n;
}

describe("曝光/点击接口开关加固（关闭态显式 campaignId 也被挡）", () => {
  beforeAll(() => {
    apply("migration-003-v38.sql");
    apply("migration-007-locale-columns.sql");
    apply("migration-009-community-banner-slot.sql");
    apply("migration-026-test-ads.sql");
  });

  // 每个用例后关回默认，避免开关状态漏到别的用例。
  afterEach(() => setAdsEnabled(false));

  it("关闭态 + 显式 campaignId：impression 返回 counted:false、reason=ads_disabled，不记事件", async () => {
    const before = countEvents("impression", "camp-test-b");
    const r = await call(
      impressionPOST(req({ slot: "B", campaignId: "camp-test-b", locale: "zh-CN" }, "203.0.113.101")),
    );
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(true);
    expect(r.body.counted).toBe(false);
    expect(r.body.reason).toBe("ads_disabled");
    expect(countEvents("impression", "camp-test-b")).toBe(before);
  });

  it("关闭态 + 显式 campaignId：click 返回 404 NO_AD，不记事件", async () => {
    const before = countEvents("click", "camp-test-c");
    const r = await call(
      clickPOST(req({ slot: "C", campaignId: "camp-test-c", locale: "zh-CN" }, "203.0.113.102")),
    );
    expect(r.status).toBe(404);
    expect(r.body.ok).toBe(false);
    expect(r.body.error?.code).toBe("NO_AD");
    expect(countEvents("click", "camp-test-c")).toBe(before);
  });

  it("关闭态 + 只传 adId（创意解析路径）：impression 同样被挡，不记事件", async () => {
    const before = countEvents("impression", "camp-test-d");
    const r = await call(
      impressionPOST(req({ slot: "D", adId: "cr-test-d", locale: "zh-CN" }, "203.0.113.103")),
    );
    expect(r.status).toBe(200);
    expect(r.body.counted).toBe(false);
    expect(r.body.reason).toBe("ads_disabled");
    expect(countEvents("impression", "camp-test-d")).toBe(before);
  });

  it("关闭态 + 只传 slot：impression 同样返回 ads_disabled，不记事件", async () => {
    const before = countEvents("impression", "camp-test-a");
    const r = await call(
      impressionPOST(req({ slot: "A", locale: "zh-CN" }, "203.0.113.104")),
    );
    expect(r.status).toBe(200);
    expect(r.body.counted).toBe(false);
    expect(r.body.reason).toBe("ads_disabled");
    expect(countEvents("impression", "camp-test-a")).toBe(before);
  });

  it("开启态 + 显式 campaignId：impression 行为不变（counted:true，记 1 条）", async () => {
    setAdsEnabled(true);
    const before = countEvents("impression", "camp-test-e");
    const r = await call(
      impressionPOST(
        req({ slot: "E", campaignId: "camp-test-e", locale: "zh-CN", device: "mobile" }, "203.0.113.105"),
      ),
    );
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(true);
    expect(r.body.counted).toBe(true);
    expect(r.body.recorded).toBe("d1");
    expect(r.body.campaignId).toBe("camp-test-e");
    expect(countEvents("impression", "camp-test-e")).toBe(before + 1);
  });

  it("开启态 + 显式 campaignId：click 行为不变（counted:true，返回 targetUrl，记 1 条）", async () => {
    setAdsEnabled(true);
    const before = countEvents("click", "camp-test-f");
    const r = await call(
      clickPOST(req({ slot: "F", campaignId: "camp-test-f", locale: "zh-CN" }, "203.0.113.106")),
    );
    expect(r.status).toBe(200);
    expect(r.body.ok).toBe(true);
    expect(r.body.counted).toBe(true);
    expect(r.body.recorded).toBe("d1");
    expect(r.body.campaignId).toBe("camp-test-f");
    expect(typeof r.body.targetUrl).toBe("string");
    expect((r.body.targetUrl as string).length).toBeGreaterThan(0);
    expect(countEvents("click", "camp-test-f")).toBe(before + 1);
  });
});
