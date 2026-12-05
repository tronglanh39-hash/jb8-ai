/**
 * 跨 isolate 边缘缓存（Cloudflare Workers Cache API，caches.default）。
 *
 * 背景（2026-12-02 后端审计 P1）：行情快照（lib/market.ts）、多源报价
 * （lib/chains/price.ts）、链配置（lib/chains/config.ts）只用单 isolate
 * 内存 Map 缓存，冷 isolate 每次必直连上游（CoinGecko 10 秒竞速）；
 * /api/market 的 s-maxage 头不会让 Worker 响应落边缘缓存。caches.default
 * 是同机房各 isolate 共享的边缘缓存，命中即省一次上游往返。
 *
 * 语义：纯 best-effort——读不到/写失败一律回落，不抛错、不阻塞调用方。
 * 仅在 Workers 运行时生效：vitest / next dev（Node）下 `caches` 未定义，
 * 守卫直接回落到内存缓存/实时取数，测试行为不变。
 * 键是伪造的内部 URL（Cache API 只认 Request/URL）；value 须可 JSON 序列化。
 */

/** 内部缓存命名空间（非真实域名，只作 Cache API 的键）。 */
const CACHE_SCOPE = "https://jb8-edge-cache.internal/";

function cacheKey(key: string): string {
  return `${CACHE_SCOPE}${encodeURIComponent(key)}`;
}

function edgeCache(): Cache | null {
  try {
    if (typeof caches === "undefined") return null;
    // caches.default 是 Cloudflare Workers 对 CacheStorage 的扩展，
    // DOM lib 的类型里没有，用 unknown 中转（Workers 运行时一定存在）。
    const storage = caches as unknown as { default?: Cache };
    return storage.default ?? null;
  } catch {
    return null;
  }
}

/** 读边缘缓存：命中返回解析后的 JSON，未命中/异常返回 null。 */
export async function edgeCacheGet<T>(key: string): Promise<T | null> {
  const cache = edgeCache();
  if (!cache) return null;
  try {
    const res = await cache.match(cacheKey(key));
    if (!res) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** 写边缘缓存：失败静默（调用方已持有实时值，不受影响）。 */
export async function edgeCachePut(
  key: string,
  value: unknown,
  maxAgeSeconds: number,
): Promise<void> {
  const cache = edgeCache();
  if (!cache) return;
  try {
    await cache.put(
      cacheKey(key),
      new Response(JSON.stringify(value), {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": `public, max-age=${Math.max(1, Math.floor(maxAgeSeconds))}`,
        },
      }),
    );
  } catch {
    // 边缘缓存写失败不影响本次返回。
  }
}
