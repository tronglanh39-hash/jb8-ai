// OpenNext for Cloudflare — JB8.ai
// 默认配置（不启用 R2 增量缓存，避免部署前必须先建桶；
// 如需 R2 缓存，按 https://opennext.js.org/cloudflare/caching 再启用）。
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig();
