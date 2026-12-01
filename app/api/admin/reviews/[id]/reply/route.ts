import { guard, ok, fail, parseBody, asStr, audit, newId, nowIso } from "../../../_lib";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/reviews/[id]/reply — 管理员回复一条平台评价（F2）。
 * 回复写入 platform_review_replies（is_admin=1），随评价列表在前台展示；记审计。
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  const { id } = await params;
  const review = await g.db
    .prepare("SELECT id, platform_slug FROM platform_reviews WHERE id = ?")
    .bind(id)
    .first<{ id: string; platform_slug: string }>();
  if (!review) return fail("NOT_FOUND", "评价不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const text = asStr(body.body);
  if (text.length < 1 || text.length > 2000) {
    return fail("VALIDATION", "回复内容须为 1–2000 个字符", 400);
  }
  const replyId = newId("prrep");
  const now = nowIso();
  await g.db
    .prepare(
      "INSERT INTO platform_review_replies (id, review_id, author_label, body, is_admin, created_at) VALUES (?, ?, ?, ?, 1, ?)",
    )
    .bind(replyId, id, g.user.display_name || "JB8.ai 官方", text, now)
    .run();
  await audit(
    g.db,
    g.user,
    "platform_review.reply",
    "platform_review_replies",
    replyId,
    null,
    { review_id: id, platform_slug: review.platform_slug, body: text },
    req,
  );
  return ok({ id: replyId, review_id: id, body: text, created_at: now }, 201);
}
