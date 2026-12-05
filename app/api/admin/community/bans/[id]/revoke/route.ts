/** POST /api/admin/community/bans/[id]/revoke {kind:'user'|'ip'} — 解封（记审计；用户解封时通知）。 */
import { guard, ok, fail, parseBody, asStr, audit, nowIso } from "../../../../_lib";
import { notifyUserTemplated } from "@/lib/notify";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard("communities", "write");
  if ("res" in g) return g.res;
  const { id } = await params;
  const body = (await parseBody(req)) ?? {};
  const kind = asStr(body.kind) || "user";
  const table = kind === "ip" ? "ip_bans" : "user_bans";
  const row = await g.db.prepare(`SELECT * FROM ${table} WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!row) return fail("NOT_FOUND", "封禁记录不存在", 404);
  if (row.revoked_at) return fail("CONFLICT", "该封禁已解除", 409);
  await g.db.prepare(`UPDATE ${table} SET revoked_at = ?, revoked_by = ? WHERE id = ?`).bind(nowIso(), g.user.id, id).run();
  if (kind !== "ip" && row.user_id) {
    // F2 G7：解封通知按用户语言生成。
    await notifyUserTemplated(g.db, String(row.user_id), "unban", "unban", {});
  }
  await audit(g.db, g.user, `community.${kind}_ban.revoke`, kind === "ip" ? "ip_ban" : "user_ban", id, row, { revoked: true }, req);
  return ok({ revoked: true });
}
