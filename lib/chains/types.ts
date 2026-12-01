/**
 * JB8.ai 多链浏览器（V3.8 P0-4，D 组）— 21 链共享类型与识别。
 *
 * 本目录（lib/chains）是 D 组的新实现：21 条链的注册表、配置、适配器、
 * 行情。已有的 5 链实现（lib/blockchain）只读复用，不改动。
 * 原则：所有数据来自真实链上接口；不支持的能力如实标注 notSupported，
 * 绝不编造；价格只在有可靠报价时显示，否则为 null 并显示“暂无报价”。
 */
import { ChainError } from "../blockchain/types";

export { ChainError };

export type ChainId20 =
  | "btc" | "eth" | "tron" | "bsc" | "solana" | "ton"
  | "arbitrum" | "optimism" | "polygon" | "base" | "avalanche"
  | "cosmos" | "sui" | "aptos" | "near" | "polkadot"
  | "litecoin" | "dogecoin" | "xrp" | "cardano" | "stellar";

export type QueryType20 = "address" | "tx" | "token" | "block";

/** Token 资产支持程度（按链能力如实标注）。 */
export type TokenSupport = "full" | "partial" | "none";

export interface ChainMeta {
  id: ChainId20;
  name: string;
  symbol: string;
  decimals: number;
  explorerUrl: string;
  /**
   * P1 E-2：对外浏览器的品牌名（如 Tronscan）。“View in {source} explorer”
   * 之前用的是数据源名（如 TronGrid），与实际跳转目标（tronscan.org）
   * 不一致；source 仍保留为数据来源，文案改用本字段。
   */
  explorerName: string;
  source: string;
  description: string;
  /** 第一批 / 第二批 / 第三批 */
  batch: 1 | 2 | 3;
  /** CoinGecko id（无原生币报价时为空，如 Base 用 ETH 报价见 coingeckoId='ethereum'）。 */
  coingeckoId: string;
  /** Binance 交易对（用于备用报价；无现货对时为空）。 */
  binanceSymbol: string;
  tokenSupport: TokenSupport;
  tokenSupportNote: string;
  /** 示例地址（真实链上地址，用于首页“试一试”）。 */
  exampleAddress: string;
  exampleLabel: string;
}

