/**
 * 文章 CMS — 选题库（topics）。
 * 状态：idea / researching / drafting / review / published / dropped。
 */
import {
  guard, ok, fail, pageParams, pageResult, parseBody, asStr,
  newId, nowIso, audit,
} from "../_lib";
import { CMS_TOPIC_STATUSES } from "@/lib/cms-articles";

export const dynamic = "force-dynamic";

const SELECT = "id, title, category, angle, target_platform, keywords, intent, sources, status, assigned_to, due_date, created_by, created_at, updated_at";

/** GET /api/admin/cms-topics — ?status、?q、分页。 */
export async function GET(req: Request) {
  const g = await guard("articles");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const status = asStr(sp.get("status"));
  const q = asStr(sp.get("q"));
  const conds: string[] = [];
  const args: unknown[] = [];
  if (status) { conds.push("status = ?"); args.push(status); }
  if (q) { conds.push("(title LIKE ? OR keywords LIKE ? OR target_platform LIKE ?)"); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM cms_article_topics ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT ${SELECT} FROM cms_article_topics ${where} ORDER BY updated_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}

/** POST — 新建选题（默认 idea）。 */
export async function POST(req: Request) {
  const g = await guard("articles", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  if (!asStr(body.title)) return fail("VALIDATION", "title 为必填", 400);
  const status = asStr(body.status) || "idea";
  if (!(CMS_TOPIC_STATUSES as readonly string[]).includes(status)) {
    return fail("VALIDATION", `status 须为 ${CMS_TOPIC_STATUSES.join("、")}`, 400);
  }
  const { db, user } = g;
  const id = newId("cmstop");
  const now = nowIso();
  await db
    .prepare(
      `INSERT INTO cms_article_topics (id, title, category, angle, target_platform, keywords, intent, sources,
         status, assigned_to, due_date, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id, asStr(body.title), asStr(body.category) || "news", asStr(body.angle), asStr(body.target_platform),
      asStr(body.keywords), asStr(body.intent), asStr(body.sources), status, asStr(body.assigned_to),
      asStr(body.due_date) || null, user.id, now, now,
    )
    .run();
  await audit(db, user, "cms_topic.create", "cms_article_topics", id, null, { title: asStr(body.title), status }, req);
  return ok({ id, title: asStr(body.title), status, created_at: now }, 201);
}
