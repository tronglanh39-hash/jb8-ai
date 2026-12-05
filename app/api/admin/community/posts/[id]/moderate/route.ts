/**
 * POST /api/admin/community/posts/[id]/moderate {action, reason?}
 * action: approve | reject | hide | restore | delete | pin_home | unpin_home |
 *         pin_category | unpin_category | recommend | unrecommend |
 *         set_official | unset_official
 * - approve：待审 → 已发布，通过时补记发帖积分；
 * - reject / hide：下架并扣违规分、通知作者与原因；
 * - delete：软删除（须填原因、通知作者；此前 UI 无入口、服务端也不通知，
 *   F 组 2026-11-26 补齐）；
 * - recommend：置顶到首页 + 记推荐积分并通知作者；
 * - set_official / unset_official：设为/取消官方帖（official=1 的已发布帖在
 *   趣社区首页最上方展示；此前只能直连 D1 SQL 修改，见 F3）；
 * - delete：软删除。全部操作记审计日志。
 */
import { guard, ok, fail, parseBody, asStr, audit, nowIso, revalidateHome} from "../../../../_lib";
import { awardPoints, getPostById } from "@/lib/community";
import { getPointsConfig } from "@/lib/user-points";
import { notifyUserTemplated } from "@/lib/notify";

export const dynamic = "force-dynamic";

const ACTIONS = ["approve", "reject", "hide", "restore", "delete", "pin_home", "unpin_home", "pin_category", "unpin_category", "recommend", "unrecommend", "set_official", "unset_official"] as const;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard("communities", "write");
  if ("res" in g) return g.res;
  const { id } = await params;
  const post = await getPostById(g.db, id);
  if (!post) return fail("NOT_FOUND", "帖子不存在", 404);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const action = asStr(body.action);
  if (!(ACTIONS as readonly string[]).includes(action)) return fail("VALIDATION", "action 非法", 400);
  const reason = asStr(body.reason);
  if ((action === "reject" || action === "hide" || action === "delete") && !reason) {
    return fail("VALIDATION", "下架/删除须填写原因（将通知作者）", 400);
  }
  const cfg = await getPointsConfig(g.db);
  const before = { status: post.status, pinnedHome: post.pinnedHome, pinnedCategory: post.pinnedCategory, official: post.official };
  let after: Record<string, unknown> = { ...before };
  let pointsDelta = 0;
  switch (action) {
    case "approve": {
      await g.db.prepare("UPDATE community_posts SET status = 'published', updated_at = ? WHERE id = ?").bind(nowIso(), id).run();
      after = { ...before, status: "published" };
      const r = await awardPoints(g.db, post.authorUserId, cfg.postPoints, "发帖（审核通过）", "post", id);
      pointsDelta = r.awarded;
      // F2 G7：审核通知按用户语言生成。
      await notifyUserTemplated(g.db, post.authorUserId, "moderation", "moderation_approved", { postTitle: post.title }, `/zh-CN/community/${id}`);
      break;
    }
    case "reject":
    case "hide": {
      const status = action === "reject" ? "rejected" : "hidden";
      await g.db.prepare("UPDATE community_posts SET status = ?, updated_at = ? WHERE id = ?").bind(status, nowIso(), id).run();
      after = { ...before, status };
      const r = await awardPoints(g.db, post.authorUserId, -cfg.violationPenalty, `违规下架：${reason}`, "violation", id);
      pointsDelta = r.awarded;
      await notifyUserTemplated(g.db, post.authorUserId, "moderation", "moderation_hidden", { postTitle: post.title, reason, penalty: cfg.violationPenalty }, "/zh-CN/community/mine?type=posts");
      break;
    }
    case "restore": {
      await g.db.prepare("UPDATE community_posts SET status = 'published', updated_at = ? WHERE id = ?").bind(nowIso(), id).run();
      after = { ...before, status: "published" };
      break;
    }
    case "delete": {
      await g.db.prepare("UPDATE community_posts SET deleted_at = ?, updated_at = ? WHERE id = ?").bind(nowIso(), nowIso(), id).run();
      after = { ...before, deleted: true };
      await notifyUserTemplated(g.db, post.authorUserId, "moderation", "moderation_deleted", { postTitle: post.title, reason }, "/zh-CN/community/mine?type=posts");
      break;
    }
    case "pin_home":
    case "unpin_home": {
      const v = action === "pin_home" ? 1 : 0;
      await g.db.prepare("UPDATE community_posts SET pinned_home = ?, updated_at = ? WHERE id = ?").bind(v, nowIso(), id).run();
      after = { ...before, pinnedHome: v === 1 };
      break;
    }
    case "pin_category":
    case "unpin_category": {
      const v = action === "pin_category" ? 1 : 0;
      await g.db.prepare("UPDATE community_posts SET pinned_category = ?, updated_at = ? WHERE id = ?").bind(v, nowIso(), id).run();
      after = { ...before, pinnedCategory: v === 1 };
      break;
    }
    case "recommend":
    case "unrecommend": {
      const v = action === "recommend" ? 1 : 0;
      await g.db.prepare("UPDATE community_posts SET pinned_home = ?, updated_at = ? WHERE id = ?").bind(v, nowIso(), id).run();
      after = { ...before, pinnedHome: v === 1 };
      if (action === "recommend") {
        const r = await awardPoints(g.db, post.authorUserId, cfg.recommendedPoints, "帖子被推荐到首页", "recommended", id);
        pointsDelta = r.awarded;
        await notifyUserTemplated(g.db, post.authorUserId, "recommended", "recommended", { postTitle: post.title, points: r.awarded }, `/zh-CN/community/${id}`);
      }
      break;
    }
    case "set_official":
    case "unset_official": {
      const v = action === "set_official" ? 1 : 0;
      await g.db.prepare("UPDATE community_posts SET official = ?, updated_at = ? WHERE id = ?").bind(v, nowIso(), id).run();
      after = { ...before, official: v === 1 };
      break;
    }
  }
  await audit(g.db, g.user, `community.post.${action}`, "community_post", id, before, { ...after, reason }, req);
  revalidateHome();
  return ok({ post: await getPostById(g.db, id), pointsDelta });
}
