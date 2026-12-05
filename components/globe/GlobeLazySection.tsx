/**
 * 地球仪首页懒挂载（接线 lane，R2：与太阳系一致的视口懒挂载）。
 *
 * GlobeSection（含 three.js 的 GlobeStage）只在进入视口后才 dynamic 加载，
 * 不进首屏包；进入视口前只渲染与太阳系同款的 loading 骨架。
 * 数据由服务端 GlobeHomeMount 取好后经 props 下发，本组件不读 D1。
 */
"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { GlobeSectionProps } from "./GlobeSection";

const GlobeSection = dynamic(() => import("./GlobeSection"), {
  ssr: false,
  loading: () => (
    <div
      aria-hidden="true"
      className="h-[340px] animate-pulse rounded-2xl border border-white/10 bg-white/[0.03] sm:h-[420px] lg:h-[600px]"
    />
  ),
});

export default function GlobeLazySection(props: GlobeSectionProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  // 水合门控（React #418 修复，2026-12-05）：初始值固定 false，服务端
  // 与客户端首帧同为占位 div；useEffect 内 IntersectionObserver 在水合
  // 后按视口翻转。此前初始值渲染期读 IntersectionObserver，服务端无
  // 该 API 得 true、浏览器得 false，两端首帧 DOM 完全不同。
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className="cv-below-fold">
      {inView ? (
        <>
          <GlobeSection {...props} />
          <p className="mt-4 text-center text-[11px] text-white/35">
            Textures: Solar System Scope (solarsystemscope.com), CC BY 4.0.
          </p>
        </>
      ) : (
        <div
          aria-hidden="true"
          className="mt-12 h-[340px] animate-pulse rounded-2xl border border-white/10 bg-white/[0.03] sm:h-[420px] lg:h-[600px]"
        />
      )}
    </div>
  );
}
