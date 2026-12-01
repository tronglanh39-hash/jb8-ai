/**
 * POST /api/affiliate/postback — 合作方注册 / 转化回传。
 * Body: { click_id, event_type: "register" | "conversion",
 *         amount?: string, currency?: string, note?: string,
 *         sig?: string }
 * 签名也可放请求头 x-affiliate-signature。
 *
 * 规则：
 * - 按 click_id 找到原点击行并推进状态（click → register → conversion），
 *   同一事件重复回传去重，不重复计；click_id 不存在时返回 404，不凭空建转化。
 * - 签名校验仅当服务端配置了 AFFILIATE_POSTBACK_SECRET 时执行：
 *   签名 = HMAC-SHA256(secret, `${click_id}|${event_type}|${amount}|${currency}`)
 *   （十六进制小写），校验失败返回 401，不记录。
 * - 未提供密钥时不校验签名，记录 status='pending'，并在响应中标注
 *   “签名未校验”。点击绝不被当作注册/收入。
 */
import { NextResponse } from "next/server";
import { apiFail } from "@/lib/api-errors";
import {
  handleAffiliatePostback,
  verifyPostbackSignature,
} from "@/lib/affiliate";
import { getDb } from "@/lib/d1";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const db = getDb();
  if (!db) {
    return apiFail("DB_UNAVAILABLE", "数据库未接通", 503);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiFail("INVALID_JSON", "请求体须为 JSON", 400);
  }
  const { click_id, event_type, amount, currency, note, sig, signature } = (body ?? {}) as {
    click_id?: unknown;
    event_type?: unknown;
    amount?: unknown;
    currency?: unknown;
    note?: unknown;
    sig?: unknown;
    signature?: unknown;
  };
  if (typeof click_id !== "string" || click_id.trim() === "") {
    return apiFail("MISSING_CLICK_ID", "click_id 不能为空", 400);
  }
  if (event_type !== "register" && event_type !== "conversion") {
    return apiFail("INVALID_EVENT_TYPE", "event_type 须为 register 或 conversion", 400);
  }
  const amountStr = typeof amount === "string" ? amount : amount === undefined ? "" : String(amount);
  const currencyStr = typeof currency === "string" ? currency : "";
  if (amountStr !== "" && Number.isNaN(Number(amountStr))) {
    return apiFail("INVALID_AMOUNT", "amount 须为数字字符串", 400);
  }

  const secret = process.env.AFFILIATE_POSTBACK_SECRET;
  const secretConfigured = Boolean(secret);
  const providedSig =
    request.headers.get("x-affiliate-signature") ??
    (typeof sig === "string" ? sig : typeof signature === "string" ? signature : "");
  let signatureValid = false;
  if (secretConfigured && secret) {
    if (!providedSig) {
      return apiFail("MISSING_SIGNATURE", "缺少回传签名（x-affiliate-signature），签名校验失败。", 401, { signature_verified: false });
    }
    signatureValid = await verifyPostbackSignature(
      secret,
      { clickId: click_id.trim(), eventType: event_type, amount: amountStr, currency: currencyStr },
      providedSig,
    );
    if (!signatureValid) {
      return apiFail("INVALID_SIGNATURE", "回传签名校验失败。", 401, { signature_verified: false });
    }
  }

  const result = await handleAffiliatePostback(
    db,
    {
      clickId: click_id.trim(),
      eventType: event_type,
      amount: amountStr,
      currency: currencyStr,
      note: typeof note === "string" ? note : undefined,
    },
    { secretConfigured, signatureValid },
  );
  if (!result.ok) {
    return apiFail(result.code ?? "POSTBACK_FAILED", result.error ?? "回传处理失败", 404, {
      click_id: result.clickId,
      signature_verified: result.signatureVerified,
      signature_note: result.signatureNote,
    });
  }
  return NextResponse.json({
    ok: true,
    click_id: result.clickId,
    platform_slug: result.platformSlug,
    event_type: result.eventType,
    status: result.status,
    deduped: result.deduped,
    signature_verified: result.signatureVerified,
    signature_note: result.signatureNote,
  });
}
