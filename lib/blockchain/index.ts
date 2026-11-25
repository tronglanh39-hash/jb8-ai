/**
 * 多链浏览器统一入口：getChainAdapter / queryChain。
 * 内存缓存（Map，TTL 30s，仅缓存成功结果）；超时/错误统一包装为 ChainError。
 * 只做用户主动查询；不含任何监控、提醒、监听、Webhook 逻辑。
 */
import { bscAdapter } from './bsc';
import { btcAdapter } from './btc';
import { ethAdapter } from './eth';
import { solanaAdapter } from './solana';
import { tronAdapter } from './tron';
import {
  ChainError,
  isChainId,
  isQueryType,
  type AddressInfo,
  type BlockInfo,
  type ChainAdapter,
  type ChainId,
  type QueryType,
  type TokenInfo,
  type TxInfo,
} from './types';

export type QueryResult = AddressInfo | TxInfo | TokenInfo | BlockInfo;

const ADAPTERS: Record<ChainId, ChainAdapter> = {
  btc: btcAdapter,
  eth: ethAdapter,
  tron: tronAdapter,
  bsc: bscAdapter,
  solana: solanaAdapter,
};

export function getChainAdapter(chainId: ChainId): ChainAdapter {
  const adapter = ADAPTERS[chainId];
  if (!adapter) {
    throw new ChainError(`不支持的链：${chainId}`, { code: 'INVALID_INPUT', status: 400 });
  }
  return adapter;
}

const CACHE_TTL_MS = 30_000;

interface CacheEntry {
  expiresAt: number;
  data: QueryResult;
}

const cache = new Map<string, CacheEntry>();

function cacheKey(chainId: ChainId, type: QueryType, value: string): string {
  return `${chainId}:${type}:${value.trim()}`;
}

/**
 * 统一查询入口。value 为地址 / 交易哈希 / Token 合约地址 / 区块高度。
 * 参数错误 → 400；上游未找到 → 404；上游失败/超时 → 502（ChainError 携带）。
 */
export async function queryChain(
  chainId: string,
  type: string,
  value: string,
): Promise<QueryResult> {
  if (!isChainId(chainId)) {
    throw new ChainError(`不支持的链：${chainId}`, { code: 'INVALID_INPUT', status: 400 });
  }
  if (!isQueryType(type)) {
    throw new ChainError(`不支持的查询类型：${type}`, { code: 'INVALID_INPUT', status: 400 });
  }
  const query = value.trim();
  if (!query) {
    throw new ChainError('查询内容为空。', { code: 'INVALID_INPUT', status: 400 });
  }

  const key = cacheKey(chainId, type, query);
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.data;
  if (hit) cache.delete(key);

  const adapter = getChainAdapter(chainId);
  try {
    let data: QueryResult;
    switch (type) {
      case 'address':
        data = await adapter.getAddress(query);
        break;
      case 'tx':
        data = await adapter.getTx(query);
        break;
      case 'token':
        data = await adapter.getToken(query);
        break;
      case 'block': {
        const height = Number(query);
        if (!Number.isInteger(height) || height < 0) {
          throw new ChainError(`区块高度无效：${query}`, {
            code: 'INVALID_INPUT',
            status: 400,
            chain: chainId,
          });
        }
        data = await adapter.getBlock(height);
        break;
      }
    }
    cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, data });
    return data;
  } catch (error) {
    if (error instanceof ChainError) throw error;
    throw new ChainError(
      `查询失败：${error instanceof Error ? error.message : String(error)}`,
      { code: 'UPSTREAM_ERROR', status: 502, chain: chainId, source: adapter.source },
    );
  }
}
