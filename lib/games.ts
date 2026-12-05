/**
 * JB8.ai — JB8 游戏模块数据层（fun-removal 阶段 3，迁移 089）。
 *
 * 铁律：游戏内容不得编造。库里没有真实游戏数据时所有列表查询返回空数组，
 * 前台只渲染“暂无游戏”空态，绝不生成假游戏名、假供应商、假评分或假试玩链接。
 * 表不存在时（迁移 089 尚未应用）查询抛错会被各 accessor 捕获并返回空值，
 * 前台永不因此 500。
 *
 * 预留接口位（只预留，不伪造接入状态）：
 * - 游戏供应商 API：GAME_INTEGRATION_STATUS.providerApi 恒为 not_connected，
 *   直到真实完成供应商 API 对接；
 * - 虚拟积分钱包：wallet 恒为 not_connected；
 * - 结算接口：settlement 恒为 not_connected。
 * 真实接入的功能才展示为可用；状态字段只记录真实情况。
 */
import type { D1Like } from "./d1";

export type GameStatus = "draft" | "published" | "archived";
export type GameIntegrationState = "not_connected" | "pending" | "connected";
export type GameSort = "hot" | "latest" | "name";

/** 供应商 API / 虚拟积分钱包 / 结算接口的真实接入状态（预留位，当前全未接入）。 */
export const GAME_INTEGRATION_STATUS: Record<
  "providerApi" | "wallet" | "settlement",
  GameIntegrationState
> = {
  providerApi: "not_connected",
  wallet: "not_connected",
  settlement: "not_connected",
};

export interface GameCategory {
  id: string;
  slug: string;
  name: string;
  description: string;
  icon: string;
  sort_order: number;
  active: number;
}

export interface GameProvider {
  id: string;
  slug: string;
  name: string;
  website_url: string;
  integration_status: GameIntegrationState;
  api_base_url: string;
  notes: string;
  sort_order: number;
  active: number;
}

export interface Game {
  id: string;
  slug: string;
  title: string;
  summary: string;
  description: string;
  rules: string;
  category_id: string;
  provider_id: string;
  status: GameStatus;
  featured: number;
  sort_order: number;
  play_url: string;
  logo_path: string;
  cover_color: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface GameListItem extends Game {
  category_name: string;
  category_slug: string;
  provider_name: string;
  provider_slug: string;
  provider_integration_status: GameIntegrationState;
}

const GAME_SELECT =
  "g.id, g.slug, g.title, g.summary, g.description, g.rules, g.category_id, g.provider_id, " +
  "g.status, g.featured, g.sort_order, g.play_url, g.logo_path, g.cover_color, " +
  "g.published_at, g.created_at, g.updated_at, " +
  "COALESCE(c.name, '') AS category_name, COALESCE(c.slug, '') AS category_slug, " +
  "COALESCE(p.name, '') AS provider_name, COALESCE(p.slug, '') AS provider_slug, " +
  "COALESCE(p.integration_status, 'not_connected') AS provider_integration_status";

const GAME_JOIN =
  "FROM games g LEFT JOIN game_categories c ON c.id = g.category_id " +
  "LEFT JOIN game_providers p ON p.id = g.provider_id";

/** slug 校验（与后台 API 共用口径：小写字母、数字、连字符）。 */
export function isValidGameSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]*$/.test(slug);
}

/** 排序参数解析：非法值回落 hot（热门默认），不 404。 */
export function parseGameSortParam(raw: string | undefined | null): GameSort {
  if (raw === "latest" || raw === "name" || raw === "hot") return raw;
  return "hot";
}

/**
 * 纯函数筛选 + 排序（供前台大厅与测试共用）：
 * - 分类筛选按 category_slug 精确匹配；
 * - 搜索词匹配标题/摘要/描述（不区分大小写，子串）；
 * - hot：featured 优先，其次 sort_order，再按创建时间倒序；
 * - latest：创建时间倒序；name：标题字母序。
 * 输入为空时输出为空，不补假数据。
 */
