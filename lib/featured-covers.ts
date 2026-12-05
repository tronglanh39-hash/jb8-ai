/**
 * 首页资讯精选三篇 Top-5 专题封面多语言变体（显式清单）。
 *
 * 背景：三篇 Top-5 文章的 featured_image 是单张中文封面，全语言都显示中文。
 * 设计按语种出变体 cover.{locale}.png（各文章目录下），此处用显式清单列出
 * 已核实存在的文件路径，不靠猜文件名、不动态拼路径。
 *
 * 色系（用户 2026-12-04 10:01 选定黑金系）：
 * - 主清单 TOP5_COVER_MANIFEST_BLACKGOLD：黑金变体 cover.{locale}.blackgold.png，
 *   3 篇 × 10 语种 = 30 条（含 zh-CN——黑金版 zh-CN 亦已出图，不再回退原封面）。
 * - 回退清单 TOP5_COVER_MANIFEST：紫系默认变体 cover.{locale}.png，27 条
 *   （zh-CN 除外——原封面本身就是中文封面，紫系无 zh-CN 变体）。
 *
 * 回退链：黑金变体 → 紫系变体 → 原 featured_image。
 * 清单合入规则：只合入已核实存在于磁盘上的文件。设计出图完工后逐一核对
 * 文件在位再合入；未核实的文件绝不进清单。
 */
export const TOP5_COVER_MANIFEST_BLACKGOLD: Record<
  string,
  Record<string, string>
> = {
  // 2026-12-04 10:02 核对：30/30 文件在位（每篇 10 语种，均为有效 PNG 2048×1152）。
  "top-5-asian-online-casinos-2026": {
    "zh-CN": "/articles/top5-casinos-2026/cover.zh-CN.blackgold.png",
    "zh-TW": "/articles/top5-casinos-2026/cover.zh-TW.blackgold.png",
    en: "/articles/top5-casinos-2026/cover.en.blackgold.png",
    ko: "/articles/top5-casinos-2026/cover.ko.blackgold.png",
    ja: "/articles/top5-casinos-2026/cover.ja.blackgold.png",
    ar: "/articles/top5-casinos-2026/cover.ar.blackgold.png",
    th: "/articles/top5-casinos-2026/cover.th.blackgold.png",
    es: "/articles/top5-casinos-2026/cover.es.blackgold.png",
    fr: "/articles/top5-casinos-2026/cover.fr.blackgold.png",
    ru: "/articles/top5-casinos-2026/cover.ru.blackgold.png",
  },
  "top-5-crypto-exchanges-2026": {
    "zh-CN": "/articles/top5-crypto-exchanges-2026/cover.zh-CN.blackgold.png",
    "zh-TW": "/articles/top5-crypto-exchanges-2026/cover.zh-TW.blackgold.png",
    en: "/articles/top5-crypto-exchanges-2026/cover.en.blackgold.png",
    ko: "/articles/top5-crypto-exchanges-2026/cover.ko.blackgold.png",
    ja: "/articles/top5-crypto-exchanges-2026/cover.ja.blackgold.png",
    ar: "/articles/top5-crypto-exchanges-2026/cover.ar.blackgold.png",
    th: "/articles/top5-crypto-exchanges-2026/cover.th.blackgold.png",
    es: "/articles/top5-crypto-exchanges-2026/cover.es.blackgold.png",
    fr: "/articles/top5-crypto-exchanges-2026/cover.fr.blackgold.png",
    ru: "/articles/top5-crypto-exchanges-2026/cover.ru.blackgold.png",
  },
  "top-5-crypto-casinos-2026": {
    "zh-CN": "/articles/top5-crypto-casinos-2026/cover.zh-CN.blackgold.png",
    "zh-TW": "/articles/top5-crypto-casinos-2026/cover.zh-TW.blackgold.png",
    en: "/articles/top5-crypto-casinos-2026/cover.en.blackgold.png",
    ko: "/articles/top5-crypto-casinos-2026/cover.ko.blackgold.png",
    ja: "/articles/top5-crypto-casinos-2026/cover.ja.blackgold.png",
    ar: "/articles/top5-crypto-casinos-2026/cover.ar.blackgold.png",
    th: "/articles/top5-crypto-casinos-2026/cover.th.blackgold.png",
    es: "/articles/top5-crypto-casinos-2026/cover.es.blackgold.png",
    fr: "/articles/top5-crypto-casinos-2026/cover.fr.blackgold.png",
    ru: "/articles/top5-crypto-casinos-2026/cover.ru.blackgold.png",
  },
};

