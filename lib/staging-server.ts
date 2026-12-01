/**
 * JB8.ai — 测试环境（staging）判定·服务端（Logo 替换轮 B 组，2026-11-30）。
 *
 * 仅服务端路由引用（本文件引 getCloudflareContext，绝不在客户端组件里引）。
 * 运行期 wrangler `[vars] STAGING="1"`（仅 wrangler.staging.toml）：
 * staging worker 为 true，其余为 false。服务端路由据此在写库前短路，
 * 即使客户端漏发，staging 也写不进生产 D1。
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";

/** 服务端（运行期变量）：staging worker 为 true，其余为 false。 */
export function isStagingServer(): boolean {
  try {
    const env = getCloudflareContext().env as unknown as Record<string, unknown>;
    if (env.STAGING === "1" || env.STAGING === 1 || env.STAGING === true) return true;
  } catch {
    // 非 Workers 环境（本地构建 / 单元测试）时 getCloudflareContext 抛错。
  }
  return process.env.STAGING === "1" || process.env.NEXT_PUBLIC_STAGING === "1";
}
