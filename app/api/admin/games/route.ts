/**
 * /api/admin/games — JB8 游戏后台管理（fun-removal 阶段 3，迁移 089）。
 * 权限：guard("games")；迁移 089 种子 role_permissions 的 games 行
 * （operator / super_admin 读+写），应用迁移后即生效，无须改代码矩阵。
 * 铁律：只录入真实游戏内容；play_url 留空时前台不显示试玩入口。
 */
import {
  guard, ok, fail, pageParams, pageResult, parseBody, asStr, asInt, asBool,
  isHttpUrl, isUniqueViolation, newId, nowIso, audit,
} from "../_lib";
import { isValidGameSlug } from "@/lib/games";

export const dynamic = "force-dynamic";

const SELECT =
  "id, slug, title, summary, description, rules, category_id, provider_id, status, featured, sort_order, play_url, logo_path, cover_color, published_at, created_by, updated_by, deleted_at, created_at, updated_at";

/** GET /api/admin/games — 列表：?q、?status、?category、?deleted、分页（含草稿/已下架）。 */
export async function GET(req: Request) {
  const g = await guard("games");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const q = asStr(sp.get("q"));
  const status = asStr(sp.get("status"));
  const category = asStr(sp.get("category"));
  const deleted = asStr(sp.get("deleted"));
  const conds: string[] = [deleted === "1" ? "deleted_at IS NOT NULL" : "deleted_at IS NULL"];
  const args: unknown[] = [];
  if (status && ["draft", "published", "archived"].includes(status)) {
    conds.push("status = ?");
    args.push(status);
  }
  if (category) {
    conds.push("category_id = ?");
    args.push(category);
  }
  if (q) {
    conds.push("(title LIKE ? OR slug LIKE ? OR summary LIKE ?)");
    args.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const where = `WHERE ${conds.join(" AND ")}`;
  const totalRow = await g.db.prepare(`SELECT COUNT(*) AS n FROM games ${where}`).bind(...args).first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT ${SELECT} FROM games ${where} ORDER BY sort_order ASC, created_at DESC LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();
  return ok(pageResult(results, totalRow?.n ?? 0, page, limit));
}

/** POST /api/admin/games — 新增游戏（默认 draft 草稿，须发布后才公开）。 */
export async function POST(req: Request) {
  const g = await guard("games", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const slug = asStr(body.slug);
  if (!isValidGameSlug(slug)) return fail("VALIDATION", "slug 须为小写字母、数字或连字符", 400);
  if (!asStr(body.title)) return fail("VALIDATION", "标题为必填", 400);
  const playUrl = asStr(body.play_url);
  if (playUrl && !isHttpUrl(playUrl)) return fail("VALIDATION", "试玩链接须为 http(s) URL，留空则不显示试玩入口", 400);
  const categoryId = asStr(body.category_id);
  const providerId = asStr(body.provider_id);
  const { db, user } = g;
  if (categoryId) {
    const cat = await db.prepare("SELECT id FROM game_categories WHERE id = ?").bind(categoryId).first();
    if (!cat) return fail("VALIDATION", "分类不存在", 400);
  }
  if (providerId) {
    const prov = await db.prepare("SELECT id FROM game_providers WHERE id = ?").bind(providerId).first();
    if (!prov) return fail("VALIDATION", "供应商不存在", 400);
  }
  const dup = await db.prepare("SELECT id FROM games WHERE slug = ? AND deleted_at IS NULL").bind(slug).first();
  if (dup) return fail("CONFLICT", `slug 已存在：${slug}`, 409);
  const id = newId("game");
  const now = nowIso();
  const row = {
    id, slug, title: asStr(body.title), summary: asStr(body.summary),
    description: asStr(body.description), rules: asStr(body.rules),
    category_id: categoryId, provider_id: providerId, status: "draft",
    featured: asBool(body.featured) ? 1 : 0, sort_order: asInt(body.sort_order, 0),
    play_url: playUrl, logo_path: asStr(body.logo_path),
    cover_color: asStr(body.cover_color) || "#7C5CFF",
  };
  try {
    await db.prepare(
      `INSERT INTO games (id, slug, title, summary, description, rules, category_id, provider_id, status, featured, sort_order, play_url, logo_path, cover_color, created_by, updated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(row.id, row.slug, row.title, row.summary, row.description, row.rules, row.category_id, row.provider_id, row.status, row.featured, row.sort_order, row.play_url, row.logo_path, row.cover_color, user.id, user.id, now, now).run();
  } catch (e) {
    if (isUniqueViolation(e)) return fail("CONFLICT", "slug 冲突，请重试", 409);
    throw e;
  }
  await audit(db, user, "game.create", "games", id, null, row, req);
  return ok({ ...row, status: "draft", published_at: null, created_at: now, updated_at: now }, 201);
}
