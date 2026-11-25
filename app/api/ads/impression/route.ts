/**
 * POST /api/ads/impression — 记录一次广告曝光（D1 ad_events）。
 * Body: { slot: "A"–"E", campaignId?: string, adId?: string（创意 id）,
 *         locale?: string, device?: string }
 * 兼容旧前端：只传 slot 时按该广告位当前投放的广告记；无有效广告时
 * 返回 counted:false，不记脏数据。去重键 = impression + 活动 + IP 哈希
 * + 当天（UTC），同一 IP 当天重复曝光只计一次。
 */
import { NextResponse } from "next/server";
import {
  findCampaignByCreative,
  getAdStat,
  getClientIp,
  recordAdEvent,
  serveAd,
} from "@/lib/ads";
import { getDb } from "@/lib/d1";

export const dynamic = "force-dynamic";

const SLOTS = new Set(["A", "B", "C", "D", "E"]);

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "请求体须为 JSON" }, { status: 400 });
  }
  const { slot, adId, campaignId, locale, device } = (body ?? {}) as {
    slot?: unknown;
    adId?: unknown;
    campaignId?: unknown;
    locale?: unknown;
    device?: unknown;
  };
  if (typeof slot !== "string" || !SLOTS.has(slot)) {
    return NextResponse.json({ ok: false, error: "slot 须为 A–E 之一" }, { status: 400 });
  }
  const localeStr = typeof locale === "string" ? locale : "";
  const deviceStr = typeof device === "string" ? device : "";
  const db = getDb();
  try {
    let resolvedCampaignId: string | null =
      typeof campaignId === "string" && campaignId.trim() !== "" ? campaignId.trim() : null;
    if (!resolvedCampaignId && typeof adId === "string" && adId.trim() !== "" && db) {
      const found = await findCampaignByCreative(db, adId.trim());
      resolvedCampaignId = found?.campaignId ?? null;
    }
    if (!resolvedCampaignId) {
      const served = await serveAd(db, slot, { locale: localeStr, device: deviceStr || undefined });
      resolvedCampaignId = served?.campaignId ?? null;
    }
    if (!resolvedCampaignId) {
      return NextResponse.json({
        ok: true,
        counted: false,
        deduped: false,
        recorded: db ? "d1" : "memory",
        reason: "no-active-ad",
        note: "该广告位当前无有效广告，未记录曝光。",
      });
    }
    const result = await recordAdEvent(db, {
      eventType: "impression",
      campaignId: resolvedCampaignId,
      slotCode: slot,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? "",
      locale: localeStr,
      device: deviceStr,
    });
    return NextResponse.json({
      ok: true,
      counted: result.counted,
      deduped: result.deduped,
      recorded: result.recorded,
      campaignId: resolvedCampaignId,
      stat: result.recorded === "memory" ? getAdStat(slot, resolvedCampaignId) : undefined,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "曝光记录失败" },
      { status: 502 },
    );
  }
}
