/**
 * JB8.ai — 后台管理 API 共享辅助（仅供 app/api/admin/** 使用）。
 * 约定：统一信封 {ok:true,data} / {ok:false,error:{code,message}}；
 * 写接口一律 guard(权限, "write") + writeAudit；列表服务端分页/搜索/筛选。
 */
import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { requireAdmin, type AdminUser } from "@/lib/auth";
import { newId, nowIso, type D1Like } from "@/lib/d1";
import { writeAudit } from "@/lib/audit";

export const ADMIN_LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"] as const;

/**
 * 首页立即生效（F 组 2026-11-26）：后台写接口改完首页可见数据
 * （平台/社区入口/官方帖/广告位 B/导航/排布/文案/系统设置）后调用，
 * 失效各语言首页 page + layout 缓存。首页 revalidate=60 只作兜底
 * （无主动失效时最迟 60 秒可见）；保存后下一请求即见新内容，不等 60 秒。
 * 页面缓存（2026-12-01）：根布局七路数据另走 unstable_cache（60 秒，
 * layout-data 标签；见 lib/site-config.ts / lib/legal-content.ts），
 * revalidatePath 管不到它，这里一并 revalidateTag("layout-data", { expire: 0 }) 失效，
 * 否则导航/文案/品牌主题等改动最迟 60 秒才同步。
 * 失败不抛错、不阻塞写操作（逐条 try/catch）。
 */
export function revalidateHome(): void {
  for (const l of ADMIN_LOCALES) {
    try {
      revalidatePath(`/${l}`, "page");
    } catch {
      // 缓存失效失败不阻塞保存。
    }
    try {
      revalidatePath(`/${l}`, "layout");
    } catch {
      // 同上。
    }
  }
  try {
    // Next 16 的 revalidateTag 须带第二参数（单参已废弃、tsc 会报错）：
    // { expire: 0 } = 下一请求阻塞重验证、直接返回新值（不等后台），
    // 即“改完立即生效”；用 "max" 反而会先返回一次旧值再后台刷新。
    revalidateTag("layout-data", { expire: 0 });
  } catch {
    // 同上（标签失效失败时布局数据仍按 60 秒兜底过期）。
  }
}

/**
 * 六维评测 hub 立即生效（迁移 066，最新动态）：动态导入/发布/下架/
 * 置顶/删除后调用，失效各语言 hub 页缓存；下一请求即见新内容。
 * 失败不抛错、不阻塞写操作（逐条 try/catch，与 revalidateHome 同约定）。
 */
export function revalidateEvaluationHub(): void {
  for (const l of ADMIN_LOCALES) {
    try {
      revalidatePath(`/${l}/evaluation`, "page");
    } catch {
      // 缓存失效失败不阻塞保存。
    }
  }
}

/**
 * 平台详情页立即生效（F 组 2026-11-27，migration-013）：
 * 详情页为 `revalidate = 60` 的短缓存，后台改动平台内容（详情三区、
 * Logo、链接）后，除首页外还须失效各语言详情页缓存，否则最迟 60 秒
 * 才同步。失败不抛错、不阻塞写操作。
 */
export function revalidatePlatformDetail(slug: string): void {
  for (const l of ADMIN_LOCALES) {
    try {
      revalidatePath(`/${l}/platform/${slug}`, "page");
    } catch {
      // 缓存失效失败不阻塞保存。
    }
  }
}

/**
 * 平台管理行读取（含 migration-013 的 logo_path_prev 列与 migration-015 的
 * is_adult 列；旧库回退到无这两列的查询，与 lib/content.ts 的 migration-006
 * 旧库回退同一做法）。返回行无 logo_path_prev / is_adult 键时，调用方须跳过
 * 回滚记录与成人标记更新（列未就绪）。
 * 回退分三级：全量 → 仅缺 is_adult（013 已应用、015 未应用的库，须保留
 * logo_path_prev，否则 Logo 替换不再记录上一地址）→ 两列皆缺。
 */
export const PLATFORM_ADMIN_SELECT =
  "id, slug, name, brand_name, category, tagline, description, official_url, affiliate_url, backup_url, brand_color, brand_color_verified, logo_path, logo_path_prev, logo_kind, logo_source, is_adult, featured, sort_order, active, deleted_at, created_at, updated_at";
export const PLATFORM_ADMIN_SELECT_NO_ADULT = PLATFORM_ADMIN_SELECT.replace(", is_adult", "");
export const PLATFORM_ADMIN_SELECT_NO_COLOR = PLATFORM_ADMIN_SELECT.replace(", brand_color_verified", "");
export const PLATFORM_ADMIN_SELECT_NO_ADULT_COLOR = PLATFORM_ADMIN_SELECT_NO_COLOR.replace(", is_adult", "");
export const PLATFORM_ADMIN_SELECT_LEGACY = PLATFORM_ADMIN_SELECT_NO_ADULT_COLOR.replace(", logo_path_prev", "");

export async function getPlatformAdminRow(db: D1Like, id: string): Promise<Record<string, unknown> | null> {
  let lastError: unknown = null;
  // 旧库列缺失时逐级回退：全列 → 无 is_adult → 无 brand_color_verified →
  // 两者皆无 → 两者皆无且无 logo_path_prev（migration-015/029 前的库）。
  for (const select of [PLATFORM_ADMIN_SELECT, PLATFORM_ADMIN_SELECT_NO_ADULT, PLATFORM_ADMIN_SELECT_NO_COLOR, PLATFORM_ADMIN_SELECT_NO_ADULT_COLOR, PLATFORM_ADMIN_SELECT_LEGACY]) {
    try {
      return await db
        .prepare(`SELECT ${select} FROM platforms WHERE id = ?`)
        .bind(id)
        .first<Record<string, unknown>>();
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

export type Guard = { db: D1Like; user: AdminUser };

export function ok(data: unknown, status = 200): NextResponse {
  return NextResponse.json({ ok: true, data }, { status });
}

export function fail(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message } }, { status });
}

/** 鉴权守卫：失败时返回可直接 return 的 Response。
 * action 默认 "read"（与现行语义一致）；写接口须传 "write"，此时按
 * 角色矩阵 can_write 校验（迁移 068，库表优先、缺表回退代码矩阵）：
 * 只读角色调写接口返回 403。无 permission 时只校验登录（自服务接口
 * 与个别手动角色校验的接口用；写接口应尽量带模块）。 */
export async function guard(
  permission?: string,
  action: "read" | "write" = "read",
): Promise<Guard | { res: NextResponse }> {
  const r = await requireAdmin(permission, action);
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
  // Cloudflare Workers 下真实客户端 IP 在 cf-connecting-ip；旧实现只读
  // x-forwarded-for，该头在 Workers 下常为空，导致审计/登录锁定入库
  // ip=""。优先 cf-connecting-ip，依次回退 x-forwarded-for 首项、x-real-ip
  //（与 lib/ads.ts getClientIp 同款口径）。
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() ?? "";
  const xr = req.headers.get("x-real-ip")?.trim();
  if (xr) return xr;
  return "";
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
