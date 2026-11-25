/**
 * JB8.ai — 后台管理 API 共享辅助（仅供 app/api/admin/** 使用）。
 * 约定：统一信封 {ok:true,data} / {ok:false,error:{code,message}}；
 * 写接口一律 requireAdmin(权限) + writeAudit；列表服务端分页/搜索/筛选。
 */
import { NextResponse } from "next/server";
import { requireAdmin, type AdminUser } from "@/lib/auth";
import { newId, nowIso, type D1Like } from "@/lib/d1";
import { writeAudit } from "@/lib/audit";

export type Guard = { db: D1Like; user: AdminUser };

export function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}

export function fail(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

/** 鉴权守卫：失败时返回可直接 return 的 Response。 */
export async function guard(
  permission?: string,
): Promise<Guard | { res: NextResponse }> {
  const r = await requireAdmin(permission);
  if ("error" in r) {
    const code = r.status === 401 ? "UNAUTHENTICATED" : r.status === 403 ? "FORBIDDEN" : "DB_UNAVAILABLE";
    return { res: fail(code, r.error, r.status) };
  }
  return r;
}

/** 仅 super_admin 可用的守卫。 */
export async function guardSuperAdmin(): Promise<Guard | { res: NextResponse }> {
  const g = await guard();
  if ("res" in g) return g;
  if (g.user.role !== "super_admin") return { res: fail("FORBIDDEN", "仅超级管理员可操作", 403) };
  return g;
}

export function pageParams(sp: URLSearchParams): { page: number; limit: number; offset: number } {
  const page = Math.max(1, Number(sp.get("page") ?? "1") || 1);
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit") ?? "20") || 20));
  return { page, limit, offset: (page - 1) * limit };
}

export function pageResult<T>(items: T[], total: number, page: number, limit: number) {
  return { items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
}

export async function parseBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const b = (await req.json()) as unknown;
    return b !== null && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function asStr(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}
export function asInt(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}
export function asBool(v: unknown, fallback = false): boolean {
  if (typeof v === "boolean") return v;
  if (v === 1 || v === "1" || v === "true") return true;
  if (v === 0 || v === "0" || v === "false") return false;
  return fallback;
}

export function isHttpUrl(s: string): boolean {
  if (!s) return false;
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}
export function isSlug(s: string): boolean {
  return /^[a-z0-9][a-z0-9_-]*$/.test(s);
}
export function isEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}
/** 密码强度：≥8 位且含字母与数字。 */
export function strongPassword(s: string): boolean {
  return s.length >= 8 && /[A-Za-z]/.test(s) && /[0-9]/.test(s);
}

export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "";
}

export async function audit(
  db: D1Like,
  user: AdminUser,
  action: string,
  entity: string,
  entityId: string,
  before: unknown,
  after: unknown,
  req?: Request,
): Promise<void> {
  try {
    await writeAudit(db, { id: user.id, email: user.email }, action, entity, entityId, before, after, req ? clientIp(req) : "");
  } catch {
    // 审计写入失败不阻塞主操作（主操作已完成）；失败会在服务端日志中可见。
  }
}

export { newId, nowIso };

/**
 * 平台排序冲突自动顺移：把同分类 sort_order >= target 的其他项整体 +1。
 * 两阶段更新（先 +10000 再 -9999）避免 UNIQUE(category, sort_order)
 * 在逐行更新时中途冲突。
 */
export async function shiftPlatformSort(
  db: D1Like,
  category: string,
  target: number,
  excludeId?: string,
): Promise<void> {
  const where = excludeId
    ? "category = ? AND sort_order >= ? AND deleted_at IS NULL AND id != ?"
    : "category = ? AND sort_order >= ? AND deleted_at IS NULL";
  const args: unknown[] = excludeId ? [category, target, excludeId] : [category, target];
  await db
    .prepare(`UPDATE platforms SET sort_order = sort_order + 10000 WHERE ${where}`)
    .bind(...args)
    .run();
  await db
    .prepare(`UPDATE platforms SET sort_order = sort_order - 9999 WHERE category = ? AND sort_order >= ? AND deleted_at IS NULL`)
    .bind(category, target + 10000)
    .run();
}

export async function nextPlatformSort(db: D1Like, category: string): Promise<number> {
  const row = await db
    .prepare("SELECT COALESCE(MAX(sort_order), 0) AS m FROM platforms WHERE category = ? AND deleted_at IS NULL")
    .bind(category)
    .first<{ m: number }>();
  return (row?.m ?? 0) + 10;
}

/** 统一的 D1 唯一冲突 → 409 映射（slug/code 重复时用）。 */
export function isUniqueViolation(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e);
  return /UNIQUE constraint failed/i.test(msg);
}
