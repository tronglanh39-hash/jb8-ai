/**
 * 六维评测 — 国旗路径解析（自托管 public/flags/<iso>.svg）。
 *
 * 旗标形态：圆形（CSS border-radius: 50%，不把圆形烧进 SVG）。
 * 缺失时调用方回退显示 ISO 代码文字，绝不显示破图（<img onError>）。
 * CN / TW 复用既有语言旗标 zh-cn.svg / zh-tw.svg（B 组手绘方形画布，
 * 专为圆形裁切设计）；其余 159 个 ISO 用 flag-icons 7.6.0（MIT）4x3。
 */
import { ISO_TO_CONTINENT } from "./evaluation-continents";

/** 语言旗标文件名 → 国家 ISO 的别名（既有文件，不另存副本）。 */
const FLAG_ALIASES: Record<string, string> = {
  CN: "zh-cn",
  TW: "zh-tw",
};

/** 旗标文件已覆盖的 ISO（161 个大洲映射 ISO 全覆盖，见 tools/fetch-flags.py）。 */
export const KNOWN_FLAG_ISOS: ReadonlySet<string> = new Set(Object.keys(ISO_TO_CONTINENT));

/** ISO → 站内旗标路径。大小写不敏感；返回路径不保证文件存在（缺失时回退 ISO 文字）。 */
export function flagPath(iso: string): string {
  const upper = iso.toUpperCase();
  const file = FLAG_ALIASES[upper] ?? upper.toLowerCase();
  return `/flags/${file}.svg`;
}

/** 该 ISO 是否有已核实的旗标文件（161 个大洲映射 ISO 全覆盖）。 */
export function hasFlag(iso: string): boolean {
  return KNOWN_FLAG_ISOS.has(iso.toUpperCase());
}
