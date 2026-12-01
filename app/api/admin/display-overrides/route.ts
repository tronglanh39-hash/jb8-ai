/**
 * GET /api/admin/display-overrides — 手动展示数据列表（任意管理员可读）。
 * POST /api/admin/display-overrides — 设定一个字段的手动值（须填原因、记审计）。
 *
 * 适用范围：趣社区帖子（views/likes/favorites/shares/comments）、平台（views/hotness/clicks）。
 * 平台 clicks 是“展示用点击数”（卡片显示的 displayClicks，手动值或种子默认值），
 * 不是真实点击：真实点击（platform_clicks）与点击榜单、Affiliate 数据不在此列，
 * 帖子实体不开放 clicks 字段。entity_type 只接受 community_post / platform，
 * 其它值一律 400。手动值一旦设定即锁定，不再被自动统计覆盖；改回自动见 revert 路由。
 */
import { guard, ok, fail, parseBody, asStr, audit, newId, nowIso, pageParams, pageResult } from "../_lib";
import { DISPLAY_FIELD_LABEL, PLATFORM_FIELDS, POST_FIELDS, type DisplayEntityType, type DisplayField } from "../../_lib/display-overrides";
import { seededDisplayClicks, seededDisplayHotness, seededDisplayViews } from "@/lib/display-views";
import type { D1Like } from "@/lib/d1";

export const dynamic = "force-dynamic";

const FIELD_SET: Record<DisplayEntityType, readonly string[]> = {
  community_post: POST_FIELDS,
  platform: PLATFORM_FIELDS,
};

interface OverrideListRow {
  id: string;
  entity_type: string;
  entity_id: string;
  field: string;
  manual_value: number;
  reason: string;
  updated_by_email: string;
  created_at: string;
  updated_at: string;
  entity_label: string | null;
}

/** 自动值（改回自动后恢复的值）：帖子取计数列/收藏实数/分享 0；平台 views、hotness 与展示点击数均为按 slug 生成的种子默认值 300–1200（盐值各不相同）。 */
async function autoValue(db: D1Like, entityType: DisplayEntityType, entityId: string, field: DisplayField): Promise<number> {
  if (entityType === "platform") {
    if (field === "views") return seededDisplayViews(entityId);
    if (field === "clicks") return seededDisplayClicks(entityId);
    return seededDisplayHotness(entityId);
  }
  if (field === "favorites") {
    const row = await db.prepare("SELECT COUNT(*) AS n FROM community_favorites WHERE post_id = ?").bind(entityId).first<{ n: number }>().catch(() => null);
    return Number(row?.n ?? 0);
  }
  if (field === "shares") return 0;
  const col = field === "views" ? "views_count" : field === "likes" ? "likes_count" : "comments_count";
  const row = await db.prepare(`SELECT ${col} AS n FROM community_posts WHERE id = ?`).bind(entityId).first<{ n: number }>().catch(() => null);
  return Number(row?.n ?? 0);
}

export async function GET(req: Request) {
  const g = await guard();
  if ("res" in g) return g.res;
  // F2 G5（2026-11-28）：此前列表查询多处 `.catch(() => 空)`，表缺失时
  // 静默返回空列表而非报错（G1 首轮即因此未立即暴露缺表）。现去掉静默
  // catch，查询失败一律返回 500 + 明确错误，前台显示错误提示、不把
  // “查不到”伪装成“没有手动锁定”。
  try {
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const entityType = asStr(sp.get("entity_type"));
  const field = asStr(sp.get("field"));
  const q = asStr(sp.get("q"));
  const conds: string[] = [];
  const args: unknown[] = [];
  if (entityType === "community_post" || entityType === "platform") { conds.push("o.entity_type = ?"); args.push(entityType); }
  if (field) { conds.push("o.field = ?"); args.push(field); }
  if (q) { conds.push("(o.entity_id LIKE ? OR o.reason LIKE ?)"); args.push(`%${q}%`, `%${q}%`); }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM display_overrides o ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(
      `SELECT o.*, COALESCE(p.title, pl.name) AS entity_label
         FROM display_overrides o
         LEFT JOIN community_posts p ON o.entity_type = 'community_post' AND p.id = o.entity_id
         LEFT JOIN platforms pl ON o.entity_type = 'platform' AND pl.slug = o.entity_id
        ${where} ORDER BY o.updated_at DESC LIMIT ? OFFSET ?`,
    )
    .bind(...args, limit, offset)
    .all<OverrideListRow>();
  // 逐行补自动值（帖子按计数列批量取；平台热度/浏览均为 slug 种子默认值，无需查点击表）。
  const postIds = results.filter((r) => r.entity_type === "community_post").map((r) => r.entity_id);
  const postCounters = new Map<string, Record<string, number>>();
  if (postIds.length > 0) {
    const ph = postIds.map(() => "?").join(",");
    const { results: rows } = await g.db
      .prepare(`SELECT id, views_count, likes_count, comments_count FROM community_posts WHERE id IN (${ph})`)
      .bind(...postIds)
      .all<Record<string, number>>();
    for (const r of rows ?? []) postCounters.set(String(r.id), r);
    const { results: favs } = await g.db
      .prepare(`SELECT post_id, COUNT(*) AS n FROM community_favorites WHERE post_id IN (${ph}) GROUP BY post_id`)
      .bind(...postIds)
      .all<{ post_id: string; n: number }>();
    for (const f of favs ?? []) {
      const c = postCounters.get(f.post_id);
      if (c) c.favorites = Number(f.n ?? 0);
    }
  }
  const items = results.map((r) => {
    let auto = 0;
    if (r.entity_type === "community_post") {
      const c = postCounters.get(r.entity_id);
      auto = r.field === "favorites" ? (c?.favorites ?? 0)
        : r.field === "shares" ? 0
        : Number(c?.[r.field === "views" ? "views_count" : r.field === "likes" ? "likes_count" : "comments_count"] ?? 0);
    } else {
      auto = r.field === "hotness" ? seededDisplayHotness(r.entity_id)
        : r.field === "clicks" ? seededDisplayClicks(r.entity_id)
        : seededDisplayViews(r.entity_id);
    }
    return { ...r, field_label: DISPLAY_FIELD_LABEL[r.field as DisplayField] ?? r.field, auto_value: auto };
  });
  return ok(pageResult(items, totalRow?.n ?? 0, page, limit));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return fail("DB_ERROR", `展示数据读取失败：${msg}`, 500);
  }
}

