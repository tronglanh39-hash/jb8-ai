/**
 * JB8.ai — 趣站 / 资讯 / 公告种子数据
 *
 * 唯一依据：~/workspace/user/files/JB8.ai_____________0_quo3.docx（第 10 节）
 * 趣站投稿流程：用户提交 → 后台审核 → 通过后展示；以下种子均为已审核（approved）。
 * 资讯标题均为通用主题，不编造真实新闻事件细节；来源只写 JB8.ai 编辑部 / 官方公告。
 * 封面不用 emoji，改用文字封面色 coverColor（十六进制色值）。
 */

export type SiteCategorySlug =
  | 'tools'
  | 'news'
  | 'tutorials'
  | 'ecosystem'
  | 'announcements';

export interface SiteCategory {
  slug: SiteCategorySlug;
  name: string;
  description: string;
}

export const SITE_CATEGORIES: SiteCategory[] = [
  { slug: 'tools', name: '工具', description: '链上查询、行情与数据工具。' },
  { slug: 'news', name: '资讯', description: '行业资讯与市场动态。' },
  { slug: 'tutorials', name: '教程', description: '新手入门与使用教程。' },
  { slug: 'ecosystem', name: '生态', description: '公链与项目生态入口。' },
  { slug: 'announcements', name: '公告', description: 'JB8.ai 官方公告。' },
];

export type SiteStatus = 'approved' | 'pending' | 'rejected';

export interface Site {
  slug: string;
  title: string;
  summary: string;
  url: string;
  category: SiteCategorySlug;
  /** 文字封面色（十六进制），不用 emoji 作封面。 */
  coverColor: string;
  views: number;
  likes: number;
  featured: boolean;
  status: SiteStatus;
}

export const SITES: Site[] = [
  {
    slug: 'etherscan',
    title: 'Etherscan',
    summary: '以太坊区块浏览器，可查询地址、交易、区块与 Token 合约信息。',
    url: 'https://etherscan.io',
    category: 'tools',
    coverColor: '#1F3A93',
    views: 0,
    likes: 0,
    featured: true,
    status: 'approved',
  },
  {
    slug: 'coingecko',
    title: 'CoinGecko',
    summary: '加密资产行情与市值数据平台，可查看价格、市值与交易量排名。',
    url: 'https://www.coingecko.com',
    category: 'tools',
    coverColor: '#1A9E75',
    views: 0,
    likes: 0,
    featured: true,
    status: 'approved',
  },
  {
    slug: 'coinmarketcap',
    title: 'CoinMarketCap',
    summary: '加密资产市值排行与行情数据平台，提供价格与市场概况参考。',
    url: 'https://coinmarketcap.com',
    category: 'tools',
    coverColor: '#3861FB',
    views: 0,
    likes: 0,
    featured: false,
    status: 'approved',
  },
  {
    slug: 'defillama',
    title: 'DefiLlama',
    summary: 'DeFi 总锁仓价值与协议数据看板，可按链与协议查看数据分布。',
    url: 'https://defillama.com',
    category: 'tools',
    coverColor: '#5C5CFF',
    views: 0,
    likes: 0,
    featured: false,
    status: 'approved',
  },
  {
    slug: 'dexscreener',
    title: 'DEX Screener',
    summary: '去中心化交易所行情筛选工具，可查看链上交易对的价格与流动性。',
    url: 'https://dexscreener.com',
    category: 'tools',
    coverColor: '#0E9F6E',
    views: 0,
    likes: 0,
    featured: false,
    status: 'approved',
  },
  {
    slug: 'dappradar',
    title: 'DappRadar',
    summary: '去中心化应用发现与数据平台，可按类别浏览各类 DApp。',
    url: 'https://dappradar.com',
    category: 'ecosystem',
    coverColor: '#7C3AED',
    views: 0,
    likes: 0,
    featured: false,
    status: 'approved',
  },
  {
    slug: 'cryptopanic',
    title: 'CryptoPanic',
    summary: '加密行业新闻聚合平台，汇总多家媒体的资讯标题与来源。',
    url: 'https://cryptopanic.com',
    category: 'news',
    coverColor: '#D97706',
    views: 0,
    likes: 0,
    featured: false,
    status: 'approved',
  },
  {
    slug: 'web3-beginner-guide',
    title: 'Web3 新手入门指南',
    summary: '面向新手的 Web3 入门教程合集，介绍钱包、链上查询与安全基础知识。',
    url: 'https://www.jb8.ai/sites/web3-beginner-guide',
    category: 'tutorials',
    coverColor: '#0EA5E9',
    views: 0,
    likes: 0,
    featured: false,
    status: 'approved',
  },
  {
    slug: 'solana-explorer',
    title: 'Solana Explorer',
    summary: 'Solana 官方区块浏览器，可查询 Solana 地址、交易与区块信息。',
    url: 'https://explorer.solana.com',
    category: 'ecosystem',
    coverColor: '#14F195',
    views: 0,
    likes: 0,
    featured: false,
    status: 'approved',
  },
];

