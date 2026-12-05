/**
 * JB8.ai — 平台有效评分（B 组，V3.8 第 2 节；D 组 2026-11-27 默认 10 人 5 星；
 * P0-2 2026-11-30 用户决定：默认值口径废止，改为真实聚合；
 * W-D 2026-11-30 方案 A：35 人模拟评分，用户 2026-11-30 12:24 选定，
 * 规约见 docs/RATING_35_SPEC_20261130.md——P0-2 的“<5 条 → 评价不足”废止）。
 *
 * 新规则（方案 A）：
 * - 优先级：手动锁定 > 真实评价（approved ≥ 5 条时用真实均分+真实条数+
 *   真实分布）> 35 人模拟默认（真实 < 5 条时，显式五档星数推导出的评分与
 *   35 条）> “暂无评分”（仅当某平台连模拟默认都没有，即 platforms 行五列
 *   星数为空时，rating null）。永不显示空星星。
 * - 模拟默认两档（migration-050 回填）：优先 7 家赌场 30×5★+3×4★+1×3★+
 *   1×2★+0×1★ = 35 条、4.8 分；其余在营平台 24×5★+7×4★+2×3★+1×2★+
 *   1×1★ = 35 条、4.5 分。已下架（GMGN、BK8 等）不动。
 * - 管理员手动锁定（platform_rating_adjustments active=1）仍优先：
 *   锁定分直接展示（0–5，一位小数），评价数仍按“有真实评价 → 真实数，
 *   否则后台默认条数”，分布按手动分拆分——手动锁定是带原因 + 审计的
 *   显式人工决定，不是种子默认值，故不在模拟默认之列。
 * - platforms.default_* 列与 getPlatformDefaults / resolvePlatformDefaults /
 *   defaultDistribution 保留；显式星数现为五列（migration-040 的
 *   default_stars_5 / default_stars_4 + migration-050 的 default_stars_3 /
 *   default_stars_2 / default_stars_1）。
 * - 前台只显示分数 + 星级 + 评价数 + 分布，绝不出现“编辑评分”“管理员调整”等任何来源标识。
 *
 * 本模块只读库、不写库；手动调整与默认值调整的写入口在
 * app/api/admin/platforms/[id]/rating/**，调整原因与审计日志在后台。
 * 兼容：platforms.default_rating 列来自 migration-008，
 * platforms.default_review_count 列来自 migration-017；
 * platforms.default_stars_5 / default_stars_4 列来自 migration-040；
 * platforms.default_stars_3 / default_stars_2 / default_stars_1 列来自
 * migration-050；旧库无此列时按 5.0 / 10 条处理（仅后台读取口径）。
 * 不写 35 条假评价行进 platform_reviews 表；不用 Math.random；同一平台
 * 每次展示一致（分布只存在 platforms 行的显式星数列里）。
 */
import type { D1Like } from "./d1";

/** 无有效评价时的默认综合评分（五星），后台可按平台调整（platforms.default_rating）。 */
export const DEFAULT_RATING = 5.0;
/** 无有效评价时的默认评价数，后台可按平台调整（platforms.default_review_count）。 */
export const DEFAULT_REVIEW_COUNT = 10;
/** 后台可设的默认评价数上限（防误填过大数字）。 */
export const MAX_DEFAULT_REVIEW_COUNT = 100;

export interface EffectiveRating {
  /**
   * 有效评分（一位小数）；仅当无手动锁定、无 ≥5 条 approved 真实评价、
   * 且 platforms 行五列显式星数为空时为 null（前台显示 strings.noRating
   * “暂无评分”，方案 A 2026-11-30）；真实 <5 条且有模拟默认时返回模拟分。
   */
  rating: number | null;
  /**
   * 前台展示用评价数：真实 approved 计数（≥5 条时）；真实 <5 条时取模拟
   * 默认条数（35 条）；无模拟默认时为真实 approved 计数；仅手动锁定且
   * 无真实评价时取后台默认评价数。注意：这不是“真实评价数”——
   * 后台管理接口另行返回真实计数。
   */
  reviewCount: number;
}

