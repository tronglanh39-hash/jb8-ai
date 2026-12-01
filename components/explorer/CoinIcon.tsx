"use client";

import { useState } from "react";

/**
 * 币图标源（2026-12-01 浏览器改版）：spothq/cryptocurrency-icons 128px
 * 彩色版，经 jsdelivr CDN；按符号小写取图（21 条链的原生币符号均在库内，
 * Base/Arbitrum/Optimism 原生币为 ETH，取 eth 图）。CDN 可达性已验证
 * （2026-12-01 VM curl 返回 200；浏览器侧加载以 staging 实拍为准）。
 */
export function coinIconUrl(symbol: string): string {
  return `https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/128/color/${symbol.toLowerCase()}.png`;
}

/**
 * 币图标：图片加载失败时隐藏图片、显示符号首字母圆底 chip（沿用站内
 * LogoTextChip / 浮条后备 chip 的既有模式，不伪造标志）。
 * 用普通 <img>（与 FloatingAd / LogoTrack 同模式，不依赖 next/image
 * 的远程域名白名单）。
 */
export default function CoinIcon({
  symbol,
  size = 32,
  className = "",
}: {
  symbol: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center rounded-full bg-white/10 font-bold text-white ${className}`}
        style={{ width: size, height: size, fontSize: Math.round(size * 0.45) }}
      >
        {symbol.slice(0, 1)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={coinIconUrl(symbol)}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
      className={`shrink-0 rounded-full ${className}`}
    />
  );
}