export const CHAIN_METAS: Record<ChainId20, ChainMeta> = {
  btc: {
    id: "btc", name: "Bitcoin", symbol: "BTC", decimals: 8,
    explorerUrl: "https://blockstream.info", explorerName: "Blockstream", source: "Blockstream",
    description: "比特币主网：地址余额、交易、区块高度查询。",
    batch: 1, coingeckoId: "bitcoin", binanceSymbol: "BTCUSDT",
    tokenSupport: "none", tokenSupportNote: "BTC 为 UTXO 链，无 Token 合约。",
    exampleAddress: "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa", exampleLabel: "比特币创世地址",
  },
  eth: {
    id: "eth", name: "Ethereum", symbol: "ETH", decimals: 18,
    explorerUrl: "https://etherscan.io", explorerName: "Etherscan", source: "Ethereum public RPC",
    description: "以太坊主网：地址余额、交易、区块与 ERC-20 Token 查询。",
    batch: 1, coingeckoId: "ethereum", binanceSymbol: "ETHUSDT",
    tokenSupport: "partial",
    tokenSupportNote: "Token 余额覆盖主流 ERC-20（USDT/USDC/DAI/WETH/WBTC 等），非全量索引；交易列表暂不可用，仅展示余额。",
    exampleAddress: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", exampleLabel: "示例：Vitalik 地址",
  },
  tron: {
    id: "tron", name: "TRON", symbol: "TRX", decimals: 6,
    explorerUrl: "https://tronscan.org", explorerName: "Tronscan", source: "TronGrid",
    description: "波场主网：TRX 余额、交易、区块与 TRC-20 Token 查询。",
    batch: 1, coingeckoId: "tron", binanceSymbol: "TRXUSDT",
    tokenSupport: "full", tokenSupportNote: "TRC-20 余额由 TronGrid 账户接口返回全量列表。",
    exampleAddress: "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb", exampleLabel: "示例：Binance 热钱包地址",
  },
  bsc: {
    id: "bsc", name: "BNB Smart Chain", symbol: "BNB", decimals: 18,
    explorerUrl: "https://bscscan.com", explorerName: "BscScan", source: "BSC public RPC",
    description: "BNB 智能链主网：地址余额、交易、区块与 BEP-20 Token 查询。",
    batch: 1, coingeckoId: "binancecoin", binanceSymbol: "BNBUSDT",
    tokenSupport: "partial",
    tokenSupportNote: "Token 余额覆盖主流 BEP-20（USDT/USDC/WBNB 等），非全量索引；交易列表暂不可用，仅展示余额。",
    exampleAddress: "0x000000000000000000000000000000000000dEaD", exampleLabel: "示例：黑洞地址（销毁地址）",
  },
  solana: {
    id: "solana", name: "Solana", symbol: "SOL", decimals: 9,
    explorerUrl: "https://solscan.io", explorerName: "Solscan", source: "Solana RPC",
    description: "Solana 主网：SOL 余额、交易签名、Slot 区块查询。",
    batch: 1, coingeckoId: "solana", binanceSymbol: "SOLUSDT",
    tokenSupport: "partial",
    tokenSupportNote: "SPL Token 账户余额由 RPC 返回全量列表；名称/符号暂不可用时只显示 Mint 地址（截断）。",
    exampleAddress: "4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM", exampleLabel: "示例：Solana 程序地址",
  },
  ton: {
    id: "ton", name: "TON", symbol: "TON", decimals: 9,
    explorerUrl: "https://tonscan.org", explorerName: "TONScan", source: "TON Center",
    description: "TON 主网：TON 余额、交易、区块查询。",
    batch: 1, coingeckoId: "the-open-network", binanceSymbol: "TONUSDT",
    tokenSupport: "partial",
    tokenSupportNote: "Jetton 余额由 TonAPI 免 Key 接口返回；未返回时只展示 TON 原生余额。",
    exampleAddress: "EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c", exampleLabel: "示例：TON 零地址",
  },
  arbitrum: {
    id: "arbitrum", name: "Arbitrum One", symbol: "ETH", decimals: 18,
    explorerUrl: "https://arbiscan.io", explorerName: "Arbiscan", source: "Arbitrum RPC",
    description: "Arbitrum One：ETH 余额、交易、区块与 ERC-20 Token 查询。",
    batch: 2, coingeckoId: "ethereum", binanceSymbol: "ETHUSDT",
    tokenSupport: "partial",
    tokenSupportNote: "Token 余额覆盖主流 ERC-20（USDT/USDC/DAI/WETH 等），非全量索引；公开 RPC 不提供地址交易列表。",
    exampleAddress: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", exampleLabel: "示例：Vitalik 地址",
  },
  optimism: {
    id: "optimism", name: "Optimism", symbol: "ETH", decimals: 18,
    explorerUrl: "https://optimistic.etherscan.io", explorerName: "Optimistic Etherscan", source: "Optimism public RPC",
    description: "Optimism 主网：ETH 余额、交易、区块与 ERC-20 Token 查询。",
    batch: 2, coingeckoId: "ethereum", binanceSymbol: "ETHUSDT",
    tokenSupport: "partial",
    tokenSupportNote: "Token 余额覆盖主流 ERC-20（USDT/USDC/DAI/WETH 等），非全量索引；公开 RPC 不提供地址交易列表。",
    exampleAddress: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", exampleLabel: "示例：Vitalik 地址",
  },
  polygon: {
    id: "polygon", name: "Polygon", symbol: "POL", decimals: 18,
    explorerUrl: "https://polygonscan.com", explorerName: "PolygonScan", source: "Polygon public RPC",
    description: "Polygon 主网：POL 余额、交易、区块与 ERC-20 Token 查询。",
    batch: 2, coingeckoId: "matic-network", binanceSymbol: "MATICUSDT",
    tokenSupport: "partial",
    tokenSupportNote: "Token 余额覆盖主流 ERC-20（USDT/USDC/DAI/WETH 等），非全量索引；公开 RPC 不提供地址交易列表。",
    exampleAddress: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", exampleLabel: "示例：Vitalik 地址",
  },
  base: {
    id: "base", name: "Base", symbol: "ETH", decimals: 18,
    explorerUrl: "https://basescan.org", explorerName: "BaseScan", source: "Base public RPC",
    description: "Base 主网：ETH 余额、交易、区块与 ERC-20 Token 查询。",
    batch: 2, coingeckoId: "ethereum", binanceSymbol: "ETHUSDT",
    tokenSupport: "partial",
    tokenSupportNote: "Token 余额覆盖主流 ERC-20（USDC/DAI/WETH 等），非全量索引；公开 RPC 不提供地址交易列表。",
    exampleAddress: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", exampleLabel: "示例：Vitalik 地址",
  },
  avalanche: {
    id: "avalanche", name: "Avalanche", symbol: "AVAX", decimals: 18,
    explorerUrl: "https://snowtrace.io", explorerName: "Snowtrace", source: "Avalanche C-Chain RPC",
    description: "Avalanche C 链：AVAX 余额、交易、区块与 ERC-20 Token 查询。",
    batch: 2, coingeckoId: "avalanche-2", binanceSymbol: "AVAXUSDT",
    tokenSupport: "partial",
    tokenSupportNote: "Token 余额覆盖主流 ERC-20（USDT/USDC/WETH 等），非全量索引；公开 RPC 不提供地址交易列表。",
    exampleAddress: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", exampleLabel: "示例：Vitalik 地址",
  },
  cosmos: {
    id: "cosmos", name: "Cosmos Hub", symbol: "ATOM", decimals: 6,
    explorerUrl: "https://www.mintscan.io/cosmos", explorerName: "Mintscan", source: "Cosmos LCD",
    description: "Cosmos Hub：ATOM 余额、代币余额、区块与交易查询。",
    batch: 3, coingeckoId: "cosmos", binanceSymbol: "ATOMUSDT",
    tokenSupport: "partial",
    tokenSupportNote: "银行余额接口返回全量币种（含 IBC 币种）；公开 LCD 的交易列表查询暂不可用，仅支持按哈希查交易。",
    exampleAddress: "cosmos1hsk6jryyqjfhp5dhc55tc9jtckygx0eph6dd02", exampleLabel: "示例：Cosmos 账户地址",
  },
  sui: {
    id: "sui", name: "Sui", symbol: "SUI", decimals: 9,
    explorerUrl: "https://suiscan.xyz/mainnet", explorerName: "SuiScan", source: "Sui GraphQL",
    description: "Sui 主网：SUI 余额、代币余额、交易与检查点查询。",
    batch: 3, coingeckoId: "sui", binanceSymbol: "SUIUSDT",
    tokenSupport: "full",
    tokenSupportNote: "GraphQL balances 接口返回全量币种余额；公开 JSON-RPC 已下线，改用 GraphQL。",
    exampleAddress: "0x0000000000000000000000000000000000000000000000000000000000000002",
    exampleLabel: "示例：Sui 0x2 地址",
  },
  aptos: {
    id: "aptos", name: "Aptos", symbol: "APT", decimals: 8,
    explorerUrl: "https://explorer.aptoslabs.com", explorerName: "Aptos Explorer", source: "Aptos REST API",
    description: "Aptos 主网：APT 余额、代币余额、交易与区块查询。",
    batch: 3, coingeckoId: "aptos", binanceSymbol: "APTUSDT",
    tokenSupport: "full",
    tokenSupportNote: "账户资源接口枚举全部 CoinStore，返回全量代币余额。",
    exampleAddress: "0x1", exampleLabel: "示例：Aptos 框架账户 0x1",
  },
  near: {
    id: "near", name: "NEAR", symbol: "NEAR", decimals: 24,
    explorerUrl: "https://nearblocks.io", explorerName: "NearBlocks", source: "NEAR RPC + NearBlocks",
    description: "NEAR 主网：NEAR 余额、交易、区块查询。",
    batch: 3, coingeckoId: "near", binanceSymbol: "NEARUSDT",
    tokenSupport: "none",
    tokenSupportNote: "FT 代币余额需逐合约查询，首批只做 NEAR 原生余额与交易列表。",
    exampleAddress: "poolv1.near", exampleLabel: "示例：NEAR 质押池账户",
  },
  polkadot: {
    id: "polkadot", name: "Polkadot", symbol: "DOT", decimals: 10,
    explorerUrl: "https://polkadot.subscan.io", explorerName: "Subscan", source: "Polkadot RPC",
    description: "Polkadot 中继链：DOT 余额、区块查询。",
    batch: 3, coingeckoId: "polkadot", binanceSymbol: "DOTUSDT",
    tokenSupport: "none",
    tokenSupportNote: "DOT 为原生币，无 Token 合约；公开 RPC 不提供按哈希查交易，交易详情暂不支持。",
    exampleAddress: "16P6nQ6oigiaVm3GwvSLsNgDhmVpy23YRU5TiRPeQGShjRsi", exampleLabel: "示例：Polkadot 账户地址",
  },
  litecoin: {
    id: "litecoin", name: "Litecoin", symbol: "LTC", decimals: 8,
    explorerUrl: "https://litecoinspace.org", explorerName: "Litecoinspace", source: "Litecoinspace",
    description: "莱特币主网：地址余额、交易、区块高度查询。",
    batch: 3, coingeckoId: "litecoin", binanceSymbol: "LTCUSDT",
    tokenSupport: "none", tokenSupportNote: "LTC 为 UTXO 链，无 Token 合约。",
    exampleAddress: "LYhttvnKawAv6RcHQ4eBkNtifuiEA99PFe", exampleLabel: "示例：莱特币地址",
  },
  dogecoin: {
    id: "dogecoin", name: "Dogecoin", symbol: "DOGE", decimals: 8,
    explorerUrl: "https://dogechain.info", explorerName: "Dogechain", source: "BlockCypher",
    description: "狗狗币主网：地址余额、交易、区块高度查询。",
    batch: 3, coingeckoId: "dogecoin", binanceSymbol: "DOGEUSDT",
    tokenSupport: "none", tokenSupportNote: "DOGE 为 UTXO 链，无 Token 合约。",
    exampleAddress: "DQyfNhuqN9mseL9YmgW8Sh7GNDjUn6oC1R", exampleLabel: "示例：狗狗币地址",
  },
  xrp: {
    id: "xrp", name: "XRP Ledger", symbol: "XRP", decimals: 6,
    explorerUrl: "https://xrpscan.com", explorerName: "XRPScan", source: "XRPL JSON-RPC",
    description: "XRP 账本：XRP 余额、信任线代币、交易与账本查询。",
    batch: 3, coingeckoId: "ripple", binanceSymbol: "XRPUSDT",
    tokenSupport: "partial",
    tokenSupportNote: "信任线（account_lines）返回全量 IOU 代币余额；估值暂不可用时只显示余额。",
    exampleAddress: "r9cZA1mLK5R5Am25ArfXFmqgNwjZgnfk59", exampleLabel: "示例：Ripple 账户地址",
  },
  cardano: {
    id: "cardano", name: "Cardano", symbol: "ADA", decimals: 6,
    explorerUrl: "https://cardanoscan.io", explorerName: "CardanoScan", source: "Koios",
    description: "Cardano 主网：ADA 余额、原生资产、交易与区块查询。",
    batch: 3, coingeckoId: "cardano", binanceSymbol: "ADAUSDT",
    tokenSupport: "partial",
    tokenSupportNote: "地址 UTXO 集合返回全量原生资产；资产名称暂不可用时显示资产指纹（截断）。",
    exampleAddress: "addr1q92vx998ze8f33r40xe09x2g9ryrjkx0xff80dr5tdjk7qjlcm6syyknm87ntldaxg2nqvvdp6fry4g9y4phkeue0nmsegchle",
    exampleLabel: "示例：Cardano 地址",
  },
  stellar: {
    id: "stellar", name: "Stellar", symbol: "XLM", decimals: 7,
    explorerUrl: "https://stellar.expert/explorer/public", explorerName: "Stellar Expert", source: "Stellar Horizon",
    description: "Stellar 主网：XLM 余额、资产余额、交易与账本查询。",
    batch: 3, coingeckoId: "stellar", binanceSymbol: "XLMUSDT",
    tokenSupport: "full",
    tokenSupportNote: "Horizon 账户接口返回全量资产余额（含发行方）。",
    exampleAddress: "GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H",
    exampleLabel: "示例：Stellar 账户地址",
  },
};

