import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

// Robots：允许抓取全站，禁止 /admin 与 /api。
// 注意（2026-12-02）：SITE_URL 必须直接引自 lib/seo，不得引自
// app/[locale]/layout——该布局现为根布局，引它会把 next/font 的
// 字体 CSS 拖进本路由的服务端模块图，导致 cf:build 的 esbuild
// 报 "No loader is configured for .woff2 files"。
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
