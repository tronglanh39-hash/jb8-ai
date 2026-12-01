/**
 * JB8.ai — 平台标签静态数据（C 组，2026-11-27，第二轮调整）
 *
 * 标签同时服务 Web3 平台（CEX / Chain DEX / Crypto Casino）与 Fun Web 站点，
 * 同一张表、同一套分类词表，靠 platform_id 关联（见 database/migration-016-tags.sql）。
 *
 * 口径：
 * - 只打有依据的标签。依据 = 站内已核实记录（lib/data/platforms.ts 描述、
 *   docs/EXPANSION_CANDIDATES_20261127.md、docs/REWARDS_RESEARCH_20261127.md、
 *   docs/FUN_WEB_RESEARCH_20261127.md）+ 本轮补充核实（2026-11-27 网页核查，
 *   见 C 组汇报 §2）。不确定的不打，绝不编造。
 * - 「衍生品」不单独立标签：合约（永续/交割）与期权已覆盖衍生品的两个
 *   可核实子类，避免同一事实重复打标。
 * - TAG_ASSIGNMENTS 是 43 家 Web3 平台的首批打标，随 migration-016 落库
 *   （BK8 已于 2026-11-28 下线，打标随 migration-037 清理）。
 *   TAG_ASSIGNMENTS_FUN_WEB_PROPOSED 是 Fun Web 6 站的提议打标（H 组子类目
 *   migration-019、G 组 VPN migration-018 落定后，由 F 组集成时统一落定，
 *   见 database/seed-tags-fun-web-proposed.sql；本文件只作提议，不自动落库）。
 * - vpn / video-streaming 两个标签已定义、暂无打标：等 G 组 VPN 行与
 *   用户后续添加的影视站落定后由后台或 F 组打标。
 *
 * 九语言：每个标签 9 语言名称齐全（zh-CN / zh-TW / en / ko / ja / ar / th / es / fr）。
 * 缺译时前台回退英文并标注（见 lib/tags.ts resolveTagName）。
 */

export const TAG_LOCALES = [
  "zh-CN",
  "zh-TW",
  "en",
  "ko",
  "ja",
  "ar",
  "th",
  "es",
  "fr",
] as const;

export type TagLocale = (typeof TAG_LOCALES)[number];

export interface TagDefinition {
  /** URL 与代码用 slug，如 'copy-trading'。 */
  slug: string;
  /** 展示顺序（10 步进）。 */
  sortOrder: number;
  /** 九语言名称（缺一不可，见 tests/tags.test.ts）。 */
  names: Record<TagLocale, string>;
}

/** D1 id 口径：'tag_' + slug 中的 '-' 换成 '_'（如 tag_copy_trading）。 */
export function tagId(slug: string): string {
  return `tag_${slug.replace(/-/g, "_")}`;
}

