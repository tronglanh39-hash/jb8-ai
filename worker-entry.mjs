/**
 * JB8.ai — Cloudflare Worker 入口包装（scheduled 触发器用）。
 *
 * opennextjs-cloudflare 生成的 `.open-next/worker.js` 没有 `scheduled`
 * 处理器，且每次构建都会被适配器模板（node_modules/@opennextjs/cloudflare/
 * dist/cli/templates/worker.js）覆盖；适配器配置也无 scheduled 挂钩。
 * 故 wrangler.toml 的 `main` 指到本文件：本文件 re-export 生成 worker 的
 * fetch 与三个 DO 类，并加 `scheduled` 处理器（originality-scan 每 30 分钟
 * 一轮 + cex-reserves 每日 02:00 UTC 一轮，按 cron 表达式分流，直接调
 * lib/worker-scheduled.ts 的函数，不走 HTTP、不拼 Bearer）。生成 worker 的
 * 改动（模板升级）会自动带入；本文件只依赖其默认导出形状（`{ fetch }`）
 * 与三个具名 DO 导出。
 */
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";
import worker from "./.open-next/worker.js";
import { handleScheduled } from "./lib/worker-scheduled.ts";

const workerEntry = {
  ...worker,
  async scheduled(event, env) {
    // scheduled 事件无 Request 上下文；直接调函数，env.DB 即 D1 绑定。
    await handleScheduled(env, event?.cron);
  },
};

export default workerEntry;