export interface NewsArticle {
  slug: string;
  title: string;
  summary: string;
  source: string;
  author: string;
  publishedAt: string;
}

export const NEWS: NewsArticle[] = [
  {
    slug: 'multi-chain-explorer-launch',
    title: '多链浏览器上线',
    summary:
      'JB8.ai 多链浏览器正式上线，支持比特币、以太坊、波场、BNB Chain 与 Solana 的地址与交易查询。',
    source: 'JB8.ai 编辑部',
    author: 'JB8.ai 编辑部',
    publishedAt: '2026-11-24T10:00:00+07:00',
  },
  {
    slug: 'platform-navigation-update',
    title: '平台导航分类更新',
    summary:
      '平台导航按 CEX、Chain DEX 与 Crypto Casino 三大分类整理，新增排序与筛选展示方式。',
    source: 'JB8.ai 编辑部',
    author: 'JB8.ai 编辑部',
    publishedAt: '2026-11-23T10:00:00+07:00',
  },
  {
    slug: 'community-channels-open',
    title: '社区入口陆续开通',
    summary:
      '八大社区入口正在陆续配置中，已配置的社区链接将在首页社区生态区展示，未配置的不显示为已开通。',
    source: '官方公告',
    author: 'JB8.ai 编辑部',
    publishedAt: '2026-11-22T10:00:00+07:00',
  },
  {
    slug: 'sites-submission-open',
    title: '趣站投稿功能开放',
    summary:
      '趣站分享投稿功能正式开放，用户提交的趣站经后台审核通过后将在趣站区展示。',
    source: 'JB8.ai 编辑部',
    author: 'JB8.ai 编辑部',
    publishedAt: '2026-11-21T10:00:00+07:00',
  },
  {
    slug: 'nine-languages-support',
    title: '九种语言切换上线（含阿拉伯语）',
    summary:
      'JB8.ai 支持简体中文、英语、日语、韩语、繁体中文、泰语、西班牙语、法语与阿拉伯语共九种语言切换，其中阿拉伯语为完整 RTL 排版。',
    source: '官方公告',
    author: 'JB8.ai 编辑部',
    publishedAt: '2026-11-20T10:00:00+07:00',
  },
  {
    slug: 'security-reminder',
    title: '账户安全提醒',
    summary:
      '请通过官方渠道访问 JB8.ai，妥善保管钱包私钥与助记词，切勿向他人透露验证码与私钥信息。',
    source: '官方公告',
    author: 'JB8.ai 编辑部',
    publishedAt: '2026-11-19T10:00:00+07:00',
  },
];

export interface Announcement {
  slug: string;
  title: string;
  summary: string;
  publishedAt: string;
  pinned: boolean;
}

export const ANNOUNCEMENTS: Announcement[] = [
  {
    slug: 'welcome-to-jb8',
    title: '欢迎来到 JB8.ai',
    summary:
      'JB8.ai 全球 Web3 综合门户正式上线，提供平台导航、多链浏览器、趣站分享与资讯服务。',
    publishedAt: '2026-11-24T09:00:00+07:00',
    pinned: true,
  },
  {
    slug: 'risk-disclosure',
    title: '风险提示',
    summary:
      '加密资产价格波动较大，博彩类内容须遵守当地法律与年龄要求，请理性参与并注意风险。',
    publishedAt: '2026-11-24T09:00:00+07:00',
    pinned: false,
  },
];

export function getSitesByCategory(category: SiteCategorySlug): Site[] {
  return SITES.filter((site) => site.category === category);
}

export function getFeaturedSites(): Site[] {
  return SITES.filter((site) => site.featured);
}
