/**
 * Logo 替换轮 B 组单测：manifest 接线、尺寸表、staging 判定。
 * 锚定重制轮 + 浏览器下载整合后清单（ready 40 / text_chip 3 / quality_insufficient 0 /
 * restricted 0），2026-12-03 视觉修复打包 lane OKX 翻为 ready 后为 ready 41 / text_chip 2；
 * 2026-12-10 XVideos 翻为 ready 后为 ready 42 / text_chip 2（生产 #18 两轮实测空白，
 * 旧 SVG 用 <style> class 填色且无内在尺寸，渲染为透明 PNG）：
 * 非 ready 品牌绝不走新 PNG；尺寸一律取实测包围盒，
 * 不谎报画布尺寸；text_chip 品牌不走图片，走纯文字 chip。
 */
import { describe, expect, it } from "vitest";
import {
  LOGO_MANIFEST,
  getLogoEntry,
  getLogoTextChip,
  logoManifestCounts,
  logoNeedsLightChip,
  logoNeedsTextChip,
  resolveLogoPath,
} from "@/lib/logo-manifest";
import { getLogoDims } from "@/lib/logo-dims";
import { IS_STAGING_BUILD } from "@/lib/staging";
import { isStagingServer } from "@/lib/staging-server";

describe("logo-manifest", () => {
  it("counts match the verified remake-round + browser-download inventory (42 / 2 / 0 / 0)", () => {
    expect(logoManifestCounts()).toEqual({
      ready: 42,
      quality_insufficient: 0,
      restricted: 0,
      text_chip: 2,
    });
  });

  it("ready brands resolve to the new PNG, D1 logo_path untouched", () => {
    expect(resolveLogoPath("uniswap", "/platforms/uniswap.svg")).toBe("/platforms/uniswap.png");
    expect(resolveLogoPath("aster", "/platforms/aster.svg")).toBe("/platforms/aster.png");
    expect(resolveLogoPath("jupiter", "/platforms/jupiter.svg")).toBe("/platforms/jupiter.png");
    expect(resolveLogoPath("coinbase", "/platforms/coinbase.svg")).toBe("/platforms/coinbase.png");
    expect(resolveLogoPath("pancakeswap", "/platforms/pancakeswap.svg")).toBe("/platforms/pancakeswap.png");
    // Remake round: 7 formerly insufficient brands now ship a new PNG.
    expect(resolveLogoPath("binance", "/platforms/binance.svg")).toBe("/platforms/binance.png");
    expect(resolveLogoPath("bybit", "/platforms/bybit.svg")).toBe("/platforms/bybit.png");
    expect(resolveLogoPath("bingx", "/platforms/bingx.svg")).toBe("/platforms/bingx.png");
    expect(resolveLogoPath("bc-game", "/platforms/bc-game.svg")).toBe("/platforms/bc-game.png");
    expect(resolveLogoPath("stake", "/platforms/stake.svg")).toBe("/platforms/stake.png");
    expect(resolveLogoPath("roobet", "/platforms/roobet.svg")).toBe("/platforms/roobet.png");
    expect(resolveLogoPath("gate-io", "/platforms/gate-io.svg")).toBe("/platforms/gate-io.png");
    // Browser-download integration: 3 formerly text-chip brands now ship a PNG.
    expect(resolveLogoPath("duelbits", "/platforms/duelbits.svg")).toBe("/platforms/duelbits.png");
    expect(resolveLogoPath("sportsbet", "/platforms/sportsbet.svg")).toBe(
      "/platforms/sportsbet.png",
    );
    expect(resolveLogoPath("dexsport", "/platforms/dexsport.svg")).toBe("/platforms/dexsport.png");
    // Visual-fix pack 2026-12-03: OKX official black wordmark (Wikimedia Commons
    // File:OKX logo.svg) rendered to a transparent PNG, needs a light chip.
    expect(resolveLogoPath("okx", "/platforms/okx.svg")).toBe("/platforms/okx.png");
    expect(logoNeedsLightChip("okx", "/platforms/okx.svg")).toBe(true);
    expect(logoNeedsTextChip("okx")).toBe(false);
    // 2026-12-10 XVideos 翻为 ready：生产 #18 两轮浏览器实测卡片 logo 空白，
    // 旧 SVG 用 <style> class 填色且无 width/height 内在尺寸；官方白字版渲染为
    // 透明 PNG（1441×322），白字需深色底，不垫白瓷砖，不走纯文字 chip。
    expect(resolveLogoPath("xvideos", "/platforms/xvideos.svg")).toBe("/platforms/xvideos.png");
    expect(logoNeedsLightChip("xvideos", "/platforms/xvideos.svg")).toBe(false);
    expect(logoNeedsTextChip("xvideos")).toBe(false);
    expect(getLogoEntry("xvideos")?.background).toBe("transparent");
  });

  it("text-chip brands resolve to the old SVG path (the chip is rendered by the component, not an image)", () => {
    for (const slug of ["rollbit", "paradex"]) {
      expect(resolveLogoPath(slug, `/platforms/${slug}.svg`)).toBe(`/platforms/${slug}.svg`);
    }
  });

  it("no brand is left quality-insufficient after the remake round", () => {
    for (const entry of Object.values(LOGO_MANIFEST)) {
      expect(entry.status).not.toBe("quality_insufficient");
    }
  });

  it("slugs outside the manifest pass the stored logo_path through", () => {
    expect(resolveLogoPath("missav", "/platforms/missav.svg")).toBe("/platforms/missav.svg");
    expect(resolveLogoPath("unknown-slug", undefined)).toBe("/platforms/unknown-slug.svg");
    expect(resolveLogoPath("unknown-slug", "https://example.com/x.png")).toBe(
      "https://example.com/x.png",
    );
  });

  it("the 8 formerly baked-background old files are all superseded", () => {
    // 7 of the 8 now ship a new transparent PNG (background describes the new file).
    for (const slug of ["bingx", "bybit", "gate-io", "roobet", "stake", "duelbits", "sportsbet"]) {
      const entry = getLogoEntry(slug);
      expect(entry?.status).toBe("ready");
      expect(entry?.background).toBe("transparent");
    }
    // The other 1 went to the text chip; its baked background survives only
    // as an archive value on the (unrendered) old file.
    for (const slug of ["rollbit"]) {
      const entry = getLogoEntry(slug);
      expect(entry?.status).toBe("text_chip");
      expect(entry?.background).not.toBe("transparent");
    }
    // Ready set is fully transparent: no baked-rectangle handling needed at render.
    for (const [slug, entry] of Object.entries(LOGO_MANIFEST)) {
      if (entry.status === "ready") {
        expect(entry.background, slug).toBe("transparent");
      }
    }
  });

  it("dark-wordmark ready brands need a light chip on dark surfaces; white ones do not", () => {
    expect(logoNeedsLightChip("uniswap", "/platforms/uniswap.svg")).toBe(true);
    expect(logoNeedsLightChip("bitget", "/platforms/bitget.svg")).toBe(true);
    expect(logoNeedsLightChip("metamask", "/platforms/metamask.svg")).toBe(true);
    expect(logoNeedsLightChip("aster", "/platforms/aster.svg")).toBe(false);
    expect(logoNeedsLightChip("jupiter", "/platforms/jupiter.svg")).toBe(false);
    expect(logoNeedsLightChip("betfury", "/platforms/betfury.svg")).toBe(false);
    expect(logoNeedsLightChip("pancakeswap", "/platforms/pancakeswap.svg")).toBe(false);
    // Remake round: gate-io ships a dark wordmark, so it needs a light chip.
    expect(logoNeedsLightChip("gate-io", "/platforms/gate-io.svg")).toBe(true);
    // Visual-fix pack 2026-12-03: OKX ships the official black wordmark, needs a light chip.
    expect(logoNeedsLightChip("okx", "/platforms/okx.svg")).toBe(true);
    // Non-ready brands never need a chip (they keep the old SVG rendering).
    expect(logoNeedsLightChip("paradex", "/platforms/paradex.svg")).toBe(false);
    expect(logoNeedsLightChip("missav", "/platforms/missav.svg")).toBe(false);
  });

  it("text-chip brands expose their chip colors; other brands do not", () => {
    expect(logoNeedsTextChip("okx")).toBe(false);
    expect(logoNeedsTextChip("rollbit")).toBe(true);
    expect(logoNeedsTextChip("paradex")).toBe(true);
    // Browser-download integration flipped these three from chip to PNG.
    expect(logoNeedsTextChip("duelbits")).toBe(false);
    expect(logoNeedsTextChip("dexsport")).toBe(false);
    expect(logoNeedsTextChip("sportsbet")).toBe(false);
    expect(logoNeedsTextChip("binance")).toBe(false);
    expect(logoNeedsTextChip("uniswap")).toBe(false);
    expect(logoNeedsTextChip("missav")).toBe(false);
    expect(getLogoTextChip("rollbit")).toEqual({ background: "#FFFC39", color: "#000000" });
    expect(getLogoTextChip("okx")).toBeUndefined();
    expect(getLogoTextChip("binance")).toBeUndefined();
  });
});

