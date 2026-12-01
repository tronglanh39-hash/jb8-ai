/**
 * POST /api/track/pageview — 前台页面浏览上报（公开，无鉴权）。
 * Body: { path, referrer?, sessionId? }
 * - path 必须以 / 开头、归一化（去 utm_* 参数、截断 500 字符），非法返回 400；
 * - locale 由 path 第一段派生（9 语言之一，否则 ''）；
 * - device / browser 由 UA 解析；country 取 cf-ipcountry（大写 2 字母）；
 * - visitor_hash = SHA-256(ip + '|' + ua + '|' + event_date)（按日加盐）；
 * - DNT=1 时直接返回 { ok:true, counted:false, dnt:true } 不写库；
 * - 机器人 UA 不入库（counted:false，reason:"bot"）；
 * - 去重：同一 session 同一 path 一天只计一次 PV（见 lib/traffic.ts）。
 * 无 D1 时回落内存去重（recorded:"memory"），不 503、不假装失败。
 */
import { NextResponse } from "next/server";
import { apiFail } from "@/lib/api-errors";
import { getClientIp } from "@/lib/ads";
import { getDb } from "@/lib/d1";
import {
  isBotUserAgent,
  localeFromPath,
  normalizePath,
  parseUserAgent,
  recordTrafficEvent,
  trafficVisitorHash,
  utcDay,
} from "@/lib/traffic";

import { isStagingServer } from "@/lib/staging-server";

export const dynamic = "force-dynamic";

function referrerHost(referrer: unknown): string {
  if (typeof referrer !== "string" || referrer.trim() === "") return "";
  try {
    return new URL(referrer.trim()).host.toLowerCase();
  } catch {
    return "";
  }
}

function countryFromHeader(req: Request): string {
  const c = (req.headers.get("cf-ipcountry") ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(c) ? c : "";
}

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
  const { path, referrer, sessionId } = (body ?? {}) as {
    path?: unknown;
    referrer?: unknown;
    sessionId?: unknown;
  };
  const normalized = typeof path === "string" ? normalizePath(path) : null;
  if (normalized === null) {
    return apiFail("INVALID_PATH", "path 须以 / 开头", 400);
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
    const result = await recordTrafficEvent(db, {
      path: normalized,
      locale: localeFromPath(normalized),
      referrerHost: referrerHost(referrer),
      device,
      browser,
      country: countryFromHeader(request),
      sessionId: session,
      visitorHash,
      eventDate,
    });
    return NextResponse.json({
      ok: true,
      counted: result.counted,
      deduped: result.deduped,
      recorded: result.recorded,
      ...(result.limited ? { limited: true } : {}),
    });
  } catch (error) {
    console.error("[jb8 traffic] pageview 记录失败", error);
    return apiFail("RECORD_FAILED", "浏览记录失败", 502);
  }
}
