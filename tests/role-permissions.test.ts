/**
 * 角色权限矩阵（迁移 068 + 094）实测（vitest + node:sqlite 内存 D1 替身）。
 * 覆盖：GET 返回迁移种子矩阵（source=db）→ 代码回退（无表/空表时 source=code）→
 * PUT 校验（未知角色/模块/坏 cell 400）→ 写蕴含读归一化 → super_admin 强制全通 →
 * PUT 立即生效（GET 即见 + 审计 +1）→ 非 super_admin PUT 403 →
 * requireAdmin 读库判定（写撤销后写 403、读仍过；audit 只读通过、写拒绝）→
 * 某角色全清后不被代码矩阵“复活”。
 * 模式与 tests/evaluation-admin.test.ts 相同：直接调用路由处理器。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

vi.mock("next/headers", async () => {
  const m = await import("./fake-d1");
  return {
    cookies: async () => ({
      get: (name: string) => {
        const v = m.cookieJar.get(name);
        return v === undefined ? undefined : { value: v };
      },
      set: (name: string, value: string) => {
        m.cookieJar.set(name, value);
      },
    }),
  };
});

const { db, cookieJar, makeD1 } = await import("./fake-d1");
import { hashPassword, requireAdmin, getRoleMatrix, getFullMatrix } from "@/lib/auth";
import { newId } from "@/lib/d1";

const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
const json = (body: unknown, method = "POST") =>
  req("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const call = async (res: Promise<Response>) => {
  const r = await res;
  const body = (await r.json()) as {
    ok: boolean;
    data?: Record<string, unknown>;
    error?: { code: string; message: string };
  };
  return { status: r.status, body };
};
const count = (sql: string) => (db.prepare(sql).get() as { c: number }).c;

const SUPER = { email: "admin@test.local", password: "Test1234" };
const OPERATOR = { email: "operator@test.local", password: "Operator123" };

const loginAs = async (email: string, password: string) => {
  const login = await import("@/app/api/admin/auth/login/route");
  const r = await call(login.POST(json({ email, password })));
  expect(r.status).toBe(200);
};

describe("角色权限矩阵（迁移 068 + 094）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-068-role-permissions-20261201.sql"), "utf8"));
    // 趣社区下架阶段 2+3（2026-12-05）：迁移 089 补 games 两行（super_admin +
    // operator），否则库模式下无人有 games 权限、/admin/games 全员 403。
    // 生产库 089 已随 #16 应用、读回在位；本测试此前只种 068，故 super_admin
    // 的 games 断言失败，属测试层缺口（非生产缺口）。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-089-jb8-games-20261205.sql"), "utf8"));
    expect(count("SELECT COUNT(*) AS c FROM role_permissions")).toBe(34);
    const setup = await import("@/app/api/admin/setup/route");
    const r = await call(setup.POST(json({ email: SUPER.email, display_name: "Test Admin", password: SUPER.password })));
    expect(r.status).toBe(201);
    await loginAs(SUPER.email, SUPER.password);
    expect(cookieJar.get("jb8_admin_session")).toBeTruthy();
    // 再建一个 operator 账号（直接插库，setup 只允许首个 super_admin）。
    const { hash, salt } = await hashPassword(OPERATOR.password);
    db.prepare(
      "INSERT INTO admin_users (id, email, display_name, password_hash, password_salt, role, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'operator', 'active', datetime('now'), datetime('now'))",
    ).run(newId("admin"), OPERATOR.email, "Test Operator", hash, salt);
  });

  it("GET：返回迁移种子矩阵（source=db）", async () => {
    const route = await import("@/app/api/admin/role-permissions/route");
    const r = await call(route.GET());
    expect(r.status).toBe(200);
    const d = r.body.data as {
      roles: string[];
      modules: string[];
      matrix: Record<string, Record<string, { read: boolean; write: boolean }>>;
      source: string;
    };
    expect(d.source).toBe("db");
    expect(d.roles).toEqual(["super_admin", "operator", "ad_operator", "editor", "analyst"]);
    expect(d.modules).toHaveLength(13);
    expect(d.matrix.operator.platforms).toEqual({ read: true, write: true });
    expect(d.matrix.operator.audit).toEqual({ read: true, write: false });
    expect(d.matrix.operator.affiliate).toEqual({ read: false, write: false });
    expect(d.matrix.ad_operator).toMatchObject({
      ads: { read: true, write: true },
      affiliate: { read: true, write: true },
      dashboard: { read: true, write: true },
      platforms: { read: false, write: false },
    });
    expect(d.matrix.analyst.dashboard).toEqual({ read: true, write: true });
    expect(d.matrix.analyst.platforms).toEqual({ read: false, write: false });
    for (const mod of d.modules) {
      expect(d.matrix.super_admin[mod]).toEqual({ read: true, write: true });
    }
  });

  it("代码回退：无表/空表时 source=code，与现行代码矩阵一致", async () => {
    const fresh = new DatabaseSync(":memory:");
    const d1 = makeD1(fresh);
    const noTable = await getRoleMatrix(d1, "operator");
    expect(noTable.source).toBe("code");
    expect(noTable.matrix.platforms).toEqual({ read: true, write: true });
    expect(noTable.matrix.audit).toEqual({ read: true, write: false });
    const full = await getFullMatrix(d1);
    expect(full.source).toBe("code");
    expect(full.matrix.editor.seo).toEqual({ read: true, write: true });
    fresh.exec("CREATE TABLE role_permissions (role TEXT NOT NULL, module TEXT NOT NULL, can_read INTEGER NOT NULL DEFAULT 0, can_write INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (role, module))");
    const emptyTable = await getRoleMatrix(d1, "operator");
    expect(emptyTable.source).toBe("code");
  });

  it("GET 未登录 401", async () => {
    cookieJar.clear();
    const route = await import("@/app/api/admin/role-permissions/route");
    const r = await call(route.GET());
    expect(r.status).toBe(401);
    await loginAs(SUPER.email, SUPER.password);
  });

  it("PUT 校验：未知角色/模块/坏 cell 均为 400，不写库", async () => {
    const route = await import("@/app/api/admin/role-permissions/route");
    const before = count("SELECT COUNT(*) AS c FROM role_permissions");
    const badRole = await call(route.PUT(json({ matrix: { nobody: {} } }, "PUT")));
    expect(badRole.status).toBe(400);
    const badMod = await call(
      route.PUT(json({ matrix: { operator: { nope: { read: true, write: false } } } }, "PUT")),
    );
    expect(badMod.status).toBe(400);
    const badCell = await call(
      route.PUT(json({ matrix: { operator: { platforms: { read: "yes", write: false } } } }, "PUT")),
    );
    expect(badCell.status).toBe(400);
    expect(count("SELECT COUNT(*) AS c FROM role_permissions")).toBe(before);
  });

  it("PUT：写蕴含读归一化，super_admin 强制全通", async () => {
    const route = await import("@/app/api/admin/role-permissions/route");
    const cur = await call(route.GET());
    const matrix = (cur.body.data as { matrix: Record<string, Record<string, { read: boolean; write: boolean }>> }).matrix;
    // operator 平台只给写不给读 → 归一化为读+写；super_admin 全 false → 强制全 true。
    matrix.operator.platforms = { read: false, write: true };
    matrix.super_admin = Object.fromEntries(
      Object.keys(matrix.super_admin).map((m) => [m, { read: false, write: false }]),
    );
    const r = await call(route.PUT(json({ matrix }, "PUT")));
    expect(r.status).toBe(200);
    const saved = r.body.data as { matrix: typeof matrix };
    expect(saved.matrix.operator.platforms).toEqual({ read: true, write: true });
    for (const mod of Object.keys(saved.matrix.super_admin)) {
      expect(saved.matrix.super_admin[mod]).toEqual({ read: true, write: true });
    }
  });

  it("PUT 撤销 operator 平台写权限：GET 立即见效 + 审计 +1", async () => {
    const route = await import("@/app/api/admin/role-permissions/route");
    const auditBefore = count("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'role_permissions.update'");
    const cur = await call(route.GET());
    const matrix = (cur.body.data as { matrix: Record<string, Record<string, { read: boolean; write: boolean }>> }).matrix;
    matrix.operator.platforms = { read: true, write: false };
    const r = await call(route.PUT(json({ matrix }, "PUT")));
    expect(r.status).toBe(200);
    const after = await call(route.GET());
    const m = (after.body.data as { matrix: typeof matrix }).matrix;
    expect(m.operator.platforms).toEqual({ read: true, write: false });
    expect(count("SELECT COUNT(*) AS c FROM audit_logs WHERE action = 'role_permissions.update'")).toBe(auditBefore + 1);
    const row = db.prepare("SELECT entity, entity_id FROM audit_logs WHERE action = 'role_permissions.update' ORDER BY created_at DESC LIMIT 1").get() as { entity: string; entity_id: string };
    expect(row.entity).toBe("role_permissions");
    expect(row.entity_id).toBe("matrix");
  });

  it("requireAdmin 读库判定：写撤销后写 403、读仍过；audit 只读通过、写拒绝", async () => {
    await loginAs(OPERATOR.email, OPERATOR.password);
    const w = await requireAdmin("platforms", "write");
    expect("error" in w && w.status).toBe(403);
    const r = await requireAdmin("platforms");
    expect("error" in r).toBe(false);
    const auditRead = await requireAdmin("audit");
    expect("error" in auditRead).toBe(false);
    const auditWrite = await requireAdmin("audit", "write");
    expect("error" in auditWrite && auditWrite.status).toBe(403);
    await loginAs(SUPER.email, SUPER.password);
    // 30s：requireAdmin 读库 + 登录，全量并行负载下偶超默认 5s，断言本身不变。
  }, 30000);

  it("PUT 非 super_admin 403，不写库", async () => {
    await loginAs(OPERATOR.email, OPERATOR.password);
    const route = await import("@/app/api/admin/role-permissions/route");
    const before = count("SELECT COUNT(*) AS c FROM role_permissions");
    const cur = await call(route.GET());
    expect(cur.status).toBe(200);
    const matrix = (cur.body.data as { matrix: Record<string, Record<string, { read: boolean; write: boolean }>> }).matrix;
    const r = await call(route.PUT(json({ matrix }, "PUT")));
    expect(r.status).toBe(403);
    expect(count("SELECT COUNT(*) AS c FROM role_permissions")).toBe(before);
    await loginAs(SUPER.email, SUPER.password);
  });

  it("某角色全清后不被代码矩阵“复活”", async () => {
    const route = await import("@/app/api/admin/role-permissions/route");
    const cur = await call(route.GET());
    const matrix = (cur.body.data as { matrix: Record<string, Record<string, { read: boolean; write: boolean }>> }).matrix;
    matrix.operator = Object.fromEntries(
      Object.keys(matrix.operator).map((m) => [m, { read: false, write: false }]),
    );
    const r = await call(route.PUT(json({ matrix }, "PUT")));
    expect(r.status).toBe(200);
    const after = await call(route.GET());
    const d = after.body.data as { source: string; matrix: typeof matrix };
    expect(d.source).toBe("db");
    for (const mod of Object.keys(d.matrix.operator)) {
      expect(d.matrix.operator[mod]).toEqual({ read: false, write: false });
    }
    await loginAs(OPERATOR.email, OPERATOR.password);
    const denied = await requireAdmin("platforms");
    expect("error" in denied && denied.status).toBe(403);
    await loginAs(SUPER.email, SUPER.password);
    // 恢复 operator 种子（platforms 读+写、audit 只读），保持库状态干净。
    const cur2 = await call(route.GET());
    const m2 = (cur2.body.data as { matrix: typeof matrix }).matrix;
    m2.operator.platforms = { read: true, write: true };
    m2.operator.audit = { read: true, write: false };
    const restore = await call(route.PUT(json({ matrix: m2 }, "PUT")));
    expect(restore.status).toBe(200);
    // 30s：用例内动态 import 角色权限路由，全量并行负载下转换偶超默认 5s，断言本身不变。
  }, 30000);
});