export const CHAIN_IDS20: ChainId20[] = [
  "btc", "eth", "tron", "bsc", "solana", "ton",
  "arbitrum", "optimism", "polygon", "base", "avalanche",
  "cosmos", "sui", "aptos", "near", "polkadot",
  "litecoin", "dogecoin", "xrp", "cardano", "stellar",
];

/** USDT 三条链的合约地址（各不相同，绝不能混淆）。 */
export const USDT_CONTRACTS20: Partial<Record<ChainId20, string>> = {
  eth: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
  tron: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t",
  bsc: "0x55d398326f99059fF775485246999027B3197955",
  arbitrum: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9",
  optimism: "0x94b008aA00579c1307B0EF2c499aD98a8Ce58e58",
  polygon: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F",
  avalanche: "0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7",
};

export function isChainId20(value: string | undefined | null): value is ChainId20 {
  return value !== undefined && value !== null && (CHAIN_IDS20 as string[]).includes(value);
}

export function isQueryType20(value: string | undefined | null): value is QueryType20 {
  return value === "address" || value === "tx" || value === "token" || value === "block";
}

export type TxStatus = "confirmed" | "pending" | "failed" | "unknown";

/** 单个代币/资产余额行。 */
export interface TokenBalance {
  /** 合约地址 / Mint / 币种标识；原生资产为 null。 */
  contractAddress: string | null;
  name: string | null;
  symbol: string | null;
  decimals: number | null;
  balance: string;
  balanceRaw: string;
  /** 代币标准：ERC-20 / TRC-20 / BEP-20 / SPL / Jetton / CoinStore / IOU / Native Asset 等。 */
  standard: string | null;
  /** 单价（美元），无可靠报价时为 null。 */
  priceUsd: number | null;
  /** 估值（美元），无报价时为 null。 */
  valueUsd: number | null;
  /** 在总资产中的占比（0–1），无估值时为 null。 */
  share: number | null;
  /** CoinGecko id（用于报价；无报价源时为 null）。 */
  coingeckoId?: string | null;
  /** 24h 涨跌幅（%），无报价或源未提供时为 null。 */
  change24h?: number | null;
  /** 该代币报价实际命中的源（coingecko | coinpaprika | kraken | coinlore | binance），无报价时为 null。 */
  priceSource?: string | null;
}

