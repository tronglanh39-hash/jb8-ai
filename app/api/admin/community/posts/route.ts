/**
 * GET /api/admin/community/posts — 后台帖子列表（状态/分类/语言/关键词筛选，服务端分页）。
 */
import { guard, ok, pageParams, pageResult, asStr } from "../../_lib";
import { publicPostRow } from "@/lib/community";
import { applyPostDisplayOverrides } from "../../../_lib/display-overrides";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const g = await guard("communities");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const conds: string[] = ["deleted_at IS NULL"];
  const args: unknown[] = [];
  const status = asStr(sp.get("status"));
  if (status) {
    conds.push("status = ?");
    args.push(status);
  }
  const category = asStr(sp.get("category"));
  if (category) {
    conds.push("category = ?");
    args.push(category);
  }
  // 语言筛选（F 组 2026-11-26，migration-007 locale 列）。
  const locale = asStr(sp.get("locale"));
  if (locale) {
    conds.push("locale = ?");
    args.push(locale);
  }
  const q = asStr(sp.get("q"));
  if (q) {
    conds.push("(title LIKE ? OR body LIKE ?)");
    args.push(`%${q}%`, `%${q}%`);
  }
  const official = asStr(sp.get("official"));
  if (official === "1") {
    conds.push("official = 1");
  }
  const where = `WHERE ${conds.join(" AND ")}`;
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM community_posts ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT * FROM community_posts ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  const items = results.map(publicPostRow);
  // 后台列表与前台一致：手动锁定值优先显示，并带 manualCounts 标记。
  await applyPostDisplayOverrides(g.db, items);
  return ok(pageResult(items, totalRow?.n ?? 0, page, limit));
}