/** 紫系默认变体（回退清单）：cover.{locale}.png，27 条；zh-CN 不在清单里。 */
export const TOP5_COVER_MANIFEST: Record<string, Record<string, string>> = {
  // 2026-12-03 21:34 核对：27/27 文件在位（每篇 9 语种，均为有效 PNG 2048×1152）。
  // 合入 27 条（zh-CN 除外——原封面即中文封面，zh-CN 恒回退原封面）。
  "top-5-asian-online-casinos-2026": {
    "zh-TW": "/articles/top5-casinos-2026/cover.zh-TW.png",
    en: "/articles/top5-casinos-2026/cover.en.png",
    ko: "/articles/top5-casinos-2026/cover.ko.png",
    ja: "/articles/top5-casinos-2026/cover.ja.png",
    ar: "/articles/top5-casinos-2026/cover.ar.png",
    th: "/articles/top5-casinos-2026/cover.th.png",
    es: "/articles/top5-casinos-2026/cover.es.png",
    fr: "/articles/top5-casinos-2026/cover.fr.png",
    ru: "/articles/top5-casinos-2026/cover.ru.png",
  },
  "top-5-crypto-exchanges-2026": {
    "zh-TW": "/articles/top5-crypto-exchanges-2026/cover.zh-TW.png",
    en: "/articles/top5-crypto-exchanges-2026/cover.en.png",
    ko: "/articles/top5-crypto-exchanges-2026/cover.ko.png",
    ja: "/articles/top5-crypto-exchanges-2026/cover.ja.png",
    ar: "/articles/top5-crypto-exchanges-2026/cover.ar.png",
    th: "/articles/top5-crypto-exchanges-2026/cover.th.png",
    es: "/articles/top5-crypto-exchanges-2026/cover.es.png",
    fr: "/articles/top5-crypto-exchanges-2026/cover.fr.png",
    ru: "/articles/top5-crypto-exchanges-2026/cover.ru.png",
  },
  "top-5-crypto-casinos-2026": {
    "zh-TW": "/articles/top5-crypto-casinos-2026/cover.zh-TW.png",
    en: "/articles/top5-crypto-casinos-2026/cover.en.png",
    ko: "/articles/top5-crypto-casinos-2026/cover.ko.png",
    ja: "/articles/top5-crypto-casinos-2026/cover.ja.png",
    ar: "/articles/top5-crypto-casinos-2026/cover.ar.png",
    th: "/articles/top5-crypto-casinos-2026/cover.th.png",
    es: "/articles/top5-crypto-casinos-2026/cover.es.png",
    fr: "/articles/top5-crypto-casinos-2026/cover.fr.png",
    ru: "/articles/top5-crypto-casinos-2026/cover.ru.png",
  },
};

/**
 * 解析 Top-5 文章封面：黑金变体 → 紫系变体 → 原封面。
 * 非 Top-5 slug（不在清单里）一律回退原封面，其他文章不受影响。
 * manifest 参省缺时用 TOP5_COVER_MANIFEST_BLACKGOLD；fallbackManifest
 * 参省缺时为空（无紫系回退）；测试可传入自备清单。
 * 生产调用方（cms-store.ts、featured-feed.ts）须显式传两个清单，
 * 以保证黑金缺失时回退紫系变体。
 */
