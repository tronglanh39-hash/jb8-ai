"use client";

import { useEffect, useId, useRef, useState } from "react";

import { LUMINOUS_LOGO_HEIGHT, LUMINOUS_LOGO_URL, LUMINOUS_LOGO_WIDTH } from "@/lib/brand-assets";
import "./LogoVisual.css";

// JB8.ai Logo（2026-12-04 全站换发光款，用户点选）：默认渲染发光款横版
// lockup 图片（/brand/logo-luminous.png，1200×600，图标 + “JB8.ai”白字，
// 见 lib/brand-assets.ts；2026-12-04 视觉修复：图内小蓝星已用 PIL 清除、
// 深色圆角底座已用 color-to-alpha 去底，Logo 与页眉底色自然融合）；横版
// lockup 按高适配、隐藏 HTML 词标（图内已有词标，不重复）。后台配了其他
// 自定义 logo_url 时仍走图片分支（方形图标按 size 正方形渲染 + HTML 词标；
// 宽图同样按高适配）。
// 下面的内置动态星轨 SVG（V3.2 A 组，见 docs/FINAL_RECTIFICATION_PLAN_V3.2.md
// 第 5.1 节）仅作 logoUrl 为空时的兜底保留，不再是默认：紫→冰蓝渐变四角
// 星芒 + 倾斜椭圆星轨（-24°）+ 轨道卫星点 + 微光星点（2026-12-04 视觉修
// 复：深色圆角底座已去掉，兜底 SVG 也与页眉底色自然融合，不再像贴纸）。
// favicon 仍用静态版，不动。
//
// 动效（全部纯 CSS transform / opacity，无 JS 定时器，样式见 app/globals.css）：
//  - 卫星点沿星轨 10 秒匀速环绕一圈。实现：外层 g 做 translate(60 60)
//    rotate(-24) scale(1, 19/47)，把椭圆轨道压成圆；内层 .logo-spin 绕圆心
//    旋转，圆点再经 scale(1, 47/19) 反压回正圆——数学上与椭圆参数方程一致，
//    圆点始终贴合轨道。内层另放一个透明配重圆，使 fill-box 包围盒关于圆心
//    对称，transform-origin: center 才是轨道圆心。
//  - 两颗微光星点错峰闪烁（opacity / scale 微动，animation-delay 错开 1.3s）。
//  - 悬停：星轨加速到 6 秒一圈 + 辉光增强（drop-shadow + 径向辉光层淡入）。
//  - 发光 lockup 图片呼吸（.logo-lockup-breathe，见 LogoVisual.css）：
//    3.2 秒缩放 + 明暗起伏，克制可见；放 img 上（不用 span 的 filter，
//    与点击点亮 .logo-lit 的 span 级辉光不冲突）。
//  - prefers-reduced-motion 时全部动画静止。
// Server Component 即可（无交互逻辑），Header 与登录页共用；渐变 id 用 useId
// 避免同一页多个 Logo 实例时 id 冲突。

