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
  /**
   * 故障转移尝试上限（默认全部候选节点）。首页批量取数时传 1：
   * Workers 单次调用子请求上限 50，21 链高度 + 6 区块 + 报价批量取
   * 冷启动约 86+ 次会撞上限（2026-11-30 生产实拍“最新区块”整栏失败
   * + 全链价格暂无）；首页只取首选节点，单链失败显示“暂无”，
   * 由重试/下次渲染恢复。用户主动查询不传，保持全部节点故障转移。
   */
  maxAttempts?: number;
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

/** 最小单位整数 → 人类可读十进制字符串（BigInt 运算，避免浮点误差）。 */export function formatUnits(raw: string | number | bigint, decimals: number): string {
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

export interface FallbackAttempt {
  url: string;
  error: string;
}

/**
 * 404/400 是确定性错误（对象不存在 / 输入非法），换节点重试只会得到同样
 * 结果，故立即抛，不再试下一个节点（B 轮 2026-11-28：BTC Esplora base 扩为
 * 三源后，不加此判断会导致“主源 404 → 备用源返回空对象被当成成功”的误判；
 * 与适配器层“404/400 不触发 Blockchair / blockchain.info 回退”同一规则）。
 */
function isDeterministicError(error: unknown): boolean {
  return error instanceof ChainError && (error.status === 404 || error.status === 400);
}

/**
 * JSON-RPC 多节点逐个尝试：按 urls 顺序，每个节点用同一 timeoutMs；
 * 失败记一条 console.warn 并换下一个；全部失败时抛最后一次的 ChainError，
 * 并在消息里列出已尝试的节点数（不含任何密钥）。
 */
export async function rpcPostFallback<T>(
  urls: string[],
  method: string,
  params: unknown[],
  options: FetchOptions = {},
): Promise<{ result: T | null; url: string; tried: number }> {
  const limit = Math.max(1, Math.min(urls.length, options.maxAttempts ?? urls.length));
  let lastError: unknown = null;
  for (let i = 0; i < limit; i++) {
    const url = urls[i];
    try {
      const result = await rpcPost<T>(url, method, params, options);
      return { result, url, tried: i + 1 };
    } catch (error) {
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      console.warn(`[jb8 chains] RPC ${url} ${method} 失败（第 ${i + 1}/${limit} 个节点）：${msg}；尝试下一个节点。`);
    }
  }
  if (lastError instanceof ChainError) {
    throw new ChainError(`${lastError.message}（已尝试 ${limit} 个节点，均失败）`, {
      code: lastError.code,
      status: lastError.status,
      chain: options.chain,
      source: options.source,
    });
  }
  throw new ChainError(`上游请求失败，已尝试 ${limit} 个节点，均失败。`, {
    code: "UPSTREAM_ERROR",
    status: 502,
    chain: options.chain,
    source: options.source,
  });
}

/**
 * REST JSON 多 base 逐个尝试（BTC Blockstream / TRON TronGrid 等）：
 * path 以 "/" 开头，依次拼到每个 base 后请求；成功返回数据与命中的 base。
 * 404/400 立即抛（见 isDeterministicError），不换下一个 base。
 */
export async function fetchJsonFallback<T>(
  baseUrls: string[],
  path: string,
  options: FetchOptions = {},
): Promise<{ data: T; base: string; tried: number }> {
  const limit = Math.max(1, Math.min(baseUrls.length, options.maxAttempts ?? baseUrls.length));
  let lastError: unknown = null;
  for (let i = 0; i < limit; i++) {
    const base = baseUrls[i].replace(/\/$/, "");
    try {
      const data = await fetchJsonWithTimeout<T>(`${base}${path}`, options);
      return { data, base, tried: i + 1 };
    } catch (error) {
      if (isDeterministicError(error)) throw error;
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      console.warn(`[jb8 chains] REST ${base}${path} 失败（第 ${i + 1}/${limit} 个节点）：${msg}；尝试下一个节点。`);
    }
  }
  if (lastError instanceof ChainError) {
    throw new ChainError(`${lastError.message}（已尝试 ${limit} 个节点，均失败）`, {
      code: lastError.code,
      status: lastError.status,
      chain: options.chain,
      source: options.source,
    });
  }
  throw new ChainError(`上游请求失败，已尝试 ${limit} 个节点，均失败。`, {
    code: "UPSTREAM_ERROR",
    status: 502,
    chain: options.chain,
    source: options.source,
  });
}

/** 纯文本多 base 逐个尝试（Blockstream /block-height/{height} 返回纯文本哈希）。
 * 404/400 立即抛（见 isDeterministicError），不换下一个 base。 */
export async function fetchTextFallback(
  baseUrls: string[],
  path: string,
  options: FetchOptions = {},
): Promise<{ text: string; base: string; tried: number }> {
  const limit = Math.max(1, Math.min(baseUrls.length, options.maxAttempts ?? baseUrls.length));
  let lastError: unknown = null;
  for (let i = 0; i < limit; i++) {
    const base = baseUrls[i].replace(/\/$/, "");
    try {
      const text = await fetchTextWithTimeout(`${base}${path}`, options);
      return { text, base, tried: i + 1 };
    } catch (error) {
      if (isDeterministicError(error)) throw error;
      lastError = error;
      const msg = error instanceof Error ? error.message : String(error);
      console.warn(`[jb8 chains] REST ${base}${path} 失败（第 ${i + 1}/${limit} 个节点）：${msg}；尝试下一个节点。`);
    }
  }
  if (lastError instanceof ChainError) {
    throw new ChainError(`${lastError.message}（已尝试 ${limit} 个节点，均失败）`, {
      code: lastError.code,
      status: lastError.status,
      chain: options.chain,
      source: options.source,
    });
  }
  throw new ChainError(`上游请求失败，已尝试 ${limit} 个节点，均失败。`, {
    code: "UPSTREAM_ERROR",
    status: 502,
    chain: options.chain,
    source: options.source,
  });
}
