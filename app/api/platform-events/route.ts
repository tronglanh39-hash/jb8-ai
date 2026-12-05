/**
 * GET /api/platform-events — 平台详情页“平台动向”左列“重大事件”公开读 API。
 * ?brand=<slug>&limit=<默认 5，上限 50>&cursor=<不透明游标>&locale=<语种，默认 zh-CN>。
 * locale 非中文时优先读 translations_json 译文、缺译文回退中文原文（迁移 076）。
 * 排序与游标与 lib/platform-events.ts 的 listPublishedMajorEvents 一致：
 * 置顶在前（首屏最多 3 条，不计入 limit）→ 发布时间倒序。
 * 返回 { items, nextCursor, total: null }——总数未知，绝不编造总数。
 * 迁移未应用 / 无 DB / 缺 brand 时返回空列表，不 500。
 * 供详情页左列“查看更多”客户端分页用（首屏 5 条由 SSR 直出，不调它）。
 */
import { NextResponse } from "next/server";
import { getDbOrNull } from "@/lib/evaluation";
import { listPublishedMajorEvents } from "@/lib/platform-events";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 5;

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const brand = (sp.get("brand") ?? "").trim();
  const limit = Math.min(50, Math.max(1, Number(sp.get("limit") ?? PAGE_SIZE) || PAGE_SIZE));
  const cursor = sp.get("cursor") || null;
  const locale = (sp.get("locale") ?? "").trim() || undefined;
  if (!brand) {
    return NextResponse.json({ ok: true, data: { items: [], nextCursor: null, total: null } });
  }
  const db = getDbOrNull();
  if (!db) {
    return NextResponse.json({ ok: true, data: { items: [], nextCursor: null, total: null } });
  }
  const page = await listPublishedMajorEvents(db, { brand, limit, cursor, locale });
  return NextResponse.json({
    ok: true,
    data: { items: page.items, nextCursor: page.nextCursor, total: null },
  });
}