export const TAG_DEFINITIONS: TagDefinition[] = [
  {
    slug: "spot",
    sortOrder: 10,
    names: {
      "zh-CN": "现货",
      "zh-TW": "現貨",
      en: "Spot",
      ko: "현물",
      ja: "現物",
      ar: "التداول الفوري",
      th: "สปอต",
      es: "Spot",
      fr: "Spot",
    },
  },
  {
    slug: "futures",
    sortOrder: 20,
    names: {
      "zh-CN": "合约",
      "zh-TW": "合約",
      en: "Futures",
      ko: "선물",
      ja: "先物",
      ar: "العقود الآجلة",
      th: "ฟิวเจอร์ส",
      es: "Futuros",
      fr: "Futures",
    },
  },
  {
    slug: "options",
    sortOrder: 30,
    names: {
      "zh-CN": "期权",
      "zh-TW": "期權",
      en: "Options",
      ko: "옵션",
      ja: "オプション",
      ar: "الخيارات",
      th: "ออปชัน",
      es: "Opciones",
      fr: "Options",
    },
  },
  {
    slug: "staking",
    sortOrder: 40,
    names: {
      "zh-CN": "质押",
      "zh-TW": "質押",
      en: "Staking",
      ko: "스테이킹",
      ja: "ステーキング",
      ar: "الستيكينغ",
      th: "สเตกกิง",
      es: "Staking",
      fr: "Staking",
    },
  },
  {
    slug: "copy-trading",
    sortOrder: 50,
    names: {
      "zh-CN": "跟单",
      "zh-TW": "跟單",
      en: "Copy Trading",
      ko: "카피 트레이딩",
      ja: "コピートレード",
      ar: "نسخ التداول",
      th: "คัดลอกการเทรด",
      es: "Copy Trading",
      fr: "Copy Trading",
    },
  },
  {
    slug: "swap",
    sortOrder: 60,
    names: {
      "zh-CN": "兑换",
      "zh-TW": "兌換",
      en: "Swap",
      ko: "스왑",
      ja: "スワップ",
      ar: "المبادلة",
      th: "สวอป",
      es: "Swap",
      fr: "Swap",
    },
  },
  {
    slug: "aggregator",
    sortOrder: 70,
    names: {
      "zh-CN": "聚合器",
      "zh-TW": "聚合器",
      en: "Aggregator",
      ko: "애그리게이터",
      ja: "アグリゲーター",
      ar: "المُجمِّع",
      th: "ตัวรวบรวมสภาพคล่อง",
      es: "Agregador",
      fr: "Agrégateur",
    },
  },
  {
    slug: "wallet",
    sortOrder: 80,
    names: {
      "zh-CN": "钱包",
      "zh-TW": "錢包",
      en: "Wallet",
      ko: "지갑",
      ja: "ウォレット",
      ar: "المحفظة",
      th: "กระเป๋าเงิน",
      es: "Billetera",
      fr: "Portefeuille",
    },
  },
  {
    slug: "sports-betting",
    sortOrder: 90,
    names: {
      "zh-CN": "体育博彩",
      "zh-TW": "體育博彩",
      en: "Sports Betting",
      ko: "스포츠 베팅",
      ja: "スポーツベッティング",
      ar: "المراهنات الرياضية",
      th: "เดิมพันกีฬา",
      es: "Apuestas deportivas",
      fr: "Paris sportifs",
    },
  },
  {
    slug: "live-casino",
    sortOrder: 100,
    names: {
      "zh-CN": "真人娱乐",
      "zh-TW": "真人娛樂",
      en: "Live Casino",
      ko: "라이브 카지노",
      ja: "ライブカジノ",
      ar: "الكازينو المباشر",
      th: "คาสิโนสด",
      es: "Casino en vivo",
      fr: "Casino en direct",
    },
  },
  {
    slug: "slots",
    sortOrder: 110,
    names: {
      "zh-CN": "老虎机",
      "zh-TW": "老虎機",
      en: "Slots",
      ko: "슬롯",
      ja: "スロット",
      ar: "ماكينات القمار",
      th: "สล็อต",
      es: "Tragaperras",
      fr: "Machines à sous",
    },
  },
  {
    slug: "live-stream",
    sortOrder: 120,
    names: {
      "zh-CN": "直播",
      "zh-TW": "直播",
      en: "Live Stream",
      ko: "라이브 스트리밍",
      ja: "ライブ配信",
      ar: "البث المباشر",
      th: "ไลฟ์สตรีม",
      es: "Transmisión en vivo",
      fr: "Diffusion en direct",
    },
  },
  {
    slug: "sports-live",
    sortOrder: 130,
    names: {
      "zh-CN": "体育直播",
      "zh-TW": "體育直播",
      en: "Sports Live",
      ko: "스포츠 생중계",
      ja: "スポーツ中継",
      ar: "بث رياضي مباشر",
      th: "ถ่ายทอดสดกีฬา",
      es: "Deportes en vivo",
      fr: "Sport en direct",
    },
  },
  {
    slug: "adult-video",
    sortOrder: 140,
    names: {
      "zh-CN": "成人视频",
      "zh-TW": "成人影片",
      en: "Adult Videos",
      ko: "성인 동영상",
      ja: "アダルト動画",
      ar: "فيديوهات للبالغين",
      th: "วิดีโอผู้ใหญ่",
      es: "Vídeos para adultos",
      fr: "Vidéos pour adultes",
    },
  },
  {
    slug: "vpn",
    sortOrder: 150,
    names: {
      "zh-CN": "VPN",
      "zh-TW": "VPN",
      en: "VPN",
      ko: "VPN",
      ja: "VPN",
      ar: "VPN",
      th: "VPN",
      es: "VPN",
      fr: "VPN",
    },
  },
  {
    slug: "video-streaming",
    sortOrder: 160,
    names: {
      "zh-CN": "影视",
      "zh-TW": "影視",
      en: "Video Streaming",
      ko: "영상 스트리밍",
      ja: "動画配信",
      ar: "بث الفيديو",
      th: "สตรีมวิดีโอ",
      es: "Streaming de vídeo",
      fr: "Streaming vidéo",
    },
  },
];

