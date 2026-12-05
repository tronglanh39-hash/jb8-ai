import { guard, ok, fail, parseBody, asStr, asInt, asBool, isHttpUrl, audit, newId, nowIso, revalidateHome} from "../_lib";
import { LOCALES } from "../texts/route";

export const dynamic = "force-dynamic";

const DEVICES = ["pc", "h5", "all"] as const;
const AUTH_STATES = ["all", "guest", "authed"] as const;

function parseLabels(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if ((LOCALES as readonly string[]).includes(k) && typeof v === "string" && v.trim()) out[k] = v.trim();
  }
  return out;
}

function rowToItem(r: Record<string, unknown>) {
  let labels: Record<string, string> = {};
  try {
    labels = JSON.parse(String(r.labels ?? "{}")) as Record<string, string>;
  } catch {
    labels = {};
  }
  return { id: r.id, labels, href: r.href, sort_order: r.sort_order, visible: r.visible, devices: r.devices, auth_state: r.auth_state, updated_at: r.updated_at };
}

/** GET /api/admin/nav — 导航项列表（按 sort_order）。 */
export async function GET() {
  const g = await guard("settings");
  if ("res" in g) return g.res;
  const { results } = await g.db
    .prepare("SELECT id, labels, href, sort_order, visible, devices, auth_state, updated_at FROM nav_items ORDER BY sort_order, id")
    .all<Record<string, unknown>>();
  return ok({ items: results.map(rowToItem) });
}

/** POST /api/admin/nav — 新增导航项。 */
export async function POST(req: Request) {
  const g = await guard("settings", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const labels = parseLabels(body.labels);
  if (!labels || Object.keys(labels).length === 0) return fail("VALIDATION", "至少填写一种语言的导航名称", 400);
  if (!labels["zh-CN"] && !labels.en) return fail("VALIDATION", "导航名称至少填写简体中文或英文", 400);
  const href = asStr(body.href);
  if (!href || !(href.startsWith("/") || isHttpUrl(href))) return fail("VALIDATION", "链接须以 / 开头或为 http(s) URL", 400);
  const devices = asStr(body.devices) || "all";
  const authState = asStr(body.auth_state) || "all";
  if (!(DEVICES as readonly string[]).includes(devices)) return fail("VALIDATION", "设备须为 pc / h5 / all", 400);
  if (!(AUTH_STATES as readonly string[]).includes(authState)) return fail("VALIDATION", "登录状态须为 all / guest / authed", 400);
  const id = asStr(body.id);
  if (id && !/^[a-z0-9][a-z0-9_-]*$/.test(id)) return fail("VALIDATION", "导航 ID 须为小写字母、数字、连字符或下划线", 400);
  const { db, user } = g;
  const finalId = id || newId("nav");
  const exists = await db.prepare("SELECT id FROM nav_items WHERE id = ?").bind(finalId).first();
  if (exists) return fail("CONFLICT", `导航项已存在：${finalId}`, 409);
  const maxRow = await db.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM nav_items").first<{ m: number }>();
  const sortOrder = body.sort_order !== undefined ? asInt(body.sort_order, 0) : (maxRow?.m ?? -1) + 1;
  await db
    .prepare("INSERT INTO nav_items (id, labels, href, sort_order, visible, devices, auth_state, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(finalId, JSON.stringify(labels), href, sortOrder, asBool(body.visible, true) ? 1 : 0, devices, authState, nowIso())
    .run();
  const item = { id: finalId, labels, href, sort_order: sortOrder, visible: asBool(body.visible, true) ? 1 : 0, devices, auth_state: authState };
  await audit(db, user, "nav.create", "nav_items", finalId, null, item, req);
  revalidateHome();
  return ok(item, 201);
}
