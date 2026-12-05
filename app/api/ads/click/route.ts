/**
 * POST /api/ads/click — 记录一次广告点击（D1 ad_events），返回目标 URL 由前端跳转。
 * Body: { slot: "A"–"E", campaignId?: string, adId?: string（创意 id）,
 *         locale?: string, device?: string }
 * 兼容旧前端：只传 slot 时按该广告位当前投放的广告记。去重键 = click +
 * 活动 + IP 哈希 + 当小时（UTC），同一 IP 一小时内重复点击只计一次。
 * 无有效广告时返回 404，不伪造点击。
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
  SAMPLE_ADS,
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
  // 广告总开关关闭（2026-12-03 用户令）：拒绝一切点击记事件，含显式
  // campaignId / adId 解析的 bypass 路径；不写任何事件（与无广告时
  // 404 NO_AD 口径一致）。
  if (!isAdsEnabled()) {
    return apiFail("NO_AD", "广告总开关已关闭", 404);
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
    let targetUrl: string | null = null;
    if (!resolvedCampaignId && typeof adId === "string" && adId.trim() !== "" && db) {
      const found = await findCampaignByCreative(db, adId.trim());
      resolvedCampaignId = found?.campaignId ?? null;
      targetUrl = found?.targetUrl ?? null;
    }
    if (!resolvedCampaignId) {
      const served = await serveAd(db, slot, { locale: localeStr, device: deviceStr || undefined });
      resolvedCampaignId = served?.campaignId ?? null;
      targetUrl = served?.targetUrl ?? null;
    }
    if (!resolvedCampaignId) {
      return apiFail("NO_AD", "该广告位当前无有效广告", 404);
    }
    if (!targetUrl && db) {
      const row = await db
        .prepare("SELECT cr.target_url AS target_url FROM ad_campaigns c JOIN ad_creatives cr ON cr.id = c.creative_id WHERE c.id = ?")
        .bind(resolvedCampaignId)
        .first<{ target_url: string }>();
      targetUrl = row?.target_url ?? null;
    }
    if (!targetUrl) {
      targetUrl = SAMPLE_ADS.find((a) => a.campaignId === resolvedCampaignId)?.targetUrl ?? null;
    }
    if (!targetUrl) {
      return apiFail("AD_UNAVAILABLE", "该广告暂不可用", 404);
    }
    const result = await recordAdEvent(db, {
      eventType: "click",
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
      targetUrl,
      stat: result.recorded === "memory" ? getAdStat(slot, resolvedCampaignId) : undefined,
    });
  } catch (error) {
    console.error("[jb8 ads] 点击记录失败", error);
    return apiFail("RECORD_FAILED", "点击记录失败", 502);
  }
}