export interface TxSummary {
  hash: string;
  blockHeight: number | null;
  timestamp: string | null;
  from: string | null;
  to: string | null;
  amount: string | null;
  amountRaw: string | null;
  fee: string | null;
  status: TxStatus;
  /** 该笔是否为 Token 转账（与原生币转账区分展示）。 */
  isTokenTransfer?: boolean;
  /** Token 转账的代币符号；原生币转账为 null。 */
  tokenSymbol?: string | null;
  /** Token 转账的合约/标识；原生币转账为 null。 */
  tokenContract?: string | null;
  /** 相对被查地址的方向：in（转入）/ out（转出）/ self / unknown。 */
  direction?: "in" | "out" | "self" | "unknown";
  /**
   * 交易类型标签（如 Transfer / TRC-20 Transfer / FreezeBalanceContract）。
   * 供结果页展示；为空时按 isTokenTransfer 推断。
   */
  txType?: string | null;
  /**
   * 是否为资产转移类交易。TRON 的质押/解质押/投票等合约调用不转移资产，
   * 方向徽标不适用（结果页只显示类型标签，不显示 In/Out）；其他链
   * 未设置时按转移类处理（保持旧行为）。
   */
  isTransfer?: boolean;
  /**
   * 该笔交易的全部输入地址（UTXO 链等多输入/多输出交易用；单地址链为空）。
   * 方向判定与“是否与被查地址相关”过滤必须用这两个全量集合，
   * 不能只用 from/to（单地址）：UTXO 交易的被查地址可能在第 2 个及
   * 之后的输入/输出里，from/to 只取第 1 个会误判为 unknown。
   */
  inputAddresses?: string[];
  /** 该笔交易的全部输出地址（见 inputAddresses 说明）。 */
  outputAddresses?: string[];
}

/**
 * P2-F E-13：不支持能力标注词汇（冻结枚举）。适配器只能用本枚举内的值标
 * notSupported，不得用自由字符串；UI 遇到以下能力缺失时写“不支持 / 不提供”
 * 或 “N/A”，接口故障时显示错误与重试，失败态与真实零值严格区分（不显示 $0）；
 * 价格缺失只标不提供并注明来源，不拿别链/原生币价冒充。新能力须先加进本
 * 枚举再由适配器使用。已在用的值：tx-list / tx-lookup / tx-count / holders；
 * 其余为 P2-D 已在详情页标“不提供”的字段（确认数、代币转账、区块交易列表、
 * 价格/市值、链原生资源），待适配器补字段后接线。
 */
