/**
 * JB8.ai — JB8 游戏大厅字典取词（fun-removal 阶段 3）。
 *
 * 全部文案走 locales/*.json 的 `game` 组（10 语种全新命名空间；
 * `evaluation.dimGames` 与 `platform.bonusGameTypes` 不可复用）。
 * 缺 key 时用英文兜底（与 lib/apps-strings.ts 的 pick 约定一致），
 * 绝不向非中文页面漏出中文。
 * `{count}` / `{q}` 为模板占位符，由 fmt 替换（fmt 复用 apps-strings）。
 */
import type { Dictionary } from "./i18n";

export { fmt } from "./apps-strings";

export interface GameStrings {
  title: string;
  subtitle: string;
  searchPlaceholder: string;
  searchAria: string;
  searchButton: string;
  categories: string;
  categoriesAria: string;
  hot: string;
  hotAria: string;
  latest: string;
  latestAria: string;
  all: string;
  sort: string;
  sortHot: string;
  sortLatest: string;
  sortName: string;
  empty: string;
  emptyBody: string;
  emptyCategory: string;
  noMatch: string;
  clearSearch: string;
  gamesCount: string;
  playNow: string;
  noPlayUrl: string;
  rules: string;
  provider: string;
  category: string;
  backToGames: string;
  details: string;
}

function pick(dict: Dictionary, key: string, fallback: string): string {
  const value = (dict.game as Record<string, string> | undefined)?.[key];
  return typeof value === "string" && value ? value : fallback;
}

/** 游戏大厅 / 详情页取词（`game` 组）。 */
export function getGameStrings(dict: Dictionary): GameStrings {
  return {
    title: pick(dict, "title", "JB8 Games"),
    subtitle: pick(dict, "subtitle", "Play games on JB8.ai."),
    searchPlaceholder: pick(dict, "searchPlaceholder", "Search games…"),
    searchAria: pick(dict, "searchAria", "Search games"),
    searchButton: pick(dict, "searchButton", "Search"),
    categories: pick(dict, "categories", "Categories"),
    categoriesAria: pick(dict, "categoriesAria", "Categories"),
    hot: pick(dict, "hot", "Popular"),
    hotAria: pick(dict, "hotAria", "Popular games"),
    latest: pick(dict, "latest", "Latest"),
    latestAria: pick(dict, "latestAria", "Latest games"),
    all: pick(dict, "all", "All"),
    sort: pick(dict, "sort", "Sort"),
    sortHot: pick(dict, "sortHot", "Popular"),
    sortLatest: pick(dict, "sortLatest", "Latest"),
    sortName: pick(dict, "sortName", "Name"),
    empty: pick(dict, "empty", "No games yet"),
    emptyBody: pick(
      dict,
      "emptyBody",
      "No games have been published yet. New games will appear here once they are added.",
    ),
    emptyCategory: pick(dict, "emptyCategory", "No games in this category yet."),
    noMatch: pick(dict, "noMatch", "No games match “{q}”. Try another keyword."),
    clearSearch: pick(dict, "clearSearch", "Clear search"),
    gamesCount: pick(dict, "gamesCount", "{count} games"),
    playNow: pick(dict, "playNow", "Play now"),
    noPlayUrl: pick(dict, "noPlayUrl", "Play link coming soon"),
    rules: pick(dict, "rules", "How to play"),
    provider: pick(dict, "provider", "Provider"),
    category: pick(dict, "category", "Category"),
    backToGames: pick(dict, "backToGames", "Back to JB8 Games"),
    details: pick(dict, "details", "Details"),
  };
}
