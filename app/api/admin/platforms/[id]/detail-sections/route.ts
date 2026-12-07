import {
  guard, ok, fail, parseBody, asStr, asInt, audit, nowIso,
  revalidateHome, revalidatePlatformDetail } from '../../../_lib';
import { LOCALES } from '@/lib/i18n';
import { DETAIL_SECTIONS, isValidExpiryDate, type DetailSection } from '@/lib/detail-sections';
import { isMissingColumnError } from '@/lib/d1';
import type { D1Like } from '@/lib/d1';

export const dynamic = "force-dynamic";

/**
 * F 组：平台详情页三区（migration-012）后台写接口。
 * 表结构由 D 组在 database/migration-012-detail-sections.sql 定义，
 * 本文件只按该结构读写，不另造表：
 *   id / platform_id / locale / section（eligibility|guide|risk）
 *   / title（可空，空 = 沿用类别模板标题）/ body / sort_order
 *   / status（draft|published）/ created_at / updated_at，
 *   UNIQUE(platform_id, locale, section)。
 * 前台读取（lib/detail-sections.ts）只认 status='published' 的行，
 * 草稿行后台可见、前台不渲染；删行后前台回退到类别模板/平台覆盖。
 */

const SELECT =
  "id, platform_id, locale, section, title, body, sort_order, status, expires_at, created_at, updated_at";
// F3（C5 兼容）：旧库无 expires_at 列（migration-029 未应用）时回退到无该列的查询。
const SELECT_NO_EXPIRY = SELECT.replace(", expires_at", "");
const NOT_READY_029 = "expires_at 列缺失：请先应用 database/migration-029-f3-data-fixes.sql 后再设置到期日";

/** 单行读（缺列时回退无 expires_at 查询）。 */
async function selectSection(db: D1Like, where: string, ...args: unknown[]) {
  try {
    return await db.prepare(`SELECT ${SELECT} FROM platform_detail_sections WHERE ${where}`).bind(...args).first<Record<string, unknown>>();
  } catch (e) {
    if (!isMissingColumnError(e)) throw e;
    return db.prepare(`SELECT ${SELECT_NO_EXPIRY} FROM platform_detail_sections WHERE ${where}`).bind(...args).first<Record<string, unknown>>();
  }
}

function isMissingTable(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e);
  return /no such table/i.test(m);
}

const NOT_READY = "详情三区表未就绪：请先应用 database/migration-012-detail-sections.sql（D 组）";

async function resolvePlatform(db: D1Like, id: string) {
  return db
    .prepare("SELECT id, slug, name, category FROM platforms WHERE id = ? AND deleted_at IS NULL")
    .bind(id)
    .first<{ id: string; slug: string; name: string; category: string }>();
}

