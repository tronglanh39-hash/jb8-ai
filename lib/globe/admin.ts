/**
 * 地球仪后台写路径校验（G11，纯函数，可单测）。
 *
 * 硬上限：T1+T2+T3（layer slug 为 cex / casino / dex 的轨道）成员总数 33，
 * 第 34 家拒绝写入并报错；黑名单 coinex、bk8、gmgn、sportsbet 永远不可入轨，
 * 即使后台尝试也拒绝。校验只认数据，不读 D1、不读文件。
 */

/** T1+T2+T3 成员总数硬上限（G11）。 */
export const GLOBE_MEMBER_CAP = 33;

/** 计入 33 上限的轨道 slug（T1/T2/T3）。 */
export const GLOBE_CAPPED_LAYERS: readonly string[] = ["cex", "casino", "dex"];

/** 永远不可入轨的黑名单（G11）。 */
export const GLOBE_BLACKLIST: readonly string[] = ["coinex", "bk8", "gmgn", "sportsbet"];

/** 流星配置取值范围（后台可配，G13 默认 30 秒赌场组 / 90 秒亚洲组）。 */
export const GLOBE_METEOR_LIMITS = {
  casinoCadenceSec: { min: 10, max: 300 },
  asianCadenceSec: { min: 30, max: 600 },
} as const;

export interface GlobeMeteorConfig {
  casinoCadenceSec: number;
  asianCadenceSec: number;
  asianArticleSlug: string;
}

export const DEFAULT_GLOBE_METEOR_CONFIG: GlobeMeteorConfig = {
  casinoCadenceSec: 30,
  asianCadenceSec: 90,
  asianArticleSlug: "top-5-asian-online-casinos-2026",
};

/** system_settings 里流星配置的键（复用既有表，不新迁移）。 */
export const GLOBE_METEOR_SETTINGS_KEY = "globe_meteor_config";

/**
 * 新增成员校验：返回 null = 可写入；返回字符串 = 拒绝原因（中文，前台直显）。
 * currentCappedTotal 为当前 T1+T2+T3 成员总数；existingSlugs 为全轨已有 slug。
 */
export function validateMemberInsert(args: {
  slug: string;
  layerSlug: string;
  currentCappedTotal: number;
  existingSlugs: readonly string[];
}): string | null {
  const slug = args.slug.trim().toLowerCase();
  if (!slug) return "平台 slug 不能为空。";
  if ((GLOBE_BLACKLIST as readonly string[]).includes(slug)) {
    return `平台 ${slug} 在黑名单内，永远不可入轨。`;
  }
  if (args.existingSlugs.some((s) => s.toLowerCase() === slug)) {
    return `平台 ${slug} 已在轨道上，不可重复入轨。`;
  }
  if (
    (GLOBE_CAPPED_LAYERS as readonly string[]).includes(args.layerSlug) &&
    args.currentCappedTotal >= GLOBE_MEMBER_CAP
  ) {
    return `T1+T2+T3 成员已满 ${GLOBE_MEMBER_CAP} 家，不可再加。`;
  }
  return null;
}

/** 解析 system_settings 里存的流星配置 JSON；非法/缺失时回默认。 */
export function parseMeteorConfig(raw: unknown): GlobeMeteorConfig {
  const fallback = { ...DEFAULT_GLOBE_METEOR_CONFIG };
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<GlobeMeteorConfig>;
    return validateMeteorConfig({
      casinoCadenceSec: parsed.casinoCadenceSec,
      asianCadenceSec: parsed.asianCadenceSec,
      asianArticleSlug: parsed.asianArticleSlug,
    }).config;
  } catch {
    return fallback;
  }
}

/**
 * 流星配置校验：非法值逐项回默认（不抛错）；返回清洗后的配置与是否被修正。
 * 文章 slug 只接受小写字母/数字/连字符。
 */
export function validateMeteorConfig(input: {
  casinoCadenceSec?: unknown;
  asianCadenceSec?: unknown;
  asianArticleSlug?: unknown;
}): { config: GlobeMeteorConfig; fixed: boolean } {
  let fixed = false;
  const clampCadence = (v: unknown, min: number, max: number, dflt: number): number => {
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n)) {
      fixed = true;
      return dflt;
    }
    const clamped = Math.min(max, Math.max(min, Math.trunc(n)));
    if (clamped !== n) fixed = true;
    return clamped;
  };
  const casinoCadenceSec = clampCadence(
    input.casinoCadenceSec,
    GLOBE_METEOR_LIMITS.casinoCadenceSec.min,
    GLOBE_METEOR_LIMITS.casinoCadenceSec.max,
    DEFAULT_GLOBE_METEOR_CONFIG.casinoCadenceSec,
  );
  const asianCadenceSec = clampCadence(
    input.asianCadenceSec,
    GLOBE_METEOR_LIMITS.asianCadenceSec.min,
    GLOBE_METEOR_LIMITS.asianCadenceSec.max,
    DEFAULT_GLOBE_METEOR_CONFIG.asianCadenceSec,
  );
  const rawSlug = typeof input.asianArticleSlug === "string" ? input.asianArticleSlug.trim() : "";
  const asianArticleSlug = /^[a-z0-9][a-z0-9-]*$/.test(rawSlug)
    ? rawSlug
    : DEFAULT_GLOBE_METEOR_CONFIG.asianArticleSlug;
  if (asianArticleSlug !== rawSlug) fixed = true;
  return { config: { casinoCadenceSec, asianCadenceSec, asianArticleSlug }, fixed };
}
