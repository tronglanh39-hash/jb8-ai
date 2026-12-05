/**
 * 社区帖子缩略图边缘裁切回归（2026-12-02，390px 抽查 + 桌面复现）。
 * 根因：列表单张 `aspect-[16/9] max-h-64 object-cover`——桌面列宽 866px 时
 * 16:9 盒应高 487px，被 max-h-64 压到 256px，object-cover 上下各裁
 * 115.6px（共 47% 高度；dex-vs-cex.svg 的 ⇄ 箭头与底部标题全被裁掉）；
 * 多张 `aspect-[4/3] object-cover` 对 16:9 配图左右裁切（390px 两列
 * 每边约 26.3px）。390px 单张实测零裁切（324×182 恰为 16:9）。
 * 修复：列表单张去 max-h-64、多张改 16:9；详情多张改 16:9（单张本就是
 * object-contain，无裁切，不动）。站内 6 张社区配图均为 800×450（16:9）。
 * 实测数据：/tmp/community-crop-probe/probe.json。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

// object-cover 下每边裁切量（CSS px）：content 按 max(宽比, 高比) 缩放后超出盒子的部分对半分。
function coverCrop(boxW: number, boxH: number, natW: number, natH: number) {
  const scale = Math.max(boxW / natW, boxH / natH);
  return {
    x: Math.max(0, (natW * scale - boxW) / 2),
    y: Math.max(0, (natH * scale - boxH) / 2),
  };
}

describe("社区缩略图不裁切（16:9 配图）", () => {
  it("列表 PostImages：单张无 max-h 压高、多张也是 16:9", () => {
    const src = read("app/[locale]/community/page.tsx");
    expect(src).not.toContain("max-h-64");
    expect(src).not.toContain("aspect-[4/3]");
    expect(src).toContain("object-cover aspect-[16/9]");
  });

  it("详情页：多张 16:9，单张仍为 object-contain", () => {
    const src = read("app/[locale]/community/[id]/page.tsx");
    expect(src).not.toContain("aspect-[4/3]");
    expect(src).toContain("aspect-[16/9] object-cover");
    expect(src).toContain("max-h-[32rem] object-contain");
  });

  it("裁切量算式：修前桌面单张上下各裁 115.6px，修后 16:9 盒零裁切", () => {
    // 修前实测：390px 盒 324×182 零裁切；桌面 866×256 上下各裁 115.6px。
    expect(coverCrop(324, 182, 800, 450).y).toBeLessThanOrEqual(0.2);
    expect(coverCrop(866, 256, 800, 450).y).toBeCloseTo(115.6, 0);
    // 修后：盒子恒为 16:9，任意宽度零裁切。
    for (const [w, h] of [[320, 180], [864, 486], [160, 90]] as const) {
      const c = coverCrop(w, h, 800, 450);
      expect(c.x).toBeLessThanOrEqual(0.01);
      expect(c.y).toBeLessThanOrEqual(0.01);
    }
    // 修前多张 4:3 盒（390px 两列约 158 宽）左右各裁约 26.3px；修后 16:9 盒零裁切。
    expect(coverCrop(158, 118.5, 800, 450).x).toBeCloseTo(26.3, 0);
    const fixed = coverCrop(158, 88.875, 800, 450);
    expect(fixed.x).toBeLessThanOrEqual(0.01);
    expect(fixed.y).toBeLessThanOrEqual(0.01);
  });
});
