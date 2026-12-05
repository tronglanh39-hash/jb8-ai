/**
 * 详情页 headers() 根治回归测试（2026-12-03，lane detail-headers-root-fix）。
 *
 * 背景：热修复部署 8dd336da 详情页 6/6 500，已回滚 e1caf683。
 * 根因：详情页 → EvaluationArticle → AdSlot slot G → getAdForSlot →
 * requestDevice() → headers()。构建时 headers() 的 bailout 被 try/catch
 * 吞掉，Next 误判页面全静态；运行时缓存未命中按需重渲染再调 headers()，
 * Next 抛 "Page changed from static to dynamic at runtime" → 500。
 * 修法：getAdForSlot 不再调 requestDevice()（函数已删），lib/content.ts
 * 不再引入 next/headers；device 未显式指定即不过滤设备。
 *
 * 本测试双重锁定：
 *  1. 行为：next/headers 的 headers()/cookies() 一调即抛时，getAdForSlot
 *     仍正常返回（有投放的位取到广告、无投放的 G 位返回 null，不抛错）；
 *  2. 源码守卫：lib/content.ts 不含 next/headers 引入与 requestDevice。
 */
import { describe, expect, it, vi, beforeAll, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { setAdsEnabled } from "@/lib/ads";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

// headers()/cookies() 一调即抛：模拟静态预渲染无请求上下文。
// getAdForSlot 若仍触 headers()，本 mock 立即让测试失败（不再被 try/catch 掩盖——
// 修法后 lib/content.ts 根本不再引入 next/headers，mock 只是防回潮的安全网）。
vi.mock("next/headers", () => ({
  headers: async () => {
    throw new Error("next/headers headers() must not be called during static render");
  },
  cookies: async () => {
    throw new Error("next/headers cookies() must not be called during static render");
  },
}));

const { db } = await import("./fake-d1");

const apply = (file: string) =>
  db.exec(fs.readFileSync(path.join(process.cwd(), "database", file), "utf8"));

describe("详情页 headers() 根治：getAdForSlot 渲染期不读请求头", () => {
  // 广告总开关默认关闭（2026-12-03）：投放逻辑测试须显式开启，用完关回。
  beforeEach(() => setAdsEnabled(true));
  afterEach(() => setAdsEnabled(false));
  beforeAll(() => {
    apply("migration-003-v38.sql");
    apply("migration-007-locale-columns.sql");
    apply("migration-009-community-banner-slot.sql");
    apply("migration-026-test-ads.sql");
  });

  it("有投放的位（B/D）不触 headers() 仍取到测试广告", async () => {
    const { getAdForSlot } = await import("@/lib/content");
    for (const slot of ["B", "D"] as const) {
      const ad = await getAdForSlot(slot, "zh-CN");
      expect(ad, `getAdForSlot(${slot}) 应取到测试广告`).not.toBeNull();
      expect(ad!.advertiser).toContain("测试");
    }
  });

  it("无投放的 G 位（详情页广告位）不触 headers() 返回 null，不抛错", async () => {
    const { getAdForSlot } = await import("@/lib/content");
    // 生产 slot G 本就无投放；修前：即使无广告，requestDevice() 仍先调
    // headers()，每次详情渲染都毒化静态页。本断言锁定“空位也不读请求头”。
    const ad = await getAdForSlot("G", "zh-CN");
    expect(ad).toBeNull();
  });

  it("显式 device 覆盖仍生效（serveAd 设备过滤本身未动）", async () => {
    const { serveAd } = await import("@/lib/ads");
    const d1 = (await import("./fake-d1")).makeD1(db);
    // 测试数据：E 位仅有一条 mobile-only 活动（camp-test-e），B 位为 device='all'。
    const mobileE = await serveAd(d1 as never, "E", { locale: "zh-CN", device: "mobile" });
    expect(mobileE).not.toBeNull();
    // mobile-only 活动不投给桌面端：设备过滤本身仍在工作。
    const desktopE = await serveAd(d1 as never, "E", { locale: "zh-CN", device: "desktop" });
    expect(desktopE).toBeNull();
    // device='all' 的活动照常投给桌面端。
    const desktopB = await serveAd(d1 as never, "B", { locale: "zh-CN", device: "desktop" });
    expect(desktopB).not.toBeNull();
  });

  it("源码守卫：lib/content.ts 不引入 next/headers、不含 requestDevice", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "lib", "content.ts"), "utf8");
    expect(src).not.toMatch(/from\s+["']next\/headers["']/);
    expect(src).not.toContain("requestDevice");
    expect(src).not.toMatch(/await\s+headers\(\)/);
    expect(src).not.toMatch(/await\s+cookies\(\)/);
  });
});
