import { getDb, newId, nowIso, seedIfEmpty } from "@/lib/d1";
import { hashPassword } from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { fail, ok, parseBody, asStr, isEmail, strongPassword, clientIp } from '../_lib';

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/setup — 是否需要首次建号（admin_users 为空时 true）。
 * POST /api/admin/setup — 仅当 admin_users 为空时创建首个 super_admin，
 * 之后一律 403。密码强度 ≥8 位含字母数字，绝无写死默认密码。
 */
export async function GET() {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通（D1 未配置）", 503);
  const row = await db.prepare("SELECT COUNT(*) AS n FROM admin_users").first<{ n: number }>();
  return ok({ setupNeeded: (row?.n ?? 0) === 0 });
}

export async function POST(req: Request) {
  const db = getDb();
  if (!db) return fail("DB_UNAVAILABLE", "数据库未接通（D1 未配置）", 503);
  const count = await db.prepare("SELECT COUNT(*) AS n FROM admin_users").first<{ n: number }>();
  if ((count?.n ?? 0) > 0) return fail("FORBIDDEN", "已存在管理员账号，首次建号入口已关闭", 403);
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const email = asStr(body.email).toLowerCase();
  const displayName = asStr(body.display_name) || asStr(body.displayName);
  const password = typeof body.password === "string" ? body.password : "";
  if (!isEmail(email)) return fail("VALIDATION", "邮箱格式不正确", 400);
  if (!displayName) return fail("VALIDATION", "显示名称为必填", 400);
  if (!strongPassword(password)) return fail("VALIDATION", "密码至少 8 位且须同时包含字母与数字", 400);
  try {
    await seedIfEmpty(db);
  } catch {
    // 种子失败不阻塞建号（平台种子与管理员无关）。
  }
  const { hash, salt } = await hashPassword(password);
  const id = newId("admin");
  const now = nowIso();
  await db
    .prepare("INSERT INTO admin_users (id, email, display_name, password_hash, password_salt, role, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'super_admin', 'active', ?, ?)")
    .bind(id, email, displayName, hash, salt, now, now)
    .run();
  await writeAudit(db, { id, email }, "admin.setup", "admin_users", id, null, { email, role: "super_admin" }, clientIp(req));
  return ok({ user: { id, email, display_name: displayName, role: "super_admin", status: "active", created_at: now, last_login_at: null } }, 201);
}
