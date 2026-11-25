import type { MetadataRoute } from "next";
import { SITE_URL } from "@/app/[locale]/layout";

// Robots：允许抓取全站，禁止 /admin 与 /api。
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
