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
  operator: ["platforms", "fun_sites", "ads", "communities", "articles", "translations", "chains", "settings", "audit:read", "dashboard", "seo"],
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
