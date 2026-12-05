/**
 * GALACTIC ATLAS — 交互控制器（任务 C）。
 *
 * 无视觉输出的控制器组件：监听 DOM 事件、换算坐标、向事件总线派发
 * 交互特效（MeteorEngine 收）。自身不渲染任何画布、不改任何共享
 * 组件、不拦截任何默认行为——搜索提交、Logo 跳转、滚动、触摸一律
 * 照常走，本控制器只“听”、不“拦”。
 *
 * 三组交互（用户规范 + CTO 裁定）：
 * - 点 Logo → 星环扩散（M9：仅首页生效；非首页不监听。Logo 在页眉、
 *   本控制器在 Hero 内，跨容器取 Logo 元素：header a[aria-label="JB8.ai"]。
 *   轻触判定沿用太阳系“位移 >6px 判为拖拽”阈值：拖拽滑动不触发，
 *   只响应轻触。点按后 Logo 自身的 lightUp 与 Link 跳转照常发生）。
 * - 聚焦搜索框 → 星点聚拢（M16：只限 Hero 内的 SearchBox 实例——
 *   本控制器只监听自身所在容器的 focusin/focusout，且只认
 *   #jb8-search 输入框；共享 SearchBox 组件本身一个字不改。
 *   聚拢目标取输入框实测中心坐标，由 DOM rect 换算，非写死坐标）。
 * - 提交搜索 → 能量扩散（监听容器内 form[role="search"] 的 submit；
 *   只派发特效，绝不 preventDefault——搜索照常跳转结果页。
 *   提交同时附带一颗交互流星，由 MeteorEngine 的 burst 处理里
 *   在冷却允许时发射）。
 *
 * 挂载约定（任务 D 接线）：挂在 HeroVisual 的 relative 容器内，
 * 与三层 galactic 画布同级；容器取自身父元素（或 containerRef 显式传入）。
 * 强度参数仅作透传（与各层同档），本控制器不直接用强度。
 */
"use client";

import { useEffect, useRef, type RefObject } from "react";
import {
  dispatchGalacticEffect,
  isHomePath,
  isTapDisplacement,
} from "@/lib/galactic-interactions";
import type { GalaxyIntensity } from "./galactic.config";

interface InteractionControllerProps {
  /** galactic 容器（HeroVisual 内相对定位祖先）；不传则取自身父元素。 */
  containerRef?: RefObject<HTMLElement | null>;
  /** 是否启用 Logo 星环；不传按 pathname 自动判断是否为首页
   *（harness 页不是首页，须传 true 强制启用才可实拍）。 */
  logoRingEnabled?: boolean;
  /** 强度（仅透传，不直接影响本控制器）。 */
  intensity?: GalaxyIntensity;
}

/** 页眉 Logo 链接选择器（Header.tsx: <Link aria-label="JB8.ai"><Logo/></Link>）。 */
const LOGO_LINK_SELECTOR = 'header a[aria-label="JB8.ai"]';
/** 搜索框输入 id（SearchBox.tsx: <input id="jb8-search">）。 */
const SEARCH_INPUT_ID = "jb8-search";

