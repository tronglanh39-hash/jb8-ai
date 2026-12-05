/**
 * JB8.ai — JB8 游戏 SEO 接线（fun-removal 阶段 3）。
 *
 * 本文件只产数据，不碰共用文件：
 * - `buildGameSitemapEntries`：供整合 lane 在 app/sitemap.ts 里调用，
 *   产出 /games 列表页（10 语种）+ 每个已发布游戏的详情页条目；
 *   当前库为空时只返回 10 条列表页条目，绝不编造游戏 URL。
 * - 列表页 JSON-LD 复用 lib/page-jsonld.ts 的 collectionJsonLd，
 *   详情页复用 webPageJsonLd（各页直接调用，本文件不包一层）。
 */
import { LOCALES, type Locale } from "./i18n";
import { listPublishedGames } from "./games";
import type { D1Like } from "./d1";

export interface GameSitemapEntry {
  locale: Locale;
  path: string;
}

/**
 * 游戏 sitemap 条目：/games（全语种）+ 已发布游戏详情页（全语种 × 游戏数）。
 * 表不存在 / 库为空时只返回列表页条目。
 */
export async function buildGameSitemapEntries(
  db: D1Like | null,
): Promise<GameSitemapEntry[]> {
  const entries: GameSitemapEntry[] = [];
  for (const locale of LOCALES) entries.push({ locale, path: "/games" });
  const games = await listPublishedGames(db);
  for (const game of games) {
    for (const locale of LOCALES) {
      entries.push({ locale, path: `/games/${game.slug}` });
    }
  }
  return entries;
}
