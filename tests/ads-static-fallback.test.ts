/**
 * 广告缺口③静态回退封死测试（2026-12-05，ads-fallback-3 lane）。
 *
 * 背景：lib/content.ts 的 staticAdForSlot（无 D1 绑定时的静态示例回退、
 * D1 查询抛错时的回退）不走 serveAd，因而绕过广告总开关 isAdsEnabled()。
 * 修法：staticAdForSlot 第一行查开关，关闭时一律返回 null。
 * 现 ADS_SAMPLE 为空数组（2026-11-25 质量审计已清空），本测试用
 * vi.mock 注入一条 approved 示例广告，验证开关门控本身；修法是纵深
 * 防御——日后若有人重加示例广告，仍须遵守总开关。
 *
 * 覆盖（均走无 D1 的静态分支：本文件不 mock @opennextjs/cloudflare，
 * getDb() 无绑定返回 null，getAdForSlot 直接取 staticAdForSlot）：
 *  - 默认关闭：库里有 approved 示例广告也不投放，返回 null；
 *  - 开关开后：静态示例正常返回（id / title / targetUrl / slotCode 均对）；
 *  - 开关可逆：关回后再次 null；
 *  - 开启态排除：excludeCreativeIds 含示例 id 时返回 null；
 *  - 开启态无示例的位：slot A 返回 null（不编造）。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { isAdsEnabled, setAdsEnabled } from "@/lib/ads";
import { getAdForSlot } from "@/lib/content";

vi.mock("@/lib/data/ads", async (importOriginal) => {
  const orig = (await importOriginal()) as Record<string, unknown>;
  return {
    ...orig,
    ADS_SAMPLE: [
      {
        id: "sample-ad-test-b",
        title: "测试示例广告：首页 Banner",
        description: "仅供缺口③开关门控测试的静态示例广告，非真实投放。",
        advertiser: "测试广告主",
        targetUrl: "https://example.invalid/ads-test-b",
        slotCode: "B",
        sponsored: true,
        status: "approved",
      },
    ],
  };
});

describe("广告缺口③：staticAdForSlot 静态回退受总开关约束", () => {
  // 每个用例后关回默认，避免开关状态漏到别的用例。
  afterEach(() => setAdsEnabled(false));

  it("默认关闭：库里有 approved 示例广告也不投放，返回 null", async () => {
    expect(isAdsEnabled()).toBe(false);
    const ad = await getAdForSlot("B", "zh-CN");
    expect(ad).toBeNull();
  });

  it("开关开后：静态示例正常返回", async () => {
    setAdsEnabled(true);
    expect(isAdsEnabled()).toBe(true);
    const ad = await getAdForSlot("B", "zh-CN");
    expect(ad).not.toBeNull();
    expect(ad!.id).toBe("sample-ad-test-b");
    expect(ad!.title).toBe("测试示例广告：首页 Banner");
    expect(ad!.targetUrl).toBe("https://example.invalid/ads-test-b");
    expect(ad!.slotCode).toBe("B");
  });

  it("开关可逆：开后投放、关回后再次停投", async () => {
    setAdsEnabled(true);
    expect(await getAdForSlot("B", "zh-CN")).not.toBeNull();
    setAdsEnabled(false);
    expect(isAdsEnabled()).toBe(false);
    expect(await getAdForSlot("B", "zh-CN")).toBeNull();
  });

  it("开启态排除：excludeCreativeIds 含示例 id 时返回 null", async () => {
    setAdsEnabled(true);
    const ad = await getAdForSlot("B", "zh-CN", { excludeCreativeIds: ["sample-ad-test-b"] });
    expect(ad).toBeNull();
  });

  it("开启态无示例的位：slot A 返回 null（不编造）", async () => {
    setAdsEnabled(true);
    const ad = await getAdForSlot("A", "zh-CN");
    expect(ad).toBeNull();
  });
});
