"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 通用数字滚动（CountUp.tsx）
 * ------------------------------------------------------------------
 * 从 Leaderboard 的 AnimatedNumber 抽出、通用化：900ms easeOutExpo，
 * 进入视口才开始滚（IntersectionObserver，一次），减弱动效时直接写终值。
 * 用法：<CountUp value={128} />、<CountUp value={83.0} decimals={1} suffix=" 分" />
 * 整数用 toLocaleString；价格类小数用 decimals。
 */
function easeOutExpo(x: number): number {
  return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
}

export default function CountUp({
  value,
  decimals = 0,
  duration = 900,
  locale = "en-US",
  prefix = "",
  suffix = "",
  className,
}: {
  value: number;
  decimals?: number;
  duration?: number;
  locale?: string;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(0);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      !("IntersectionObserver" in window)
    ) {
      // 经 rAF 推迟一帧再写终值（与 HeroVisual 的挂载模式一致），
      // 避免 effect 内同步 setState 触发级联渲染。
      const raf = requestAnimationFrame(() => {
        setShown(value);
        setStarted(true);
      });
      return () => cancelAnimationFrame(raf);
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setStarted(true);
          io.disconnect();
        }
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [value]);

  useEffect(() => {
    if (!started) return;
    if (duration <= 0) {
      const raf = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(raf);
    }
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      setShown(value * easeOutExpo(p));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [started, value, duration]);

  const text =
    decimals > 0
      ? shown.toFixed(decimals)
      : Math.round(shown).toLocaleString(locale);

  return (
    <span ref={ref} className={className}>
      {prefix}
      {text}
      {suffix}
    </span>
  );
}
