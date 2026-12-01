/**
 * 展示数据手动调整（display_overrides）的读数辅助 —— 路由层共享代码。
 *
 * 规则（与评分手动调整同一模式）：
 * - display_overrides 表里有一行 = 该字段锁定为手动值，前台/后台列表一律显示手动值；
 * - 没有行 = 显示自动值（帖子计数列、收藏实数、平台浏览数、热度与展示点击数均无真实统计，
 *   自动为按 slug 生成的种子默认值 300–1200，见 lib/display-views.ts）；
 * - 改回自动 = 删除该行，审计里留痕；广告 / Affiliate 数据绝不经过本表。
 * 本文件只做读数合并，不写库；写操作在 app/api/admin/display-overrides。
 */
import type { D1Like } from "@/lib/d1";
import { seededDisplayClicks, seededDisplayHotness, seededDisplayViews } from "@/lib/display-views";

export const POST_FIELDS = ["views", "likes", "favorites", "shares", "comments"] as const;
export const PLATFORM_FIELDS = ["views", "hotness", "clicks"] as const;
export type DisplayField = (typeof POST_FIELDS)[number] | "hotness" | "clicks";
export type DisplayEntityType = "community_post" | "platform";

export const DISPLAY_FIELD_LABEL: Record<DisplayField, string> = {
  views: "浏览量",
  likes: "点赞数",
  favorites: "收藏数",
  shares: "分享数",
  comments: "评论数",
  hotness: "热度",
  clicks: "点击数",
};

export interface OverrideRow {
  field: string;
  manual_value: number;
  reason: string;
  updated_by_email: string;
  updated_at: string;
}

type AnyRow = Record<string, unknown>;

/** 取一批实体的全部手动覆盖：{ entityId: { field: row } }。表不存在时返回空（迁移未应用则退化为全自动）。 */
export async function getOverrideMap(
  db: D1Like,
  entityType: DisplayEntityType,
  ids: string[],
): Promise<Map<string, Map<string, OverrideRow>>> {
  const out = new Map<string, Map<string, OverrideRow>>();
  if (ids.length === 0) return out;
  try {
    const placeholders = ids.map(() => "?").join(",");
    const { results } = await db
      .prepare(
        `SELECT entity_id, field, manual_value, reason, updated_by_email, updated_at
           FROM display_overrides WHERE entity_type = ? AND entity_id IN (${placeholders})`,
      )
      .bind(entityType, ...ids)
      .all<OverrideRow & { entity_id: string }>();
    for (const r of results ?? []) {
      let m = out.get(r.entity_id);
      if (!m) { m = new Map(); out.set(r.entity_id, m); }
      m.set(r.field, r);
    }
  } catch {
    // 表不存在（迁移未应用）时静默退化为全自动展示，不阻塞前台。
  }
  return out;
}

/** 帖子收藏实数：community_favorites 行数（自动值）。 */
async function favoriteCounts(db: D1Like, ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (ids.length === 0) return out;
  try {
    const placeholders = ids.map(() => "?").join(",");
    const { results } = await db
      .prepare(`SELECT post_id, COUNT(*) AS n FROM community_favorites WHERE post_id IN (${placeholders}) GROUP BY post_id`)
      .bind(...ids)
      .all<{ post_id: string; n: number }>();
    for (const r of results ?? []) out.set(r.post_id, Number(r.n ?? 0));
  } catch {
    // 无收藏表时按 0 计。
  }
  return out;
}

const FIELD_TO_COUNT: Record<string, string> = {
  views: "viewsCount",
  likes: "likesCount",
  favorites: "favoritesCount",
  shares: "sharesCount",
  comments: "commentsCount",
};
const FIELD_TO_SNAKE: Record<string, string> = {
  views: "views_count",
  likes: "likes_count",
  favorites: "favorites_count",
  shares: "shares_count",
  comments: "comments_count",
};

/**
 * 把手动覆盖合并进帖子行（就地修改）。帖子行同时带 camelCase 与 snake_case 两种键，
 * 以兼容公开 API（publicPostRow）与后台管理页的两种读取方式。
 * 自动值：views/likes/comments 取计数列；favorites 取收藏实数；shares 目前无分享统计，自动为 0。
 * 每个帖子附加 manualCounts: string[]（被手动锁定的字段名），供后台显示“手动”标记。
 */
export async function applyPostDisplayOverrides(db: D1Like, posts: unknown[]): Promise<void> {
  const rows = posts as AnyRow[];
  const ids = rows.map((p) => String(p.id ?? "")).filter(Boolean);
  if (ids.length === 0) return;
  const [overrides, favs] = await Promise.all([getOverrideMap(db, "community_post", ids), favoriteCounts(db, ids)]);
  for (const p of rows) {
    const id = String(p.id ?? "");
    const ov = overrides.get(id);
    const manual: string[] = [];
    const auto: Record<string, number> = {
      views: Number(p.viewsCount ?? p.views_count ?? 0),
      likes: Number(p.likesCount ?? p.likes_count ?? 0),
      comments: Number(p.commentsCount ?? p.comments_count ?? 0),
      favorites: favs.get(id) ?? 0,
      shares: 0,
    };
    for (const f of POST_FIELDS) {
      const row = ov?.get(f);
      const value = row ? Number(row.manual_value) : auto[f];
      if (row) manual.push(f);
      const camel = FIELD_TO_COUNT[f];
      const snake = FIELD_TO_SNAKE[f];
      p[camel] = value;
      p[snake] = value;
    }
    p.manualCounts = manual;
  }
}

/**
 * 把手动覆盖合并进平台行（就地修改）。
 * 自动值：views、hotness 与展示点击数均无平台真实统计，自动为按 slug 生成的种子默认值
 * （300–1200，lib/display-views.ts seededDisplayViews / seededDisplayHotness /
 * seededDisplayClicks，三字段盐值各不相同，同家三值互不相同）。
 * 展示点击数写入 `displayClicks`（手动覆盖值优先，否则点击种子值）；`clicks` 字段
 * 绝不改写——真实点击（platform_clicks 去重实数）仍在 `clicks` 字段，调用方另行读取，
 * 供分类页 sort=clicks 排序与点击榜单使用，避免展示值污染榜单排序。
 * 每个平台附加 manualCounts: string[]。
 */
export async function applyPlatformDisplayOverrides(
  db: D1Like,
  platforms: unknown[],
): Promise<void> {
  const rows = platforms as AnyRow[];
  const slugs = rows.map((p) => String(p.slug ?? "")).filter(Boolean);
  if (slugs.length === 0) return;
  const overrides = await getOverrideMap(db, "platform", slugs);
  for (const p of rows) {
    const slug = String(p.slug ?? "");
    const ov = overrides.get(slug);
    const manual: string[] = [];
    const autoViews = seededDisplayViews(slug);
    const autoHotness = seededDisplayHotness(slug);
    const autoClicks = seededDisplayClicks(slug);
    const viewsRow = ov?.get("views");
    const hotRow = ov?.get("hotness");
    const clicksRow = ov?.get("clicks");
    p.views = viewsRow ? Number(viewsRow.manual_value) : autoViews;
    p.hotness = hotRow ? Number(hotRow.manual_value) : autoHotness;
    p.displayClicks = clicksRow ? Number(clicksRow.manual_value) : autoClicks;
    if (viewsRow) manual.push("views");
    if (hotRow) manual.push("hotness");
    if (clicksRow) manual.push("clicks");
    p.manualCounts = manual;
  }
}
