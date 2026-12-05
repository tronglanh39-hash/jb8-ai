/**
 * GET /api/community/posts/[id] — 帖子详情（公开；记录去重浏览量）。
 * 未发布/待审帖仅作者本人与管理员可见（作者通过会话识别）。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import {
  clientIpFromHeaders,
  getPostById,
  getUserPostFlags,
  recordPostView,
  viewerHash,
} from "@/lib/community";
import { getUserLevel } from "@/lib/user-points";
import { getSessionUser } from "@/lib/user-auth";
import { applyPostDisplayOverrides } from "../../../_lib/display-overrides";

export const dynamic = "force-dynamic";

function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}
function fail(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const { id } = await params;
  const post = await getPostById(db, id);
  if (!post) return fail("NOT_FOUND", "帖子不存在", 404);
  const user = await getSessionUser(db);
  if (post.status !== "published" && (!user || user.id !== post.authorUserId)) {
    return fail("NOT_FOUND", "帖子不存在", 404);
  }
  const ip = clientIpFromHeaders(req);
  const ua = req.headers.get("user-agent") ?? "";
  const viewer = await viewerHash(ip, ua);
  const counted = post.status === "published" ? await recordPostView(db, id, viewer) : false;
  const fresh = counted ? await getPostById(db, id) : post;
  const flags = user ? await getUserPostFlags(db, id, user.id) : { liked: false, favorited: false, followed: false };
  const authorLevel = post.authorUserId ? await getUserLevel(db, post.authorUserId) : null;
  const postOut = { ...(fresh ?? post), ...flags };
  // 手动展示值优先于自动统计（浏览量等）。
  await applyPostDisplayOverrides(db, [postOut]);
  return ok({
    post: postOut,
    authorLevel: authorLevel ? { level: authorLevel.level, name: authorLevel.name, badge: authorLevel.badge } : null,
  });
}
