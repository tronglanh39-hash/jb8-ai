/**
 * POST /api/admin/seo/opportunities/[id]/drop — 丢弃机会（body {reason} 必填）。
 */
import { guard, ok, fail, parseBody, asStr, audit } from "../../../../_lib";
import { dropOpportunity } from "@/lib/seo/opportunities";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("seo", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const reason = asStr(body.reason);
  if (!reason) return fail("VALIDATION", "丢弃须填写理由", 400);
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db
    .prepare("SELECT id, title, status FROM seo_opportunities WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "机会不存在", 404);
  try {
    await dropOpportunity(db, id, reason);
  } catch (e) {
    return fail("VALIDATION", e instanceof Error ? e.message : "丢弃失败", 400);
  }
  await audit(db, user, "seo_opportunity.drop", "seo_opportunities", id, before, { status: "dropped", reason }, req);
  return ok({ id, status: "dropped" });
}
