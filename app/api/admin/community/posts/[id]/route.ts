/**
 * PATCH /api/admin/community/posts/[id] — 后台编辑帖子标题/正文/语言
 * （F 组 2026-11-26，C 组缺口：此前后台只能审核/置顶，不能改标题正文）。
 * { title?, body?, locale?, reason }：reason 必填（≥2 字，记审计并通知作者）；
 * title 2–120 字、body 1–10000 字（与发帖校验同口径）；locale 须为 9 语言之一。
 * 只改提供的字段；已软删除的帖子 getPostById 查不到，返回 404。
 * 屏蔽词不在此校验（管理员主动编辑属有意修改行为）；编辑后记审计、
 * 通知作者、revalidateHome（帖子可能在首页置顶区）。
 */
import { guard, ok, fail, parseBody, asStr, audit, nowIso, revalidateHome } from "../../../_lib";
import { getPostById } from "@/lib/community";
import { notifyUserTemplated } from "@/lib/notify";
import { LOCALES } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard("communities", "write");
  if ("res" in g) return g.res;
  const { id } = await params;
  const post = await getPostById(g.db, id);
  if (!post) return fail("NOT_FOUND", "帖子不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const reason = asStr(body.reason).trim();
  if (reason.length < 2) return fail("VALIDATION", "编辑帖子须填写原因（至少 2 字，记审计并通知作者）", 400);
  const title = body.title === undefined ? undefined : asStr(body.title).trim();
  if (title !== undefined && (title.length < 2 || title.length > 120)) {
    return fail("VALIDATION", "标题须为 2–120 字", 400);
  }
  const text = body.body === undefined ? undefined : asStr(body.body).trim();
  if (text !== undefined && (text.length < 1 || text.length > 10000)) {
    return fail("VALIDATION", "正文不能为空且不超过 10000 字", 400);
  }
  const locale = body.locale === undefined ? undefined : asStr(body.locale);
  if (locale !== undefined && !(LOCALES as readonly string[]).includes(locale)) {
    return fail("VALIDATION", "locale 须为支持的语言", 400);
  }
  if (title === undefined && text === undefined && locale === undefined) {
    return fail("VALIDATION", "无可更新字段", 400);
  }
  const before = { title: post.title, body: post.body, locale: post.locale };
  const sets: string[] = ["updated_at = ?"];
  const args: unknown[] = [nowIso()];
  if (title !== undefined) { sets.push("title = ?"); args.push(title); }
  if (text !== undefined) { sets.push("body = ?"); args.push(text); }
  if (locale !== undefined) { sets.push("locale = ?"); args.push(locale); }
  args.push(id);
  await g.db
    .prepare(`UPDATE community_posts SET ${sets.join(", ")} WHERE id = ?`)
    .bind(...args)
    .run();
  const after = {
    title: title ?? post.title,
    body: text ?? post.body,
    locale: locale ?? post.locale,
  };
  await audit(g.db, g.user, "community.post.edit", "community_post", id, before, { ...after, reason }, req);
  // F2 G7：编辑通知按用户语言生成。
  await notifyUserTemplated(
    g.db,
    post.authorUserId,
    "moderation",
    "moderation_edited",
    { postTitle: post.title, reason },
    `/zh-CN/community/${id}`,
  );
  revalidateHome();
  return ok({ post: await getPostById(g.db, id) });
}