export default function Logo({
  size = 32,
  showWordmark = true,
  className = "",
  /** 自定义 Logo 地址（后台品牌主题 logo_url）：非空时用图片替代动态星轨 SVG。 */
  logoUrl = null,
}: {
  size?: number;
  showWordmark?: boolean;
  className?: string;
  logoUrl?: string | null;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const starId = `logo-star-${uid}`;
  const orbitId = `logo-orbit-${uid}`;
  const glowId = `logo-glow-${uid}`;
  // 点击点亮：点后 1.5 秒高亮辉光（与 LogoTrack 点亮口径一致）；卸载时清定时器。
  const [lit, setLit] = useState(false);
  const litTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (litTimer.current) clearTimeout(litTimer.current);
    };
  }, []);
  function lightUp() {
    if (litTimer.current) clearTimeout(litTimer.current);
    setLit(true);
    litTimer.current = setTimeout(() => setLit(false), 1500);
  }
  // 品牌主色走 CSS 变量 --jb8-primary / --jb8-ice（根布局由后台品牌主题注入，
  // 缺省为 #7C5CFF / #7CC4FF）；SVG 的 stop-color 用 style 才能吃 var()。
  const primary = "var(--jb8-primary, #7C5CFF)";
  const ice = "var(--jb8-ice, #7CC4FF)";

  // 发光款横版 lockup（图内已含 “JB8.ai” 词标）：按高适配、宽自动，
  // 不压成正方形；同时隐藏 HTML 词标，避免词标重复出现。
  const isLockup = logoUrl === LUMINOUS_LOGO_URL;

  return (
    <span
      className={`logo-anim logo-shine inline-flex cursor-pointer items-center gap-2 ${lit ? "logo-lit" : ""} ${className}`}
      onClick={lightUp}
    >
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt="JB8.ai"
          width={isLockup ? LUMINOUS_LOGO_WIDTH * (size / LUMINOUS_LOGO_HEIGHT) : size}
          height={size}
          className={`shrink-0 object-contain ${isLockup ? "logo-lockup-breathe" : ""}`}
          style={isLockup ? { height: size, width: "auto" } : { width: size, height: size }}
        />
      ) : (
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        role="img"
        aria-label="JB8.ai"
        className="shrink-0"
      >
        <defs>
          <linearGradient id={starId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: primary }} />
            <stop offset="1" style={{ stopColor: ice }} />
          </linearGradient>
          <linearGradient id={orbitId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: primary }} />
            <stop offset="0.55" stopColor="#9B8CFF" />
            <stop offset="1" style={{ stopColor: ice }} />
          </linearGradient>
          <radialGradient id={glowId} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" style={{ stopColor: ice }} stopOpacity="0.35" />
            <stop offset="1" style={{ stopColor: ice }} stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle className="logo-glow" cx="60" cy="60" r="54" fill={`url(#${glowId})`} />
        {/* 倾斜椭圆星轨（静态） */}
        <ellipse
          cx="60"
          cy="60"
          rx="47"
          ry="19"
          fill="none"
          stroke={`url(#${orbitId})`}
          strokeWidth="3"
          transform="rotate(-24 60 60)"
        />
        {/* 轨道卫星点：沿星轨环绕（见文件头注释的旋转 + 压扁变换） */}
        <g transform="translate(60 60) rotate(-24) scale(1 0.4043)">
          <g className="logo-spin">
            {/* 透明配重圆：使包围盒关于圆心对称，旋转中心才是轨道圆心 */}
            <circle cx="-47" cy="0" r="9" fill="#000000" opacity="0" />
            <g transform="translate(47 0) scale(1 2.4737)">
              <circle
                r="8"
                fill="none"
                style={{ stroke: ice }}
                strokeOpacity="0.35"
                strokeWidth="1"
              />
              <circle r="4.5" style={{ fill: ice }} />
            </g>
          </g>
        </g>
        {/* 星芒：四角星（JB8 几何核心），科技紫 → 冰蓝渐变 */}
        <path
          d="M60 8 L71 49 L112 60 L71 71 L60 112 L49 71 L8 60 L49 49 Z"
          transform="translate(60 60) scale(0.77) translate(-60 -60)"
          fill={`url(#${starId})`}
        />
        {/* 微光星点：错峰闪烁 */}
        <path
          className="logo-twinkle"
          d="M26 78 L28.5 83.5 L34 86 L28.5 88.5 L26 94 L23.5 88.5 L18 86 L23.5 83.5 Z"
          fill="#E8ECF5"
          opacity="0.9"
        />
        <path
          className="logo-twinkle logo-twinkle-delay"
          d="M92 82 L93.4 85.4 L97 86.8 L93.4 88.2 L92 91.6 L90.6 88.2 L87 86.8 L90.6 85.4 Z"
          fill="#E8ECF5"
          opacity="0.9"
        />
      </svg>
      )}
      {showWordmark && !isLockup && (
        <span className="text-xl font-bold tracking-tight whitespace-nowrap text-slate-100">
          JB8.ai
        </span>
      )}
    </span>
  );
}