export function resolveTop5CoverImageUrl(
  slug: string,
  locale: string,
  fallbackImageUrl: string | null,
  manifest: Record<string, Record<string, string>> = TOP5_COVER_MANIFEST_BLACKGOLD,
  fallbackManifest: Record<string, Record<string, string>> = {},
): string | null {
  const variant = manifest[slug]?.[locale];
  if (variant && variant.trim() !== "") return variant;
  const purple = fallbackManifest[slug]?.[locale];
  if (purple && purple.trim() !== "") return purple;
  return fallbackImageUrl;
}

/**
 * 评测文章信息图英文版（显式清单）。
 *
 * 背景：92 篇已发布评测文章的 featured_image 是中文信息图 SVG（/article-images/*.svg），
 * 非中文语种列表页与详情页均显示中文图内文字。英文版按原图版式与数据结构，
 * 仅把中文文本节点换成英文（数字逐张核对正文与六维分项，须更正的已按正确值写），
 * 文件名 {slug}.en.svg，不覆盖原中文图。
 *
 * 清单合入规则：只合入已核实存在于磁盘上的文件（2026-12-04 核对：91/91 在位）。
 * 未生成英文版的 slug（如 dydx-review-2026，1 项无法核实而跳过）不在清单里，
 * 解析时回退原图。设计出图完工后逐一核对文件在位再合入；未核实的文件绝不进清单。
 */
