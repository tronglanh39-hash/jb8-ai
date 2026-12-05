/**
 * 平台详情软 404 回归测试（2026-12-02 CoinEx 软 404 修复）。
 * 根因：app/[locale]/platform/[slug]/loading.tsx 把详情页包进 Suspense 边界，
 * 文档先以 HTTP 200 流出骨架屏，页内 notFound() 只能经 flight 载荷送达
 * 404 界面、改不了已发出的状态码。修复：[slug]/layout.tsx 在边界之外
 * 先查平台，不存在直接 notFound()，此时仍在首屏渲染阶段，Next 返回
 * 真 HTTP 404。真实 HTTP 状态由 cf:preview 实测
 * （见 data-files/coinex-soft404-20261202/NOTES.md）。
 */
import { describe, expect, it, vi, beforeEach } from "vitest";

// next/navigation：notFound 抛错供断言（tests/i18n-c-community.test.ts:44 同款）。
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

// app/[locale]/layout 会 import rtl.css，测试里只用 asLocale（同款 mock）。
vi.mock("@/app/[locale]/layout", () => ({
  asLocale: (value: string) =>
    ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"].includes(value)
      ? (value as "zh-CN")
      : "zh-CN",
}));

const getPlatformMock = vi.fn();
vi.mock("@/lib/content", () => ({
  getPlatform: (...args: unknown[]) => getPlatformMock(...args),
}));

import PlatformSlugLayout from "@/app/[locale]/platform/[slug]/layout";

describe("platform [slug] layout 404", () => {
  beforeEach(() => {
    getPlatformMock.mockReset();
  });

  it("未知 slug 调 notFound，不渲染 children", async () => {
    getPlatformMock.mockResolvedValue(null);
    await expect(
      PlatformSlugLayout({
        children: "CHILDREN",
        params: Promise.resolve({ locale: "zh-CN", slug: "coinex" }),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
    expect(getPlatformMock).toHaveBeenCalledWith("zh-CN", "coinex");
  });

  it("查库抛错按不存在处理，调 notFound", async () => {
    getPlatformMock.mockRejectedValue(new Error("D1 down"));
    await expect(
      PlatformSlugLayout({
        children: "CHILDREN",
        params: Promise.resolve({ locale: "en", slug: "zzz-nope-slug" }),
      }),
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("已知 slug 原样渲染 children", async () => {
    getPlatformMock.mockResolvedValue({ slug: "binance" });
    const out = (await PlatformSlugLayout({
      children: "CHILDREN",
      params: Promise.resolve({ locale: "en", slug: "binance" }),
    })) as unknown as { props: { children: unknown } };
    expect(out.props.children).toBe("CHILDREN");
    expect(getPlatformMock).toHaveBeenCalledWith("en", "binance");
  });
});
