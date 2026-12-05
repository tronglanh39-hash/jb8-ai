/**
 * 太阳直射点（subsolar point）：由 UTC 时间算出太阳直射的经纬度。
 * 公式：赤纬 δ = -23.44° × cos(2π(N+10)/365)，N 为年积日；
 * 均时差 EoT（分）= 9.87·sin(2B) − 7.53·cos(B) − 1.5·sin(B)，B = 2π(N−81)/364；
 * 直射经度 = 180° − 15° × (UTC 小时 + EoT/60)，归一化到 [-180, 180]。
 * 精度约 ±0.5°，满足昼夜晨昏线着色用；不作天文级历算。
 */
import { latLonToVec3, type Vec3Like } from "./geometry";

export interface SubsolarPoint {
  /** 直射点纬度（度，-23.44 ~ +23.44）。 */
  lat: number;
  /** 直射点经度（度，-180 ~ 180）。 */
  lon: number;
}

export function subsolarPoint(date: Date): SubsolarPoint {
  const yearStart = Date.UTC(date.getUTCFullYear(), 0, 0);
  const dayOfYear = Math.floor((date.getTime() - yearStart) / 86_400_000);
  const declination = -23.44 * Math.cos((2 * Math.PI * (dayOfYear + 10)) / 365);
  const b = (2 * Math.PI * (dayOfYear - 81)) / 364;
  const equationOfTimeMin = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const utcHours =
    date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  const rawLon = 180 - 15 * (utcHours + equationOfTimeMin / 60);
  const lon = ((rawLon + 540) % 360) - 180;
  return { lat: declination, lon };
}

/** 太阳方向单位向量（地心指向太阳），默认由当前 UTC 时间算出。 */
export function sunDirection(date: Date): Vec3Like {
  const point = subsolarPoint(date);
  return latLonToVec3(point.lat, point.lon, 1);
}
