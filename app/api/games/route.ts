/**
 * GET /api/games — JB8 游戏公开列表（fun-removal 阶段 3，迁移 089）。
 * 只返回已发布游戏；库为空（或迁移未应用）时返回空列表，不 500、不编数据。
 * 查询参数：?category=<slug>&q=<关键词>&sort=<hot|latest|name>。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import {
  filterAndSortGames,
  listGameCategories,
  listPublishedGames,
  parseGameSortParam,
} from "@/lib/games";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const db = getDb();
  const sp = new URL(req.url).searchParams;
  const category = sp.get("category") ?? "";
  const q = sp.get("q") ?? "";
  const sort = parseGameSortParam(sp.get("sort"));
  const [categories, allGames] = await Promise.all([
    listGameCategories(db),
    listPublishedGames(db),
  ]);
  const items = filterAndSortGames(allGames, {
    category: category || null,
    q,
    sort,
  });
  const counts = new Map<string, number>();
  for (const g of allGames) {
    counts.set(g.category_slug, (counts.get(g.category_slug) ?? 0) + 1);
  }
  return NextResponse.json({
    ok: true,
    data: {
      items,
      total: items.length,
      categories: categories.map((c) => ({
        slug: c.slug,
        name: c.name,
        description: c.description,
        count: counts.get(c.slug) ?? 0,
      })),
    },
  });
}
