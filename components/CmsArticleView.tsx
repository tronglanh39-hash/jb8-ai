"use client";

/** 文章详情浏览计数：挂载后 POST 一次 /api/cms-articles/[slug]/view。 */
import { useEffect } from "react";

export default function CmsArticleView({ slug }: { slug: string }) {
  useEffect(() => {
    fetch(`/api/cms-articles/${encodeURIComponent(slug)}/view`, { method: "POST" }).catch(() => {
      // 计数失败不影响阅读。
    });
  }, [slug]);
  return null;
}