export interface RatingDistribution {
  1: number;
  2: number;
  3: number;
  4: number;
  5: number;
}

/** 某平台的后台默认评分/默认评价数/显式默认星数（读 platforms 行；无行或旧库缺列时取全局默认）。 */
export interface PlatformDefaults {
  defaultRating: number;
  defaultReviewCount: number;
  /** 显式默认 5 星条数（migration-040）；null = 未设置，走按分拆分布。 */
  defaultStars5: number | null;
  /** 显式默认 4 星条数（migration-040）；null = 未设置，走按分拆分布。 */
  defaultStars4: number | null;
  /** 显式默认 3 星条数（migration-050）；null = 未设置，走按分拆分布。 */
  defaultStars3: number | null;
  /** 显式默认 2 星条数（migration-050）；null = 未设置，走按分拆分布。 */
  defaultStars2: number | null;
  /** 显式默认 1 星条数（migration-050）；null = 未设置，走按分拆分布。 */
  defaultStars1: number | null;
}

/** platforms 行的默认评分相关列（读库用；旧库可能缺 default_stars_* 列）。 */
export interface PlatformDefaultsRow {
  default_rating: number | null;
  default_review_count: number | null;
  default_stars_5?: number | null;
  default_stars_4?: number | null;
  default_stars_3?: number | null;
  default_stars_2?: number | null;
  default_stars_1?: number | null;
}

/** 显式星数条数取整并 clamp 到 0–100；空值/非法值取 null（= 未设置）。 */
function clampStars(n: unknown): number | null {
  if (n === null || n === undefined || n === "") return null;
  const v = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(v)) return null;
  const i = Math.floor(v);
  if (i < 0 || i > MAX_DEFAULT_REVIEW_COUNT) return null;
  return i;
}

/**
 * 显式默认星数分布（migration-040 两档 + migration-050 扩展到五档）：
 * 5 星与 4 星两列都非空且和 > 0 时生效；3/2/1 星三列为空时按 0 计
 * （migration-040 时代的行只有两列，读路径兼容，不丢旧分布）；
 * 五列全空、或 5/4 星缺一列、或五者之和为 0 时返回 null，
 * 走旧的（default_rating, default_review_count）+ defaultDistribution。
 * 仅凭（评分，条数）无法精确还原 12×5★+10×4★（defaultDistribution(4.5, 22)
 * 会拆成 11/11），所以分布必须显式存，不能只改 rating/count。
 * 读路径不强制总和 = 35（总和 35 由写路径保证：migration-050 回填与后台
 * 面板校验；旧 27/22 条行照常按其和推导）。
 */
export function explicitStars(
  stars5: unknown,
  stars4: unknown,
  stars3?: unknown,
  stars2?: unknown,
  stars1?: unknown,
): { stars5: number; stars4: number; stars3: number; stars2: number; stars1: number } | null {
  const s5 = clampStars(stars5);
  const s4 = clampStars(stars4);
  if (s5 === null || s4 === null) return null;
  // 3/2/1 星为空 = migration-040 时代的行（只有两列），按 0 计；非法值同样按 0 计。
  const s3 = clampStars(stars3) ?? 0;
  const s2 = clampStars(stars2) ?? 0;
  const s1 = clampStars(stars1) ?? 0;
  if (s5 + s4 + s3 + s2 + s1 === 0) return null;
  return { stars5: s5, stars4: s4, stars3: s3, stars2: s2, stars1: s1 };
}

/**
 * 由 platforms 行解析后台默认值（单点解析，三处共用）：
 * 显式星数生效时 count = 五者之和、rating =
 * round1((5*s5 + 4*s4 + 3*s3 + 2*s2 + 1*s1) / 和)，分布 = 五档原值；
 * 否则沿用（default_rating, default_review_count）+ defaultDistribution。
 * 例：30/3/1/1/0 → 35 条、4.8 分；24/7/2/1/1 → 35 条、4.5 分（方案 A）；
 * 旧 22/5 → 27 条、4.8 分；12/10 → 22 条、4.5 分。
 */
