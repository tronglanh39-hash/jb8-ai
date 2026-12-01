"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";

// 首页 hero 动态层：鼠标跟随紫色辉光 + 入场淡入上浮；只用紫色 token。
// 覆盖层 pointer-events 一律不挡点击/输入；尊重 prefers-reduced-motion
//（无跟随辉光、无入场过渡）。
export default function HeroVisual({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // 入场动画经 rAF 触发，避免 effect 内同步 setState（react-hooks/set-state-in-effect）。
    const raf = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  function onMove(e: MouseEvent<HTMLDivElement>) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--hx", `${e.clientX - r.left}px`);
    el.style.setProperty("--hy", `${e.clientY - r.top}px`);
  }

  return (
    <div
      ref={ref}
      onMouseMove={onMove}
      className="relative"
      style={{
        background:
          "radial-gradient(520px circle at var(--hx, 50%) var(--hy, 0px), rgb(124 92 255 / 0.13), transparent 65%)",
      }}
    >
      <div
        className={`motion-safe:transition-all motion-safe:duration-500 motion-safe:ease-out ${
          mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
        }`}
      >
        {children}
      </div>
    </div>
  );
}
