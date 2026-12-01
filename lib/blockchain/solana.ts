/**
 * Solana Adapter — 数据源：Solana JSON-RPC（公开主网节点，多节点逐个尝试）
 *
 * 节点顺序（D1 browser_chains 优先，无 D1 时用内置顺序；环境变量
 * SOLANA_RPC_URL 设置时排在首位）：
 *   1. https://solana.publicnode.com
 *   2. https://rpc.ankr.com/solana
 *   3. https://api.mainnet-beta.solana.com
 * 每个节点 8 秒超时（D1 timeout_ms 可调），失败记日志并换下一个；
 * 全部失败才抛错。背景：api.mainnet-beta.solana.com 从 Cloudflare
 * Workers 调用时曾返回 HTTP 403（2026-11-25 两次复测），故主节点
 * 不再是它，publicnode / ankr 在前。
 *
 * 注意（2026-11-25 实测）：任务原文提到的 vines1vzrYbzLMRdu58ou5XT6az9AiJXtHzxnPErL
 * 解码后只有 31 字节，不是合法的 32 字节公钥，RPC 返回 "Invalid param: WrongSize"，
 * 故不用作校验地址；校验地址改用 4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM
 *（Solana SDK 文档中使用的合法公钥）与系统程序 11111111111111111111111111111111。
 * Solana RPC 不返回地址交易总数，txCount 为 null 并在 notes 中说明。
 * 本浏览器不提供价格数据：SOL 价格无可信价格源，价格字段一律不返回。
 */
import { resolveRpcUrls } from "./config";
import { formatUnits, rpcPostFallback, toIso } from "./http";
import {
  ChainError,
  type AddressInfo,
  type BlockInfo,
  type ChainAdapter,
  type TxInfo,
  type TxSummary,
} from "./types";

const SOURCE = "Solana RPC";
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

function rpcOptions(timeoutMs: number) {
  return { chain: "solana" as const, source: SOURCE, timeoutMs };
}

/** 对一批 RPC 节点逐个尝试，返回结果、命中的节点与尝试次数。 */
async function solRpc<T>(
  method: string,
  params: unknown[],
  options?: { maxAttempts?: number },
): Promise<{ result: T | null; url: string; tried: number }> {
  const { urls, timeoutMs } = await resolveRpcUrls("solana");
  return rpcPostFallback<T>(urls, method, params, { ...rpcOptions(timeoutMs), maxAttempts: options?.maxAttempts });
}

/** 命中非首选节点时在 notes 里如实标注实际命中的节点（只写 host，不含密钥）。 */
function fallbackNote(tried: number, url: string): string | null {
  if (tried <= 1) return null;
  try {
    return `主 RPC 节点不可用，已自动切换到备用节点 ${new URL(url).host}（第 ${tried} 个节点）。`;
  } catch {
    return `主 RPC 节点不可用，已自动切换到备用节点（第 ${tried} 个节点）。`;
  }
}

export async function getAddress(address: string): Promise<AddressInfo> {
  const fetchedAt = new Date().toISOString();
  const { result: balance, url, tried } = await solRpc<RpcContextValue<number>>(
    "getBalance",
    [address],
  );
  if (balance === null) {
    throw new ChainError(`Solana RPC 未返回余额：${address}`, {
      code: "UPSTREAM_ERROR",
      status: 502,
      chain: "solana",
      source: SOURCE,
    });
  }
  const lamports = balance.value;

  let txs: TxSummary[] = [];
  const notes: string[] = ["Solana RPC 不返回地址交易总数，仅展示最近签名。"];
  const fb = fallbackNote(tried, url);
  if (fb) notes.push(fb);
  try {
    const { result: sigs } = await solRpc<SignatureInfo[]>(
      "getSignaturesForAddress",
      [address, { limit: 10 }],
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
      status: s.err ? "failed" : "confirmed",
    }));
  } catch {
    notes.push("最近交易签名列表暂不可用，仅展示余额。");
  }

  return {
    chain: "solana",
    address,
    balance: formatUnits(lamports, LAMPORTS_PER_SOL),
    balanceRaw: String(lamports),
    symbol: "SOL",
    txCount: null,
    txs,
    source: SOURCE,
    fetchedAt,
    notes,
  };
}

