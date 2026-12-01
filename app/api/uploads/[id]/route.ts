/**
 * GET /api/uploads/[id] — 上传元数据（仅本人或管理员）。
 * DELETE /api/uploads/[id] — 删除上传：鉴权（本人或管理员），同时清
 * R2 对象与 D1 记录并记审计；R2 对象已不存在时仍删 D1 记录（不 500）。
 */
import { NextResponse } from "next/server";
import { getDb } from "@/lib/d1";
import { writeAudit } from "@/lib/audit";
import { deleteUploadRow, getUploadById, getUploadsBucket } from "@/lib/uploads";
import { getUploadActor } from "../route";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}
function fail(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const actor = await getUploadActor(db);
  if (!actor) return fail("UNAUTHENTICATED", "请先登录", 401);
  const { id } = await ctx.params;
  const rec = await getUploadById(db, id);
  if (!rec) return fail("NOT_FOUND", "上传记录不存在", 404);
  if (actor.kind !== "admin" && rec.ownerId !== actor.id) return fail("FORBIDDEN", "无权查看该上传", 403);
  return ok({ upload: { id: rec.id, url: rec.url, key: rec.r2Key, mime: rec.mime, size: rec.sizeBytes, purpose: rec.purpose, createdAt: rec.createdAt } });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const actor = await getUploadActor(db);
  if (!actor) return fail("UNAUTHENTICATED", "请先登录", 401);
  const { id } = await ctx.params;
  const rec = await getUploadById(db, id);
  if (!rec) return fail("NOT_FOUND", "上传记录不存在", 404);
  if (actor.kind !== "admin" && rec.ownerId !== actor.id) return fail("FORBIDDEN", "只能删除自己的上传", 403);
  const bucket = getUploadsBucket();
  if (bucket) await bucket.delete(rec.r2Key).catch(() => undefined);
  await deleteUploadRow(db, id);
  await writeAudit(db, { id: actor.id, email: actor.email }, "upload.delete", "upload", id, { key: rec.r2Key }, null).catch(() => undefined);
  return ok({ deleted: true, id });
}
