/**
 * lib/admin.ts — JB8.ai 后台菜单、角色权限矩阵、审计日志
 *
 * 依据：需求书第 12 节（后台管理）与第 14 节（admin_roles /
 * admin_audit_logs 表）、第 15 节（RLS、服务端鉴权、操作日志）。
 *
 * 注意：当前后台为演示后台，不做真实鉴权。生产必须接 Supabase Auth +
 * RLS，见 docs/ADMIN_INIT.md。auditLog() 目前只写服务端内存，
 * 真实入库替换点：INSERT INTO admin_audit_logs
 *   (actor_id, action, detail, created_at)，并由 RLS 限制只有管理员可读。
 */

export interface AdminMenuItem {
  slug: string;
  label: string;
  href: string;
  /** 菜单图标用文字表示（不引入图标库依赖） */
  icon: string;
  description: string;
}

/**
 * 后台一级菜单（需求书第 12 节）。语言 SEO 与权限日志有独立页面
 *（app/admin/seo、app/admin/audit），避免菜单指向不存在的路由。
 */
export const ADMIN_MENU: AdminMenuItem[] = [
  { slug: "overview", label: "总览", href: "/admin", icon: "总", description: "流量、用户、点击、广告、收入概览" },
  { slug: "users", label: "用户与登录", href: "/admin/users", icon: "用", description: "用户状态、Google / Telegram 配置、账号安全" },
  { slug: "platforms", label: "平台管理", href: "/admin/platforms", icon: "平", description: "CEX、DEX、Casino 分类、Logo、链接、排序、上下线" },
  { slug: "communities", label: "社区生态", href: "/admin/communities", icon: "社", description: "八个社交入口、账号链接、图标、排序、启用状态" },
  { slug: "sites", label: "趣站资讯", href: "/admin/sites", icon: "趣", description: "分类、内容、投稿审核、评论举报、文章发布" },
  { slug: "ads", label: "广告系统", href: "/admin/ads", icon: "广", description: "广告位、广告主、素材、活动、排期、定向、统计、账单" },
  { slug: "affiliate", label: "Affiliate", href: "/admin/affiliate", icon: "推", description: "推广链接、渠道、点击追踪、回传记录" },
  { slug: "chains", label: "区块链 API", href: "/admin/chains", icon: "链", description: "五链数据源、密钥配置、额度、状态、错误日志" },
  { slug: "seo", label: "语言 SEO", href: "/admin/seo", icon: "语", description: "翻译、标题、描述、hreflang、sitemap" },
  { slug: "audit", label: "权限日志", href: "/admin/audit", icon: "志", description: "角色权限、管理员、敏感操作审计日志" },
  { slug: "settings", label: "系统设置", href: "/admin/settings", icon: "设", description: "备份、监控、通知、环境配置" },
];

export const ROLES = ["admin", "editor", "viewer"] as const;
export type Role = (typeof ROLES)[number];

/**
 * 权限矩阵：Record<role, string[]>。
 * - admin：全部权限（含用户与角色管理、系统设置、审计日志）。
 * - editor：内容与投放类操作（平台、社区、趣站资讯、广告、Affiliate、
 *   语言 SEO），不可改角色、不可看审计日志、不可改系统设置。
 * - viewer：只读总览与各模块查看，无写操作。
 * 权限字符串形如 "platforms:write"；生产由 Supabase admin_roles 表 +
 * RLS 强制执行，前端菜单隐藏不能代替服务端校验。
 */
export const PERMISSIONS: Record<Role, string[]> = {
  admin: [
    "overview:read",
    "users:read",
    "users:write",
    "platforms:read",
    "platforms:write",
    "communities:read",
    "communities:write",
    "sites:read",
    "sites:write",
    "sites:review",
    "ads:read",
    "ads:write",
    "ads:billing",
    "affiliate:read",
    "affiliate:write",
    "chains:read",
    "chains:write",
    "seo:read",
    "seo:write",
    "audit:read",
    "roles:write",
    "settings:write",
  ],
  editor: [
    "overview:read",
    "users:read",
    "platforms:read",
    "platforms:write",
    "communities:read",
    "communities:write",
    "sites:read",
    "sites:write",
    "sites:review",
    "ads:read",
    "ads:write",
    "affiliate:read",
    "affiliate:write",
    "chains:read",
    "seo:read",
    "seo:write",
  ],
  viewer: [
    "overview:read",
    "users:read",
    "platforms:read",
    "communities:read",
    "sites:read",
    "ads:read",
    "affiliate:read",
    "chains:read",
    "seo:read",
  ],
};

export function hasPermission(role: Role, permission: string): boolean {
  return PERMISSIONS[role]?.includes(permission) ?? false;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  actor: string;
  detail: string;
  createdAt: string;
}

const memoryAuditLog: AuditLogEntry[] = [];

/**
 * 记录一次管理操作审计日志（内存占位）。
 * 真实入库替换点：INSERT INTO admin_audit_logs
 *   (actor_id, action, detail, created_at)。
 */
export function auditLog(action: string, actor: string, detail = ""): AuditLogEntry {
  const entry: AuditLogEntry = {
    id: crypto.randomUUID(),
    action,
    actor,
    detail,
    createdAt: new Date().toISOString(),
  };
  memoryAuditLog.unshift(entry);
  if (memoryAuditLog.length > 500) memoryAuditLog.length = 500;
  return entry;
}

export function listAuditLogs(): AuditLogEntry[] {
  return [...memoryAuditLog];
}
