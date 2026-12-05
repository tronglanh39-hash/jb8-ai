/**
 * GALACTIC ATLAS — Hero 星图导航语言（任务 B）。
 *
 * 纯逻辑模块，无 WebGL / DOM 依赖（可被 vitest 直接断言）：
 * 节点位置算法 + 航道关系证据表 + 归一化坐标投影 + 三档链点星数。
 *
 * CTO 裁定 M10 方案一（红线）：银河只做 Hero 环境背景 + 导航语言，
 * 太阳系保留为唯一链详情模块。本模块绝不建第二套 21 链星图——
 * 不映射任何链、不读任何链数据、不做链节点/链搜索/链详情。
 * 节点只是导航锚点（搜索框、三张入口卡片、两侧留白），航道只是
 * 装饰性引导线（把视线引向搜索框与入口卡片），不表达任何数据关系。
 *
 * 坐标：归一化容器坐标 nx（0=左缘，1=右缘）、ny（0=顶缘，1=底缘），
 * 与容器实际像素尺寸解耦；刷新不跳变（位置由布局表定死，链点星
 * 由种子伪随机定死，不用 Math.random）。
 *
 * 颜色：节点色只取 GALAXY_COLORS 的键（与 app/globals.css @theme
 * 的 --color-galaxy-* token 同值），不在本文件写死色值。
 * 入口卡片三色映射：趣社区→紫 dex、Web3 App→蓝 cex、区块链浏览器
 * →青绿 eco；搜索框中枢→淡金 gold；侧边点缀→冰蓝 starIce。
 */
import { GALAXY_COLORS, type GalaxyIntensity } from "@/components/galactic/galactic.config";

/** 节点锚点：它在 Hero 里指引什么（导航锚点，不是链）。 */
export type ConstellationAnchor =
  | "search" // 搜索框中枢
  | "community" // 趣社区入口卡片
  | "apps" // Web3 App 入口卡片
  | "explorer" // 区块链浏览器入口卡片
  | "margin"; // 两侧留白点缀（无入口指向，纯氛围）

export type GalaxyColorKey = keyof typeof GALAXY_COLORS;

export interface ConstellationNode {
  /** 全局唯一 id（宽/窄两档各自独立命名空间，id 不跨档复用含义）。 */
  id: string;
  anchor: ConstellationAnchor;
  /** 颜色取 GALAXY_COLORS 的键，不写死 hex。 */
  colorKey: GalaxyColorKey;
  /** 节点尺寸系数（1 = 标准锚点，<1 为点缀）。 */
  size: number;
  /** 归一化横坐标（0=左缘，1=右缘）。 */
  nx: number;
  /** 归一化纵坐标（0=顶缘，1=底缘）。 */
  ny: number;
}

export interface ConstellationLane {
  /** 全局唯一 id。 */
  id: string;
  from: string;
  to: string;
  /**
   * 航道性质：本项目只允许 "guide"（装饰性导航引导）。
   * 任何数据关系都不得出现在这里——星图不表达数据。
   */
  kind: "guide";
  /** 证据表：这条航道引导视线去哪、为什么不是数据关系。 */
  note: string;
  /**
   * 二次贝塞尔控制点偏移（归一化单位）：控制点 = 中点 + 法向 * bow。
   * 法向取 (from→to) 逆时针 90°；正值向外弓、负值向内收。
   * 作用是让航道绕开搜索框/词标等前景元素，不穿文字。
   */
  bow: number;
}

export interface ConstellationLayout {
  /** 布局档：wide = 桌面三列卡片，narrow = 手机两列卡片。 */
  variant: "wide" | "narrow";
  nodes: readonly ConstellationNode[];
  lanes: readonly ConstellationLane[];
}

/** 宽窄分界：容器宽高比 >= 1.2 用 wide（桌面三列卡片），否则 narrow。 */
export const CONSTELLATION_WIDE_ASPECT = 1.2;

/**
 * 宽档布局（桌面：容器 1440×346 实测，卡片三列，内容 max-w-3xl 居中，
 * 两侧各约 336px 留白）。节点放在两侧留白 + 卡片顶缘的空隙带，
 * 不压词标/副标题/搜索框/卡片文字。
 */
