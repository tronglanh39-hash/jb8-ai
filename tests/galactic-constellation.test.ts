/**
 * GALACTIC ATLAS 任务 B — Hero 星图导航语言纯逻辑断言。
 *
 * 只测纯逻辑模块 lib/galactic.ts（不挂 WebGL、不碰 DOM）：
 * 布局确定性 + 锚点/航道结构 + 颜色取 token + 归一化投影 +
 * 贝塞尔航道采样 + 三档链点星 + 共用降级逻辑 + M10 红线
 * （星图绝不含任何链节点/链数据）。
 * 组件本身（ConstellationMap.tsx）由 harness 实拍验证
 * （桌面 1440 + 手机 390，截图见检查点）。
 */
import { describe, expect, it } from "vitest";
import {
  CONSTELLATION_LAYOUT_NARROW,
  CONSTELLATION_LAYOUT_WIDE,
  CONSTELLATION_WIDE_ASPECT,
  LANE_LINK_STARS,
  getConstellationLayout,
  getConstellationNode,
  laneLinkStarPositions,
  laneSeed,
  nodeColorHex,
  projectNormalized,
  sampleLaneCurve,
  seededRandom,
} from "@/lib/galactic";
import {
  GALAXY_COLORS,
  resolveGalaxyIntensity,
  shouldRenderStatic,
} from "@/components/galactic/galactic.config";

const LAYOUTS = [CONSTELLATION_LAYOUT_WIDE, CONSTELLATION_LAYOUT_NARROW];

/** 21 链 id（ChainId20 全部成员）：星图里一个都不许出现。 */
const CHAIN_IDS = [
  "btc", "eth", "tron", "bsc", "solana", "ton", "arbitrum", "optimism",
  "polygon", "base", "avalanche", "cosmos", "sui", "aptos", "near",
  "polkadot", "litecoin", "dogecoin", "xrp", "cardano", "stellar",
];

describe("布局结构", () => {
  it("宽/窄两档节点 id 唯一、坐标在容器内", () => {
    for (const layout of LAYOUTS) {
      const ids = layout.nodes.map((n) => n.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const n of layout.nodes) {
        expect(n.nx).toBeGreaterThanOrEqual(0);
        expect(n.nx).toBeLessThanOrEqual(1);
        expect(n.ny).toBeGreaterThanOrEqual(0);
        expect(n.ny).toBeLessThanOrEqual(1);
        expect(n.size).toBeGreaterThan(0);
      }
    }
  });

  it("每条航道两端都是已存在的节点，且只允许 guide（装饰引导）", () => {
    for (const layout of LAYOUTS) {
      for (const lane of layout.lanes) {
        expect(getConstellationNode(layout, lane.from)).toBeDefined();
        expect(getConstellationNode(layout, lane.to)).toBeDefined();
        expect(lane.from).not.toBe(lane.to);
        expect(lane.kind).toBe("guide");
        expect(lane.note).toContain("装饰引导、非数据关系");
      }
    }
  });

  it("同一布局重复取用结果完全相同（刷新不跳变）", () => {
    expect(getConstellationLayout(2.0)).toEqual(CONSTELLATION_LAYOUT_WIDE);
    expect(getConstellationLayout(2.0)).toEqual(getConstellationLayout(2.0));
    expect(getConstellationLayout(0.5)).toEqual(CONSTELLATION_LAYOUT_NARROW);
  });

  it("宽窄按宽高比 1.2 分界", () => {
    expect(CONSTELLATION_WIDE_ASPECT).toBe(1.2);
    expect(getConstellationLayout(1.2).variant).toBe("wide");
    expect(getConstellationLayout(1.19).variant).toBe("narrow");
    expect(getConstellationLayout(4.16).variant).toBe("wide"); // 桌面 1440×346
    expect(getConstellationLayout(0.9).variant).toBe("narrow"); // 手机 390×432
  });
});

