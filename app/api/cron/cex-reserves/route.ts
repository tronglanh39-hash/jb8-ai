/**
 * POST /api/cron/cex-reserves — 交易所资产看板采集（DefiLlama CEX Transparency）。
 *
 * 触发（部署后另行接入，本轮只验证逻辑，不设 cron；沿用 publish-due 的既定口径，
 * 见 docs/CMS_GAP_ASSESSMENT.md §4）：Cloudflare Cron Trigger 每小时 1 次，
 * 或外部 cron 调 POST；鉴权：Authorization: Bearer <CRON_SECRET>
 *（Cloudflare Dashboard → Workers → jb8-ai → Settings → Variables 设置，
 * 不要把真值写进仓库）。CRON_SECRET 未配置时一律 503（fail closed），
 * 绝不无鉴权写库。
 *
 * 采集本身在 lib/cex-reserves.ts（2026-12-04 瘦身为轻采集）：每家只拉
 * GET /tvl/{slug}（约 18 字节）取总资产，24h 变化由 D1 上一快照推导；
 * 净流入与持仓记 null（代币级数据无轻量端点，Worker 内无法取得，见
 * lib/cex-reserves.ts 文件头注释）；提炼后 upsert 到
 * cex_reserves_snapshots（078），运行记录写
 * evaluation_collection_runs（platform_slug='cex-reserves'）。
 * 单家失败不中断整批（保留上次快照）；失败时保留上次内容，绝不写空值。
 */
import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/d1";
import { collectCexReserves } from "@/lib/cex-reserves";

export const dynamic = "force-dynamic";

function getCronSecret(): string | undefined {
  try {
    const env = getCloudflareContext().env as unknown as { CRON_SECRET?: string };
    return env.CRON_SECRET || undefined;
  } catch {
    return undefined;
  }
}

export async function POST(req: Request) {
  const secret = getCronSecret();
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: { code: "CRON_NOT_CONFIGURED", message: "CRON_SECRET 未配置" } },
      { status: 503 },
    );
  }
  const auth = req.headers.get("authorization") ?? "";
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHENTICATED", message: "未授权" } },
      { status: 401 },
    );
  }
  const db = getDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: { code: "DB_UNAVAILABLE", message: "数据库不可用" } },
      { status: 503 },
    );
  }
  const result = await collectCexReserves(db);
  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: { code: "COLLECT_FAILED", message: result.error ?? "采集失败" },
        data: { snapshotDate: result.snapshotDate, updated: result.updated, failed: result.failed },
      },
      { status: 502 },
    );
  }
  return NextResponse.json({
    ok: true,
    data: { snapshotDate: result.snapshotDate, updated: result.updated, failed: result.failed },
  });
}
