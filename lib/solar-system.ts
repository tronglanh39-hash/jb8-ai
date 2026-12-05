/**
 * JB8.ai BTC 真实太阳系多链星轨系统 — 数据层。
 *
 * 21 条链（ChainId20）各唯一对应一颗天体；天体映射与自动落位算法、
 * 比例模式、客户端取数接口（fetchChainList / fetchChainDashboard）集中于此。
 * 本文件只含客户端安全代码（纯数据 + 纯函数），不读 D1、不调适配器；
 * 服务端取数在 app/api/solar-system/route.ts。
 */
import { CHAIN_METAS, type ChainId20 } from "./chains/types";

/** 天体角色。 */
export type SolarRole = "sun" | "planet" | "moon" | "asteroid" | "kuiper" | "comet";
/** 行星表面纹理种类（程序化 Canvas 纹理用）。逐球特征种类见 textures.ts；
 *  旧的通用种类（rocky/cloudy/ocean/desert/gas/ice）保留给 placeExtraChain 等未知链。 */
export type PlanetTexture =
  | "corona" | "rocky" | "cloudy" | "ocean" | "desert" | "gas" | "ice"
  | "mercury" | "venus" | "earth" | "mars" | "jupiter" | "saturn"
  | "uranus" | "neptune" | "lunar" | "rubble" | "kuiperIce";

/** 天体分级（后台传入 tier 时使用）。 */
export type SolarTier = "sun" | "major" | "moon" | "belt" | "kuiper" | "new";
/** 比例模式：视觉压缩（默认）/ 真实天文比例。 */
export type SolarScaleMode = "compressed" | "real";

/** 最小可见尺寸下限（场景单位）：视觉压缩与真实比例下，小行星带与
 *  柯伊伯带天体绝不缩到看不见；真实比例下全部行星亦不低于该下限。 */
export const MIN_VISIBLE_RADIUS = 0.28;
/** 流星间隔（毫秒）：每 5 分钟一颗。 */
export const METEOR_INTERVAL_MS = 5 * 60 * 1000;
/** 单颗流星划过时长（毫秒）。 */
export const METEOR_DURATION_MS = 1_800;
/** 绽放时长（毫秒）：加载时太阳系从中心绽放展开。 */
export const BLOOM_DURATION_MS = 2400;

export interface SolarOrbit {
  /** 轨道半长轴（场景单位，视觉压缩模式）。 */
  a: number;
  /** 轨道偏心率（0~0.3，椭圆）。 */
  e: number;
  /** 公转周期（秒；按开普勒第三定律由半长轴推导，内快外慢）。 */
  periodSec: number;
  /** 轨道倾角（度）。 */
  inclinationDeg: number;
  /** 初始相位角（度）。 */
  phaseDeg: number;
  /** 是否逆向公转（本系统全部逆时针，恒为 false，保留字段以备扩展）。 */
  retrograde: boolean;
}

export interface SolarChain {
  id: ChainId20;
  name: string;
  ticker: string;
  symbol: string;
  brandColor: string;
  /** 官方 Logo 图片 URL（CoinIcon coinIconUrl 同款规则）。 */
  logoUrl: string;
  /** 表面纹理种类。 */
  texture: PlanetTexture;
  tier: SolarTier;
  role: SolarRole;
  /** 母链（仅卫星有值，如 ARB/OP/Base 的母链为 ETH）。 */
  parentChainId: ChainId20 | null;
  isNew: boolean;
  orbit: SolarOrbit;
  /** 视觉压缩模式下的星体半径（场景单位）。 */
  radius: number;
  /** 真实半径（公里，用于真实比例模式与校验）。 */
  realRadiusKm: number;
  /** 真实轨道半长轴（天文单位 AU，用于真实比例模式）。 */
  realAu: number;
  /** 自转周期（秒；金星为负值表示逆向慢转）。 */
  rotationSec: number;
  /** 自转轴倾角（度；天王星 97.8 度侧倾）。 */
  axialTiltDeg: number;
  /** 是否有星环（土星多层冰晶环、天王星竖环）。 */
  rings: "none" | "saturn" | "uranus";
  /** 夜面发光描述（品牌色裂隙光纹 + 城市光网等，纹理生成器使用）。 */
  nightGlow: "lava" | "city" | "brand";
}