export function resolvePlatformDefaults(row: PlatformDefaultsRow): PlatformDefaults {
  const stars = explicitStars(
    row.default_stars_5,
    row.default_stars_4,
    row.default_stars_3,
    row.default_stars_2,
    row.default_stars_1,
  );
  const defaultRating =
    row.default_rating === null || row.default_rating === undefined
      ? DEFAULT_RATING
      : clampDefault(row.default_rating);
  const defaultReviewCount =
    row.default_review_count === null || row.default_review_count === undefined
      ? DEFAULT_REVIEW_COUNT
      : clampDefaultReviewCount(row.default_review_count);
  if (stars) {
    const total = stars.stars5 + stars.stars4 + stars.stars3 + stars.stars2 + stars.stars1;
    return {
      defaultRating: round1(
        (5 * stars.stars5 + 4 * stars.stars4 + 3 * stars.stars3 + 2 * stars.stars2 + 1 * stars.stars1) / total,
      ),
      defaultReviewCount: total,
      defaultStars5: stars.stars5,
      defaultStars4: stars.stars4,
      defaultStars3: stars.stars3,
      defaultStars2: stars.stars2,
      defaultStars1: stars.stars1,
    };
  }
  return {
    defaultRating,
    defaultReviewCount,
    defaultStars5: null,
    defaultStars4: null,
    defaultStars3: null,
    defaultStars2: null,
    defaultStars1: null,
  };
}

/** 由已解析的默认值取显式分布；未设显式星数时返回 null（调用方走 defaultDistribution）。 */
export function explicitDistribution(defaults: PlatformDefaults): RatingDistribution | null {
  const stars = explicitStars(
    defaults.defaultStars5,
    defaults.defaultStars4,
    defaults.defaultStars3,
    defaults.defaultStars2,
    defaults.defaultStars1,
  );
  if (!stars) return null;
  return { 1: stars.stars1, 2: stars.stars2, 3: stars.stars3, 4: stars.stars4, 5: stars.stars5 };
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function clampManual(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return round1(Math.min(5, Math.max(0, n)));
}

function clampDefault(n: unknown): number {
  const v = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(v)) return DEFAULT_RATING;
  return round1(Math.min(5, Math.max(0, v)));
}

/** 默认评价数取整并 clamp 到 0–100；非法值取全局默认 10。 */
export function clampDefaultReviewCount(n: unknown): number {
  const v = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(v)) return DEFAULT_REVIEW_COUNT;
  return Math.min(MAX_DEFAULT_REVIEW_COUNT, Math.max(0, Math.floor(v)));
}

/**
 * 默认评分分布：把默认条数拆到默认分相邻的两档星级，使分布的平均分 = 默认分。
 * 默认 5.0/10 条时即 10 条全 5 星；4.5/10 条 → 5 星 5 条 + 4 星 5 条；
 * 4.2/10 条 → 5 星 2 条 + 4 星 8 条。0–1 分无 0 星档，全落 1 星档。
 */
export function defaultDistribution(rating: number, count: number): RatingDistribution {
  const dist: RatingDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const n = clampDefaultReviewCount(count);
  if (n === 0) return dist;
  const r = clampDefault(rating);
  if (r >= 5) {
    dist[5] = n;
    return dist;
  }
  if (r <= 1) {
    dist[1] = n;
    return dist;
  }
  const lo = Math.floor(r);
  const hiCount = Math.round((r - lo) * n);
  dist[lo as 1 | 2 | 3 | 4] = n - hiCount;
  dist[(lo + 1) as 2 | 3 | 4 | 5] = hiCount;
  return dist;
}

/** 读某平台的后台默认评分；列不存在（未应用 migration-008 的旧库）时返回 5.0。 */
async function getDefaultRating(db: D1Like, slug: string): Promise<number> {
  try {
    const row = await db
      .prepare("SELECT default_rating FROM platforms WHERE slug = ? AND deleted_at IS NULL")
      .bind(slug)
      .first<{ default_rating: number | null }>();
    if (row && row.default_rating !== null && row.default_rating !== undefined) {
      return clampDefault(row.default_rating);
    }
  } catch {
    // 无 default_rating 列的旧库：按默认 5.0。
  }
  return DEFAULT_RATING;
}

