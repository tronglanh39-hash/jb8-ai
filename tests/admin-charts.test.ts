/**
 * 后台可视化纯函数用例（lib/admin-charts.ts）。
 * 只测纯几何/数值逻辑，不挂载 React（vitest 默认 node 环境）。
 */
import { describe, expect, it } from "vitest";
import {
  barWidths,
  donutSegments,
  donutSlicePath,
  funnelWidths,
  linePoints,
  lineTicks,
  niceCeil,
  pct,
  polar,
} from "@/lib/admin-charts";

describe("polar", () => {
  it("0° 为正上方", () => {
    const p = polar(100, 100, 80, 0);
    expect(p.x).toBeCloseTo(100);
    expect(p.y).toBeCloseTo(20);
  });
  it("90° 为正右方", () => {
    const p = polar(100, 100, 80, 90);
    expect(p.x).toBeCloseTo(180);
    expect(p.y).toBeCloseTo(100);
  });
});

describe("donutSegments", () => {
  it("两段 50/50 平分 360°，首段从 0° 起", () => {
    const segs = donutSegments([
      { label: "A", value: 1 },
      { label: "B", value: 1 },
    ]);
    expect(segs).toHaveLength(2);
    expect(segs[0].startAngle).toBe(0);
    expect(segs[0].endAngle).toBeCloseTo(180);
    expect(segs[1].startAngle).toBeCloseTo(180);
    expect(segs[1].endAngle).toBeCloseTo(360);
    expect(segs[0].fraction).toBeCloseTo(0.5);
    expect(segs[0].path).toContain("A 80 80");
  });
  it("单段 100% 标记 full，不生成 path", () => {
    const segs = donutSegments([{ label: "全部", value: 5 }]);
    expect(segs).toHaveLength(1);
    expect(segs[0].full).toBe(true);
    expect(segs[0].path).toBe("");
  });
  it("total 为 0 返回空数组", () => {
    expect(donutSegments([])).toEqual([]);
    expect(
      donutSegments([
        { label: "A", value: 0 },
        { label: "B", value: 0 },
      ]),
    ).toEqual([]);
  });
  it("value<=0 的段不画弧", () => {
    const segs = donutSegments([
      { label: "A", value: 3 },
      { label: "B", value: 0 },
    ]);
    expect(segs).toHaveLength(1);
    expect(segs[0].label).toBe("A");
  });
  it("大弧段 largeArc 为 true", () => {
    const segs = donutSegments([
      { label: "A", value: 3 },
      { label: "B", value: 1 },
    ]);
    expect(segs[0].largeArc).toBe(true);
    expect(segs[1].largeArc).toBe(false);
  });
  it("配色按 CHART_PALETTE 顺序取", () => {
    const segs = donutSegments([
      { label: "A", value: 1 },
      { label: "B", value: 1 },
    ]);
    expect(segs[0].color).toBe("#7C5CFF");
    expect(segs[1].color).toBe("#7cc4ff");
  });
});

describe("donutSlicePath", () => {
  it("生成闭合 path（M + 外弧 + L + 内弧 + Z）", () => {
    const p = donutSlicePath(100, 100, 80, 52, 0, 90);
    expect(p.startsWith("M ")).toBe(true);
    expect(p.endsWith(" Z")).toBe(true);
    expect(p).toContain("A 80 80 0 0 1");
    expect(p).toContain("A 52 52 0 0 0");
  });
});

describe("linePoints", () => {
  it("空数组返回 []", () => {
    expect(linePoints([], 640, 180)).toEqual([]);
  });
  it("最大值贴顶、0 值贴底、x 等距", () => {
    const pts = linePoints([0, 50, 100], 640, 180);
    expect(pts).toHaveLength(3);
    expect(pts[0].y).toBeGreaterThan(pts[2].y);
    expect(pts[2].y).toBeCloseTo(8);
    expect(pts[0].y).toBeCloseTo(180 - 20);
    expect(pts[1].x - pts[0].x).toBeCloseTo(pts[2].x - pts[1].x);
  });
  it("全 0 不 NaN（max 兜底 1）", () => {
    const pts = linePoints([0, 0], 640, 180);
    expect(pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
  });
  it("maxOverride：峰值 53 按 100 缩放，不贴顶（与 niceCeil 网格线同一刻度）", () => {
    const pts = linePoints([0, 53], 640, 180, 8, 8, 20, 36, 100);
    expect(pts).toHaveLength(2);
    // 53/100 处：y = 8 + 152 - 53/100*152 ≈ 79.4，不在顶线 8 上。
    expect(pts[1].y).toBeCloseTo(8 + 152 - (53 / 100) * 152, 0);
    // 不传 maxOverride 时 53 就是最大值，应贴顶。
    expect(linePoints([0, 53], 640, 180)[1].y).toBeCloseTo(8);
  });
});

describe("niceCeil", () => {
  it("1/2/5/10 进位", () => {
    expect(niceCeil(0)).toBe(1);
    expect(niceCeil(1)).toBe(1);
    expect(niceCeil(3)).toBe(5);
    expect(niceCeil(7)).toBe(10);
    expect(niceCeil(42)).toBe(50);
    expect(niceCeil(101)).toBe(200);
    expect(niceCeil(1000)).toBe(1000);
  });
});

describe("lineTicks", () => {
  it("max=5 时中值取整为 3，不出 2.5（users 注册趋势图线上实测）", () => {
    expect(lineTicks(5)).toEqual([0, 3, 5]);
  });
  it("max=2/10/50 均为整数三档", () => {
    expect(lineTicks(2)).toEqual([0, 1, 2]);
    expect(lineTicks(10)).toEqual([0, 5, 10]);
    expect(lineTicks(50)).toEqual([0, 25, 50]);
  });
  it("max<=1 只出 [0, 1] 两档，不重复", () => {
    expect(lineTicks(1)).toEqual([0, 1]);
    expect(lineTicks(0)).toEqual([0, 1]);
  });
});

describe("barWidths", () => {
  it("相对最大值百分比", () => {
    expect(barWidths([10, 5, 0])).toEqual([100, 50, 0]);
  });
  it("全 0 返回全 0", () => {
    expect(barWidths([0, 0])).toEqual([0, 0]);
  });
});

describe("funnelWidths", () => {
  it("相对第一步递减", () => {
    expect(funnelWidths([100, 50, 25])).toEqual([100, 50, 25]);
  });
  it("第一步为 0 返回全 0", () => {
    expect(funnelWidths([0, 0])).toEqual([0, 0]);
  });
  it("空数组返回 []", () => {
    expect(funnelWidths([])).toEqual([]);
  });
});

describe("pct", () => {
  it("保留 1 位小数", () => {
    expect(pct(1, 3)).toBe(33.3);
    expect(pct(1, 2)).toBe(50);
  });
  it("total 为 0 返回 0", () => {
    expect(pct(5, 0)).toBe(0);
  });
});
