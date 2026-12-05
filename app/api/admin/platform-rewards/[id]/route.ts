import {
  guard, ok, fail, parseBody, asStr, audit, nowIso,
} from '../../_lib';
import { isRewardStatus, isValidExpiryDate, validateRewardTraceability } from '@/lib/rewards';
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

/** GET /api/admin/platform-rewards/[id] — 单条奖励详情。 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const row = await selectReward(g.db, "id = ?", id);
  if (!row) return fail("NOT_FOUND", "奖励不存在", 404);
  return ok(row);
}

/** PATCH /api/admin/platform-rewards/[id] — 编辑奖励（disclaimer 可改为空时不回填默认，只在新建/upsert 未填时回填）。
 * 可编辑 source_url / verified_at / verified_by / status（五态）；合并后的
 * 可追溯性同样校验（非草稿须三项齐全，来源 URL 须 HTTPS，核验日期须有效）。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await selectReward(db, "id = ?", id);
  if (!before) return fail("NOT_FOUND", "奖励不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  for (const f of ["title", "body", "terms", "cta_label", "badge", "disclaimer", "source_url", "verified_by"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]);
  }
  if (body.verified_at !== undefined) patch.verified_at = asStr(body.verified_at) || null;
  // F3（C5）：到期日 YYYY-MM-DD，留空 = 清除到期（不过期）。
  if (body.expires_at !== undefined) {
    const v = asStr(body.expires_at) || null;
    if (!isValidExpiryDate(v)) return fail("VALIDATION", "expires_at 须为 YYYY-MM-DD 有效日期，留空表示不过期", 400);
    patch.expires_at = v;
  }
  if (body.status !== undefined) {
    if (!isRewardStatus(asStr(body.status))) return fail("VALIDATION", "status 须为 draft/published/pending_verification/ended/no_activity", 400);
    patch.status = asStr(body.status);
  }
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  const merged = { ...before, ...patch };
  const traceabilityError = validateRewardTraceability({
    status: String(merged.status ?? ""),
    source_url: String(merged.source_url ?? ""),
    verified_at: String(merged.verified_at ?? ""),
    verified_by: String(merged.verified_by ?? ""),
  });
  if (traceabilityError) return fail("VALIDATION", traceabilityError, 400);
  patch.updated_by = user.id;
  patch.updated_at = nowIso();
  const runUpdate = async (p: Record<string, unknown>) => {
    const sets = Object.keys(p).map((k) => `${k} = ?`).join(", ");
    await db.prepare(`UPDATE platform_rewards SET ${sets} WHERE id = ?`).bind(...Object.values(p), id).run();
  };
  try {
    await runUpdate(patch);
  } catch (e) {
    if (isMissingColumnError(e) && patch.expires_at === null) {
      // 旧库无 expires_at 列且只是清除到期（空值）：去掉该列重试，不阻塞保存。
      const rest = { ...patch };
      delete rest.expires_at;
      await runUpdate(rest);
    } else if (isMissingColumnError(e)) {
      return fail("NOT_READY", NOT_READY_029, 503);
    } else {
      throw e;
    }
  }
  const after = await selectReward(db, "id = ?", id);
  await audit(db, user, "platform_reward.update", "platform_rewards", id, before, after, req);
  return ok({ ...after, completeness: await platformCompleteness(db, String(before.platform_id)) });
}

/** DELETE /api/admin/platform-rewards/[id] — 删除奖励行（记审计）。 */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await selectReward(db, "id = ?", id);
  if (!before) return fail("NOT_FOUND", "奖励不存在", 404);
  await db.prepare("DELETE FROM platform_rewards WHERE id = ?").bind(id).run();
  await audit(db, user, "platform_reward.delete", "platform_rewards", id, before, null, req);
  return ok({ id, deleted: true });
}