/** 后台传入新链时的最小形态（自动二创渲染算法的输入）。 */
export interface SolarChainInput {
  id: string;
  name: string;
  ticker: string;
  brandColor: string;
  logoSvgUrl: string;
  tier: SolarTier;
  parentChainId: string | null;
  isNew: boolean;
}

/** 真实天文数据（半径 km / 轨道 AU / 公转周期地球年）。 */
const REAL_DATA: Record<string, { radiusKm: number; au: number; periodYears: number }> = {
  btc: { radiusKm: 696000, au: 0, periodYears: 0 },
  solana: { radiusKm: 2440, au: 0.387, periodYears: 0.241 },
  bsc: { radiusKm: 6052, au: 0.723, periodYears: 0.615 },
  eth: { radiusKm: 6371, au: 1.0, periodYears: 1.0 },
  tron: { radiusKm: 3390, au: 1.524, periodYears: 1.881 },
  xrp: { radiusKm: 69911, au: 5.203, periodYears: 11.86 },
  avalanche: { radiusKm: 58232, au: 9.537, periodYears: 29.45 },
  sui: { radiusKm: 25362, au: 19.19, periodYears: 84.02 },
  ton: { radiusKm: 24622, au: 30.07, periodYears: 164.8 },
  arbitrum: { radiusKm: 1737, au: 0.00257, periodYears: 0.0748 },
  optimism: { radiusKm: 1200, au: 0.00257, periodYears: 0.0748 },
  base: { radiusKm: 1200, au: 0.00257, periodYears: 0.0748 },
  polygon: { radiusKm: 2600, au: 2.8, periodYears: 4.6 },
  aptos: { radiusKm: 2400, au: 2.9, periodYears: 4.9 },
  near: { radiusKm: 2500, au: 3.0, periodYears: 5.2 },
  cosmos: { radiusKm: 2800, au: 3.1, periodYears: 5.5 },
  polkadot: { radiusKm: 2700, au: 3.2, periodYears: 5.7 },
  litecoin: { radiusKm: 2200, au: 39.5, periodYears: 248 },
  dogecoin: { radiusKm: 2000, au: 41.0, periodYears: 262 },
  cardano: { radiusKm: 2300, au: 43.0, periodYears: 282 },
  stellar: { radiusKm: 2100, au: 45.0, periodYears: 300 },
};

/**
 * 官方 Logo 图片 URL（与 components/explorer/CoinIcon.tsx 的 coinIconUrl
 * 同款规则：spothq/cryptocurrency-icons 128px 彩色版走 jsdelivr CDN；
 * ton / pol / sui / apt / near 五个符号 spothq 库内无文件，改走本地
 * /public/coin-icons/（TrustWallet 官方链 logo）。绝不手绘近似标志。
 * tests/solar-system.test.ts 锁定两者对 21 链输出一致。
 */
const LOCAL_ICONS: Record<string, string> = {
  ton: "/coin-icons/ton.png",
  pol: "/coin-icons/pol.png",
  sui: "/coin-icons/sui.png",
  apt: "/coin-icons/apt.png",
  near: "/coin-icons/near.png",
};

export function coinIconUrlForSymbol(symbol: string): string {
  const local = LOCAL_ICONS[symbol.toLowerCase()];
  if (local) return local;
  return `https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/128/color/${symbol.toLowerCase()}.png`;
}

