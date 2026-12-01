/**
 * GET /api/community/search?q=&limit= — 站内搜索（D1 LIKE 全文搜索，即时可查新帖）。
 * Google 搜索为辅：启用时仅返回 Google CSE 跳转链接（url）；未启用时只返回
 * 站内结果，google 字段为 null。任何情况下都不返回配置状态、密钥名、
 * 环境变量名或提示文案。limit（1–50，默认 20）供站内搜索页按后台
 * search_limit_community 传入（G8）。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getCommunitySettings, publicPostRow } from "@/lib/community";
import { applyPostDisplayOverrides } from "../../_lib/display-overrides";

export const dynamic = "force-dynamic";

function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}
function fail(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export async function GET(req: Request) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") ?? "").trim();
  if (!q || q.length > 100) return fail("VALIDATION", "搜索关键词不能为空且不超过 100 字", 400);
  const limitRaw = Number(sp.get("limit") ?? "20");
  const limit = Number.isInteger(limitRaw) && limitRaw >= 1 && limitRaw <= 50 ? limitRaw : 20;
  const like = `%${q}%`;
  const { results } = await db
    .prepare(
      `SELECT * FROM community_posts
        WHERE status = 'published' AND deleted_at IS NULL
          AND (title LIKE ? OR body LIKE ? OR tags LIKE ?)
        ORDER BY pinned_home DESC, created_at DESC LIMIT ?`,
    )
    .bind(like, like, like, limit)
    .all<Record<string, unknown>>();
  const settings = await getCommunitySettings(db);
  const items = results.map(publicPostRow);
  await applyPostDisplayOverrides(db, items);
  return ok({
    items,
    google:
      settings.googleCseConfigured && settings.googleCseId
        ? { url: `https://cse.google.com/cse?cx=${encodeURIComponent(settings.googleCseId)}&q=${encodeURIComponent(q)}` }
        : null,
  });
}
