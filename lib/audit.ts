/** JB8.ai — 操作审计日志：所有后台写操作都写一行，不可由普通管理员删除。 */
import { getDb, newId, type D1Like } from "./d1";

export async function writeAudit(
  db: D1Like,
  actor: { id?: string; email: string },
  action: string,
  entity: string,
  entityId: string,
  before: unknown,
  after: unknown,
  ip = "",
): Promise<void> {
  await db
    .prepare(
      "INSERT INTO audit_logs (id, actor_id, actor_email, action, entity, entity_id, before_json, after_json, ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(
      newId("audit"),
      actor.id ?? "",
      actor.email,
      action,
      entity,
      entityId,
      JSON.stringify(before ?? null),
      JSON.stringify(after ?? null),
      ip,
    )
    .run();
}

export async function readAudit(db: D1Like, limit = 100, offset = 0) {
  const { results } = await db
    .prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ? OFFSET ?")
    .bind(limit, offset)
    .all<Record<string, unknown>>();
  return results;
}

export function dbOrNull() {
  return getDb();
}