/** 品牌色（官方主色；夜面微光与 Logo 精灵的基调）。 */
const BRAND_COLORS: Record<string, string> = {
  btc: "#F7931A",
  eth: "#627EEA",
  solana: "#9945FF",
  bsc: "#F0B90B",
  tron: "#FF0013",
  xrp: "#25A4E8",
  avalanche: "#E84142",
  sui: "#4DA2FF",
  ton: "#0098EA",
  arbitrum: "#28A0F0",
  optimism: "#FF0420",
  base: "#0052FF",
  polygon: "#8247E5",
  aptos: "#E5E7EB",
  near: "#00EC97",
  cosmos: "#6F7BF7",
  polkadot: "#E6007A",
  litecoin: "#345D9D",
  dogecoin: "#C2A633",
  cardano: "#0033AD",
  stellar: "#08B5E5",
};

/** 表面纹理种类映射（昼面程序化纹理用）：21 链各按其真实天体特征逐球绘制，
 *  不用 API 贴图（协调人 2026-12-03 定：程序化确定性、零加载成本）。 */
const TEXTURES: Record<string, PlanetTexture> = {
  btc: "corona",
  solana: "mercury",
  bsc: "venus",
  eth: "earth",
  tron: "mars",
  xrp: "jupiter",
  avalanche: "saturn",
  sui: "uranus",
  ton: "neptune",
  arbitrum: "lunar",
  optimism: "lunar",
  base: "lunar",
  polygon: "rubble",
  aptos: "rubble",
  near: "rubble",
  cosmos: "rubble",
  polkadot: "rubble",
  litecoin: "kuiperIce",
  dogecoin: "kuiperIce",
  cardano: "kuiperIce",
  stellar: "kuiperIce",
};

/** 视觉压缩模式下的轨道半长轴（场景单位）与星体半径。 */
const VISUAL: Record<string, { a: number; radius: number }> = {
  btc: { a: 0, radius: 6 },
  solana: { a: 11, radius: 0.85 },
  bsc: { a: 14, radius: 1.45 },
  eth: { a: 17.5, radius: 1.5 },
  tron: { a: 21, radius: 1.0 },
  xrp: { a: 31, radius: 3.3 },
  avalanche: { a: 37, radius: 2.8 },
  sui: { a: 43, radius: 2.1 },
  ton: { a: 49, radius: 2.05 },
  arbitrum: { a: 2.6, radius: 0.5 },
  optimism: { a: 3.7, radius: 0.5 },
  base: { a: 4.8, radius: 0.5 },
  polygon: { a: 24.5, radius: 0.6 },
  aptos: { a: 25.5, radius: 0.6 },
  near: { a: 26.5, radius: 0.6 },
  cosmos: { a: 25.0, radius: 0.6 },
  polkadot: { a: 26.0, radius: 0.6 },
  litecoin: { a: 57, radius: 0.7 },
  dogecoin: { a: 59, radius: 0.7 },
  cardano: { a: 61, radius: 0.7 },
  stellar: { a: 63, radius: 0.7 },
};

/** 自转周期（秒；金星负值 = 逆向慢转；小行星带/柯伊伯带取中速）。
 *  太阳 4.2 秒：真实自转约 25.4 天，按地球年 60 秒折算（25.4/365.25×60）。 */
const ROTATION_SEC: Record<string, number> = {
  btc: 4.2, solana: 12, bsc: -240, eth: 24, tron: 26, xrp: 14,
  avalanche: 16, sui: 20, ton: 22, arbitrum: 10, optimism: 10, base: 10,
  polygon: 14, aptos: 14, near: 14, cosmos: 14, polkadot: 14,
  litecoin: 18, dogecoin: 18, cardano: 18, stellar: 18,
};

