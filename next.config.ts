import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* JB8.ai：不启用 cacheComponents——API 路由需 force-dynamic 实时查询链上数据。 */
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
