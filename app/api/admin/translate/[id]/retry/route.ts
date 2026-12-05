/**
 * POST /api/admin/translate/[id]/retry（管理员，权限 translations）
 * 重试一个 status='failed' 的翻译任务：重新调 MyMemory，成功改 done、
 * 失败仍为 failed（error 更新）。非 failed 的任务（done/reviewed/pending）
 * 不可重试；reviewed 的任务绝不被自动翻译覆盖。
 */
import { NextResponse } from "next/server";
import { fail } from "../../../_lib";
import { writeAudit } from "@/lib/audit";
import { requireAdmin } from "@/lib/auth";
import { getTranslationJob, runTranslationJob } from "@/lib/translate";

export const dynamic = "force-dynamic";

function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    ""
  );
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin("translations", "write");
  if ("error" in auth) {
    return fail("ERROR", auth.error , auth.status);
  }
  const { id } = await params;
  const job = await getTranslationJob(auth.db, id);
  if (!job) {
    return NextResponse.json({ ok: false, error: `翻译任务不存在：${id}` }, { status: 404 });
  }
  if (job.status !== "failed") {
    return NextResponse.json(
      { ok: false, error: { code: "ERROR", message: `只有 failed 的任务可以重试，当前状态为 ${job.status}` }, job },
      { status: 400 },
    );
  }
  const { job: finished, sync } = await runTranslationJob(auth.db, job.id);
  try {
    await writeAudit(
      auth.db,
      auth.user,
      "translate.retry",
      "translation_job",
      job.id,
      { status: "failed" },
      { status: finished.status, provider: finished.provider, sync },
      clientIp(request),
    );
  } catch (error) {
    console.warn(`[jb8 translate] 审计写失败：${error instanceof Error ? error.message : String(error)}`);
  }
  if (finished.status === "failed") {
    return NextResponse.json(
      { ok: false, error: { code: "ERROR", message: finished.error || "翻译失败" }, job: finished, sync },
      { status: 502 },
    );
  }
  return NextResponse.json({
    ok: true,
    job: finished,
    translatedText: finished.translated_text,
    provider: finished.provider,
    sync,
  });
}
