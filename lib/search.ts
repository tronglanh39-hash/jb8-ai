/**
 * JB8.ai — Web3 平台模糊搜索（A 组，B6）。
 *
 * 旧实现是单字段 `includes` 子串匹配：多词查询（"crypto casino"）、
 * 别名（"okex" → OKX）、分隔符差异（"gate io" → Gate.io）与打字错误
 * （"binace" → Binance）都搜不到，且结果不排序。
 *
 * 本模块无外部依赖：
 *  - 归一化：小写、去重音、分隔符（空格 / - / _ / .）统一为空格；
 *  - 匹配面：平台名、slug、别名、分类标签（调用方传入本地化标签）、
 *    平台标签（调用方经 SearchOptions.tagNamesBySlug 按 slug 传入本地化标签名，与分类同级）、
 *    tagline、描述；整串查询与别名精确相等时（如 "okex"）同样给精确级加分；
 *  - 评分：精确 > 前缀 > 子串 > 别名 > 子序列（"bnc" → Binance）>
 *    容错（编辑距离 ≤2，如 "binace"）；多词查询要求每个词都命中
 *    （AND），否则不返回；结果按分数降序、同分按名称升序。
 *  - 只做匹配与排序，不编造平台、不改数据。
 * 配置入口见文件末尾 getSearchConfig（后台 /admin/settings「站内搜索」区）。
 */
import { getSetting } from "./site-config";
import type { D1Like } from "./d1";

export interface SearchablePlatform {
  slug: string;
  name: string;
  category: string;
  tagline: string;
  description: string;
}

export interface RankedPlatform<T extends SearchablePlatform> {
  platform: T;
  score: number;
}

/** 常见简称 / 旧名 / 代币符号（事实别名，不编造不存在的关系）。 */
export const PLATFORM_ALIASES: Record<string, string[]> = {
  okx: ["okex"],
  "gate-io": ["gateio"],
  "1inch": ["1 inch"],
  pancakeswap: ["cake"],
  uniswap: ["uni"],
  cwallet: ["1000x"],
  tokenpocket: ["tp wallet"],
  hyperliquid: ["hyper"],
};

/** 小写 + 去重音 + 分隔符统一为空格 + 合并多余空格。 */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** 去掉全部空格与分隔符的紧凑形式，用于子序列 / 容错匹配。 */
export function compactSearchText(value: string): string {
  return normalizeSearchText(value).replace(/\s+/g, "");
}

function isSubsequence(needle: string, haystack: string): boolean {
  if (!needle) return true;
  let i = 0;
  for (const ch of haystack) {
    if (ch === needle[i]) {
      i += 1;
      if (i === needle.length) return true;
    }
  }
  return false;
}

/** 编辑距离（上限 maxDist，超限提前返回 > maxDist，避免 O(n·m) 爆炸）。 */
export function editDistance(a: string, b: string, maxDist = 2): number {
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > maxDist) return maxDist + 1;
    prev = cur;
  }
  return prev[b.length];
}

export interface SearchOptions {
  /** 本地化分类标签（默认用英文品牌分类名）；用于匹配 "exchange" 等词。 */
  categoryLabel?: (platform: SearchablePlatform) => string;
  /**
   * 标签名（W-A/W-1：搜标签词如 "defi" 也能命中；调用方按 slug 传本地化标签名，
   * 未传则不按标签匹配）。标签命中与分类同级（category 权重）。
   */
  tagNamesBySlug?: ReadonlyMap<string, readonly string[]>;
  /** 匹配权重（默认 DEFAULT_SEARCH_WEIGHTS；调用方用 getSearchWeights 从后台配置读取）。 */
  weights?: SearchWeights;
}

/* ------------------------------------------------------------------ */
/* 搜索匹配权重（F3，N12，2026-11-28）：后台可配                             */
/* system_settings 键（后台 /admin/settings「站内搜索」区「搜索权重」）：     */
/*   search_weight_exact / alias / prefix / alias_prefix / substring /      */
/*   alias_substring / subsequence / fuzzy / category / text（单项 0–1000，  */
/*   默认见 DEFAULT_SEARCH_WEIGHTS），                                       */
/*   search_bonus_exact_query / prefix_query / substring_query（整串加分，    */
/*   0–10000）。未配 / 非整数 / 超范围时回默认（见 getSearchWeights）。        */
/* ------------------------------------------------------------------ */