export type NotSupportedFeature =
  | "tx-list"
  | "tx-lookup"
  | "tx-count"
  | "holders"
  | "price"
  | "market-cap"
  | "token-transfers"
  | "confirmations"
  | "block-txs"
  | "chain-resources";

/** 某能力是否被标注为不支持（notSupported 未设置时为 false）。 */
export function hasNotSupportedFeature(
  list: readonly NotSupportedFeature[] | undefined,
  feature: NotSupportedFeature,
): boolean {
  return list?.includes(feature) ?? false;
}

/**
 * 旧适配器（lib/blockchain）的自由字符串收敛进本枚举：只保留枚举内成员，
 * 未知值丢弃（旧适配器当前只发出 "holders"，丢弃分支仅作边界防护）；
 * 输入未设置或过滤后为空时返回 undefined（与“全部支持”同义）。
 */
export function coerceNotSupportedFeatures(
  values: readonly string[] | undefined,
): NotSupportedFeature[] | undefined {
  if (!values) return undefined;
  const kept = values.filter((v): v is NotSupportedFeature =>
    v === "tx-list" ||
    v === "tx-lookup" ||
    v === "tx-count" ||
    v === "holders" ||
    v === "price" ||
    v === "market-cap" ||
    v === "token-transfers" ||
    v === "confirmations" ||
    v === "block-txs" ||
    v === "chain-resources",
  );
  return kept.length > 0 ? kept : undefined;
}

export interface AddressInfo20 {
  chain: ChainId20;
  address: string;
  balance: string;
  balanceRaw: string;
  symbol: string;
  txCount: number | null;
  txs: TxSummary[];
  /** 代币/资产余额列表（逐行）。无 Token 能力时为空数组。 */
  tokens: TokenBalance[];
  /**
   * 总资产估值（美元）：已报价资产（原生币 + 有报价的代币）之和；
   * 无任何资产有可靠报价时为 null。无报价的代币不计入，并在
   * excludedFromTotal 中列出（见 attachPrices 说明），绝不编造、
   * 也不会因一个无报价的空投币让整个总估值消失。
   */
  totalValueUsd: number | null;
  /** 原生币单价（美元），无报价时为 null。 */
  priceUsd: number | null;
  /** 原生币 24h 涨跌幅（%），无报价或源未提供时为 null。 */
  priceChange24h?: number | null;
  /**
   * 总资产 24h 涨跌幅（%）：按已报价资产的估值加权平均；无任何已报价
   * 资产带涨跌幅时为 null。
   */
  totalChange24h?: number | null;
  /** 报价来源（CoinGecko / Binance），无报价时为 null。 */
  priceSource: string | null;
  /** 本次报价实际命中的源（去重，如 ["kraken", "coinpaprika"]），无报价时为空数组。 */
  priceSources?: string[];
  /** 未计入总估值的无报价资产标识（代币符号或合约地址），为空表示总估值完整。 */
  excludedFromTotal?: string[];
  /** 代币转账列表（TRON 的 TRC-20 转账等；其他链为空数组或由 txs 派生）。 */
  tokenTxs?: TxSummary[];
  /** 代币转账总数（上游提供时），否则为 null。 */
  tokenTxCount?: number | null;
  /** 是否还有更多代币转账（分页用）。 */
  tokenTxHasMore?: boolean;
  /** 是否还有更多交易（分页用）。 */
  txHasMore: boolean;
  /**
   * F1（N15）：带筛选/币种筛选时是否只扫描了最新窗口、更早历史未进
   * 筛选（扫描撞到上游更多交易时为 true；前台如实标注）。
   */
  txScanTruncated?: boolean;
  /**
   * F1（N15）：带筛选/币种筛选时服务端实际扫描到的交易笔数
   * （筛选前的窗口大小；无筛选时不设置）。
   */
  txScannedCount?: number;
  /** 代币转账页签的扫描截断（同 txScanTruncated，见上）。 */
  tokenTxScanTruncated?: boolean;
  /** 代币转账页签的实际扫描笔数（同 txScannedCount，见上）。 */
  tokenTxScannedCount?: number;
  source: string;
  fetchedAt: string;
  /** P2-F E-13：不支持的能力（NotSupportedFeature 枚举，见上）。 */
  notSupported?: NotSupportedFeature[];
  notes?: string[];
}

export interface TxInfo20 {
  chain: ChainId20;
  hash: string;
  status: TxStatus;
  blockHeight: number | null;
  timestamp: string | null;
  from: string | null;
  to: string | null;
  amount: string | null;
  amountRaw: string | null;
  fee: string | null;
  feeRaw: string | null;
  isTokenTransfer?: boolean;
  tokenSymbol?: string | null;
  tokenContract?: string | null;
  source: string;
  fetchedAt: string;
  notes?: string[];
}

export interface TokenInfo20 {
  chain: ChainId20;
  contractAddress: string;
  name: string | null;
  symbol: string | null;
  decimals: number | null;
  totalSupply: string | null;
  totalSupplyRaw: string | null;
  holders: number | null;
  standard: string | null;
  source: string;
  fetchedAt: string;
  /** P2-F E-13：不支持的能力（NotSupportedFeature 枚举，见 AddressInfo20 上方）。 */
  notSupported?: NotSupportedFeature[];
  notes?: string[];
}

