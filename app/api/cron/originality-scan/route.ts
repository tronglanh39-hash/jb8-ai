/**
 * POST /api/cron/originality-scan — in_review 原创检测自动队列（定时扫）。
 * GET  /api/cron/originality-scan — 干跑：只列出待检测的 (文章, 语言) 对，不写库。
 *
 * 触发（部署后另行接入，本轮只验证逻辑，不设 cron；沿用 cex-reserves /
 * publish-due 的既定口径）：Cloudflare Cron Trigger（或外部 cron）每
 * 30 分钟调一次 POST，鉴权：Authorization: Bearer <CRON_SECRET>
 *（Cloudflare Dashboard → Workers → jb8-ai → Settings → Variables 设置，
 * 与 cex-reserves 共用同一 secret，不要把真值写进仓库）。
 * CRON_SECRET 未配置时一律 503（fail closed），绝不无鉴权写库。
 *
 * 扫描本身在 lib/seo/originality-scan.ts：扫 cms_articles 的 in_review，
 * 逐篇、逐有正文语言跑原创检测（复用 runOriginalityCheck，结果写
 * seo_originality_checks）；已有新鲜检测的对跳过（检测后有更新才重测，
 * 与 checkPublishGate 同口径）；单次最多 5 对，超出的留下一轮；
 * 单对失败不中断整批；运行记录写 evaluation_collection_runs
 *（platform_slug='originality-scan'）。手动队列 UI
 *（app/admin/seo/originality/page.tsx）不动，只作展示：管理员打开即
 * 可“查看结果”做人工复核。
 */
import { NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/d1";
import { findPendingPairs, scanInReviewOriginality } from "@/lib/seo/originality-scan";

export const dynamic = "force-dynamic";

function getCronSecret(): string | undefined {
  try {
    const env = getCloudflareContext().env as unknown as { CRON_SECRET?: string };
    return env.CRON_SECRET || undefined;
  } catch {
    return undefined;
  }
}

function requireCronSecret(req: Request):
  | { secret: string }
  | { res: NextResponse } {
  const secret = getCronSecret();
  if (!secret) {
    return {
      res: NextResponse.json(
        { ok: false, error: { code: "CRON_NOT_CONFIGURED", message: "CRON_SECRET 未配置" } },
        { status: 503 },
      ),
    };
  }
  const auth = req.headers.get("authorization") ?? "";
  if (auth !== `Bearer ${secret}`) {
    return {
      res: NextResponse.json(
        { ok: false, error: { code: "UNAUTHENTICATED", message: "未授权" } },
        { status: 401 },
      ),
    };
  }
  return { secret };
}

/** GET /api/cron/originality-scan — 干跑（只读，列出待检测对）。 */
export async function GET(req: Request) {
  const auth = requireCronSecret(req);
  if ("res" in auth) return auth.res;
  const db = getDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: { code: "DB_UNAVAILABLE", message: "数据库不可用" } },
      { status: 503 },
    );
  }
  try {
    const pairs = await findPendingPairs(db);
    return NextResponse.json({
      ok: true,
      data: { pairs, pairs_pending: pairs.length, dry_run: true },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e ?? "");
    return NextResponse.json(
      { ok: false, error: { code: "SCAN_FAILED", message: msg } },
      { status: 502 },
    );
  }
}

/** POST /api/cron/originality-scan — 扫一轮 in_review 自动检测。 */
export async function POST(req: Request) {
  const auth = requireCronSecret(req);
  if ("res" in auth) return auth.res;
  const db = getDb();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: { code: "DB_UNAVAILABLE", message: "数据库不可用" } },
      { status: 503 },
    );
  }
  try {
    const result = await scanInReviewOriginality(db);
    return NextResponse.json({ ok: true, data: result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e ?? "");
    return NextResponse.json(
      { ok: false, error: { code: "SCAN_FAILED", message: msg } },
      { status: 502 },
    );
  }
}