/** 匹配权重：越大越优先。exact=名称/slug 精确；alias=别名精确；prefix=名称/ */
/** slug 前缀；alias_prefix=别名前缀；substring=名称/slug 子串；              */
/** alias_substring=别名子串；subsequence=子序列；fuzzy=容错；category=分类； */
/** text=简介/描述。bonus_* 为整串查询的额外加分（保证精确结果排最前）。   */
export interface SearchWeights {
  exact: number;
  alias: number;
  prefix: number;
  aliasPrefix: number;
  substring: number;
  aliasSubstring: number;
  subsequence: number;
  fuzzy: number;
  category: number;
  text: number;
  bonusExactQuery: number;
  bonusPrefixQuery: number;
  bonusSubstringQuery: number;
}

export const DEFAULT_SEARCH_WEIGHTS: SearchWeights = {
  exact: 100,
  alias: 90,
  prefix: 85,
  aliasPrefix: 80,
  substring: 70,
  aliasSubstring: 65,
  subsequence: 60,
  fuzzy: 55,
  category: 50,
  text: 30,
  bonusExactQuery: 1000,
  bonusPrefixQuery: 800,
  bonusSubstringQuery: 600,
};

/** 权重字段 → system_settings 键 / 取值范围 / 后台编辑区标签（后台校验与 UI 共用）。 */
export const SEARCH_WEIGHT_SETTING_KEYS: ReadonlyArray<{
  field: keyof SearchWeights;
  setting: string;
  min: number;
  max: number;
  label: string;
}> = [
  { field: "exact", setting: "search_weight_exact", min: 0, max: 1000, label: "名称/_slug 精确" },
  { field: "alias", setting: "search_weight_alias", min: 0, max: 1000, label: "别名精确" },
  { field: "prefix", setting: "search_weight_prefix", min: 0, max: 1000, label: "名称/slug 前缀" },
  { field: "aliasPrefix", setting: "search_weight_alias_prefix", min: 0, max: 1000, label: "别名前缀" },
  { field: "substring", setting: "search_weight_substring", min: 0, max: 1000, label: "名称/slug 子串" },
  { field: "aliasSubstring", setting: "search_weight_alias_substring", min: 0, max: 1000, label: "别名子串" },
  { field: "subsequence", setting: "search_weight_subsequence", min: 0, max: 1000, label: "子序列" },
  { field: "fuzzy", setting: "search_weight_fuzzy", min: 0, max: 1000, label: "容错" },
  { field: "category", setting: "search_weight_category", min: 0, max: 1000, label: "分类" },
  { field: "text", setting: "search_weight_text", min: 0, max: 1000, label: "简介/描述" },
  { field: "bonusExactQuery", setting: "search_bonus_exact_query", min: 0, max: 10000, label: "整串精确加分" },
  { field: "bonusPrefixQuery", setting: "search_bonus_prefix_query", min: 0, max: 10000, label: "整串前缀加分" },
  { field: "bonusSubstringQuery", setting: "search_bonus_substring_query", min: 0, max: 10000, label: "整串子串加分" },
];

function parseSearchWeight(raw: string | null, min: number, max: number, fallback: number): number {
  const n = raw === null ? NaN : Number(raw);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
}

/** 读搜索权重（system_settings search_weight_* 与 search_bonus_*）：无 D1/无键/非法值时该项回默认。 */
export async function getSearchWeights(db: D1Like | null): Promise<SearchWeights> {
  const out = { ...DEFAULT_SEARCH_WEIGHTS };
  if (!db) return out;
  const raws = await Promise.all(SEARCH_WEIGHT_SETTING_KEYS.map((k) => getSetting(db, k.setting)));
  for (let i = 0; i < SEARCH_WEIGHT_SETTING_KEYS.length; i += 1) {
    const k = SEARCH_WEIGHT_SETTING_KEYS[i];
    out[k.field] = parseSearchWeight(raws[i], k.min, k.max, DEFAULT_SEARCH_WEIGHTS[k.field]);
  }
  return out;
}