export interface BlockInfo20 {
  chain: ChainId20;
  height: number;
  hash: string | null;
  timestamp: string | null;
  txCount: number | null;
  source: string;
  fetchedAt: string;
  extra?: Record<string, string | number | null>;
  notes?: string[];
}

export type QueryResult20 = AddressInfo20 | TxInfo20 | TokenInfo20 | BlockInfo20;

/**
 * 链查询取数选项。maxAttempts 限制故障转移尝试次数（与
 * lib/blockchain/http.ts 的 FetchOptions.maxAttempts 同义）：
 * 首页批量取数传 1（Workers 单次调用子请求上限 50，冷启动扇出
 * 约 86+ 次会撞上限，见 app/[locale]/explorer/page.tsx 注释）；
 * 用户主动查询不传，保持全部节点故障转移。
 * allowStaleHeight（2026-11-30 第四轮，TON 高度缓存）：仅首页取数
 * 传 true，允许复用 30s 内的缓存高度（热渲染 0 上游调用）；用户主动
 * 查询不传，仍走实时。bulkBlocks（同轮，TON 批量取块）：仅首页
 * ?chain=ton 传 true，6 个并行 getBlock 共享一次 toncenter v3
 * /blocks 调用取最新 6 块（见 lib/chains/ton.ts）。
 */
export interface ChainFetchOptions {
  maxAttempts?: number;
  allowStaleHeight?: boolean;
  bulkBlocks?: boolean;
}

export interface ChainAdapter20 {
  chain: ChainId20;
  source: string;
  /**
   * 取地址信息。opts.page 为 UI 页（1 起，每页 10 笔）；opts.pages
   * 为 F1（N15）扫描模式：一次返回第 1..pages 页的合并交易（供服务端
   * 全量筛选后切页），不传时只返回 opts.page 当页。不支持多页扫描的
   * 适配器忽略 pages，只返回单页，由入口按实际扫描量如实标注。
   * min/maxTimestampMs 为 TRON 日期筛选直通（见 wrapped.ts）。
   */
  getAddress: (
    address: string,
    opts?: { page?: number; pages?: number; minTimestampMs?: number; maxTimestampMs?: number },
  ) => Promise<AddressInfo20>;
  getTx: (hash: string) => Promise<TxInfo20>;
  getToken: (contractAddress: string) => Promise<TokenInfo20>;
  getBlock: (height: number | string, opts?: ChainFetchOptions) => Promise<BlockInfo20>;
  /** 最新区块高度（首页卡片用，1 次调用）。 */
  getLatestHeight: (opts?: ChainFetchOptions) => Promise<number>;
}

const BASE58 = "1-9A-HJ-NP-Za-km-z";
const BASE58_RE = new RegExp(`^[${BASE58}]+$`);

/**
 * P2-A E-1：已核实的知名代币（只收录代码库中已有可验证合约地址的代币，
 * 目前仅 USDT——合约地址取自 USDT_CONTRACTS20；没有合约地址的代币名
 * 不收录、不编造，输入时仍返回 null 走“无法识别”分支）。
 */
export interface KnownToken20 {
  symbol: string;
  name: string;
  /** 匹配用小写别名（符号 + 全名）。 */
  aliases: string[];
  contracts: Partial<Record<ChainId20, string>>;
}
export const KNOWN_TOKENS20: KnownToken20[] = [
  { symbol: "USDT", name: "Tether", aliases: ["usdt", "tether"], contracts: USDT_CONTRACTS20 },
];

/** 输入是否为已核实代币名/符号（大小写不敏感，如 USDT / Tether）。 */
export function resolveKnownToken(rawInput: string): KnownToken20 | null {
  const key = rawInput.trim().toLowerCase();
  if (!key) return null;
  return KNOWN_TOKENS20.find((t) => t.aliases.includes(key)) ?? null;
}

/** 输入是否为已核实代币合约地址（0x 地址大小写不敏感，TRON 地址原样比对）。 */
export function knownTokenContract(rawInput: string): { token: KnownToken20; chain: ChainId20; contract: string } | null {
  const input = rawInput.trim();
  if (!input) return null;
  for (const token of KNOWN_TOKENS20) {
    for (const [chain, contract] of Object.entries(token.contracts)) {
      if (contract && contract.toLowerCase() === input.toLowerCase()) {
        return { token, chain: chain as ChainId20, contract };
      }
    }
  }
  return null;
}

/**
 * 启发式识别用户输入的链与查询类型（21 链）。
 * 返回 null 表示无法识别；只返回 type 时表示链有歧义，由结果页让用户选链。
 * 绝不猜测一条链来“补全”歧义输入。
 */
