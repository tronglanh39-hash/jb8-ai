/**
 * 文章 CMS — 公开浏览计数。
 * POST /api/cms-articles/[slug]/view：仅累加 view_count 与当日统计行，
 * 沿用现有 /api/track/click 的口径（无鉴权、只计数、不审计、不存原始 IP）。
 */
import { NextResponse } from "next/server";
import { getDb, nowIso } from "@/lib/d1";

export const dynamic = "force-dynamic";

/** POST /api/cms-articles/[slug]/view */
export async function POST(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const db = getDb();
  if (!db) return NextResponse.json({ ok: false, error: { code: "DB_UNAVAILABLE", message: "数据库未接通" } }, { status: 503 });
  const row = await db
    .prepare("SELECT id FROM cms_articles WHERE slug = ? AND status = 'published'")
    .bind(slug)
    .first<{ id: string }>();
  if (!row) return NextResponse.json({ ok: false, error: { code: "NOT_FOUND", message: "文章不存在或未发布" } }, { status: 404 });
  const today = new Date().toISOString().slice(0, 10);
  await db.prepare("UPDATE cms_articles SET view_count = view_count + 1 WHERE id = ?").bind(row.id).run();
  await db
    .prepare(
      `INSERT INTO cms_article_stats (article_id, date, views, clicks, updated_at) VALUES (?, ?, 1, 0, ?)
       ON CONFLICT(article_id, date) DO UPDATE SET views = views + 1, updated_at = excluded.updated_at`,
    )
    .bind(row.id, today, nowIso())
    .run();
  return NextResponse.json({ ok: true, data: { slug, counted: true } });
}
