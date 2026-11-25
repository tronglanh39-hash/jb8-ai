/**
 * POST /api/ads/click — 记录一次广告点击（D1 ad_events），返回目标 URL 由前端跳转。
 * Body: { slot: "A"–"E", campaignId?: string, adId?: string（创意 id）,
 *         locale?: string, device?: string }
 * 兼容旧前端：只传 slot 时按该广告位当前投放的广告记。去重键 = click +
 * 活动 + IP 哈希 + 当小时（UTC），同一 IP 一小时内重复点击只计一次。
 * 无有效广告时返回 404，不伪造点击。
 */
import { NextResponse } from "next/server";
import {
  findCampaignByCreative,
  getAdStat,
  getClientIp,
  recordAdEvent,
  serveAd,
  SAMPLE_ADS,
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
      return NextResponse.json({ ok: false, error: "该广告位当前无有效广告" }, { status: 404 });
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
      return NextResponse.json({ ok: false, error: "该广告活动没有配置目标链接" }, { status: 404 });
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
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "点击记录失败" },
      { status: 502 },
    );
  }
}
