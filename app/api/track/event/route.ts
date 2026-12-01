/**
 * POST /api/track/event — 前台互动事件上报（公开，无鉴权；P2-4）。
 * Body: { type: 'search' | 'filter' | 'reward_expand' | 'outbound_click',
 *         path, sessionId?, detail }
 * - path 必须以 / 开头、归一化（去 utm_* 参数、截断 500 字符），非法返回 400；
 * - detail 由 lib/traffic.ts sanitizeInteractionDetail 清洗后入库
 *   （搜索词截断 100 字符；筛选只收白名单键；外链只记 host；
 *   不存密码、Token、完整 Affiliate 链接参数），非法明细返回 400；
 * - DNT=1 时直接返回 { ok:true, counted:false, dnt:true } 不写库；
 * - 机器人 UA 不入库（counted:false，reason:"bot"）；
 * - 去重：同一 session 同一事件明细一天只计一次（见 lib/traffic.ts
 *   interactionDedupeKey）；同一 session 当日全部事件（含 PV）上限 500；
 * - 迁移 046 未应用时报 503（提示先应用迁移），不静默丢弃；
 * - 无 D1 时回落内存去重（recorded:"memory"），不 503、不假装失败。
 */
import { NextResponse } from "next/server";
import { apiFail } from "@/lib/api-errors";
import { getClientIp } from "@/lib/ads";
import { getDb, isMissingColumnError } from "@/lib/d1";
import {
  isBotUserAgent,
  isTrafficInteractionType,
  localeFromPath,
  normalizePath,
  parseUserAgent,
  recordTrafficInteractionEvent,
  sanitizeInteractionDetail,
  trafficVisitorHash,
  utcDay,
  type TrafficInteractionType,
} from "@/lib/traffic";

import { isStagingServer } from "@/lib/staging-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  // Staging 只读展示（Logo 替换轮 B 组）：不写生产 D1，直接返回未计入。
  if (isStagingServer()) {
    return NextResponse.json({ ok: true, counted: false, staging: true });
  }
  if (request.headers.get("dnt") === "1") {
    return NextResponse.json({ ok: true, counted: false, dnt: true });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiFail("INVALID_JSON", "请求体须为 JSON", 400);
  }
  const { type, path, sessionId, detail } = (body ?? {}) as {
    type?: unknown;
    path?: unknown;
    sessionId?: unknown;
    detail?: unknown;
  };
  if (!isTrafficInteractionType(type)) {
    return apiFail("INVALID_TYPE", "type 须为 search、filter、reward_expand 或 outbound_click", 400);
  }
  const eventType = type as TrafficInteractionType;
  const normalized = typeof path === "string" ? normalizePath(path) : null;
  if (normalized === null) {
    return apiFail("INVALID_PATH", "path 须以 / 开头", 400);
  }
  const eventDetail = sanitizeInteractionDetail(eventType, detail);
  if (eventDetail === null) {
    return apiFail("INVALID_DETAIL", "事件明细非法或为空", 400);
  }
  const ua = request.headers.get("user-agent") ?? "";
  if (isBotUserAgent(ua)) {
    return NextResponse.json({ ok: true, counted: false, deduped: false, reason: "bot" });
  }
  const session =
    typeof sessionId === "string" && sessionId.trim() !== "" && sessionId.length <= 128
      ? sessionId.trim()
      : crypto.randomUUID();
  const eventDate = utcDay();
  const { device, browser } = parseUserAgent(ua);
  const visitorHash = await trafficVisitorHash(getClientIp(request), ua, eventDate);
  const db = getDb();
  try {
    const result = await recordTrafficInteractionEvent(db, {
      path: normalized,
      locale: localeFromPath(normalized),
      referrerHost: "",
      device,
      browser,
      country: "",
      sessionId: session,
      visitorHash,
      eventDate,
      eventType,
      eventDetail,
    });
    return NextResponse.json({
      ok: true,
      counted: result.counted,
      deduped: result.deduped,
      recorded: result.recorded,
      ...(result.limited ? { limited: true } : {}),
    });
  } catch (error) {
    if (isMissingColumnError(error)) {
      return apiFail("MIGRATION_REQUIRED", "流量互动事件表结构未就绪，请先应用 migration-046", 503);
    }
    console.error("[jb8 traffic] interaction 记录失败", error);
    return apiFail("RECORD_FAILED", "互动事件记录失败", 502);
  }
}