export function detectQuery20(rawInput: string): { chain?: ChainId20; type: QueryType20 } | null {
  const input = rawInput.trim();
  if (!input) return null;

  // P2-A E-1：已核实代币合约地址（如 USDT 各链合约）直接进代币详情页；
  // 已核实代币名/符号（如 USDT / Tether）为代币类型，链由建议下拉选。
  // 须在 0x40 / T… 通用格式之前判定，否则合约地址会被当成普通地址。
  const knownContract = knownTokenContract(input);
  if (knownContract) return { chain: knownContract.chain, type: "token" };
  if (resolveKnownToken(input)) return { type: "token" };

  // 纯数字：区块高度（各链都支持，链待用户选择）
  if (/^\d{1,10}$/.test(input)) return { type: "block" };

  // 0x + 64 位 hex：Sui 地址（32 字节）或交易哈希——链/类型均歧义
  if (/^0x[0-9a-fA-F]{64}$/.test(input)) return { type: "tx" };

  // 0x + 40 位 hex：EVM 地址（ETH/BSC/Arbitrum/Optimism/Polygon/Base/Avalanche 无法区分）
  if (/^0x[0-9a-fA-F]{40}$/.test(input)) return { type: "address" };

  // 0x 短地址：Aptos 地址（0x1 等框架账户）或 EVM 交易哈希去掉前导 0 后的形态
  if (/^0x[0-9a-fA-F]{1,63}$/.test(input)) return { chain: "aptos", type: "address" };

  // 64 位 hex（无 0x）：交易哈希
  if (/^[0-9a-fA-F]{64}$/.test(input)) return { type: "tx" };

  // TON 地址：EQ/UQ 开头、48 字符 Base64URL
  if (/^[EU]Q[A-Za-z0-9_-]{46}$/.test(input)) return { chain: "ton", type: "address" };
  // TON 原始地址：0: + 64 hex
  if (/^0:[0-9a-fA-F]{64}$/.test(input)) return { chain: "ton", type: "address" };

  // Cardano 地址：addr1 开头
  if (/^addr1[0-9a-z]{50,110}$/.test(input)) return { chain: "cardano", type: "address" };
  // Cardano 质押地址
  if (/^stake1[0-9a-z]{40,80}$/.test(input)) return { chain: "cardano", type: "address" };

  // Cosmos 地址：cosmos1 开头 bech32
  if (/^cosmos1[0-9a-z]{38}$/.test(input)) return { chain: "cosmos", type: "address" };

  // NEAR 账户：.near 结尾，或根账户 "near" 本身
  if (input === "near" || /^[a-z0-9._-]+\.near$/.test(input)) return { chain: "near", type: "address" };

  // XRP 地址：r 开头、25–35 字符 Base58
  if (/^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(input)) return { chain: "xrp", type: "address" };

  // Stellar 地址：G 开头、56 字符 Base58
  if (/^G[A-Z2-7]{55}$/.test(input)) return { chain: "stellar", type: "address" };

  // BTC 地址：bc1q/bc1p 或 1/3 开头 Base58
  if (/^bc1[qp][0-9a-z]{38,58}$/i.test(input)) return { chain: "btc", type: "address" };
  if (/^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(input)) return { chain: "btc", type: "address" };

  // LTC 地址：ltc1 开头，或 L 开头 Base58（32–34 字符）
  if (/^ltc1[0-9a-z]{38,58}$/i.test(input)) return { chain: "litecoin", type: "address" };
  if (/^L[1-9A-HJ-NP-Za-km-z]{25,34}$/.test(input)) return { chain: "litecoin", type: "address" };

  // DOGE 地址：D 开头、34 字符 Base58
  if (/^D[1-9A-HJ-NP-Za-km-z]{33}$/.test(input)) return { chain: "dogecoin", type: "address" };

  // TRON 地址：T 开头、共 34 字符 Base58
  if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(input)) return { chain: "tron", type: "address" };

  // Polkadot 地址：SS58，47–48 字符 Base58，以 1 开头（BTC  legacy 最长 34 字符，故 47–48 位必为 DOT）
  if (/^1[1-9A-HJ-NP-Za-km-z]{46,47}$/.test(input)) return { chain: "polkadot", type: "address" };

  // Solana 交易签名：Base58，87–88 字符
  if (input.length >= 87 && input.length <= 88 && BASE58_RE.test(input)) {
    return { chain: "solana", type: "tx" };
  }

  // Solana 地址：Base58，32–44 字符
  if (input.length >= 32 && input.length <= 44 && BASE58_RE.test(input)) {
    return { chain: "solana", type: "address" };
  }

  return null;
}

/** P1 E-1：与 detectQuery20 同一套格式正则，但返回全部兼容链（而非首条）。 */
const EVM_ADDRESS_CHAINS: ChainId20[] = ["eth", "bsc", "arbitrum", "optimism", "polygon", "base", "avalanche"];
/** 支持按哈希查交易的链（Polkadot 公开 RPC 不支持按哈希查交易）。 */
const TX_LOOKUP_CHAINS: ChainId20[] = CHAIN_IDS20.filter((c) => c !== "polkadot");
/** 支持 Token 合约查询的链（与结果页旧 candidateChains 的 token 分支一致）。 */
const TOKEN_LOOKUP_CHAINS: ChainId20[] = ["eth", "bsc", "tron", "arbitrum", "optimism", "polygon", "base", "avalanche", "aptos"];
/** UTXO 链：无 Token 合约（E-1 置灰原因用）。 */
const UTXO_CHAINS: ChainId20[] = ["btc", "litecoin", "dogecoin"];

