/**
 * 通用 EVM 适配器（ETH / BSC / Arbitrum / Optimism / Polygon / Base / Avalanche）。
 * 数据源：公开 JSON-RPC（D1 browser_chains 优先，多节点逐个尝试）。
 *
 * 已知限制（如实标注，不编造）：
 * 1. 标准 JSON-RPC 没有“地址交易列表”方法。仅当服务端环境变量存在
 *    ETHERSCAN_API_KEY（或 BSCSCAN_API_KEY，Etherscan V2 多链接口共用
 *    同一 key）时，才调用 Etherscan V2 多链接口补交易列表（chainid 按链
 *    区分）；无 key 或调用失败时，ETH 另试 Blockscout 公开 API（免 Key，
 *    2026-12-02 实测 eth.blockscout.com 可达），其余链仍 txs: [] +
 *    notSupported tx-list。交易列表按 Etherscan V2 的 page/offset 真实
 *    分页（每页 10 笔，hasMore 用下一页探针判定，见 fetchTxListFromExplorer）；
 *    总数上游不提供，txCount 恒为 null；Blockscout 取尽游标时 total 为真实总数。
 *    生产环境 key 配置状态未核实（见 docs/PAGINATION_CONTRACT_20261130.md）。
 * 2. Token 余额只覆盖每链主流 Token（balanceOf 逐个查询），非全量索引；
 *    余额为 0 的 Token 不展示。
 * 3. USDT 按链区分合约地址，绝不混淆（见 lib/chains/types.ts）。
 */
import { resolveEndpoints } from "./config";
import {
  fetchJsonWithTimeout,
  formatUnits,
  hexToNumber,
  rpcPostFallback,
  toIso,
} from "../blockchain/http";
import { attachPrices, fallbackNote } from "./common";
import {
  ChainError,
  USDT_CONTRACTS20,
  type AddressInfo20,
  type BlockInfo20,
  type ChainAdapter20,
  type ChainFetchOptions,
  type ChainId20,
  type NotSupportedFeature,
  type TokenBalance,
  type TokenInfo20,
  type TxInfo20,
  type TxSummary,
} from "./types";

interface KnownToken {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  coingeckoId: string;
}

