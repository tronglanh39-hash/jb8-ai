/**
 * JB8.ai — 管理员角色权限（单一事实来源，客户端安全：无 next/headers、无 D1）。
 *
 * 原来权限有三份互不一致的拷贝：
 * - lib/auth.ts ROLE_PERMISSIONS（真实生效，服务端鉴权用）；
 * - lib/admin.ts PERMISSIONS（旧角色 admin/editor/viewer，根本不存在于系统）；
 * - app/admin/audit/page.tsx ROLE_ROWS（写死中文描述，会随真实权限漂移）。
 * 现以本文件为准：lib/auth.ts 与 lib/admin.ts 均从这里导入，
 * 权限日志页直接从这里渲染矩阵，不再手写描述。
 */
export type AdminRole = "super_admin" | "operator" | "ad_operator" | "editor" | "analyst";

export const ROLE_PERMISSIONS: Record<AdminRole, string[]> = {
  super_admin: ["*"],
  operator: ["platforms", "fun_sites", "ads", "communities", "games", "articles", "translations", "chains", "settings", "audit:read", "dashboard", "seo"],
  ad_operator: ["ads", "affiliate", "dashboard"],
  editor: ["fun_sites", "articles", "translations", "dashboard", "seo"],
  analyst: ["dashboard"],
};

export const ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: "超级管理员",
  operator: "运营",
  ad_operator: "广告运营",
  editor: "编辑",
  analyst: "分析员（只读）",
};

/** 权限键 → 中文说明（权限日志矩阵展示用；键本身不变）。 */
export const PERMISSION_LABELS: Record<string, string> = {
  "*": "全部权限",
  platforms: "平台管理",
  fun_sites: "趣站",
  ads: "广告系统",
  communities: "社区生态",
  games: "JB8 游戏",
  articles: "文章 CMS",
  translations: "翻译",
  chains: "区块链 API",
  settings: "系统设置",
  "audit:read": "审计日志（只读）",
  dashboard: "总览",
  affiliate: "Affiliate",
  seo: "SEO 情报",
};

export function describePermissions(role: AdminRole): string {
  return (ROLE_PERMISSIONS[role] ?? []).map((p) => PERMISSION_LABELS[p] ?? p).join("、");
}

/**
 * 角色权限矩阵（迁移 068，D1 role_permissions 表）：
 * 角色 × 模块 × 动作（读 / 写）。表里只存“有权限”的行，无行 = 无权限。
 * 服务端判定见 lib/auth.ts：读库，表不存在或某角色无行时回退上面的代码矩阵，
 * 故迁移前后行为一致；后台改完下一请求即生效。
 */
export interface MatrixCell {
  read: boolean;
  write: boolean;
}

export type RoleMatrix = Record<AdminRole, Record<string, MatrixCell>>;

/** 矩阵模块清单：全仓 requireAdmin/guard 实际在用的 13 个权限键（audit:read 归为 audit 模块）。
 * communities 键保留（2026-12-05 趣社区下架协调人定）：它守卫保留的
 * /admin/communities 与 /admin/display-overrides，删了会 403；D1 行删掉
 * 后该模块即无权限，不回退代码矩阵。 */
export const ROLE_MATRIX_MODULES: string[] = [
  "dashboard",
  "platforms",
  "fun_sites",
  "communities",
  "games",
  "articles",
  "translations",
  "ads",
  "affiliate",
  "seo",
  "chains",
  "settings",
  "audit",
];

/** 空矩阵：全部角色 × 全部模块均无权限（API 补全缺失行时用）。 */
export function emptyMatrix(): RoleMatrix {
  const m = {} as RoleMatrix;
  for (const role of Object.keys(ROLE_PERMISSIONS) as AdminRole[]) {
    m[role] = {};
    for (const mod of ROLE_MATRIX_MODULES) m[role][mod] = { read: false, write: false };
  }
  return m;
}

/**
 * 代码矩阵 → D1 矩阵的等价转换（迁移 068 种子与回退逻辑共用）：
 * 不带 :read 后缀的键 → 读+写；"audit:read" → audit 模块只读；
 * super_admin（"*"）→ 全部模块读+写。
 */
export function codeRoleToMatrix(role: AdminRole): Record<string, MatrixCell> {
  const row: Record<string, MatrixCell> = {};
  for (const mod of ROLE_MATRIX_MODULES) row[mod] = { read: false, write: false };
  for (const key of ROLE_PERMISSIONS[role] ?? []) {
    if (key === "*") {
      for (const mod of ROLE_MATRIX_MODULES) row[mod] = { read: true, write: true };
      continue;
    }
    if (key.endsWith(":read")) {
      const mod = key.slice(0, -":read".length);
      if (row[mod]) row[mod] = { read: true, write: false };
      continue;
    }
    if (row[key]) row[key] = { read: true, write: true };
  }
  return row;
}

/** 全部角色的代码矩阵（等价转换后）。 */
export function codeMatrix(): RoleMatrix {
  const m = {} as RoleMatrix;
  for (const role of Object.keys(ROLE_PERMISSIONS) as AdminRole[]) m[role] = codeRoleToMatrix(role);
  return m;
}

/** 矩阵一行 → 展示文案（审计日志页用）：有权限的模块列出“读/写”或“只读”，无权限的不列。 */
export function describeMatrixRow(row: Record<string, MatrixCell>): string {
  const parts: string[] = [];
  for (const mod of ROLE_MATRIX_MODULES) {
    const cell = row[mod];
    if (!cell || (!cell.read && !cell.write)) continue;
    const label = PERMISSION_LABELS[mod] ?? mod;
    parts.push(cell.write ? `${label}（读/写）` : `${label}（只读）`);
  }
  return parts.join("、") || "无权限";
}
