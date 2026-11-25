/**
 * BTC Adapter — 数据源：Blockstream Esplora API（公开，无需密钥）
 * https://blockstream.info/api
 * 依据需求文档第七节：地址、交易、区块查询，真实数据，标注来源与更新时间。
 * RPC 来源优先级：D1 browser_chains（有绑定时）> 内置默认值；
 * 多 base 逐个尝试（当前种子只配了一个 base，配多个时自动 fallback）。
 * 本浏览器不提供价格数据。
 */
import { resolveRpcUrls } from "./config";
import { fetchJsonFallback, fetchTextFallback, formatUnits, toIso } from "./http";
import {
  ChainError,
  type AddressInfo,
  type BlockInfo,
  type ChainAdapter,
  type TxInfo,
  type TxSummary,
} from "./types";

const SOURCE = "Blockstream";

interface BtcAddressResponse {
  address: string;
  chain_stats: { funded_txo_sum: number; spent_txo_sum: number; tx_count: number };
  mempool_stats: { funded_txo_sum: number; spent_txo_sum: number; tx_count: number };
}

interface BtcTx {
  txid: string;
  status: { confirmed: boolean; block_height?: number; block_time?: number };
  fee: number;
  vin: { prevout?: { scriptpubkey_address?: string; value?: number } | null }[];
  vout: { scriptpubkey_address?: string; value: number }[];
}

interface BtcBlock {
  id: string;
  height: number;
  timestamp: number;
  tx_count: number;
  size: number;
  weight: number;
  merkle_root: string;
}

function mapTx(tx: BtcTx): TxSummary {
  const outputSum = tx.vout.reduce((sum, o) => sum + (o.value ?? 0), 0);
  return {
    hash: tx.txid,
    blockHeight: tx.status.block_height ?? null,
    timestamp: toIso(tx.status.block_time),
    from: tx.vin.find((v) => v.prevout?.scriptpubkey_address)?.prevout?.scriptpubkey_address ?? null,
    to: tx.vout[0]?.scriptpubkey_address ?? null,
    // Blockstream 不直接给出“转给该地址”的金额，此处为该笔交易的输出总额
    amount: formatUnits(outputSum, 8),
    amountRaw: String(outputSum),
    fee: formatUnits(tx.fee, 8),
    status: tx.status.confirmed ? 'confirmed' : 'pending',
  };
}

/** 命中非首选 base 时如实标注（只写 host）。 */
function fallbackNote(tried: number, base: string): string | null {
  if (tried <= 1) return null;
  try {
    return `主节点不可用，已自动切换到备用节点 ${new URL(base).host}（第 ${tried} 个节点）。`;
  } catch {
    return `主节点不可用，已自动切换到备用节点（第 ${tried} 个节点）。`;
  }
}

export async function getAddress(address: string): Promise<AddressInfo> {
  const fetchedAt = new Date().toISOString();
  const { urls, timeoutMs } = await resolveRpcUrls("btc");
  const opts = { chain: "btc" as const, source: SOURCE, timeoutMs };
  const { data: info, base, tried } = await fetchJsonFallback<BtcAddressResponse>(
    urls,
    `/address/${encodeURIComponent(address)}`,
    opts,
  );
  const balanceSats = info.chain_stats.funded_txo_sum - info.chain_stats.spent_txo_sum;
  const txCount = info.chain_stats.tx_count + info.mempool_stats.tx_count;

  // 最近交易列表失败不阻塞余额查询：失败时返回空列表并注明
  let txs: TxSummary[] = [];
  const notes: string[] = [];
  const fb = fallbackNote(tried, base);
  if (fb) notes.push(fb);
  try {
    const { data: list } = await fetchJsonFallback<BtcTx[]>(
      urls,
      `/address/${encodeURIComponent(address)}/txs`,
      opts,
    );
    txs = list.slice(0, 10).map(mapTx);
  } catch {
    notes.push("最近交易列表暂不可用，仅展示余额与交易总数。");
  }

  return {
    chain: "btc",
    address,
    balance: formatUnits(balanceSats, 8),
    balanceRaw: String(balanceSats),
    symbol: "BTC",
    txCount,
    txs,
    source: SOURCE,
    fetchedAt,
    notes: notes.length > 0 ? notes : undefined,
  };
}

export async function getTx(txid: string): Promise<TxInfo> {
  const fetchedAt = new Date().toISOString();
  const { urls, timeoutMs } = await resolveRpcUrls("btc");
  const { data: tx, base, tried } = await fetchJsonFallback<BtcTx>(
    urls,
    `/tx/${encodeURIComponent(txid)}`,
    { chain: "btc", source: SOURCE, timeoutMs },
  );
  const outputSum = tx.vout.reduce((sum, o) => sum + (o.value ?? 0), 0);
  const notes = ["金额为该笔交易的输出总额（vout 之和），非单一接收方金额。"];
  const fb = fallbackNote(tried, base);
  if (fb) notes.push(fb);
  return {
    chain: "btc",
    hash: tx.txid,
    status: tx.status.confirmed ? "confirmed" : "pending",
    blockHeight: tx.status.block_height ?? null,
    timestamp: toIso(tx.status.block_time),
    from: tx.vin.find((v) => v.prevout?.scriptpubkey_address)?.prevout?.scriptpubkey_address ?? null,
    to: tx.vout[0]?.scriptpubkey_address ?? null,
    amount: formatUnits(outputSum, 8),
    amountRaw: String(outputSum),
    fee: formatUnits(tx.fee, 8),
    feeRaw: String(tx.fee),
    source: SOURCE,
    fetchedAt,
    notes,
  };
}

/** BTC 没有 Token 合约：明确抛不支持，不返回模拟 Token。 */
export async function getToken(): Promise<never> {
  throw new ChainError('BTC 不支持 Token 合约查询。', {
    code: 'NOT_SUPPORTED',
    status: 400,
    chain: 'btc',
    source: SOURCE,
  });
}

export async function getBlock(height: number | string): Promise<BlockInfo> {
  const fetchedAt = new Date().toISOString();
  const { urls, timeoutMs } = await resolveRpcUrls("btc");
  const opts = { chain: "btc" as const, source: SOURCE, timeoutMs };
  // /block-height/{height} 返回纯文本区块哈希
  const { text: hash, base, tried } = await fetchTextFallback(
    urls,
    `/block-height/${encodeURIComponent(String(height))}`,
    opts,
  );
  const { data: block } = await fetchJsonFallback<BtcBlock>(
    urls,
    `/block/${hash.trim()}`,
    opts,
  );
  const notes: string[] = [];
  const fb = fallbackNote(tried, base);
  if (fb) notes.push(fb);
  return {
    chain: "btc",
    height: block.height,
    hash: block.id,
    timestamp: toIso(block.timestamp),
    txCount: block.tx_count,
    source: SOURCE,
    fetchedAt,
    extra: { size: block.size, weight: block.weight, merkleRoot: block.merkle_root },
    notes: notes.length > 0 ? notes : undefined,
  };
}

export const btcAdapter: ChainAdapter = {
  chain: 'btc',
  source: SOURCE,
  getAddress,
  getTx,
  getToken,
  getBlock,
};
