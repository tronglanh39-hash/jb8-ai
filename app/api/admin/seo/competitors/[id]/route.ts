/**
 * JB8.ai — SEO 竞品域名详情 API（Lane C）。
 * GET 详情（含该域名文章数与最近文章）；PATCH 标注 / 排除。
 * 依据：设计 §7.3、SEO_IMPL_SPEC_20261201.md §3.1（Step 5）。
 */
import { asBool, asStr, audit, fail, guard, nowIso, ok, parseBody } from "../../../_lib";

export const dynamic = "force-dynamic";

const LABELS = ["competitor", "official", "content_farm", "excluded"] as const;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard("seo");
  if ("res" in g) return g.res;
  const { db } = g;
  const { id } = await params;
  const row = await db
    .prepare("SELECT * FROM seo_competitor_domains WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  if (!row) return fail("NOT_FOUND", "域名不存在", 404);
  const articles = await db
    .prepare(
      "SELECT id, url, title, description, word_count, first_seen_keyword, fetched_at, created_at FROM seo_competitor_articles WHERE domain_id = ? ORDER BY fetched_at DESC, created_at DESC LIMIT 5",
    )
    .bind(id)
    .all<Record<string, unknown>>();
  const countRow = await db
    .prepare("SELECT COUNT(*) AS c FROM seo_competitor_articles WHERE domain_id = ?")
    .bind(id)
    .first<{ c: number }>();
  return ok({ ...row, article_count: countRow?.c ?? 0, recent_articles: articles.results });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard("seo", "write");
  if ("res" in g) return g.res;
  const { db, user } = g;
  const { id } = await params;
  const body = await parseBody(req);
  if (!body) return fail("BAD_BODY", "请求体须为 JSON 对象", 400);

  const before = await db
    .prepare("SELECT * FROM seo_competitor_domains WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "域名不存在", 404);

  const label = body.label === undefined ? undefined : asStr(body.label);
  const notes = body.notes === undefined ? undefined : asStr(body.notes);
  const isActive = body.is_active === undefined ? undefined : asBool(body.is_active);
  if (label !== undefined && !LABELS.includes(label as (typeof LABELS)[number])) {
    return fail("BAD_LABEL", "标注不合法", 400);
  }
  // 标注改为 excluded 时，本次请求须附 notes 理由（已有备注不算本次排除理由）。
  if (label === "excluded" && !notes) {
    return fail("REASON_REQUIRED", "标注为排除时须填写理由", 400);
  }

  const sets: string[] = ["updated_at = ?"];
  const args: unknown[] = [nowIso()];
  if (label !== undefined) {
    sets.push("label = ?");
    args.push(label);
  }
  if (notes !== undefined) {
    sets.push("notes = ?");
    args.push(notes);
  }
  if (isActive !== undefined) {
    sets.push("is_active = ?");
    args.push(isActive ? 1 : 0);
  }
  await db
    .prepare(`UPDATE seo_competitor_domains SET ${sets.join(", ")} WHERE id = ?`)
    .bind(...args, id)
    .run();
  const after = await db
    .prepare("SELECT * FROM seo_competitor_domains WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  await audit(db, user, "seo.competitor.update", "seo_competitor_domain", id, before, after, req);
  return ok(after);
}