describe("颜色取 token", () => {
  it("全部节点色键都是 GALAXY_COLORS 的键，色值与 token 一致", () => {
    for (const layout of LAYOUTS) {
      for (const n of layout.nodes) {
        expect(n.colorKey in GALAXY_COLORS).toBe(true);
        expect(nodeColorHex(n)).toBe(GALAXY_COLORS[n.colorKey]);
      }
    }
  });

  it("三张入口卡片锚点颜色与卡片色对应：社区紫、应用蓝、浏览器青绿", () => {
    const wide = CONSTELLATION_LAYOUT_WIDE;
    expect(nodeColorHex(getConstellationNode(wide, "card-community")!)).toBe(GALAXY_COLORS.dex);
    expect(nodeColorHex(getConstellationNode(wide, "card-apps")!)).toBe(GALAXY_COLORS.cex);
    expect(nodeColorHex(getConstellationNode(wide, "card-explorer")!)).toBe(GALAXY_COLORS.eco);
  });
});

describe("归一化投影", () => {
  it("中心 (0.5, 0.5) 恒映射到世界原点", () => {
    for (const aspect of [0.5, 1.2, 2.0, 4.16]) {
      expect(projectNormalized(0.5, 0.5, aspect)).toEqual({ x: 0, y: 0 });
    }
  });

  it("左右/上下对称，宽高比只影响横向跨度", () => {
    const left = projectNormalized(0, 0.5, 2.0);
    const right = projectNormalized(1, 0.5, 2.0);
    expect(left.x).toBeCloseTo(-right.x);
    expect(left.y).toBe(0);
    const top = projectNormalized(0.5, 0, 2.0);
    const bottom = projectNormalized(0.5, 1, 2.0);
    expect(top.y).toBeCloseTo(-bottom.y);
    expect(top.x).toBe(0);
    // 同一 ny 下，宽屏横向跨度大于窄屏；纵向跨度与宽高比无关。
    expect(Math.abs(projectNormalized(0, 0.5, 4.16).x)).toBeGreaterThan(
      Math.abs(projectNormalized(0, 0.5, 0.9).x),
    );
    expect(projectNormalized(0.5, 0, 4.16).y).toBeCloseTo(projectNormalized(0.5, 0, 0.9).y);
  });
});

describe("贝塞尔航道采样", () => {
  it("bow=0 时曲线退化为直线，端点精确", () => {
    const from = { nx: 0.1, ny: 0.2 };
    const to = { nx: 0.5, ny: 0.8 };
    const pts = sampleLaneCurve(from, to, 0, 8);
    expect(pts).toHaveLength(9);
    expect(pts[0]).toEqual(from);
    expect(pts[8]).toEqual(to);
    expect(pts[4].nx).toBeCloseTo(0.3);
    expect(pts[4].ny).toBeCloseTo(0.5);
  });

  it("bow 非零时曲线偏离直线（绕开前景元素）", () => {
    const from = { nx: 0.1, ny: 0.5 };
    const to = { nx: 0.9, ny: 0.5 };
    const straight = sampleLaneCurve(from, to, 0, 8);
    const bowed = sampleLaneCurve(from, to, 0.1, 8);
    expect(straight[4].ny).toBeCloseTo(0.5);
    expect(Math.abs(bowed[4].ny - 0.5)).toBeGreaterThan(0.05);
  });
});