/** 轨道倾角（度）与初始相位（度）。 */
const ORBIT_TILT: Record<string, { inclinationDeg: number; phaseDeg: number }> = {
  btc: { inclinationDeg: 0, phaseDeg: 0 },
  solana: { inclinationDeg: 7, phaseDeg: 20 },
  bsc: { inclinationDeg: 3.4, phaseDeg: 140 },
  eth: { inclinationDeg: 0, phaseDeg: 250 },
  tron: { inclinationDeg: 1.85, phaseDeg: 40 },
  xrp: { inclinationDeg: 1.3, phaseDeg: 200 },
  avalanche: { inclinationDeg: 2.5, phaseDeg: 320 },
  sui: { inclinationDeg: 0.8, phaseDeg: 100 },
  ton: { inclinationDeg: 1.8, phaseDeg: 280 },
  arbitrum: { inclinationDeg: 5, phaseDeg: 30 },
  optimism: { inclinationDeg: 5, phaseDeg: 150 },
  base: { inclinationDeg: 5, phaseDeg: 270 },
  polygon: { inclinationDeg: 4, phaseDeg: 10 },
  aptos: { inclinationDeg: 6, phaseDeg: 130 },
  near: { inclinationDeg: 3, phaseDeg: 220 },
  cosmos: { inclinationDeg: 8, phaseDeg: 300 },
  polkadot: { inclinationDeg: 5, phaseDeg: 70 },
  litecoin: { inclinationDeg: 12, phaseDeg: 50 },
  dogecoin: { inclinationDeg: 15, phaseDeg: 170 },
  cardano: { inclinationDeg: 10, phaseDeg: 250 },
  stellar: { inclinationDeg: 17, phaseDeg: 330 },
};

/** 天体角色映射（21 链各唯一一次）。 */
const ROLES: Record<string, { role: SolarRole; tier: SolarTier; parent: ChainId20 | null; rings: SolarChain["rings"]; nightGlow: SolarChain["nightGlow"]; axialTiltDeg: number }> = {
  btc: { role: "sun", tier: "sun", parent: null, rings: "none", nightGlow: "brand", axialTiltDeg: 0 },
  solana: { role: "planet", tier: "major", parent: null, rings: "none", nightGlow: "brand", axialTiltDeg: 25 },
  bsc: { role: "planet", tier: "major", parent: null, rings: "none", nightGlow: "brand", axialTiltDeg: 177.4 },
  eth: { role: "planet", tier: "major", parent: null, rings: "none", nightGlow: "city", axialTiltDeg: 23.4 },
  tron: { role: "planet", tier: "major", parent: null, rings: "none", nightGlow: "lava", axialTiltDeg: 25 },
  xrp: { role: "planet", tier: "major", parent: null, rings: "none", nightGlow: "brand", axialTiltDeg: 3 },
  avalanche: { role: "planet", tier: "major", parent: null, rings: "saturn", nightGlow: "brand", axialTiltDeg: 27 },
  sui: { role: "planet", tier: "major", parent: null, rings: "uranus", nightGlow: "brand", axialTiltDeg: 97.8 },
  ton: { role: "planet", tier: "major", parent: null, rings: "none", nightGlow: "brand", axialTiltDeg: 28 },
  arbitrum: { role: "moon", tier: "moon", parent: "eth", rings: "none", nightGlow: "brand", axialTiltDeg: 0 },
  optimism: { role: "moon", tier: "moon", parent: "eth", rings: "none", nightGlow: "brand", axialTiltDeg: 0 },
  base: { role: "moon", tier: "moon", parent: "eth", rings: "none", nightGlow: "brand", axialTiltDeg: 0 },
  polygon: { role: "asteroid", tier: "belt", parent: null, rings: "none", nightGlow: "brand", axialTiltDeg: 0 },
  aptos: { role: "asteroid", tier: "belt", parent: null, rings: "none", nightGlow: "brand", axialTiltDeg: 0 },
  near: { role: "asteroid", tier: "belt", parent: null, rings: "none", nightGlow: "brand", axialTiltDeg: 0 },
  cosmos: { role: "asteroid", tier: "belt", parent: null, rings: "none", nightGlow: "brand", axialTiltDeg: 0 },
  polkadot: { role: "asteroid", tier: "belt", parent: null, rings: "none", nightGlow: "brand", axialTiltDeg: 0 },
  litecoin: { role: "kuiper", tier: "kuiper", parent: null, rings: "none", nightGlow: "brand", axialTiltDeg: 0 },
  dogecoin: { role: "kuiper", tier: "kuiper", parent: null, rings: "none", nightGlow: "brand", axialTiltDeg: 0 },
  cardano: { role: "kuiper", tier: "kuiper", parent: null, rings: "none", nightGlow: "brand", axialTiltDeg: 0 },
  stellar: { role: "kuiper", tier: "kuiper", parent: null, rings: "none", nightGlow: "brand", axialTiltDeg: 0 },
};

