import { guard, ok, fail, parseBody, asStr, audit, newId, nowIso, type Guard } from "../../../_lib";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/reviews/[id]/reply — 管理员回复一条平台评价（F2）。
 * 回复写入 platform_review_replies（is_admin=1），随评价列表在前台展示；记审计。
 * PATCH — 修改该评价最新一条官方回复（E 组 2026-12-01：列表接口只返回
 * reply_count、不返回回复 id/正文，故以评价 id 定位最新一条 is_admin=1 的
 * 回复；表无 updated_at 列，只改 body）；DELETE — 删除最新一条官方回复。
 * 两者均仿照 POST 的校验（1–2000 字）与审计写法。
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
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

/** 取该评价最新一条官方回复（is_admin=1）；无则返回 null。 */
async function latestAdminReply(db: Guard["db"], reviewId: string) {
  return db
    .prepare(
      "SELECT id, body FROM platform_review_replies WHERE review_id = ? AND is_admin = 1 ORDER BY created_at DESC, rowid DESC LIMIT 1",
    )
    .bind(reviewId)
    .first<{ id: string; body: string }>();
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await params;
  const review = await g.db
    .prepare("SELECT id, platform_slug FROM platform_reviews WHERE id = ?")
    .bind(id)
    .first<{ id: string; platform_slug: string }>();
  if (!review) return fail("NOT_FOUND", "评价不存在", 404);
  const reply = await latestAdminReply(g.db, id);
  if (!reply) return fail("NOT_FOUND", "该评价暂无官方回复", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const text = asStr(body.body);
  if (text.length < 1 || text.length > 2000) {
    return fail("VALIDATION", "回复内容须为 1–2000 个字符", 400);
  }
  await g.db
    .prepare("UPDATE platform_review_replies SET body = ? WHERE id = ?")
    .bind(text, reply.id)
    .run();
  await audit(
    g.db,
    g.user,
    "platform_review.reply.update",
    "platform_review_replies",
    reply.id,
    { review_id: id, platform_slug: review.platform_slug, body: reply.body },
    { review_id: id, platform_slug: review.platform_slug, body: text },
    req,
  );
  return ok({ id: reply.id, review_id: id, body: text });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const { id } = await params;
  const review = await g.db
    .prepare("SELECT id, platform_slug FROM platform_reviews WHERE id = ?")
    .bind(id)
    .first<{ id: string; platform_slug: string }>();
  if (!review) return fail("NOT_FOUND", "评价不存在", 404);
  const reply = await latestAdminReply(g.db, id);
  if (!reply) return fail("NOT_FOUND", "该评价暂无官方回复", 404);
  await g.db.prepare("DELETE FROM platform_review_replies WHERE id = ?").bind(reply.id).run();
  await audit(
    g.db,
    g.user,
    "platform_review.reply.delete",
    "platform_review_replies",
    reply.id,
    { review_id: id, platform_slug: review.platform_slug, body: reply.body },
    null,
    req,
  );
  return ok({ id: reply.id, review_id: id, deleted: true });
}
