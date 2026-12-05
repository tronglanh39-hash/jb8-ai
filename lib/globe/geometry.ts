/**
 * 地球仪纯函数：角度 / 球面坐标。
 * 与 three.js SphereGeometry 的等距圆柱投影约定一致：
 * 经度 0（格林尼治）朝 +X，经度 -90 朝 +Z，经度 +90 朝 -Z，北极 +Y。
 */

/** 黄金角（度）：360 / φ²，φ = (1 + √5) / 2。轨道成员按此角排布，零硬编码角度。 */
export const GOLDEN_ANGLE_DEG = 137.50776405003785;

/** 第 i 个轨道成员的排布角（度）：angle_i = i × 137.508° + layer.phase。 */
export function goldenAnglePosition(index: number, phaseDeg = 0): number {
  return (index * GOLDEN_ANGLE_DEG + phaseDeg) % 360;
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/** 经纬度转单位球面方向（three.js SphereGeometry UV 约定）。 */
export function latLonToVec3(latDeg: number, lonDeg: number, radius = 1): Vec3Like {
  const lat = degToRad(latDeg);
  const lon = degToRad(lonDeg);
  return {
    x: radius * Math.cos(lat) * Math.cos(lon),
    y: radius * Math.sin(lat),
    z: -radius * Math.cos(lat) * Math.sin(lon),
  };
}

/** 球面方向转经纬度（latLonToVec3 的逆运算）。 */
export function vec3ToLatLon(x: number, y: number, z: number): { lat: number; lon: number } {
  const r = Math.hypot(x, y, z) || 1;
  return {
    lat: radToDeg(Math.asin(Math.max(-1, Math.min(1, y / r)))),
    lon: radToDeg(Math.atan2(-z, x)),
  };
}
