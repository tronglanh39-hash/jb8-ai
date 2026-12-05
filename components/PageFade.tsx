"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * 路由淡入包装（PageFade.tsx）
 * ------------------------------------------------------------------
 * App Router 下的页面切换淡入：挂载后 300ms ease-out 淡入，只做淡入、
 * 不做位移（位移会让长页看起来在跳）。复用 HeroVisual 的 rAF 挂载模式，
 * 避免 effect 内同步 setState。
 * 用法：包在根布局的 {children} 外——
 *   <PageFade>{children}</PageFade>
 * 减弱动效时直接呈现（.page-fade 的 transition 在
 * prefers-reduced-motion 下被 jb8-motion.css 置空）。
 */
export default function PageFade({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className={`page-fade${mounted ? " page-faded" : ""}`}>
      {children}
    </div>
  );
}
