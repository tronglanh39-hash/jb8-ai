import { getFullMatrix } from "@/lib/auth";
import {
  PERMISSION_LABELS,
  ROLE_LABELS,
  ROLE_MATRIX_MODULES,
  codeMatrix,
  type AdminRole,
  type RoleMatrix,
} from "@/lib/role-permissions";
import { audit, fail, guard, guardSuperAdmin, ok, parseBody, nowIso } from "../_lib";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/role-permissions — 角色权限矩阵（任意登录管理员可读）。
 * 返回 5 角色 × 12 模块的读/写矩阵；source 为 "db"（D1 role_permissions 表，
 * 迁移 068）或 "code"（表未建/未种子时回退 lib/role-permissions.ts 代码矩阵）。
 */
export async function GET() {
  const g = await guard();
  if ("res" in g) return g.res;
  const { matrix, source } = await getFullMatrix(g.db);
  return ok({
    roles: Object.keys(ROLE_LABELS) as AdminRole[],
    modules: ROLE_MATRIX_MODULES,
    roleLabels: ROLE_LABELS,
    moduleLabels: PERMISSION_LABELS,
    matrix,
    source,
  });
}

function isMatrixCell(v: unknown): v is { read: boolean; write: boolean } {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const c = v as Record<string, unknown>;
  return typeof c.read === "boolean" && typeof c.write === "boolean";
}

/**
 * PUT /api/admin/role-permissions — 全量保存矩阵（仅 super_admin）。
 * 体：{ matrix: { [role]: { [module]: { read, write } } } }。
 * 规则：写蕴含读（write=true 时 read 强制 true）；super_admin 强制全部读+写
 * （提交值忽略，防锁死）；只存有权限的行（稀疏存储，无行 = 无权限）。
 * 保存后下一请求即生效（lib/auth.ts 每次鉴权读库）；写一条审计记录。
 */
export async function PUT(req: Request) {
  const g = await guardSuperAdmin();
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  const input = body?.matrix as Record<string, Record<string, unknown>> | undefined;
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return fail("VALIDATION", "请求体须为 { matrix: { 角色: { 模块: { read, write } } } }", 400);
  }
  const roles = Object.keys(ROLE_LABELS) as AdminRole[];
  const next: RoleMatrix = codeMatrix();
  for (const role of Object.keys(input)) {
    if (!(roles as string[]).includes(role)) {
      return fail("VALIDATION", `未知角色：${role}`, 400);
    }
    const row = input[role];
    if (!row || typeof row !== "object" || Array.isArray(row)) {
      return fail("VALIDATION", `角色 ${role} 的值须为对象`, 400);
    }
    for (const mod of Object.keys(row)) {
      if (!ROLE_MATRIX_MODULES.includes(mod)) {
        return fail("VALIDATION", `未知模块：${mod}`, 400);
      }
      const cell = row[mod];
      if (!isMatrixCell(cell)) {
        return fail("VALIDATION", `角色 ${role} 模块 ${mod} 的值须为 { read, write }`, 400);
      }
      // 写蕴含读；super_admin 行下面统一强制全通，这里先按提交值归一化。
      next[role as AdminRole][mod] = { read: cell.read || cell.write, write: cell.write };
    }
  }
  // super_admin 强制全部读+写（不可改，防把自己锁在门外）。
  for (const mod of ROLE_MATRIX_MODULES) {
    next.super_admin[mod] = { read: true, write: true };
  }

  const before = (await getFullMatrix(g.db)).matrix;
  try {
    await g.db.prepare("DELETE FROM role_permissions").run();
    const now = nowIso();
    for (const role of roles) {
      for (const mod of ROLE_MATRIX_MODULES) {
        const cell = next[role][mod];
        if (!cell.read && !cell.write) continue;
        await g.db
          .prepare(
            "INSERT INTO role_permissions (role, module, can_read, can_write, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)",
          )
          .bind(role, mod, cell.read ? 1 : 0, cell.write ? 1 : 0, now, g.user.email)
          .run();
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/no such table/i.test(msg)) {
      return fail("DB_UNAVAILABLE", "权限矩阵表尚未就绪（迁移 068 未应用），请先执行迁移", 503);
    }
    throw e;
  }
  await audit(g.db, g.user, "role_permissions.update", "role_permissions", "matrix", before, next, req);
  return ok({ matrix: next, source: "db" as const });
}
