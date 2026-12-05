/**
 * GET /api/evaluation/updates — 六维“最新动态”公开读 API（只读已发布动态）。
 * ?module=betting|cex|dex（空 = 全部）；?brand=slug；?channel=x|…|other；
 * ?kind=official|hot；?limit=（默认 10，上限 50）；?cursor=上一页末条游标
 * （`published_at|sort_order|id`，前端视为不透明字符串，原样回传）。
 * ?locale=：非中文时账号 handle 按品牌域 account_handle 译文覆盖；不传 /
 * zh-CN 时行为不变。
 * 排序：置顶在前（首屏最多 3 条，不计入 limit）→ 发布时间倒序。
 * 返回 { items, nextCursor, total: null }——总数未知，绝不编造总数。
 * 另附采集状态 lastCollectedAt / lastRunStatus（Lane C，设计文档 §3.2）：
 * 最近一次成功采集入库时间与最近一次采集运行状态；表未建时回退
 * MAX(collected_at)，都没有为 null。
 * 迁移未应用 / 无 DB 时返回空列表，不 500。
 */
import { NextResponse } from "next/server";
import { getDbOrNull, type ModuleId } from "@/lib/evaluation";
import type { D1Like } from "@/lib/d1";
import {
  UPDATE_CHANNELS,
  listPublishedUpdates,
  type UpdateChannel,
  type UpdateKind,
} from "@/lib/evaluation-updates";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 10;

type CollectionStatus = {
  /** 该品牌最近一次成功采集入库时间；从未成功采集为 null。 */
  lastCollectedAt: string | null;
  /** 最近一次采集运行状态；无运行记录为 null。 */
  lastRunStatus: "success" | "failed" | null;
};

const isMissingRunsTableError = (e: unknown): boolean =>
  /no such table: evaluation_collection_runs/i.test(e instanceof Error ? e.message : String(e));

/**
 * 采集状态（设计文档 §3.2，Lane C 扩展）：读 evaluation_collection_runs
 * （迁移 071）最近一行的 status 与最近 success 行的 ran_at。
 * 表未建时回退 MAX(collected_at)（能显示“更新于”，但无法区分“采集失败”
 * 和“无新内容”）；都没有为 null。任何情况下不抛错、不 500。
 * 无 brand 时按全站汇总行（platform_slug = ''，导入时写）查。
 */
async function getCollectionStatus(db: D1Like, brand: string | undefined): Promise<CollectionStatus> {
  const key = brand ?? "";
  try {
    const latest = await db
      .prepare(
        `SELECT status, ran_at AS ranAt FROM evaluation_collection_runs
         WHERE platform_slug = ? ORDER BY ran_at DESC, id DESC LIMIT 1`,
      )
      .bind(key)
      .first<{ status: string; ranAt: string | null }>();
    if (latest) {
      if (latest.status === "success") {
        return { lastCollectedAt: latest.ranAt, lastRunStatus: "success" };
      }
      const success = await db
        .prepare(
          `SELECT ran_at AS ranAt FROM evaluation_collection_runs
           WHERE platform_slug = ? AND status = 'success'
           ORDER BY ran_at DESC, id DESC LIMIT 1`,
        )
        .bind(key)
        .first<{ ranAt: string | null }>();
      return { lastCollectedAt: success?.ranAt ?? null, lastRunStatus: "failed" };
    }
  } catch (e) {
    if (!isMissingRunsTableError(e)) return { lastCollectedAt: null, lastRunStatus: null };
    // 表未建 → 走下面的 MAX(collected_at) 回退。
  }
  try {
    const conds = ["status = 'published'"];
    const args: unknown[] = [];
    if (brand) {
      conds.push("platform_slug = ?");
      args.push(brand);
    }
    const fallback = await db
      .prepare(
        `SELECT MAX(collected_at) AS maxCollected FROM evaluation_updates WHERE ${conds.join(" AND ")}`,
      )
      .bind(...args)
      .first<{ maxCollected: string | null }>();
    return { lastCollectedAt: fallback?.maxCollected ?? null, lastRunStatus: null };
  } catch {
    return { lastCollectedAt: null, lastRunStatus: null };
  }
}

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
  const locale = sp.get("locale") || undefined;
  const db = getDbOrNull();
  if (!db) {
    return NextResponse.json({
      ok: true,
      data: { items: [], nextCursor: null, total: null, lastCollectedAt: null, lastRunStatus: null },
    });
  }
  const page = await listPublishedUpdates(db, {
    module: moduleRaw ?? undefined,
    brand,
    channel: channelRaw ?? undefined,
    kind: kindRaw ?? undefined,
    limit,
    cursor,
    locale,
  });
  const status = await getCollectionStatus(db, brand);
  return NextResponse.json({
    ok: true,
    data: {
      items: page.items,
      nextCursor: page.nextCursor,
      total: null,
      lastCollectedAt: status.lastCollectedAt,
      lastRunStatus: status.lastRunStatus,
    },
  });
}