export const ARTICLE_INFOGRAPHIC_EN_MANIFEST: Record<string, string> = {
  "1inch-review-2026": "/article-images/1inch-review-2026.en.svg",
  "ai-web3-scenarios-2026": "/article-images/ai-web3-scenarios-2026.en.svg",
  "asia-crypto-policy-comparison-2026": "/article-images/asia-crypto-policy-comparison-2026.en.svg",
  "aster-review-2026": "/article-images/aster-review-2026.en.svg",
  "bc-game-review-2026": "/article-images/bc-game-review-2026.en.svg",
  "betfury-review-2026": "/article-images/betfury-review-2026.en.svg",
  "betpanda-review-2026": "/article-images/betpanda-review-2026.en.svg",
  "binance-review-2026": "/article-images/binance-review-2026.en.svg",
  "bingx-review-2026": "/article-images/bingx-review-2026.en.svg",
  "bitcoin-etf-flows-guide-2026": "/article-images/bitcoin-etf-flows-guide-2026.en.svg",
  "bitcoin-network-status-guide-2026": "/article-images/bitcoin-network-status-guide-2026.en.svg",
  "bitget-review-2026": "/article-images/bitget-review-2026.en.svg",
  "bitstarz-review-2026": "/article-images/bitstarz-review-2026.en.svg",
  "blockchain-explorer-intro-2026": "/article-images/blockchain-explorer-intro-2026.en.svg",
  "bnb-chain-ecosystem-guide-2026": "/article-images/bnb-chain-ecosystem-guide-2026.en.svg",
  "bybit-review-2026": "/article-images/bybit-review-2026.en.svg",
  "cloudbet-review-2026": "/article-images/cloudbet-review-2026.en.svg",
  "coinbase-review-2026": "/article-images/coinbase-review-2026.en.svg",
  "cross-chain-bridge-guide-2026": "/article-images/cross-chain-bridge-guide-2026.en.svg",
  "cross-chain-transfer-guide-2026": "/article-images/cross-chain-transfer-guide-2026.en.svg",
  "crypto-hack-postmortem-guide-2026": "/article-images/crypto-hack-postmortem-guide-2026.en.svg",
  "crypto-market-cycle-guide-2026": "/article-images/crypto-market-cycle-guide-2026.en.svg",
  "cwallet-review-2026": "/article-images/cwallet-review-2026.en.svg",
  "decentralized-compute-guide-2026": "/article-images/decentralized-compute-guide-2026.en.svg",
  "defi-lending-liquidation-guide-2026": "/article-images/defi-lending-liquidation-guide-2026.en.svg",
  "defi-tvl-guide-2026": "/article-images/defi-tvl-guide-2026.en.svg",
  "dex-aggregator-guide-2026": "/article-images/dex-aggregator-guide-2026.en.svg",
  "dex-swap-guide-2026": "/article-images/dex-swap-guide-2026.en.svg",
  "dex-vs-cex-guide-2026": "/article-images/dex-vs-cex-guide-2026.en.svg",
  "dexsport-review-2026": "/article-images/dexsport-review-2026.en.svg",
  "duelbits-review-2026": "/article-images/duelbits-review-2026.en.svg",
  "eth-staking-guide-2026": "/article-images/eth-staking-guide-2026.en.svg",
  "ethereum-upgrade-roadmap-2026": "/article-images/ethereum-upgrade-roadmap-2026.en.svg",
  "exchange-proof-of-reserves-guide-2026": "/article-images/exchange-proof-of-reserves-guide-2026.en.svg",
  "first-cex-trade-guide-2026": "/article-images/first-cex-trade-guide-2026.en.svg",
  "fortunejack-review-2026": "/article-images/fortunejack-review-2026.en.svg",
  "fun-community-guide-2026": "/article-images/fun-community-guide-2026.en.svg",
  "gamdom-review-2026": "/article-images/gamdom-review-2026.en.svg",
  "gas-fee-guide-2026": "/article-images/gas-fee-guide-2026.en.svg",
  "gate-io-review-2026": "/article-images/gate-io-review-2026.en.svg",
  "gmx-review-2026": "/article-images/gmx-review-2026.en.svg",
  "htx-review-2026": "/article-images/htx-review-2026.en.svg",
  "hyperliquid-review-2026": "/article-images/hyperliquid-review-2026.en.svg",
  "imtoken-review-2026": "/article-images/imtoken-review-2026.en.svg",
  "jupiter-review-2026": "/article-images/jupiter-review-2026.en.svg",
  "kings-review-2026": "/article-images/kings-review-2026.en.svg",
  "kraken-review-2026": "/article-images/kraken-review-2026.en.svg",
  "kucoin-review-2026": "/article-images/kucoin-review-2026.en.svg",
  "layer1-comparison-framework-2026": "/article-images/layer1-comparison-framework-2026.en.svg",
  "layer2-intro-guide-2026": "/article-images/layer2-intro-guide-2026.en.svg",
  "lighter-review-2026": "/article-images/lighter-review-2026.en.svg",
  "metamask-review-2026": "/article-images/metamask-review-2026.en.svg",
  "mexc-review-2026": "/article-images/mexc-review-2026.en.svg",
  "mica-framework-guide-2026": "/article-images/mica-framework-guide-2026.en.svg",
  "multi-chain-explorer-guide-2026": "/article-images/multi-chain-explorer-guide-2026.en.svg",
  "okx-review-2026": "/article-images/okx-review-2026.en.svg",
  "pancakeswap-review-2026": "/article-images/pancakeswap-review-2026.en.svg",
  "paradex-review-2026": "/article-images/paradex-review-2026.en.svg",
  "perpetual-dex-guide-2026": "/article-images/perpetual-dex-guide-2026.en.svg",
  "phemex-review-2026": "/article-images/phemex-review-2026.en.svg",
  "rainbet-review-2026": "/article-images/rainbet-review-2026.en.svg",
  "rollbit-review-2026": "/article-images/rollbit-review-2026.en.svg",
  "roobet-review-2026": "/article-images/roobet-review-2026.en.svg",
  "rwa-tokenization-guide-2026": "/article-images/rwa-tokenization-guide-2026.en.svg",
  "seed-phrase-backup-guide-2026": "/article-images/seed-phrase-backup-guide-2026.en.svg",
  "seed-phrase-theft-paths-2026": "/article-images/seed-phrase-theft-paths-2026.en.svg",
  "shuffle-review-2026": "/article-images/shuffle-review-2026.en.svg",
  "smart-contract-audit-guide-2026": "/article-images/smart-contract-audit-guide-2026.en.svg",
  "solana-ecosystem-guide-2026": "/article-images/solana-ecosystem-guide-2026.en.svg",
  "solana-ecosystem-tracking-guide-2026": "/article-images/solana-ecosystem-tracking-guide-2026.en.svg",
  "sportsbet-review-2026": "/article-images/sportsbet-review-2026.en.svg",
  "stablecoin-collateral-models-2026": "/article-images/stablecoin-collateral-models-2026.en.svg",
  "stablecoin-regulation-guide-2026": "/article-images/stablecoin-regulation-guide-2026.en.svg",
  "stake-review-2026": "/article-images/stake-review-2026.en.svg",
  "staking-finance-guide-2026": "/article-images/staking-finance-guide-2026.en.svg",
  "telegram-community-guide-2026": "/article-images/telegram-community-guide-2026.en.svg",
  "thrill-review-2026": "/article-images/thrill-review-2026.en.svg",
  "token-contract-verify-guide-2026": "/article-images/token-contract-verify-guide-2026.en.svg",
  "tokenized-treasury-guide-2026": "/article-images/tokenized-treasury-guide-2026.en.svg",
  "tokenpocket-review-2026": "/article-images/tokenpocket-review-2026.en.svg",
  "tx-hash-lookup-guide-2026": "/article-images/tx-hash-lookup-guide-2026.en.svg",
  "uniswap-review-2026": "/article-images/uniswap-review-2026.en.svg",
  "upbit-review-2026": "/article-images/upbit-review-2026.en.svg",
  "us-crypto-regulation-guide-2026": "/article-images/us-crypto-regulation-guide-2026.en.svg",
  "wallet-address-lookup-guide-2026": "/article-images/wallet-address-lookup-guide-2026.en.svg",
  "web3-ama-events-guide-2026": "/article-images/web3-ama-events-guide-2026.en.svg",
  "web3-anti-scam-guide-2026": "/article-images/web3-anti-scam-guide-2026.en.svg",
  "web3-dev-learning-guide-2026": "/article-images/web3-dev-learning-guide-2026.en.svg",
  "web3-funding-tracking-guide-2026": "/article-images/web3-funding-tracking-guide-2026.en.svg",
  "web3-monthly-review-method-2026": "/article-images/web3-monthly-review-method-2026.en.svg",
  "whale-transfer-myths-2026": "/article-images/whale-transfer-myths-2026.en.svg",
};

