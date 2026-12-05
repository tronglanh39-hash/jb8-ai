// OpenNext for Cloudflare — JB8.ai
// 页面缓存（2026-12-01，page-cache lane）：
// - R2 增量缓存：让 `revalidate = 60` 的页面（首页、平台详情等）真正落盘缓存，
//   而不是每次请求全量重渲染。桶绑定见 wrangler.toml（NEXT_INC_CACHE_R2_BUCKET）。
// - DO 队列：过期命中时后台重验证，用户请求不阻塞。只开 R2 不开队列会在首次
//   过期命中时抛错（dummy 队列的 send() 会 throw），故必须配队列；memory /
//   直接队列是内联 HEAD 自取、会阻塞用户请求最长 10 秒，不适合本项目。
// - D1 标签缓存：revalidatePath / revalidateTag 走 D1 的 revalidations 表
//   （迁移 069），后台改动保存后下一请求即见新内容（“改完立即生效”）；
//   只用 dummy 标签缓存会让 revalidatePath 失效、改动最迟 60 秒才可见。
// Worker 模板已无条件导出 DOQueueHandler，无需改代码；DO 迁移见 wrangler.toml。
import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import doQueue from "@opennextjs/cloudflare/overrides/queue/do-queue";
import d1NextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/d1-next-tag-cache";

export default defineCloudflareConfig({
  incrementalCache: r2IncrementalCache,
  queue: doQueue,
  tagCache: d1NextTagCache,
});