const KNOWN_TOKENS: Partial<Record<ChainId20, KnownToken[]>> = {
  eth: [
    { address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", name: "Tether USD", symbol: "USDT", decimals: 6, coingeckoId: "tether" },
    { address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", name: "USD Coin", symbol: "USDC", decimals: 6, coingeckoId: "usd-coin" },
    { address: "0x6B175474E89094C44Da98b954EedeAC495271d0F", name: "Dai Stablecoin", symbol: "DAI", decimals: 18, coingeckoId: "dai" },
    { address: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", name: "Wrapped Ether", symbol: "WETH", decimals: 18, coingeckoId: "weth" },
    { address: "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599", name: "Wrapped BTC", symbol: "WBTC", decimals: 8, coingeckoId: "wrapped-bitcoin" },
  ],
  bsc: [
    { address: "0x55d398326f99059fF775485246999027B3197955", name: "Tether USD", symbol: "USDT", decimals: 18, coingeckoId: "tether" },
    { address: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", name: "USD Coin", symbol: "USDC", decimals: 18, coingeckoId: "usd-coin" },
    { address: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c", name: "Wrapped BNB", symbol: "WBNB", decimals: 18, coingeckoId: "binancecoin" },
    { address: "0xe9e7CEA3DedcA5984780Bafc599bD3F2d1b6F4c", name: "Binance USD", symbol: "BUSD", decimals: 18, coingeckoId: "binance-usd" },
  ],
  arbitrum: [
    { address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", name: "Tether USD", symbol: "USDT", decimals: 6, coingeckoId: "tether" },
    { address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", name: "USD Coin", symbol: "USDC", decimals: 6, coingeckoId: "usd-coin" },
    { address: "0xDA10009cBd5D07dd0CeCc66161FC93D7cB808e617", name: "Dai Stablecoin", symbol: "DAI", decimals: 18, coingeckoId: "dai" },
    { address: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1", name: "Wrapped Ether", symbol: "WETH", decimals: 18, coingeckoId: "weth" },
  ],
  optimism: [
    { address: "0x94b008aA00579c1307B0EF2c499aD98a8Ce58e58", name: "Tether USD", symbol: "USDT", decimals: 6, coingeckoId: "tether" },
    { address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", name: "USD Coin", symbol: "USDC", decimals: 6, coingeckoId: "usd-coin" },
    { address: "0xDA10009cBd5D07dd0CeCc66161FC93D7cB808e617", name: "Dai Stablecoin", symbol: "DAI", decimals: 18, coingeckoId: "dai" },
    { address: "0x4200000000000000000000000000000000000006", name: "Wrapped Ether", symbol: "WETH", decimals: 18, coingeckoId: "weth" },
  ],
  polygon: [
    { address: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", name: "Tether USD", symbol: "USDT", decimals: 6, coingeckoId: "tether" },
    { address: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", name: "USD Coin", symbol: "USDC", decimals: 6, coingeckoId: "usd-coin" },
    { address: "0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063", name: "Dai Stablecoin", symbol: "DAI", decimals: 18, coingeckoId: "dai" },
    { address: "0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619", name: "Wrapped Ether", symbol: "WETH", decimals: 18, coingeckoId: "weth" },
  ],
  base: [
    { address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bd029029", name: "USD Coin", symbol: "USDC", decimals: 6, coingeckoId: "usd-coin" },
    { address: "0x50c5725949A6F0c72E6C4a641F24049A917DB0a", name: "Dai Stablecoin", symbol: "DAI", decimals: 18, coingeckoId: "dai" },
    { address: "0x4200000000000000000000000000000000000006", name: "Wrapped Ether", symbol: "WETH", decimals: 18, coingeckoId: "weth" },
    { address: "0x2Ae3F1EC7F1F5012CFEab0185bfc7bd08f09FfB4", name: "Coinbase Wrapped Staked ETH", symbol: "cbETH", decimals: 18, coingeckoId: "coinbase-wrapped-staked-eth" },
  ],
  avalanche: [
    { address: "0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7", name: "Tether USD", symbol: "USDT", decimals: 6, coingeckoId: "tether" },
    { address: "0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c0B0", name: "USD Coin", symbol: "USDC", decimals: 6, coingeckoId: "usd-coin" },
    { address: "0x49D5c2BdFfac6CE2BFdBfC68868Fd8F41bE68", name: "Wrapped Ether", symbol: "WETH", decimals: 18, coingeckoId: "weth" },
    { address: "0xB31f66AA3C1e785363F0875A1B74E27b85FD66c7", name: "Wrapped AVAX", symbol: "WAVAX", decimals: 18, coingeckoId: "avalanche-2" },
  ],
};

export interface EvmAdapter20Options {
  chain: ChainId20;
  chainIdNumber: number;
  source: string;
  symbol: string;
}

const BALANCE_OF_SELECTOR = "0x70a08231";
const NAME_SELECTOR = "0x06fdde03";
const SYMBOL_SELECTOR = "0x95d89b41";
const DECIMALS_SELECTOR = "0x313ce567";
const TOTAL_SUPPLY_SELECTOR = "0x18160ddd";

function decodeAbiString(hex: string): string | null {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  if (clean.length < 128) return null;
  const len = Number.parseInt(clean.slice(64, 128), 16);
  if (Number.isNaN(len) || clean.length < 128 + len * 2) return null;
  try {
    return Buffer.from(clean.slice(128, 128 + len * 2), "hex").toString("utf8");
  } catch {
    return null;
  }
}

function decodeUint(hex: string | null | undefined): bigint | null {
  if (!hex) return null;
  try {
    return BigInt(hex);
  } catch {
    return null;
  }
}

interface EvmTx {
  hash: string;
  blockNumber?: string | null;
  from?: string;
  to?: string | null;
  value?: string;
  gasPrice?: string;
}

interface EvmReceipt {
  status?: string;
  gasUsed?: string;
  effectiveGasPrice?: string;
}

interface EvmBlock {
  number?: string | null;
  hash?: string | null;
  timestamp?: string | null;
  transactions?: unknown[];
  miner?: string;
}

interface EtherscanTxListResponse {
  status: string;
  message: string;
  result: {
    hash: string;
    blockNumber: string;
    timeStamp: string;
    from: string;
    to: string;
    value: string;
    gasUsed: string;
    gasPrice: string;
    isError: string;
  }[];
}

export function createEvmAdapter20(options: EvmAdapter20Options): ChainAdapter20 {
  const { chain, chainIdNumber, source, symbol } = options;
  /** Etherscan V2 key 在每次调用时现读（不用工厂创建时快照），便于服务端
   * 轮换与测试注入；生产是否配置见 docs/PAGINATION_CONTRACT_20261130.md（未核实）。 */
  const explorerApiKey = (): string | undefined =>
    process.env.ETHERSCAN_API_KEY || process.env.BSCSCAN_API_KEY || undefined;

  async function evmRpc<T>(
    method: string,
    params: unknown[],
    options?: { maxAttempts?: number },
  ): Promise<{ result: T | null; url: string; tried: number }> {
    const { urls, timeoutMs } = await resolveEndpoints(chain);
    return rpcPostFallback<T>(urls, method, params, { chain: chain as never, source, timeoutMs, maxAttempts: options?.maxAttempts });
  }

  /**
   * Etherscan V2 单页交易列表。返回 null = 无 key / 上游失败（调用方据此标
   * notSupported）；返回 [] = 上游明确“无交易”（status 0 + No transactions
   * found），与失败区分。limit 多取 1 行时调用方用第 11 行作 hasMore 探针。
   */
  async function fetchTxListPage(address: string, page: number, limit: number): Promise<TxSummary[] | null> {
    const key = explorerApiKey();
    if (!key) return null;
    try {
      const url =
        `https://api.etherscan.io/v2/api?chainid=${chainIdNumber}` +
        `&module=account&action=txlist&address=${encodeURIComponent(address)}` +
        `&startblock=0&endblock=99999999&page=${page}&offset=${limit}&sort=desc&apikey=${encodeURIComponent(key)}`;
      const res = await fetchJsonWithTimeout<EtherscanTxListResponse>(url, {
        chain: chain as never,
        source: "Etherscan V2",
      });
      if (!Array.isArray(res.result)) return null;
      if (res.status !== "1") {
        // Etherscan 对无交易地址返回 status 0 + "No transactions found"：
        // 这是真实零值，不是失败。
        return /no transactions found/i.test(res.message ?? "") ? [] : null;
      }
      return res.result.map((t) => {
        const value = decodeUint(t.value) ?? BigInt(0);
        const fee = (decodeUint(t.gasUsed) ?? BigInt(0)) * (decodeUint(t.gasPrice) ?? BigInt(0));
        return {
          hash: t.hash,
          blockHeight: Number.parseInt(t.blockNumber, 10),
          timestamp: toIso(Number.parseInt(t.timeStamp, 10)),
          from: t.from,
          to: t.to || null,
          amount: formatUnits(value, 18),
          amountRaw: value.toString(),
          fee: formatUnits(fee, 18),
          status: t.isError === "1" ? "failed" : "confirmed",
          isTokenTransfer: false,
          tokenSymbol: null,
        } satisfies TxSummary;
      });
    } catch {
      return null;
    }
  }

  /**
   * P2-B：真实分页。Etherscan 的 offset 是每页条数（不是绝对偏移），
   * 故不能用“多取 1 行”探针——page=2&offset=11 会从第 12 笔起取，
   * 漏掉第 11 笔。改取当页（offset=10）+ 下一页探针（满页时才探，
   * 下一页有数据即 hasMore）。扫描模式（pages>0）并行取第 1..pages
   * 页（offset=10）再探第 pages+1 页。任一页失败返回 null（调用方标不支持）。
   */
  async function fetchTxListFromExplorer(
    address: string,
    page: number,
    pages?: number,
  ): Promise<{ txs: TxSummary[]; txHasMore: boolean; total: null } | null> {
    const scanMode = pages !== undefined && pages > 0;
    if (!scanMode) {
      const raw = await fetchTxListPage(address, page, 10);
      if (raw === null) return null;
      let txHasMore = false;
      if (raw.length === 10) {
        const next = await fetchTxListPage(address, page + 1, 10);
        txHasMore = next !== null && next.length > 0;
      }
      return { txs: raw.slice(0, 10), txHasMore, total: null };
    }
    const wanted = (pages as number) * 10;
    const raws = await Promise.all(
      Array.from({ length: pages as number }, (_, i) => fetchTxListPage(address, i + 1, 10)),
    );
    if (raws.some((r) => r === null)) return null;
    const flat = (raws as TxSummary[][]).flat();
    const lastRaw = raws[raws.length - 1] as TxSummary[];
    let txHasMore = false;
    if (lastRaw.length === 10) {
      const next = await fetchTxListPage(address, (pages as number) + 1, 10);
      txHasMore = next !== null && next.length > 0;
    }
    return { txs: flat.slice(0, wanted), txHasMore, total: null };
  }

  /**
   * Blockscout 无 Key 回退（2026-12-02 实测，仅 eth 验证通过）：
   * - eth.blockscout.com/api/v2/addresses/{addr}/transactions：200，默认每页
   *   50 笔，next_page_params 作游标；page_size=2 会 422，故不传 page_size，
   *   本地切片。地址端点不返回交易总数；仅当游标取尽（next_page_params 为
   *   null）时才能算出总数，否则 txCount 为 null，不编造。
   * - 其余 6 条 EVM 链未接：arbitrum/optimism/polygon/base 主机返回 403（本机
   *   出口 Cloudflare 质询，未验证）、bsc/avalanche 主机不存在（404）。
   *   Workers 出口复验通过后再逐个加进 BLOCKSCOUT_BASES；未验证的主机绝不上线。
   */
  const BLOCKSCOUT_BASES: Partial<Record<ChainId20, string>> = {
    eth: "https://eth.blockscout.com",
  };

  interface BlockscoutTx {
    hash: string;
    block_number?: number | null;
    status?: string;
    timestamp?: string;
    value?: string;
    fee?: { value?: string };
    from?: { hash?: string } | null;
    to?: { hash?: string } | null;
  }

  interface BlockscoutTxListResponse {
    items?: BlockscoutTx[];
    next_page_params?: Record<string, unknown> | null;
  }

  function mapBlockscoutTx(t: BlockscoutTx): TxSummary {
    const value = decodeUint(t.value) ?? BigInt(0);
    const fee = decodeUint(t.fee?.value);
    return {
      hash: t.hash,
      blockHeight: typeof t.block_number === "number" ? t.block_number : null,
      timestamp: t.timestamp ?? null,
      from: t.from?.hash ?? null,
      to: t.to?.hash ?? null,
      amount: formatUnits(value, 18),
      amountRaw: value.toString(),
      fee: fee === null ? null : formatUnits(fee, 18),
      status: t.status === "ok" ? "confirmed" : t.status === "error" ? "failed" : "unknown",
      isTokenTransfer: false,
      tokenSymbol: null,
    };
  }

  /** Blockscout 单页（服务端一页 50 笔）。返回 null = 上游失败。 */
  async function fetchBlockscoutPage(
    address: string,
    cursor: Record<string, unknown> | null,
  ): Promise<{ txs: TxSummary[]; nextCursor: Record<string, unknown> | null } | null> {
    const base = BLOCKSCOUT_BASES[chain];
    if (!base) return null;
    try {
      const qs = new URLSearchParams();
      if (cursor) {
        for (const [k, v] of Object.entries(cursor)) {
          if (v !== null && v !== undefined) qs.set(k, String(v));
        }
      }
      const query = qs.toString();
      const url = `${base}/api/v2/addresses/${encodeURIComponent(address)}/transactions${query ? `?${query}` : ""}`;
      const res = await fetchJsonWithTimeout<BlockscoutTxListResponse>(url, {
        chain: chain as never,
        source: "Blockscout",
      });
      if (!Array.isArray(res.items)) return null;
      return {
        txs: res.items.map(mapBlockscoutTx),
        nextCursor: res.next_page_params ?? null,
      };
    } catch {
      return null;
    }
  }

  /**
   * Blockscout 交易列表（Etherscan V2 无 key/失败时的回退）。服务端一页 50 笔，
   * 逐页取到够用为止；取尽（nextCursor 为 null）时 total 为真实总数。
   */
  async function fetchTxListFromBlockscout(
    address: string,
    page: number,
    pages?: number,
  ): Promise<{ txs: TxSummary[]; txHasMore: boolean; total: number | null } | null> {
    const scanMode = pages !== undefined && pages > 0;
    const sliceEnd = scanMode ? (pages as number) * 10 : page * 10;
    const collected: TxSummary[] = [];
    let cursor: Record<string, unknown> | null = null;
    let exhausted = false;
    while (collected.length < sliceEnd) {
      const res = await fetchBlockscoutPage(address, cursor);
      if (res === null) return null;
      collected.push(...res.txs);
      cursor = res.nextCursor;
      if (cursor === null || res.txs.length === 0) {
        exhausted = true;
        break;
      }
    }
    const txs = scanMode
      ? collected.slice(0, sliceEnd)
      : collected.slice((page - 1) * 10, sliceEnd);
    const txHasMore = collected.length > sliceEnd || (!exhausted && cursor !== null);
    return { txs, txHasMore, total: exhausted ? collected.length : null };
  }

  /** 主流 Token 余额（balanceOf 逐个查询，任一失败跳过该 Token）。 */
  async function fetchKnownTokenBalances(address: string): Promise<TokenBalance[]> {
    const list = KNOWN_TOKENS[chain] ?? [];
    const { urls, timeoutMs } = await resolveEndpoints(chain);
    const results = await Promise.all(
      list.map(async (token): Promise<TokenBalance | null> => {
        try {
          const padded = address.toLowerCase().replace("0x", "").padStart(64, "0");
          const { result } = await rpcPostFallback<string>(
            urls,
            "eth_call",
            [{ to: token.address, data: `${BALANCE_OF_SELECTOR}${padded}` }, "latest"],
            { chain: chain as never, source, timeoutMs },
          );
          const raw = decodeUint(result);
          if (raw === null || raw === BigInt(0)) return null;
          return {
            contractAddress: token.address,
            name: token.name,
            symbol: token.symbol,
            decimals: token.decimals,
            balance: formatUnits(raw, token.decimals),
            balanceRaw: raw.toString(),
            standard: "ERC-20",
            priceUsd: null,
            valueUsd: null,
            share: null,
            coingeckoId: token.coingeckoId,
          };
        } catch {
          return null;
        }
      }),
    );
    return results.filter((r): r is TokenBalance => r !== null);
  }

  async function getAddress(
    address: string,
    opts?: { page?: number; pages?: number },
  ): Promise<AddressInfo20> {
    const fetchedAt = new Date().toISOString();
    const page = Math.max(1, opts?.page ?? 1);
    const { result: balanceHex, url, tried } = await evmRpc<string>("eth_getBalance", [address, "latest"]);
    const balanceWei = decodeUint(balanceHex) ?? BigInt(0);
    const [explorerTxsRaw, tokens] = await Promise.all([
      fetchTxListFromExplorer(address, page, opts?.pages),
      fetchKnownTokenBalances(address).catch(() => [] as TokenBalance[]),
    ]);
    // Etherscan V2 无 key/失败时，ETH 另试 Blockscout 免 Key 回退；其余链无回退。
    const explorerTxs =
      explorerTxsRaw ?? (await fetchTxListFromBlockscout(address, page, opts?.pages));
    const listSource =
      explorerTxsRaw !== null ? "Etherscan V2" : explorerTxs !== null ? "Blockscout" : null;
    const txs = explorerTxs?.txs ?? [];
    const notSupported: NotSupportedFeature[] | undefined =
      explorerTxs === null ? ["tx-list"] : undefined;
    const notes: string[] = [];
    const fb = fallbackNote(tried, url);
    if (fb) notes.push(fb);
    if (explorerTxs === null) {
      notes.push(
        chain === "eth"
          ? "Etherscan 与 Blockscout 均暂不可用，交易列表仅展示余额与 Token 余额。"
          : "公开 JSON-RPC 不支持地址交易列表；交易列表暂不可用，仅展示余额与 Token 余额。",
      );
    } else if (listSource === "Blockscout") {
      notes.push("交易列表来自 Blockscout（Etherscan 未配置或不可用）。");
    }
    if (tokens.length > 0) {
      notes.push("Token 余额仅覆盖主流 Token（balanceOf 查询），非全量索引；余额为 0 的 Token 不展示。");
    }
    // Etherscan V2 不返回交易总数：仅当已证明无更多（末页不足 10 笔）时
    // 才能算出总数，否则 txCount 为 null（未知），不编造。Blockscout 取尽
    // 游标时 total 为真实总数，直接采用。
    const txCount =
      explorerTxs !== null && explorerTxs.total !== null
        ? explorerTxs.total
        : explorerTxs !== null && !explorerTxs.txHasMore
          ? (page - 1) * 10 + txs.length
          : null;
    if (txCount === null) notes.push("交易总数暂不可用（公开 RPC 不提供，补充列表未覆盖全部）。");
    const base: AddressInfo20 = {
      chain,
      address,
      balance: formatUnits(balanceWei, 18),
      balanceRaw: balanceWei.toString(),
      symbol,
      txCount,
      txs,
      tokens,
      totalValueUsd: null,
      priceUsd: null,
      priceSource: null,
      txHasMore: explorerTxs?.txHasMore ?? false,
      source: explorerTxs !== null && listSource !== null ? `${source} + ${listSource}` : source,
      fetchedAt,
      notSupported,
      notes: notes.length > 0 ? notes : undefined,
    };
    return attachPrices(chain, base);
  }

  async function getTx(hash: string): Promise<TxInfo20> {
    const fetchedAt = new Date().toISOString();
    const { result: tx } = await evmRpc<EvmTx>("eth_getTransactionByHash", [hash]);
    if (!tx) {
      throw new ChainError(`未找到该交易：${hash}`, {
        code: "NOT_FOUND",
        status: 404,
        source,
      });
    }
    const blockNumber = hexToNumber(tx.blockNumber);
    let timestamp: string | null = null;
    let status: TxInfo20["status"] = "pending";
    let feeWei: bigint | null = null;
    try {
      const { result: receipt } = await evmRpc<EvmReceipt>("eth_getTransactionReceipt", [hash]);
      if (receipt) {
        status = receipt.status === "0x1" ? "confirmed" : "failed";
        const gasUsed = decodeUint(receipt.gasUsed);
        const gasPrice = decodeUint(receipt.effectiveGasPrice) ?? decodeUint(tx.gasPrice);
        if (gasUsed !== null && gasPrice !== null) feeWei = gasUsed * gasPrice;
      }
    } catch {
      // 回执查询失败不阻塞交易本身
    }
    if (blockNumber !== null) {
      try {
        const { result: block } = await evmRpc<EvmBlock>("eth_getBlockByNumber", [
          `0x${blockNumber.toString(16)}`,
          false,
        ]);
        timestamp = toIso(hexToNumber(block?.timestamp));
      } catch {
        timestamp = null;
      }
    }
    const valueWei = decodeUint(tx.value) ?? BigInt(0);
    return {
      chain,
      hash: tx.hash,
      status,
      blockHeight: blockNumber,
      timestamp,
      from: tx.from ?? null,
      to: tx.to ?? null,
      amount: formatUnits(valueWei, 18),
      amountRaw: valueWei.toString(),
      fee: feeWei === null ? null : formatUnits(feeWei, 18),
      feeRaw: feeWei === null ? null : feeWei.toString(),
      isTokenTransfer: false,
      tokenSymbol: null,
      source,
      fetchedAt,
      notes: feeWei === null ? ["手续费暂不可用（交易未上链或回执查询失败）。"] : undefined,
    };
  }

  async function getToken(contractAddress: string): Promise<TokenInfo20> {
    const fetchedAt = new Date().toISOString();
    const { urls, timeoutMs } = await resolveEndpoints(chain);
    const ethCall = async (to: string, data: string): Promise<string | null> => {
      const { result } = await rpcPostFallback<string>(
        urls,
        "eth_call",
        [{ to, data }, "latest"],
        { chain: chain as never, source, timeoutMs },
      );
      return result;
    };
    let name: string | null = null;
    let symbolValue: string | null = null;
    let decimals: number | null = null;
    let totalSupplyRaw: string | null = null;
    try {
      const [nameHex, symbolHex, decimalsHex, supplyHex] = await Promise.all([
        ethCall(contractAddress, NAME_SELECTOR),
        ethCall(contractAddress, SYMBOL_SELECTOR),
        ethCall(contractAddress, DECIMALS_SELECTOR),
        ethCall(contractAddress, TOTAL_SUPPLY_SELECTOR),
      ]);
      name = nameHex ? decodeAbiString(nameHex) : null;
      symbolValue = symbolHex ? decodeAbiString(symbolHex) : null;
      const decimalsBig = decodeUint(decimalsHex);
      decimals = decimalsBig === null ? null : Number(decimalsBig);
      const supply = decodeUint(supplyHex);
      totalSupplyRaw = supply === null ? null : supply.toString();
    } catch {
      throw new ChainError(
        "Token 详情暂不支持：公开 RPC 未返回 Token 元数据（合约可能不存在或未实现 name/symbol/decimals）。",
        { code: "NOT_SUPPORTED", status: 502, source },
      );
    }
    if (name === null && symbolValue === null && decimals === null) {
      throw new ChainError(
        "Token 详情暂不支持：公开 RPC 未返回 Token 元数据（合约可能不存在或未实现 name/symbol/decimals）。",
        { code: "NOT_SUPPORTED", status: 502, source },
      );
    }
    const notes = ["公开 RPC 不提供持有人数；持有人数需接索引数据源。", "本浏览器不提供价格数据。"];
    const usdt = USDT_CONTRACTS20[chain];
    if (usdt && usdt.toLowerCase() === contractAddress.trim().toLowerCase()) {
      notes.push(
        `该合约为 USDT（${chain === "eth" ? "ERC-20，以太坊链" : chain === "bsc" ? "BEP-20，BNB 智能链" : "ERC-20，" + chain + "链"}），不与其他链的 USDT 合约混淆。`,
      );
    }
    return {
      chain,
      contractAddress,
      name,
      symbol: symbolValue,
      decimals,
      totalSupply:
        totalSupplyRaw === null || decimals === null ? null : formatUnits(totalSupplyRaw, decimals),
      totalSupplyRaw,
      holders: null,
      standard: "ERC-20",
      source,
      fetchedAt,
      notSupported: ["holders"],
      notes,
    };
  }

  async function getBlock(height: number | string, opts?: ChainFetchOptions): Promise<BlockInfo20> {
    const fetchedAt = new Date().toISOString();
    const heightNum = typeof height === "string" ? Number.parseInt(height, 10) : height;
    if (!Number.isInteger(heightNum) || heightNum < 0) {
      throw new ChainError(`区块高度无效：${height}`, { code: "INVALID_INPUT", status: 400, source });
    }
    const { result: block } = await evmRpc<EvmBlock>("eth_getBlockByNumber", [
      `0x${heightNum.toString(16)}`,
      false,
    ], opts);
    if (!block || block.number === undefined || block.number === null) {
      throw new ChainError(`未找到该区块：${height}`, { code: "NOT_FOUND", status: 404, source });
    }
    // 笔数直接取 eth_getBlockByNumber 返回的交易哈希数组长度——与
    // eth_getBlockTransactionCountByNumber 是同一区块的同一计数，不再多发
    // 一次 RPC（浏览器首页 6 个区块并行查询时每次调用省 1 个子请求；
    // Workers 单次调用子请求上限 50，旧写法是整栏失败的原因之一，见
    // docs/STAGING_DEFECT_FIX_20261130.md §1）。transactions 缺失时
    // （正常节点不出现）才回退到计数接口，行为不变。
    let txCount: number | null = Array.isArray(block.transactions)
      ? block.transactions.length
      : null;
    if (txCount === null) {
      const { result: txCountHex } = await evmRpc<string>("eth_getBlockTransactionCountByNumber", [
        `0x${heightNum.toString(16)}`,
      ], opts).catch(() => ({ result: null as string | null, url: "", tried: 0 }));
      txCount = txCountHex === null ? null : hexToNumber(txCountHex);
    }
    return {
      chain,
      height: hexToNumber(block.number) ?? heightNum,
      hash: block.hash ?? null,
      timestamp: toIso(hexToNumber(block.timestamp)),
      txCount,
      source,
      fetchedAt,
      extra: { miner: block.miner ?? null },
    };
  }

  async function getLatestHeight(opts?: ChainFetchOptions): Promise<number> {
    const { result } = await evmRpc<string>("eth_blockNumber", [], opts);
    const n = hexToNumber(result);
    if (n === null) throw new ChainError("上游未返回最新区块高度", { code: "UPSTREAM_ERROR", status: 502, source });
    return n;
  }

  return { chain, source, getAddress, getTx, getToken, getBlock, getLatestHeight };
}
