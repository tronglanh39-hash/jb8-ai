/**
 * JB8.ai — SEO 竞品文章详情 API（Lane C）。
 * GET 详情（解析 JSON 字段返回结构化对象）；POST refresh（本轮无凭证，
 * 只返回 NOT_CONNECTED，不发请求、不拉整页正文）。
 * 依据：设计 §7.4、SEO_IMPL_SPEC_20261201.md §3.1（Step 5）与 §2.3（G3：不存整页正文）。
 */
import { fail, guard, ok } from "../../../_lib";

export const dynamic = "force-dynamic";

function parseJsonArray(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== "string" || !raw.trim()) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard("seo");
  if ("res" in g) return g.res;
  const { db } = g;
  const { id } = await params;
  const row = await db
    .prepare(
      "SELECT a.*, d.domain FROM seo_competitor_articles a LEFT JOIN seo_competitor_domains d ON d.id = a.domain_id WHERE a.id = ?",
    )
    .bind(id)
    .first<Record<string, unknown>>();
  if (!row) return fail("NOT_FOUND", "文章不存在", 404);

  // 只返回结构化字段；不含正文字段（content / body_markdown 等一律不返回）。
  const { headings_json, topics_json, images_json, internal_links_json, external_links_json, ...rest } = row;
  return ok({
    ...rest,
    headings: parseJsonArray(headings_json),
    topics: parseJsonArray(topics_json),
    images: parseJsonArray(images_json),
    internal_links: parseJsonArray(internal_links_json),
    external_links: parseJsonArray(external_links_json),
  });
}

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await guard("seo", "write");
  if ("res" in g) return g.res;
  const { db } = g;
  const { id } = await params;
  const row = await db
    .prepare("SELECT id FROM seo_competitor_articles WHERE id = ?")
    .bind(id)
    .first<{ id: string }>();
  if (!row) return fail("NOT_FOUND", "文章不存在", 404);
  // 本轮无服务商凭证：不发请求、不拉整页正文，仅可查看已入库的结构化字段。
  return fail("NOT_CONNECTED", "未接入：无服务商凭证，仅可查看已入库的结构化字段", 503);
}
