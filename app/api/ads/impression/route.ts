/**
 * POST /api/ads/impression — 记录一次广告曝光（D1 ad_events）。
 * Body: { slot: "A"–"E", campaignId?: string, adId?: string（创意 id）,
 *         locale?: string, device?: string }
 * 兼容旧前端：只传 slot 时按该广告位当前投放的广告记；无有效广告时
 * 返回 counted:false，不记脏数据。去重键 = impression + 活动 + IP 哈希
 * + 当天（UTC），同一 IP 当天重复曝光只计一次。
 */
import { NextResponse } from "next/server";
import { apiFail } from "@/lib/api-errors";
import {
  findCampaignByCreative,
  getAdStat,
  getClientIp,
  isAdsEnabled,
  recordAdEvent,
  serveAd,
} from "@/lib/ads";
import { getDb } from "@/lib/d1";

import { isStagingServer } from "@/lib/staging-server";

export const dynamic = "force-dynamic";

const SLOTS = new Set(["A", "B", "C", "D", "E", "F"]);

export async function POST(request: Request) {
  // Staging 只读展示（Logo 替换轮 B 组）：不写生产 D1，直接返回未计入。
  if (isStagingServer()) {
    return NextResponse.json({ ok: true, counted: false, staging: true });
  }
  // 广告总开关关闭（2026-12-03 用户令）：拒绝一切曝光记事件，含显式
  // campaignId / adId 解析的 bypass 路径；不写任何事件。
  if (!isAdsEnabled()) {
    return NextResponse.json({
      ok: true,
      counted: false,
      deduped: false,
      recorded: "none",
      reason: "ads_disabled",
      note: "广告总开关已关闭，未记录曝光。",
    });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiFail("INVALID_JSON", "请求体须为 JSON", 400);
  }
  const { slot, adId, campaignId, locale, device } = (body ?? {}) as {
    slot?: unknown;
    adId?: unknown;
    campaignId?: unknown;
    locale?: unknown;
    device?: unknown;
  };
  if (typeof slot !== "string" || !SLOTS.has(slot)) {
    return apiFail("INVALID_SLOT", "slot 须为 A–F 之一", 400);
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
    console.error("[jb8 ads] 曝光记录失败", error);
    return apiFail("RECORD_FAILED", "曝光记录失败", 502);
  }
}
