/**
 * JB8.ai — 底部悬浮广告条状态机 AD-A（2026-11-30，第二批 AD-A 包）。
 *
 * 职责（定稿 §6.2–§6.4，渲染见 FloatingAd）：
 * - 投放：经 /api/ads/serve?slot=F 走 serveAd（设备端 + max_impressions /
 *   max_clicks + freq_cap_per_day 校验；NULL = 未设置、默认不限频，不编数。
 *   lib/ads.ts 只读调用，不改；serveAd 的 opts.device 不传时不过滤设备，
 *   本包始终明确传 mobile / desktop，不碰该行为）。F 位为浮条专用位
 *   （2026-11-30 第二阶段），不与 E 位移动端卡片共用同一创意。
 * - 出现时机：首屏不立即弹出；滚动超 120px 或加载后 5 秒，先到为准。
 * - 关闭记忆：× 一次点击整个容器消失；localStorage + Cookie 双写
 *   （键 jb8_floating_ad_dismissed_v1，值 { dismissedAt, creativeId }）；
 *   默认 7 天内不再出现（常量默认，见 lib/floating-ad.ts 与报告——后台可配
 *   1–30 天，设置键 floating_ad_dismiss_days）；同一会话内即使存储失效
 *   也不重现（模块级内存标志兜底）。
 * - 收起：条内 chevron → 右下角 44px 圆形浮钮，点击重新展开；仅会话内有效。
 * - 频控：同一会话同一创意只计一次曝光（IntersectionObserver 阈值 0.5，
 *   复用 AdSlotClient 模式；Staging 不上报，与 AdSlotClient 同口径）。
 *   另有每日每用户上限（2026-11-30 第二阶段，客户端计数，默认 3 次/天，
 *   后台可配 system_settings.floating_ad_freq_cap_per_day；取数前先读
 *   当日计数，达上限不请求、不展示；条首次可见时计数加 1，次日归零）。
 * - 不挡操作：键盘打开（visualViewport < innerHeight × 0.75，focusin /
 *   focusout 备用）时隐藏、关闭后恢复；横屏视口高度 < 500px 时隐藏；
 *   条可见时在文档末尾渲染 .floating-ad-spacer 占位（高 = 条高 + 底偏移
 *   + 安全区，见 globals.css），使页尾内容能滚动到横条上方、不被盖住；
 *   横条隐藏/收起/关闭时不渲染，不留永久空白。占位 div 是 in-flow 内容，
 *   1:1 扩展滚动区；html padding-bottom 不用——2026-12-02 Playwright
 *   实测其在 Chromium 下不扩展滚动区（160px 时 scrollHeight 变化为 0），
 *   是本次遮挡的根因；viewport-fit=cover 见三根布局（[locale]/admin/(root)）。
 * - 互斥：本组件只在 DeferredExtras 判定为 floating 会话时才挂载；
 *   弹窗符合展示条件时本组件根本不挂载，同一会话只出现一种。
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { PopupStrings } from "@/lib/apps-strings";
import { IS_STAGING_BUILD } from "@/lib/staging";
import FloatingAd, {
  FLOATING_AD_FALLBACK_LABELS,
  type FloatingAdCreative,
  type FloatingAdLabels,
} from "./FloatingAd";
import {
  FLOATING_AD_DISMISS_DAYS_DEFAULT,
  FLOATING_AD_FREQ_CAP_PER_DAY_DEFAULT,
  FLOATING_AD_IMPRESSION_THRESHOLD,
  FLOATING_AD_SHOW_DELAY_MS,
  FLOATING_AD_STORAGE_KEY,
  buildClickBody,
  buildDismissCookie,
  buildDismissedValue,
  buildImpressionBody,
  buildServeUrl,
  createImpressionTracker,
  isDismissedWithin,
  isKeyboardOpen,
  isShortLandscape,
  localeFromPath,
  readDismissedValue,
  readShownCount,
  recordShown,
  resolveDismissDays,
  resolveFreqCap,
  shouldTriggerByScroll,
} from "@/lib/floating-ad";

/** 同一会话内即使存储失效也不重现（内存标志兜底，§6.3；模块级，跨重挂载有效）。 */
let dismissedThisSession = false;

/**
 * 投放查询超时（2026-12-01 触发健壮性修复 §4.3）：无界 fetch 挂起时条永不
 * 取到广告；超时即无广告可展示、条保持隐藏，并输出诊断。
 */
const FLOATING_AD_SERVE_TIMEOUT_MS = 6000;

/** 统计上报失败静默，不影响展示与关闭（AdSlotClient 同模式）。 */
function postSilent(path: string, body: Record<string, unknown>): void {
  if (IS_STAGING_BUILD) return;
  fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {
    // 统计请求失败时静默。
  });
}

interface ServedAdJson {
  campaignId: string;
  creativeId: string;
  title: string;
  body?: string;
  imageUrl?: string;
  targetUrl: string;
  advertiser?: string;
}

