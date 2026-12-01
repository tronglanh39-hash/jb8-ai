/**
 * GET /api/apps?locale=xx — Web3 App 总览数据（B 组）。
 * 返回 { categories: [{ slug, name, description, sortOrder, platformCount, comingSoon }],
 *         recommended: [平台 + 有效评分], leaderboard: { enabled, defaultRange, limitCount } }。
 * 分类读 D1 platform_categories（含 fun-web 空分类）；无 D1 时回退静态种子分类。
 * Fun Web 内容为空时 comingSoon=true，前台显示“即将上线 Coming Soon”，绝不编造平台。
 *
 * 本地化（F1，N03）：分类名与描述以 D1 platform_categories 为准
 * （lib/categories.ts：品牌名、本地化短名、描述三槽位；九语言名以
 * JSON 对象存于 D1 name/description 列），词典 category/categoryDesc
 * 只作回退；新增分类名称取 D1 名，永不为空。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getPlatforms } from "@/lib/content";
import { getEffectiveRatings } from "@/lib/ratings";
import { getLeaderboardConfig } from "@/lib/leaderboard";
import { PLATFORM_CATEGORIES } from "@/lib/data/platforms";
import { getDictionary, isLocale, type Locale } from "@/lib/i18n";
import {
  categoryDisplayFallback,
  getCategoryDisplayMap,
} from "@/lib/categories";
import { applyPlatformDisplayOverrides } from "../_lib/display-overrides";

export const dynamic = "force-dynamic";

const ORDER = ["cex", "dex", "casino", "fun-web"];

interface CategoryRow {
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  active: number;
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const locale: Locale = isLocale(sp.get("locale") ?? "") ? (sp.get("locale") as Locale) : "zh-CN";
  const dict = await getDictionary(locale);
  const db = getDb();
  let categories: Array<{
    slug: string;
    name: string;
    description: string;
    sortOrder: number;
    platformCount: number;
    comingSoon: boolean;
  }> = [];
  let recommended: Awaited<ReturnType<typeof getPlatforms>> = [];
  let config = null as Awaited<ReturnType<typeof getLeaderboardConfig>> | null;

  if (db) {
    try {
      const { results } = await db
        .prepare(
          `SELECT c.slug, c.name, c.description, c.sort_order, c.active,
                  (SELECT COUNT(*) FROM platforms p WHERE p.category = c.slug AND p.active = 1 AND p.deleted_at IS NULL) AS platform_count
             FROM platform_categories c WHERE c.active = 1 ORDER BY c.sort_order ASC`,
        )
        .all<CategoryRow & { platform_count: number }>();
      // F1（N03）：分类名/描述以 D1 为准（品牌名、本地化短名、描述），
      // 词典只作回退；新增分类名称取 D1 名，永不为空。
      const displayMap = await getCategoryDisplayMap(db, locale, dict);
      const displayOf = (slug: string) =>
        displayMap.get(slug) ?? categoryDisplayFallback(slug, locale, dict);
      categories = results.map((c) => {
        const display = displayOf(c.slug);
        return {
          slug: c.slug,
          name: display.brand,
          description: display.description,
          sortOrder: c.sort_order,
          platformCount: c.platform_count,
          comingSoon: c.platform_count === 0,
        };
      });
      config = await getLeaderboardConfig(db);
    } catch {
      categories = [];
    }
  }
  if (categories.length === 0) {
    categories = [
      ...PLATFORM_CATEGORIES.map((c, i) => {
        const display = categoryDisplayFallback(c.slug, locale, dict);
        return {
          slug: c.slug,
          name: display.brand,
          description: display.description,
          sortOrder: i + 1,
          platformCount: 0,
          comingSoon: false,
        };
      }),
      {
        slug: "fun-web",
        name: categoryDisplayFallback("fun-web", locale, dict).brand,
        description: categoryDisplayFallback("fun-web", locale, dict).description,
        sortOrder: 4,
        platformCount: 0,
        comingSoon: true,
      },
    ];
  }
  categories = [...categories].sort(
    (a, b) =>
      (ORDER.indexOf(a.slug) === -1 ? 99 : ORDER.indexOf(a.slug)) -
        (ORDER.indexOf(b.slug) === -1 ? 99 : ORDER.indexOf(b.slug)) ||
      a.sortOrder - b.sortOrder,
  );

  recommended = (await getPlatforms(locale)).filter((p) => p.featured).slice(0, 8);
  let ratings = new Map<string, { rating: number | null; reviewCount: number }>();
  if (db && recommended.length > 0) {
    try {
      ratings = await getEffectiveRatings(db, recommended.map((p) => p.slug));
    } catch {
      ratings = new Map();
    }
  }
  const recommendedOut = recommended.map((p) => ({
    ...p,
    rating: ratings.get(p.slug)?.rating ?? null,
    reviewCount: ratings.get(p.slug)?.reviewCount ?? 0,
  }));
  if (db) await applyPlatformDisplayOverrides(db, recommendedOut);
  return NextResponse.json({
    ok: true,
    categories,
    recommended: recommendedOut,
    leaderboard: config ?? { enabled: true, limitCount: 10, defaultRange: "week", sortRule: "clicks", position: "right" },
  });
}
