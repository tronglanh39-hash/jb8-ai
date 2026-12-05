"use client";

/**
 * JB8.ai — 首屏后加载的布局附加件（P2-3 Lighthouse）。
 *
 * PopupAd（5 秒延迟才展示）与 TrafficBeacon（埋点上报）都不参与首屏
 * 渲染，改走 next/dynamic ssr:false：它们的 JS 不进首屏包、不参与
 * hydration，挂载后再拉取弹窗/上报页面浏览。行为不变，只是时机后移：
 * 弹窗仍按挂载后 5 秒计时（用户几乎无感知），埋点仍在同一次访问内上报。
 *
 * AD-A 互斥状态机（2026-11-30，定稿 §6.3；2026-11-30 回归修复改口径）：
 * 每页先判弹窗资格——经 /api/ads/popup/serve 走 lib/popup.ts resolveServe
 * （服务端频控每天 1 次、延迟 5 秒，lib/popup.ts:146-160；命名入口
 * resolveFloatingBarGate）；弹窗符合展示条件（返回 ad 且当日未抑制）
 * → 本页只挂 PopupAd，浮条不出现；弹窗不符合 → 只挂 FloatingAdClient，
 * 浮条按 §6.2 出现（滚动超 120px 或加载后 5 秒先到为准）。两者同一页面
 * 只出现一种。决策按页面重判（effect 依赖 pathname），不做会话级记忆——
 * 旧口径“每会话只判一次 + sessionStorage jb8_ad_mode_v1”是 25f024e5
 * 桌面浮条回归的根因：首次判为 popup 后永不重判，弹窗一旦被消费
 * （展示后服务端频控命中）或关闭，会话内余下页面既无弹窗也无浮条。
 * 新口径下弹窗消费后后续页面浮条可出现；同一页面仍不同时出现两种。
 * 另设兜底：PopupAd 挂载后自查发现不可用（serve 返回空 / 当日已抑制 /
 * 查询失败）时经 onUnavailable 回调把本页切到浮条，避免两次查询之间
 * 状态变化导致的双无。关闭记忆、频控等浮条自身规则在 FloatingAdClient。
 *
 * 水合注意：mode 初始值恒为 "pending"，渲染期绝不读 sessionStorage——
 * 旧实现在 useState 初始化器里读 sessionStorage，服务端渲染为 pending、
 * 客户端水合为已存的 popup/floating，首渲染不一致触发 React #418
 * 水合错误（本地复现：凡 sessionStorage 已有决策的二次加载必报）。
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { PopupStrings } from "@/lib/apps-strings";
import type { FloatingAdLabels } from "./FloatingAd";
import { decideAdMode, getOrCreateViewerToken, isPopupShownThisSession, isPopupSuppressedToday } from "@/lib/floating-ad";

const PopupAd = dynamic(() => import("./PopupAd"), { ssr: false });
const TrafficBeacon = dynamic(() => import("./TrafficBeacon"), { ssr: false });
const FloatingAdClient = dynamic(() => import("./FloatingAdClient"), { ssr: false });

type AdMode = "pending" | "popup" | "floating" | "none";

/**
 * 投放查询超时（2026-12-01 触发健壮性修复 §4.1）：无界 fetch 挂起时 mode 恒为
 * "pending"，本页既无弹窗也无浮条；6000ms 超时后落 "floating" 兜底。
 */
const POPUP_SERVE_TIMEOUT_MS = 6000;

export default function DeferredExtras({
  popupStrings,
  dismissDays,
  freqCapPerDay,
  floatingLabels,
}: {
  popupStrings: PopupStrings;
  /** AD-A：关闭记忆天数（system_settings.floating_ad_dismiss_days，后台可配 1–30 天；未传时 FloatingAdClient 用默认 7 天）。 */
  dismissDays?: number;
  /** 浮条每日每用户上限（system_settings.floating_ad_freq_cap_per_day，后台可配 ≥1；未传时 FloatingAdClient 用默认 3 次）。 */
  freqCapPerDay?: number;
  /** AD-A：浮条 Sponsored / 收起 / 展开三标签（十语言词典；未传时用英文兜底）。 */
  floatingLabels?: FloatingAdLabels;
}) {
  const pathname = usePathname();
  // 恒为 "pending" 起始（见文件头水合注意）；决策只在 effect 里做。
  const [mode, setMode] = useState<AdMode>("pending");

  useEffect(() => {
    // 每页重判（依赖 pathname）：弹窗资格是按天/按次变化的状态，
    // 不是会话常量；切页即重新查询，避免旧决策饿死浮条。
    // StrictMode 开发环境下 effect 会重跑：两次查询幂等，同结果。
    let cancelled = false;
    const device = window.innerWidth < 768 ? "h5" : "pc";
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), POPUP_SERVE_TIMEOUT_MS);
    // viewer token（2026-12-01 挂载修复）：同一浏览器每次带同一个 token，
    // 服务端按 token 计频控；共享出口 IP 下不同浏览器互不干扰。
    const viewer = getOrCreateViewerToken();
    fetch(`/api/ads/popup/serve?path=${encodeURIComponent(pathname ?? "/")}&device=${device}&viewer=${encodeURIComponent(viewer)}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((j: { ok: boolean; data?: { ad?: { id: string } | null } }) => {
        if (cancelled) return;
        const popupAd = j.ok && j.data?.ad ? j.data.ad : null;
        // 当日抑制与会话内已展示任一命中即切浮条（后者见 lib/floating-ad
        // isPopupShownThisSession，与 PopupAd 的 jb8-popup-shown-<id> 同键）。
        const suppressed = popupAd
          ? isPopupSuppressedToday(popupAd.id) || isPopupShownThisSession(popupAd.id)
          : false;
        setMode(decideAdMode(popupAd, suppressed));
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof Error && err.name === "AbortError") {
          console.warn("[jb8 ads] popup serve timeout, falling back to floating");
        }
        // 投放查询失败：弹窗判为不符合，浮条可按自身规则出现。
        setMode("floating");
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [pathname]);

  // PopupAd 自查不可用时的兜底：本页切浮条（见文件头）；PopupAd 只在
  // mode === "popup" 时挂载，故回调触发时切浮条必不与弹窗同屏。
  const handlePopupUnavailable = useCallback(() => {
    setMode((prev) => (prev === "popup" ? "floating" : prev));
  }, []);

  return (
    <>
      {mode === "popup" ? <PopupAd strings={popupStrings} onUnavailable={handlePopupUnavailable} /> : null}
      {mode === "floating" ? (
        <FloatingAdClient strings={popupStrings} dismissDays={dismissDays} freqCapPerDay={freqCapPerDay} labels={floatingLabels} />
      ) : null}
      <TrafficBeacon />
    </>
  );
}