/**
 * 解析评测文章信息图：非中文语种优先英文版，缺英文版回退原图；中文语种恒用原图。
 * - /article-images/*.svg（评测信息图）：按 ARTICLE_INFOGRAPHIC_EN_MANIFEST
 *   映射到 {slug}.en.svg；清单外回退原图。
 * - 十二月大事记时间线图（R2 上传 PNG）：中英文版成对上传，英文版为同 32 hex
 *   加 .en 后缀（见 sync-chart.py）；仅 slug 为 december-events-article-2026
 *   且 URL 形为 /api/uploads/file/uploads/article/2026/12/<32hex>.png 时映射，
 *   其他 R2 上传图一律原样返回。
 * imageUrl 为空时返回空。
 */
export function resolveArticleInfographicUrl(
  slug: string,
  locale: string,
  imageUrl: string | null,
  manifest: Record<string, string> = ARTICLE_INFOGRAPHIC_EN_MANIFEST,
): string | null {
  if (!imageUrl) return imageUrl;
  if (locale === "zh-CN" || locale === "zh-TW") return imageUrl;
  if (
    slug === "december-events-article-2026" &&
    /^\/api\/uploads\/file\/uploads\/article\/2026\/12\/[0-9a-f]{32}\.png$/.test(imageUrl)
  ) {
    return imageUrl.slice(0, -4) + ".en.png";
  }
  if (!imageUrl.startsWith("/article-images/") || !imageUrl.endsWith(".svg")) return imageUrl;
  const en = manifest[slug];
  if (en && en.trim() !== "") return en;
  return imageUrl;
}
