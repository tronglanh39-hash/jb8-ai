/**
 * JB8.ai 多链区块链浏览器 — 共享类型、链配置与查询识别
 *
 * 依据：需求文档第七节（多链区块链浏览器）。
 * 只做用户主动查询；明确不含钱包地址监控、余额变化提醒、交易监听、
 * Webhook 和监控后台。所有数据均为真实链上数据，不使用模拟数据。
 */

export type ChainId = 'btc' | 'eth' | 'tron' | 'bsc' | 'solana';

export type QueryType = 'address' | 'tx' | 'token' | 'block';

export type TxStatus = 'confirmed' | 'pending' | 'failed' | 'unknown';

export interface ChainConfig {
  id: ChainId;
  name: string;
  symbol: string;
  /** 链上浏览器（用于“在浏览器中查看”外链） */
  explorerUrl: string;
  /** 原生币精度 */
  decimals: number;
  /** 本项目使用的数据源名称（展示用） */
  source: string;
  description: string;
}

export const CHAINS: Record<ChainId, ChainConfig> = {
  btc: {
    id: 'btc',
    name: 'Bitcoin',
    symbol: 'BTC',
    explorerUrl: 'https://blockstream.info',
    decimals: 8,
    source: 'Blockstream',
    description: '比特币主网：地址余额、交易、区块高度查询。',
  },
  eth: {
    id: 'eth',
    name: 'Ethereum',
    symbol: 'ETH',
    explorerUrl: 'https://etherscan.io',
    decimals: 18,
    source: 'Ethereum public RPC',
    description: '以太坊主网：地址余额、交易、区块与 ERC-20 Token 查询。',
  },
  tron: {
    id: 'tron',
    name: 'TRON',
    symbol: 'TRX',
    explorerUrl: 'https://tronscan.org',
    decimals: 6,
    source: 'TronGrid',
    description: '波场主网：TRX 余额、交易、区块与 TRC-20 Token 查询。',
  },
  bsc: {
    id: 'bsc',
    name: 'BNB Smart Chain',
    symbol: 'BNB',
    explorerUrl: 'https://bscscan.com',
    decimals: 18,
    source: 'BSC public RPC',
    description: 'BNB 智能链主网：地址余额、交易、区块与 BEP-20 Token 查询。',
  },
  solana: {
    id: 'solana',
    name: 'Solana',
    symbol: 'SOL',
    explorerUrl: 'https://solscan.io',
    decimals: 9,
    source: 'Solana RPC',
    description: 'Solana 主网：SOL 余额、交易签名、Slot 区块查询。',
  },
};

export const CHAIN_IDS: ChainId[] = ['btc', 'eth', 'tron', 'bsc', 'solana'];

/**
 * USDT 三条链的合约地址（各不相同，绝不能混淆）：
 * - ERC-20（Ethereum）：0xdAC17F958D2ee523a2206206994597C13D831ec7
 * - TRC-20（TRON）：TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t
 * - BEP-20（BNB Smart Chain）：0x55d398326f99059fF775485246999027B3197955
 * Token 查询一律按用户选的链走对应 Adapter：ETH 查 ERC-20、TRON 查 TRC-20、
 * BSC 查 BEP-20；跨链混用合约地址会查到错误 Token 或 NOT_FOUND。
 * 本浏览器不提供任何价格数据：没有可信价格源时价格字段一律为 null 并注明，
 * 绝不编造价格。
 */
export const USDT_CONTRACTS: Record<'eth' | 'tron' | 'bsc', string> = {
  eth: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
  tron: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
  bsc: '0x55d398326f99059fF775485246999027B3197955',
};

/** 某合约地址是否为该链的 USDT（大小写不敏感比较，供 Token 查询标注用）。 */
export function isUsdtContract(chain: ChainId, contractAddress: string): boolean {
  if (chain !== 'eth' && chain !== 'tron' && chain !== 'bsc') return false;
  return USDT_CONTRACTS[chain].toLowerCase() === contractAddress.trim().toLowerCase();
}

export function isChainId(value: string | undefined | null): value is ChainId {
  return value === 'btc' || value === 'eth' || value === 'tron' || value === 'bsc' || value === 'solana';
}

export function isQueryType(value: string | undefined | null): value is QueryType {
  return value === 'address' || value === 'tx' || value === 'token' || value === 'block';
}

/** 统一的上游错误：由各 Adapter 抛出，由统一入口与 API 路由包装。 */
export class ChainError extends Error {
  code: string;
  /** 映射到 HTTP 状态：400 参数/不支持、404 未找到、502 上游失败 */
  status: number;
  chain?: ChainId;
  source?: string;

  constructor(
    message: string,
    options?: { code?: string; status?: number; chain?: ChainId; source?: string },
  ) {
    super(message);
    this.name = 'ChainError';
    this.code = options?.code ?? 'UPSTREAM_ERROR';
    this.status = options?.status ?? 502;
    this.chain = options?.chain;
    this.source = options?.source;
  }
}

