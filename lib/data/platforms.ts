/**
 * JB8.ai — 平台导航种子数据
 *
 * 唯一依据：需求书 + 全部聊天记录 + 用户补充决定（正式开发依据）。
 * 共 43 家真实平台：CEX 15 家、Chain DEX 13 家、Crypto Casino 15 家
 * （30 家原有 + 2026-11-27 扩容 14 家：CEX 5 / DEX 4 / Casino 5，见 docs/EXPANSION_CANDIDATES_20261127.md）。
 * GMGN 已于 2026-11-27 按用户决定下线（见 database/migration-010-gmgn-removal.sql），
 * BK8 已于 2026-11-28 按用户决定下线（见 database/migration-037-bk8-removal-20261128.sql）；
 * Aster 保留为 Chain DEX 第 10 家（按原顺序）；其余顺序与需求书一致。
 *
 * affiliateUrl 说明（2026-11-28 链接兜底组）：真实 Affiliate 链接到位
 * 之前一律留空（不在此填官方域名 + jb8 UTM 的占位链接）；对外跳转由
 * /api/affiliate/click 兜底到 official_url。真实合作推广链接由用户
 * 与各平台合作确认后在后台填入。不得把点击量伪装成转化。
 *
 * brandColor：各平台品牌主色（展示用点缀色，见 lib/data/brands.ts 与
 * docs/TRADEMARK.md）。平台品牌牌为 JB8.ai 二次设计（首字母标 + 文字字标），
 * 不复制官方图形商标；平台名称与商标归各自权利人所有。
 */

