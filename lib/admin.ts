/**
 * lib/admin.ts — JB8.ai 后台菜单、角色权限矩阵、审计日志
 *
 * 注意：本文件只保留菜单定义与旧版权限矩阵（供参考）；真实鉴权在
 * lib/auth.ts（D1 + PBKDF2 + 会话 Token，ROLE_PERMISSIONS），写接口
 * 一律经 app/api/admin/_lib.ts 的 requireAdmin(权限) + writeAudit，
 * 审计日志真实写入 D1 audit_logs（lib/audit.ts）。不要再按“演示后台”
 * 的旧说法理解本文件。
 */

export interface AdminMenuItem {
  slug: string;
  label: string;
  href: string;
  /** 菜单图标用文字表示（不引入图标库依赖） */
  icon: string;
  description: string;
  /**
   * 该菜单对应的读权限键（lib/role-permissions.ts 的模块键，如 platforms、
   * ads；可为数组表示任一即可）。不填 = 该页读接口用裸 guard()，全体
   * 管理员可读，菜单对全体可见。AdminShell 按 me.role 过滤，服务端
   * 403 仍是最终防线，菜单隐藏只是不让无权限角色看到点不进去的入口。
   */
  perm?: string | string[];
}

/**
 * 后台一级菜单（需求书第 12 节）。语言 SEO 与权限日志有独立页面
 *（app/admin/seo、app/admin/audit），避免菜单指向不存在的路由。
 */
export const ADMIN_MENU: AdminMenuItem[] = [
  { slug: "overview", label: "总览", href: "/admin", icon: "总", description: "流量、用户、点击、广告、收入概览", perm: "dashboard" },
  { slug: "users", label: "用户与登录", href: "/admin/users", icon: "用", description: "用户状态、Google / Telegram 配置、账号安全" },
  { slug: "platforms", label: "平台管理", href: "/admin/platforms", icon: "平", description: "CEX、DEX、Casino 分类、Logo、链接、排序、上下线", perm: "platforms" },
  { slug: "platform-events", label: "重大事件", href: "/admin/platform-events", icon: "重", description: "平台动向左列重大事件：人工编辑、发布/下架/置顶、有审计", perm: "platforms" },
  { slug: "communities", label: "社区生态", href: "/admin/communities", icon: "社", description: "八个社交入口、账号链接、图标、排序、启用状态", perm: "communities" },
  { slug: "sites", label: "趣站资讯", href: "/admin/sites", icon: "趣", description: "分类、内容、投稿审核、评论举报", perm: "fun_sites" },
  { slug: "articles", label: "文章 CMS", href: "/admin/articles", icon: "文", description: "文章、翻译、审核、定时发布、撤回、删除恢复", perm: "articles" },
  { slug: "article-categories", label: "文章分类", href: "/admin/articles/categories", icon: "类", description: "资讯频道：十语言名称、启用/停用、排序", perm: "articles" },
  { slug: "ads", label: "广告系统", href: "/admin/ads", icon: "广", description: "广告位、广告主、素材、活动、排期、定向、统计、账单", perm: "ads" },
  { slug: "traffic", label: "流量统计", href: "/admin/traffic", icon: "流", description: "页面浏览、访客、来源、设备、浏览器分布", perm: "dashboard" },
  { slug: "affiliate", label: "Affiliate", href: "/admin/affiliate", icon: "推", description: "推广链接、渠道、点击追踪、回传记录", perm: "affiliate" },
  { slug: "chains", label: "区块链 API", href: "/admin/chains", icon: "链", description: "21 条链数据源、密钥配置、额度、状态、错误日志", perm: "chains" },
  { slug: "globe", label: "地球仪", href: "/admin/globe", icon: "球", description: "地球仪轨道层、成员、国家档案与流星配置", perm: "platforms" },
  { slug: "risk-addresses", label: "风险地址", href: "/admin/risk-addresses", icon: "险", description: "浏览器已知风险地址（实体归属），后台可配、有审计" },
  { slug: "seo", label: "SEO 管理", href: "/admin/seo", icon: "语", description: "翻译、标题、描述、hreflang、sitemap", perm: "seo" },
  { slug: "evaluation", label: "六维评测", href: "/admin/evaluation", icon: "六", description: "六维评分、品牌、权重、动态与导入" },
  { slug: "audit", label: "权限日志", href: "/admin/audit", icon: "志", description: "角色权限、管理员、敏感操作审计日志", perm: "audit:read" },
  { slug: "roles", label: "角色权限", href: "/admin/roles", icon: "权", description: "角色×模块×读/写权限矩阵，后台可配、保存后立即生效" },
  { slug: "settings", label: "系统设置", href: "/admin/settings", icon: "设", description: "备份、监控、通知、环境配置", perm: "settings" },
];

import { ROLE_PERMISSIONS, ROLE_LABELS, type AdminRole } from "@/lib/role-permissions";

export type Role = AdminRole;
export { ROLE_LABELS };

/**
 * 权限矩阵：唯一事实来源见 lib/role-permissions.ts（与 lib/auth.ts 服务端
 * 鉴权同一份数据）。旧的 admin/editor/viewer 三角色矩阵已删除：那三个角色
 * 在系统里不存在，继续保留只会误导。前端菜单隐藏不能代替服务端校验。
 */
export const PERMISSIONS: Record<Role, string[]> = ROLE_PERMISSIONS;

export function hasPermission(role: Role, permission: string): boolean {
  const perms = PERMISSIONS[role] ?? [];
  return perms.includes("*") || perms.includes(permission) || perms.includes(`${permission}:read`);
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
