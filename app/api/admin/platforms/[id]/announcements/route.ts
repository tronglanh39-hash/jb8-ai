import {
  guard, ok, fail, parseBody, asStr, asInt, audit, newId, nowIso,
} from '../../../_lib';
import { LOCALES } from '@/lib/i18n';
import { platformCompleteness } from '@/lib/completeness';

export const dynamic = "force-dynamic";

const SELECT = "id, platform_id, locale, title, body, sort_order, status, published_at, created_at, updated_at";

/** GET /api/admin/platforms/[id]/announcements?locale= — 后台公告列表（含草稿）。 */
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
    .prepare(`SELECT ${SELECT} FROM platform_announcements WHERE platform_id = ? ${cond} ORDER BY locale, sort_order, created_at`)
    .bind(...args)
    .all<Record<string, unknown>>();
  return ok({ items: results, completeness: await platformCompleteness(g.db, id) });
}

/** POST /api/admin/platforms/[id]/announcements — 新增一条公告（按语言；发布时写 published_at）。 */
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
  if (!asStr(body.title)) return fail("VALIDATION", "标题为必填", 400);
  if (!asStr(body.body)) return fail("VALIDATION", "正文为必填", 400);
  const status = asStr(body.status) || "draft";
  if (!["draft", "published"].includes(status)) return fail("VALIDATION", "status 须为 draft/published", 400);
  const aid = newId("ann");
  const now = nowIso();
  await db
    .prepare(
      "INSERT INTO platform_announcements (id, platform_id, locale, title, body, sort_order, status, published_at, created_by, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(aid, id, locale, asStr(body.title), asStr(body.body), body.sort_order === undefined ? 0 : asInt(body.sort_order, 0), status, status === "published" ? now : null, user.id, user.id, now, now)
    .run();
  const after = await db.prepare(`SELECT ${SELECT} FROM platform_announcements WHERE id = ?`).bind(aid).first<Record<string, unknown>>();
  await audit(db, user, "platform_announcement.create", "platform_announcements", aid, null, after, req);
  return ok({ ...after, completeness: await platformCompleteness(db, id) }, 201);
}