/** 八大行星真实轨道偏心率（NASA 行星数据表）；带内链/柯伊伯带/卫星的
 *  e 保持现有值（0.12 / 0.12 / 0.02）不动。 */
const PLANET_ECCENTRICITY: Record<string, number> = {
  solana: 0.205, bsc: 0.007, eth: 0.017, tron: 0.093,
  xrp: 0.049, avalanche: 0.057, sui: 0.046, ton: 0.011,
};

/** 三颗 ETH 卫星公转周期（秒）：按真实月球比（0.0748 地球年，地球 60 秒 →
 *  约 4.5 秒），三颗各略有差异、开普勒一致，永不锁步。 */
const MOON_PERIOD_SEC: Record<string, number> = {
  arbitrum: 4.3, optimism: 4.5, base: 4.7,
};

/** 开普勒公转周期（秒）：以地球 60 秒为基准，周期正比于半长轴的 3/2 次方。 */
function keplerPeriodSec(a: number, earthA = 17.5, earthPeriodSec = 60): number {
  if (a <= 0) return 0;
  return earthPeriodSec * Math.pow(a / earthA, 1.5);
}

/**
 * 真开普勒椭圆径向距离（太阳在焦点上）：r = a(1-e²)/(1+e·cosθ)。
 * 轨道线与星体位置同用此式，星体始终落在自己的轨道线上。
 */
export function keplerRadius(a: number, e: number, theta: number): number {
  return (a * (1 - e * e)) / (1 + e * Math.cos(theta));
}

/** 构建全部 21 条链的天体注册表（静态，后台状态由 API 路由叠加）。 */
export function buildSolarChains(): SolarChain[] {
  return (Object.keys(ROLES) as ChainId20[]).map((id) => {
    const meta = CHAIN_METAS[id];
    const role = ROLES[id];
    const real = REAL_DATA[id];
    const visual = VISUAL[id];
    const tilt = ORBIT_TILT[id];
    const isMoon = role.role === "moon";
    return {
      id,
      name: meta.name,
      ticker: meta.symbol,
      symbol: meta.symbol,
      brandColor: BRAND_COLORS[id] ?? "#8B7CFF",
      logoUrl: coinIconUrlForSymbol(meta.symbol),
      texture: TEXTURES[id] ?? "rocky",
      tier: role.tier,
      role: role.role,
      parentChainId: role.parent,
      isNew: false,
      orbit: {
        a: visual.a,
        e: isMoon ? 0.02 : role.role === "asteroid" || role.role === "kuiper" ? 0.12 : (PLANET_ECCENTRICITY[id] ?? 0.05),
        periodSec: isMoon ? (MOON_PERIOD_SEC[id] ?? 4.5) : keplerPeriodSec(visual.a),
        inclinationDeg: tilt.inclinationDeg,
        phaseDeg: tilt.phaseDeg,
        retrograde: false,
      },
      radius: Math.max(visual.radius, MIN_VISIBLE_RADIUS),
      realRadiusKm: real.radiusKm,
      realAu: real.au,
      rotationSec: ROTATION_SEC[id] ?? 20,
      axialTiltDeg: role.axialTiltDeg,
      rings: role.rings,
      nightGlow: role.nightGlow,
    } satisfies SolarChain;
  });
}

/** 全部 21 条链（静态注册表）。 */
export const SOLAR_CHAINS: SolarChain[] = buildSolarChains();

export function getSolarChain(id: string): SolarChain | null {
  return SOLAR_CHAINS.find((c) => c.id === id) ?? null;
}

/** 黄金角（度）：同区域小行星/卫星按黄金角排布，防重叠。 */
export const GOLDEN_ANGLE_DEG = 137.508;

