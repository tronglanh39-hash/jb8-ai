/**
 * 行情全局兜底快照（2026-12-05 全局兜底跟进，残留缺口 ①）。
 *
 * 背景：A–E 统一修复后，好相位两路同价、坏相位浏览器页能保住旧价，但
 * 首页/API 在坏相位仍会全空——它只靠每 colo 边缘缓存（300 秒）+ 每
 * isolate 内存，而浏览器页靠 R2 持久的 unstable_cache（全局）。本模块
 * 把上次好快照（统一清单 23 币）写进已绑定的 R2 缓存桶，供任意
 * isolate/colo 在上游失败时读回旧价 + stale 标记，不再全空。
 *
 * 存储：NEXT_INC_CACHE_R2_BUCKET（jb8-ai-opennext-cache；staging 为
 * jb8-ai-staging-opennext-cache，见 wrangler.toml / wrangler.staging.toml）。
 * 键 `jb8-app/market-snapshot/latest.json` 与 OpenNext 增量缓存键不冲突
 * （其键前缀为 `incremental-cache/`，见
 * node_modules/@opennextjs/cloudflare/dist/api/overrides/incremental-cache/
 * r2-incremental-cache.js 的 PREFIX_ENV_NAME 默认值）。
 *
 * 语义：纯 best-effort（与 lib/edge-cache.ts 同口径）——无桶、读写失败、
 * 形状非法一律回落，不抛错、不阻塞调用方；vitest / next dev 下
 * getCloudflareContext 抛错，守卫直接回落。
 * 写只发生在统一快照新鲜组装时（lib/market.ts），不在边缘/内存命中
 * 路径写，避免每请求一写；读只发生在失败路径。
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { MarketSnapshot } from "./market";

/** 全局兜底快照在 R2 缓存桶内的键（OpenNext 增量缓存键前缀之外）。 */
export const GLOBAL_MARKET_SNAPSHOT_R2_KEY = "jb8-app/market-snapshot/latest.json";

/**
 * R2 桶最小接口（只用 put/get；与 lib/uploads.ts 的 R2BucketLike 同口径，
 * 此处单独立一份，避免把 uploads 模块拉进行情热路径的 import 图）。
 */
export interface MarketSnapshotBucket {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | string,
    options?: { httpMetadata?: { contentType?: string; cacheControl?: string } },
  ): Promise<unknown>;
  get(key: string): Promise<{
    arrayBuffer(): Promise<ArrayBuffer>;
    text(): Promise<string>;
  } | null>;
}

/** 测试注入：覆盖 R2 桶（vitest 用内存桶）；生产调用不传。 */
let bucketOverride: MarketSnapshotBucket | null | undefined;

export function __setMarketSnapshotBucketForTest(
  bucket: MarketSnapshotBucket | null | undefined,
): void {
  bucketOverride = bucket;
}

/** 读 R2 缓存桶绑定：无绑定/非 Workers 运行时返回 null。 */
export function getMarketSnapshotBucket(): MarketSnapshotBucket | null {
  if (bucketOverride !== undefined) return bucketOverride;
  try {
    const ctx = getCloudflareContext();
    const bucket = (ctx.env as unknown as { NEXT_INC_CACHE_R2_BUCKET?: MarketSnapshotBucket })
      .NEXT_INC_CACHE_R2_BUCKET;
    return bucket ?? null;
  } catch {
    return null;
  }
}

/** 快照是否至少一币有价（写/读两端共用同一判定，空快照永不进全局键）。 */
function snapshotHasPrice(payload: MarketSnapshot): boolean {
  return Array.isArray(payload.items) && payload.items.some((c) => c.price !== null);
}

/** 校验 R2 读回的形状：是快照对象、items 为数组、updatedAt 可解析；非法回 null。 */
function parseGlobalSnapshot(value: unknown): MarketSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (!Array.isArray(v.items)) return null;
  if (typeof v.updatedAt !== "string" || Number.isNaN(Date.parse(v.updatedAt))) return null;
  if (typeof v.source !== "string") return null;
  if (typeof v.refreshSeconds !== "number") return null;
  for (const item of v.items as unknown[]) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const c = item as Record<string, unknown>;
    if (typeof c.id !== "string") return null;
    if (!(typeof c.price === "number" || c.price === null)) return null;
  }
  return value as MarketSnapshot;
}

/**
 * 写全局兜底快照（好快照新鲜组装时由 lib/market.ts 调用）：
 * 空快照不写；写失败静默（调用方已持有实时值，不受影响）；永不抛错。
 */
export async function writeGlobalMarketSnapshot(payload: MarketSnapshot): Promise<void> {
  if (!snapshotHasPrice(payload)) return;
  const bucket = getMarketSnapshotBucket();
  if (!bucket) return;
  try {
    await bucket.put(GLOBAL_MARKET_SNAPSHOT_R2_KEY, JSON.stringify(payload), {
      httpMetadata: { contentType: "application/json", cacheControl: "public, max-age=300" },
    });
  } catch {
    // 写失败不影响本次返回；下次新鲜组装时再写。
  }
}

/** 读全局兜底快照：未命中/形状非法/异常一律返回 null。 */
export async function readGlobalMarketSnapshot(): Promise<MarketSnapshot | null> {
  const bucket = getMarketSnapshotBucket();
  if (!bucket) return null;
  try {
    const obj = await bucket.get(GLOBAL_MARKET_SNAPSHOT_R2_KEY);
    if (!obj) return null;
    const text = await obj.text();
    return parseGlobalSnapshot(JSON.parse(text));
  } catch {
    return null;
  }
}
