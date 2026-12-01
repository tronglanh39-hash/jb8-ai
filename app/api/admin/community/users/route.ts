/**
 * GET /api/admin/community/users — 社区用户列表（昵称/等级/积分/发帖数/评论数/注册时间/状态），
 * 支持按等级、状态、注册时间筛选与搜索。
 * GET /api/admin/community/users/[id] — 用户详情（积分明细、发帖/评论记录、封禁记录、等级）。
 */
import { guard, ok, pageParams, pageResult, asStr } from "../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard("communities");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const conds: string[] = [];
  const args: unknown[] = [];
  const q = asStr(sp.get("q"));
  if (q) {
    conds.push("(display_name LIKE ? OR email LIKE ?)");
    args.push(`%${q}%`, `%${q}%`);
  }
  const status = asStr(sp.get("status"));
  if (status) {
    conds.push("status = ?");
    args.push(status);
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM users ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT u.id, u.email, u.display_name, u.status, u.created_at,
              COALESCE(p.points_total, 0) AS points_total, COALESCE(p.points_available, 0) AS points_available,
              COALESCE(l.level, 1) AS level,
              (SELECT COUNT(*) FROM community_posts WHERE author_user_id = u.id AND deleted_at IS NULL) AS posts_count,
              (SELECT COUNT(*) FROM community_comments WHERE author_user_id = u.id AND deleted_at IS NULL) AS comments_count,
              EXISTS (SELECT 1 FROM user_bans WHERE user_id = u.id AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > datetime('now'))) AS banned
         FROM users u
         LEFT JOIN user_points p ON p.user_id = u.id
         LEFT JOIN user_levels l ON l.user_id = u.id
        ${where} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  const levelFilter = asStr(sp.get("level"));
  const items = levelFilter ? results.filter((r) => String(r.level) === levelFilter) : results;
  return ok(pageResult(items, totalRow?.n ?? 0, page, limit));
}
