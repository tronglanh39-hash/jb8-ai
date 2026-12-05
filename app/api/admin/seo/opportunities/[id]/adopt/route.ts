/**
 * POST /api/admin/seo/opportunities/[id]/adopt — 采纳机会。
 * 生成 cms_article_topics 行（status='idea'），回填 topic_id，记审计。
 */
import { guard, ok, fail, audit } from "../../../../_lib";
import { adoptOpportunity } from "@/lib/seo/opportunities";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("seo", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const before = await db
    .prepare("SELECT id, title, status FROM seo_opportunities WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "机会不存在", 404);
  let topicId: string;
  try {
    topicId = await adoptOpportunity(db, id, user.id);
  } catch (e) {
    return fail("VALIDATION", e instanceof Error ? e.message : "采纳失败", 400);
  }
  await audit(db, user, "seo_opportunity.adopt", "seo_opportunities", id, before, { status: "adopted", topic_id: topicId }, _req);
  return ok({ id, topic_id: topicId, status: "adopted" });
}
