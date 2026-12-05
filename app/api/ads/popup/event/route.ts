/**
 * POST /api/ads/popup/event { type: 'impression'|'click'|'close' } — 弹窗事件统计。
 * 曝光只在弹窗实际展示时由前端上报；同一 (popup, type, viewer, day) 只记一次
 * （去重、防机器人）；无 UA 或疑似爬虫 UA 的上报不计入但仍返回 200。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getPopupAdForDay, recordPopupEvent, viewerHashForRequest } from "@/lib/popup";

export const dynamic = "force-dynamic";

const TYPES = ["impression", "click", "close"] as const;
type EventType = (typeof TYPES)[number];
const BOT_UA = /bot|crawl|spider|slurp|headless|phantomjs/i;

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: { code: "VALIDATION", message } }, { status });
}

export async function POST(req: Request) {
  const db = getDb();
  if (!db) return NextResponse.json({ ok: false, error: { code: "DB_UNAVAILABLE", message: "数据库未接通" } }, { status: 503 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("请求体须为 JSON 对象");
  }
  const b = body !== null && typeof body === "object" ? (body as Record<string, unknown>) : null;
  if (!b) return fail("请求体须为 JSON 对象");
  const type = typeof b.type === "string" ? b.type : "";
  if (!(TYPES as readonly string[]).includes(type)) return fail("type 须为 impression、click 或 close");
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || BOT_UA.test(ua)) {
    // 不计入统计，但不向调用方暴露机器人判定。
    return NextResponse.json({ ok: true, data: { recorded: false } });
  }
  const ad = await getPopupAdForDay(db);
  if (!ad) return fail("弹窗广告暂不可用", 404);
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "";
  // 浏览器侧 viewer token（2026-12-01 挂载修复）：与 serve 侧用同一哈希
  // 口径（viewerHashForRequest），否则曝光记不到频控要查的那一行、
  // 频控永远拦不住。body.viewer 优先，未带时读 jb8_viewer Cookie。
  const cookieToken = req.headers
    .get("cookie")
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith("jb8_viewer="))
    ?.slice("jb8_viewer=".length);
  let viewerToken = typeof b.viewer === "string" ? b.viewer : "";
  if (!viewerToken && cookieToken) {
    try {
      viewerToken = decodeURIComponent(cookieToken);
    } catch {
      viewerToken = cookieToken;
    }
  }
  const hash = await viewerHashForRequest(ip, ua, viewerToken);
  const recorded = await recordPopupEvent(db, { popupId: ad.id, type: type as EventType, viewerHash: hash });
  return NextResponse.json({ ok: true, data: { recorded } });
}
