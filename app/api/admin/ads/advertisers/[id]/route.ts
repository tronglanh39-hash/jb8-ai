/**
 * 广告主单体 API（F4 组，2026-11-28，G13 广告主独立表，migration-031）。
 * GET /api/admin/ads/advertisers/[id] — 详情（含计数与名下素材摘要）。
 * PATCH — 编辑：改名（一次生效：同步改写名下全部素材的 advertiser 展示
 *   文本，含无 advertiser_id 但文本同名的旧素材）、联系方式、状态、备注。
 *   改为 suspended 后名下素材立即停止投放（serveAd 排除），素材 approved
 *   状态与活动状态不动，恢复 active 即恢复投放。
 * DELETE — 有素材关联时拒绝（409），须先转移或删除素材。
 * 权限：ads。全部写操作记审计；改名/停用为敏感操作，前端二次确认。
 */
import {
  asStr,
  audit,
  fail,
  guard,
  isEmail,
  nowIso,
  ok,
  parseBody,
} from "../../../_lib";
import {
  ADVERTISER_STATUSES,
  getAdvertiserAdmin,
  listAdvertiserCreatives,
} from "@/lib/advertisers";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, ctx: Ctx) {
  const g = await guard("ads");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const row = await getAdvertiserAdmin(g.db, id);
  if (!row) return fail("NOT_FOUND", "广告主不存在", 404);
  const creatives = await listAdvertiserCreatives(g.db, id);
  return ok({ ...row, creatives });
}

export async function PATCH(req: Request, ctx: Ctx) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM advertisers WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "广告主不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  let newName: string | null = null;
  if (body.name !== undefined) {
    const name = asStr(body.name);
    if (!name) return fail("VALIDATION", "广告主名称不能为空", 400);
    if (name.length > 100) return fail("VALIDATION", "广告主名称最长 100 字符", 400);
    if (name !== before.name) {
      const dup = await db
        .prepare("SELECT id FROM advertisers WHERE name = ? AND id != ?")
        .bind(name, id)
        .first();
      if (dup) return fail("CONFLICT", `广告主已存在：${name}`, 409);
      newName = name;
      patch.name = name;
    }
  }
  if (body.contact_email !== undefined) {
    const email = asStr(body.contact_email);
    if (email && !isEmail(email)) return fail("VALIDATION", "联系邮箱格式不正确", 400);
    patch.contact_email = email;
  }
  for (const f of ["contact_name", "contact_im", "notes"] as const) {
    if (body[f] !== undefined) patch[f] = asStr(body[f]);
  }
  if (body.status !== undefined) {
    const status = asStr(body.status);
    if (!(ADVERTISER_STATUSES as readonly string[]).includes(status)) {
      return fail("VALIDATION", "status 须为 draft/active/suspended", 400);
    }
    patch.status = status;
  }
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_at = nowIso();
  await db
    .prepare(`UPDATE advertisers SET ${Object.keys(patch).map((k) => `${k} = ?`).join(", ")} WHERE id = ?`)
    .bind(...Object.values(patch), id)
    .run();
  // 改名一次生效：同步改写名下全部素材的 advertiser 展示文本——已关联的
  // （advertiser_id 指向本行）与旧文本同名但未关联的（回填前遗留）都改。
  let renamedCreatives = 0;
  if (newName !== null) {
    const r1 = await db
      .prepare("UPDATE ad_creatives SET advertiser = ? WHERE advertiser_id = ?")
      .bind(newName, id)
      .run();
    const r2 = await db
      .prepare("UPDATE ad_creatives SET advertiser = ? WHERE advertiser_id IS NULL AND advertiser = ?")
      .bind(newName, String(before.name))
      .run();
    renamedCreatives = (r1.meta?.changes ?? 0) + (r2.meta?.changes ?? 0);
  }
  // 停用联动统计：改为 suspended 时名下多少已审核素材立即停止投放。
  let suspendedCreatives = 0;
  if (patch.status === "suspended") {
    const row = await db
      .prepare("SELECT COUNT(*) AS n FROM ad_creatives WHERE advertiser_id = ? AND status = 'approved'")
      .bind(id)
      .first<{ n: number }>();
    suspendedCreatives = row?.n ?? 0;
  }
  const after = await getAdvertiserAdmin(db, id);
  await audit(
    db,
    user,
    "advertiser.update",
    "advertisers",
    id,
    before,
    { ...after, renamed_creative_count: renamedCreatives, suspended_creative_count: suspendedCreatives },
    req,
  );
  return ok({ ...after, renamed_creative_count: renamedCreatives, suspended_creative_count: suspendedCreatives });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db.prepare("SELECT * FROM advertisers WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "广告主不存在", 404);
  // 删除守卫：已关联素材，或旧文本同名未关联素材存在时均拒绝。
  const linked = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM ad_creatives
        WHERE advertiser_id = ? OR (advertiser_id IS NULL AND advertiser = ?)`,
    )
    .bind(id, String(before.name))
    .first<{ n: number }>();
  if ((linked?.n ?? 0) > 0) {
    return fail(
      "CONFLICT",
      `该广告主名下仍有 ${linked?.n} 个素材，须先转移或删除这些素材`,
      409,
    );
  }
  await db.prepare("DELETE FROM advertisers WHERE id = ?").bind(id).run();
  await audit(db, user, "advertiser.delete", "advertisers", id, before, null, _req);
  return ok({ id, deleted: true });
}