/** 校验单条权重设置值（后台 PUT 共用）：非法返回错误文案，通过返回 null。 */
export function validateSearchWeightSetting(key: string, raw: string): string | null {
  const def = SEARCH_WEIGHT_SETTING_KEYS.find((k) => k.setting === key);
  if (!def) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < def.min || n > def.max) {
    return `${key} 须为 ${def.min}–${def.max} 的整数`;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* 站内搜索后台配置（F 组 2026-11-26，E 组 G8：最小配置入口）            */
/* system_settings 四键（后台 /admin/settings「站内搜索」区）：           */
/* - search_scope_platforms：站内搜索是否搜平台（"1"/"0"，默认 1）；      */
/* - search_scope_community：是否搜趣社区帖子（"1"/"0"，默认 1）；        */
/* - search_limit_platforms：平台结果上限（1–50，默认 20）；             */
/* - search_limit_community：帖子结果上限（1–50，默认 20）。             */
/* 匹配权重见上（F3 N12，search_weight_* 与 search_bonus_*，默认见             */
/* DEFAULT_SEARCH_WEIGHTS）。未配/非法值回默认。                          */
/* ------------------------------------------------------------------ */

export interface SearchConfig {
  platformsEnabled: boolean;
  communityEnabled: boolean;
  limitPlatforms: number;
  limitCommunity: number;
}

export const DEFAULT_SEARCH_CONFIG: SearchConfig = {
  platformsEnabled: true,
  communityEnabled: true,
  limitPlatforms: 20,
  limitCommunity: 20,
};

function parseSearchLimit(raw: string | null, fallback: number): number {
  const n = raw === null ? NaN : Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 50 ? n : fallback;
}

/** 读站内搜索配置（system_settings search_*）：无 D1/无键/非法值时回默认。 */
export async function getSearchConfig(db: D1Like | null): Promise<SearchConfig> {
  const [scopeP, scopeC, limP, limC] = await Promise.all([
    getSetting(db, "search_scope_platforms"),
    getSetting(db, "search_scope_community"),
    getSetting(db, "search_limit_platforms"),
    getSetting(db, "search_limit_community"),
  ]);
  return {
    platformsEnabled: scopeP !== "0",
    communityEnabled: scopeC !== "0",
    limitPlatforms: parseSearchLimit(limP, DEFAULT_SEARCH_CONFIG.limitPlatforms),
    limitCommunity: parseSearchLimit(limC, DEFAULT_SEARCH_CONFIG.limitCommunity),
  };
}

/**
 * 单个词在某平台上的最佳命中分数（0 = 未命中）。
 * 名称 / slug / 别名优先于 tagline / 描述；精确与前缀优先于子串。
 * 标签（tagNames）与分类同级：词长 ≥2 时标签精确或子串命中即得分。
 */
function tokenScore(
  token: string,
  p: SearchablePlatform,
  categoryLabel: string,
  tagNames: string[],
  w: SearchWeights = DEFAULT_SEARCH_WEIGHTS,
): number {
  const compactToken = token.replace(/\s+/g, "");
  const name = normalizeSearchText(p.name);
  const nameCompact = compactSearchText(p.name);
  const slug = normalizeSearchText(p.slug);
  const slugCompact = compactSearchText(p.slug);
  const aliases = (PLATFORM_ALIASES[p.slug] ?? []).map(normalizeSearchText);
  const aliasCompact = aliases.map((a) => a.replace(/\s+/g, ""));
  const category = normalizeSearchText(categoryLabel);
  const tagline = normalizeSearchText(p.tagline);
  const description = normalizeSearchText(p.description);

  if (name === token || slug === token) return w.exact;
  if (aliases.includes(token)) return w.alias;
  if (token.length >= 2 && (name.startsWith(token) || slug.startsWith(token))) return w.prefix;
  if (aliases.some((a) => a.startsWith(token))) return w.aliasPrefix;
  if (name.includes(token) || slug.includes(token)) return w.substring;
  if (aliases.some((a) => a.includes(token))) return w.aliasSubstring;
  // 子序列：少打字母也能命中，如 "bnc" → Binance、"okx" 仍精确优先。
  if (
    compactToken.length >= 3 &&
    (isSubsequence(compactToken, nameCompact) || isSubsequence(compactToken, slugCompact))
  ) {
    return w.subsequence;
  }
  // 容错：词长 ≥5 时允许少量字母打错（如 "binace" → Binance）；
  // 短词不用容错，否则 "cake" 会因编辑距离 1~2 误中 Gate / Stake。
  if (compactToken.length >= 5) {
    const allowed = compactToken.length >= 7 ? 2 : 1;
    const nameWords = name.split(" ");
    const best = Math.min(
      ...nameWords.map((w) => editDistance(compactToken, w.replace(/\s+/g, ""), allowed)),
      editDistance(compactToken, slugCompact, allowed),
      ...aliasCompact.map((a) => editDistance(compactToken, a, allowed)),
    );
    if (best <= allowed) return w.fuzzy;
  }
  if (category && category.includes(token)) return w.category;
  // 标签：词长 ≥2 时标签精确或子串命中，与分类同级（如 "defi" 命中带该标签的平台）。
  if (
    token.length >= 2 &&
    tagNames.some((t) => t === token || t.includes(token))
  ) {
    return w.category;
  }
  // 2 字母以下的短词不匹配简介 / 描述，否则 "io" 会因 extension /
  // provision 等词误中大量无关平台（"gate io" 应只命中 Gate.io）。
  if (token.length <= 2) return 0;
  if (tagline.includes(token) || description.includes(token)) return w.text;
  return 0;
}

/**
 * 模糊搜索：返回按分数排序的命中列表（分数 0 不返回）。
 * 空查询返回 []；多词查询要求每个词都命中（AND）。
 */
export function searchPlatforms<T extends SearchablePlatform>(
  platforms: readonly T[],
  query: string,
  options: SearchOptions = {},
): Array<RankedPlatform<T>> {
  const q = normalizeSearchText(query);
  if (!q) return [];
  const tokens = q.split(" ").filter(Boolean);
  const labelOf =
    options.categoryLabel ??
    ((p: SearchablePlatform) => p.category);
  const w = options.weights ?? DEFAULT_SEARCH_WEIGHTS;

  const ranked: Array<RankedPlatform<T>> = [];
  for (const p of platforms) {
    const categoryLabel = labelOf(p);
    const tagNames = (options.tagNamesBySlug?.get(p.slug) ?? [])
      .map(normalizeSearchText)
      .filter(Boolean);
    // 整串精确 / 前缀命中给额外加分，保证精确结果排最前。
    // 多词别名（"1 inch"、"tp wallet"）按单 token 永远 match 不上：
    // 整串查询与别名精确相等时同样给精确级加分（如 "okex" → OKX）。
    const name = normalizeSearchText(p.name);
    const slug = normalizeSearchText(p.slug);
    let bonus = 0;
    if (name === q || slug === q) bonus = w.bonusExactQuery;
    else if (q.length >= 2 && (name.startsWith(q) || slug.startsWith(q))) bonus = w.bonusPrefixQuery;
    else if (name.includes(q) || slug.includes(q)) bonus = w.bonusSubstringQuery;
    const aliases = (PLATFORM_ALIASES[p.slug] ?? []).map(normalizeSearchText);
    if (aliases.includes(q)) bonus = Math.max(bonus, w.bonusExactQuery);

    let score = bonus;
    let allMatched = true;
    for (const token of tokens) {
      const s = tokenScore(token, p, categoryLabel, tagNames, w);
      if (s === 0) {
        allMatched = false;
        break;
      }
      score += s;
    }
    if (allMatched && score > 0) ranked.push({ platform: p, score });
  }
  ranked.sort(
    (a, b) => b.score - a.score || a.platform.name.localeCompare(b.platform.name),
  );
  return ranked;
}

/** 只要平台列表（去掉分数），供页面 / API 直接使用。 */
export function filterPlatforms<T extends SearchablePlatform>(
  platforms: readonly T[],
  query: string,
  options: SearchOptions = {},
): T[] {
  return searchPlatforms(platforms, query, options).map((r) => r.platform);
}
