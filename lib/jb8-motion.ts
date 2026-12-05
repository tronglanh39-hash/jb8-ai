/**
 * JB8.ai 站内动效 JS 助手（lib/jb8-motion.ts）
 * ------------------------------------------------------------------
 * 移植自备件库 effects/jb8-motion.js（AI 创作团队，2026-12-03），
 * 与 app/globals.css 末尾的动效层配套使用。零依赖。
 * 包含：滚动显现 observer、数字滚动、三线描绘触发、启动页淡出、
 * 减弱动效守卫。
 * 用法：客户端组件（components/MotionInit.tsx）在挂载与路由变化时
 * 调用 initMotion()；或按需取单个函数。
 * 减弱动效（prefers-reduced-motion: reduce）时全部直接呈现终态。
 * 移植说明：去掉原文件的 window.jb8Motion 全局挂载与 DOMContentLoaded
 * 自启动（Next.js 下由 MotionInit 统一调度）；用 WeakSet 防重复监听
 * 同一元素（路由切换 + Suspense 流式内容会多次触发重扫）。
 */

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** easeOutExpo：数字滚动用，起步快、收尾极慢。 */
export function easeOutExpo(x: number): number {
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

const observedReveal = new WeakSet<Element>();
const observedCountUp = new WeakSet<Element>();
const observedLineDraw = new WeakSet<Element>();
let splashStarted = false;

function formatCountUp(value: number, decimals: number): string {
  return decimals > 0
    ? value.toFixed(decimals)
    : Math.round(value).toLocaleString("en-US");
}

/**
 * 滚动显现：给 .reveal 元素加 .reveal-visible。
 * rootMargin 下方留 8%，一次触发后解绑。减弱动效时全部直接显示。
 */
export function initReveal(
  root: Document | Element = document,
  selector = ".reveal",
): void {
  const els = Array.from(root.querySelectorAll(selector));
  if (els.length === 0) return;
  if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
    els.forEach((el) => el.classList.add("reveal-visible"));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("reveal-visible");
          io.unobserve(entry.target);
        }
      });
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.1 },
  );
  els.forEach((el) => {
    if (observedReveal.has(el)) return;
    observedReveal.add(el);
    io.observe(el);
  });
}

/**
 * 数字滚动：元素 <span data-countup="128" data-countup-duration="900">
 * 进入视口后从 0 滚到目标值。整数用 toLocaleString，支持 data-countup-decimals。
 * 减弱动效时直接写终值。
 */
export function initCountUp(
  root: Document | Element = document,
  selector = "[data-countup]",
): void {
  const els = Array.from(root.querySelectorAll(selector));
  if (els.length === 0) return;
  const run = (el: Element) => {
    const target = parseFloat(el.getAttribute("data-countup") ?? "0");
    const dur = parseInt(el.getAttribute("data-countup-duration") ?? "900", 10);
    const decimals = parseInt(el.getAttribute("data-countup-decimals") ?? "0", 10);
    if (prefersReducedMotion() || dur <= 0) {
      el.textContent = formatCountUp(target, decimals);
      return;
    }
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      el.textContent = formatCountUp(target * easeOutExpo(p), decimals);
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if (!("IntersectionObserver" in window)) {
    els.forEach(run);
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          run(entry.target);
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.4 },
  );
  els.forEach((el) => {
    if (observedCountUp.has(el)) return;
    observedCountUp.add(el);
    io.observe(el);
  });
}

/**
 * 三线图描绘：给 <svg data-line-draw> 下的 path.line-draw 加触发。
 * 进入视口后按 --line-delay 依次生长（CSS 动画）；只触发一次。
 * 注意：path 须带 pathLength="1"（见 jb8-motion.css 的 .line-draw）。
 * 说明：与原 JS 一致，本函数只做一次触发标记；.line-draw 的生长动画
 * 由 CSS 在元素挂载时播放（设计文件未给 armed 类接 CSS 钩子）。
 */
export function initLineDraw(
  root: Document | Element = document,
  selector = "svg[data-line-draw]",
): void {
  const svgs = Array.from(root.querySelectorAll(selector));
  if (svgs.length === 0) return;
  const arm = (svg: Element) => {
    // 已有 .line-draw 的 path 在 CSS 里默认 stroke-dashoffset: 1；
    // 这里只做一次触发标记，避免重复播放。
    svg.classList.add("line-draw-armed");
  };
  if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
    svgs.forEach(arm);
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          arm(entry.target);
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.3 },
  );
  svgs.forEach((svg) => {
    if (observedLineDraw.has(svg)) return;
    observedLineDraw.add(svg);
    io.observe(svg);
  });
}

/**
 * 启动页淡出：#jb8-splash（.logo-splash）在首屏加载完成后淡出；
 * 2.5s 超时自动淡出，不挡内容。减弱动效时直接移除。
 * 注：本站暂无启动页元素，本函数备用（设计 spec §5.1），不主动挂载。
 */
export function initSplash(selector = "#jb8-splash"): void {
  if (splashStarted) return;
  splashStarted = true;
  const splash = document.querySelector(selector);
  if (!splash) return;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    if (prefersReducedMotion()) {
      splash.remove();
    } else {
      splash.classList.add("splash-done");
      setTimeout(() => splash.remove(), 450);
    }
  };
  if (document.readyState === "complete") {
    setTimeout(finish, 400);
  } else {
    window.addEventListener("load", () => setTimeout(finish, 400));
  }
  setTimeout(finish, 2500);
}

export function initMotion(): void {
  initReveal();
  initCountUp();
  initLineDraw();
  initSplash();
}
