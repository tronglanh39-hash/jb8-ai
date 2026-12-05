/**
 * 地球仪 K5-B 定向测试：WebP 主用 + JPG/PNG 回退、512 预览占位、
 * 真懒加载分批时序、uploads 校验放宽（preview 子路径 + WebP 全尺寸键）。
 * 纯函数 + 源码断言；不依赖 WebGL / DOM；GlobeStage 组件本身由 cf:preview 实拍验证。
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  GLOBE_LAZY_TEXTURE_ORDER,
  GLOBE_TEXTURE_FALLBACK_URLS,
  GLOBE_TEXTURE_PREVIEW_URLS,
  GLOBE_TEXTURE_URLS,
  globeTextureCandidates,
  loadGlobeTexturesLazily,
  scheduleIdleTask,
  type GlobeTextureKind,
} from "@/components/globe/GlobeStage";

const KINDS: GlobeTextureKind[] = ["day", "night", "water", "clouds", "normal"];
const LEGACY_EXT: Record<GlobeTextureKind, string> = {
  day: "jpg",
  night: "jpg",
  water: "png",
  clouds: "png",
  normal: "png",
};

describe("WebP 主用 + JPG/PNG 回退（URL 常量）", () => {
  it("5 张全尺寸主用地址均为 WebP（K5-A 已落 R2 的键）", () => {
    for (const kind of KINDS) {
      expect(GLOBE_TEXTURE_URLS[kind]).toBe(
        `/api/uploads/file/uploads/globe/earth-${kind}-4k.webp`,
      );
    }
  });

  it("回退地址为原 JPG/PNG 键（day/night 用 jpg，其余用 png）", () => {
    for (const kind of KINDS) {
      expect(GLOBE_TEXTURE_FALLBACK_URLS[kind]).toBe(
        `/api/uploads/file/uploads/globe/earth-${kind}-4k.${LEGACY_EXT[kind]}`,
      );
    }
  });

  it("512 预览地址为 preview 子路径的 WebP（K5-A 已落 R2 的键）", () => {
    for (const kind of KINDS) {
      expect(GLOBE_TEXTURE_PREVIEW_URLS[kind]).toBe(
        `/api/uploads/file/uploads/globe/preview/earth-${kind}-512.webp`,
      );
    }
  });

  it("候选顺序：WebP 在前、原图回退在后；主备相同时去重为一张", () => {
    expect(globeTextureCandidates("day")).toEqual([
      "/api/uploads/file/uploads/globe/earth-day-4k.webp",
      "/api/uploads/file/uploads/globe/earth-day-4k.jpg",
    ]);
    expect(globeTextureCandidates("clouds")).toEqual([
      "/api/uploads/file/uploads/globe/earth-clouds-4k.webp",
      "/api/uploads/file/uploads/globe/earth-clouds-4k.png",
    ]);
    expect(
      globeTextureCandidates("day", GLOBE_TEXTURE_URLS, GLOBE_TEXTURE_URLS),
    ).toEqual(["/api/uploads/file/uploads/globe/earth-day-4k.webp"]);
  });
});

describe("懒加载分批时序（G5 修复）", () => {
  it("懒加载顺序：夜 → 水 → 法线 → 云层；云层单张最大，最后拉；日间不在懒加载之列", () => {
    expect(GLOBE_LAZY_TEXTURE_ORDER).toEqual(["night", "water", "normal", "clouds"]);
    expect(GLOBE_LAZY_TEXTURE_ORDER.at(-1)).toBe("clouds");
    expect(GLOBE_LAZY_TEXTURE_ORDER).not.toContain("day");
    expect(new Set(GLOBE_LAZY_TEXTURE_ORDER).size).toBe(4);
  });

  it("逐张拉取：下一张只在上一张 settle 后才调度，不齐发", async () => {
    const started: GlobeTextureKind[] = [];
    const deferred: { resolve: () => void } = { resolve: () => {} };
    const firstDone = new Promise<void>((r) => {
      deferred.resolve = r;
    });
    const loadOne = vi.fn((kind: GlobeTextureKind) => {
      started.push(kind);
      if (kind === "night") return firstDone;
      return Promise.resolve();
    });
    // 同步调度器：调度即执行，便于断言“未 settle 就不拉下一张”。
    const scheduleNow = (fn: () => void) => fn();
    loadGlobeTexturesLazily([...GLOBE_LAZY_TEXTURE_ORDER], loadOne, scheduleNow);
    expect(started).toEqual(["night"]);
    expect(loadOne).toHaveBeenCalledTimes(1);
    deferred.resolve();
    await firstDone;
    // 让 .catch/.finally 链的微任务全部排空（每跳 2–3 个 tick）
    await new Promise((r) => setTimeout(r, 0));
    expect(started).toEqual(["night", "water", "normal", "clouds"]);
    expect(loadOne).toHaveBeenCalledTimes(4);
  });

  it("单张失败不堵后续：reject 后仍继续拉下一张", async () => {
    const started: GlobeTextureKind[] = [];
    const loadOne = vi.fn((kind: GlobeTextureKind) => {
      started.push(kind);
      if (kind === "water") return Promise.reject(new Error("404"));
      return Promise.resolve();
    });
    const scheduleNow = (fn: () => void) => fn();
    loadGlobeTexturesLazily([...GLOBE_LAZY_TEXTURE_ORDER], loadOne, scheduleNow);
    await new Promise((r) => setTimeout(r, 0));
    expect(started).toEqual(["night", "water", "normal", "clouds"]);
  });

  it("取消后不再拉下一张", async () => {
    const started: GlobeTextureKind[] = [];
    const deferred: { resolve: () => void } = { resolve: () => {} };
    const firstDone = new Promise<void>((r) => {
      deferred.resolve = r;
    });
    const loadOne = vi.fn((kind: GlobeTextureKind) => {
      started.push(kind);
      return kind === "night" ? firstDone : Promise.resolve();
    });
    const scheduleNow = (fn: () => void) => fn();
    const cancel = loadGlobeTexturesLazily(
      [...GLOBE_LAZY_TEXTURE_ORDER],
      loadOne,
      scheduleNow,
    );
    expect(started).toEqual(["night"]);
    cancel();
    deferred.resolve();
    await firstDone;
    await Promise.resolve();
    await Promise.resolve();
    expect(started).toEqual(["night"]);
  });

  it("scheduleIdleTask：无 requestIdleCallback 时走 setTimeout 兜底，可取消", () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn();
      const cancel = scheduleIdleTask(fn);
      expect(fn).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(fn).toHaveBeenCalledTimes(1);
      const fn2 = vi.fn();
      const cancel2 = scheduleIdleTask(fn2);
      cancel2();
      vi.runAllTimers();
      expect(fn2).not.toHaveBeenCalled();
      void cancel;
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("uploads 校验放宽（K5-B）", () => {
  it("5 个 WebP 全尺寸键 + 5 个 512 预览键放行；.. 越界与非常规键拒绝", async () => {
    const lib = await import("@/lib/uploads");
    for (const kind of KINDS) {
      expect(lib.isValidUploadKey(`uploads/globe/earth-${kind}-4k.webp`)).toBe(true);
      expect(
        lib.isValidUploadKey(`uploads/globe/preview/earth-${kind}-512.webp`),
      ).toBe(true);
    }
    // 既有 JPG/PNG 键仍放行（回退链路依赖）
    for (const kind of KINDS) {
      expect(
        lib.isValidUploadKey(`uploads/globe/earth-${kind}-4k.${LEGACY_EXT[kind]}`),
      ).toBe(true);
    }
    // 分档收紧：day/night 不认 png，water/clouds/normal 不认 jpg
    expect(lib.isValidUploadKey("uploads/globe/earth-day-4k.png")).toBe(false);
    expect(lib.isValidUploadKey("uploads/globe/earth-water-4k.jpg")).toBe(false);
    expect(lib.isValidUploadKey("uploads/globe/earth-clouds-4k.jpg")).toBe(false);
    // 预览键形收紧：非常规尺寸/后缀/未知名拒绝
    expect(lib.isValidUploadKey("uploads/globe/preview/earth-day-1024.webp")).toBe(false);
    expect(lib.isValidUploadKey("uploads/globe/preview/earth-moon-512.webp")).toBe(false);
    expect(lib.isValidUploadKey("uploads/globe/preview/earth-day-512.jpg")).toBe(false);
    expect(lib.isValidUploadKey("uploads/globe/preview/earth-day-512.png")).toBe(false);
    expect(lib.isValidUploadKey("uploads/globe/preview/earth-day-512.webp.exe")).toBe(false);
    // .. 越界拒绝
    expect(
      lib.isValidUploadKey("uploads/globe/preview/../earth-day-4k.webp"),
    ).toBe(false);
    expect(
      lib.isValidUploadKey("uploads/globe/preview/earth-day-512.webp/../../etc/passwd"),
    ).toBe(false);
    // 预览键经 isSafeImageUrl 同样放行
    expect(
      lib.isSafeImageUrl("/api/uploads/file/uploads/globe/preview/earth-day-512.webp"),
    ).toBe(true);
    expect(
      lib.isSafeImageUrl("/api/uploads/file/uploads/globe/earth-day-4k.webp"),
    ).toBe(true);
  });
});

describe("源码断言：贴图加载段确为真懒加载", () => {
  const src = readFileSync(
    path.join(process.cwd(), "components/globe/GlobeStage.tsx"),
    "utf8",
  );

  it("含 requestIdleCallback 调度，不再 Promise.all 齐发贴图", () => {
    expect(src).toContain("requestIdleCallback");
    // 只禁调用形式 Promise.all([，注释里的“不用 Promise.all 齐发”说明文字不在此列
    expect(src).not.toContain("Promise.all([");
    expect(src).not.toContain("Promise.all(");
  });

  it("日间预览先于全尺寸加载：预览调用在全尺寸调用之前", () => {
    const previewAt = src.indexOf("loadTexture(texturePreviews.day");
    const fullAt = src.indexOf('loadTextureWithFallback("day"');
    expect(previewAt).toBeGreaterThan(-1);
    expect(fullAt).toBeGreaterThan(-1);
    expect(previewAt).toBeLessThan(fullAt);
  });

  it("懒加载走分批 helper 与顺序常量（云层最后）", () => {
    expect(src).toContain("loadGlobeTexturesLazily(");
    expect(src).toContain("GLOBE_LAZY_TEXTURE_ORDER");
    expect(src).toContain("scheduleIdleTask");
  });
});
