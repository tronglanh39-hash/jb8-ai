import { guard, ok, fail, parseBody, asStr, nowIso, audit } from '../_lib';

export const dynamic = "force-dynamic";

/** GET /api/admin/settings — 全部 system_settings（键值表）。 */
export async function GET() {
  const g = await guard("settings");
  if ("res" in g) return g.res;
  const { results } = await g.db.prepare("SELECT key, value, updated_at FROM system_settings ORDER BY key").all<Record<string, unknown>>();
  return ok({ items: results });
}

/** PUT /api/admin/settings — 批量写 system_settings：{settings: {key: value}}。 */
export async function PUT(req: Request) {
  const g = await guard("settings");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const settings = (body.settings ?? {}) as Record<string, unknown>;
  const singleKey = asStr(body.key);
  const entries: Array<[string, string]> = [];
  if (singleKey) entries.push([singleKey, asStr(body.value)]);
  for (const [k, v] of Object.entries(settings)) {
    if (typeof k === "string" && k.trim() && typeof v === "string") entries.push([k.trim(), v]);
  }
  if (entries.length === 0) return fail("VALIDATION", "没有可保存的配置项", 400);
  if (entries.some(([k]) => !/^[a-z0-9_]+$/.test(k))) return fail("VALIDATION", "配置键须为小写字母、数字或下划线", 400);
  const { db, user } = g;
  const before: Record<string, string> = {};
  for (const [k] of entries) {
    const row = await db.prepare("SELECT value FROM system_settings WHERE key = ?").bind(k).first<{ value: string }>();
    before[k] = row?.value ?? "";
  }
  for (const [k, v] of entries) {
    await db.prepare("INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
      .bind(k, v, nowIso()).run();
  }
  await audit(db, user, "settings.update", "system_settings", entries.map(([k]) => k).join(","), before, Object.fromEntries(entries), req);
  const { results } = await db.prepare("SELECT key, value, updated_at FROM system_settings ORDER BY key").all<Record<string, unknown>>();
  return ok({ items: results });
}
