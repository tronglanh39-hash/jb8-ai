import { guard, ok, fail, parseBody, asStr, asInt, asBool, nowIso, audit } from "../../_lib";
import { FUN_WEB_LOCALES } from "@/lib/fun-web-subcategories";
import { revalidateFunWebList } from "../route";

export const dynamic = "force-dynamic";

/** GET /api/admin/fun-web-subcategories/[id] — 单条（含各语言名、站点数）。 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const row = await g.db
    .prepare(
      `SELECT s.*, (SELECT COUNT(*) FROM platform_subcategory ps
          JOIN platforms p ON p.id = ps.platform_id
         WHERE ps.subcategory_id = s.id AND p.deleted_at IS NULL) AS platform_count
       FROM fun_web_subcategories s WHERE s.id = ?`,
    )
    .bind(id)
    .first<Record<string, unknown>>();
  if (!row) return fail("NOT_FOUND", "子类目不存在", 404);
  const tr = await g.db
    .prepare("SELECT locale, name FROM fun_web_subcategory_translations WHERE subcategory_id = ?")
    .bind(id)
    .all<{ locale: string; name: string }>();
  const names: Record<string, string> = {};
  for (const r of tr.results ?? []) names[r.locale] = r.name;
  return ok({ ...row, names, missing_locales: FUN_WEB_LOCALES.filter((l) => !(names[l] ?? "")) });
}

/**
 * PATCH /api/admin/fun-web-subcategories/[id] — 改名 / 排序 / 显隐 / 各语言名。
 * names：{ locale: name }；某语言传空字符串 = 删除该语言翻译行（前台回退英文）。
 * slug 建后不可改。改动记审计。
 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM fun_web_subcategories WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "子类目不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.name !== undefined) {
    if (!asStr(body.name)) return fail("VALIDATION", "英文标准名不能为空", 400);
    patch.name = asStr(body.name);
  }
  if (body.sort_order !== undefined) patch.sort_order = asInt(body.sort_order, 0);
  if (body.active !== undefined) patch.active = asBool(body.active) ? 1 : 0;
  const names = (body.names ?? {}) as Record<string, unknown>;
  const nameLocales = FUN_WEB_LOCALES.filter((l) => names[l] !== undefined);
  if (Object.keys(patch).length === 0 && nameLocales.length === 0) {
    return fail("VALIDATION", "没有可更新的字段", 400);
  }
  if (Object.keys(patch).length > 0) {
    patch.updated_at = nowIso();
    const sets = Object.keys(patch).map((k) => `${k} = ?`).join(", ");
    await db.prepare(`UPDATE fun_web_subcategories SET ${sets} WHERE id = ?`).bind(...Object.values(patch), id).run();
  }
  for (const locale of nameLocales) {
    const n = asStr(names[locale]);
    if (!n) {
      await db.prepare("DELETE FROM fun_web_subcategory_translations WHERE subcategory_id = ? AND locale = ?").bind(id, locale).run();
    } else {
      await db
        .prepare("INSERT OR REPLACE INTO fun_web_subcategory_translations (subcategory_id, locale, name, status, reviewed, updated_at) VALUES (?, ?, ?, 'published', 1, ?)")
        .bind(id, locale, n, nowIso())
        .run();
    }
  }
  const after = await db.prepare("SELECT * FROM fun_web_subcategories WHERE id = ?").bind(id).first<Record<string, unknown>>();
  await audit(db, user, "fun_web_subcategory.update", "fun_web_subcategories", id, before, { ...after, names }, req);
  revalidateFunWebList();
  return ok(after);
}

/**
 * DELETE /api/admin/fun-web-subcategories/[id] — 删除守卫：
 * 仍有关联未软删除站点的子类目不可删（先在平台编辑里移走归属，或先隐藏该子类目）。
 * 无站点时删除子类目行 + 全部翻译行 + 残留归属行，记审计。
 */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM fun_web_subcategories WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "子类目不存在", 404);
  const n = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM platform_subcategory ps
        JOIN platforms p ON p.id = ps.platform_id
       WHERE ps.subcategory_id = ? AND p.deleted_at IS NULL`,
    )
    .bind(id)
    .first<{ n: number }>();
  if ((n?.n ?? 0) > 0) {
    return fail("CONFLICT", `子类目下仍有 ${n?.n} 个站点，须先移走归属或隐藏该子类目`, 409);
  }
  await db.prepare("DELETE FROM platform_subcategory WHERE subcategory_id = ?").bind(id).run();
  await db.prepare("DELETE FROM fun_web_subcategory_translations WHERE subcategory_id = ?").bind(id).run();
  await db.prepare("DELETE FROM fun_web_subcategories WHERE id = ?").bind(id).run();
  await audit(db, user, "fun_web_subcategory.delete", "fun_web_subcategories", id, before, null, req);
  revalidateFunWebList();
  return ok({ id, deleted: true });
}
