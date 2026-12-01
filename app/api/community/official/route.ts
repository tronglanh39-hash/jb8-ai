/** GET /api/community/official — 官方置顶帖（official=1，已发布；保留原发布时间/作者/来源）。 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { listOfficialPosts } from "@/lib/community";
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
  const limit = Math.min(20, Math.max(1, Number(new URL(req.url).searchParams.get("limit") ?? "10") || 10));
  const items = await listOfficialPosts(db, limit);
  await applyPostDisplayOverrides(db, items);
  return ok({ items });
}