export const CONSTELLATION_LAYOUT_WIDE: ConstellationLayout = {
  variant: "wide",
  nodes: [
    { id: "side-tl", anchor: "margin", colorKey: "dex", size: 1.0, nx: 0.07, ny: 0.22 },
    { id: "side-ml", anchor: "margin", colorKey: "gold", size: 0.8, nx: 0.12, ny: 0.48 },
    { id: "side-bl", anchor: "margin", colorKey: "starIce", size: 0.8, nx: 0.06, ny: 0.72 },
    { id: "side-tr", anchor: "margin", colorKey: "cex", size: 1.0, nx: 0.93, ny: 0.22 },
    { id: "side-mr", anchor: "margin", colorKey: "gold", size: 0.8, nx: 0.88, ny: 0.48 },
    { id: "side-br", anchor: "margin", colorKey: "eco", size: 0.8, nx: 0.94, ny: 0.72 },
    { id: "card-community", anchor: "community", colorKey: "dex", size: 1.1, nx: 0.322, ny: 0.745 },
    { id: "card-apps", anchor: "apps", colorKey: "cex", size: 1.1, nx: 0.5, ny: 0.745 },
    { id: "card-explorer", anchor: "explorer", colorKey: "eco", size: 1.1, nx: 0.678, ny: 0.745 },
  ],
  lanes: [
    { id: "lane-l1", from: "side-tl", to: "side-ml", kind: "guide", note: "左侧留白纵向引导线，装饰引导、非数据关系", bow: -0.02 },
    { id: "lane-l2", from: "side-ml", to: "side-bl", kind: "guide", note: "左侧留白纵向引导线，装饰引导、非数据关系", bow: -0.02 },
    { id: "lane-r1", from: "side-tr", to: "side-mr", kind: "guide", note: "右侧留白纵向引导线，装饰引导、非数据关系", bow: 0.02 },
    { id: "lane-r2", from: "side-mr", to: "side-br", kind: "guide", note: "右侧留白纵向引导线，装饰引导、非数据关系", bow: 0.02 },
    { id: "lane-g1", from: "side-ml", to: "card-community", kind: "guide", note: "左侧留白引向趣社区卡片顶缘，装饰引导、非数据关系", bow: 0.03 },
    { id: "lane-g2", from: "side-mr", to: "card-explorer", kind: "guide", note: "右侧留白引向区块链浏览器卡片顶缘，装饰引导、非数据关系", bow: -0.03 },
    { id: "lane-g3", from: "card-community", to: "card-apps", kind: "guide", note: "卡片顶缘横向引导线，装饰引导、非数据关系", bow: 0.02 },
    { id: "lane-g4", from: "card-apps", to: "card-explorer", kind: "guide", note: "卡片顶缘横向引导线，装饰引导、非数据关系", bow: 0.02 },
  ],
};

/**
 * 窄档布局（手机：容器 390×432 实测，卡片两列、区块链浏览器卡片
 * 独占第二行；内容近乎满宽，只有 px-4 边距可作留白）。节点放在
 * 顶角 + 左右边距 + 卡片行间空隙带，不压词标/搜索框/卡片文字。
 */
export const CONSTELLATION_LAYOUT_NARROW: ConstellationLayout = {
  variant: "narrow",
  nodes: [
    { id: "edge-tl", anchor: "margin", colorKey: "dex", size: 1.0, nx: 0.025, ny: 0.14 },
    { id: "edge-ml", anchor: "margin", colorKey: "gold", size: 0.8, nx: 0.025, ny: 0.5 },
    { id: "edge-bl", anchor: "margin", colorKey: "eco", size: 0.8, nx: 0.025, ny: 0.86 },
    { id: "edge-tr", anchor: "margin", colorKey: "cex", size: 1.0, nx: 0.975, ny: 0.14 },
    { id: "edge-mr", anchor: "margin", colorKey: "gold", size: 0.8, nx: 0.975, ny: 0.5 },
    { id: "edge-br", anchor: "margin", colorKey: "dex", size: 0.8, nx: 0.975, ny: 0.86 },
    { id: "card-community", anchor: "community", colorKey: "dex", size: 1.1, nx: 0.25, ny: 0.64 },
    { id: "card-apps", anchor: "apps", colorKey: "cex", size: 1.1, nx: 0.75, ny: 0.64 },
    { id: "card-explorer", anchor: "explorer", colorKey: "eco", size: 1.1, nx: 0.5, ny: 0.898 },
  ],
  lanes: [
    { id: "lane-l1", from: "edge-tl", to: "edge-ml", kind: "guide", note: "左侧边距纵向引导线，装饰引导、非数据关系", bow: -0.01 },
    { id: "lane-l2", from: "edge-ml", to: "edge-bl", kind: "guide", note: "左侧边距纵向引导线，装饰引导、非数据关系", bow: -0.01 },
    { id: "lane-r1", from: "edge-tr", to: "edge-mr", kind: "guide", note: "右侧边距纵向引导线，装饰引导、非数据关系", bow: 0.01 },
    { id: "lane-r2", from: "edge-mr", to: "edge-br", kind: "guide", note: "右侧边距纵向引导线，装饰引导、非数据关系", bow: 0.01 },
    { id: "lane-g1", from: "edge-ml", to: "card-community", kind: "guide", note: "左侧边距引向趣社区卡片顶缘，装饰引导、非数据关系", bow: 0.02 },
    { id: "lane-g2", from: "edge-mr", to: "card-apps", kind: "guide", note: "右侧边距引向 Web3 App 卡片顶缘，装饰引导、非数据关系", bow: -0.02 },
    { id: "lane-g3", from: "card-community", to: "card-apps", kind: "guide", note: "卡片顶缘横向引导线，装饰引导、非数据关系", bow: 0.015 },
    { id: "lane-g4", from: "edge-bl", to: "card-explorer", kind: "guide", note: "左下边距引向区块链浏览器卡片顶缘，装饰引导、非数据关系", bow: 0.02 },
    { id: "lane-g5", from: "edge-br", to: "card-explorer", kind: "guide", note: "右下边距引向区块链浏览器卡片顶缘，装饰引导、非数据关系", bow: -0.02 },
  ],
};