/** 读某平台的后台默认评价数；列不存在（未应用 migration-017 的旧库）时返回 10。 */
async function getDefaultReviewCount(db: D1Like, slug: string): Promise<number> {
  try {
    const row = await db
      .prepare("SELECT default_review_count FROM platforms WHERE slug = ? AND deleted_at IS NULL")
      .bind(slug)
      .first<{ default_review_count: number | null }>();
    if (row && row.default_review_count !== null && row.default_review_count !== undefined) {
      return clampDefaultReviewCount(row.default_review_count);
    }
  } catch {
    // 无 default_review_count 列的旧库：按默认 10 条。
  }
  return DEFAULT_REVIEW_COUNT;
}

/** 读某平台的后台默认值（评分 + 评价数 + 显式星数）；旧库缺列时按 5.0/10 条回退。 */
export async function getPlatformDefaults(db: D1Like, slug: string): Promise<PlatformDefaults> {
  try {
    const row = await db
      .prepare(
        "SELECT default_rating, default_review_count, default_stars_5, default_stars_4, default_stars_3, default_stars_2, default_stars_1 FROM platforms WHERE slug = ? AND deleted_at IS NULL",
      )
      .bind(slug)
      .first<PlatformDefaultsRow>();
    if (row) return resolvePlatformDefaults(row);
  } catch {
    // 未应用 migration-040/050 的旧库（无 default_stars_* 列）：走旧的两列分开读。
  }
  const [defaultRating, defaultReviewCount] = await Promise.all([
    getDefaultRating(db, slug),
    getDefaultReviewCount(db, slug),
  ]);
  return {
    defaultRating,
    defaultReviewCount,
    defaultStars5: null,
    defaultStars4: null,
    defaultStars3: null,
    defaultStars2: null,
    defaultStars1: null,
  };
}

/**
 * 取某平台的有效评分（方案 A，2026-11-30）：
 * 手动锁定优先；否则 approved 真实评价 ≥ 5 条 → 真实平均分；
 * 真实评价 < 5 条 → 35 人模拟默认（显式五档星数推导出的评分 + 35 条）；
 * 连模拟默认都没有（五列星数为空）→ rating null + 真实评价数，
 * 前台显示 strings.noRating“暂无评分”。
 * db 为 D1Like；调用方传入 getDb() 的结果（无库时调用方自行回退）。
 * 返回只含 rating + reviewCount 两个字段：/api/apps/rating 的响应键名固定，
 * 不得附加来源标识字段（见 tests/ratings-e-group.test.ts）。
 */
export async function getEffectiveRating(db: D1Like, slug: string): Promise<EffectiveRating> {
  const [manual, agg, defaults] = await Promise.all([
    db
      .prepare(
        "SELECT manual_rating FROM platform_rating_adjustments WHERE platform_slug = ? AND active = 1 ORDER BY created_at DESC LIMIT 1",
      )
      .bind(slug)
      .first<{ manual_rating: number }>(),
    db
      .prepare(
        "SELECT COUNT(*) AS n, AVG(rating) AS avg FROM platform_reviews WHERE platform_slug = ? AND status = 'approved'",
      )
      .bind(slug)
      .first<{ n: number; avg: number | null }>(),
    getPlatformDefaults(db, slug),
  ]);
  const realCount = agg?.n ?? 0;
  // 手动锁定（带原因 + 审计的显式人工决定）仍优先展示锁定分；
  // 评价数仍按“有真实评价 → 真实数，否则默认条数”。
  if (manual) {
    return {
      rating: clampManual(manual.manual_rating),
      reviewCount: realCount > 0 ? realCount : defaults.defaultReviewCount,
    };
  }
  if (realCount >= 5 && agg?.avg !== null && agg?.avg !== undefined) {
    return { rating: round1(agg.avg), reviewCount: realCount };
  }
  // 无手动锁定、真实评价 < 5 条：有显式星数 → 35 人模拟默认（评分 + 35 条）；
  // 五列星数全空 → 无模拟默认，rating null（前台“暂无评分”），评价数 = 真实数。
  if (defaults.defaultStars5 !== null) {
    return { rating: defaults.defaultRating, reviewCount: defaults.defaultReviewCount };
  }
  return { rating: null, reviewCount: realCount };
}

