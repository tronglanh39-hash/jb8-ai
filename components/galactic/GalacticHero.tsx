/**
 * GALACTIC ATLAS — 首页 Hero 银河层挂载器（任务 D）。
 *
 * 把任务 A/B/C 的三层画布 + 交互控制器同挂 HeroVisual 的 relative
 * 容器内（背景层在前）：GalaxyBackground → ConstellationMap →
 * MeteorEngine → InteractionController。自身无视觉输出，只负责
 * 挂载、强度、滚动淡出与动效开关。
 *
 * 挂载约定：
 * - 三层画布 dynamic(ssr: false)（WebGL 只能在客户端挂载；HeroVisual
 *   是 Client Component，ssr:false 在此合法）。
 * - 强度：?galaxy= 参数 → 移动端封顶（窄屏 high→med，见 lib/galactic-hero）；
 *   低端自动降档由各画布内部 resolveGalaxyIntensity 再做。
 * - Logo 星环仅首页：HeroVisual 只在首页使用，本组件只在首页挂载，
 *   故显式传 logoRingEnabled=true；后台动效开关 data-logo-animation="off"
 *   时传 false（与任务 C 的约定，由本层读取布局根节点的属性）。
 * - 滚动淡出：Hero 顶缘滚出视口后，包裹三层的容器透明度随可见比例
 *   线性降到 0（直接改 style，不触发 React 重渲染）；减弱动效时不做
 *   滚动淡出（各画布只渲染静态帧，离视口后由自身 IO 停渲染）。
 * - 本组件返回 fragment：淡出容器与 InteractionController 的锚点
 *   均为 HeroVisual 外层 div 的直接子节点——交互控制器取父元素
 *   作监听容器时才能收到 Hero 内搜索框的 focusin/submit 事件。
 */
"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import InteractionController from "./InteractionController";
import {
  heroFadeOpacity,
  isLogoAnimationEnabled,
  resolveHeroIntensity,
} from "@/lib/galactic-hero";
import type { GalaxyIntensity } from "./galactic.config";

const GalaxyBackground = dynamic(() => import("./GalaxyBackground"), { ssr: false });
const ConstellationMap = dynamic(() => import("./ConstellationMap"), { ssr: false });
const MeteorEngine = dynamic(() => import("./MeteorEngine"), { ssr: false });

export default function GalacticHero() {
  const fadeRef = useRef<HTMLDivElement>(null);
  const [intensity, setIntensity] = useState<GalaxyIntensity>(() =>
    typeof window === "undefined"
      ? "med"
      : resolveHeroIntensity(window.location.search, window.innerWidth),
  );
  // 后台动效开关只在服务端渲染时定（改开关后下次加载才生效），
  // 挂载时读一次即可，不必监听。
  const [logoRingEnabled] = useState<boolean>(() =>
    typeof window === "undefined"
      ? true
      : isLogoAnimationEnabled(
          document
            .querySelector("[data-logo-animation]")
            ?.getAttribute("data-logo-animation"),
        ),
  );

  // 强度：窗口尺寸变化（旋转/改窗口大小）时重算，变了才更新
  //（强度变化会使各画布重建 WebGL 上下文，只在真的变档时触发）。
  useEffect(() => {
    const compute = () => {
      const next = resolveHeroIntensity(window.location.search, window.innerWidth);
      setIntensity((prev) => (prev === next ? prev : next));
    };
    compute();
    window.addEventListener("resize", compute);
    return () => window.removeEventListener("resize", compute);
  }, []);

  // 滚动淡出：Hero 顶缘滚出视口后银河层透明度渐降；减弱动效时不做。
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = fadeRef.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      el.style.opacity = String(heroFadeOpacity(rect.top, rect.height));
    };
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <>
      <div
        ref={fadeRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <GalaxyBackground intensity={intensity} />
        <ConstellationMap intensity={intensity} />
        <MeteorEngine intensity={intensity} />
      </div>
      <InteractionController logoRingEnabled={logoRingEnabled} />
    </>
  );
}
