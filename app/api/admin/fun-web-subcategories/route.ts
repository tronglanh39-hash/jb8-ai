import { revalidatePath } from "next/cache";
import { guard, ok, fail, parseBody, asStr, asInt, asBool, isSlug, isUniqueViolation, nowIso, audit, ADMIN_LOCALES } from "../_lib";
import { FUN_WEB_LOCALES } from "@/lib/fun-web-subcategories";

export const dynamic = "force-dynamic";

/** Fun Web 列表页缓存失效（子类目改动后各语言 /apps/fun-web 即刻同步）。 */
export function revalidateFunWebList(): void {
  for (const l of ADMIN_LOCALES) {
    try {
      revalidatePath(`/${l}/apps/fun-web`, "page");
    } catch {
      // 缓存失效失败不阻塞保存。
    }
  }
}

/** GET /api/admin/fun-web-subcategories — 子类目列表（附站点数、缺译语言、各语言名）。 */
export async function GET(req: Request) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const { db } = g;
  const platformId = new URL(req.url).searchParams.get("platform_id") ?? "";
  try {
    const { results } = await db
      .prepare(
        `SELECT s.id, s.slug, s.name, s.sort_order, s.active, s.created_at, s.updated_at,
            (SELECT COUNT(*) FROM platform_subcategory ps
              JOIN platforms p ON p.id = ps.platform_id
             WHERE ps.subcategory_id = s.id AND p.deleted_at IS NULL) AS platform_count
           ${platformId ? `, (SELECT COUNT(*) FROM platform_subcategory ps WHERE ps.subcategory_id = s.id AND ps.platform_id = ?) AS assigned` : ""}
           FROM fun_web_subcategories s ORDER BY s.sort_order, s.slug`,
      )
      .bind(...(platformId ? [platformId] : []))
      .all<Record<string, unknown>>();
    const tr = await db
      .prepare("SELECT subcategory_id, locale, name FROM fun_web_subcategory_translations")
      .all<{ subcategory_id: string; locale: string; name: string }>();
    const namesById = new Map<string, Record<string, string>>();
    for (const r of tr.results ?? []) {
      if (!namesById.has(r.subcategory_id)) namesById.set(r.subcategory_id, {});
      namesById.get(r.subcategory_id)![r.locale] = r.name;
    }
    const items = (results ?? []).map((row) => {
      const names = namesById.get(String(row.id)) ?? {};
      return {
        ...row,
        names,
        missing_locales: FUN_WEB_LOCALES.filter((l) => !(names[l] ?? "")),
      };
    });
    return ok({ items });
  } catch {
    // 旧库（migration-019 未应用）：表不存在时返回空列表而非 500，
    // 后台页据此提示先应用迁移。
    return ok({ items: [], migration_missing: true });
  }
}

/** POST /api/admin/fun-web-subcategories — 新增子类目（slug 建后不可改）。 */
export async function POST(req: Request) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const slug = asStr(body.slug);
  if (!isSlug(slug)) return fail("VALIDATION", "slug 须为小写字母、数字或连字符", 400);
  const name = asStr(body.name);
  if (!name) return fail("VALIDATION", "英文标准名为必填（九语言缺译时回退该名）", 400);
  const { db, user } = g;
  const id = `sub_${slug.replace(/[^a-z0-9]+/g, "_")}`;
  const sortOrder =
    body.sort_order !== undefined
      ? asInt(body.sort_order, 0)
      : ((await db.prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM fun_web_subcategories").first<{ m: number }>())?.m ?? 0) + 10;
  const names = (body.names ?? {}) as Record<string, unknown>;
  try {
    await db
      .prepare("INSERT INTO fun_web_subcategories (id, slug, name, sort_order, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(id, slug, name, sortOrder, asBool(body.active, true) ? 1 : 0, nowIso(), nowIso())
      .run();
    for (const locale of FUN_WEB_LOCALES) {
      const n = asStr(names[locale]);
      if (!n) continue;
      await db
        .prepare("INSERT OR REPLACE INTO fun_web_subcategory_translations (subcategory_id, locale, name, status, reviewed, updated_at) VALUES (?, ?, ?, 'published', 1, ?)")
        .bind(id, locale, n, nowIso())
        .run();
    }
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", `子类目 slug 已存在：${slug}`, 409);
    throw e;
  }
  await audit(db, user, "fun_web_subcategory.create", "fun_web_subcategories", id, null, { id, slug, name, sort_order: sortOrder }, req);
  revalidateFunWebList();
  return ok({ id, slug, name, sort_order: sortOrder, active: 1 }, 201);
}
