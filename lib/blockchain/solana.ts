/**
 * Solana Adapter — 数据源：Solana JSON-RPC（公开主网节点）
 * 默认 https://api.mainnet-beta.solana.com，可由服务端环境变量
 * SOLANA_RPC_URL 覆盖。无需密钥。
 *
 * 注意（2026-11-25 实测）：任务原文提到的 vines1vzrYbzLMRdu58ou5XT6az9AiJXtHzxnPErL
 * 解码后只有 31 字节，不是合法的 32 字节公钥，RPC 返回 "Invalid param: WrongSize"，
 * 故不用作校验地址；校验地址改用 4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM
 *（Solana SDK 文档中使用的合法公钥）与系统程序 11111111111111111111111111111111。
 * Solana RPC 不返回地址交易总数，txCount 为 null 并在 notes 中说明。
 */
import { formatUnits, rpcPost, toIso } from './http';
import {
  ChainError,
  type AddressInfo,
  type BlockInfo,
  type ChainAdapter,
  type TxInfo,
  type TxSummary,
} from './types';

const RPC_URL = process.env.SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com';
const SOURCE = 'Solana RPC';
const LAMPORTS_PER_SOL = 9;

interface RpcContextValue<T> {
  context: { slot: number };
  value: T;
}

interface SignatureInfo {
  signature: string;
  slot: number;
  blockTime?: number | null;
  err?: unknown;
}

interface SolanaTx {
  slot: number;
  blockTime?: number | null;
  meta?: {
    err?: unknown;
    fee?: number;
    preBalances?: number[];
    postBalances?: number[];
  } | null;
  transaction?: {
    message?: {
      accountKeys?: { pubkey: string; signer: boolean }[] | string[];
      instructions?: {
        parsed?: { type?: string; info?: { lamports?: number; destination?: string } };
        program?: string;
      }[];
    };
  };
}

interface SolanaBlock {
  blockhash: string;
  blockTime?: number | null;
  blockHeight?: number | null;
  parentSlot: number;
  transactions?: unknown[];
}

function rpcOptions() {
  return { chain: 'solana' as const, source: SOURCE };
}

export async function getAddress(address: string): Promise<AddressInfo> {
  const fetchedAt = new Date().toISOString();
  const balance = await rpcPost<RpcContextValue<number>>(RPC_URL, 'getBalance', [address], rpcOptions());
  if (balance === null) {
    throw new ChainError(`Solana RPC 未返回余额：${address}`, {
      code: 'UPSTREAM_ERROR',
      status: 502,
      chain: 'solana',
      source: SOURCE,
    });
  }
  const lamports = balance.value;

  let txs: TxSummary[] = [];
  const notes: string[] = ['Solana RPC 不返回地址交易总数，仅展示最近签名。'];
  try {
    const sigs = await rpcPost<SignatureInfo[]>(
      RPC_URL,
      'getSignaturesForAddress',
      [address, { limit: 10 }],
      rpcOptions(),
    );
    txs = (sigs ?? []).map((s) => ({
      hash: s.signature,
      blockHeight: s.slot,
      timestamp: toIso(s.blockTime),
      from: address,
      to: null,
      amount: null,
      amountRaw: null,
      fee: null,
      status: s.err ? 'failed' : 'confirmed',
    }));
  } catch {
    notes.push('最近交易签名列表暂不可用，仅展示余额。');
  }

  return {
    chain: 'solana',
    address,
    balance: formatUnits(lamports, LAMPORTS_PER_SOL),
    balanceRaw: String(lamports),
    symbol: 'SOL',
    txCount: null,
    txs,
    source: SOURCE,
    fetchedAt,
    notes,
  };
}

export async function getTx(signature: string): Promise<TxInfo> {
  const fetchedAt = new Date().toISOString();
  const tx = await rpcPost<SolanaTx>(
    RPC_URL,
    'getTransaction',
    [signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }],
    rpcOptions(),
  );
  if (!tx) {
    throw new ChainError(`未找到该 Solana 交易：${signature}`, {
      code: 'NOT_FOUND',
      status: 404,
      chain: 'solana',
      source: SOURCE,
    });
  }
  const keys = tx.transaction?.message?.accountKeys ?? [];
  const pubkeyOf = (k: { pubkey: string; signer: boolean } | string): string =>
    typeof k === 'string' ? k : k.pubkey;
  const signer = keys.find((k) => typeof k !== 'string' && k.signer);
  const from = signer ? pubkeyOf(signer) : keys.length > 0 ? pubkeyOf(keys[0]) : null;

  // 尽力而为：从已解析指令中找一笔 System Program transfer，取其金额与接收方
  let amountLamports: number | null = null;
  let to: string | null = null;
  for (const ix of tx.transaction?.message?.instructions ?? []) {
    if (ix.parsed?.type === 'transfer' && typeof ix.parsed.info?.lamports === 'number') {
      amountLamports = ix.parsed.info.lamports;
      to = ix.parsed.info.destination ?? null;
      break;
    }
  }
  const fee = tx.meta?.fee;

  return {
    chain: 'solana',
    hash: signature,
    status: tx.meta?.err ? 'failed' : 'confirmed',
    blockHeight: tx.slot,
    timestamp: toIso(tx.blockTime),
    from,
    to,
    amount: amountLamports === null ? null : formatUnits(amountLamports, LAMPORTS_PER_SOL),
    amountRaw: amountLamports === null ? null : String(amountLamports),
    fee: fee === undefined ? null : formatUnits(fee, LAMPORTS_PER_SOL),
    feeRaw: fee === undefined ? null : String(fee),
    source: SOURCE,
    fetchedAt,
    notes: [
      'Solana 交易可含多条指令；金额仅在解析到 System Program transfer 时展示，否则为空。',
      'blockHeight 此处为交易所在 slot。',
    ],
  };
}

/**
 * Solana Token（SPL Mint）元数据需解析链上 Mint 账户，公开 RPC 的
 * getAccountInfo 不直接返回 name/symbol/decimals：明确抛不支持，
 * 不返回模拟 Token。后续可接 Token-2022 / Metaplex 元数据源再支持。
 */
export async function getToken(): Promise<never> {
  throw new ChainError('Solana Token 元数据暂不支持（公开 RPC 不直接返回 name/symbol/decimals）。', {
    code: 'NOT_SUPPORTED',
    status: 400,
    chain: 'solana',
    source: SOURCE,
  });
}

export async function getBlock(slot: number | string): Promise<BlockInfo> {
  const fetchedAt = new Date().toISOString();
  const block = await rpcPost<SolanaBlock>(
    RPC_URL,
    'getBlock',
    [
      Number(slot),
      { encoding: 'json', transactionDetails: 'signatures', maxSupportedTransactionVersion: 0, rewards: false },
    ],
    rpcOptions(),
  );
  if (!block) {
    throw new ChainError(`未找到该 Solana 区块（slot）：${slot}`, {
      code: 'NOT_FOUND',
      status: 404,
      chain: 'solana',
      source: SOURCE,
    });
  }
  return {
    chain: 'solana',
    height: block.blockHeight ?? Number(slot),
    hash: block.blockhash,
    timestamp: toIso(block.blockTime),
    txCount: block.transactions?.length ?? null,
    source: SOURCE,
    fetchedAt,
    extra: { parentSlot: block.parentSlot, slot: Number(slot) },
    notes: ['Solana 以 slot 查询区块；height 为该区块的 blockHeight。'],
  };
}

export const solanaAdapter: ChainAdapter = {
  chain: 'solana',
  source: SOURCE,
  getAddress,
  getTx,
  getToken,
  getBlock,
};