/** 按容器宽高比选布局档（与 Hero 卡片 grid-cols-2→lg:grid-cols-3 的断点同向）。 */
export function getConstellationLayout(aspect: number): ConstellationLayout {
  return aspect >= CONSTELLATION_WIDE_ASPECT
    ? CONSTELLATION_LAYOUT_WIDE
    : CONSTELLATION_LAYOUT_NARROW;
}

/** 按 id 取节点（布局表内一定存在；不存在返回 undefined，调用方须处理）。 */
export function getConstellationNode(
  layout: ConstellationLayout,
  id: string,
): ConstellationNode | undefined {
  return layout.nodes.find((n) => n.id === id);
}

/**
 * 归一化坐标 → 世界坐标（与 GalaxyBackground 同款相机：fov 55°、相机 z=60，
 * 节点平面 z=0）。纯数学，不依赖 THREE，可直接单测。
 * 中心 (0.5, 0.5) 恒映射到 (0, 0)；x 向右、y 向上。
 */
export function projectNormalized(
  nx: number,
  ny: number,
  aspect: number,
): { x: number; y: number } {
  const visibleHeight = 2 * Math.tan(((55 / 2) * Math.PI) / 180) * 60;
  const visibleWidth = visibleHeight * aspect;
  return {
    x: (nx - 0.5) * visibleWidth,
    y: (0.5 - ny) * visibleHeight,
  };
}

/** 节点色：由 colorKey 取 GALAXY_COLORS（与 CSS token 同值，改动须两边同步）。 */
export function nodeColorHex(node: ConstellationNode): string {
  return GALAXY_COLORS[node.colorKey];
}

/**
 * 二次贝塞尔航道采样点（归一化坐标）：控制点 = 中点 + 法向 * bow，
 * 法向取 (from→to) 逆时针 90°。返回 segments+1 个点（含两端）。
 */
export function sampleLaneCurve(
  from: { nx: number; ny: number },
  to: { nx: number; ny: number },
  bow: number,
  segments: number,
): Array<{ nx: number; ny: number }> {
  const mx = (from.nx + to.nx) / 2;
  const my = (from.ny + to.ny) / 2;
  const dx = to.nx - from.nx;
  const dy = to.ny - from.ny;
  const len = Math.hypot(dx, dy) || 1;
  // 法向（逆时针 90°）：(-dy, dx) / len。
  const cx = mx + (-dy / len) * bow;
  const cy = my + (dx / len) * bow;
  const pts: Array<{ nx: number; ny: number }> = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const u = 1 - t;
    pts.push({
      nx: u * u * from.nx + 2 * u * t * cx + t * t * to.nx,
      ny: u * u * from.ny + 2 * u * t * cy + t * t * to.ny,
    });
  }
  return pts;
}

/** 每条航道上的链点星数（三档：低档克制、高档浓密，与背景星点同向）。 */
export const LANE_LINK_STARS: Record<GalaxyIntensity, number> = {
  low: 2,
  med: 4,
  high: 6,
};

/** 确定性伪随机（mulberry32；与 textures.ts seeded 同款算法，种子取航道 id 的 FNV 哈希）。 */
export function laneSeed(laneId: string): number {
  let h = 2166136261;
  for (let i = 0; i < laneId.length; i++) {
    h ^= laneId.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 航道链点星位置（归一化坐标）：沿贝塞尔曲线取 count 个点，
 * 参数 t 由航道种子伪随机在 (0.15, 0.85) 内取（避开两端节点辉光），
 * 同一航道、同一档位每次调用结果完全相同（刷新不跳变）。
 */
export function laneLinkStarPositions(
  lane: ConstellationLane,
  layout: ConstellationLayout,
  intensity: GalaxyIntensity,
): Array<{ nx: number; ny: number; t: number }> {
  const from = getConstellationNode(layout, lane.from);
  const to = getConstellationNode(layout, lane.to);
  if (!from || !to) return [];
  const count = LANE_LINK_STARS[intensity];
  const rand = seededRandom(laneSeed(lane.id));
  const curve = sampleLaneCurve(from, to, lane.bow, 64);
  const out: Array<{ nx: number; ny: number; t: number }> = [];
  for (let i = 0; i < count; i++) {
    const t = 0.15 + rand() * 0.7;
    const idx = Math.min(64, Math.max(0, Math.round(t * 64)));
    const p = curve[idx];
    out.push({ nx: p.nx, ny: p.ny, t });
  }
  return out;
}
