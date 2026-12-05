/** GET /api/admin/community/users/[id] — 用户详情（积分明细、发帖/评论记录、封禁记录、等级变更）。 */
import { guard, ok, fail } from "../../../_lib";
import { getUserLevel } from "@/lib/user-points";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard("communities");
  if ("res" in g) return g.res;
  const { id } = await params;
  const user = await g.db
    .prepare("SELECT id, email, display_name, status, created_at FROM users WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  if (!user) return fail("NOT_FOUND", "用户不存在", 404);
  const level = await getUserLevel(g.db, id);
  const ledger = await g.db
    .prepare("SELECT * FROM points_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 20")
    .bind(id)
    .all<Record<string, unknown>>();
  const posts = await g.db
    .prepare("SELECT id, category, title, status, likes_count, comments_count, views_count, created_at FROM community_posts WHERE author_user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 20")
    .bind(id)
    .all<Record<string, unknown>>();
  const comments = await g.db
    .prepare("SELECT id, post_id, body, status, created_at FROM community_comments WHERE author_user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 20")
    .bind(id)
    .all<Record<string, unknown>>();
  const bans = await g.db
    .prepare("SELECT * FROM user_bans WHERE user_id = ? ORDER BY created_at DESC LIMIT 20")
    .bind(id)
    .all<Record<string, unknown>>();
  const checkins = await g.db
    .prepare("SELECT check_date, streak, points_awarded FROM checkins WHERE user_id = ? ORDER BY check_date DESC LIMIT 31")
    .bind(id)
    .all<Record<string, unknown>>();
  return ok({ user, level, ledger: ledger.results, posts: posts.results, comments: comments.results, bans: bans.results, checkins: checkins.results });
}
