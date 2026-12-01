"use client";

/** 记住上次看的品牌（详情页挂载时写 localStorage；排行榜用它高亮上次看过的行）。 */
import { useEffect } from "react";

export default function EvalMemoryWriter({ slug }: { slug: string }) {
  useEffect(() => {
    try {
      window.localStorage.setItem("jb8-eval-last-brand", slug);
    } catch {
      // 存储不可用时不阻塞页面。
    }
  }, [slug]);
  return null;
}
