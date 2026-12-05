/**
 * GET /api/admin/platform-events — 重大事件列表（草稿/已发布/已归档）。
 * ?brand=&status=&eventType=&page=&limit=。
 * POST /api/admin/platform-events — 手工新建一条重大事件（默认 draft）。
 * 迁移 071 未应用时：GET 返回空页（与 updates 路由同约定），
 * POST 返回 503（写操作须等迁移应用）。
 * 权限（D5）：v1 复用角色矩阵现有 platforms 模块权限，不改 068 矩阵。
 * 校验（设计文档 §2.4 第 1 层）：source_url 必填、去空白后非空、须为
 * http(s) URL；source_name 必填非空；任一不满足 → 400 VALIDATION 整条拒绝。
 * platformSlug 须在 platforms 表存在且 deleted_at IS NULL，不存在 → 400。
 */
import { guard, ok, fail, pageParams, pageResult, parseBody, asStr, audit, isUniqueViolation, isSlug } from "../_lib";
import { getRoleMatrix } from "@/lib/auth";
import type { AdminUser } from "@/lib/auth";
import type { D1Like } from "@/lib/d1";
import { MAJOR_EVENT_TYPES, isMajorEventsUnavailableError } from "@/lib/platform-events";
import { MAX_PINNED } from "@/lib/evaluation-updates";
import { isHttpUrlString, parsePublishedAt } from "@/lib/evaluation-updates-import";

export const dynamic = "force-dynamic";

/** 后台列表行：全部字段 + createdBy/updatedBy。 */
export const EVENT_ROW_SELECT = `SELECT id, platform_slug AS platformSlug,
  title, summary, event_type AS eventType, source_name AS sourceName,
  source_url AS sourceUrl, published_at AS publishedAt, status,
  sort_order AS sortOrder, is_pinned AS isPinned,
  created_by AS createdBy, created_at AS createdAt,
  updated_at AS updatedAt, updated_by AS updatedBy
FROM platform_major_events`;

export const VALID_EVENT_STATUSES = ["draft", "published", "archived"] as const;

/** 当前用户是否有 platforms 模块写权限（D5；矩阵缺失时回退代码矩阵）。 */
export async function platformEventsCanWrite(db: D1Like, user: AdminUser): Promise<boolean> {
  const { matrix } = await getRoleMatrix(db, user.role);
  return matrix["platforms"]?.write === true;
}

/** 平台 slug 是否对应站上真实平台（存在且未下架）。 */
export async function platformExists(db: D1Like, slug: string): Promise<boolean> {
  try {
    const row = await db
      .prepare("SELECT 1 AS one FROM platforms WHERE slug = ? AND deleted_at IS NULL")
      .bind(slug)
      .first<{ one: number }>();
    return row !== null;
  } catch {
    // platforms 表缺失等异常按“平台不存在”处理：写操作拒绝，行保持原状。
    return false;
  }
}

/** 该平台当前置顶事件数（置顶上限 MAX_PINNED=3，按品牌计）。 */
export async function countPinnedEvents(db: D1Like, slug: string): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS c FROM platform_major_events WHERE platform_slug = ? AND is_pinned = 1")
    .bind(slug)
    .first<{ c: number }>();
  return row?.c ?? 0;
}

export interface EventFieldValues {
  platformSlug?: string;
  title?: string;
  summary?: string | null;
  eventType?: string;
  sourceName?: string;
  sourceUrl?: string;
  publishedAt?: string; // 归一化 ISO
  sortOrder?: number;
  isPinned?: boolean;
}

/**
 * 字段级校验（POST 全量 / PATCH 部分，共用同一规则）。
 * source_url：必填、去空白后非空、须为 http(s) URL——PATCH 里显式传空串
 * 同样 400（已发布行不允许被改成无来源，设计文档 §2.4）。
 */
export function validateEventFields(
  body: Record<string, unknown>,
  opts: { partial: boolean },
): { errors: string[]; values: EventFieldValues } {
  const errors: string[] = [];
  const values: EventFieldValues = {};
  const present = (k: string) => body[k] !== undefined;
  const required = (k: string) => !opts.partial || present(k);

  if (required("platformSlug")) {
    const v = asStr(body.platformSlug);
    if (!v || !isSlug(v)) errors.push("platformSlug 须为小写 slug");
    else values.platformSlug = v;
  }
  if (required("title")) {
    const v = asStr(body.title);
    if (!v) errors.push("标题不能为空");
    else if (v.length > 200) errors.push("标题不能超过 200 字符");
    else values.title = v;
  }
  if (present("summary")) {
    const v = body.summary;
    if (v !== null && typeof v !== "string") errors.push("summary 须为字符串");
    else values.summary = v === null ? null : String(v).trim() || null;
  }
  if (present("eventType")) {
    const v = asStr(body.eventType);
    if (!(MAJOR_EVENT_TYPES as readonly string[]).includes(v)) {
      errors.push(`eventType 须为 ${MAJOR_EVENT_TYPES.join(" / ")} 之一`);
    } else values.eventType = v;
  }
  if (required("sourceName")) {
    const v = asStr(body.sourceName);
    if (!v) errors.push("来源名称不能为空");
    else values.sourceName = v;
  }
  if (required("sourceUrl")) {
    const raw = typeof body.sourceUrl === "string" ? body.sourceUrl.trim() : "";
    if (!raw || !isHttpUrlString(raw)) errors.push("来源链接须为 http(s) URL");
    else values.sourceUrl = raw;
  }
  if (required("publishedAt")) {
    const v = parsePublishedAt(body.publishedAt);
    if (!v) errors.push("发布时间须为可解析的 ISO 日期");
    else values.publishedAt = v;
  }
  if (present("sortOrder")) {
    const v = body.sortOrder;
    if (typeof v !== "number" || !Number.isInteger(v)) errors.push("sortOrder 须为整数");
    else values.sortOrder = v;
  }
  if (present("isPinned")) {
    const v = body.isPinned;
    if (typeof v === "boolean") values.isPinned = v;
    else if (v === 0 || v === 1) values.isPinned = v === 1;
    else errors.push("isPinned 须为布尔值");
  }
  return { errors, values };
}