/** 批量取多个平台的有效评分（类目页排序用，避免 N+1 查询）。 */
export async function getEffectiveRatings(
  db: D1Like,
  slugs: string[],
): Promise<Map<string, EffectiveRating>> {
  const out = new Map<string, EffectiveRating>();
  if (slugs.length === 0) return out;
  const placeholders = slugs.map(() => "?").join(",");
  // 后台默认值（无列的旧库按 5.0 / 10 条；无行（未知 slug）也按全局默认）。
  // 评分、条数、显式星数分开查：旧库缺其中一列时其余列仍生效；三列汇总后
  // 走同一 resolvePlatformDefaults 解析（显式星数优先推导评分/条数）。
  // 三路查询互不依赖，并行取（2026-12-01 首页卡顿修复 home-lag：
  // 此前串行 await，每路一次 D1 往返）。
  const [defaultRatings, defaultCounts, defaultStars] = await Promise.all([
    (async (): Promise<Map<string, number>> => {
      try {
        const { results } = await db
          .prepare(`SELECT slug, default_rating FROM platforms WHERE slug IN (${placeholders}) AND deleted_at IS NULL`)
          .bind(...slugs)
          .all<{ slug: string; default_rating: number | null }>();
        return new Map(
          results.map((r) => [r.slug, r.default_rating === null || r.default_rating === undefined ? DEFAULT_RATING : clampDefault(r.default_rating)]),
        );
      } catch {
        return new Map(slugs.map((s) => [s, DEFAULT_RATING]));
      }
    })(),
    (async (): Promise<Map<string, number>> => {
      try {
        const { results } = await db
          .prepare(`SELECT slug, default_review_count FROM platforms WHERE slug IN (${placeholders}) AND deleted_at IS NULL`)
          .bind(...slugs)
          .all<{ slug: string; default_review_count: number | null }>();
        return new Map(
          results.map((r) => [r.slug, r.default_review_count === null || r.default_review_count === undefined ? DEFAULT_REVIEW_COUNT : clampDefaultReviewCount(r.default_review_count)]),
        );
      } catch {
        return new Map(slugs.map((s) => [s, DEFAULT_REVIEW_COUNT]));
      }
    })(),
    (async (): Promise<
      Map<
        string,
        { stars5: number; stars4: number; stars3: number; stars2: number; stars1: number } | null
      >
    > => {
      try {
        const { results } = await db
          .prepare(`SELECT slug, default_stars_5, default_stars_4, default_stars_3, default_stars_2, default_stars_1 FROM platforms WHERE slug IN (${placeholders}) AND deleted_at IS NULL`)
          .bind(...slugs)
          .all<{ slug: string; default_stars_5: number | null; default_stars_4: number | null; default_stars_3: number | null; default_stars_2: number | null; default_stars_1: number | null }>();
        return new Map(
          results.map((r) => [
            r.slug,
            explicitStars(r.default_stars_5, r.default_stars_4, r.default_stars_3, r.default_stars_2, r.default_stars_1),
          ]),
        );
      } catch {
        // 未应用 migration-040/050 的旧库：无显式星数，走（评分，条数）解析。
        return new Map(slugs.map((s) => [s, null]));
      }
    })(),
  ]);
  /** 某 slug 解析后的后台默认值（与 getPlatformDefaults 同一解析；手动锁定时作评价数回退、<5 条时作模拟默认用）。 */
  const defaultsFor = (slug: string): PlatformDefaults => {
    const stars = defaultStars.get(slug);
    return resolvePlatformDefaults({
      default_rating: defaultRatings.get(slug) ?? null,
      default_review_count: defaultCounts.get(slug) ?? null,
      default_stars_5: stars?.stars5 ?? null,
      default_stars_4: stars?.stars4 ?? null,
      default_stars_3: stars?.stars3 ?? null,
      default_stars_2: stars?.stars2 ?? null,
      default_stars_1: stars?.stars1 ?? null,
    });
  };
  const [manuals, aggs] = await Promise.all([
    db
      .prepare(
        `SELECT platform_slug, manual_rating FROM platform_rating_adjustments WHERE platform_slug IN (${placeholders}) AND active = 1`,
      )
      .bind(...slugs)
      .all<{ platform_slug: string; manual_rating: number }>(),
    db
      .prepare(
        `SELECT platform_slug, COUNT(*) AS n, AVG(rating) AS avg FROM platform_reviews WHERE platform_slug IN (${placeholders}) AND status = 'approved' GROUP BY platform_slug`,
      )
      .bind(...slugs)
      .all<{ platform_slug: string; n: number; avg: number | null }>(),
  ]);
  const manualMap = new Map(manuals.results.map((m) => [m.platform_slug, m.manual_rating]));
  const aggMap = new Map(aggs.results.map((a) => [a.platform_slug, a]));
  // 逐 slug 按同一优先级解析（方案 A）：手动锁定 > 真实 ≥5 条 > 35 人模拟默认
  // （显式星数存在时）> “暂无评分”（rating null，评价数 = 真实数）。
  for (const s of slugs) {
    const agg = aggMap.get(s);
    const realCount = agg?.n ?? 0;
    const manualRating = manualMap.get(s);
    if (manualRating !== undefined) {
      out.set(s, {
        rating: clampManual(manualRating),
        reviewCount: realCount > 0 ? realCount : defaultsFor(s).defaultReviewCount,
      });
      continue;
    }
    if (realCount >= 5 && agg?.avg !== null && agg?.avg !== undefined) {
      out.set(s, { rating: round1(agg.avg), reviewCount: realCount });
      continue;
    }
    const defaults = defaultsFor(s);
    if (defaults.defaultStars5 !== null) {
      out.set(s, { rating: defaults.defaultRating, reviewCount: defaults.defaultReviewCount });
      continue;
    }
    out.set(s, { rating: null, reviewCount: realCount });
  }
  return out;
}

