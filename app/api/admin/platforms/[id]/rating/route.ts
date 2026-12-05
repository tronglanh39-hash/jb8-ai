import { guard, ok, fail, parseBody, audit, newId, nowIso } from "../../../_lib";
import {
  DEFAULT_REVIEW_COUNT,
  MAX_DEFAULT_REVIEW_COUNT,
  clampDefaultReviewCount,
  getEffectiveRating,
} from "@/lib/ratings";

export const dynamic = "force-dynamic";

/**
 * 平台总体评分手动调整（V3.8 第 2 节，推翻 V3.7 旧写法）：
 * - 手动调整须填原因，记审计；手动分锁定，直到管理员改回自动；
 * - 前台绝不显示任何“编辑评分”标识：本接口只返回数值，不返回来源标识。
 * - 无手动分时，有效分 = status='approved' 的 platform_reviews 平均分（一小数），
 *   但 approved < 5 条时取 35 人模拟默认（显式五档星数推导出的评分与 35 条，
 *   方案 A 2026-11-30）；连模拟默认都没有时 rating null，前台显示“暂无评分”。
 *   【W-D 方案 A，2026-11-30：P0-2 的“<5 条 → null / 评价不足”已废止；
 *   本接口 GET 的 effectiveRating / displayReviewCount 直接复用 lib/ratings.ts 的
 *   getEffectiveRating，与前台同一口径；默认值读写（POST action:"default"）
 *   即 35 人模拟默认的后台编辑入口。】
 * 默认展示（D 组，2026-11-27）：
 * - platforms.default_rating（migration-008，默认 5.0）+ platforms.default_review_count
 *   （migration-017，默认 10 条），无有效评价时前台显示该分与该条数；
 * - POST { action:"default", rating?, reviewCount?, reason } 修改默认值（可只改其一，
 *   须填原因，记审计），一旦有了真实有效评价，自动计算接管默认值；手动锁定分仍优先于两者。
 * - 旧库无 default_rating 列时读 5.0、写操作返回 400（提示先应用 migration-008）；
 *   无 default_review_count 列时读 10 条、改条数返回 400（提示先应用 migration-017）。
 * 默认评分分布显式存星数（migration-040，A 组 2026-11-28 06:21 用户决定；
 * migration-050，W-D 方案 A 2026-11-30 用户决定，扩展到五档、总和 35）：
 * - platforms.default_stars_5 / _4 / _3 / _2 / _1：优先 7 家赌场
 *   30×5★+3×4★+1×3★+1×2★+0×1★（35 条 / 4.8 分），其余在营项目
 *   24×5★+7×4★+2×3★+1×2★+1×1★（35 条 / 4.5 分）；
 * - POST { action:"default", stars5, stars4, stars3, stars2, stars1, reason } 改星数：
 *   五档须同时提供，各 0–100 整数、总和必须 = 35，存入五列并同步推导写入
 *   default_rating/default_review_count（同请求附带的 rating/reviewCount 以星数推导为准）；
 *   只改 rating/reviewCount 而不提供星数时把五列星数清为 NULL，改回按分拆分布；
 * - 旧库无 default_stars_* 列时 GET 读 null、改星数返回 400（提示先应用 migration-040/050）。
 * - 前台有效评分（方案 A）：手动锁定 > 真实 ≥5 条 > 35 人模拟默认（显式五档星数）
 *   > “暂无评分”（五列星数全空时）；GET 的 effectiveRating / displayReviewCount
 *   直接复用 lib/ratings.ts 的 getEffectiveRating，与前台同一口径。
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const platform = await g.db
    .prepare("SELECT id, slug, name, category FROM platforms WHERE id = ? AND deleted_at IS NULL")
    .bind(id)
    .first<{ id: string; slug: string; name: string; category: string }>();
  if (!platform) return fail("NOT_FOUND", "平台不存在", 404);
  const manual = await g.db
    .prepare("SELECT id, manual_rating, reason, admin_id, created_at FROM platform_rating_adjustments WHERE platform_slug = ? AND active = 1 ORDER BY created_at DESC LIMIT 1")
    .bind(platform.slug)
    .first<{ id: string; manual_rating: number; reason: string; admin_id: string; created_at: string }>();
  const autoRow = await g.db
    .prepare("SELECT COUNT(*) AS n, COALESCE(AVG(rating), 0) AS avg FROM platform_reviews WHERE platform_slug = ? AND status = 'approved'")
    .bind(platform.slug)
    .first<{ n: number; avg: number }>();
  const autoRating = (autoRow?.n ?? 0) > 0 ? Math.round((autoRow?.avg ?? 0) * 10) / 10 : null;
  const realReviewCount = autoRow?.n ?? 0;
  // 后台默认值（migration-008 的 platforms.default_rating；migration-017 的
  // platforms.default_review_count；migration-040 的 default_stars_5/4；
  // migration-050 的 default_stars_3/2/1；旧库无此列时分别按 5.0 / 10 条 / null）。
  let defaultRating = 5.0;
  let defaultReviewCount = DEFAULT_REVIEW_COUNT;
  let defaultStars5: number | null = null;
  let defaultStars4: number | null = null;
  let defaultStars3: number | null = null;
  let defaultStars2: number | null = null;
  let defaultStars1: number | null = null;
  try {
    const defRow = await g.db
      .prepare("SELECT default_rating FROM platforms WHERE id = ?")
      .bind(id)
      .first<{ default_rating: number | null }>();
    if (defRow && Number.isFinite(defRow.default_rating as number)) {
      defaultRating = Math.round(Math.min(5, Math.max(0, defRow.default_rating as number)) * 10) / 10;
    }
  } catch {
    // 旧库：按 5.0。
  }
  try {
    const cntRow = await g.db
      .prepare("SELECT default_review_count FROM platforms WHERE id = ?")
      .bind(id)
      .first<{ default_review_count: number | null }>();
    if (cntRow && Number.isFinite(cntRow.default_review_count as number)) {
      defaultReviewCount = clampDefaultReviewCount(cntRow.default_review_count);
    }
  } catch {
    // 旧库（未应用 migration-017）：按 10 条。
  }
  try {
    const starsRow = await g.db
      .prepare("SELECT default_stars_5, default_stars_4, default_stars_3, default_stars_2, default_stars_1 FROM platforms WHERE id = ?")
      .bind(id)
      .first<{ default_stars_5: number | null; default_stars_4: number | null; default_stars_3: number | null; default_stars_2: number | null; default_stars_1: number | null }>();
    if (starsRow) {
      const readStars = (v: number | null): number | null =>
        typeof v === "number" && Number.isFinite(v) ? Math.min(MAX_DEFAULT_REVIEW_COUNT, Math.max(0, Math.floor(v))) : null;
      defaultStars5 = readStars(starsRow.default_stars_5);
      defaultStars4 = readStars(starsRow.default_stars_4);
      defaultStars3 = readStars(starsRow.default_stars_3);
      defaultStars2 = readStars(starsRow.default_stars_2);
      defaultStars1 = readStars(starsRow.default_stars_1);
    }
  } catch {
    // 旧库（未应用 migration-040/050）：按 null（未设置显式星数）。
  }
  // 前台展示用有效评分与评价数（方案 A）：直接复用 lib/ratings.ts 的
  // getEffectiveRating，与前台同一口径——无手动锁定时 approved 真实评价
  // ≥ 5 条 → 真实均分；< 5 条 → 35 人模拟默认（显式五档星数，35 条）；
  // 连模拟默认都没有 → rating null（前台“暂无评分”）、评价数 = 真实条数；
  // 手动锁定优先，评价数仍按“有真实评价 → 真实数，否则默认条数”。
  const effective = await getEffectiveRating(g.db, platform.slug);
  const displayReviewCount = effective.reviewCount;
  const { results: history } = await g.db
    .prepare("SELECT id, manual_rating, reason, admin_id, active, created_at, reverted_at, reverted_by FROM platform_rating_adjustments WHERE platform_slug = ? ORDER BY created_at DESC LIMIT 20")
    .bind(platform.slug)
    .all<Record<string, unknown>>();
  return ok({
    platform,
    manual: manual ?? null,
    autoRating,
    defaultRating,
    defaultReviewCount,
    defaultStars5,
    defaultStars4,
    defaultStars3,
    defaultStars2,
    defaultStars1,
    reviewCount: realReviewCount,
    displayReviewCount,
    effectiveRating: effective.rating,
    lockedManual: Boolean(manual),
    history,
  });
}

/**
 * POST /api/admin/platforms/[id]/rating
 * - {rating: 0–5 一小数, reason}：设为手动分（锁定）。
 * - {action:"revert", reason?}：改回自动计算（须填原因时由调用方提供；此处 reason 可空，但建议填）。
 * - {action:"default", rating?: 0–5 一小数, reviewCount?: 0–100 整数, reason}：修改无评价时的
 *   默认展示（platforms.default_rating，默认 5.0；platforms.default_review_count，默认 10 条；
 *   两项可只改其一；须填原因，记审计；有 ≥5 条真实有效评价后自动计算接管，手动锁定分仍优先）。
 * - {action:"default", stars5, stars4, stars3, stars2, stars1, reason}：修改显式默认星数分布
 *   （migration-050，方案 A：五档须同时提供，各 0–100 整数、总和必须 = 35）；
 *   存入 default_stars_5/4/3/2/1 并同步推导写入 default_rating/default_review_count
 *   （同请求附带的 rating/reviewCount 以星数推导为准）；只改 rating/reviewCount
 *   而不提供星数时把五列星数清为 NULL，改回按分拆分布
 *   （旧库无此列时不清星数，沿用旧行为，不阻塞本次改动）。
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const platform = await db
    .prepare("SELECT id, slug, name FROM platforms WHERE id = ? AND deleted_at IS NULL")
    .bind(id)
    .first<{ id: string; slug: string; name: string }>();
  if (!platform) return fail("NOT_FOUND", "平台不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);

  const current = await db
    .prepare("SELECT id, manual_rating, reason FROM platform_rating_adjustments WHERE platform_slug = ? AND active = 1")
    .bind(platform.slug)
    .first<{ id: string; manual_rating: number; reason: string }>();

  if (body.action === "default") {
    const hasRating = body.rating !== undefined && body.rating !== null && body.rating !== "";
    const hasCount = body.reviewCount !== undefined && body.reviewCount !== null && body.reviewCount !== "";
    const starKeys = ["stars5", "stars4", "stars3", "stars2", "stars1"] as const;
    const hasStars = starKeys.some((k) => body[k] !== undefined && body[k] !== null && body[k] !== "");
    if (!hasRating && !hasCount && !hasStars) {
      return fail("VALIDATION", "默认评分、默认评价数与默认星数至少改一项", 400);
    }
    let rating: number | null = null;
    if (hasRating) {
      const ratingRaw = typeof body.rating === "number" ? body.rating : Number(body.rating);
      if (!Number.isFinite(ratingRaw) || ratingRaw < 0 || ratingRaw > 5) return fail("VALIDATION", "默认评分须为 0–5 分", 400);
      rating = Math.round(ratingRaw * 10) / 10;
      if (Math.abs(ratingRaw - rating) > 1e-9) return fail("VALIDATION", "默认评分只保留一位小数", 400);
    }
    let reviewCount: number | null = null;
    if (hasCount) {
      const countRaw = typeof body.reviewCount === "number" ? body.reviewCount : Number(body.reviewCount);
      if (!Number.isFinite(countRaw) || !Number.isInteger(countRaw) || countRaw < 0 || countRaw > MAX_DEFAULT_REVIEW_COUNT) {
        return fail("VALIDATION", `默认评价数须为 0–${MAX_DEFAULT_REVIEW_COUNT} 的整数`, 400);
      }
      reviewCount = countRaw;
    }
    // 显式星数（migration-050，方案 A）：五档须同时提供，各 0–100 整数、
    // 总和必须 = 35；提供时星数优先：同步推导写入 default_rating /
    // default_review_count，同请求附带的 rating/reviewCount 以星数推导为准
    // （互斥：星数胜出）。
    let stars5: number | null = null;
    let stars4: number | null = null;
    let stars3: number | null = null;
    let stars2: number | null = null;
    let stars1: number | null = null;
    if (hasStars) {
      const missing = starKeys.filter((k) => body[k] === undefined || body[k] === null || body[k] === "");
      if (missing.length > 0) return fail("VALIDATION", "默认星数须同时提供 5 星、4 星、3 星、2 星与 1 星条数", 400);
      const parsed: Record<(typeof starKeys)[number], number> = {} as Record<(typeof starKeys)[number], number>;
      const labels: Record<(typeof starKeys)[number], string> = {
        stars5: "默认 5 星条数",
        stars4: "默认 4 星条数",
        stars3: "默认 3 星条数",
        stars2: "默认 2 星条数",
        stars1: "默认 1 星条数",
      };
      for (const k of starKeys) {
        const raw = typeof body[k] === "number" ? body[k] : Number(body[k]);
        if (!Number.isInteger(raw) || raw < 0 || raw > MAX_DEFAULT_REVIEW_COUNT) {
          return fail("VALIDATION", `${labels[k]}须为 0–${MAX_DEFAULT_REVIEW_COUNT} 的整数`, 400);
        }
        parsed[k] = raw;
      }
      const total = starKeys.reduce((sum, k) => sum + parsed[k], 0);
      if (total !== 35) {
        return fail("VALIDATION", "默认星数之和必须为 35 条（35 人模拟评分）", 400);
      }
      stars5 = parsed.stars5;
      stars4 = parsed.stars4;
      stars3 = parsed.stars3;
      stars2 = parsed.stars2;
      stars1 = parsed.stars1;
      rating = Math.round(((5 * stars5 + 4 * stars4 + 3 * stars3 + 2 * stars2 + 1 * stars1) / total) * 10) / 10;
      reviewCount = total;
    }
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (reason.length < 2) return fail("VALIDATION", "修改默认值必须填写原因（至少 2 个字符）", 400);
    let before: { default_rating: number | null; default_review_count?: number | null } | null = null;
    try {
      before = await db
        .prepare("SELECT default_rating FROM platforms WHERE id = ?")
        .bind(id)
        .first<{ default_rating: number | null }>();
    } catch {
      return fail("VALIDATION", "数据库未应用 migration-008（platforms.default_rating 列不存在），请先应用迁移", 400);
    }
    let beforeCount: number | null = null;
    if (reviewCount !== null) {
      try {
        const cntRow = await db
          .prepare("SELECT default_review_count FROM platforms WHERE id = ?")
          .bind(id)
          .first<{ default_review_count: number | null }>();
        beforeCount = cntRow?.default_review_count ?? null;
      } catch {
        return fail("VALIDATION", "数据库未应用 migration-017（platforms.default_review_count 列不存在），请先应用迁移", 400);
      }
    }
    // 改前星数（记审计用；改星数时列不存在返回 400 提示先应用 migration-040/050；
    // 只改评分/条数时列不存在也不阻塞读取，UPDATE 里不清星数，沿用旧库行为）。
    let beforeStars5: number | null = null;
    let beforeStars4: number | null = null;
    let beforeStars3: number | null = null;
    let beforeStars2: number | null = null;
    let beforeStars1: number | null = null;
    let starsColumnsExist = false;
    try {
      const starsRow = await db
        .prepare("SELECT default_stars_5, default_stars_4, default_stars_3, default_stars_2, default_stars_1 FROM platforms WHERE id = ?")
        .bind(id)
        .first<{ default_stars_5: number | null; default_stars_4: number | null; default_stars_3: number | null; default_stars_2: number | null; default_stars_1: number | null }>();
      beforeStars5 = starsRow?.default_stars_5 ?? null;
      beforeStars4 = starsRow?.default_stars_4 ?? null;
      beforeStars3 = starsRow?.default_stars_3 ?? null;
      beforeStars2 = starsRow?.default_stars_2 ?? null;
      beforeStars1 = starsRow?.default_stars_1 ?? null;
      starsColumnsExist = true;
    } catch {
      if (hasStars) {
        return fail("VALIDATION", "数据库未应用 migration-040/050（platforms.default_stars_5/_4/_3/_2/_1 列不存在），请先应用迁移", 400);
      }
    }
    const sets: string[] = [];
    const values: unknown[] = [];
    if (rating !== null) {
      sets.push("default_rating = ?");
      values.push(rating);
    }
    if (reviewCount !== null) {
      sets.push("default_review_count = ?");
      values.push(reviewCount);
    }
    if (hasStars) {
      sets.push("default_stars_5 = ?");
      values.push(stars5);
      sets.push("default_stars_4 = ?");
      values.push(stars4);
      sets.push("default_stars_3 = ?");
      values.push(stars3);
      sets.push("default_stars_2 = ?");
      values.push(stars2);
      sets.push("default_stars_1 = ?");
      values.push(stars1);
    } else if (starsColumnsExist) {
      // 只改评分/条数而不提供星数：把五列星数清为 NULL，改回按分拆分布。
      // 旧库无此列时不清星数（沿用旧行为，不阻塞本次改动）。
      sets.push("default_stars_5 = NULL");
      sets.push("default_stars_4 = NULL");
      sets.push("default_stars_3 = NULL");
      sets.push("default_stars_2 = NULL");
      sets.push("default_stars_1 = NULL");
    }
    try {
      await db
        .prepare(`UPDATE platforms SET ${sets.join(", ")} WHERE id = ?`)
        .bind(...values, id)
        .run();
    } catch {
      return fail("VALIDATION", "数据库未应用 migration-008/017/040/050（platforms 默认评分列不存在），请先应用迁移", 400);
    }
    const after: {
      default_rating: number;
      default_review_count: number;
      default_stars_5: number | null;
      default_stars_4: number | null;
      default_stars_3: number | null;
      default_stars_2: number | null;
      default_stars_1: number | null;
    } = {
      default_rating: rating ?? before?.default_rating ?? 5.0,
      default_review_count: reviewCount ?? beforeCount ?? DEFAULT_REVIEW_COUNT,
      default_stars_5: hasStars ? stars5 : null,
      default_stars_4: hasStars ? stars4 : null,
      default_stars_3: hasStars ? stars3 : null,
      default_stars_2: hasStars ? stars2 : null,
      default_stars_1: hasStars ? stars1 : null,
    };
    await audit(
      db,
      user,
      "platform_rating.default",
      "platforms",
      platform.slug,
      { default_rating: before?.default_rating ?? null, default_review_count: beforeCount, default_stars_5: beforeStars5, default_stars_4: beforeStars4, default_stars_3: beforeStars3, default_stars_2: beforeStars2, default_stars_1: beforeStars1 },
      { ...after, reason },
      req,
    );
    return ok({
      platform,
      defaultRating: after.default_rating,
      defaultReviewCount: after.default_review_count,
      defaultStars5: after.default_stars_5,
      defaultStars4: after.default_stars_4,
      defaultStars3: after.default_stars_3,
      defaultStars2: after.default_stars_2,
      defaultStars1: after.default_stars_1,
      manual: current ?? null,
      lockedManual: Boolean(current),
    });
  }

  if (body.action === "revert") {
    if (!current) return fail("VALIDATION", "当前没有手动评分，无需改回自动", 400);
    await db
      .prepare("UPDATE platform_rating_adjustments SET active = 0, reverted_at = ?, reverted_by = ? WHERE id = ?")
      .bind(nowIso(), user.id, current.id)
      .run();
    await audit(db, user, "platform_rating.revert", "platform_rating_adjustments", platform.slug, current, { mode: "auto" }, req);
    return ok({ platform, manual: null, lockedManual: false });
  }

  const ratingRaw = typeof body.rating === "number" ? body.rating : Number(body.rating);
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!Number.isFinite(ratingRaw) || ratingRaw < 0 || ratingRaw > 5) return fail("VALIDATION", "评分须为 0–5 分", 400);
  const rating = Math.round(ratingRaw * 10) / 10;
  if (Math.abs(ratingRaw - rating) > 1e-9) return fail("VALIDATION", "评分只保留一位小数", 400);
  if (reason.length < 2) return fail("VALIDATION", "调整评分必须填写调整原因（至少 2 个字符）", 400);
  if (current) {
    await db
      .prepare("UPDATE platform_rating_adjustments SET active = 0, reverted_at = ?, reverted_by = ? WHERE id = ?")
      .bind(nowIso(), user.id, current.id)
      .run();
  }
  const adjId = newId("rating");
  await db
    .prepare("INSERT INTO platform_rating_adjustments (id, platform_slug, manual_rating, reason, admin_id, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)")
    .bind(adjId, platform.slug, rating, reason, user.id, nowIso())
    .run();
  await audit(db, user, "platform_rating.adjust", "platform_rating_adjustments", platform.slug, current ?? null, { manual_rating: rating, reason }, req);
  return ok({ platform, manual: { id: adjId, manual_rating: rating, reason, admin_id: user.id }, lockedManual: true });
}

/** DELETE — 等同改回自动（停用当前手动分，记审计）。 */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const platform = await db
    .prepare("SELECT id, slug, name FROM platforms WHERE id = ? AND deleted_at IS NULL")
    .bind(id)
    .first<{ id: string; slug: string; name: string }>();
  if (!platform) return fail("NOT_FOUND", "平台不存在", 404);
  const current = await db
    .prepare("SELECT id, manual_rating, reason FROM platform_rating_adjustments WHERE platform_slug = ? AND active = 1")
    .bind(platform.slug)
    .first<{ id: string; manual_rating: number; reason: string }>();
  if (!current) return fail("VALIDATION", "当前没有手动评分", 400);
  await db
    .prepare("UPDATE platform_rating_adjustments SET active = 0, reverted_at = ?, reverted_by = ? WHERE id = ?")
    .bind(nowIso(), user.id, current.id)
    .run();
  await audit(db, user, "platform_rating.revert", "platform_rating_adjustments", platform.slug, current, { mode: "auto" }, req);
  return ok({ platform, manual: null, lockedManual: false });
}
