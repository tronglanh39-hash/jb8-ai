/**
 * GET /api/apps/platforms?category=cex|dex|casino|fun-web&sort=rating|clicks|name&q=…&locale=xx&tag=<slug>
 * Web3 App 类目平台列表（B 组）。返回平台 + 有效评分 + 本周去重点击数（`clicks`，
 * 供 sort=clicks 排序）+ 展示点击数（`displayClicks`，手动锁定值或种子默认值 300–1200，
 * 供卡片显示；与真实点击严格区分），供类目页排序（评分 / 热度 / 名称）与分类内搜索筛选。
 * sort=rating 时无评分的平台排在最后；q 走 lib/search.ts 模糊匹配
 * （精确 > 前缀 > 子串 > 别名 > 容错），有查询词时匹配分优先。
 * tag（C 组，migration-016）：按标签筛选；未知标签视为未传（不过滤），
 * 与分类页 ?tag= 同款口径；items 已带 tags（按 locale 本地化，缺译回退英文）。
 *
 * 本地化（A 组）：`?locale=` 决定平台描述语言（非法值回退 zh-CN，
 * 保持旧调用兼容）；旧实现把 locale 写死成 "zh-CN"，非中文调用方
 * 全程拿到中文描述；错误信息改为英文，不再返回中文 "分类不存在"。
 */
import { NextResponse } from "next/server";
import { apiFail } from "@/lib/api-errors";
import { getDb } from "@/lib/d1";
import { getPlatforms } from "@/lib/content";
import { getEffectiveRatings } from "@/lib/ratings";
import { getClickCounts } from "@/lib/leaderboard";
import { getDictionary, isLocale, type Locale } from "@/lib/i18n";
import {
  categoryDisplayFallback,
  getCategoryDisplayMap,
} from "@/lib/categories";
import { searchPlatforms, getSearchWeights } from "@/lib/search";
import {
  filterPlatformsByTag,
  resolveTagFilter,
} from "@/lib/tags";
import { applyPlatformDisplayOverrides } from "../../_lib/display-overrides";

export const dynamic = "force-dynamic";

const CATEGORIES = ["cex", "dex", "casino", "fun-web"] as const;

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const category = sp.get("category") ?? "";
  const sort = sp.get("sort") ?? "rating";
  const q = (sp.get("q") ?? "").trim();
  if (category && !(CATEGORIES as readonly string[]).includes(category)) {
    return apiFail("CATEGORY_NOT_FOUND", "Category not found", 400);
  }
  const locale: Locale = isLocale(sp.get("locale") ?? "") ? (sp.get("locale") as Locale) : "zh-CN";
  const dict = await getDictionary(locale);
  const all = await getPlatforms(locale);
  // F3（N12 修复附带）：本文件曾引用未声明的 db（tsc 全量亦漏报，见汇报）；
  // 恢复声明，否则本路由运行时 ReferenceError。
  const db = getDb();
  let list = category
    ? all.filter((p) => p.category === (category as typeof p.category))
    : all;
  // 标签筛选（C 组）：与分类页同款口径，未知标签视为未传。
  // F1（N03）：搜索用的分类名以 D1 platform_categories 为准。
  const displayMap = await getCategoryDisplayMap(db, locale, dict);
  const displayLabel = (slug: string) =>
    displayMap.get(slug)?.label ?? categoryDisplayFallback(slug, locale, dict).label;
  const activeTag = await resolveTagFilter(db, sp.get("tag") ?? "", locale);
  if (activeTag) list = filterPlatformsByTag(list, activeTag);
  let scoreBySlug = new Map<string, number>();
  if (q) {
    // F3（N12）：匹配权重以后台 system_settings 为准，未配/非法回默认。
    const weights = await getSearchWeights(db).catch(() => undefined);
    const ranked = searchPlatforms(list, q, {
      categoryLabel: (p) => displayLabel(p.category),
      ...(weights ? { weights } : {}),
    });
    scoreBySlug = new Map(ranked.map((r) => [r.platform.slug, r.score]));
    list = ranked.map((r) => r.platform);
  }
  let ratings = new Map<string, { rating: number | null; reviewCount: number }>();
  let clicks = new Map<string, number>();
  if (db && list.length > 0) {
    try {
      ratings = await getEffectiveRatings(db, list.map((p) => p.slug));
      clicks = await getClickCounts(db, list.map((p) => p.slug), "week");
    } catch {
      // 评分/点击读失败时按无评分、0 点击展示，不阻塞列表。
    }
  }
  const items = list.map((p) => ({
    ...p,
    rating: ratings.get(p.slug)?.rating ?? null,
    reviewCount: ratings.get(p.slug)?.reviewCount ?? 0,
    clicks: clicks.get(p.slug) ?? 0,
    displayClicks: 0,
  }));
  if (db) await applyPlatformDisplayOverrides(db, items);
  if (sort === "name") items.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === "clicks") items.sort((a, b) => b.clicks - a.clicks || a.sortOrder - b.sortOrder);
  else items.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.reviewCount - a.reviewCount || a.sortOrder - b.sortOrder);
  if (q) items.sort((a, b) => (scoreBySlug.get(b.slug) ?? 0) - (scoreBySlug.get(a.slug) ?? 0));
  return NextResponse.json({ ok: true, category: category || null, sort, tag: activeTag, items });
}
