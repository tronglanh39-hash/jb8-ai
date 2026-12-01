/**
 * POST /api/uploads — 图片本地直传（A 组，2026-11-28）。
 * multipart/form-data：file（必填）+ purpose（post/article/ad，默认 post）。
 * 鉴权：社区登录用户（jb8-user Cookie）或管理员（jb8_admin_session）。
 * 校验：魔数定真实类型（只认 JPEG/PNG/WebP/GIF）、单文件上限后台可配、
 * 每用户每小时/每日上限防刷。成功后文件进 R2、元数据进 D1 uploads 表并记审计。
 * GET /api/uploads — 列出自己的上传（管理员可带 all=1 列全部）。
 */
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb, type D1Like } from "@/lib/d1";
import { getSessionUser as getAdminSessionUser, SESSION_COOKIE } from "@/lib/auth";
import { getSessionUser as getCommunitySessionUser } from "@/lib/community";
import { writeAudit } from "@/lib/audit";
import {
  countRecentUploads,
  buildUploadKey,
  getUploadConfig,
  getUploadsBucket,
  insertUpload,
  isUploadPurpose,
  uploadUrlForKey,
  validateUploadBytes,
  type UploadPurpose,
} from "@/lib/uploads";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}
function fail(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

export interface UploadActor {
  id: string;
  email: string;
  kind: "user" | "admin";
}

/** 社区用户优先，管理员其次；都未登录返回 null。 */
export async function getUploadActor(db: D1Like): Promise<UploadActor | null> {
  const user = await getCommunitySessionUser(db).catch(() => null);
  if (user) return { id: user.id, email: user.email, kind: "user" };
  const store = await cookies();
  const admin = await getAdminSessionUser(db, store.get(SESSION_COOKIE)?.value).catch(() => null);
  if (admin) return { id: admin.id, email: admin.email, kind: "admin" };
  return null;
}

export async function POST(req: Request) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const bucket = getUploadsBucket();
  if (!bucket) return fail("UPLOADS_UNAVAILABLE", "对象存储未开通：请先在 Cloudflare Dashboard 启用 R2 并创建 jb8-ai-uploads 桶", 503);
  const actor = await getUploadActor(db);
  if (!actor) return fail("UNAUTHENTICATED", "请先登录后再上传", 401);
  const config = await getUploadConfig(db);
  // 防刷：先查计数再接文件体（计数超限直接拒，不读大文件）。
  const counts = await countRecentUploads(db, actor.id);
  if (counts.hour >= config.maxUploadsPerHour) return fail("RATE_LIMITED", "上传太频繁，请稍后再试", 429);
  if (counts.day >= config.maxUploadsPerDay) return fail("RATE_LIMITED", "今日上传已达上限，请明天再试", 429);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("VALIDATION", "请求体须为 multipart/form-data", 400);
  }
  const purposeRaw = form.get("purpose");
  const purpose: UploadPurpose =
    typeof purposeRaw === "string" && isUploadPurpose(purposeRaw) ? purposeRaw : "post";
  const file = form.get("file");
  if (!file || typeof file === "string" || typeof (file as File).arrayBuffer !== "function") {
    return fail("VALIDATION", "请选择要上传的图片文件", 400);
  }
  const f = file as File;
  const bytes = new Uint8Array(await f.arrayBuffer());
  const checked = validateUploadBytes(bytes, config);
  if (!checked.ok) {
    const status = checked.code === "FILE_TOO_LARGE" ? 413 : 400;
    return fail(checked.code, checked.message, status);
  }
  const key = buildUploadKey(purpose, checked.mime);
  if (!key) return fail("INVALID_FILE_TYPE", "不支持的图片类型", 400);
  try {
    await bucket.put(key, bytes, { httpMetadata: { contentType: checked.mime, cacheControl: "public, max-age=31536000, immutable" } });
  } catch {
    return fail("UPLOAD_FAILED", "上传到对象存储失败，请重试", 502);
  }
  let rec;
  try {
    rec = await insertUpload(db, {
      ownerId: actor.id,
      ownerEmail: actor.email,
      ownerKind: actor.kind,
      r2Key: key,
      url: uploadUrlForKey(key),
      mime: checked.mime,
      sizeBytes: bytes.length,
      purpose,
      originalName: f.name.slice(0, 200),
    });
  } catch {
    // D1 写失败时清掉已上传的 R2 对象，不留孤儿文件。
    await bucket.delete(key).catch(() => undefined);
    return fail("DB_UNAVAILABLE", "上传记录写入失败，请重试", 503);
  }
  await writeAudit(db, { id: actor.id, email: actor.email }, "upload.create", "upload", rec.id, null, {
    purpose, mime: checked.mime, size_bytes: bytes.length, key,
  }).catch(() => undefined);
  return ok(
    { upload: { id: rec.id, url: rec.url, key: rec.r2Key, mime: rec.mime, size: rec.sizeBytes, purpose: rec.purpose, createdAt: rec.createdAt } },
    201,
  );
}

export async function GET(req: Request) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通", 503);
  const actor = await getUploadActor(db);
  if (!actor) return fail("UNAUTHENTICATED", "请先登录", 401);
  const sp = new URL(req.url).searchParams;
  const page = Math.max(1, Number(sp.get("page") ?? "1") || 1);
  const limit = Math.min(50, Math.max(1, Number(sp.get("limit") ?? "20") || 20));
  const offset = (page - 1) * limit;
  const all = sp.get("all") === "1" && actor.kind === "admin";
  const where = all ? "" : "WHERE owner_id = ?";
  const args: unknown[] = all ? [] : [actor.id];
  const totalRow = await db
    .prepare(`SELECT COUNT(*) AS n FROM uploads ${where}`)
    .bind(...args)
    .first<{ n: number }>()
    .catch(() => null);
  const rows = await db
    .prepare(
      `SELECT id, owner_id, owner_email, owner_kind, r2_key, url, mime, size_bytes, purpose, original_name, created_at
       FROM uploads ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    )
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>()
    .catch(() => ({ results: [] as Record<string, unknown>[] }));
  return ok({
    items: rows.results.map((r) => ({
      id: String(r.id), url: String(r.url), key: String(r.r2_key), mime: String(r.mime),
      size: Number(r.size_bytes ?? 0), purpose: String(r.purpose),
      originalName: String(r.original_name ?? ""), createdAt: String(r.created_at ?? ""),
      ownerEmail: all ? String(r.owner_email ?? "") : undefined,
    })),
    total: totalRow?.n ?? 0, page, limit,
  });
}
