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

/**
 * 注意：静态 NEWS / ANNOUNCEMENTS 数组已随 2026-11-28 文章系统合并删除——8 条内容
 * 已并入统一表 cms_articles（草稿，migration-030 M4b），前台唯一事实来源为统一表，
 * 不再有静态回退。原文见 database/migration-030-articles-merge.sql 的 M4b。
 */

export function getSitesByCategory(category: SiteCategorySlug): Site[] {
  return SITES.filter((site) => site.category === category);
}

export function getFeaturedSites(): Site[] {
  return SITES.filter((site) => site.featured);
}
