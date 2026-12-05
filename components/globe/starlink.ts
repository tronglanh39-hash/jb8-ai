
/**
 * 地球仪交互 lane 纯函数：星链编队几何 + 搜索 + 分数映射。
 * 无 DOM / three / React 依赖，可由 vitest 直接单测。
 * 常量口径：星链 14 节点拆分为两条倾斜轨道，每条 7 个节点（7×2 编队）；
 * 运行时由 GlobeSection 建立两条独立轨道与反向差速公转。本文件保留旧版节点角纯函数供兼容测试。
 * G4（分数→等级映射），G17（搜索覆盖 177 国 + 33 家）。
 */

import type { GlobeCountryInfo, GlobePlatformRef } from "./GlobeSection";

/** 14 家加密赌场（迁移 085 casino 层 sort 顺序，即流星轮播顺序）。 */
export const CASINO_SLUGS: readonly string[] = [
  "stake",
  "roobet",
  "shuffle",
  "rainbet",
  "bc-game",
  "cloudbet",
  "dexsport",
  "betfury",
  "betpanda",
  "duelbits",
  "fortunejack",
  "gamdom",
  "rollbit",
  "thrill",
];

/** 星链轨道半径（世界单位，原型值）。 */
export const STARLINK_RADIUS = 7.35;
/** 双轨道编队：两组，每组七颗，共十四颗。 */
export const STARLINK_GROUP_COUNT = 2;
export const STARLINK_GROUP_SIZE = 7;
export const STARLINK_NODE_COUNT = STARLINK_GROUP_COUNT * STARLINK_GROUP_SIZE;
/** 星链平面倾角（弧度，原型值）。 */
export const STARLINK_TILT_X = 0.68;
export const STARLINK_TILT_Z = -0.44;
/** 相邻节点角间距（弧度，原型值）。 */
export const STARLINK_NODE_GAP = 0.115;
/** 节点 7→8（下标 6→7）的加宽间距（弧度）：7+7 视觉分组。 */
export const STARLINK_GROUP_GAP = 0.23;
/** 星链自转角速度（弧度/秒；原型 phase 0.0046/帧偏快，取缓速以便点选）。 */
export const STARLINK_SPIN_SPEED = 0.08;

/**
 * 星链节点角位置（弧度，平面局部坐标）。
 * 下标 0–6 按 0.115 排布，下标 7 起整体加 0.115，
 * 故下标 6→7 间距为 0.23（7+7 分组），其余相邻间距均为 0.115。
 */
export function starlinkNodeAngle(index: number): number {
  const i = Math.max(0, Math.min(CASINO_SLUGS.length - 1, Math.floor(index)));
  return i * STARLINK_NODE_GAP + (i >= 7 ? STARLINK_NODE_GAP : 0);
}

/** 绕 X 轴旋转（弧度）。 */
function rotateX(p: { x: number; y: number; z: number }, a: number): { x: number; y: number; z: number } {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: p.x, y: c * p.y - s * p.z, z: s * p.y + c * p.z };
}

/** 绕 Z 轴旋转（弧度）。 */
function rotateZ(p: { x: number; y: number; z: number }, a: number): { x: number; y: number; z: number } {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: c * p.x - s * p.y, y: s * p.x + c * p.y, z: p.z };
}

/**
 * 星链节点世界位置（未叠加自转相位；自转由调用方绕平面法线叠加）。
 * 局部平面点 (r·cos a, 0, r·sin a)，先绕 X 0.68 再绕 Z -0.44（与原型平面一致）。
 */
export function starlinkNodePosition(
  index: number,
  radius: number = STARLINK_RADIUS,
): { x: number; y: number; z: number } {
  const a = starlinkNodeAngle(index);
  const local = { x: radius * Math.cos(a), y: 0, z: radius * Math.sin(a) };
  return rotateZ(rotateX(local, STARLINK_TILT_X), STARLINK_TILT_Z);
}

/** 14 个星链节点位置（与 CASINO_SLUGS 下标一一对应）。 */
export function starlinkNodePositions(radius: number = STARLINK_RADIUS): Array<{ x: number; y: number; z: number }> {
  return CASINO_SLUGS.map((_, i) => starlinkNodePosition(i, radius));
}

/* ------------------------------------------------------------------ */
/* 分数映射（G4：与 lib/evaluation.ts 等级口径一致）                   */
/* ------------------------------------------------------------------ */

/** 综合分（0–100）→ 等级；无分数为 null（不得编分数，面板标注 DEMO）。 */
export function gradeForScore(score: number | null | undefined): string | null {
  if (score === null || score === undefined || !Number.isFinite(score)) return null;
  if (score >= 85) return "A";
  if (score >= 80) return "A-";
  if (score >= 75) return "B+";
  if (score >= 70) return "B";
  if (score >= 65) return "C+";
  if (score >= 60) return "C";
  return "D";
}

/** 综合分（0–100）→ 0–5 星（RatingStars 用）。 */
export function scoreToStars(score: number | null | undefined): number {
  if (score === null || score === undefined || !Number.isFinite(score)) return 0;
  return Math.min(5, Math.max(0, score / 20));
}

/* ------------------------------------------------------------------ */
/* 搜索（G17：177 国英文名 + 中文名 + ISO2；33 家名 + slug）          */
/* ------------------------------------------------------------------ */

export interface GlobeSearchResult {
  countries: GlobeCountryInfo[];
  platforms: GlobePlatformRef[];
}

function norm(q: string): string {
  return q.trim().toLowerCase();
}

/** 单条国家是否命中（英文名 / 中文名 / ISO2 子串匹配，不区分大小写）。 */
export function countryMatches(country: GlobeCountryInfo, query: string): boolean {
  const q = norm(query);
  if (!q) return false;
  return (
    country.nameEn.toLowerCase().includes(q) ||
    country.nameZh.includes(query.trim()) ||
    country.iso2.toLowerCase().includes(q)
  );
}

/** 单家平台是否命中（名 / slug 子串匹配，不区分大小写）。 */
export function platformMatches(platform: GlobePlatformRef, query: string): boolean {
  const q = norm(query);
  if (!q) return false;
  return platform.name.toLowerCase().includes(q) || platform.slug.toLowerCase().includes(q);
}

/**
 * 全量搜索：空查询返回空结果（不默认展开 177 国）；
 * 国家在前、平台在后，各自保持传入顺序。
 */
export function searchGlobe(
  countries: GlobeCountryInfo[],
  platforms: GlobePlatformRef[],
  query: string,
): GlobeSearchResult {
  if (!norm(query)) return { countries: [], platforms: [] };
  return {
    countries: countries.filter((c) => countryMatches(c, query)),
    platforms: platforms.filter((p) => platformMatches(p, query)),
  };
}

