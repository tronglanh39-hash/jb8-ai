/**
 * JB8.ai — 社区生态入口（静态种子 / 无 D1 回退）
 *
 * 唯一依据：用户决定（2026-11-28 02:01）——社区生态只显示 Telegram、
 * YouTube、X、WhatsApp、Threads 五家。
 *
 * 链接授权（本次用户明确授权，以本次为准，覆盖此前“不得编造社区链接”的旧口径）：
 * - Telegram 保留真实链接 https://t.me/wwnn（用户提供）。
 * - 其余四家用各平台官方首页做占位链接，待用户后期自己替换为官方账号链接；
 *   占位状态记在 D1 communities.note 字段，后台以“占位链接”明示。
 * - TikTok 不在五家之列，保持禁用、链接为空；Facebook / Instagram 未配置、禁用。
 *
 * 规则：
 * - 前台 CommunityBar 只渲染 enabled 且有有效 http(s) 链接的入口。
 * - D1 可用时以 D1 为准（lib/d1.ts seedIfEmpty 用本表种子新库；
 *   线上库由 database/migration-024-communities-five.sql 落地五家）。
 * - 图标约定：/communities/<slug>.svg（五家为 Simple Icons 官方品牌路径重做版）。
 */

export interface CommunityLink {
  slug: string;
  name: string;
  url: string | null;
  enabled: boolean;
  sortOrder: number;
  icon: string;
}

export const COMMUNITIES: CommunityLink[] = [
  { slug: 'telegram', name: 'Telegram', url: 'https://t.me/wwnn', enabled: true, sortOrder: 1, icon: '/communities/telegram.svg' },
  { slug: 'youtube', name: 'YouTube', url: 'https://www.youtube.com', enabled: true, sortOrder: 2, icon: '/communities/youtube.svg' },
  { slug: 'x', name: 'X', url: 'https://x.com', enabled: true, sortOrder: 3, icon: '/communities/x.svg' },
  { slug: 'whatsapp', name: 'WhatsApp', url: 'https://www.whatsapp.com', enabled: true, sortOrder: 4, icon: '/communities/whatsapp.svg' },
  { slug: 'threads', name: 'Threads', url: 'https://www.threads.net', enabled: true, sortOrder: 5, icon: '/communities/threads.svg' },
  { slug: 'tiktok', name: 'TikTok', url: null, enabled: false, sortOrder: 6, icon: '/communities/tiktok.svg' },
  { slug: 'facebook', name: 'Facebook', url: null, enabled: false, sortOrder: 7, icon: '/communities/facebook.svg' },
  { slug: 'instagram', name: 'Instagram', url: null, enabled: false, sortOrder: 8, icon: '/communities/instagram.svg' },
];

export function getEnabledCommunities(): CommunityLink[] {
  return COMMUNITIES.filter(
    (community) => community.enabled && community.url !== null,
  ).sort((a, b) => a.sortOrder - b.sortOrder);
}

export function getCommunity(slug: string): CommunityLink | undefined {
  return COMMUNITIES.find((community) => community.slug === slug);
}
