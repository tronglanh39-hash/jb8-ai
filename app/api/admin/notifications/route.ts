/**
 * GET /api/admin/notifications — 站内通知列表（F 组 2026-11-26：
 * 此前通知只有用户端铃铛可查，后台无入口，无法核查“已通知用户”是否真实送达）。
 * ?q（标题/正文/用户邮箱/昵称）、?type、?unread=1、分页。
 * F2 G7（2026-11-28）：手动发送入口在 POST /api/admin/notifications/send
 *（指定用户 + 全站广播，须填原因、记审计，文案按收件人语言生成）。
 * 权限 communities：通知的发送方均为社区管理动作（封禁/积分/等级/审核/举报）。
 */
import { guard, ok, pageParams, pageResult, asStr } from "../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard("communities");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const q = asStr(sp.get("q"));
  const type = asStr(sp.get("type"));
  const unreadOnly = sp.get("unread") === "1";
  const conds: string[] = [];
  const args: unknown[] = [];
  if (type) { conds.push("n.type = ?"); args.push(type); }
  if (unreadOnly) { conds.push("n.is_read = 0"); }
  if (q) {
    conds.push("(n.title LIKE ? OR n.body LIKE ? OR u.email LIKE ? OR u.display_name LIKE ?)");
    args.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db
    .prepare(`SELECT COUNT(*) AS n FROM notifications n LEFT JOIN users u ON u.id = n.user_id ${where}`)
    .bind(...args)
    .first<{ n: number }>();
  // F2 G7：notifications.locale 列（migration-032）不存在的旧库回退无列查询。
  let results: Record<string, unknown>[] = [];
  try {
    const r = await g.db
      .prepare(
        `SELECT n.id, n.user_id, n.type, n.title, n.body, n.link, n.locale, n.is_read, n.created_at,
              u.display_name AS user_name, u.email AS user_email
       FROM notifications n LEFT JOIN users u ON u.id = n.user_id
       ${where} ORDER BY n.created_at DESC LIMIT ? OFFSET ?`,
      )
      .bind(...args, limit, offset)
      .all<Record<string, unknown>>();
    results = r.results ?? [];
  } catch {
    const r = await g.db
      .prepare(
        `SELECT n.id, n.user_id, n.type, n.title, n.body, n.link, n.is_read, n.created_at,
              u.display_name AS user_name, u.email AS user_email
       FROM notifications n LEFT JOIN users u ON u.id = n.user_id
       ${where} ORDER BY n.created_at DESC LIMIT ? OFFSET ?`,
      )
      .bind(...args, limit, offset)
      .all<Record<string, unknown>>();
    results = (r.results ?? []).map((x) => ({ ...x, locale: "" }));
  }
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}
