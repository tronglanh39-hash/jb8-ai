import { guard, ok, fail, parseBody, audit } from "../../_lib";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/admin/affiliate-events/[id] — Affiliate 事件结算状态人工流转
 *（2026-11-25 质量审计新增，自由裁量权改正）。
 *
 * 背景：此前 Affiliate 只有回传写入（pending/confirmed）与只读列表，
 * 页面上有“已结算”筛选与结算汇总，却没有任何接口或按钮能把事件改为
 * confirmed/settled/rejected——结算流程是断的，钱算不出去。
 * 本接口补上这一步，让“回传 → 确认 → 结算”真正走完：
 *
 * - 仅 register/conversion 事件可改为 confirmed/settled（点击本身不产生佣金，
 *   点击事件只允许 rejected）。
 * - 流转：pending → confirmed/settled/rejected；confirmed → settled/rejected；
 *   settled/rejected 为终态，不可再改。
 * - 必须填原因（reason），记审计日志；金额以合作方回传为准，本接口不改金额，
 *   绝不凭空改佣金。
 */
const NEXT: Record<string, string[]> = {
  pending: ["confirmed", "settled", "rejected"],
  confirmed: ["settled", "rejected"],
  settled: [],
  rejected: [],
};

const ACTION: Record<string, string> = {
  confirmed: "affiliate_event.confirm",
  settled: "affiliate_event.settle",
  rejected: "affiliate_event.reject",
};

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await guard("affiliate", "write");
  if ("res" in g) return g.res;
  const { db, user } = g;
  const { id } = await ctx.params;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const status = typeof body.status === "string" ? body.status.trim() : "";
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!["confirmed", "settled", "rejected"].includes(status)) {
    return fail("VALIDATION", "status 须为 confirmed、settled 或 rejected", 400);
  }
  if (!reason) return fail("VALIDATION", "结算状态变更必须填原因（记审计日志）", 400);
  if (reason.length > 500) return fail("VALIDATION", "原因不超过 500 字", 400);

  const event = await db
    .prepare("SELECT id, click_id, platform_slug, event_type, amount, currency, status FROM affiliate_events WHERE id = ?")
    .bind(id)
    .first<{ id: string; click_id: string; platform_slug: string; event_type: string; amount: string; currency: string; status: string }>();
  if (!event) return fail("NOT_FOUND", "Affiliate 事件不存在", 404);

  const allowed = NEXT[event.status] ?? [];
  if (!allowed.includes(status)) {
    return fail("VALIDATION", `状态 ${event.status} 不可流转为 ${status}`, 400);
  }
  if ((status === "confirmed" || status === "settled") && event.event_type === "click") {
    return fail("VALIDATION", "点击事件不产生佣金，不可确认或结算；只能拒绝", 400);
  }

  await db
    .prepare("UPDATE affiliate_events SET status = ? WHERE id = ?")
    .bind(status, id)
    .run();
  await audit(db, user, ACTION[status], "affiliate_events", id, { status: event.status }, { status, reason }, req);
  return ok({ ...event, status });
}