export default function FloatingAdClient({
  strings,
  labels = FLOATING_AD_FALLBACK_LABELS,
  dismissDays = FLOATING_AD_DISMISS_DAYS_DEFAULT,
  freqCapPerDay = FLOATING_AD_FREQ_CAP_PER_DAY_DEFAULT,
}: {
  /** popupStrings（词典：popup.close / popup.learnMore）。 */
  strings: PopupStrings;
  /** sponsored / collapse / expand：待协调人接线词典，见 FloatingAd 文件头。 */
  labels?: FloatingAdLabels;
  /**
   * 关闭后不再出现天数：默认 7 天（D-2 待用户确认）。后台可配后由调用方
   * 传入 system_settings.floating_ad_dismiss_days 的校验值（1–30）。
   */
  dismissDays?: number;
  /**
   * 每日每用户上限：默认 3 次。后台可配后由调用方传入
   * system_settings.floating_ad_freq_cap_per_day 的校验值（≥1）。
   */
  freqCapPerDay?: number;
}) {
  const pathname = usePathname();
  const [ad, setAd] = useState<FloatingAdCreative | null>(null);
  const [visible, setVisible] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [shortLandscape, setShortLandscape] = useState(false);
  const barElRef = useRef<HTMLElement | null>(null);
  const trackerRef = useRef(createImpressionTracker());
  const deviceRef = useRef<"mobile" | "desktop">("mobile");
  const localeRef = useRef("en");
  const days = resolveDismissDays(dismissDays);
  const freqCap = resolveFreqCap(freqCapPerDay);

  // 投放 + 出现时机（§6.2–§6.3）：关闭记忆 → 每日上限 → 取数 → 滚动/5 秒先到为准。
  useEffect(() => {
    if (dismissedThisSession) return;
    if (isDismissedWithin(readDismissedValue(), days)) {
      dismissedThisSession = true;
      return;
    }
    // 每日每用户上限（2026-11-30 第二阶段）：当日已达上限不请求、不展示。
    if (readShownCount() >= freqCap) return;
    let cancelled = false;
    let controller: AbortController | null = null;
    let timer: number | null = null;
    let retryTimer: number | null = null;
    const device: "mobile" | "desktop" = window.innerWidth < 768 ? "mobile" : "desktop";
    deviceRef.current = device;
    const locale = localeFromPath(pathname ?? "/") ?? document.documentElement.lang ?? "en";
    localeRef.current = locale;
    // 投放查询失败时重试一次（2026-12-01 挂载修复）：单次网络抖动/边缘冷
    // 启动不应让整页永久无浮条；重试仍失败才放弃（不展示、不报错）。
    const load = (attempt: number) => {
      if (cancelled) return;
      controller = new AbortController();
      timer = window.setTimeout(() => controller?.abort(), FLOATING_AD_SERVE_TIMEOUT_MS);
      fetch(buildServeUrl(locale, device), { signal: controller.signal })
        .then((r) => r.json())
        .then((j: { ok: boolean; ad?: ServedAdJson | null }) => {
          if (cancelled || !j.ok || !j.ad) return;
          setAd({
            creativeId: j.ad.creativeId,
            campaignId: j.ad.campaignId,
            title: j.ad.title,
            body: j.ad.body ?? "",
            imageUrl: j.ad.imageUrl ?? "",
            targetUrl: j.ad.targetUrl,
            advertiser: j.ad.advertiser ?? "",
          });
        })
        .catch((err: unknown) => {
          // 投放查询失败时不展示、不报错打扰用户；超时输出诊断以便定位触发失败。
          if (cancelled) return;
          if (attempt === 0) {
            retryTimer = window.setTimeout(() => load(1), 1000);
            return;
          }
          if (err instanceof Error && err.name === "AbortError") {
            console.warn("[jb8 ads] floating ad serve timeout");
          }
        })
        .finally(() => {
          if (timer) window.clearTimeout(timer);
        });
    };
    load(0);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      if (retryTimer) window.clearTimeout(retryTimer);
      controller?.abort();
    };
  }, [pathname, days, freqCap]);

  // 触发：滚动超 120px 或加载后 5 秒，先到为准。
  // 已在页面下方时用 rAF 检查（回调内 setState，不在 effect 体内同步调用）。
  useEffect(() => {
    if (!ad) return;
    const timer = window.setTimeout(() => setVisible(true), FLOATING_AD_SHOW_DELAY_MS);
    const onScroll = () => {
      if (shouldTriggerByScroll(window.scrollY)) {
        window.clearTimeout(timer);
        window.removeEventListener("scroll", onScroll);
        setVisible(true);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    const raf = requestAnimationFrame(() => {
      if (shouldTriggerByScroll(window.scrollY)) {
        window.clearTimeout(timer);
        window.removeEventListener("scroll", onScroll);
        setVisible(true);
      }
    });
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
    };
  }, [ad]);

  // 曝光：进入视口（阈值 0.5）时计一次；同一会话同一创意只计一次。
  useEffect(() => {
    if (!visible || !ad || collapsed) return;
    const el = barElRef.current;
    const tracker = trackerRef.current;
    if (!el || !tracker.shouldCount(ad.creativeId)) return;
    const send = () => {
      if (!tracker.shouldCount(ad.creativeId)) return;
      tracker.mark(ad.creativeId);
      // 每日上限计数：条首次可见时 +1（与曝光上报同一触发点）。
      recordShown();
      postSilent(
        "/api/ads/impression",
        buildImpressionBody({
          campaignId: ad.campaignId,
          creativeId: ad.creativeId,
          locale: localeRef.current,
          device: deviceRef.current,
        }),
      );
    };
    if (typeof IntersectionObserver === "undefined") {
      send();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          send();
          observer.disconnect();
        }
      },
      { threshold: FLOATING_AD_IMPRESSION_THRESHOLD },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible, ad, collapsed]);

  // 键盘避让 + 横屏（§6.4）：visualViewport.resize 为主，focusin/focusout 备用。
  useEffect(() => {
    const check = () => {
      const vv = window.visualViewport;
      const viewportHeight = vv ? vv.height : window.innerHeight;
      setKeyboardOpen(isKeyboardOpen(viewportHeight, window.innerHeight));
      setShortLandscape(isShortLandscape(window.innerWidth, window.innerHeight));
    };
    check();
    const onViewportResize = () => check();
    let focusTimer: number | null = null;
    const onFocusChange = () => {
      if (focusTimer) window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(check, 350);
    };
    window.visualViewport?.addEventListener("resize", onViewportResize);
    window.addEventListener("resize", onViewportResize);
    window.addEventListener("focusin", onFocusChange);
    window.addEventListener("focusout", onFocusChange);
    return () => {
      window.visualViewport?.removeEventListener("resize", onViewportResize);
      window.removeEventListener("resize", onViewportResize);
      window.removeEventListener("focusin", onFocusChange);
      window.removeEventListener("focusout", onFocusChange);
      if (focusTimer) window.clearTimeout(focusTimer);
    };
  }, []);

  // ⑥ 文档末尾补偿占位（2026-12-02 悬浮条遮挡修复）：横条可见时在文档末尾
  // 渲染 .floating-ad-spacer（高 = 条高 + 底偏移 + 安全区，见 globals.css），
  // 使页尾内容能滚动到横条上方；横条隐藏/收起/关闭时不渲染，不留永久空白。
  // 呈现层改动：出现时机、关闭记忆、收起、频控、弹窗互斥一律不动。
  // 注意：此处不用 html padding-bottom——Playwright 实测
  // 其在 Chromium 下不扩展滚动区（160px 时 scrollHeight 变化为 0），
  // 2026-12-01 走查改用 padding 的版本因此仍遮挡页尾 16–20px。
  const shown = Boolean(ad && visible && !collapsed && !keyboardOpen && !shortLandscape);

  const close = useCallback(() => {
    if (!ad) return;
    dismissedThisSession = true;
    const value = buildDismissedValue(ad.creativeId);
    try {
      localStorage.setItem(FLOATING_AD_STORAGE_KEY, value);
    } catch {
      // 隐私模式下 localStorage 不可用时仍有 Cookie 兜底。
    }
    try {
      document.cookie = buildDismissCookie(FLOATING_AD_STORAGE_KEY, value, days);
    } catch {
      // Cookie 不可用时仍有 localStorage 与内存标志兜底。
    }
    setVisible(false);
    setAd(null);
  }, [ad, days]);

  const onCtaClick = useCallback(() => {
    if (!ad) return;
    // 点击走 /api/ads/click（AdSlotClient 同模式：fire-and-forget + keepalive，
    // 链接本身 target=_blank 正常跳转，不阻塞用户）。
    postSilent(
      "/api/ads/click",
      buildClickBody({
        campaignId: ad.campaignId,
        creativeId: ad.creativeId,
        locale: localeRef.current,
        device: deviceRef.current,
      }),
    );
  }, [ad]);

  // 键盘打开或横屏矮视口时隐藏横条（关闭后恢复由 check 重新计算）。
  if (!ad || !visible || keyboardOpen || shortLandscape) return null;

  return (
    <>
      <FloatingAd
        key={collapsed ? "collapsed" : "bar"}
        ad={ad}
        strings={strings}
        labels={labels}
        collapsed={collapsed}
        barRef={(el) => {
          barElRef.current = el;
        }}
        onClose={close}
        onCollapse={() => setCollapsed(true)}
        onExpand={() => setCollapsed(false)}
        onCtaClick={onCtaClick}
      />
      {/* 底部补偿占位：仅条展开可见时渲染（收起只剩 44px 浮钮时不留白）；
          DeferredExtras 挂在 Footer 之后，故本 div 落在文档最末。 */}
      {shown ? <div aria-hidden="true" className="floating-ad-spacer" /> : null}
    </>
  );
}
