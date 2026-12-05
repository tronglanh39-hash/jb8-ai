/**
 * POST /api/admin/notifications — 手动发送站内通知（F2 G7 + N09）。
 * body: {scope:'user'|'broadcast', user_id?|user_email?, titles?, bodies?,
 *        title?, body?, link?, reason}
 * - 指定用户：按 user_id 或 user_email 定位（不存在 → 404）。
 * - 全站广播：发给全部活跃用户（status != 'disabled'，去重）。
 * - 文案：优先 titles/bodies（9 语言映射），也可只传 zh-CN + en；
 *   缺失的语言按用户语言回退英文并标注（lib/notify.ts localizeNotifText）。
 * - reason 必填（≥2 字），发送记审计 notification.send（含范围/人数/原因）。
 * 历史中文通知保持原样；本接口只产生新通知。
 */
import { guard, ok, fail, parseBody, asStr, audit, newId } from "../../_lib";
import { cleanLocaleMap, insertNotification, localizeNotifText } from "@/lib/notify";
import { isLocale } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const g = await guard("communities", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const scope = asStr(body.scope) || "user";
  if (scope !== "user" && scope !== "broadcast") return fail("VALIDATION", "scope 须为 user 或 broadcast", 400);
  const reason = asStr(body.reason);
  if (reason.length < 2) return fail("VALIDATION", "手动发送须填写原因（不少于 2 字）", 400);
  const titles = cleanLocaleMap(body.titles);
  const bodies = cleanLocaleMap(body.bodies);
  // 兼容只传 title/body（视为 zh-CN 文案）。
  if (asStr(body.title) && !titles["zh-CN"]) titles["zh-CN"] = asStr(body.title);
  if (asStr(body.body) && !bodies["zh-CN"]) bodies["zh-CN"] = asStr(body.body);
  if (!titles["zh-CN"] && !titles.en) return fail("VALIDATION", "请填写中文或英文标题", 400);
  if (!bodies["zh-CN"] && !bodies.en) return fail("VALIDATION", "请填写中文或英文正文", 400);
  const link = asStr(body.link);

  let recipients: { id: string; locale: string }[] = [];
  if (scope === "user") {
    const userId = asStr(body.user_id);
    const userEmail = asStr(body.user_email);
    if (!userId && !userEmail) return fail("VALIDATION", "请填写收件用户 ID 或邮箱", 400);
    let row: { id: string; locale: string | null } | null = null;
    try {
      row = userId
        ? await g.db.prepare("SELECT id, locale FROM users WHERE id = ?").bind(userId).first<{ id: string; locale: string | null }>()
        : await g.db.prepare("SELECT id, locale FROM users WHERE email = ?").bind(userEmail).first<{ id: string; locale: string | null }>();
    } catch {
      // 旧库无 locale 列：回退无列查询。
      const plain = userId
        ? await g.db.prepare("SELECT id FROM users WHERE id = ?").bind(userId).first<{ id: string }>()
        : await g.db.prepare("SELECT id FROM users WHERE email = ?").bind(userEmail).first<{ id: string }>();
      row = plain ? { id: plain.id, locale: null } : null;
    }
    if (!row) return fail("NOT_FOUND", "收件用户不存在", 404);
    recipients = [{ id: row.id, locale: row.locale && isLocale(row.locale) ? row.locale : "zh-CN" }];
  } else {
    let rows: { id: string; locale: string | null }[] = [];
    try {
      const r = await g.db
        .prepare("SELECT id, locale FROM users WHERE status IS NULL OR status != 'disabled' ORDER BY created_at")
        .all<{ id: string; locale: string | null }>();
      rows = r.results ?? [];
    } catch {
      const r = await g.db
        .prepare("SELECT id FROM users WHERE status IS NULL OR status != 'disabled' ORDER BY created_at")
        .all<{ id: string }>();
      rows = (r.results ?? []).map((u) => ({ ...u, locale: null }));
    }
    recipients = rows.map((u) => ({ id: u.id, locale: u.locale && isLocale(u.locale) ? u.locale : "zh-CN" }));
  }
  if (recipients.length === 0) return fail("NOT_FOUND", "没有可发送的收件人", 404);

  let sent = 0;
  let fallback = 0;
  for (const u of recipients) {
    const loc = localizeNotifText(titles, bodies, u.locale);
    if (!loc) continue;
    if (loc.fallback) fallback += 1;
    await insertNotification(g.db, {
      userId: u.id,
      type: "system",
      title: loc.title,
      body: loc.body,
      link,
      locale: loc.locale,
    });
    sent += 1;
  }
  await audit(g.db, g.user, "notification.send", "notifications", newId("notif-send"), null, { scope, recipients: recipients.length, sent, fallback, reason, link: link || undefined }, req);
  return ok({ scope, sent, fallback, total: recipients.length }, 201);
}
