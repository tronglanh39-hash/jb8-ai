import {
  guard, ok, fail, parseBody, asStr, audit, newId, nowIso,
} from '../_lib';
import { LOCALES } from '@/lib/i18n';
import {
  defaultDisclaimer, isRewardStatus, isValidExpiryDate, listPlatformRewardsAdmin, validateRewardTraceability,
} from '@/lib/rewards';
import { isMissingColumnError } from '@/lib/d1';
import type { D1Like } from '@/lib/d1';
import { platformCompleteness } from '@/lib/completeness';

export const dynamic = "force-dynamic";

const SELECT =
  "id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, source_url, verified_at, verified_by, expires_at, created_at, updated_at";
// F3（C5 兼容）：旧库无 expires_at 列（migration-029 未应用）时回退到无该列的查询。
const SELECT_NO_EXPIRY = SELECT.replace(", expires_at", "");
const NOT_READY_029 = "expires_at 列缺失：请先应用 database/migration-029-f3-data-fixes.sql 后再设置到期日";

/** 单行读（缺列时回退无 expires_at 查询）。 */
async function selectReward(db: D1Like, where: string, ...args: unknown[]) {
  try {
    return await db.prepare(`SELECT ${SELECT} FROM platform_rewards WHERE ${where}`).bind(...args).first<Record<string, unknown>>();
  } catch (e) {
    if (!isMissingColumnError(e)) throw e;
    return db.prepare(`SELECT ${SELECT_NO_EXPIRY} FROM platform_rewards WHERE ${where}`).bind(...args).first<Record<string, unknown>>();
  }
}

async function resolvePlatform(db: D1Like, slugOrId: string) {
  return db
    .prepare("SELECT id, slug, name FROM platforms WHERE (slug = ? OR id = ?) AND deleted_at IS NULL")
    .bind(slugOrId, slugOrId)
    .first<{ id: string; slug: string; name: string }>();
}

/** GET /api/admin/platform-rewards?platform_id=|slug=&locale= — 后台奖励列表（含草稿）。 */
export async function GET(req: Request) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const key = asStr(sp.get("platform_id")) || asStr(sp.get("slug"));
  const locale = asStr(sp.get("locale"));
  if (!key) return fail("VALIDATION", "须传 platform_id 或 slug", 400);
  const platform = await resolvePlatform(g.db, key);
  if (!platform) return fail("NOT_FOUND", "平台不存在", 404);
  let items = await listPlatformRewardsAdmin(g.db, platform.id);
  if (locale) items = items.filter((r) => r.locale === locale);
  return ok({ platform, items, completeness: await platformCompleteness(g.db, platform.id) });
}

/**
 * POST /api/admin/platform-rewards — 按平台+语言 upsert 奖励卡。
 * body: {platform_id|slug, locale, title?, body?, terms?, cta_label?, badge?,
 *   disclaimer?, status?, source_url?, verified_at?, verified_by?}
 * disclaimer 未填时按语言填默认文案（DEFAULT_DISCLAIMERS）写入 DB，可再编辑。
 * 可追溯性（migration-011）：source_url 须为 HTTPS，verified_at 须为
 * YYYY-MM-DD 有效日期；非草稿状态必须三项（来源 URL、核验日期、核验人）齐全。
 * 保存记审计（before/after 含新字段）。返回该平台的完整性检查结果。
 */