/**
 * P1 E-1：返回输入在该查询类型下技术上兼容的全部链（按 CHAIN_IDS20 顺序）。
 * 规则与 detectQuery20 的正则一一对应，只是把“首条命中”改为“收集全部命中”：
 * 0x42 地址 → 7 条 EVM 链；T… 地址 → 仅 TRON；bc1/1/3 → 仅 BTC；以此类推。
 * 歧义输入（纯数字区块高度、64 位哈希）按类型返回全部支持该查询的链；
 * 无法识别的输入返回 []（调用方此时只亮当前链，其余置灰并给通用原因）。
 */
export function matchChainsForQuery(rawInput: string, type: QueryType20): ChainId20[] {
  const input = rawInput.trim();
  if (!input) return [];
  if (type === "block") {
    if (/^\d{1,10}$/.test(input)) return [...CHAIN_IDS20];
    return [];
  }
  if (type === "tx") {
    if (/^0x[0-9a-fA-F]{64}$/.test(input) || /^[0-9a-fA-F]{64}$/.test(input)) return [...TX_LOOKUP_CHAINS];
    if (input.length >= 87 && input.length <= 88 && BASE58_RE.test(input)) return ["solana"];
    return [];
  }
  if (type === "token") {
    // P2-A E-1：已核实代币名亮其全部合约链（按 CHAIN_IDS20 顺序）。
    // 注意：已知合约地址（如 ETH USDT 0xdAC17…）在 match 层仍按格式返回
    // 全部兼容链（P1 语义：0x42 合约格式上属于 7 条 EVM 链），链的精确定位
    // 由 detectQuery20 做（已知合约 → 单链 + token 类型，直接进详情页）；
    // match 只用于结果页“无链时的候选链”展示，不在此处收窄。
    const known = resolveKnownToken(input);
    if (known) return CHAIN_IDS20.filter((c) => known.contracts[c]);
    // Token 合约地址形态与钱包地址相同（EVM 0x42 / TRON T… / Aptos 0x…），
    // 能识别出形态即返回支持 Token 查询的链；形态不明时返回 []。
    if (/^0x[0-9a-fA-F]{40}$/.test(input)) return [...EVM_ADDRESS_CHAINS];
    if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(input)) return ["tron"];
    if (/^0x[0-9a-fA-F]{1,63}$/.test(input)) return ["aptos"];
    return [];
  }
  // type === "address"：逐条格式正则，顺序与 detectQuery20 一致
  //（先判定的优先：XRP/LTC/TRON 等 Base58 重叠形态以前面的为准）。
  const out: ChainId20[] = [];
  if (/^0x[0-9a-fA-F]{40}$/.test(input)) return [...EVM_ADDRESS_CHAINS];
  if (/^0x[0-9a-fA-F]{64}$/.test(input)) return ["sui"];
  if (/^0x[0-9a-fA-F]{1,63}$/.test(input)) return ["aptos"];
  if (/^[EU]Q[A-Za-z0-9_-]{46}$/.test(input) || /^0:[0-9a-fA-F]{64}$/.test(input)) out.push("ton");
  if (/^addr1[0-9a-z]{50,110}$/.test(input) || /^stake1[0-9a-z]{40,80}$/.test(input)) out.push("cardano");
  if (/^cosmos1[0-9a-z]{38}$/.test(input)) out.push("cosmos");
  if (input === "near" || /^[a-z0-9._-]+\.near$/.test(input)) out.push("near");
  if (/^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(input)) out.push("xrp");
  if (/^G[A-Z2-7]{55}$/.test(input)) out.push("stellar");
  if (/^bc1[qp][0-9a-z]{38,58}$/i.test(input) || /^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(input)) out.push("btc");
  if (/^ltc1[0-9a-z]{38,58}$/i.test(input) || /^L[1-9A-HJ-NP-Za-km-z]{25,34}$/.test(input)) out.push("litecoin");
  if (/^D[1-9A-HJ-NP-Za-km-z]{33}$/.test(input)) out.push("dogecoin");
  if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(input)) out.push("tron");
  if (/^1[1-9A-HJ-NP-Za-km-z]{46,47}$/.test(input)) out.push("polkadot");
  // Solana 的 Base58 32–44 规则是兜底（与 detectQuery20 一致：仅当
  // 无任何专属格式命中时才算 Solana，否则 TRON/BTC 等 34 位 Base58
  // 地址会被误判为同时兼容 Solana）。
  if (out.length === 0 && input.length >= 32 && input.length <= 44 && BASE58_RE.test(input)) out.push("solana");
  return out;
}

/**
 * P1 E-1：某链与当前查询不兼容的原因分类（结果页据此取词典文案）。
 * - address：地址格式与该链不符；
 * - tx：该链不支持按哈希查交易（目前仅 Polkadot）；
 * - token：该链无 Token 合约查询（UTXO 链）或暂不支持 Token 查询；
 * - block：全部链均支持，无不兼容。
 * 返回 null 表示兼容（调用方应先用 matchChainsForQuery 判断）。
 */
export function incompatibleReasonKind(chain: ChainId20, type: QueryType20): "format" | "tx" | "token" | null {
  if (type === "address") return "format";
  if (type === "tx") return TX_LOOKUP_CHAINS.includes(chain) ? null : "tx";
  if (type === "token") {
    if (TOKEN_LOOKUP_CHAINS.includes(chain)) return null;
    return "token";
  }
  return null;
}

export function isUtxoChain20(chain: ChainId20): boolean {
  return UTXO_CHAINS.includes(chain);
}

