/**
 * EVM 共用 Adapter（ETH 与 BSC 共用）— 数据源：公开 JSON-RPC，多节点逐个尝试
 *
 * RPC 来源优先级：D1 browser_chains（有绑定时）> 环境变量 ETH_RPC_URL /
 * BSC_RPC_URL > 内置公开默认值（ETH：ethereum.publicnode.com → rpc.ankr.com/eth；
 * BSC：bsc-dataseed.binance.org → bsc.publicnode.com）。每个节点 8 秒超时
 * （D1 timeout_ms 可调），失败记日志并换下一个，全部失败才抛错。
 *
 * 已知的公开 RPC 限制（必须如实展示，不编造）：
 * 1. eth_getBalance / eth_getBlockByNumber / eth_getTransactionByHash /
 *    eth_getBlockTransactionCountByNumber 均可用；但标准 JSON-RPC 没有
 *    “地址交易列表”方法，公开 RPC 无法返回地址的全部交易。
 *    因此 getAddress 默认返回 txs: [] 并标注 notSupported: ['tx-list']，
 *    txCount 为 null（eth_getTransactionCount 返回的只是发送方 nonce，
 *    不等于交易总数，故不用它冒充总数）。
 * 2. 补充逻辑（降级，不硬编码 key）：仅当服务端环境变量存在
 *    ETHERSCAN_API_KEY（ETH）/ BSCSCAN_API_KEY（BSC）时，才调用
 *    Etherscan V2 多链接口（chainid 1 / 56）补交易列表；无 key 或
 *    调用失败时静默降级回 txs: [] + notSupported，不影响余额查询。
 * 3. Token 详情用 eth_call 查询 name()/symbol()/decimals()/totalSupply()；
 *    任一调用失败（非 Token 合约、未实现该方法等）即抛 NOT_SUPPORTED，
 *    并在消息中注明数据源不支持，绝不返回编造的名称/符号。
 * 4. USDT 按链区分：ETH 查 ERC-20、 BSC 查 BEP-20，合约地址见
 *    lib/blockchain/types.ts 的 USDT_CONTRACTS，绝不混淆。
 * 5. 本浏览器不提供价格数据：没有可信价格源时价格一律为 null，不编造。
 */
import { resolveRpcUrls } from "./config";
import {
  fetchJsonWithTimeout,
  formatUnits,
  hexToNumber,
  rpcPostFallback,
  toIso,
} from "./http";
import {
  ChainError,
  isUsdtContract,
  type AddressInfo,
  type BlockInfo,
  type ChainAdapter,
  type TokenInfo,
  type TxInfo,
  type TxSummary,
} from "./types";