/** GET /api/admin/platforms/[id]/detail-sections — 某平台的三区行（含草稿；?locale=&section= 筛选）。 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const platform = await resolvePlatform(g.db, id);
  if (!platform) return fail("NOT_FOUND", "平台不存在", 404);
  const sp = new URL(req.url).searchParams;
  const locale = asStr(sp.get("locale"));
  const section = asStr(sp.get("section"));
  if (locale && !(LOCALES as readonly string[]).includes(locale)) return fail("VALIDATION", `locale 须为九语言之一：${LOCALES.join("、")}`, 400);
  if (section && !(DETAIL_SECTIONS as readonly string[]).includes(section)) return fail("VALIDATION", "section 须为 eligibility、guide 或 risk", 400);
  const conds: string[] = ["platform_id = ?"];
  const args: unknown[] = [id];
  if (locale) { conds.push("locale = ?"); args.push(locale); }
  if (section) { conds.push("section = ?"); args.push(section); }
  try {
    const { results } = await g.db
      .prepare(`SELECT ${SELECT} FROM platform_detail_sections WHERE ${conds.join(" AND ")} ORDER BY locale, sort_order, section`)
      .bind(...args)
      .all<Record<string, unknown>>();
    return ok({ platform, items: results });
  } catch (e) {
    if (isMissingColumnError(e)) {
      const { results } = await g.db
        .prepare(`SELECT ${SELECT_NO_EXPIRY} FROM platform_detail_sections WHERE ${conds.join(" AND ")} ORDER BY locale, sort_order, section`)
        .bind(...args)
        .all<Record<string, unknown>>();
      return ok({ platform, items: results });
    }
    if (isMissingTable(e)) return fail("NOT_READY", NOT_READY, 503);
    throw e;
  }
}

/**
 * POST /api/admin/platforms/[id]/detail-sections — upsert 一区一行。
 * body: {locale, section, title?, body, sort_order?, status?}
 * title 留空 = NULL（前台沿用类别模板标题）；body 必填；status 默认 published；
 * 行 id 沿用 D 组种子约定 ds-{slug}-{section}-{locale}，保证幂等。
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const platform = await resolvePlatform(db, id);
  if (!platform) return fail("NOT_FOUND", "平台不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const locale = asStr(body.locale);
  if (!(LOCALES as readonly string[]).includes(locale)) {
    return fail("VALIDATION", `locale 须为九语言之一：${LOCALES.join("、")}`, 400);
  }
  const section = asStr(body.section);
  if (!(DETAIL_SECTIONS as readonly string[]).includes(section)) {
    return fail("VALIDATION", "section 须为 eligibility、guide 或 risk", 400);
  }
  const title = body.title === undefined ? undefined : asStr(body.title);
  const bodyText = asStr(body.body);
  const status = asStr(body.status) || "published";
  if (!["draft", "published"].includes(status)) return fail("VALIDATION", "status 须为 draft 或 published", 400);
  // F3（C5）：到期日 YYYY-MM-DD，留空 = 不过期；非法值拒绝。
  const expiresAt = body.expires_at === undefined ? undefined : (asStr(body.expires_at) || null);
  if (expiresAt !== undefined && !isValidExpiryDate(expiresAt)) return fail("VALIDATION", "expires_at 须为 YYYY-MM-DD 有效日期，留空表示不过期", 400);
  const sortOrder = body.sort_order === undefined ? 0 : asInt(body.sort_order, 0);
  if (sortOrder < 0) return fail("VALIDATION", "sort_order 须为 >= 0 的整数", 400);
  const now = nowIso();
  let before: Record<string, unknown> | null;
  try {
    before = await selectSection(db, "platform_id = ? AND locale = ? AND section = ?", id, locale, section);
  } catch (e) {
    if (isMissingTable(e)) return fail("NOT_READY", NOT_READY, 503);
    throw e;
  }
  const finalTitle = title === undefined ? (before?.title as string | null | undefined ?? null) : (title || null);
  const finalBody = body.body === undefined ? String(before?.body ?? "") : bodyText;
  if (!finalBody) return fail("VALIDATION", "body 为必填", 400);
  const finalSort = body.sort_order === undefined ? Number(before?.sort_order ?? 0) : sortOrder;
  const finalExpires = expiresAt === undefined ? (before?.expires_at as string | null | undefined ?? null) : expiresAt;
  if (before) {
    try {
      await db
        .prepare("UPDATE platform_detail_sections SET title = ?, body = ?, sort_order = ?, status = ?, expires_at = ?, updated_at = ? WHERE id = ?")
        .bind(finalTitle, finalBody, finalSort, status, finalExpires, now, String(before.id))
        .run();
    } catch (e) {
      if (isMissingColumnError(e) && finalExpires === null) {
        // 旧库无 expires_at 列且未设到期日：去掉该列重试，不阻塞保存。
        await db
          .prepare("UPDATE platform_detail_sections SET title = ?, body = ?, sort_order = ?, status = ?, updated_at = ? WHERE id = ?")
          .bind(finalTitle, finalBody, finalSort, status, now, String(before.id))
          .run();
      } else if (isMissingColumnError(e)) {
        return fail("NOT_READY", NOT_READY_029, 503);
      } else if (isMissingTable(e)) {
        return fail("NOT_READY", NOT_READY, 503);
      } else {
        throw e;
      }
    }
    const after = await selectSection(db, "id = ?", String(before.id));
    await audit(db, user, "platform.detail_section.upsert", "platform_detail_sections", String(before.id), before, after, req);
    revalidateHome();
    revalidatePlatformDetail(platform.slug);
    return ok({ item: after });
  }
  const rowId = `ds-${platform.slug}-${section}-${locale}`;
  try {
    await db
      .prepare(`INSERT INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status, expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(rowId, id, locale, section as DetailSection, finalTitle, finalBody, finalSort, status, finalExpires, now, now)
      .run();
  } catch (e) {
    if (isMissingColumnError(e) && finalExpires === null) {
      // 旧库无 expires_at 列且未设到期日：去掉该列重试，不阻塞保存。
      await db
        .prepare(`INSERT INTO platform_detail_sections (id, platform_id, locale, section, title, body, sort_order, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(rowId, id, locale, section as DetailSection, finalTitle, finalBody, finalSort, status, now, now)
        .run();
    } else if (isMissingColumnError(e)) {
      return fail("NOT_READY", NOT_READY_029, 503);
    } else if (isMissingTable(e)) {
      return fail("NOT_READY", NOT_READY, 503);
    } else {
      throw e;
    }
  }
  const after = await selectSection(db, "id = ?", rowId);
  await audit(db, user, "platform.detail_section.create", "platform_detail_sections", rowId, null, after, req);
  revalidateHome();
  revalidatePlatformDetail(platform.slug);
  return ok({ item: after }, 201);
}
