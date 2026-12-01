/**
 * POST /api/community/translate — UGC 帖子翻译（P1 L-2，公开只读操作）。
 *
 * 体：{ postId, target }；target 为界面语言（zh-CN / en，及其他 9 语言）。
 * 走 lib/translate.ts translateEntity（MyMemory 免费接口 + D1 缓存）：
 * 同一帖子同一目标语言已有 done 缓存时直接复用，不调接口、不耗配额；
 * 源文截断到标题 120 字 + 正文前 2000 字（免费额度约 5000 字符/天，
 * 超限时返回 503 TRANSLATE_FAILED，前台显示通用失败文案）。
 * 与界面同语言的帖子直接返回原文，不建翻译任务。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { getPostById } from "@/lib/community";
import { isSupportedTranslationLocale, translateEntity } from "@/lib/translate";

export const dynamic = "force-dynamic";

function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}
function fail(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

const MAX_BODY_CHARS = 2000;

export async function POST(req: Request) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  }
  const postId = typeof body.postId === "string" ? body.postId.trim() : "";
  const target = typeof body.target === "string" ? body.target.trim() : "";
  if (!postId) return fail("VALIDATION", "postId 不能为空", 400);
  if (!isSupportedTranslationLocale(target)) return fail("VALIDATION", "目标语言不支持", 400);
  const post = await getPostById(db, postId);
  if (!post || post.status !== "published") return fail("NOT_FOUND", "内容不存在或已被删除", 404);
  const sourceLocale = post.locale || "zh-CN";
  if (sourceLocale === target) {
    return ok({ title: post.title, body: post.body, sourceLocale, targetLocale: target, cached: true });
  }
  const titleText = post.title.slice(0, 120);
  const bodyText = post.body.slice(0, MAX_BODY_CHARS);
  const [titleRes, bodyRes] = await Promise.all([
    translateEntity(db, {
      entity: "community_post",
      entityId: post.id,
      field: "title",
      sourceLocale,
      targetLocale: target,
      sourceText: titleText,
    }),
    translateEntity(db, {
      entity: "community_post",
      entityId: post.id,
      field: "body",
      sourceLocale,
      targetLocale: target,
      sourceText: bodyText,
    }),
  ]);
  if (titleRes.status === "failed" || bodyRes.status === "failed") {
    return fail("TRANSLATE_FAILED", titleRes.error ?? bodyRes.error ?? "翻译失败", 503);
  }
  return ok({
    title: titleRes.translatedText,
    body: bodyRes.translatedText,
    sourceLocale,
    targetLocale: target,
    cached: titleRes.cached && bodyRes.cached,
  });
}
