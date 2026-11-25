/**
 * JB8.ai — 八大社区生态入口
 *
 * 唯一依据：~/workspace/user/files/JB8.ai_____________0_quo3.docx（第 6 节）
 *
 * 规则：
 * - 全部 8 个社区的 url 目前均为 null，enabled 均为 false。
 * - 未配置链接时不显示为已开通；点击点亮仅代表界面选中，不代表已关注。
 * - 正式链接由管理员在后台配置后填入，任何人不得在此硬编码未经核实的社区地址。
 */

export interface CommunityLink {
  slug: string;
  name: string;
  url: string | null;
  enabled: boolean;
  sortOrder: number;
}

export const COMMUNITIES: CommunityLink[] = [
  { slug: 'telegram', name: 'Telegram', url: null, enabled: false, sortOrder: 1 },
  { slug: 'tiktok', name: 'TikTok', url: null, enabled: false, sortOrder: 2 },
  { slug: 'youtube', name: 'YouTube', url: null, enabled: false, sortOrder: 3 },
  { slug: 'x', name: 'X', url: null, enabled: false, sortOrder: 4 },
  { slug: 'facebook', name: 'Facebook', url: null, enabled: false, sortOrder: 5 },
  { slug: 'instagram', name: 'Instagram', url: null, enabled: false, sortOrder: 6 },
  { slug: 'threads', name: 'Threads', url: null, enabled: false, sortOrder: 7 },
  { slug: 'whatsapp', name: 'WhatsApp', url: null, enabled: false, sortOrder: 8 },
];

export function getEnabledCommunities(): CommunityLink[] {
  return COMMUNITIES.filter(
    (community) => community.enabled && community.url !== null,
  ).sort((a, b) => a.sortOrder - b.sortOrder);
}

export function getCommunity(slug: string): CommunityLink | undefined {
  return COMMUNITIES.find((community) => community.slug === slug);
}