export function filterAndSortGames(
  games: GameListItem[],
  opts: { category?: string | null; q?: string; sort?: GameSort },
): GameListItem[] {
  const q = (opts.q ?? "").trim().toLowerCase();
  const sort = opts.sort ?? "hot";
  let list = games;
  if (opts.category) list = list.filter((g) => g.category_slug === opts.category);
  if (q) {
    list = list.filter((g) =>
      `${g.title} ${g.summary} ${g.description}`.toLowerCase().includes(q),
    );
  }
  const byCreatedDesc = (a: GameListItem, b: GameListItem) =>
    (b.created_at ?? "").localeCompare(a.created_at ?? "");
  return [...list].sort((a, b) => {
    if (sort === "latest") return byCreatedDesc(a, b);
    if (sort === "name") return a.title.localeCompare(b.title);
    return (
      (b.featured ?? 0) - (a.featured ?? 0) ||
      (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
      byCreatedDesc(a, b)
    );
  });
}

/**
 * 试玩入口是否可展示：仅当游戏已发布且 play_url 为真实 http(s) 链接。
 * play_url 为空（未录入真实试玩地址）时前台不渲染试玩按钮，改显示“暂无试玩入口”。
 */
export function isGamePlayable(game: Pick<Game, "status" | "play_url">): boolean {
  return game.status === "published" && /^https?:\/\//.test(game.play_url.trim());
}

/** 全部分类（启用中，按 sort_order）；表不存在时返回 []。 */
export async function listGameCategories(db: D1Like | null): Promise<GameCategory[]> {
  if (!db) return [];
  try {
    const { results } = await db
      .prepare(
        "SELECT id, slug, name, description, icon, sort_order, active " +
          "FROM game_categories WHERE active = 1 ORDER BY sort_order ASC, created_at ASC",
      )
      .all<GameCategory>();
    return results ?? [];
  } catch {
    return [];
  }
}

/** 全部供应商（启用中，按 sort_order）；表不存在时返回 []。 */
export async function listGameProviders(db: D1Like | null): Promise<GameProvider[]> {
  if (!db) return [];
  try {
    const { results } = await db
      .prepare(
        "SELECT id, slug, name, website_url, integration_status, api_base_url, notes, sort_order, active " +
          "FROM game_providers WHERE active = 1 ORDER BY sort_order ASC, created_at ASC",
      )
      .all<GameProvider>();
    return results ?? [];
  } catch {
    return [];
  }
}

/** 已发布游戏（未删除；分类/供应商名左联）；表不存在时返回 []。 */
export async function listPublishedGames(db: D1Like | null): Promise<GameListItem[]> {
  if (!db) return [];
  try {
    const { results } = await db
      .prepare(
        `SELECT ${GAME_SELECT} ${GAME_JOIN} ` +
          "WHERE g.status = 'published' AND g.deleted_at IS NULL " +
          "ORDER BY g.featured DESC, g.sort_order ASC, g.created_at DESC",
      )
      .all<GameListItem>();
    return results ?? [];
  } catch {
    return [];
  }
}

/** 已发布游戏详情（按 slug）；不存在/未发布/已删时返回 null（调用方 notFound）。 */
export async function getPublishedGameBySlug(
  db: D1Like | null,
  slug: string,
): Promise<GameListItem | null> {
  if (!db || !isValidGameSlug(slug)) return null;
  try {
    const row = await db
      .prepare(
        `SELECT ${GAME_SELECT} ${GAME_JOIN} ` +
          "WHERE g.slug = ? AND g.status = 'published' AND g.deleted_at IS NULL",
      )
      .bind(slug)
      .first<GameListItem>();
    return row ?? null;
  } catch {
    return null;
  }
}

/** 展示配置（key/value）；表不存在时返回 {}。 */
export async function getGameDisplayConfig(
  db: D1Like | null,
): Promise<Record<string, string>> {
  if (!db) return {};
  try {
    const { results } = await db
      .prepare("SELECT key, value FROM game_display_config")
      .all<{ key: string; value: string }>();
    const out: Record<string, string> = {};
    for (const r of results ?? []) if (r?.key) out[r.key] = r.value ?? "";
    return out;
  } catch {
    return {};
  }
}
