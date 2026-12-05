import {
  guard, ok, fail, parseBody, asStr, asInt, audit, newId, nowIso,
} from '../../../_lib';
import { LOCALES } from '@/lib/i18n';
import { platformCompleteness } from '@/lib/completeness';

export const dynamic = "force-dynamic";

const SELECT = "id, platform_id, locale, question, answer, sort_order, status, created_at, updated_at";

/** GET /api/admin/platforms/[id]/faqs?locale= — 后台 FAQ 列表（含草稿）。 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const platform = await g.db.prepare("SELECT id, slug, name FROM platforms WHERE id = ? AND deleted_at IS NULL").bind(id).first();
  if (!platform) return fail("NOT_FOUND", "平台不存在", 404);
  const locale = asStr(new URL(req.url).searchParams.get("locale"));
  const cond = locale ? "AND locale = ?" : "";
  const args: unknown[] = locale ? [id, locale] : [id];
  const { results } = await g.db
    .prepare(`SELECT ${SELECT} FROM platform_faqs WHERE platform_id = ? ${cond} ORDER BY locale, sort_order, created_at`)
    .bind(...args)
    .all<Record<string, unknown>>();
  return ok({ items: results, completeness: await platformCompleteness(g.db, id) });
}

/** POST /api/admin/platforms/[id]/faqs — 新增一条 FAQ（按语言）。 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const platform = await db.prepare("SELECT id, slug, name FROM platforms WHERE id = ? AND deleted_at IS NULL").bind(id).first();
  if (!platform) return fail("NOT_FOUND", "平台不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const locale = asStr(body.locale);
  if (!(LOCALES as readonly string[]).includes(locale)) {
    return fail("VALIDATION", `locale 须为九语言之一：${LOCALES.join("、")}`, 400);
  }
  if (!asStr(body.question)) return fail("VALIDATION", "问题为必填", 400);
  if (!asStr(body.answer)) return fail("VALIDATION", "答案为必填", 400);
  const status = asStr(body.status) || "draft";
  if (!["draft", "published"].includes(status)) return fail("VALIDATION", "status 须为 draft/published", 400);
  const fid = newId("faq");
  const now = nowIso();
  const sortOrder = body.sort_order === undefined ? 0 : asInt(body.sort_order, 0);
  await db
    .prepare(
      "INSERT INTO platform_faqs (id, platform_id, locale, question, answer, sort_order, status, created_by, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(fid, id, locale, asStr(body.question), asStr(body.answer), sortOrder, status, user.id, user.id, now, now)
    .run();
  const after = await db.prepare(`SELECT ${SELECT} FROM platform_faqs WHERE id = ?`).bind(fid).first<Record<string, unknown>>();
  await audit(db, user, "platform_faq.create", "platform_faqs", fid, null, after, req);
  return ok({ ...after, completeness: await platformCompleteness(db, id) }, 201);
}
