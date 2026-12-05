/**
 * JB8.ai — SEO 竞品情报：关键词目标行单条（编辑 / 硬删）。
 * PATCH：enabled/provider_id/fallback_provider_id/frequency/depth；
 * DELETE：硬删目标行。写操作一律 guard("seo") + 记审计。
 */
import {
  guard, ok, fail, parseBody, asStr, asInt, asBool, nowIso, audit,
} from "../../../_lib";

export const dynamic = "force-dynamic";

const SELECT =
  "id, keyword_id, keyword_text, engine, country, locale, device, depth, frequency, provider_id, fallback_provider_id, enabled, engine_support_note, last_checked_at, last_position, created_at, updated_at";
const FREQUENCIES = ["daily", "weekly", "manual"] as const;
const DEPTHS = [10, 20, 50] as const;

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("seo", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db
    .prepare(`SELECT ${SELECT} FROM seo_keyword_targets WHERE id = ?`)
    .bind(id)
    .first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "目标行不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.enabled !== undefined) patch.enabled = asBool(body.enabled) ? 1 : 0;
  if (body.provider_id !== undefined) {
    const providerId = asStr(body.provider_id);
    if (!providerId) return fail("VALIDATION", "provider_id 不能为空", 400);
    const provider = await db
      .prepare("SELECT id FROM seo_providers WHERE id = ?")
      .bind(providerId)
      .first<{ id: string }>();
    if (!provider) return fail("VALIDATION", "服务商不存在", 400);
    patch.provider_id = providerId;
  }
  if (body.fallback_provider_id !== undefined) {
    const fallbackId = asStr(body.fallback_provider_id);
    if (fallbackId) {
      const provider = await db
        .prepare("SELECT id FROM seo_providers WHERE id = ?")
        .bind(fallbackId)
        .first<{ id: string }>();
      if (!provider) return fail("VALIDATION", "备用服务商不存在", 400);
      patch.fallback_provider_id = fallbackId;
    } else {
      patch.fallback_provider_id = null;
    }
  }
  if (body.frequency !== undefined) {
    const frequency = asStr(body.frequency);
    if (!(FREQUENCIES as readonly string[]).includes(frequency)) {
      return fail("VALIDATION", "frequency 须为 daily/weekly/manual", 400);
    }
    patch.frequency = frequency;
  }
  if (body.depth !== undefined) {
    const depth = asInt(body.depth);
    if (!(DEPTHS as readonly number[]).includes(depth)) {
      return fail("VALIDATION", "depth 须为 10/20/50", 400);
    }
    patch.depth = depth;
  }
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_at = nowIso();
  await db
    .prepare(`UPDATE seo_keyword_targets SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`)
    .bind(...Object.values(patch), id)
    .run();
  const after = await db
    .prepare(`SELECT ${SELECT} FROM seo_keyword_targets WHERE id = ?`)
    .bind(id)
    .first<Record<string, unknown>>();
  await audit(db, user, "seo.keyword_targets.update", "seo_keyword_targets", id, before, after, req);
  return ok(after);
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("seo", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db
    .prepare("SELECT id, keyword_id, keyword_text, engine, locale FROM seo_keyword_targets WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "目标行不存在", 404);
  await db.prepare("DELETE FROM seo_keyword_targets WHERE id = ?").bind(id).run();
  await audit(db, user, "seo.keyword_targets.delete", "seo_keyword_targets", id, before, { deleted: true }, req);
  return ok({ id, deleted: true });
}