export type PlatformCategory = 'cex' | 'dex' | 'casino' | 'fun-web';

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
  /** Logo 来源（扩容 14 家新增；缺省为 jb8 二次设计）。 */
  logoKind?: "jb8" | "official";
  /** 站内 Logo 地址（缺省为 `/platforms/${slug}.svg`）。 */
  logoPath?: string;
  /** Logo 来源说明（官方 URL 或二次设计说明）。 */
  logoSource?: string;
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
    name: 'We3 Betting',
    description: '加密资产娱乐平台：使用加密资产参与的在线娱乐平台，请遵守当地法律与年龄要求。',
  },
];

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
    featured: false,
    sortOrder: 11,
    active: true,
    chains: ['Ethereum', 'BNB Chain', 'Polygon', 'Arbitrum', 'Optimism'],
  },
  {
    slug: 'pancakeswap',
    brandColor: '#FFA158',
    name: 'Pancake',
    category: 'dex',
    tagline: 'AMM DEX on BNB Chain',
    description:
      '基于自动做市商机制的去中心化交易所，起源于 BNB Chain，提供兑换与流动性服务。',
    officialUrl: 'https://pancake.xyz',
    logoKind: 'official',
    logoSource: 'Pancake 官网 CDN：https://assets.pancakeswap.finance/web/homepage-v4/（nav-logo-mark.svg + footer-logo-wordmark.svg 拼合）',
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
    featured: false,
    sortOrder: 15,
    active: true,
    chains: ['Hyperliquid'],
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
    brandColor: '#FFD60A',
    featured: false,
    sortOrder: 20,
    active: true,
    chains: ['BNB Chain', 'Ethereum', 'Solana', 'Arbitrum'],
  },

  // ------------------------------------------------------------- Crypto Casino（15 家）
  // 顺序（2026-11-28 04:49 用户决定，I1）：Shuffle、BC.GAME、Stake、BetFury、
  // Rainbet、Duelbits、Gamdom 7 家优先置顶，其余 8 家按原相对顺序顺延；
  // BK8 已于 2026-11-28 下线（I2，migration-037），不再列入。
  // sortOrder 为分类内 10/20/…/150，与 D1 migration-036 一致
  //（036 的 bk8=160 行只作用于已软删除行，无害）；新库种子（lib/d1.ts）按本数组顺序重编号，
  // 故数组顺序、静态 sortOrder、D1 sort_order 三处一致。
  {
    slug: 'shuffle',
    brandColor: '#FFC700',
    name: 'Shuffle',
    category: 'casino',
    tagline: 'Crypto casino',
    description:
      'Shuffle 是一家以加密资产为先的娱乐场，主打原创游戏、真人娱乐场牌桌游戏以及体育竞猜，玩法覆盖娱乐场与体育两大板块。请遵守当地法律与年龄要求。',
    officialUrl: 'https://shuffle.com',
    featured: false,
    sortOrder: 10,
    active: true,
  },
  {
    slug: 'bc-game',
    brandColor: '#00D26A',
    name: 'BC.GAME',
    category: 'casino',
    tagline: 'Crypto casino and sportsbook',
    description:
      'BC.GAME 是一家集加密资产娱乐场与体育竞猜于一体的平台，拥有多种自研原创游戏以及完整的 $BC 代币生态系统。请遵守当地法律与年龄要求。',
    officialUrl: 'https://bc.game',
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
      'Stake 是一家成立于 2017 年的加密资产娱乐场与体育竞猜平台，以 Crash 等自研原创游戏与真人娱乐场见长。请遵守当地法律与年龄要求。',
    officialUrl: 'https://stake.com',
    featured: false,
    sortOrder: 30,
    active: true,
  },
  {
    slug: 'betfury',
    brandColor: '#FF5C00',
    name: 'BetFury',
    category: 'casino',
    tagline: 'Crypto casino',
    description:
      'BetFury 是一家围绕 BFG 代币打造的加密资产娱乐场，提供质押、原创游戏、老虎机与真人娱乐场等多种游戏选择。请遵守当地法律与年龄要求。',
    officialUrl: 'https://betfury.com',
    featured: false,
    sortOrder: 40,
    active: true,
  },
  {
    slug: 'rainbet',
    brandColor: '#8B5CF6',
    name: 'Rainbet',
    category: 'casino',
    tagline: 'Crypto casino',
    description:
      'Rainbet 是一家加密资产娱乐场，提供老虎机、真人游戏与原创游戏，还有面向社区的 rain drops 免费加密资产掉落。请遵守当地法律与年龄要求。',
    officialUrl: 'https://rainbet.com',
    featured: false,
    sortOrder: 50,
    active: true,
  },
  {
    slug: 'duelbits',
    brandColor: '#33C16C',
    name: 'Duelbits',
    category: 'casino',
    tagline: '加密娱乐场与体育博彩平台，5,000+ 游戏，迎新免费旋转与返水奖励。',
    description:
      '加密娱乐场与体育博彩平台，提供 4,000–5,000+ 游戏；新人活动 Rookie Rush 含 500 次免费旋转与 100 美元免费投注，另有 Ace\'s Rewards 返水奖励。',
    officialUrl: 'https://duelbits.io',
    featured: false,
    sortOrder: 60,
    active: true,
  },
  {
    slug: 'gamdom',
    brandColor: '#00FF77',
    name: 'Gamdom',
    category: 'casino',
    tagline: '加密娱乐场平台，注册 7 天 15% 返水。',
    description:
      '加密娱乐场平台；注册后 7 天内 15% 返水（须在注册后 6 小时内激活，返水无流水要求）。',
    officialUrl: 'https://gamdom.com',
    logoKind: 'official',
    logoPath: '/platforms/gamdom.svg',
    logoSource: 'Gamdom 官网 lockup：https://gamdom.com/static/img/logo.svg',
    featured: false,
    sortOrder: 70,
    active: true,
  },
  {
    slug: 'thrill',
    brandColor: '#FF5A1F',
    name: 'Thrill',
    category: 'casino',
    tagline: 'Crypto casino',
    description:
      'Thrill 是一家集加密资产娱乐场与体育竞猜于一体的平台，提供多种老虎机、真人荷官游戏，以及快速现代的大厅界面。请遵守当地法律与年龄要求。',
    officialUrl: 'https://thrill.com',
    featured: false,
    sortOrder: 80,
    active: true,
  },
  {
    slug: 'betpanda',
    brandColor: '#22C55E',
    name: 'Betpanda',
    category: 'casino',
    tagline: 'Crypto casino and sportsbook',
    description:
      'Betpanda 是一家集加密资产娱乐场与体育竞猜于一体的平台，提供老虎机、真人娱乐场游戏以及快速的加密资产提款服务。请遵守当地法律与年龄要求。',
    officialUrl: 'https://betpanda.io',
    featured: false,
    sortOrder: 90,
    active: true,
  },
  {
    slug: 'cloudbet',
    brandColor: '#FFB800',
    name: 'Cloudbet',
    category: 'casino',
    tagline: 'Crypto casino and sportsbook',
    description:
      'Cloudbet 是一家成立于 2013 年的加密资产体育竞猜与娱乐场平台，是最早接受比特币投注的平台之一，提供滚球投注。请遵守当地法律与年龄要求。',
    officialUrl: 'https://www.cloudbet.com',
    featured: false,
    sortOrder: 100,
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
    featured: false,
    sortOrder: 110,
    active: true,
  },
  {
    slug: 'roobet',
    brandColor: '#FFCE00',
    name: 'Roobet',
    category: 'casino',
    tagline: 'Crypto casino',
    description:
      'Roobet 是一家以原创 Crash 游戏闻名的加密资产娱乐场，除 Crash 之外还提供老虎机与真人娱乐场游戏。请遵守当地法律与年龄要求。',
    officialUrl: 'https://roobet.com',
    featured: false,
    sortOrder: 120,
    active: true,
  },
  {
    slug: 'rollbit',
    brandColor: '#FFD100',
    name: 'Rollbit',
    category: 'casino',
    tagline: '加密娱乐场与 1000 倍杠杆交易平台，首日 15% 返水。',
    description:
      '加密娱乐场与交易平台，提供 10,000+ 娱乐场游戏与最高 1000 倍杠杆期货；注册后首 24 小时 15% 返水，之后 5% 持续返水。',
    officialUrl: 'https://rollbit.com',
    featured: false,
    sortOrder: 130,
    active: true,
  },
  {
    slug: 'sportsbet',
    brandColor: '#49B356',
    name: 'Sportsbet.io',
    category: 'casino',
    tagline: '加密体育博彩与娱乐场平台，2016 年成立，首存 100% 最高 300 USDT。',
    description:
      'Yolo Group 旗下加密体育博彩与娱乐场平台，2016 年成立；首存 100% 匹配最高 300 USDT（体育或娱乐场）。',
    officialUrl: 'https://sportsbet.io',
    featured: false,
    sortOrder: 140,
    // 已下架（2026-12-03，生产 D1 active=0 且 deleted_at 已置）：不计入在线数，条目保留供历史引用。
    active: false,
  },
  {
    slug: 'fortunejack',
    brandColor: '#D9A441',
    name: 'FortuneJack',
    category: 'casino',
    tagline: '老牌比特币娱乐场与体育博彩平台，2014 年成立，迎新免费旋转与免费投注。',
    description:
      '2014 年成立的老牌比特币娱乐场与体育博彩平台；娱乐场迎新分 4 项任务，免费旋转共最高 5,000 次，体育免费投注最高 200 美元。',
    officialUrl: 'https://fortunejack.com',
    featured: false,
    sortOrder: 150,
    active: true,
  },
  {
    slug: 'mexc',
    brandColor: '#1972E2',
    name: 'MEXC',
    category: 'cex',
    tagline: '全球化加密资产交易平台，现货与衍生品品类齐全，新人礼包最高 10,000 USDT。',
    description:
      '成立于 2018 年的全球化加密资产交易平台，提供现货、合约等交易服务，支持多语种界面。',
    officialUrl: 'https://www.mexc.com',
    featured: false,
    sortOrder: 31,
    active: true,
  },
  {
    slug: 'htx',
    brandColor: '#007FFF',
    name: 'HTX',
    category: 'cex',
    tagline: '老牌全球加密资产交易平台（原火币），现货与合约交易。',
    description:
      '原火币（Huobi），2023 年 9 月更名为 HTX 的全球加密资产交易平台，提供现货与合约交易服务。',
    officialUrl: 'https://www.htx.com',
    featured: false,
    sortOrder: 32,
    active: true,
  },
  {
    slug: 'bingx',
    brandColor: '#0F5FFF',
    name: 'BingX',
    category: 'cex',
    tagline: '全球加密资产交易平台，以跟单交易见长。',
    description:
      '2018 年成立的全球加密资产交易平台，以跟单交易与合约交易见长。',
    officialUrl: 'https://www.bingx.com',
    featured: false,
    sortOrder: 33,
    active: true,
  },
  {
    slug: 'coinex',
    brandColor: '#0EAD98',
    name: 'CoinEx',
    category: 'cex',
    tagline: '全球加密资产交易平台，提供现货与衍生品交易服务。',
    description:
      '2017 年成立的全球加密资产交易平台，提供现货与衍生品交易服务。',
    officialUrl: 'https://www.coinex.com',
    logoKind: 'official',
    logoPath: '/platforms/coinex.svg',
    logoSource: 'CoinEx 官网白字 lockup：https://www.coinex.com/_assets/img/logo-white.svg',
    featured: false,
    sortOrder: 34,
    // 已关闭（2026-12-01 停用，生产 D1 active=0；提现截至 2026-12-22）：不计入在线数，条目保留供历史引用。
    active: false,
  },
  {
    slug: 'phemex',
    brandColor: '#59D9D9',
    name: 'Phemex',
    category: 'cex',
    tagline: '全球加密资产交易平台，2019 年成立，合约与现货交易。',
    description:
      '2019 年成立的全球加密资产交易平台，拥有 1,000 万以上用户与 100% 储备证明，提供合约与现货交易服务。2025 年 1 月曾发生约 8,500 万美元安全事件。',
    officialUrl: 'https://www.phemex.com',
    logoKind: 'official',
    logoPath: '/platforms/phemex.svg',
    logoSource: 'Phemex 官网新版 lockup（仅取官方渐变双烛台图形，字标白字重排）：https://static.phemex.com/s/home/logo/logo-black-newhome-v3.svg',
    featured: false,
    sortOrder: 35,
    active: true,
  },
  {
    slug: 'dydx',
    brandColor: '#6966FF',
    name: 'dYdX',
    category: 'dex',
    tagline: '去中心化永续合约交易平台，交易在链上结算。',
    description:
      '去中心化永续合约交易平台，交易在链上结算；美国/加拿大等受限地区不可用。',
    officialUrl: 'https://dydx.trade',
    logoKind: 'official',
    logoPath: '/platforms/dydx.svg',
    logoSource: 'dYdX 官方 mark（浅色版）：https://dydx.trade/logos/',
    featured: false,
    sortOrder: 36,
    active: true,
  },
  {
    slug: 'jupiter',
    brandColor: '#C7F284',
    name: 'Jupiter',
    category: 'dex',
    tagline: 'Solana 生态去中心化交易聚合器，聚合多家 DEX 流动性。',
    description:
      'Solana 生态去中心化交易聚合器，聚合多个去中心化交易所的流动性，帮助用户获得更优兑换价格。',
    officialUrl: 'https://jup.ag',
    logoKind: 'official',
    logoPath: '/platforms/jupiter.svg',
    logoSource: 'Jupiter 官方 Brand Kit（logowithtext-dark.svg）：https://github.com/jup-ag/docs/blob/main/static/files/brand-kit/jupiter-brand-kit.zip',
    featured: false,
    sortOrder: 37,
    active: true,
  },
  {
    slug: 'lighter',
    brandColor: '#0099FF',
    name: 'Lighter',
    category: 'dex',
    tagline: '零知识证明二层永续与现货去中心化交易平台。',
    description:
      '基于自研二层网络的零知识证明永续与现货去中心化交易平台，2025 年 10 月主网上线。',
    officialUrl: 'https://lighter.xyz',
    logoKind: 'official',
    logoPath: '/platforms/lighter.svg',
    logoSource: 'Lighter 官网白字 mark：https://lighter.xyz/media/logo-mark.svg',
    featured: false,
    sortOrder: 38,
    active: true,
  },
  {
    slug: 'paradex',
    brandColor: '#CC38FF',
    name: 'Paradex',
    category: 'dex',
    tagline: 'Starknet 生态永续合约去中心化交易平台。',
    description:
      'Starknet 生态永续合约去中心化交易平台，2023 年上线。',
    officialUrl: 'https://paradex.trade',
    logoSource: 'JB8.ai 二次设计展示素材（首字母标 + 文字字标，不复制官方图形商标；Paradex Media Kit 条款禁用于自有产品服务，故不直接使用官方文件，品牌主色 #CC38FF 以官网为准）',
    featured: false,
    sortOrder: 39,
    active: true,
  },
];

// 注：sortOrder 按需求书顺序排列（GMGN 原为 16，已于 2026-11-27 下线，
// BK8 原为赌场末位 160，已于 2026-11-28 下线，
// 其余平台 sortOrder 保持不变）；本数组共 43 条真实平台
//（CEX 15 + DEX 13 + Casino 15），Aster 为 Chain DEX 第 10 家（按原顺序）；
// 扩容 14 家 sortOrder 为 31–44（2026-11-27，G 组）——赌场除外：赌场 15 家
// sortOrder 已按 2026-11-28 04:49 用户决定重排为分类内 10/20/…/160
//（7 家优先置顶，见本文件赌场块头注与 database/migration-036）。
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