/** 最近交易摘要（各链字段按数据源支持范围填充，缺失为 null，绝不编造）。 */
export interface TxSummary {
  hash: string;
  blockHeight: number | null;
  timestamp: string | null;
  from: string | null;
  to: string | null;
  /** 人类可读金额（已换算为原生币/Token 单位），未知为 null */
  amount: string | null;
  amountRaw: string | null;
  fee: string | null;
  status: TxStatus;
}

export interface AddressInfo {
  chain: ChainId;
  address: string;
  /** 人类可读余额（已按 decimals 换算） */
  balance: string;
  /** 最小单位原始余额：BTC satoshi / ETH wei / TRX sun / BNB wei / SOL lamports */
  balanceRaw: string;
  symbol: string;
  /** 交易总数；数据源不提供时为 null（见 notes），绝不用列表长度冒充总数 */
  txCount: number | null;
  txs: TxSummary[];
  source: string;
  fetchedAt: string;
  /** 数据源不支持的能力，如 ['tx-list'] */
  notSupported?: string[];
  /** 如实说明：总数缺失、金额口径等限制 */
  notes?: string[];
}

export interface TxInfo {
  chain: ChainId;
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
  source: string;
  fetchedAt: string;
  notes?: string[];
}

export interface TokenInfo {
  chain: ChainId;
  contractAddress: string;
  name: string | null;
  symbol: string | null;
  decimals: number | null;
  totalSupply: string | null;
  totalSupplyRaw: string | null;
  /** 持有人数；数据源支持时才有 */
  holders: number | null;
  source: string;
  fetchedAt: string;
  notSupported?: string[];
  notes?: string[];
}

export interface BlockInfo {
  chain: ChainId;
  /** 区块高度（Solana 为 slot 对应的 blockHeight；无 blockHeight 时用 slot） */
  height: number;
  hash: string | null;
  timestamp: string | null;
  txCount: number | null;
  source: string;
  fetchedAt: string;
  extra?: Record<string, string | number | null>;
  notes?: string[];
}

/** 单链 Adapter 接口：五条链各自实现，统一入口只依赖该接口。 */
export interface ChainAdapter {
  chain: ChainId;
  source: string;
  getAddress: (address: string) => Promise<AddressInfo>;
  getTx: (hash: string) => Promise<TxInfo>;
  getToken: (contractAddress: string) => Promise<TokenInfo>;
  getBlock: (height: number | string, options?: { maxAttempts?: number }) => Promise<BlockInfo>;
}

const BASE58 = '1-9A-HJ-NP-Za-km-z';
const BASE58_RE = new RegExp(`^[${BASE58}]+$`);

/**
 * 启发式识别用户输入的链与查询类型。
 * 返回 null 表示无法识别；只返回 chain 时表示类型可定但链有歧义
 * （如 0x 地址分不清 ETH/BSC、64 hex 交易哈希分不清 BTC/ETH/TRON/BSC），
 * 由结果页让用户选择链。绝不猜测一条链来“补全”歧义输入。
 */
export function detectQuery(rawInput: string): { chain?: ChainId; type: QueryType } | null {
  const input = rawInput.trim();
  if (!input) return null;

  // 纯数字：区块高度（五条链都支持，链待用户选择）
  if (/^\d{1,10}$/.test(input)) return { type: 'block' };

  // 64 位 hex（可带 0x）：交易哈希（BTC/ETH/TRON/BSC 的 txid 均为该格式）
  if (/^(0x)?[0-9a-fA-F]{64}$/.test(input)) return { type: 'tx' };

  // 0x + 40 位 hex：EVM 地址（ETH 与 BSC 无法区分，链待用户选择）
  if (/^0x[0-9a-fA-F]{40}$/.test(input)) return { type: 'address' };

  // BTC 地址：bc1q/bc1p（SegWit/Taproot）或 1/3 开头 Base58
  if (/^bc1[qp][0-9a-z]{38,58}$/i.test(input)) return { chain: 'btc', type: 'address' };
  if (/^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(input)) return { chain: 'btc', type: 'address' };

  // TRON 地址：T 开头、共 34 字符 Base58（TRC-20 合约地址同格式，默认按地址查）
  if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(input)) return { chain: 'tron', type: 'address' };

  // Solana 交易签名：Base58，87–88 字符
  if (input.length >= 87 && input.length <= 88 && BASE58_RE.test(input)) {
    return { chain: 'solana', type: 'tx' };
  }

  // Solana 地址：Base58，32–44 字符（不含 0/O/I/l）
  if (input.length >= 32 && input.length <= 44 && BASE58_RE.test(input)) {
    return { chain: 'solana', type: 'address' };
  }

  return null;
}
