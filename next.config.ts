import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* JB8.ai：不启用 cacheComponents——API 路由需 force-dynamic 实时查询链上数据。 */
  /* 2026-12-02 lang 修复：多根布局后全局 404 用 global-not-found
    （app/global-not-found.tsx），需开此实验开关。 */
  experimental: {
    globalNotFound: true,
  },
  /* B 轮安全头（2026-11-28）：缺失的响应头在此补齐；不加 CSP——站内有
     行内脚本/样式与多家外链图片，CSP 需逐项 allowlist，另立任务再做。 */
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      // TTFB（B 轮 2026-11-28）：首页是动态渲染（无 generateStaticParams，
      // OpenNext 默认增量缓存为 dummy，revalidate=60 落不到任何持久缓存，
      // 线上实测响应头为 private/no-cache，每请求全量 SSR + 约 14 次 D1 查询）。
      // 2026-12-01（page-cache lane）：R2 增量缓存已启用（open-next.config.ts），
      // 首页 revalidate=60 现落盘 R2 缓存；本边缘缓存头保留为第二层（10 语言
      // 首页，ru 在 2026-12-01 补进——此前正则漏了第十语言 ru，/ru 首页一直
      // 是 private/no-cache）。revalidateHome 的主动失效管的是 Next 缓存，
      // 清不掉边缘缓存，这 60 秒陈旧窗口是已知取舍。
      // 只匹配单段 /:locale 首页路径，不含 /:locale/apps 等子页与 /api/*；
      // 首页 HTML 无按用户区分的服务端内容（登录态全在客户端），可匿名共享缓存。
      // 本地 next start 实测：该头确实覆盖 Next 的 private/no-cache
      //（/:locale 命中，/:locale/apps 与 /api/health 不受影响）。
      {
        source: "/:locale(zh-CN|zh-TW|en|ko|ja|ar|th|es|fr|ru)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, s-maxage=60, stale-while-revalidate=300",
          },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
