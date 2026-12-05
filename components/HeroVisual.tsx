"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import GalacticHero from "@/components/galactic/GalacticHero";

// 首页 hero 动态层：鼠标跟随紫色辉光 + 入场淡入上浮；只用紫色 token。
// 覆盖层 pointer-events 一律不挡点击/输入；尊重 prefers-reduced-motion
//（无跟随辉光、无入场过渡）。
// GALACTIC ATLAS（任务 D）：银河三层画布 + 交互控制器挂在本容器内首位
//（GalacticHero，背景层在前）；内容区加 relative，使文字画在星空画布
// 之上（星点只在文字间隙与背景处可见，不压字形）。
// 动效接入（2026-12-05，effects-integration）：环境层 .hero-ambient
//（两层辉光漂移 + 6 颗微粒，见 app/globals.css 动效层）与背景视频
// hero-bg-loop.mp4 叠在银河画布之下、内容之下；视频 opacity 0.5。
// 减弱动效或省流量（Save-Data）时不渲染视频，只留 CSS 环境层
//（CSS 亦有兜底：prefers-reduced-motion / [data-motion="off"] 时隐藏）。
const HERO_PARTICLES: Array<{
  left: string;
  top: string;
  pd: string;
  pdelay: string;
}> = [
  { left: "12%", top: "30%", pd: "18s", pdelay: "0s" },
  { left: "28%", top: "65%", pd: "22s", pdelay: "3s" },
  { left: "45%", top: "20%", pd: "26s", pdelay: "7s" },
  { left: "62%", top: "70%", pd: "20s", pdelay: "11s" },
  { left: "78%", top: "35%", pd: "24s", pdelay: "15s" },
  { left: "88%", top: "60%", pd: "19s", pdelay: "19s" },
];

export default function HeroVisual({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [videoOn, setVideoOn] = useState(true);

  useEffect(() => {
    // 入场动画经 rAF 触发，避免 effect 内同步 setState（react-hooks/set-state-in-effect）。
    const raf = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    // 经 rAF 推迟一帧再决定是否关视频（与本文件 mounted 模式一致），
    // 避免 effect 内同步 setState 触发级联渲染。
    const raf = requestAnimationFrame(() => {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const saveData =
        (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
          ?.saveData === true;
      if (reduced || saveData) setVideoOn(false);
    });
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
      <div className="hero-ambient" aria-hidden="true">
        {HERO_PARTICLES.map((p, i) => (
          <span
            key={i}
            className="hero-particle"
            style={
              {
                left: p.left,
                top: p.top,
                "--pd": p.pd,
                "--pdelay": p.pdelay,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
      {videoOn ? (
        <video
          className="hero-bg-video"
          src="/effects/hero-bg-loop.mp4"
          autoPlay
          muted
          loop
          playsInline
          aria-hidden="true"
        />
      ) : null}
      <GalacticHero />
      <div
        className={`relative motion-safe:transition-all motion-safe:duration-500 motion-safe:ease-out ${
          mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
        }`}
      >
        {children}
      </div>
    </div>
  );
}
