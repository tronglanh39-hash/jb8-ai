import { guard, ok, fail, parseBody, asStr, asInt, asBool, isHttpUrl, audit, nowIso, revalidateHome} from "../../_lib";
import { LOCALES } from "../../texts/route";

export const dynamic = "force-dynamic";

const DEVICES = ["pc", "h5", "all"] as const;
const AUTH_STATES = ["all", "guest", "authed"] as const;
const CORE_IDS = new Set(["home", "community", "apps"]);

function rowToItem(r: Record<string, unknown>) {
  let labels: Record<string, string> = {};
  try {
    labels = JSON.parse(String(r.labels ?? "{}")) as Record<string, string>;
  } catch {
    labels = {};
  }
  return { id: r.id, labels, href: r.href, sort_order: r.sort_order, visible: r.visible, devices: r.devices, auth_state: r.auth_state, updated_at: r.updated_at };
}

/** GET /api/admin/nav/[id] — 单项。 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("settings");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const row = await g.db.prepare("SELECT id, labels, href, sort_order, visible, devices, auth_state, updated_at FROM nav_items WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!row) return fail("NOT_FOUND", "导航项不存在", 404);
  return ok(rowToItem(row));
}

/** PATCH /api/admin/nav/[id] — 改名（九语言）、改链接、排序、显示/隐藏、设备/登录状态。 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("settings", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  const { db, user } = g;
  const beforeRow = await db.prepare("SELECT id, labels, href, sort_order, visible, devices, auth_state, updated_at FROM nav_items WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!beforeRow) return fail("NOT_FOUND", "导航项不存在", 404);
  const before = rowToItem(beforeRow);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const patch: Record<string, unknown> = {};
  if (body.labels !== undefined) {
    if (!body.labels || typeof body.labels !== "object" || Array.isArray(body.labels)) return fail("VALIDATION", "labels 须为对象", 400);
    const labels: Record<string, string> = { ...before.labels };
    for (const [k, v] of Object.entries(body.labels as Record<string, unknown>)) {
      if (!(LOCALES as readonly string[]).includes(k)) return fail("VALIDATION", `不支持的语言：${k}`, 400);
      if (typeof v !== "string") return fail("VALIDATION", "导航名称须为字符串", 400);
      if (v.trim()) labels[k] = v.trim();
      else delete labels[k];
    }
    if (!labels["zh-CN"] && !labels.en) return fail("VALIDATION", "导航名称至少保留简体中文或英文", 400);
    patch.labels = JSON.stringify(labels);
  }
  if (body.href !== undefined) {
    const href = asStr(body.href);
    if (!href || !(href.startsWith("/") || isHttpUrl(href))) return fail("VALIDATION", "链接须以 / 开头或为 http(s) URL", 400);
    patch.href = href;
  }
  if (body.sort_order !== undefined) patch.sort_order = asInt(body.sort_order, Number(before.sort_order));
  if (body.visible !== undefined) patch.visible = asBool(body.visible) ? 1 : 0;
  if (body.devices !== undefined) {
    if (!(DEVICES as readonly string[]).includes(asStr(body.devices))) return fail("VALIDATION", "设备须为 pc / h5 / all", 400);
    patch.devices = asStr(body.devices);
  }
  if (body.auth_state !== undefined) {
    if (!(AUTH_STATES as readonly string[]).includes(asStr(body.auth_state))) return fail("VALIDATION", "登录状态须为 all / guest / authed", 400);
    patch.auth_state = asStr(body.auth_state);
  }
  if (Object.keys(patch).length === 0) return fail("VALIDATION", "没有可更新的字段", 400);
  patch.updated_at = nowIso();
  const sets = Object.keys(patch).map((k) => `${k} = ?`).join(", ");
  await db.prepare(`UPDATE nav_items SET ${sets} WHERE id = ?`).bind(...Object.values(patch), id).run();
  const afterRow = await db.prepare("SELECT id, labels, href, sort_order, visible, devices, auth_state, updated_at FROM nav_items WHERE id = ?").bind(id).first<Record<string, unknown>>();
  const after = afterRow ? rowToItem(afterRow) : null;
  await audit(db, user, "nav.update", "nav_items", id, before, after, req);
  revalidateHome();
  return ok(after);
}

/** DELETE /api/admin/nav/[id] — 删除非核心导航项（记审计）。 */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("settings", "write");
  if ("res" in g) return g.res;
  const { id } = await ctx.params;
  if (CORE_IDS.has(id)) return fail("VALIDATION", "首页 / 趣社区 / Web3 App 为核心导航项，不可删除，只能隐藏或改名", 400);
  const { db, user } = g;
  const row = await db.prepare("SELECT id, labels, href, sort_order, visible, devices, auth_state, updated_at FROM nav_items WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!row) return fail("NOT_FOUND", "导航项不存在", 404);
  const before = rowToItem(row);
  await db.prepare("DELETE FROM nav_items WHERE id = ?").bind(id).run();
  await audit(db, user, "nav.delete", "nav_items", id, before, null, _req);
  revalidateHome();
  return ok({ deleted: true });
}
