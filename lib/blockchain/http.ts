/**
 * 区块链 Adapter 共用的 HTTP / JSON-RPC 工具。
 * 所有 fetch 必须带 signal 超时与 try/catch：超时与上游错误统一抛 ChainError，
 * 绝不返回模拟数据。仅服务端使用，不接触任何密钥以外的敏感信息。
 */
import { ChainError, type ChainId } from './types';

export interface FetchOptions {
  timeoutMs?: number;
  headers?: Record<string, string>;
  chain?: ChainId;
  source?: string;
}

function toChainError(
  error: unknown,
  context: { chain?: ChainId; source?: string; url: string },
): ChainError {
  if (error instanceof ChainError) return error;
  if (error instanceof DOMException && error.name === 'AbortError') {
    return new ChainError(`上游请求超时（${context.url}）`, {
      code: 'TIMEOUT',
      status: 502,
      chain: context.chain,
      source: context.source,
    });
  }
  return new ChainError(
    `上游请求失败：${error instanceof Error ? error.message : String(error)}`,
    { code: 'UPSTREAM_ERROR', status: 502, chain: context.chain, source: context.source },
  );
}

/** 带 8s 超时的 JSON GET/POST，HTTP 非 2xx 按状态映射为 ChainError。 */
export async function fetchJsonWithTimeout<T>(
  url: string,
  options: FetchOptions & { method?: string; body?: string } = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 8000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: options.method ?? 'GET',
      headers: { Accept: 'application/json', ...(options.headers ?? {}) },
      body: options.body,
      signal: controller.signal,
    });
    if (!res.ok) {
      const status = res.status === 404 ? 404 : res.status === 400 ? 400 : 502;
      throw new ChainError(`上游请求失败：HTTP ${res.status}（${url}）`, {
        code: res.status === 404 ? 'NOT_FOUND' : 'UPSTREAM_HTTP',
        status,
        chain: options.chain,
        source: options.source,
      });
    }
    return (await res.json()) as T;
  } catch (error) {
    throw toChainError(error, { chain: options.chain, source: options.source, url });
  } finally {
    clearTimeout(timer);
  }
}

/** 带 8s 超时的纯文本 GET（Blockstream /block-height/{height} 返回纯文本哈希）。 */
export async function fetchTextWithTimeout(url: string, options: FetchOptions = {}): Promise<string> {
  const timeoutMs = options.timeoutMs ?? 8000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'text/plain', ...(options.headers ?? {}) },
      signal: controller.signal,
    });
    if (!res.ok) {
      const status = res.status === 404 ? 404 : res.status === 400 ? 400 : 502;
      throw new ChainError(`上游请求失败：HTTP ${res.status}（${url}）`, {
        code: res.status === 404 ? 'NOT_FOUND' : 'UPSTREAM_HTTP',
        status,
        chain: options.chain,
        source: options.source,
      });
    }
    return await res.text();
  } catch (error) {
    throw toChainError(error, { chain: options.chain, source: options.source, url });
  } finally {
    clearTimeout(timer);
  }
}

interface RpcResponse<T> {
  jsonrpc: string;
  id: number;
  result?: T;
  error?: { code: number; message: string };
}

/**
 * JSON-RPC POST（Solana / EVM 公开节点共用）。
 * result 为 null 表示对象不存在（如交易未找到），由调用方转为 404。
 */
export async function rpcPost<T>(
  url: string,
  method: string,
  params: unknown[],
  options: FetchOptions = {},
): Promise<T | null> {
  const timeoutMs = options.timeoutMs ?? 8000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new ChainError(`RPC 请求失败：HTTP ${res.status}（${url} ${method}）`, {
        code: 'UPSTREAM_HTTP',
        status: 502,
        chain: options.chain,
        source: options.source,
      });
    }
    const json = (await res.json()) as RpcResponse<T>;
    if (json.error) {
      throw new ChainError(`RPC 返回错误：${json.error.message}（${method}，code ${json.error.code}）`, {
        code: 'RPC_ERROR',
        status: 502,
        chain: options.chain,
        source: options.source,
      });
    }
    return json.result ?? null;
  } catch (error) {
    throw toChainError(error, { chain: options.chain, source: options.source, url });
  } finally {
    clearTimeout(timer);
  }
}

/** 最小单位整数 → 人类可读十进制字符串（BigInt 运算，避免浮点误差）。 */
export function formatUnits(raw: string | number | bigint, decimals: number): string {
  const value = BigInt(raw);
  const divisor = BigInt(10) ** BigInt(decimals);
  const intPart = value / divisor;
  const fracPart = value % divisor;
  if (fracPart === BigInt(0)) return intPart.toString();
  const frac = fracPart.toString().padStart(decimals, '0').replace(/0+$/, '');
  return `${intPart.toString()}.${frac}`;
}

/** Unix 秒时间戳 → ISO 字符串；缺失为 null。 */
export function toIso(unixSeconds: number | null | undefined): string | null {
  if (unixSeconds === null || unixSeconds === undefined) return null;
  return new Date(unixSeconds * 1000).toISOString();
}

/** Unix 毫秒时间戳 → ISO 字符串；缺失为 null。 */
export function toIsoMs(unixMs: number | null | undefined): string | null {
  if (unixMs === null || unixMs === undefined) return null;
  return new Date(unixMs).toISOString();
}

/** 0x hex → number；非法返回 null。 */
export function hexToNumber(hex: string | null | undefined): number | null {
  if (!hex) return null;
  const n = Number.parseInt(hex, 16);
  return Number.isNaN(n) ? null : n;
}
