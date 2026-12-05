/**
 * POST /api/admin/deletion-requests/[id]/resolve — 处理注销申请（F2 N16）。
 * body: {action:'approve'|'reject', note?}
 * 仅超级管理员（与用户写操作一致，见 lib/role-permissions.ts）。
 * - approve：用户 status='disabled'（账号停用，不物理删号，保留审计与
 *   内容归属）+ 吊销全部登录会话 + 按用户语言发通过通知 + 记审计
 *   user.delete_request.approve。
 * - reject：状态改为 rejected + 按用户语言发未通过通知 + 记审计
 *   user.delete_request.reject。
 * 已处理过的申请返回 409。处理人/时间/备注写回申请表。
 */
import { guardSuperAdmin, ok, fail, parseBody, asStr, audit, nowIso } from "../../../_lib";
import { revokeAllUserSessions } from "@/lib/user-auth";
import { notifyUserTemplated } from "@/lib/notify";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guardSuperAdmin();
  if ("res" in g) return g.res;
  const { id } = await params;
  const body = (await parseBody(req)) ?? {};
  const action = asStr(body.action);
  if (action !== "approve" && action !== "reject") {
    return fail("VALIDATION", "action 须为 approve 或 reject", 400);
  }
  const note = asStr(body.note).slice(0, 500);
  const row = await g.db
    .prepare("SELECT * FROM account_deletion_requests WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  if (!row) return fail("NOT_FOUND", "注销申请不存在", 404);
  if (row.status !== "pending") return fail("CONFLICT", `该申请已处理（${row.status}），不可重复处理`, 409);

  const now = nowIso();
  const status = action === "approve" ? "approved" : "rejected";
  await g.db
    .prepare(
      "UPDATE account_deletion_requests SET status = ?, processed_at = ?, processed_by = ?, processed_by_email = ?, note = ? WHERE id = ?",
    )
    .bind(status, now, g.user.id, g.user.email ?? "", note, id)
    .run();

  const userId = String(row.user_id ?? "");
  if (action === "approve" && userId) {
    await g.db.prepare("UPDATE users SET status = 'disabled' WHERE id = ?").bind(userId).run();
    await revokeAllUserSessions(g.db, userId);
  }
  if (userId) {
    await notifyUserTemplated(g.db, userId, "system", action === "approve" ? "deletion_approved" : "deletion_rejected", {
      note_zh: note ? `原因：${note}。` : "",
      note_en: note ? `Reason: ${note}.` : "",
    });
  }
  await audit(
    g.db, g.user,
    action === "approve" ? "user.delete_request.approve" : "user.delete_request.reject",
    "account_deletion_request", id,
    row, { status, note, processed_at: now, processed_by: g.user.id },
    req,
  );
  return ok({ id, status });
}