export default function InteractionController({
  containerRef,
  logoRingEnabled,
  intensity: _intensity,
}: InteractionControllerProps) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  void _intensity;

  useEffect(() => {
    const container = containerRef?.current ?? anchorRef.current?.parentElement ?? null;
    if (!container) return;

    /* ---------- 坐标：DOM rect → 相对容器的归一化坐标 ---------- */
    const toNormalized = (el: Element): { nx: number; ny: number } | null => {
      const c = container.getBoundingClientRect();
      if (c.width === 0 || c.height === 0) return null;
      const r = el.getBoundingClientRect();
      return {
        nx: (r.left + r.width / 2 - c.left) / c.width,
        ny: (r.top + r.height / 2 - c.top) / c.height,
      };
    };

    /* ---------- 点 Logo → 星环扩散 + 交互流星（仅首页） ---------- */
    const enableLogoRing =
      logoRingEnabled ?? isHomePath(window.location.pathname);
    let logoCleanup: (() => void) | null = null;
    if (enableLogoRing) {
      // querySelector 返回 Element（其事件映射无 pointerdown/pointerup
      // 重载），转 HTMLElement 后才有完整的指针事件类型。
      const logoLink = document.querySelector(LOGO_LINK_SELECTOR) as HTMLElement | null;
      if (logoLink) {
        let downAt: { x: number; y: number } | null = null;
        const onPointerDown = (e: PointerEvent) => {
          downAt = { x: e.clientX, y: e.clientY };
        };
        const onPointerUp = (e: PointerEvent) => {
          if (!downAt) return;
          const dx = e.clientX - downAt.x;
          const dy = e.clientY - downAt.y;
          downAt = null;
          // 拖拽滑动（位移 >6px）不触发；只响应轻触（太阳系同款阈值）。
          if (!isTapDisplacement(dx, dy)) return;
          const pos = toNormalized(logoLink);
          if (!pos) return;
          // 星环每点必有反馈（MeteorEngine 侧单环复用、重触发即重启，
          // 不受手动冷却限制）；交互流星由引擎侧按 10 秒冷却门控。
          dispatchGalacticEffect({
            kind: "ring",
            nx: pos.nx,
            ny: pos.ny,
            colorKey: "gold",
            source: "logo",
          });
          dispatchGalacticEffect({
            kind: "meteor",
            meteorKind: "interaction",
            nx: pos.nx,
            ny: pos.ny,
            source: "logo",
          });
        };
        logoLink.addEventListener("pointerdown", onPointerDown);
        logoLink.addEventListener("pointerup", onPointerUp);
        logoCleanup = () => {
          logoLink.removeEventListener("pointerdown", onPointerDown);
          logoLink.removeEventListener("pointerup", onPointerUp);
        };
      }
    }

    /* ---------- 搜索框聚焦 → 星点聚拢 / 失焦 → 散开（只限本容器内的实例） ---------- */
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.id !== SEARCH_INPUT_ID) return;
      const pos = toNormalized(target);
      if (!pos) return;
      dispatchGalacticEffect({
        kind: "gather",
        nx: pos.nx,
        ny: pos.ny,
        colorKey: "starIce",
        source: "search-focus",
      });
    };
    const onFocusOut = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || target.id !== SEARCH_INPUT_ID) return;
      // 焦点仍在同一搜索表单内（切到链选择器/按钮）不散开。
      const next = e.relatedTarget as HTMLElement | null;
      if (next) {
        const form = target.closest('form[role="search"]');
        if (form && form.contains(next)) return;
      }
      dispatchGalacticEffect({
        kind: "disperse",
        nx: 0.5,
        ny: 0.3,
        source: "search-focus",
      });
    };

    /* ---------- 搜索提交 → 能量扩散（绝不拦截提交，搜索照常跳转） ---------- */
    const onSubmit = (e: Event) => {
      const form = e.target as HTMLElement | null;
      if (!form || form.tagName !== "FORM") return;
      const input = form.querySelector(`#${SEARCH_INPUT_ID}`);
      if (!input) return;
      const pos = toNormalized(input);
      if (!pos) return;
      dispatchGalacticEffect({
        kind: "burst",
        nx: pos.nx,
        ny: pos.ny,
        colorKey: "starIce",
        source: "search-submit",
      });
      // 不 preventDefault：搜索照常跳转结果页；扩散只是视觉反馈。
    };

    container.addEventListener("focusin", onFocusIn);
    container.addEventListener("focusout", onFocusOut);
    container.addEventListener("submit", onSubmit);

    return () => {
      if (logoCleanup) logoCleanup();
      container.removeEventListener("focusin", onFocusIn);
      container.removeEventListener("focusout", onFocusOut);
      container.removeEventListener("submit", onSubmit);
    };
  }, [containerRef, logoRingEnabled]);

  // 锚点：无视觉输出（display: contents，不占位、不拦截事件）；
  // 容器取其父元素（HeroVisual 的 relative 容器）。
  return <span ref={anchorRef} aria-hidden="true" style={{ display: "contents" }} />;
}
