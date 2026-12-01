/**
 * GET /api/evaluation/updates — 六维“最新动态”公开读 API（只读已发布动态）。
 * ?module=betting|cex|dex（空 = 全部）；?brand=slug；?channel=x|…|other；
 * ?kind=official|hot；?limit=（默认 10，上限 50）；?cursor=上一页末条游标
 * （`published_at|sort_order|id`，前端视为不透明字符串，原样回传）。
 * 排序：置顶在前（首屏最多 3 条，不计入 limit）→ 发布时间倒序。
 * 返回 { items, nextCursor, total: null }——总数未知，绝不编造总数。
 * 迁移未应用 / 无 DB 时返回空列表，不 500。
 */
import { NextResponse } from "next/server";
import { getDbOrNull, type ModuleId } from "@/lib/evaluation";
import {
  UPDATE_CHANNELS,
  listPublishedUpdates,
  type UpdateChannel,
  type UpdateKind,
} from "@/lib/evaluation-updates";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 10;

const isChannel = (v: string | null): v is UpdateChannel =>
  v !== null && (UPDATE_CHANNELS as readonly string[]).includes(v);
const isKind = (v: string | null): v is UpdateKind => v === "official" || v === "hot";
const isModule = (v: string | null): v is ModuleId =>
  v === "betting" || v === "cex" || v === "dex";

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const moduleRaw = sp.get("module");
  if (moduleRaw !== null && !isModule(moduleRaw)) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION", message: "module 须为 betting / cex / dex" } },
      { status: 400 },
    );
  }
  const channelRaw = sp.get("channel");
  if (channelRaw !== null && !isChannel(channelRaw)) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION", message: "channel 不在 8 个渠道枚举内" } },
      { status: 400 },
    );
  }
  const kindRaw = sp.get("kind");
  if (kindRaw !== null && !isKind(kindRaw)) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION", message: "kind 须为 official / hot" } },
      { status: 400 },
    );
  }
  const limit = Math.min(50, Math.max(1, Number(sp.get("limit") ?? PAGE_SIZE) || PAGE_SIZE));
  const brand = (sp.get("brand") ?? "").trim() || undefined;
  const cursor = sp.get("cursor") || null;
  const db = getDbOrNull();
  if (!db) {
    return NextResponse.json({ ok: true, data: { items: [], nextCursor: null, total: null } });
  }
  const page = await listPublishedUpdates(db, {
    module: moduleRaw ?? undefined,
    brand,
    channel: channelRaw ?? undefined,
    kind: kindRaw ?? undefined,
    limit,
    cursor,
  });
  return NextResponse.json({
    ok: true,
    data: { items: page.items, nextCursor: page.nextCursor, total: null },
  });
}
