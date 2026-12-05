/**
 * 六维评测前端纯函数（无 JSX、无 next 依赖，可单元测试）。
 * 颜色与文案不在此处理；只做标题生成、强弱维度、视频 embed、国家分组、最高分判定。
 */

export interface DimLike {
  key: string;
  name: string;
  score: number;
  weight: number;
}

/** 最强/最弱维度：分数最高/最低；并列取权重更高者，再并列取维度顺序在前者。 */
export function strongestWeakest<T extends DimLike>(
  dimensions: T[],
): { strongest: T | null; weakest: T | null } {
  if (dimensions.length === 0) return { strongest: null, weakest: null };
  let strongest = dimensions[0];
  let weakest = dimensions[0];
  for (const d of dimensions.slice(1)) {
    if (d.score > strongest.score || (d.score === strongest.score && d.weight > strongest.weight)) {
      strongest = d;
    }
    if (d.score < weakest.score || (d.score === weakest.score && d.weight > weakest.weight)) {
      weakest = d;
    }
  }
  return { strongest, weakest };
}

/** 编辑标题由真实数据生成，不手写：模板 + 维度名均来自词典（本地化），
 * 占位符 {name}/{composite}/{grade}/{strong}/{weak}；维度名按 key 查 dimNames，
 * 缺 key 时回退 D1 原名（不静默回退中文模板）。 */
export function buildArticleTitle(
  name: string,
  composite: number,
  grade: string,
  dimensions: DimLike[],
  template: string,
  dimNames: Record<string, string>,
): string {
  const { strongest, weakest } = strongestWeakest(dimensions);
  const strong = strongest ? (dimNames[strongest.key] ?? strongest.name) : "";
  const weak = weakest ? (dimNames[weakest.key] ?? weakest.name) : "";
  return template
    .replace("{name}", name)
    .replace("{composite}", composite.toFixed(1))
    .replace("{grade}", grade)
    .replace("{strong}", strong)
    .replace("{weak}", weak);
}

/** YouTube embed：有指定视频用该视频（watch / youtu.be / embed 均转 embed）；否则用官方搜索 embed，不编造视频 ID。 */
export function youtubeEmbedUrl(videoUrl: string | null, searchQuery: string): string {
  const params = "autoplay=1&mute=1&playsinline=1&rel=0";
  if (videoUrl) {
    try {
      const u = new URL(videoUrl);
      let id = "";
      if (u.hostname.includes("youtu.be")) id = u.pathname.replace("/", "");
      else if (u.searchParams.get("v")) id = u.searchParams.get("v") ?? "";
      else if (u.pathname.startsWith("/embed/")) id = u.pathname.replace("/embed/", "").split("/")[0];
      if (id) return `https://www.youtube.com/embed/${encodeURIComponent(id)}?${params}`;
    } catch {
      // 非法 URL 时回退搜索 embed。
    }
  }
  return `https://www.youtube.com/embed?listType=search&list=${encodeURIComponent(searchQuery)}&${params}`;
}

/** YouTube 搜索结果页链接（播放器加载失败时的回退按钮）。 */
export function youtubeSearchUrl(searchQuery: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`;
}

export type Continent = "亚洲" | "欧洲" | "北美洲" | "南美洲" | "非洲" | "大洋洲";

export const CONTINENT_ORDER: Continent[] = ["亚洲", "欧洲", "北美洲", "南美洲", "非洲", "大洋洲"];

/** 国家按大洲分组（UN M49；未知 ISO 归入其映射缺失时跳过，不编造分组）。 */
export function groupCountriesByContinent<T extends { iso: string }>(
  entries: T[],
  continentOf: (iso: string) => Continent | undefined,
): Array<{ continent: Continent; entries: T[] }> {
  const groups = new Map<Continent, T[]>();
  for (const e of entries) {
    const c = continentOf(e.iso);
    if (!c) continue;
    const list = groups.get(c) ?? [];
    list.push(e);
    groups.set(c, list);
  }
  return CONTINENT_ORDER.filter((c) => (groups.get(c) ?? []).length > 0).map((c) => ({
    continent: c,
    entries: groups.get(c) ?? [],
  }));
}

/** 逐行最高分判定：最大值（null 视为 -1）所在列为 true；并列全标。 */
export function highestIndexes(values: Array<number | null>): boolean[] {
  const nums = values.map((v) => (v === null || v === undefined ? -1 : v));
  const max = Math.max(...nums);
  return nums.map((v) => v === max && max >= 0);
}