/** 黄金角槽位：同区域第 index 颗天体的相位角与径向偏移。 */
export function goldenAngleSlot(index: number, bandWidth: number): { phaseDeg: number; radialOffset: number } {
  return {
    phaseDeg: (index * GOLDEN_ANGLE_DEG) % 360,
    radialOffset: (index % 2 === 0 ? 1 : -1) * bandWidth * (0.25 + 0.25 * ((index * 37) % 3)),
  };
}

/** 通用小行星带 / 柯伊伯带单块岩石参数（黄金角均匀排布，确定性；
 *  尺寸恒不低于 MIN_VISIBLE_RADIUS，杜绝“缩到看不见”）。 */
export function beltRockParams(
  index: number,
  innerRadius: number,
  outerRadius: number,
): { radius: number; angle: number; size: number; inclination: number } {
  const frac = ((index * 0.6180339887498949) % 1 + 1) % 1;
  const radius = innerRadius + (outerRadius - innerRadius) * frac;
  const angle = index * ((Math.PI * (3 - Math.sqrt(5))) % (Math.PI * 2));
  const size = Math.max(MIN_VISIBLE_RADIUS, 0.28 + (((index * 37) % 10) / 10) * 0.22);
  const inclination = (((index * 13) % 17) - 8) * 0.02;
  return { radius, angle, size, inclination };
}

/**
 * 自动二创落位：后台只需传入 { id, name, ticker, brandColor, logoSvgUrl, tier, parentChainId, isNew }，
 * 前端按 tier / parentChainId 自动落位并算出轨道与尺寸（新链 isNew 时为彗星）。
 * 未知 id 的链用输入的 brandColor 与 logoSvgUrl 渲染；已知 21 链走静态注册表。
 */
export function placeExtraChain(input: SolarChainInput): SolarChain {
  const existing = getSolarChain(input.id);
  if (existing) return existing;
  const isMoon = input.tier === "moon" && input.parentChainId === "eth";
  const isBelt = input.tier === "belt";
  const isKuiper = input.tier === "kuiper";
  const isComet = input.isNew || input.tier === "new";
  const band = isMoon ? 2.2 : isBelt ? 25.5 : isKuiper ? 60 : 30;
  const slot = goldenAngleSlot(Math.abs(hashString(input.id)) % 12, isMoon ? 0.6 : 2.5);
  const role: SolarRole = isComet ? "comet" : isMoon ? "moon" : isBelt ? "asteroid" : isKuiper ? "kuiper" : "asteroid";
  return {
    id: input.id as ChainId20,
    name: input.name,
    ticker: input.ticker,
    symbol: input.ticker,
    brandColor: input.brandColor,
    logoUrl: input.logoSvgUrl,
    texture: isMoon || isBelt ? "rocky" : isKuiper ? "ice" : "gas",
    tier: input.tier,
    role,
    parentChainId: (input.parentChainId as ChainId20 | null) ?? null,
    isNew: input.isNew,
    orbit: {
      a: band + slot.radialOffset,
      e: 0.1,
      periodSec: isMoon ? 8 : keplerPeriodSec(band),
      inclinationDeg: isKuiper ? 14 : 5,
      phaseDeg: slot.phaseDeg,
      retrograde: false,
    },
    radius: Math.max(0.5, MIN_VISIBLE_RADIUS),
    realRadiusKm: 2200,
    realAu: isMoon ? 0.00257 : isBelt ? 2.9 : isKuiper ? 42 : 5.2,
    rotationSec: 16,
    axialTiltDeg: 0,
    rings: "none",
    nightGlow: "brand",
  };
}

/** 字符串哈希（确定性种子用）。 */
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 确定性伪随机（mulberry32）：DEMO 数据按链 + 日期种子生成，同一天内稳定。 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 比例模式下的星体半径（真实比例时按真实半径比例 + 最小可见下限）。 */
export function radiusForMode(chain: SolarChain, mode: SolarScaleMode): number {
  if (mode === "compressed") return chain.radius;
  if (chain.role === "sun") return 6;
  const r = 6 * (chain.realRadiusKm / 696000);
  return Math.max(r, MIN_VISIBLE_RADIUS);
}

