/**
 * 标签管理 API（C 组，2026-11-27，migration-016）。
 * GET /api/admin/tags — 标签列表（全部语言名称 + 使用计数）。
 * POST /api/admin/tags — 新建标签（slug 唯一；名称至少填英文，英文为回退语言）。
 * 权限：platforms（与平台管理同一权限，operator 可用）。
 */
import {
  ADMIN_LOCALES,
  asBool,
  asInt,
  asStr,
  audit,
  fail,
  guard,
  ok,
  parseBody,
} from "../_lib";
import { listTagsAdmin, tagId } from "@/lib/tags";

export const dynamic = "force-dynamic";

/** 标签 slug：小写字母/数字，连字符分隔（URL 参数用，不含下划线）。 */
export function isTagSlug(s: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
}

/**
 * 校验 names：须为对象、键须为 9 语言之一、值须为字符串；英文名必填
 *（英文是前台回退语言，无英文名时回退链断裂）。返回清洗后的名称表。
 */
export function parseTagNames(
  input: unknown,
): { names: Record<string, string>; error?: string } {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return { names: {}, error: "names 须为对象（按语言：{ locale: 名称 }）" };
  }
  const names: Record<string, string> = {};
  for (const [locale, value] of Object.entries(input as Record<string, unknown>)) {
    if (!(ADMIN_LOCALES as readonly string[]).includes(locale)) {
      return { names: {}, error: `未知语言：${locale}` };
    }
    if (typeof value !== "string") {
      return { names: {}, error: `名称须为字符串：${locale}` };
    }
    const v = value.trim();
    if (v) names[locale] = v;
  }
  if (!names.en) return { names: {}, error: "英文名称（en）必填，它是前台回退语言" };
  return { names };
}

export async function GET() {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  try {
    const items = await listTagsAdmin(g.db);
    return ok({ items });
  } catch {
    // 016 未应用时表不存在：给明确提示而不是裸 500。
    return fail("TAG_TABLE_MISSING", "标签表尚未建立，请先应用 database/migration-016-tags.sql", 500);
  }
}

export async function POST(req: Request) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { db, user } = g;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const slug = asStr(body.slug);
  if (!isTagSlug(slug)) {
    return fail("VALIDATION", "slug 须为小写字母、数字或连字符（如 sports-betting）", 400);
  }
  const { names, error } = parseTagNames(body.names);
  if (error) return fail("VALIDATION", error, 400);
  const id = tagId(slug);
  const dup = await db
    .prepare("SELECT id FROM tags WHERE slug = ? OR id = ?")
    .bind(slug, id)
    .first();
  if (dup) return fail("CONFLICT", `标签已存在：${slug}`, 409);
  const sortOrder = asInt(body.sort_order, 0);
  const active = body.active === undefined ? true : asBool(body.active, true);
  try {
    await db
      .prepare("INSERT INTO tags (id, slug, sort_order, active) VALUES (?, ?, ?, ?)")
      .bind(id, slug, sortOrder, active ? 1 : 0)
      .run();
  } catch {
    return fail("CONFLICT", `标签已存在：${slug}`, 409);
  }
  for (const [locale, name] of Object.entries(names)) {
    await db
      .prepare("INSERT OR IGNORE INTO tag_translations (tag_id, locale, name) VALUES (?, ?, ?)")
      .bind(id, locale, name)
      .run();
  }
  const created = (await listTagsAdmin(db)).find((t) => t.id === id) ?? null;
  await audit(db, user, "tag.create", "tags", id, null, created, req);
  return ok(created, 201);
}
