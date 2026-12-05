/**
 * POST /api/admin/community/levels/adjust {user_id, level|null, reason}
 * - level 为数字：手动升/降级（降级失特权，含免审），置 manual_lock=1，记审计并通知；
 * - level 为 null：解除手动锁定，恢复按累计积分自动升级。
 */
import { guard, ok, fail, parseBody, asStr, asInt, audit, nowIso } from "../../../_lib";
import { getUserLevel } from "@/lib/user-points";
import { notifyUserTemplated } from "@/lib/notify";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const g = await guard("communities", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const userId = asStr(body.user_id);
  const reason = asStr(body.reason);
  if (!userId) return fail("VALIDATION", "请填写用户 ID", 400);
  if (!reason) return fail("VALIDATION", "手动升降级须填写原因", 400);
  const target = await g.db.prepare("SELECT id FROM users WHERE id = ?").bind(userId).first();
  if (!target) return fail("NOT_FOUND", "用户不存在", 404);
  const before = await getUserLevel(g.db, userId);
  if (body.level === null || body.level === undefined) {
    await g.db.prepare("UPDATE user_levels SET manual_lock = 0, updated_at = ? WHERE user_id = ?").bind(nowIso(), userId).run();
    const after = await getUserLevel(g.db, userId);
    // F2 G7：等级通知按用户语言生成。
    await notifyUserTemplated(g.db, userId, "level", "level_auto", { reason, level: after.level, name: after.name }, "/zh-CN/community/mine");
    await audit(g.db, g.user, "community.level.adjust_auto", "user_levels", userId, before, after, req);
    return ok({ level: after.level, manualLock: false, auto: true });
  }
  const level = asInt(body.level, 0);
  if (level < 1 || level > 10) return fail("VALIDATION", "level 须为 1–10", 400);
  await g.db.prepare("INSERT OR IGNORE INTO user_levels (user_id, level, manual_lock) VALUES (?, 1, 0)").bind(userId).run();
  await g.db.prepare("UPDATE user_levels SET level = ?, manual_lock = 1, updated_at = ? WHERE user_id = ?").bind(level, nowIso(), userId).run();
  const demoted = level < before.level;
  await notifyUserTemplated(
    g.db, userId, "level", "level_manual",
    {
      reason, level, demoted: demoted ? "1" : "0",
      title_zh: demoted ? `你的等级已降至 V${level}` : `你的等级已调整为 V${level}`,
      title_en: demoted ? `Your level has been lowered to V${level}` : `Your level has been set to V${level}`,
    },
    "/zh-CN/community/mine",
  );
  await audit(g.db, g.user, "community.level.adjust", "user_levels", userId, before, { level, manualLock: true, reason }, req);
  return ok({ level, manualLock: true, demoted });
}