/** 比例模式下的轨道半长轴（真实比例时按真实 AU 比例：1 AU = 2.2 场景单位）。 */
export function orbitRadiusForMode(chain: SolarChain, mode: SolarScaleMode): number {
  if (mode === "compressed") return chain.orbit.a;
  if (chain.role === "sun") return 0;
  if (chain.role === "moon") return chain.orbit.a;
  return Math.max(chain.realAu * 2.2, 1.2);
}

/* ------------------------------------------------------------------ */
/* 客户端取数接口（保留的独立接口；走服务端 API 路由，不暴露任何密钥）。 */
/* ------------------------------------------------------------------ */

export interface SolarChainListItem extends SolarChain {
  status: "active" | "disabled";
}

export async function fetchChainList(): Promise<SolarChainListItem[]> {
  try {
    const res = await fetch("/api/solar-system", { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`solar-system list ${res.status}`);
    const data = (await res.json()) as { ok?: boolean; chains?: SolarChainListItem[] };
    if (Array.isArray(data.chains) && data.chains.length > 0) return data.chains;
    throw new Error("empty chain list");
  } catch {
    return SOLAR_CHAINS.map((c) => ({ ...c, status: "active" as const }));
  }
}

/** KPI 副标题的词典键（与 locales solarSystem 分区 totalBlocks / transactions /
 *  activeUsers / volume24h / hashRate 同键；客户端用该键取 label 与
 *  kpiSub* 副标题，缺译文回退英文 API 字段 sub，永不回退中文）。 */
export type KpiSubKey = "totalBlocks" | "transactions" | "activeUsers" | "volume24h" | "hashRate";

export interface KpiCard {
  label: string;
  value: string;
  /** 英文副标题（旧 JS 回退用；新客户端优先用 subKey 走词典）。 */
  sub: string;
  /** 副标题的词典键（见 KpiSubKey）。 */
  subKey: KpiSubKey;
  /** hashRate 卡为 Gas 均值时传具体 Gwei（客户端拼 kpiSubGas 模板）；否则 null。 */
  gasGwei: number | null;
  changePct: number | null;
  demo: boolean;
}

export interface ChartPoint {
  t: string;
  v: number;
}

export interface BlockRow {
  height: number;
  hash: string | null;
  ageSec: number;
  txCount: number;
  reward: string;
  validator: string;
  gasGwei: number;
  demo: boolean;
}

export interface LargeTxRow {
  hash: string;
  ageMin: number;
  from: string;
  to: string;
  amount: string;
  demo: boolean;
}

export interface ChainDashboard {
  chainId: string;
  name: string;
  ticker: string;
  brandColor: string;
  logoUrl: string;
  priceUsd: number | null;
  priceDemo: boolean;
  change24h: number | null;
  changeDemo: boolean;
  marketCapUsd: number | null;
  marketCapDemo: boolean;
  totalTxns: number;
  totalTxnsDemo: boolean;
  gasAvgGwei: number | null;
  gasDemo: boolean;
  tps: number | null;
  tpsDemo: boolean;
  latestHeight: number;
  heightLive: boolean;
  kpi: KpiCard[];
  activitySeries: ChartPoint[];
  activityDemo: boolean;
  volumeSeries: ChartPoint[];
  volumeDemo: boolean;
  blocks: BlockRow[];
  blocksDemo: boolean;
  largeTxs: LargeTxRow[];
  largeTxsDemo: boolean;
  updatedAt: string;
}

export async function fetchChainDashboard(chainId: string): Promise<ChainDashboard | null> {
  try {
    const res = await fetch(`/api/solar-system?chain=${encodeURIComponent(chainId)}`, {
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; dashboard?: ChainDashboard };
    return data.dashboard ?? null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* 数字格式化。                                                        */
/* ------------------------------------------------------------------ */

export function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e12) return `${(n / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}

export function formatUsd(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return "—";
  if (n >= 1000) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(4)}`;
}

export function formatPct(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return "—";
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(2)}%`;
}

export function formatInt(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}
