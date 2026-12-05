"use client";

import { useState } from "react";

/**
 * 币图标源（2026-12-01 浏览器改版）：spothq/cryptocurrency-icons 128px
 * 彩色版，经 jsdelivr CDN；按符号小写取图（21 条链的原生币符号均在库内，
 * Base/Arbitrum/Optimism 原生币为 ETH，取 eth 图）。CDN 可达性已验证
 * （2026-12-01 VM curl 返回 200；浏览器侧加载以 staging 实拍为准）。
 *
 * 例外（2026-12-02 核实）：spothq 库内根本没有 ton / pol / sui / apt /
 * near 五个文件（jsdelivr flat 清单核对 + curl 逐个 404，matic 有、
 * ton/pol/sui/apt/near 无）；故这 5 个符号改走本地文件
 * /public/coin-icons/（TrustWallet assets 官方链 logo，2026-12-02 下载，
 * PNG 魔数已验；深色底可见：TON 蓝盘、POL 紫标、SUI 蓝底白滴、
 * APT 白纹黑盘、NEAR 白 N 黑底）。其余 13 个符号仍走 jsdelivr。
 */
const LOCAL_ICONS: Record<string, string> = {
  ton: "/coin-icons/ton.png",
  pol: "/coin-icons/pol.png",
  sui: "/coin-icons/sui.png",
  apt: "/coin-icons/apt.png",
  near: "/coin-icons/near.png",
};

export function coinIconUrl(symbol: string): string {
  const local = LOCAL_ICONS[symbol.toLowerCase()];
  if (local) return local;
  return `https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/128/color/${symbol.toLowerCase()}.png`;
}

/**
 * 币图标：图片加载失败时隐藏图片、显示符号首字母圆底 chip（沿用站内
 * LogoTextChip / 浮条后备 chip 的既有模式，不伪造标志）。
 * 用普通 <img>（与 FloatingAd / LogoTrack 同模式，不依赖 next/image
 * 的远程域名白名单）。
 * 2026-12-03 视觉修复打包 lane ⑨：首屏迟到——此前一律 loading="lazy"，
 * 浏览器页顶部 6 币首屏被延后加载、数秒后才出现；首屏图标传 eager
 * （loading eager + fetchPriority high）立即加载；图片外包一层淡底
 * 圆盘占位，加载前不留空白（失败时仍走首字母 chip）。
 */
export default function CoinIcon({
  symbol,
  size = 32,
  className = "",
  eager = false,
}: {
  symbol: string;
  size?: number;
  className?: string;
  /** 首屏可见的图标传 true：立即加载，不被浏览器延后。 */
  eager?: boolean;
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
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/10 ${className}`}
      style={{ width: size, height: size }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={coinIconUrl(symbol)}
        alt=""
        width={size}
        height={size}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
        decoding="async"
        draggable={false}
        onError={() => setFailed(true)}
        className="rounded-full"
      />
    </span>
  );
}
