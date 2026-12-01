/**
 * GET /api/admin/deletion-requests — 注销申请列表（F2 N16）。
 * ?status=pending|approved|rejected（默认 pending）。任意管理员可查。
 * 申请由用户在用户中心提交（POST /api/auth/email/delete-request →
 * lib/user-auth.ts requestAccountDeletion）：写审计 + 写本表
 * account_deletion_requests（migration-032；旧库无表时本接口返回 500
 * 并提示迁移未应用，不伪装成“没有申请”）。
 */
import { guard, ok, fail, pageParams, pageResult, asStr } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard();
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const status = asStr(sp.get("status")) || "pending";
  if (!["pending", "approved", "rejected"].includes(status)) {
    return fail("VALIDATION", "status 须为 pending / approved / rejected", 400);
  }
  try {
    const totalRow = await g.db
      .prepare("SELECT COUNT(*) AS n FROM account_deletion_requests WHERE status = ?")
      .bind(status)
      .first<{ n: number }>();
    const { results } = await g.db
      .prepare(
        `SELECT r.id, r.user_id, r.email, r.reason, r.status, r.created_at,
                r.processed_at, r.processed_by, r.processed_by_email, r.note,
                u.display_name, u.status AS user_status
           FROM account_deletion_requests r
           LEFT JOIN users u ON u.id = r.user_id
          WHERE r.status = ? ORDER BY r.created_at DESC LIMIT ? OFFSET ?`,
      )
      .bind(status, limit, offset)
      .all<Record<string, unknown>>();
    return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return fail("DB_ERROR", `注销申请读取失败（可能未应用 migration-032）：${msg}`, 500);
  }
}
