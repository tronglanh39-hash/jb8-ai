/**
 * GET /api/admin/community/settings — 趣社区设置（审核模式/屏蔽词/置顶横幅/Google CSE）。
 * POST — 更新设置；审核模式切换记审计日志，不影响已发帖子。
 */
import { guard, ok, fail, parseBody, asStr, asBool, audit, nowIso, revalidateHome} from "../../_lib";
import { getCommunitySettings } from "@/lib/community";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guard("communities");
  if ("res" in g) return g.res;
  return ok(await getCommunitySettings(g.db));
}

export async function POST(req: Request) {
  const g = await guard("communities", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const before = await getCommunitySettings(g.db);
  const reviewMode = asStr(body.review_mode);
  if (reviewMode && reviewMode !== "post" && reviewMode !== "pre") {
    return fail("VALIDATION", "review_mode 须为 post（先发后审）或 pre（先审后发）", 400);
  }
  const blockedWords = Array.isArray(body.blocked_words)
    ? (body.blocked_words as unknown[]).filter((w): w is string => typeof w === "string").map((w) => w.trim()).filter(Boolean).slice(0, 100)
    : before.blockedWords;
  const next = {
    reviewMode: (reviewMode || before.reviewMode) as "post" | "pre",
    blockedWords,
    bannerEnabled: body.banner_enabled === undefined ? before.bannerEnabled : asBool(body.banner_enabled),
    bannerTitle: body.banner_title === undefined ? before.bannerTitle : asStr(body.banner_title),
    bannerBody: body.banner_body === undefined ? before.bannerBody : asStr(body.banner_body),
    bannerImageUrl: body.banner_image_url === undefined ? before.bannerImageUrl : asStr(body.banner_image_url),
    bannerTargetUrl: body.banner_target_url === undefined ? before.bannerTargetUrl : asStr(body.banner_target_url),
    bannerShowDetail: body.banner_show_detail === undefined ? before.bannerShowDetail : asBool(body.banner_show_detail),
    bannerStartsAt: body.banner_starts_at === undefined ? before.bannerStartsAt : (asStr(body.banner_starts_at) || null),
    bannerEndsAt: body.banner_ends_at === undefined ? before.bannerEndsAt : (asStr(body.banner_ends_at) || null),
    googleCseId: body.google_cse_id === undefined ? before.googleCseId : asStr(body.google_cse_id),
    googleCseConfigured: body.google_cse_configured === undefined ? before.googleCseConfigured : asBool(body.google_cse_configured),
  };
  await g.db
    .prepare(
      `UPDATE community_settings SET review_mode = ?, blocked_words = ?, banner_enabled = ?, banner_title = ?, banner_body = ?,
       banner_image_url = ?, banner_target_url = ?, banner_show_detail = ?, banner_starts_at = ?, banner_ends_at = ?,
       google_cse_id = ?, google_cse_configured = ?, updated_at = ? WHERE id = 'default'`,
    )
    .bind(
      next.reviewMode, JSON.stringify(next.blockedWords), next.bannerEnabled ? 1 : 0,
      next.bannerTitle, next.bannerBody, next.bannerImageUrl, next.bannerTargetUrl,
      next.bannerShowDetail ? 1 : 0, next.bannerStartsAt, next.bannerEndsAt,
      next.googleCseId, next.googleCseConfigured ? 1 : 0, nowIso(),
    )
    .run();
  await audit(g.db, g.user, "community.settings.update", "community_settings", "default", before, next, req);
  revalidateHome();
  return ok(next);
}