export async function POST(req: Request) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const key = asStr(body.platform_id) || asStr(body.slug);
  if (!key) return fail("VALIDATION", "须传 platform_id 或 slug", 400);
  const locale = asStr(body.locale);
  if (!(LOCALES as readonly string[]).includes(locale)) {
    return fail("VALIDATION", `locale 须为九语言之一：${LOCALES.join("、")}`, 400);
  }
  const status = asStr(body.status) || "draft";
  if (!isRewardStatus(status)) return fail("VALIDATION", "status 须为 draft/published/pending_verification/ended/no_activity", 400);
  const traceabilityError = validateRewardTraceability({
    status,
    source_url: asStr(body.source_url),
    verified_at: asStr(body.verified_at),
    verified_by: asStr(body.verified_by),
  });
  if (traceabilityError) return fail("VALIDATION", traceabilityError, 400);
  // F3（C5）：到期日 YYYY-MM-DD，留空 = 不过期；非法值拒绝。
  const expiresAt = asStr(body.expires_at) || null;
  if (!isValidExpiryDate(expiresAt)) return fail("VALIDATION", "expires_at 须为 YYYY-MM-DD 有效日期，留空表示不过期", 400);
  const platform = await resolvePlatform(g.db, key);
  if (!platform) return fail("NOT_FOUND", "平台不存在", 404);
  const { db, user } = g;
  const now = nowIso();
  const disclaimer = asStr(body.disclaimer) || defaultDisclaimer(locale);
  const row = {
    title: asStr(body.title),
    body: asStr(body.body),
    terms: asStr(body.terms),
    cta_label: asStr(body.cta_label),
    badge: asStr(body.badge),
    disclaimer,
    status,
    source_url: asStr(body.source_url),
    verified_at: asStr(body.verified_at) || null,
    verified_by: asStr(body.verified_by),
    expires_at: expiresAt,
  };
  const before = await selectReward(db, "platform_id = ? AND locale = ?", platform.id, locale);
  if (before) {
    try {
      await db
        .prepare(
          "UPDATE platform_rewards SET title = ?, body = ?, terms = ?, cta_label = ?, badge = ?, disclaimer = ?, status = ?, source_url = ?, verified_at = ?, verified_by = ?, expires_at = ?, updated_by = ?, updated_at = ? WHERE id = ?",
        )
        .bind(row.title, row.body, row.terms, row.cta_label, row.badge, row.disclaimer, row.status, row.source_url, row.verified_at, row.verified_by, row.expires_at, user.id, now, String(before.id))
        .run();
    } catch (e) {
      if (isMissingColumnError(e) && row.expires_at === null) {
        // 旧库无 expires_at 列且未设到期日：去掉该列重试，不阻塞保存。
        await db
          .prepare(
            "UPDATE platform_rewards SET title = ?, body = ?, terms = ?, cta_label = ?, badge = ?, disclaimer = ?, status = ?, source_url = ?, verified_at = ?, verified_by = ?, updated_by = ?, updated_at = ? WHERE id = ?",
          )
          .bind(row.title, row.body, row.terms, row.cta_label, row.badge, row.disclaimer, row.status, row.source_url, row.verified_at, row.verified_by, user.id, now, String(before.id))
          .run();
      } else if (isMissingColumnError(e)) {
        return fail("NOT_READY", NOT_READY_029, 503);
      } else {
        throw e;
      }
    }
    const after = await selectReward(db, "id = ?", String(before.id));
    await audit(db, user, "platform_reward.upsert", "platform_rewards", String(before.id), before, after, req);
    return ok({ ...after, completeness: await platformCompleteness(db, platform.id) });
  }
  const id = newId("reward");
  try {
    await db
      .prepare(
        "INSERT INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, source_url, verified_at, verified_by, expires_at, created_by, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(id, platform.id, locale, row.title, row.body, row.terms, row.cta_label, row.badge, row.disclaimer, row.status, row.source_url, row.verified_at, row.verified_by, row.expires_at, user.id, user.id, now, now)
      .run();
  } catch (e) {
    if (isMissingColumnError(e) && row.expires_at === null) {
      // 旧库无 expires_at 列且未设到期日：去掉该列重试，不阻塞保存。
      await db
        .prepare(
          "INSERT INTO platform_rewards (id, platform_id, locale, title, body, terms, cta_label, badge, disclaimer, status, source_url, verified_at, verified_by, created_by, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(id, platform.id, locale, row.title, row.body, row.terms, row.cta_label, row.badge, row.disclaimer, row.status, row.source_url, row.verified_at, row.verified_by, user.id, user.id, now, now)
        .run();
    } else if (isMissingColumnError(e)) {
      return fail("NOT_READY", NOT_READY_029, 503);
    } else {
      throw e;
    }
  }
  const after = await selectReward(db, "id = ?", id);
  await audit(db, user, "platform_reward.create", "platform_rewards", id, null, after, req);
  return ok({ ...after, completeness: await platformCompleteness(db, platform.id) }, 201);
}
