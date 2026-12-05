/**
 * GET /api/admin/display-overrides — 手动展示数据列表（任意管理员可读）。
 * POST /api/admin/display-overrides — 设定一个字段的手动值（须填原因、记审计）。
 *
 * 适用范围：平台（views/hotness/clicks）。
 * 2026-12-05 趣社区下架阶段 1：community_post 实体已下线（不再接受帖子
 * 手动值；历史 community_post 行现库为 0 行，其 CHECK 枚举清理见阶段 2
 * 迁移，按 migration-041 重建表模式处理）。
 * 平台 clicks 是“展示用点击数”（卡片显示的 displayClicks，手动值或种子默认值），
 * 不是真实点击：真实点击（platform_clicks）与点击榜单、Affiliate 数据不在此列，
 * 帖子实体不开放 clicks 字段。entity_type 只接受 platform，
 * 其它值一律 400。手动值一旦设定即锁定，不再被自动统计覆盖；改回自动见 revert 路由。
 */
import { guard, ok, fail, parseBody, asStr, audit, newId, nowIso, pageParams, pageResult } from "../_lib";
import { DISPLAY_FIELD_LABEL, PLATFORM_FIELDS, type DisplayEntityType, type DisplayField } from "../../_lib/display-overrides";
import { seededDisplayClicks, seededDisplayHotness, seededDisplayViews } from "@/lib/display-views";

export const dynamic = "force-dynamic";

const FIELD_SET: Record<string, readonly string[]> = {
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

/** 自动值：平台 views、hotness 与展示点击数均为按 slug 生成的种子默认值 300–1200（盐值各不相同）。 */
async function autoValue(entityId: string, field: DisplayField): Promise<number> {
  if (field === "views") return seededDisplayViews(entityId);
  if (field === "clicks") return seededDisplayClicks(entityId);
  return seededDisplayHotness(entityId);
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
  if (entityType === "platform") { conds.push("o.entity_type = ?"); args.push(entityType); }
  if (field) { conds.push("o.field = ?"); args.push(field); }
  if (q) { conds.push("(o.entity_id LIKE ? OR o.reason LIKE ?)"); args.push(`%${q}%`, `%${q}%`); }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM display_overrides o ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(
      `SELECT o.*, pl.name AS entity_label
         FROM display_overrides o
         LEFT JOIN platforms pl ON o.entity_type = 'platform' AND pl.slug = o.entity_id
        ${where} ORDER BY o.updated_at DESC LIMIT ? OFFSET ?`,
    )
    .bind(...args, limit, offset)
    .all<OverrideListRow>();
  // 逐行补自动值（平台热度/浏览均为 slug 种子默认值，无需查点击表）。
  // 历史 community_post 行（现库 0 行）自动值无法再解析，显示 0，随阶段 2 迁移清理。
  const items = results.map((r) => {
    let auto = 0;
    if (r.entity_type === "platform") {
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
  if (entityType !== "platform") {
    return fail("VALIDATION", "entity_type 只支持 platform（平台）；广告与 Affiliate 数据不可手动改", 400);
  }
  if (!FIELD_SET[entityType].includes(field)) {
    return fail("VALIDATION", `该实体不支持字段 ${field || "（空）"}`, 400);
  }
  // 写权限：平台须 platforms 权限。
  const g = await guard("platforms", "write");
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
  // 实体须存在（平台未删除）。
  const exists = await g.db.prepare("SELECT slug, name FROM platforms WHERE slug = ? AND deleted_at IS NULL").bind(entityId).first<{ slug: string; name: string }>();
  if (!exists) return fail("NOT_FOUND", "平台不存在", 404);
  const entityLabel = (exists as { name: string }).name;
  const beforeRow = await g.db
    .prepare("SELECT manual_value FROM display_overrides WHERE entity_type = ? AND entity_id = ? AND field = ?")
    .bind(entityType, entityId, field)
    .first<{ manual_value: number }>()
    .catch(() => null);
  const auto = await autoValue(entityId, field);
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