/**
 * 某平台的评分分布（详情页评分分布用，方案 A 2026-11-30）：
 * 有 approved 评价 → 真实分布（1–4 条时同样返回真实分布；前台在
 * average 为 null 时整区显示“暂无评分”，不渲染分布条）；手动锁定 →
 * 分布按手动分经 defaultDistribution 拆分（现有行为，评价数取
 * getEffectiveRating 的锁定口径）；真实 <5 条且无手动锁定 → 35 人模拟
 * 默认的显式五档分布；连模拟默认都没有 → 全 0 分布。
 */
export async function getRatingDistribution(db: D1Like, slug: string): Promise<RatingDistribution> {
  const dist: RatingDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const [real, effective, manual, defaults] = await Promise.all([
    db
      .prepare(
        "SELECT rating, COUNT(*) AS n FROM platform_reviews WHERE platform_slug = ? AND status = 'approved' GROUP BY rating",
      )
      .bind(slug)
      .all<{ rating: number; n: number }>(),
    getEffectiveRating(db, slug),
    db
      .prepare(
        "SELECT manual_rating FROM platform_rating_adjustments WHERE platform_slug = ? AND active = 1 ORDER BY created_at DESC LIMIT 1",
      )
      .bind(slug)
      .first<{ manual_rating: number }>(),
    getPlatformDefaults(db, slug),
  ]);
  let realTotal = 0;
  for (const r of real.results) {
    if (r.rating >= 1 && r.rating <= 5) {
      dist[r.rating as 1 | 2 | 3 | 4 | 5] = r.n;
      realTotal += r.n;
    }
  }
  if (realTotal > 0) return dist;
  // 手动锁定优先于默认值：分布按手动分拆分（评价数仍为默认条数/真实数）。
  if (manual) return defaultDistribution(clampManual(manual.manual_rating), effective.reviewCount);
  // 35 人模拟默认：显式五档分布（无显式星数时返回全 0 分布，前台“暂无评分”）。
  return explicitDistribution(defaults) ?? dist;
}