/**
 * 43 家 Web3 平台首批打标（平台 slug → 标签 slug 数组）。
 * 依据逐家见 C 组汇报 §2；未核实的不打：
 * - Jupiter（F3 C9，2026-11-28 复核）：Perps（最高 100–250x，JLP 池）与 JupSOL
 *   流动性质押均已在 docs.jup.ag 官方文档核实，补 futures + staking。
 * - Phemex（F3 C9）：PT 质押 → vePT（治理 + 收益 + 手续费折扣）与 Phemex Earn
 *   链上质押（ETH/SOL）均已在 phemex.com 官方核实，补 staking。
 * - CoinEx（F3 C9）：质押（SOL/TRX/ADA/CET）、一键兑换 Swap、跟单交易均已在
 *   coinex.com 官方核实，补 staking + swap + copy-trading。
 * - Cwallet 打 wallet：其本体是托管钱包 + Pro Trade（现货/永续），分类仍为 CEX。
 */
export const TAG_ASSIGNMENTS: Record<string, string[]> = {
  // CEX（15 家）
  binance: ["spot", "futures", "options", "copy-trading", "staking"],
  okx: ["spot", "futures", "options", "copy-trading", "staking", "wallet"],
  bybit: ["spot", "futures", "options", "copy-trading", "staking"],
  coinbase: ["spot", "futures", "staking"],
  kraken: ["spot", "futures", "staking"],
  upbit: ["spot", "staking"],
  bitget: ["spot", "futures", "copy-trading", "staking"],
  kucoin: ["spot", "futures", "copy-trading", "staking"],
  "gate-io": ["spot", "futures", "options", "copy-trading", "staking"],
  cwallet: ["spot", "futures", "staking", "wallet"],
  mexc: ["spot", "futures", "staking"],
  htx: ["spot", "futures", "copy-trading", "staking"],
  bingx: ["spot", "futures", "copy-trading", "staking"],
  coinex: ["spot", "futures", "staking", "swap", "copy-trading"],
  phemex: ["spot", "futures", "copy-trading", "staking"],
  // Chain DEX（13 家）
  "1inch": ["swap", "aggregator"],
  pancakeswap: ["swap", "staking"],
  gmx: ["swap", "futures", "staking"],
  uniswap: ["swap"],
  hyperliquid: ["spot", "futures", "staking"],
  tokenpocket: ["wallet", "swap"],
  imtoken: ["wallet", "swap"],
  metamask: ["wallet", "swap"],
  aster: ["spot", "futures"],
  dydx: ["futures"],
  jupiter: ["swap", "aggregator", "futures", "staking"],
  lighter: ["spot", "futures"],
  paradex: ["futures"],
  // Crypto Casino（15 家；Rollbit 另有 1000x 合约交易）
  "bc-game": ["slots", "live-casino", "sports-betting"],
  stake: ["slots", "live-casino", "sports-betting"],
  shuffle: ["slots", "live-casino", "sports-betting"],
  thrill: ["slots", "live-casino", "sports-betting"],
  betfury: ["slots", "live-casino", "sports-betting"],
  betpanda: ["slots", "live-casino", "sports-betting"],
  rainbet: ["slots", "live-casino", "sports-betting"],
  cloudbet: ["slots", "live-casino", "sports-betting"],
  dexsport: ["slots", "live-casino", "sports-betting"],
  roobet: ["slots", "live-casino", "sports-betting"],
  duelbits: ["slots", "live-casino", "sports-betting"],
  rollbit: ["slots", "live-casino", "sports-betting", "futures"],
  gamdom: ["slots", "live-casino", "sports-betting"],
  sportsbet: ["slots", "live-casino", "sports-betting"],
  fortunejack: ["slots", "live-casino", "sports-betting"],
};

/**
 * Fun Web 6 站提议打标（只作提议，不随 migration-016 落库）。
 * 依据：docs/FUN_WEB_RESEARCH_20261127.md（5 家成人视频站业务事实；
 * xHamster 明确含直播）+ 用户 2026-11-27 23:28 决定（ESLive 体育直播，
 * 非成人）。VPN 两站（G 组 migration-018）与影视站（用户后续添加）待
 * 行落定后打 vpn / video-streaming 标签。
 * J 组 2026-11-27：VPN 两站已在 database/migration-022-content-enrichment.sql
 * §4 正式落库（nordvpn / surfshark → vpn），此处静态表同步补齐，保持一致。
 */
export const TAG_ASSIGNMENTS_FUN_WEB_PROPOSED: Record<string, string[]> = {
  missav: ["adult-video"],
  pornhub: ["adult-video"],
  xvideos: ["adult-video"],
  xnxx: ["adult-video"],
  xhamster: ["adult-video", "live-stream"],
  eslive: ["sports-live", "live-stream"],
  nordvpn: ["vpn"],
  surfshark: ["vpn"],
};