export async function getTx(signature: string): Promise<TxInfo> {
  const fetchedAt = new Date().toISOString();
  const { result: tx, url, tried } = await solRpc<SolanaTx>(
    "getTransaction",
    [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }],
  );
  if (!tx) {
    throw new ChainError(`未找到该 Solana 交易：${signature}`, {
      code: "NOT_FOUND",
      status: 404,
      chain: "solana",
      source: SOURCE,
    });
  }
  const keys = tx.transaction?.message?.accountKeys ?? [];
  const pubkeyOf = (k: { pubkey: string; signer: boolean } | string): string =>
    typeof k === "string" ? k : k.pubkey;
  const signer = keys.find((k) => typeof k !== "string" && k.signer);
  const from = signer ? pubkeyOf(signer) : keys.length > 0 ? pubkeyOf(keys[0]) : null;

  // 尽力而为：从已解析指令中找一笔 System Program transfer，取其金额与接收方
  let amountLamports: number | null = null;
  let to: string | null = null;
  for (const ix of tx.transaction?.message?.instructions ?? []) {
    if (ix.parsed?.type === "transfer" && typeof ix.parsed.info?.lamports === "number") {
      amountLamports = ix.parsed.info.lamports;
      to = ix.parsed.info.destination ?? null;
      break;
    }
  }
  const fee = tx.meta?.fee;
  const notes = [
    "Solana 交易可含多条指令；金额仅在解析到 System Program transfer 时展示，否则为空。",
    "blockHeight 此处为交易所在 slot。",
  ];
  const fb = fallbackNote(tried, url);
  if (fb) notes.push(fb);

  return {
    chain: "solana",
    hash: signature,
    status: tx.meta?.err ? "failed" : "confirmed",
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
    notes,
  };
}

/**
 * Solana Token（SPL Mint）元数据需解析链上 Mint 账户，公开 RPC 的
 * getAccountInfo 不直接返回 name/symbol/decimals：明确抛不支持，
 * 不返回模拟 Token。后续可接 Token-2022 / Metaplex 元数据源再支持。
 */
export async function getToken(): Promise<never> {
  throw new ChainError("Solana Token 元数据暂不支持（公开 RPC 不直接返回 name/symbol/decimals）。", {
    code: "NOT_SUPPORTED",
    status: 400,
    chain: "solana",
    source: SOURCE,
  });
}

export async function getBlock(slot: number | string, options?: { maxAttempts?: number }): Promise<BlockInfo> {
  const fetchedAt = new Date().toISOString();
  const { result: block, url, tried } = await solRpc<SolanaBlock>("getBlock", [
    Number(slot),
    { encoding: "json", transactionDetails: "signatures", maxSupportedTransactionVersion: 0, rewards: false },
  ], options);
  if (!block) {
    throw new ChainError(`未找到该 Solana 区块（slot）：${slot}`, {
      code: "NOT_FOUND",
      status: 404,
      chain: "solana",
      source: SOURCE,
    });
  }
  const notes = ["Solana 以 slot 查询区块；height 为该区块的 blockHeight。"];
  const fb = fallbackNote(tried, url);
  if (fb) notes.push(fb);
  return {
    chain: "solana",
    height: block.blockHeight ?? Number(slot),
    hash: block.blockhash,
    timestamp: toIso(block.blockTime),
    txCount: block.transactions?.length ?? null,
    source: SOURCE,
    fetchedAt,
    extra: { parentSlot: block.parentSlot, slot: Number(slot) },
    notes,
  };
}

export const solanaAdapter: ChainAdapter = {
  chain: "solana",
  source: SOURCE,
  getAddress,
  getTx,
  getToken,
  getBlock,
};
