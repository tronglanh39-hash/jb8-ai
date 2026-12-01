/**
 * POST /api/admin/display-overrides/revert — 把一个字段改回自动统计（删除手动锁定行，记审计）。
 * 须填原因（至少 2 个字符）；未被手动锁定过的字段报 409。
 */
import { guard, ok, fail, parseBody, asStr, audit } from "../../_lib";
import { PLATFORM_FIELDS, POST_FIELDS, type DisplayEntityType, type DisplayField } from "../../../_lib/display-overrides";
import { seededDisplayClicks, seededDisplayHotness, seededDisplayViews } from "@/lib/display-views";
import type { D1Like } from "@/lib/d1";

export const dynamic = "force-dynamic";

const FIELD_SET: Record<DisplayEntityType, readonly string[]> = {
  community_post: POST_FIELDS,
  platform: PLATFORM_FIELDS,
};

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

export async function POST(req: Request) {
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const entityType = asStr(body.entity_type) as DisplayEntityType;
  const field = asStr(body.field) as DisplayField;
  if (entityType !== "community_post" && entityType !== "platform") {
    return fail("VALIDATION", "entity_type 只支持 community_post（帖子）或 platform（平台）", 400);
  }
  if (!FIELD_SET[entityType].includes(field)) {
    return fail("VALIDATION", `该实体不支持字段 ${field || "（空）"}`, 400);
  }
  const g = await guard(entityType === "community_post" ? "communities" : "platforms");
  if ("res" in g) return g.res;
  const entityId = asStr(body.entity_id);
  const reason = asStr(body.reason).trim();
  if (!entityId) return fail("VALIDATION", "entity_id 不能为空", 400);
  if (reason.length < 2) return fail("VALIDATION", "改回自动必须填写原因（至少 2 个字符），原因会记入审计日志", 400);
  const row = await g.db
    .prepare("SELECT manual_value, reason FROM display_overrides WHERE entity_type = ? AND entity_id = ? AND field = ?")
    .bind(entityType, entityId, field)
    .first<{ manual_value: number; reason: string }>()
    .catch(() => null);
  if (!row) return fail("CONFLICT", "该字段当前为自动统计，没有手动锁定值可恢复", 409);
  const auto = await autoValue(g.db, entityType, entityId, field);
  await g.db
    .prepare("DELETE FROM display_overrides WHERE entity_type = ? AND entity_id = ? AND field = ?")
    .bind(entityType, entityId, field)
    .run();
  await audit(
    g.db, g.user, "display_override.revert", "display_overrides", `${entityType}:${entityId}:${field}`,
    { mode: "manual", value: Number(row.manual_value), reason: row.reason },
    { mode: "auto", value: auto, reason },
    req,
  );
  return ok({ entity_type: entityType, entity_id: entityId, field, auto_value: auto });
}