export interface EvmAdapterOptions {
  chain: "eth" | "bsc";
  chainIdNumber: number;
  rpcUrl: string;
  /** 仅服务端 env 传入；无 key 则不调用 Etherscan。 */
  explorerApiKey?: string;
  source: string;
  symbol: string;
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

const NAME_SELECTOR = "0x06fdde03";
const SYMBOL_SELECTOR = "0x95d89b41";
const DECIMALS_SELECTOR = "0x313ce567";
const TOTAL_SUPPLY_SELECTOR = "0x18160ddd";

/** 解码 eth_call 返回的 ABI 编码 string（offset + length + 数据）。 */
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

function fallbackNote(tried: number, url: string): string | null {
  if (tried <= 1) return null;
  try {
    return `主 RPC 节点不可用，已自动切换到备用节点 ${new URL(url).host}（第 ${tried} 个节点）。`;
  } catch {
    return `主 RPC 节点不可用，已自动切换到备用节点（第 ${tried} 个节点）。`;
  }
}

export function createEvmAdapter(options: EvmAdapterOptions): ChainAdapter {
  const { chain, chainIdNumber, explorerApiKey, source, symbol } = options;

  /** 对一批 RPC 节点逐个尝试（D1 配置优先，见 lib/blockchain/config.ts）。 */
  async function evmRpc<T>(
    method: string,
    params: unknown[],
  ): Promise<{ result: T | null; url: string; tried: number }> {
    const { urls, timeoutMs } = await resolveRpcUrls(chain);
    return rpcPostFallback<T>(urls, method, params, { chain, source, timeoutMs });
  }

  /** Etherscan V2 补充：仅在有 key 时调用，失败返回 null（调用方降级）。 */
  async function fetchTxListFromExplorer(address: string): Promise<TxSummary[] | null> {
    if (!explorerApiKey) return null;
    try {
      const url =
        `https://api.etherscan.io/v2/api?chainid=${chainIdNumber}` +
        `&module=account&action=txlist&address=${encodeURIComponent(address)}` +
        `&startblock=0&endblock=99999999&page=1&offset=10&sort=desc&apikey=${encodeURIComponent(explorerApiKey)}`;
      const res = await fetchJsonWithTimeout<EtherscanTxListResponse>(url, {
        chain,
        source: "Etherscan V2",
      });
      if (res.status !== "1" || !Array.isArray(res.result)) return null;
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
        } satisfies TxSummary;
      });
    } catch {
      return null;
    }
  }

  async function getAddress(address: string): Promise<AddressInfo> {
    const fetchedAt = new Date().toISOString();
    const { result: balanceHex, url, tried } = await evmRpc<string>("eth_getBalance", [
      address,
      "latest",
    ]);
    const balanceWei = decodeUint(balanceHex) ?? BigInt(0);

    // 公开 RPC 不支持地址交易列表：有 Etherscan key 时补充，无 key/失败时如实标注。
    const explorerTxs = await fetchTxListFromExplorer(address);
    const txs = explorerTxs ?? [];
    const notSupported = explorerTxs === null ? ["tx-list"] : undefined;
    const notes: string[] = [];
    const fb = fallbackNote(tried, url);
    if (fb) notes.push(fb);
    if (explorerTxs === null) {
      notes.push(
        "公开 JSON-RPC 不支持地址交易列表；未配置 Etherscan/BscScan API key 或补充查询失败，仅展示余额。",
      );
    }
    // Etherscan 一页 10 条：不足 10 条时即为全部，否则总数未知
    const txCount = explorerTxs !== null && explorerTxs.length < 10 ? explorerTxs.length : null;
    if (txCount === null) notes.push("交易总数暂不可用（公开 RPC 不提供，补充列表未覆盖全部）。");

    return {
      chain,
      address,
      balance: formatUnits(balanceWei, 18),
      balanceRaw: balanceWei.toString(),
      symbol,
      txCount,
      txs,
      source: explorerTxs !== null ? `${source} + Etherscan V2` : source,
      fetchedAt,
      notSupported,
      notes: notes.length > 0 ? notes : undefined,
    };
  }

  async function getTx(hash: string): Promise<TxInfo> {
    const fetchedAt = new Date().toISOString();
    const { result: tx } = await evmRpc<EvmTx>("eth_getTransactionByHash", [hash]);
    if (!tx) {
      throw new ChainError(`未找到该交易：${hash}`, {
        code: "NOT_FOUND",
        status: 404,
        chain,
        source,
      });
    }
    const blockNumber = hexToNumber(tx.blockNumber);
    let timestamp: string | null = null;
    let status: TxInfo["status"] = "pending";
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
      source,
      fetchedAt,
      notes: feeWei === null ? ["手续费暂不可用（交易未上链或回执查询失败）。"] : undefined,
    };
  }

  async function getToken(contractAddress: string): Promise<TokenInfo> {
    const fetchedAt = new Date().toISOString();
    // 四个 eth_call 走同一批节点（一次解析配置，避免中途换节点）。
    const { urls, timeoutMs } = await resolveRpcUrls(chain);
    const ethCall = async (to: string, data: string): Promise<string | null> => {
      const { result } = await rpcPostFallback<string>(
        urls,
        "eth_call",
        [{ to, data }, "latest"],
        { chain, source, timeoutMs },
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
        { code: "NOT_SUPPORTED", status: 502, chain, source },
      );
    }
    if (name === null && symbolValue === null && decimals === null) {
      throw new ChainError(
        "Token 详情暂不支持：公开 RPC 未返回 Token 元数据（合约可能不存在或未实现 name/symbol/decimals）。",
        { code: "NOT_SUPPORTED", status: 502, chain, source },
      );
    }
    const notes = ["公开 RPC 不提供持有人数；持有人数需接 Etherscan/BscScan 等索引数据源。", "本浏览器不提供价格数据。"];
    if (isUsdtContract(chain, contractAddress)) {
      notes.push(
        chain === "eth"
          ? "该合约为 USDT（ERC-20，以太坊链），不与 TRON 的 TRC-20 / BSC 的 BEP-20 USDT 合约混淆。"
          : "该合约为 USDT（BEP-20，BNB 智能链），不与以太坊的 ERC-20 / TRON 的 TRC-20 USDT 合约混淆。",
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
      source,
      fetchedAt,
      notSupported: ["holders"],
      notes,
    };
  }

  async function getBlock(height: number | string): Promise<BlockInfo> {
    const fetchedAt = new Date().toISOString();
    const heightNum = typeof height === "string" ? Number.parseInt(height, 10) : height;
    if (!Number.isInteger(heightNum) || heightNum < 0) {
      throw new ChainError(`区块高度无效：${height}`, {
        code: "INVALID_INPUT",
        status: 400,
        chain,
        source,
      });
    }
    const { result: block } = await evmRpc<EvmBlock>("eth_getBlockByNumber", [
      `0x${heightNum.toString(16)}`,
      false,
    ]);
    if (!block || block.number === undefined || block.number === null) {
      throw new ChainError(`未找到该区块：${height}`, {
        code: "NOT_FOUND",
        status: 404,
        chain,
        source,
      });
    }
    const { result: txCountHex } = await evmRpc<string>("eth_getBlockTransactionCountByNumber", [
      `0x${heightNum.toString(16)}`,
    ]).catch(() => ({ result: null as string | null, url: "", tried: 0 }));
    return {
      chain,
      height: hexToNumber(block.number) ?? heightNum,
      hash: block.hash ?? null,
      timestamp: toIso(hexToNumber(block.timestamp)),
      txCount: txCountHex === null ? (block.transactions?.length ?? null) : hexToNumber(txCountHex),
      source,
      fetchedAt,
      extra: { miner: block.miner ?? null },
    };
  }

  return { chain, source, getAddress, getTx, getToken, getBlock };
}
