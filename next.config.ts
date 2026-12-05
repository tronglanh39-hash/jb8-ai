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
  /* 趣社区下架 D-14（2026-12-05，阶段 2）：/community、/community/*、
     /articles/fun-community-guide-2026 的 301 改向先于删路由生效。
     帖子改向目标按 D-02 分类定：13 篇 → /articles，2 篇 → /sites。
     /community/mine（我的内容）→ /account（个人中心为承接方）。
     注意顺序：具体帖子规则在前，/community/:path* 兜底在后。 */
  async redirects() {
    const L = ":locale(zh-CN|zh-TW|en|ko|ja|ar|th|es|fr|ru)";
    const toArticles = (id: string) => ({
      source: `/${L}/community/${id}`,
      destination: `/:locale/articles`,
      permanent: true,
    });
    const toSites = (id: string) => ({
      source: `/${L}/community/${id}`,
      destination: `/:locale/sites`,
      permanent: true,
    });
    return [
      // 随社区下架的 CMS 文章（已发布）：旧 URL 301 至资讯首页。
      {
        source: `/${L}/articles/fun-community-guide-2026`,
        destination: `/:locale/articles`,
        permanent: true,
      },
      // 帖子 → Web3 资讯（/articles）：8 篇（D-02 归资讯）+ 5 篇（随社区下架）。
      ...[
        "post_mwwhc7m799fwfcw9", // 助记词保管
        "post_mwwhcxlmwu737ty6", // Gas 错峰
        "post_mwwhczkwc01owwiy", // 空投踩坑
        "post_mwwhefs7xfl2qp6z", // CEX vs DEX
        "post_mwwhm0l1anmnv9u5", // 新手必读（官方）
        "post_mwwhnh41znyfxbsr", // 防骗公告（官方）
        "post_mwwhg06txffmzk4b", // 稳定币理财
        "post_mwwhhgdt34b3wbhy", // 冷钱包多签
        "post_mwwhkkyptumrs2cv", // 发帖指南（官方，随社区下架）
        "post_mwwhhj0b6nk9oqe6", // 闲置 Ledger（随社区下架）
        "post_mwwhizzidfqedqxm", // 求购 Trezor（随社区下架）
        "post_mwwhj2c1dcqinjqx", // USDT 兑换（随社区下架）
        "post_mwwhj4n3ojdocucn", // 闲置入门书（随社区下架）
      ].map(toArticles),
      // 帖子 → 趣分享（/sites）：2 篇（分享具体站点/平台福利的羊毛帖）。
      ...[
        "post_mwwheh48edoxfnrk", // Layer2 免费额度
        "post_mwwhfxiwl8p6obq1", // 新人礼包横评
      ].map(toSites),
      // 我的内容 → 个人中心。
      {
        source: `/${L}/community/mine`,
        destination: `/:locale/account`,
        permanent: true,
      },
      // 社区首页与一切剩余社区子路径 → 资讯首页。
      {
        source: `/${L}/community`,
        destination: `/:locale/articles`,
        permanent: true,
      },
      {
        source: `/${L}/community/:path*`,
        destination: `/:locale/articles`,
        permanent: true,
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
