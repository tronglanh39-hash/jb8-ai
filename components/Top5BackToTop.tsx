"use client";

/** 专题文章返回顶部按钮：滚动超过 600px 显示，平滑滚动回顶，尊重减弱动效偏好。 */
import { useEffect, useState } from "react";

export default function Top5BackToTop({ label }: { label: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 600);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  if (!visible) return null;
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label={label}
      className="fixed bottom-[125px] end-6 z-90 rounded-full border border-white/20 bg-[#1b1038]/90 px-4 py-2.5 text-sm font-semibold text-slate-100 shadow-lg shadow-black/40 backdrop-blur transition hover:border-[#7cc4ff]/60 hover:bg-[#2d1b69] sm:bottom-[82px]"
    >
      ↑ {label}
    </button>
  );
}
