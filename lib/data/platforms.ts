/**
 * JB8.ai — 平台导航种子数据
 *
 * 唯一依据：需求书 + 全部聊天记录 + 用户补充决定（正式开发依据）。
 * 共 31 家真实平台：CEX 10 家、Chain DEX 10 家（第 10 家 Aster 已确认）、
 * Crypto Casino 11 家，顺序与需求书一致，不删减。
 *
 * affiliateUrl 说明：以下 affiliateUrl 均为占位链接——官方域名 +
 * ?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-{slug}，
 * 上线前必须在后台替换为真实的合作推广链接。不得把点击量伪装成转化。
 *
 * brandColor：各平台品牌主色（展示用点缀色，见 lib/data/brands.ts 与
 * docs/TRADEMARK.md）。平台品牌牌为 JB8.ai 二次设计（首字母标 + 文字字标），
 * 不复制官方图形商标；平台名称与商标归各自权利人所有。
 */

export type PlatformCategory = 'cex' | 'dex' | 'casino';

export interface Platform {
  slug: string;
  name: string;
  category: PlatformCategory;
  tagline: string;
  description: string;
  officialUrl: string;
  affiliateUrl?: string;
  /** 品牌主色（展示用点缀色，见 docs/TRADEMARK.md）。 */
  brandColor: string;
  featured: boolean;
  sortOrder: number;
  active: boolean;
  chains?: string[];
}

export const PLATFORM_CATEGORIES: {
  slug: PlatformCategory;
  name: string;
  description: string;
}[] = [
  {
    slug: 'cex',
    name: 'CEX',
    description: '中心化交易所：由平台方托管资产并提供撮合交易的加密资产交易平台。',
  },
  {
    slug: 'dex',
    name: 'Chain DEX',
    description: '去中心化交易所与钱包：通过智能合约或自托管钱包直接在链上交易。',
  },
  {
    slug: 'casino',
    name: 'Crypto Casino',
    description: '加密资产娱乐平台：使用加密资产参与的在线娱乐平台，请遵守当地法律与年龄要求。',
  },
];

/* 生成占位 Affiliate 链接（上线前须替换为真实合作链接）。 */
function affiliateUrl(slug: string, officialUrl: string): string {
  return `${officialUrl}?utm_source=jb8&utm_medium=affiliate&utm_campaign=platform-${slug}`;
}

