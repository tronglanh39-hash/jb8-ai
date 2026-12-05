/**
 * 广告总开关测试（2026-12-03，用户令：全站广告全部关掉）。
 * vitest + node:sqlite 内存 D1 替身 + migration-026-test-ads.sql。
 * 覆盖：
 *  - 默认关闭：isAdsEnabled() 为 false；
 *  - 默认关闭：serveAd 对 A–F 各插槽均返回 null（D1 路径，库里有真实
 *    活动也不投放；E 位移动端同样 null）；
 *  - 默认关闭：serveAd 无 D1 时也不回落 SAMPLE_ADS 演示广告；
 *  - 默认关闭：resolveServe 返回 ad:null、reason="ads_disabled"；
 *  - 开关可逆：setAdsEnabled(true) 后投放恢复，关回后再次停投
 *    （恢复投放只需改 lib/ads.ts 的默认值，不用改投放逻辑）。
 * 投放逻辑本身的回归由各广告测试文件覆盖（它们在 beforeEach 开开关）。
 */
import { describe, expect, it, vi, beforeAll, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { isAdsEnabled, serveAd, setAdsEnabled } from "@/lib/ads";
import { resolveServe } from "@/lib/popup";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

const { db } = await import("./fake-d1");

const apply = (file: string) =>
  db.exec(fs.readFileSync(path.join(process.cwd(), "database", file), "utf8"));

describe("广告总开关（默认关闭，2026-12-03 用户令）", () => {
  beforeAll(() => {
    apply("migration-003-v38.sql");
    apply("migration-007-locale-columns.sql");
    apply("migration-009-community-banner-slot.sql");
    apply("migration-026-test-ads.sql");
  });

  // 每个用例后关回默认，避免开关状态漏到别的用例。
  afterEach(() => setAdsEnabled(false));

  it("默认关闭：isAdsEnabled() 为 false", () => {
    expect(isAdsEnabled()).toBe(false);
  });

  it("默认关闭：serveAd 对 A–F 各插槽均返回 null（D1 路径，库里有真实活动也不投）", async () => {
    const d1 = (await import("./fake-d1")).makeD1(db);
    for (const slot of ["A", "B", "C", "D", "E", "F"] as const) {
      const ad = await serveAd(d1 as never, slot, { locale: "zh-CN", device: "desktop" });
      expect(ad, `slot ${slot} 关闭时应返回 null`).toBeNull();
    }
    // E 位仅移动端可投：移动端同样不投。
    const mobileE = await serveAd(d1 as never, "E", { locale: "zh-CN", device: "mobile" });
    expect(mobileE).toBeNull();
  });

  it("默认关闭：serveAd 无 D1 时也不回落 SAMPLE_ADS 演示广告", async () => {
    const ad = await serveAd(null, "B", { locale: "zh-CN", device: "desktop" });
    expect(ad).toBeNull();
    const adF = await serveAd(null, "F", { locale: "zh-CN", device: "mobile" });
    expect(adF).toBeNull();
  });

  it("默认关闭：resolveServe 返回 ad:null、reason=ads_disabled", async () => {
    const d1 = (await import("./fake-d1")).makeD1(db);
    const r = await resolveServe(d1 as never, {
      pathname: "/zh-CN",
      device: "pc",
      ip: "203.0.113.7",
      ua: "test-agent/1.0",
    });
    expect(r.ad).toBeNull();
    expect(r.reason).toBe("ads_disabled");
  });

  it("默认关闭：互斥门 resolveFloatingBarGate 同样返回 popupWillShow=false", async () => {
    const { resolveFloatingBarGate } = await import("@/lib/popup");
    const d1 = (await import("./fake-d1")).makeD1(db);
    const gate = await resolveFloatingBarGate(d1 as never, {
      pathname: "/zh-CN",
      device: "h5",
      ip: "203.0.113.7",
      ua: "test-agent/1.0",
    });
    expect(gate.popupWillShow).toBe(false);
    expect(gate.popupReason).toBe("ads_disabled");
  });

  it("开关可逆：setAdsEnabled(true) 后投放恢复，关回后再次停投", async () => {
    const d1 = (await import("./fake-d1")).makeD1(db);
    setAdsEnabled(true);
    expect(isAdsEnabled()).toBe(true);
    const ad = await serveAd(d1 as never, "B", { locale: "zh-CN", device: "desktop" });
    expect(ad).not.toBeNull();
    expect(ad!.source).toBe("d1");
    const popup = await resolveServe(d1 as never, {
      pathname: "/zh-CN",
      device: "pc",
      ip: "203.0.113.7",
      ua: "test-agent/1.0",
    });
    expect(popup.ad).not.toBeNull();
    expect(popup.reason).toBe("ok");
    setAdsEnabled(false);
    expect(isAdsEnabled()).toBe(false);
    expect(await serveAd(d1 as never, "B", { locale: "zh-CN", device: "desktop" })).toBeNull();
    const popupOff = await resolveServe(d1 as never, {
      pathname: "/zh-CN",
      device: "pc",
      ip: "203.0.113.8",
      ua: "test-agent/1.0",
    });
    expect(popupOff.ad).toBeNull();
    expect(popupOff.reason).toBe("ads_disabled");
  });
});
