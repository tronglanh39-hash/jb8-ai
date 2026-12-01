/**
 * JB8.ai — 测试环境（staging）判定·客户端（Logo 替换轮 B 组，2026-11-30）。
 *
 * 本文件刻意不引任何服务端模块（@opennextjs/cloudflare 等），供客户端
 * 组件（TrafficBeacon、AdSlotClient、PlatformCard、后台）安全引用。
 * 服务端判定见 `lib/staging-server.ts`。
 *
 * Staging worker `jb8-ai-staging` 为只读展示：读生产 D1 做展示，绝不写
 * 生产数据。构建期 `NEXT_PUBLIC_STAGING=1` 打进浏览器 bundle，供客户端
 * 跳过上报与写操作；正式站构建不设此变量，行为零变化。
 */

/** 客户端（构建期注入）：staging 构建为 true，正式站构建为 false。 */
export const IS_STAGING_BUILD: boolean = process.env.NEXT_PUBLIC_STAGING === "1";
