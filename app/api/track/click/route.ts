/**
 * POST /api/track/click — 平台点击统计（B 组，跨组契约）。
 * Body: { slug, type: 'card' | 'outbound' }
 * 写 platform_clicks：viewer_hash = sha256Hex(ip + ua)（只存哈希，不存原始
 * IP/UA），day = UTC YYYY-MM-DD。榜单按 COUNT(DISTINCT viewer_hash||'|'||day)
 * 聚合去重。无 D1 时 503，不假装记录成功。
 */
import { NextResponse } from "next/server";
import { apiFail } from "@/lib/api-errors";
import { getDb, newId, nowIso } from "@/lib/d1";
import { sha256Hex } from "@/lib/auth";
import { checkRateLimit } from "@/lib/reviews";
import { dayString } from "@/lib/leaderboard";

import { isStagingServer } from "@/lib/staging-server";

export const dynamic = "force-dynamic";

function clientIp(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    ""
  );
}

export async function POST(req: Request) {
  // Staging 只读展示（Logo 替换轮 B 组）：不写生产 D1，直接返回未计入。
  if (isStagingServer()) {
    return NextResponse.json({ ok: true, counted: false, staging: true });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return apiFail("INVALID_JSON", "请求体须为 JSON", 400);
  }
  const { slug, type } = (body ?? {}) as { slug?: unknown; type?: unknown };
  if (typeof slug !== "string" || slug.trim() === "") {
    return apiFail("MISSING_SLUG", "slug 不能为空", 400);
  }
  if (type !== "card" && type !== "outbound") {
    return apiFail("INVALID_TYPE", "type 须为 card 或 outbound", 400);
  }
  const db = getDb();
  if (!db) {
    return apiFail("DB_UNAVAILABLE", "数据库未接通", 503);
  }
  const platform = await db
    .prepare("SELECT slug FROM platforms WHERE slug = ? AND active = 1 AND deleted_at IS NULL")
    .bind(slug.trim())
    .first<{ slug: string }>();
  if (!platform) {
    return apiFail("PLATFORM_NOT_FOUND", "平台不存在或已下架", 404);
  }
  const ip = clientIp(req);
  const ua = req.headers.get("user-agent") ?? "";
  const viewerHash = await sha256Hex(ip + ua);
  // 内存级频率限制：同一浏览者同一平台 1 分钟最多 30 次点击事件（防刷 best-effort）。
  if (!checkRateLimit(`click:${viewerHash}:${slug.trim()}`, 30, 60 * 1000)) {
    return apiFail("RATE_LIMITED", "点击过于频繁，请稍后再试", 429);
  }
  await db
    .prepare(
      "INSERT INTO platform_clicks (id, platform_slug, click_type, viewer_hash, day, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(newId("clk"), slug.trim(), type, viewerHash, dayString(new Date()), nowIso())
    .run();
  return NextResponse.json({ ok: true });
}