describe("三档链点星", () => {
  it("每档数量 low 2 / med 4 / high 6，逐档递增", () => {
    expect(LANE_LINK_STARS).toEqual({ low: 2, med: 4, high: 6 });
  });

  it("同一航道、同一档位每次调用位置完全相同（刷新不跳变）", () => {
    for (const layout of LAYOUTS) {
      for (const lane of layout.lanes) {
        for (const tier of ["low", "med", "high"] as const) {
          const a = laneLinkStarPositions(lane, layout, tier);
          const b = laneLinkStarPositions(lane, layout, tier);
          expect(a).toEqual(b);
          expect(a).toHaveLength(LANE_LINK_STARS[tier]);
          for (const p of a) {
            expect(p.t).toBeGreaterThanOrEqual(0.15);
            expect(p.t).toBeLessThanOrEqual(0.85);
            expect(p.nx).toBeGreaterThanOrEqual(0);
            expect(p.nx).toBeLessThanOrEqual(1);
            expect(p.ny).toBeGreaterThanOrEqual(0);
            expect(p.ny).toBeLessThanOrEqual(1);
          }
        }
      }
    }
  });

  it("链点星落在航道贝塞尔曲线上", () => {
    const layout = CONSTELLATION_LAYOUT_WIDE;
    const lane = layout.lanes[0];
    const from = getConstellationNode(layout, lane.from)!;
    const to = getConstellationNode(layout, lane.to)!;
    const curve = sampleLaneCurve(from, to, lane.bow, 64);
    for (const p of laneLinkStarPositions(lane, layout, "med")) {
      const idx = Math.min(64, Math.max(0, Math.round(p.t * 64)));
      expect(p.nx).toBeCloseTo(curve[idx].nx, 10);
      expect(p.ny).toBeCloseTo(curve[idx].ny, 10);
    }
  });

  it("种子伪随机确定（同种子同序列）", () => {
    expect(laneSeed("lane-g1")).toBe(laneSeed("lane-g1"));
    expect(laneSeed("lane-g1")).not.toBe(laneSeed("lane-g2"));
    const r1 = seededRandom(42);
    const r2 = seededRandom(42);
    expect([r1(), r1(), r1()]).toEqual([r2(), r2(), r2()]);
  });
});

describe("共用降级与静态纪律（与任务 A 同款）", () => {
  it("低端自动降档：2 核降一档，4 核不降（任务 A 阈值修正后的口径）", () => {
    expect(resolveGalaxyIntensity("high", { hardwareConcurrency: 2 })).toBe("med");
    expect(resolveGalaxyIntensity("med", { hardwareConcurrency: 2 })).toBe("low");
    expect(resolveGalaxyIntensity("high", { hardwareConcurrency: 4 })).toBe("high");
    expect(resolveGalaxyIntensity("low", { hardwareConcurrency: 2 })).toBe("low");
  });

  it("减弱动效时只渲染一帧静态星图", () => {
    expect(shouldRenderStatic({ reducedMotion: true })).toBe(true);
    expect(shouldRenderStatic({ reducedMotion: false })).toBe(false);
    expect(shouldRenderStatic({})).toBe(false);
  });
});

describe("M10 红线：星图绝不含链", () => {
  it("锚点只允许导航锚点（搜索/三入口/留白），节点数克制", () => {
    for (const layout of LAYOUTS) {
      expect(layout.nodes.length).toBeLessThanOrEqual(12);
      for (const n of layout.nodes) {
        expect(["search", "community", "apps", "explorer", "margin"]).toContain(n.anchor);
      }
    }
  });

  it("布局序列化后不含任何 21 链 id（整词匹配）", () => {
    for (const layout of LAYOUTS) {
      const ids = [
        ...layout.nodes.map((n) => n.id),
        ...layout.lanes.map((l) => l.id),
        ...layout.lanes.map((l) => l.from),
        ...layout.lanes.map((l) => l.to),
      ];
      for (const chain of CHAIN_IDS) {
        expect(ids).not.toContain(chain);
      }
      // 特征链名在序列化文本里也不出现（排除 "base" 等短词误伤，只查长特征名）。
      const text = JSON.stringify(layout);
      for (const chain of ["solana", "arbitrum", "optimism", "polygon", "avalanche", "polkadot", "litecoin", "dogecoin", "cardano", "stellar", "cosmos", "aptos"]) {
        expect(text).not.toContain(chain);
      }
    }
  });

  it("全部航道都是装饰引导，不表达数据关系", () => {
    for (const layout of LAYOUTS) {
      for (const lane of layout.lanes) {
        expect(lane.kind).toBe("guide");
        expect(lane.note).toMatch(/装饰引导/);
      }
    }
  });
});