describe("logo-dims", () => {
  it("new PNG dims are the measured visible bounding boxes, not the 1024x640 canvas", () => {
    expect(getLogoDims("/platforms/uniswap.png")).toEqual({ width: 900, height: 219 });
    expect(getLogoDims("/platforms/bybit.png")).toEqual({ width: 915, height: 327 });
    expect(getLogoDims("/platforms/binance.png")).toEqual({ width: 358, height: 72 });
    expect(getLogoDims("/platforms/bc-game.png")).toEqual({ width: 304, height: 80 });
    expect(getLogoDims("/platforms/stake.png")).toEqual({ width: 900, height: 447 });
    expect(getLogoDims("/platforms/coinbase.png")).toEqual({ width: 475, height: 500 });
    expect(getLogoDims("/platforms/okx.png")).toEqual({ width: 916, height: 269 });
    expect(getLogoDims("/platforms/xvideos.png")).toEqual({ width: 1441, height: 322 });
  });

  it("SVG dims are unchanged (odd ratios + 480x160 default)", () => {
    expect(getLogoDims("/platforms/okx.svg")).toEqual({ width: 480, height: 160 });
    expect(getLogoDims("/platforms/xnxx.png")).toEqual({ width: 524, height: 100 });
    expect(getLogoDims("/platforms/unknown.svg")).toEqual({ width: 480, height: 160 });
    expect(getLogoDims(undefined)).toEqual({ width: 480, height: 160 });
  });
});

describe("staging flags", () => {
  it("staging build flag is off without NEXT_PUBLIC_STAGING", () => {
    expect(IS_STAGING_BUILD).toBe(false);
  });

  it("server staging flag is off outside a staging worker", () => {
    expect(isStagingServer()).toBe(false);
  });
});