export async function POST(req: Request) {
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const entityType = asStr(body.entity_type) as DisplayEntityType;
  const field = asStr(body.field) as DisplayField;
  if (entityType !== "community_post" && entityType !== "platform") {
    return fail("VALIDATION", "entity_type 只支持 community_post（帖子）或 platform（平台）；广告与 Affiliate 数据不可手动改", 400);
  }
  if (!FIELD_SET[entityType].includes(field)) {
    return fail("VALIDATION", `该实体不支持字段 ${field || "（空）"}`, 400);
  }
  // 写权限按实体分流：帖子须 communities 权限，平台须 platforms 权限。
  const g = await guard(entityType === "community_post" ? "communities" : "platforms");
  if ("res" in g) return g.res;
  const entityId = asStr(body.entity_id);
  const reason = asStr(body.reason).trim();
  if (!entityId) return fail("VALIDATION", "entity_id 不能为空", 400);
  if (reason.length < 2) return fail("VALIDATION", "手动修改必须填写原因（至少 2 个字符），原因会记入审计日志", 400);
  const rawValue = body.value;
  const value = typeof rawValue === "number" ? rawValue : Number(rawValue);
  if (!Number.isInteger(value) || value < 0 || value > 1000000000) {
    return fail("VALIDATION", "手动值须为 0–1000000000 的整数", 400);
  }
  // 实体须存在（帖子未删除；平台未删除）。
  const exists = entityType === "community_post"
    ? await g.db.prepare("SELECT id, title FROM community_posts WHERE id = ? AND deleted_at IS NULL").bind(entityId).first<{ id: string; title: string }>()
    : await g.db.prepare("SELECT slug, name FROM platforms WHERE slug = ? AND deleted_at IS NULL").bind(entityId).first<{ slug: string; name: string }>();
  if (!exists) return fail("NOT_FOUND", entityType === "community_post" ? "帖子不存在" : "平台不存在", 404);
  const entityLabel = entityType === "community_post" ? (exists as { title: string }).title : (exists as { name: string }).name;
  const beforeRow = await g.db
    .prepare("SELECT manual_value FROM display_overrides WHERE entity_type = ? AND entity_id = ? AND field = ?")
    .bind(entityType, entityId, field)
    .first<{ manual_value: number }>()
    .catch(() => null);
  const auto = await autoValue(g.db, entityType, entityId, field);
  const now = nowIso();
  await g.db
    .prepare(
      `INSERT INTO display_overrides (id, entity_type, entity_id, field, manual_value, reason, updated_by, updated_by_email, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(entity_type, entity_id, field) DO UPDATE SET manual_value = excluded.manual_value, reason = excluded.reason,
         updated_by = excluded.updated_by, updated_by_email = excluded.updated_by_email, updated_at = excluded.updated_at`,
    )
    .bind(newId("dov"), entityType, entityId, field, value, reason, g.user.id, g.user.email, now, now)
    .run();
  const before = beforeRow ? { mode: "manual", value: Number(beforeRow.manual_value) } : { mode: "auto", value: auto };
  const after = { mode: "manual", value, reason, entity_label: entityLabel };
  await audit(g.db, g.user, "display_override.set", "display_overrides", `${entityType}:${entityId}:${field}`, before, after, req);
  return ok({ entity_type: entityType, entity_id: entityId, field, manual_value: value, auto_value: auto, entity_label: entityLabel });
}
