/**
 * /api/admin/translate（管理员，权限 translations）
 *
 * GET  ?status=&entity=&target_locale=&limit=&offset= — 翻译任务列表。
 * POST { entity, entity_id, field, source_locale, target_locale, source_text }
 *   — 自动翻译：已 reviewed 的译文直接返回、不覆盖；已有 done 缓存直接复用；
 *     否则创建 translation_jobs 并调 MyMemory 翻译，成功记 done、失败记
 *     failed（可调 POST /api/admin/translate/[id]/retry 重试）。
 *     翻译失败时返回 502，但 job 已入库（含 job.id，可重试）。
 */
import { NextResponse } from "next/server";
import { fail } from "../_lib";
import { requireAdmin } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import {
  isSupportedTranslationLocale,
  listTranslationJobs,
  translateEntity,
} from "@/lib/translate";

export const dynamic = "force-dynamic";

function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    ""
  );
}

export async function GET(request: Request) {
  const auth = await requireAdmin("translations");
  if ("error" in auth) {
    return fail("ERROR", auth.error , auth.status);
  }
  const url = new URL(request.url);
  const jobs = await listTranslationJobs(auth.db, {
    status: url.searchParams.get("status") ?? undefined,
    entity: url.searchParams.get("entity") ?? undefined,
    targetLocale: url.searchParams.get("target_locale") ?? undefined,
    limit: Number(url.searchParams.get("limit") ?? 50),
    offset: Number(url.searchParams.get("offset") ?? 0),
  });
  return NextResponse.json({ ok: true, jobs });
}

export async function POST(request: Request) {
  const auth = await requireAdmin("translations", "write");
  if ("error" in auth) {
    return fail("ERROR", auth.error , auth.status);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("ERROR", "请求体须为 JSON" , 400);
  }
  const { entity, entity_id, field, source_locale, target_locale, source_text } =
    (body ?? {}) as {
      entity?: unknown;
      entity_id?: unknown;
      field?: unknown;
      source_locale?: unknown;
      target_locale?: unknown;
      source_text?: unknown;
    };
  if (typeof entity !== "string" || entity.trim() === "" || entity.length > 64) {
    return fail("ERROR", "entity 不能为空（不超过 64 字符）" , 400);
  }
  if (typeof entity_id !== "string" || entity_id.trim() === "") {
    return fail("ERROR", "entity_id 不能为空" , 400);
  }
  if (typeof field !== "string" || field.trim() === "" || field.length > 64) {
    return fail("ERROR", "field 不能为空（不超过 64 字符）" , 400);
  }
  if (typeof source_locale !== "string" || !isSupportedTranslationLocale(source_locale)) {
    return fail("ERROR", "source_locale 不在支持的 9 语言内", 400);
  }
  if (typeof target_locale !== "string" || !isSupportedTranslationLocale(target_locale)) {
    return fail("ERROR", "target_locale 不在支持的 9 语言内", 400);
  }
  if (source_locale === target_locale) {
    return fail("ERROR", "源语言与目标语言相同，无需翻译" , 400);
  }
  if (typeof source_text !== "string" || source_text.trim() === "") {
    return fail("ERROR", "source_text 不能为空" , 400);
  }
  if (source_text.length > 10000) {
    return fail("ERROR", "source_text 过长（不超过 10000 字符）" , 400);
  }

  const input = {
    entity: entity.trim(),
    entityId: entity_id.trim(),
    field: field.trim(),
    sourceLocale: source_locale,
    targetLocale: target_locale,
    sourceText: source_text,
  };
  try {
    const result = await translateEntity(auth.db, input);
    if (result.jobId && !result.cached) {
      try {
        await writeAudit(
          auth.db,
          auth.user,
          "translate.create",
          "translation_job",
          result.jobId,
          null,
          { ...input, status: result.status, provider: result.provider, sync: result.sync },
          clientIp(request),
        );
      } catch (error) {
        console.warn(`[jb8 translate] 审计写失败：${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (result.status === "failed") {
      return NextResponse.json(
        {
          ok: false,
          error: { code: "TRANSLATE_FAILED", message: result.error || "翻译失败" },
          job: { id: result.jobId, status: "failed", error: result.error },
          provider: result.provider,
          retry: `/api/admin/translate/${result.jobId}/retry`,
          sync: result.sync,
        },
        { status: 502 },
      );
    }
    return NextResponse.json({
      ok: true,
      job: { id: result.jobId, status: "done" },
      translatedText: result.translatedText,
      cached: result.cached,
      fromReviewed: result.fromReviewed,
      provider: result.provider,
      sync: result.sync,
    });
  } catch (error) {
    return fail("ERROR", error instanceof Error ? error.message : "翻译失败", 502);
  }
}
