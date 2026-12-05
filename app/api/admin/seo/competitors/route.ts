/**
 * JB8.ai — SEO 竞品域名库 API（Lane C）。
 * GET 域名列表；POST 手动添加。依据：设计 §7.3、SEO_IMPL_SPEC_20261201.md §3.1（Step 5）。
 */
import { asBool, asStr, audit, fail, guard, isUniqueViolation, newId, nowIso, ok, pageParams, pageResult, parseBody } from "../../_lib";

export const dynamic = "force-dynamic";

const LABELS = ["competitor", "official", "content_farm", "excluded"] as const;

/** 裸域名格式校验（不含 scheme / 路径 / 端口）。 */
export function isBareDomain(s: string): boolean {
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(s.toLowerCase());
}

export async function GET(req: Request) {
  const g = await guard("seo");
  if ("res" in g) return g.res;
  const { db } = g;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const label = asStr(sp.get("label"));
  const isActive = sp.get("is_active");
  const q = asStr(sp.get("q"));

  const where: string[] = [];
  const args: unknown[] = [];
  if (label) {
    where.push("d.label = ?");
    args.push(label);
  }
  if (isActive !== null && isActive !== "") {
    where.push("d.is_active = ?");
    args.push(asBool(isActive) ? 1 : 0);
  }
  if (q) {
    where.push("d.domain LIKE ?");
    args.push(`%${q.toLowerCase()}%`);
  }
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const totalRow = await db
    .prepare(`SELECT COUNT(*) AS c FROM seo_competitor_domains d ${whereSql}`)
    .bind(...args)
    .first<{ c: number }>();
  const rows = await db
    .prepare(
      `SELECT d.*, (SELECT COUNT(*) FROM seo_competitor_articles a WHERE a.domain_id = d.id) AS article_count FROM seo_competitor_domains d ${whereSql} ORDER BY d.appearances DESC, d.domain LIMIT ? OFFSET ?`,
    )
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  return ok(pageResult(rows.results, totalRow?.c ?? 0, page, limit));
}

export async function POST(req: Request) {
  const g = await guard("seo", "write");
  if ("res" in g) return g.res;
  const { db, user } = g;
  const body = await parseBody(req);
  if (!body) return fail("BAD_BODY", "请求体须为 JSON 对象", 400);
  const domain = asStr(body.domain).toLowerCase();
  const label = asStr(body.label) || "competitor";
  const notes = asStr(body.notes);
  if (!domain || !isBareDomain(domain)) return fail("BAD_DOMAIN", "域名格式不正确（须为裸域名，如 example.com）", 400);
  if (!LABELS.includes(label as (typeof LABELS)[number])) return fail("BAD_LABEL", "标注不合法", 400);
  if (label === "excluded" && !notes) return fail("REASON_REQUIRED", "标注为排除时须填写理由", 400);

  const exists = await db
    .prepare("SELECT id FROM seo_competitor_domains WHERE domain = ?")
    .bind(domain)
    .first<{ id: string }>();
  if (exists) return fail("DUPLICATE", "该域名已在库中", 409);

  const id = newId("seocomp");
  const now = nowIso();
  try {
    await db
      .prepare(
        "INSERT INTO seo_competitor_domains (id, domain, first_seen_at, appearances, label, notes, is_active, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?, 1, ?, ?)",
      )
      .bind(id, domain, now, label, notes, now, now)
      .run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("DUPLICATE", "该域名已在库中", 409);
    throw e;
  }
  const row = await db
    .prepare("SELECT * FROM seo_competitor_domains WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  await audit(db, user, "seo.competitor.create", "seo_competitor_domain", id, null, row, req);
  return ok(row, 201);
}