export const PLATFORMS: Platform[] = [
  // ---------------------------------------------------------------- CEX（10 家）
  {
    slug: 'binance',
    brandColor: '#F0B90B',
    name: 'Binance',
    category: 'cex',
    tagline: 'Global crypto exchange',
    description:
      '全球规模较大的加密资产交易平台之一，提供现货与衍生品等多种交易服务，支持多语种界面。',
    officialUrl: 'https://www.binance.com',
    affiliateUrl: affiliateUrl('binance', 'https://www.binance.com'),
    featured: true,
    sortOrder: 1,
    active: true,
  },
  {
    slug: 'okx',
    brandColor: '#FFFFFF',
    name: 'OKX',
    category: 'cex',
    tagline: 'Crypto exchange and Web3 wallet',
    description:
      '提供现货、衍生品交易与 Web3 钱包服务的加密资产平台，覆盖全球多个市场。',
    officialUrl: 'https://www.okx.com',
    affiliateUrl: affiliateUrl('okx', 'https://www.okx.com'),
    featured: true,
    sortOrder: 2,
    active: true,
  },
  {
    slug: 'bybit',
    brandColor: '#F7A600',
    name: 'Bybit',
    category: 'cex',
    tagline: 'Crypto derivatives and spot exchange',
    description:
      '以衍生品交易见长的加密资产交易平台，同时提供现货交易与理财等服务。',
    officialUrl: 'https://www.bybit.com',
    affiliateUrl: affiliateUrl('bybit', 'https://www.bybit.com'),
    featured: true,
    sortOrder: 3,
    active: true,
  },
  {
    slug: 'coinbase',
    brandColor: '#4D8DFF',
    name: 'Coinbase',
    category: 'cex',
    tagline: 'US-listed crypto exchange',
    description:
      '美国上市的加密资产交易平台，提供现货交易与托管等服务，合规化程度较高。',
    officialUrl: 'https://www.coinbase.com',
    affiliateUrl: affiliateUrl('coinbase', 'https://www.coinbase.com'),
    featured: true,
    sortOrder: 4,
    active: true,
  },
  {
    slug: 'kraken',
    brandColor: '#5741D9',
    name: 'Kraken',
    category: 'cex',
    tagline: 'Established crypto exchange',
    description:
      '成立较早的加密资产交易平台，提供现货与期货等交易服务，面向全球用户。',
    officialUrl: 'https://www.kraken.com',
    affiliateUrl: affiliateUrl('kraken', 'https://www.kraken.com'),
    featured: true,
    sortOrder: 5,
    active: true,
  },
  {
    slug: 'upbit',
    brandColor: '#5B8DEF',
    name: 'Upbit',
    category: 'cex',
    tagline: 'Korea-leading crypto exchange',
    description:
      '韩国主要的加密资产交易平台之一，提供多种加密资产的现货交易服务。',
    officialUrl: 'https://upbit.com',
    affiliateUrl: affiliateUrl('upbit', 'https://upbit.com'),
    featured: true,
    sortOrder: 6,
    active: true,
  },
  {
    slug: 'bitget',
    brandColor: '#00F0FF',
    name: 'Bitget',
    category: 'cex',
    tagline: 'Crypto exchange with copy trading',
    description:
      '提供现货、合约与跟单等服务的加密资产交易平台，面向全球用户。',
    officialUrl: 'https://www.bitget.com',
    affiliateUrl: affiliateUrl('bitget', 'https://www.bitget.com'),
    featured: false,
    sortOrder: 7,
    active: true,
  },
  {
    slug: 'kucoin',
    brandColor: '#24AE8F',
    name: 'KuCoin',
    category: 'cex',
    tagline: 'Altcoin-friendly crypto exchange',
    description:
      '上线币种较为丰富的加密资产交易平台，提供现货与合约等多种交易服务。',
    officialUrl: 'https://www.kucoin.com',
    affiliateUrl: affiliateUrl('kucoin', 'https://www.kucoin.com'),
    featured: false,
    sortOrder: 8,
    active: true,
  },
  {
    slug: 'gate-io',
    brandColor: '#2354E6',
    name: 'Gate.io',
    category: 'cex',
    tagline: 'Crypto exchange with broad listings',
    description:
      '提供现货、合约与理财等服务的加密资产交易平台，上线资产种类较多。',
    officialUrl: 'https://www.gate.io',
    affiliateUrl: affiliateUrl('gate-io', 'https://www.gate.io'),
    featured: false,
    sortOrder: 9,
    active: true,
  },
  {
    slug: 'cwallet',
    brandColor: '#8B7CFF',
    name: 'Cwallet（1000X）',
    category: 'cex',
    tagline: 'Crypto wallet and exchange',
    description:
      '提供钱包与交易服务的加密资产平台，需求书中标注为 Cwallet（1000X）。',
    officialUrl: 'https://cwallet.com',
    affiliateUrl: affiliateUrl('cwallet', 'https://cwallet.com'),
    featured: false,
    sortOrder: 10,
    active: true,
  },

  // ------------------------------------------------------- DEX（9 家，第 10 个为后台占位）
  {
    slug: '1inch',
    brandColor: '#2F8AF1',
    name: '1inch',
    category: 'dex',
    tagline: 'DEX aggregator',
    description:
      '去中心化交易聚合器，聚合多家去中心化交易所的流动性，帮助用户寻找较优兑换路径。',
    officialUrl: 'https://1inch.io',
    affiliateUrl: affiliateUrl('1inch', 'https://1inch.io'),
    featured: false,
    sortOrder: 11,
    active: true,
    chains: ['Ethereum', 'BNB Chain', 'Polygon', 'Arbitrum', 'Optimism'],
  },
  {
    slug: 'pancakeswap',
    brandColor: '#1FC7D4',
    name: 'PancakeSwap',
    category: 'dex',
    tagline: 'AMM DEX on BNB Chain',
    description:
      '基于自动做市商机制的去中心化交易所，起源于 BNB Chain，提供兑换与流动性服务。',
    officialUrl: 'https://pancakeswap.finance',
    affiliateUrl: affiliateUrl('pancakeswap', 'https://pancakeswap.finance'),
    featured: false,
    sortOrder: 12,
    active: true,
    chains: ['BNB Chain', 'Ethereum', 'Arbitrum'],
  },
  {
    slug: 'gmx',
    brandColor: '#5B6CFF',
    name: 'GMX',
    category: 'dex',
    tagline: 'Decentralized perpetual exchange',
    description:
      '去中心化永续合约交易平台，用户可通过自托管钱包直接在链上进行杠杆交易。',
    officialUrl: 'https://gmx.io',
    affiliateUrl: affiliateUrl('gmx', 'https://gmx.io'),
    featured: false,
    sortOrder: 13,
    active: true,
    chains: ['Arbitrum', 'Avalanche'],
  },
  {
    slug: 'uniswap',
    brandColor: '#FF007A',
    name: 'Uniswap',
    category: 'dex',
    tagline: 'Leading AMM DEX',
    description:
      '最具代表性的自动做市商去中心化交易所之一，支持多条链上的代币兑换与流动性提供。',
    officialUrl: 'https://uniswap.org',
    affiliateUrl: affiliateUrl('uniswap', 'https://uniswap.org'),
    featured: false,
    sortOrder: 14,
    active: true,
    chains: ['Ethereum', 'Polygon', 'Arbitrum', 'Optimism', 'Base'],
  },
  {
    slug: 'hyperliquid',
    brandColor: '#00D18F',
    name: 'Hyperliquid',
    category: 'dex',
    tagline: 'On-chain perpetual exchange',
    description:
      '专注于链上永续合约交易的去中心化交易平台，运行于自有 Layer 1 链上。',
    officialUrl: 'https://hyperliquid.xyz',
    affiliateUrl: affiliateUrl('hyperliquid', 'https://hyperliquid.xyz'),
    featured: false,
    sortOrder: 15,
    active: true,
    chains: ['Hyperliquid'],
  },
  {
    slug: 'gmgn',
    brandColor: '#FFC800',
    name: 'GMGN',
    category: 'dex',
    tagline: 'Meme coin trading and analytics',
    description:
      '面向 Meme 币交易的链上交易与数据工具，提供代币行情、聪明钱追踪等参考信息。',
    officialUrl: 'https://gmgn.ai',
    affiliateUrl: affiliateUrl('gmgn', 'https://gmgn.ai'),
    featured: false,
    sortOrder: 16,
    active: true,
    chains: ['Solana', 'Ethereum', 'BNB Chain', 'Base'],
  },
  {
    slug: 'tokenpocket',
    brandColor: '#29A3E5',
    name: 'TokenPocket',
    category: 'dex',
    tagline: 'Multi-chain self-custody wallet',
    description:
      '多链自托管钱包，支持多条公链的资产管理与去中心化应用访问，私钥由用户自行保管。',
    officialUrl: 'https://www.tokenpocket.pro',
    affiliateUrl: affiliateUrl('tokenpocket', 'https://www.tokenpocket.pro'),
    featured: false,
    sortOrder: 17,
    active: true,
    chains: ['Ethereum', 'BNB Chain', 'Solana', 'Tron'],
  },
  {
    slug: 'imtoken',
    brandColor: '#11C4D3',
    name: 'imToken',
    category: 'dex',
    tagline: 'Self-custody crypto wallet',
    description:
      '自托管加密资产钱包，支持多链资产管理与去中心化应用，私钥由用户自行保管。',
    officialUrl: 'https://token.im',
    affiliateUrl: affiliateUrl('imtoken', 'https://token.im'),
    featured: false,
    sortOrder: 18,
    active: true,
    chains: ['Ethereum', 'Bitcoin', 'Tron'],
  },
  {
    slug: 'metamask',
    brandColor: '#F6851B',
    name: 'MetaMask',
    category: 'dex',
    tagline: 'Self-custody wallet for Web3',
    description:
      '广为使用的自托管加密资产钱包，以浏览器扩展与移动应用提供 Web3 入口。',
    officialUrl: 'https://metamask.io',
    affiliateUrl: affiliateUrl('metamask', 'https://metamask.io'),
    featured: false,
    sortOrder: 19,
    active: true,
    chains: ['Ethereum', 'BNB Chain', 'Polygon', 'Arbitrum'],
  },
  {
    slug: 'aster',
    name: 'Aster',
    category: 'dex',
    tagline: 'Decentralized perpetual exchange',
    description:
      '去中心化永续合约交易平台，提供现货与永续合约交易，支持多条链，无需托管资产即可交易。',
    officialUrl: 'https://www.asterdex.com',
    affiliateUrl: affiliateUrl('aster', 'https://www.asterdex.com'),
    brandColor: '#FFD60A',
    featured: false,
    sortOrder: 20,
    active: true,
    chains: ['BNB Chain', 'Ethereum', 'Solana', 'Arbitrum'],
  },

  // ------------------------------------------------------------- Crypto Casino（11 家）
  {
    slug: 'bc-game',
    brandColor: '#00D26A',
    name: 'BC.GAME',
    category: 'casino',
    tagline: 'Crypto casino and sportsbook',
    description:
      '支持加密资产的在线娱乐平台，提供多种游戏与体育竞猜服务，请遵守当地法律与年龄要求。',
    officialUrl: 'https://bc.game',
    affiliateUrl: affiliateUrl('bc-game', 'https://bc.game'),
    featured: false,
    sortOrder: 20,
    active: true,
  },
  {
    slug: 'stake',
    brandColor: '#3B82F6',
    name: 'Stake',
    category: 'casino',
    tagline: 'Crypto casino and sportsbook',
    description:
      '知名的加密资产娱乐平台，提供多种游戏与体育竞猜服务，请遵守当地法律与年龄要求。',
    officialUrl: 'https://stake.com',
    affiliateUrl: affiliateUrl('stake', 'https://stake.com'),
    featured: false,
    sortOrder: 21,
    active: true,
  },
  {
    slug: 'shuffle',
    brandColor: '#FFC700',
    name: 'Shuffle',
    category: 'casino',
    tagline: 'Crypto casino',
    description:
      '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。',
    officialUrl: 'https://shuffle.com',
    affiliateUrl: affiliateUrl('shuffle', 'https://shuffle.com'),
    featured: false,
    sortOrder: 22,
    active: true,
  },
  {
    slug: 'thrill',
    brandColor: '#FF5A1F',
    name: 'Thrill',
    category: 'casino',
    tagline: 'Crypto casino',
    description:
      '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。',
    officialUrl: 'https://thrill.com',
    affiliateUrl: affiliateUrl('thrill', 'https://thrill.com'),
    featured: false,
    sortOrder: 23,
    active: true,
  },
  {
    slug: 'bk8',
    brandColor: '#FFC000',
    name: 'BK8',
    category: 'casino',
    tagline: 'Online casino and sportsbook',
    description:
      '面向亚洲市场的在线娱乐平台，提供游戏与体育竞猜服务，请遵守当地法律与年龄要求。',
    officialUrl: 'https://www.bk8.com',
    affiliateUrl: affiliateUrl('bk8', 'https://www.bk8.com'),
    featured: false,
    sortOrder: 24,
    active: true,
  },
  {
    slug: 'betfury',
    brandColor: '#FF5C00',
    name: 'BetFury',
    category: 'casino',
    tagline: 'Crypto casino',
    description:
      '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。',
    officialUrl: 'https://betfury.com',
    affiliateUrl: affiliateUrl('betfury', 'https://betfury.com'),
    featured: false,
    sortOrder: 25,
    active: true,
  },
  {
    slug: 'betpanda',
    brandColor: '#22C55E',
    name: 'Betpanda',
    category: 'casino',
    tagline: 'Crypto casino and sportsbook',
    description:
      '支持加密资产的在线娱乐平台，提供游戏与体育竞猜服务，请遵守当地法律与年龄要求。',
    officialUrl: 'https://betpanda.io',
    affiliateUrl: affiliateUrl('betpanda', 'https://betpanda.io'),
    featured: false,
    sortOrder: 26,
    active: true,
  },
  {
    slug: 'rainbet',
    brandColor: '#8B5CF6',
    name: 'Rainbet',
    category: 'casino',
    tagline: 'Crypto casino',
    description:
      '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。',
    officialUrl: 'https://rainbet.com',
    affiliateUrl: affiliateUrl('rainbet', 'https://rainbet.com'),
    featured: false,
    sortOrder: 27,
    active: true,
  },
  {
    slug: 'cloudbet',
    brandColor: '#FFB800',
    name: 'Cloudbet',
    category: 'casino',
    tagline: 'Crypto casino and sportsbook',
    description:
      '较早支持加密资产的在线娱乐平台，提供游戏与体育竞猜服务，请遵守当地法律与年龄要求。',
    officialUrl: 'https://www.cloudbet.com',
    affiliateUrl: affiliateUrl('cloudbet', 'https://www.cloudbet.com'),
    featured: false,
    sortOrder: 28,
    active: true,
  },
  {
    slug: 'dexsport',
    brandColor: '#2E9BFF',
    name: 'Dexsport',
    category: 'casino',
    tagline: 'Decentralized sports betting',
    description:
      '去中心化体育竞猜平台，基于智能合约运行，请遵守当地法律与年龄要求。',
    officialUrl: 'https://dexsport.io',
    affiliateUrl: affiliateUrl('dexsport', 'https://dexsport.io'),
    featured: false,
    sortOrder: 29,
    active: true,
  },
  {
    slug: 'roobet',
    brandColor: '#FFCE00',
    name: 'Roobet',
    category: 'casino',
    tagline: 'Crypto casino',
    description:
      '支持加密资产的在线娱乐平台，提供多种游戏服务，请遵守当地法律与年龄要求。',
    officialUrl: 'https://roobet.com',
    affiliateUrl: affiliateUrl('roobet', 'https://roobet.com'),
    featured: false,
    sortOrder: 30,
    active: true,
  },
];

// 注：sortOrder 按需求书顺序为 1–31；本数组共 31 条真实平台
//（CEX 10 + DEX 10 + Casino 11），Aster 为已确认的 DEX 第 10 家。
// getPlatformsByCategory 默认只返回 active 平台。

export function getPlatform(slug: string): Platform | undefined {
  return PLATFORMS.find((platform) => platform.slug === slug);
}

export function getPlatformsByCategory(
  category: PlatformCategory,
  includeInactive = false,
): Platform[] {
  return PLATFORMS.filter(
    (platform) =>
      platform.category === category && (includeInactive || platform.active),
  ).sort((a, b) => a.sortOrder - b.sortOrder);
}

export function getFeaturedPlatforms(): Platform[] {
  return PLATFORMS.filter((platform) => platform.featured).sort(
    (a, b) => a.sortOrder - b.sortOrder,
  );
}
