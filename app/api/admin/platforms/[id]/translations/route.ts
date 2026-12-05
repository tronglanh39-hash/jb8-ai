import {
  guard, ok, fail, parseBody, asStr, isHttpUrl, audit, nowIso, revalidateHome} from '../../../_lib';
import { LOCALES } from '@/lib/i18n';
import { platformCompleteness } from '@/lib/completeness';

export const dynamic = "force-dynamic";

const SELECT =
  "platform_id, locale, name, tagline, description, official_url, affiliate_url, backup_url, status, reviewed, updated_at";

/**
 * GET /api/admin/platforms/[id]/translations — 某平台九语言翻译行 + 完整性。
 * 此前 platform_translations 只有读路径（前台/种子），没有任何后台写接口；
 * 本接口补齐按语言编辑简介 / FAQ 前置字段 / 官方与推广链接。
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("translations");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const platform = await g.db.prepare("SELECT id, slug, name FROM platforms WHERE id = ? AND deleted_at IS NULL").bind(id).first<Record<string, unknown>>();
  if (!platform) return fail("NOT_FOUND", "平台不存在", 404);
  const { results } = await g.db
    .prepare(`SELECT ${SELECT} FROM platform_translations WHERE platform_id = ? ORDER BY locale`)
    .bind(id)
    .all<Record<string, unknown>>();
  return ok({ platform, items: results, completeness: await platformCompleteness(g.db, id) });
}

/**
 * PUT /api/admin/platforms/[id]/translations — upsert 一个语言的翻译行。
 * body: {locale, name?, tagline?, description?, status?, official_url?, affiliate_url?, backup_url?}
 * 链接为空 = 沿用 platforms 主链接；status=published 才会在前台生效。
 * 返回保存后的行 + 该平台完整性（缺语言警告清单供发布界面展示）。
 */
export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("translations", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const platform = await db.prepare("SELECT id, slug, name FROM platforms WHERE id = ? AND deleted_at IS NULL").bind(id).first<Record<string, unknown>>();
  if (!platform) return fail("NOT_FOUND", "平台不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const locale = asStr(body.locale);
  if (!(LOCALES as readonly string[]).includes(locale)) {
    return fail("VALIDATION", `locale 须为九语言之一：${LOCALES.join("、")}`, 400);
  }
  const status = asStr(body.status) || "draft";
  if (!["draft", "reviewed", "published"].includes(status)) return fail("VALIDATION", "status 须为 draft/reviewed/published", 400);
  for (const f of ["official_url", "affiliate_url", "backup_url"] as const) {
    if (body[f] !== undefined && asStr(body[f]) && !isHttpUrl(asStr(body[f]))) {
      return fail("VALIDATION", `${f} 须为 http(s) URL`, 400);
    }
  }
  const before = await db
    .prepare(`SELECT ${SELECT} FROM platform_translations WHERE platform_id = ? AND locale = ?`)
    .bind(id, locale)
    .first<Record<string, unknown>>();
  const now = nowIso();
  const row = {
    name: body.name === undefined ? String(before?.name ?? "") : asStr(body.name),
    tagline: body.tagline === undefined ? String(before?.tagline ?? "") : asStr(body.tagline),
    description: body.description === undefined ? String(before?.description ?? "") : asStr(body.description),
    official_url: body.official_url === undefined ? String(before?.official_url ?? "") : asStr(body.official_url),
    affiliate_url: body.affiliate_url === undefined ? String(before?.affiliate_url ?? "") : asStr(body.affiliate_url),
    backup_url: body.backup_url === undefined ? String(before?.backup_url ?? "") : asStr(body.backup_url),
    status,
    reviewed: status === "published" ? 1 : 0,
  };
  await db
    .prepare(
      `INSERT INTO platform_translations (platform_id, locale, name, tagline, description, official_url, affiliate_url, backup_url, status, reviewed, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(platform_id, locale) DO UPDATE SET
         name = excluded.name, tagline = excluded.tagline, description = excluded.description,
         official_url = excluded.official_url, affiliate_url = excluded.affiliate_url, backup_url = excluded.backup_url,
         status = excluded.status, reviewed = excluded.reviewed, updated_at = excluded.updated_at`,
    )
    .bind(id, locale, row.name, row.tagline, row.description, row.official_url, row.affiliate_url, row.backup_url, row.status, row.reviewed, now)
    .run();
  const after = await db
    .prepare(`SELECT ${SELECT} FROM platform_translations WHERE platform_id = ? AND locale = ?`)
    .bind(id, locale)
    .first<Record<string, unknown>>();
  await audit(db, user, "platform.translation.upsert", "platform_translations", `${id}:${locale}`, before, after, req);
  revalidateHome();
  return ok({ item: after, completeness: await platformCompleteness(db, id) });
}