export async function GET(req: Request) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const status = asStr(sp.get("status"));
  const brand = asStr(sp.get("brand"));
  const eventType = asStr(sp.get("eventType"));
  if (status && !(VALID_EVENT_STATUSES as readonly string[]).includes(status)) {
    return fail("VALIDATION", "status 须为 draft / published / archived", 400);
  }
  if (eventType && !(MAJOR_EVENT_TYPES as readonly string[]).includes(eventType)) {
    return fail("VALIDATION", `eventType 须为 ${MAJOR_EVENT_TYPES.join(" / ")} 之一`, 400);
  }
  const { page, limit } = pageParams(sp);
  const canWrite = await platformEventsCanWrite(g.db, g.user);
  const conds: string[] = [];
  const args: unknown[] = [];
  if (status) { conds.push("status = ?"); args.push(status); }
  if (brand) { conds.push("platform_slug = ?"); args.push(brand); }
  if (eventType) { conds.push("event_type = ?"); args.push(eventType); }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  try {
    const total = await g.db
      .prepare(`SELECT COUNT(*) AS c FROM platform_major_events ${where}`)
      .bind(...args)
      .first<{ c: number }>();
    const { results } = await g.db
      .prepare(
        `${EVENT_ROW_SELECT} ${where} ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?`,
      )
      .bind(...args, limit, (page - 1) * limit)
      .all<Record<string, unknown>>();
    return ok({ ...pageResult(results, total?.c ?? 0, page, limit), canWrite, migrated: true });
  } catch (e) {
    if (isMajorEventsUnavailableError(e)) {
      return ok({ ...pageResult([], 0, page, limit), canWrite, migrated: false });
    }
    throw e;
  }
}

export async function POST(req: Request) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  }
  const { errors, values } = validateEventFields(body, { partial: false });
  if (errors.length > 0) return fail("VALIDATION", errors.join("；"), 400);
  // eventType 未传时默认 other（其余字段已由校验保证齐全）。
  const eventType = values.eventType ?? "other";
  const sortOrder = values.sortOrder ?? 0;
  const isPinned = values.isPinned ?? false;
  if (!(await platformExists(g.db, values.platformSlug!))) {
    return fail("VALIDATION", `平台不存在或已下架：${values.platformSlug}`, 400);
  }
  try {
    if (isPinned && (await countPinnedEvents(g.db, values.platformSlug!)) >= MAX_PINNED) {
      return fail("VALIDATION", `该平台置顶事件已达 ${MAX_PINNED} 条上限`, 400);
    }
    await g.db
      .prepare(
        `INSERT INTO platform_major_events
         (platform_slug, title, summary, event_type, source_name, source_url,
          published_at, status, sort_order, is_pinned, created_by, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?)`,
      )
      .bind(
        values.platformSlug, values.title, values.summary ?? null, eventType,
        values.sourceName, values.sourceUrl, values.publishedAt,
        sortOrder, isPinned ? 1 : 0, g.user.email, g.user.email,
      )
      .run();
    // 不依赖 meta.last_row_id：按唯一键 (platform_slug, source_url) 回查新建行 id。
    const created = await g.db
      .prepare(`SELECT id FROM platform_major_events WHERE platform_slug = ? AND source_url = ?`)
      .bind(values.platformSlug, values.sourceUrl)
      .first<{ id: number }>();
    const id = Number(created?.id);
    if (!Number.isInteger(id) || id <= 0) {
      return fail("INTERNAL", "新建事件后回查 id 失败", 500);
    }
    await audit(g.db, g.user, "platform_event.create", "platform_major_event", String(id), null, { title: values.title, platformSlug: values.platformSlug, status: "draft" }, req);
    return ok({ id });
  } catch (e) {
    if (isMajorEventsUnavailableError(e)) {
      return fail("MIGRATION", "迁移 071 未应用，请先执行迁移", 503);
    }
    if (isUniqueViolation(e)) {
      return fail("VALIDATION", "同一平台下该来源链接已存在", 409);
    }
    throw e;
  }
}
