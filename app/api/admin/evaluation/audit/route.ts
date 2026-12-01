/**
 * GET /api/admin/evaluation/audit — 评测审计日志。
 * ?slug=（某品牌）| ?module=betting（默认不过滤）| ?limit=（默认 50）| ?page=。
 * 最新在前。
 */
import { guard, ok, fail, pageParams, pageResult, asStr } from "../../_lib";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard();
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const slug = asStr(sp.get("slug"));
  const moduleId = asStr(sp.get("module"));
  if (moduleId && moduleId !== "betting" && moduleId !== "cex" && moduleId !== "dex") {
    return fail("VALIDATION", "module 须为 betting / cex / dex", 400);
  }
  const { page, limit } = pageParams(sp);
  const conds: string[] = [];
  const args: unknown[] = [];
  if (slug) {
    conds.push("platform_slug = ?");
    args.push(slug);
  }
  if (moduleId) {
    conds.push("module = ?");
    args.push(moduleId);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  const total = await g.db
    .prepare(`SELECT COUNT(*) AS c FROM evaluation_audit ${where}`)
    .bind(...args)
    .first<{ c: number }>();
  const { results } = await g.db
    .prepare(
      `SELECT id, platform_slug AS platformSlug, module, action, field_name AS fieldName,
        old_value AS oldValue, new_value AS newValue, operator, created_at AS createdAt
       FROM evaluation_audit ${where}
       ORDER BY id DESC LIMIT ? OFFSET ?`,
    )
    .bind(...args, limit, (page - 1) * limit)
    .all<Record<string, unknown>>();
  return ok(pageResult(results, total?.c ?? 0, page, limit));
}
