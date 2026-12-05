"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { initMotion } from "@/lib/jb8-motion";

/**
 * 动效挂载器（MotionInit）
 * ------------------------------------------------------------------
 * 在根布局挂载一次，驱动 lib/jb8-motion 的全部助手：
 * 滚动显现（.reveal）、数字滚动（[data-countup]）、三线描绘
 * （svg[data-line-draw]）、启动页淡出（#jb8-splash，如有）。
 * App Router 下布局不随路由重挂载，故在 pathname 变化时重扫；
 * Suspense 流式内容在挂载后才到达，故用 MutationObserver 监听
 * 新增节点（只在新增节点含动效选择器时才重扫，避免价格轮询等
 * 高频 DOM 变动触发无谓扫描）。
 */
const MOTION_SELECTORS = ".reveal, [data-countup], svg[data-line-draw]";

function subtreeHasMotion(node: Node): boolean {
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  const el = node as Element;
  if (el.matches(MOTION_SELECTORS)) return true;
  return el.querySelector(MOTION_SELECTORS) !== null;
}

export default function MotionInit() {
  const pathname = usePathname();

  useEffect(() => {
    initMotion();
    const mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of Array.from(m.addedNodes)) {
          if (subtreeHasMotion(node)) {
            initMotion();
            return;
          }
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [pathname]);

  return null;
}
