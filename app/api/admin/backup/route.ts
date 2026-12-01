/**
 * GET /api/admin/backup — 备份记录列表（F3 N14，2026-11-28）。
 * 备份记录由导出接口写入（见 export/route.ts）；本接口只读列表，须 settings 权限。
 * 注意：本站目前没有全自动定时备份（见 docs/BACKUP_RECOVERY.md §5）——
 * 导出须人工点击，定时导出需另行接入 Cloudflare Cron Trigger + R2。
 */
import { guard, ok, pageParams, pageResult } from "../_lib";

export const dynamic = "force-dynamic";

/** GET /api/admin/backup?page=&limit= — 最近的备份导出记录（倒序）。 */
export async function GET(req: Request) {
  const g = await guard("settings");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  let items: Record<string, unknown>[] = [];
  let total = 0;
  try {
    const totalRow = await g.db.prepare("SELECT COUNT(*) AS n FROM backup_records").first<{ n: number }>();
    total = totalRow?.n ?? 0;
    ({ results: items } = await g.db
      .prepare("SELECT id, format, table_count, row_count, byte_size, created_by, created_at FROM backup_records ORDER BY created_at DESC LIMIT ? OFFSET ?")
      .bind(limit, offset)
      .all<Record<string, unknown>>());
  } catch {
    // migration-029 未应用（无 backup_records 表）时返回空列表，不报错。
    return ok(pageResult([], 0, page, limit));
  }
  return ok(pageResult(items, total, page, limit));
}
