"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { IS_STAGING_BUILD } from "@/lib/staging";
import {
  buildPageviewPath,
  cleanInteractionText,
  createInteractionReporter,
  createPageviewReporter,
  extractOutboundHost,
  getOrCreateSessionId,
  parseFilterParamsFromHref,
  platformSlugFromPath,
  searchQueryFromLocation,
  TRAFFIC_REWARD_LABEL_MAX,
} from "@/lib/traffic-beacon";

/**
 * TrafficBeacon — 前台页面浏览与互动事件上报（B 组）。
 * 挂在 app/[locale]/layout.tsx（PopupAd 旁，用 <Suspense> 包裹，
 * 因 useSearchParams 须在 Suspense 边界内）。
 * - 页面加载与 pathname / search 变化时上报一次 POST /api/track/pageview；
 * - sessionId 存 sessionStorage（同 tab 会话内不变，关闭即丢）；
 * - 同一会话同一 path 只发一次（与服务端 session+path+day 去重语义一致）；
 * - navigator.doNotTrack === '1' 时不上报；后台 /admin/* 路由不计；
 * - sendBeacon 优先，失败回落 fetch({ keepalive: true })；
 * - 所有失败静默，绝不阻塞页面渲染与交互；不写 Cookie、不做指纹、
 *   不引第三方脚本。
 *
 * 互动事件（P2-4，POST /api/track/event，事件委托统一监听，不改调用方）：
 * - search：进入 /<locale>/search?q=... 结果页时上报一次（查询词 + 渲染出
 *   的结果卡片数；/<locale>/explorer/result?q=... 时结果数为 null）；
 * - filter：点同站带 sort/sub/tag/compare 参数的链接（如 Web3 App 分类页
 *   的排序/子类目/标签链接），或改动 <select>（如搜索框链筛选）时上报；
 * - reward_expand：点平台详情页奖励卡 [data-testid="reward-card"]（卡内
 *   链接除外，那是外链点击），或点含奖励徽章的平台链接（首页奖励精选卡）
 *   时上报（平台 slug + 奖励标识）；
 * - outbound_click：点本站以外的 http(s) 链接时上报（只记目标域名，
 *   不记路径与查询参数，不记录完整 Affiliate 链接参数）。
 * 同一事件签名 5s 内重复只发一次、两次上报间隔 < 300ms 节流；服务端
 * 再按 session+日期+事件明细去重（同一明细一天只计一次），同一 session
 * 当日全部事件（含 PV）上限 500。
 */
export default function TrafficBeacon() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const reporterRef = useRef<ReturnType<typeof createPageviewReporter> | null>(null);
  const interactionRef = useRef<ReturnType<typeof createInteractionReporter> | null>(null);
  const sessionRef = useRef<string>("");

  function getSessionId(): string {
    if (sessionRef.current) return sessionRef.current;
    try {
      sessionRef.current = getOrCreateSessionId(sessionStorage);
    } catch {
      sessionRef.current = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    }
    return sessionRef.current;
  }

  function isDnt(): boolean {
    return (
      typeof navigator !== "undefined" &&
      (navigator as Navigator & { doNotTrack?: string }).doNotTrack === "1"
    );
  }

  function getInteractionReporter() {
    if (!interactionRef.current) {
      interactionRef.current = createInteractionReporter({
        sendBeacon:
          typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function"
            ? (url, body) => navigator.sendBeacon(url, body)
            : undefined,
        fetchFn: (url, init) => fetch(url, init),
      });
    }
    return interactionRef.current;
  }

  useEffect(() => {
    // Staging 只读展示（Logo 替换轮 B 组）：不上报页面浏览与搜索事件。
    if (IS_STAGING_BUILD) return;
    if (!reporterRef.current) {
      reporterRef.current = createPageviewReporter({
        sendBeacon:
          typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function"
            ? (url, body) => navigator.sendBeacon(url, body)
            : undefined,
        fetchFn: (url, init) => fetch(url, init),
      });
    }
    const sessionId = getSessionId();
    const search = searchParams ? `?${searchParams.toString()}` : "";
    const path = buildPageviewPath(pathname ?? "/", search);
    let referrerHost = "";
    try {
      referrerHost = document.referrer ? new URL(document.referrer).host : "";
    } catch {
      referrerHost = "";
    }
    const dnt = isDnt();
    try {
      reporterRef.current.report({ path, referrerHost, sessionId, dnt });
    } catch {
      // 上报失败静默，不影响页面。
    }
    // 搜索事件：搜索结果页加载时上报一次（查询词取自 URL q 参数；
    // 站内搜索的结果数为页面渲染出的结果卡片数，浏览器查询结果数为 null）。
    try {
      const sq = searchQueryFromLocation(pathname ?? "/", search);
      if (sq) {
        let results: number | null = null;
        if (sq.isSiteSearch) {
          try {
            results = document.querySelectorAll("article.card, li.card").length;
          } catch {
            results = null;
          }
        }
        getInteractionReporter().report({
          type: "search",
          path,
          sessionId,
          detail: { q: sq.q, results },
          dnt,
        });
      }
    } catch {
      // 搜索上报失败静默，不影响页面。
    }
  }, [pathname, searchParams]);

  // 互动事件委托监听（挂载一次；不依赖调用方组件改动）。
  useEffect(() => {
    // Staging 只读展示：不挂监听、不上报互动事件。
    if (IS_STAGING_BUILD) return;
    const onClick = (e: MouseEvent) => {
      try {
        const target = e.target as Element | null;
        if (!target || !(target instanceof Element)) return;
        const anchor = target.closest("a[href]") as HTMLAnchorElement | null;
        const sessionId = getSessionId();
        const dnt = isDnt();
        const path = buildPageviewPath(
          window.location.pathname,
          window.location.search ? `?${new URLSearchParams(window.location.search).toString()}` : "",
        );
        const report = getInteractionReporter();
        // 1) 优惠展开：点详情页奖励卡（卡内链接除外，走外链口径）。
        const rewardCard = target.closest('[data-testid="reward-card"]');
        if (rewardCard && !anchor) {
          const slug = platformSlugFromPath(window.location.pathname);
          if (slug) {
            const badge = rewardCard.querySelector('[data-testid="reward-badge"]');
            report.report({
              type: "reward_expand",
              path,
              sessionId,
              detail: {
                slug,
                reward: cleanInteractionText(
                  badge?.textContent ?? "",
                  TRAFFIC_REWARD_LABEL_MAX,
                ),
              },
              dnt,
            });
          }
          return;
        }
        if (anchor) {
          const href = anchor.getAttribute("href") ?? "";
          // 2) 优惠展开：点含奖励徽章的平台链接（首页奖励精选卡）。
          const slug = platformSlugFromPath(href);
          if (slug) {
            const badge = anchor.querySelector('[data-testid="reward-badge"], .chip');
            if (badge) {
              report.report({
                type: "reward_expand",
                path,
                sessionId,
                detail: {
                  slug,
                  reward: cleanInteractionText(badge.textContent ?? "", TRAFFIC_REWARD_LABEL_MAX),
                },
                dnt,
              });
              return;
            }
          }
          // 3) 外链点击：只记目标域名。
          const host = extractOutboundHost(href, window.location.host);
          if (host) {
            report.report({ type: "outbound_click", path, sessionId, detail: { host }, dnt });
            return;
          }
          // 4) 筛选：同站带 sort/sub/tag/compare 参数的链接。
          const params = parseFilterParamsFromHref(href);
          if (params) {
            report.report({ type: "filter", path, sessionId, detail: { params }, dnt });
            return;
          }
        }
      } catch {
        // 互动上报失败静默，不影响页面与跳转。
      }
    };
    const onChange = (e: Event) => {
      try {
        const el = e.target as Element | null;
        if (!(el instanceof HTMLSelectElement)) return;
        const value = cleanInteractionText(el.value, 80);
        if (!value) return;
        const field = cleanInteractionText(
          el.id || el.getAttribute("aria-label") || el.name || "select",
          80,
        );
        const sessionId = getSessionId();
        const path = buildPageviewPath(
          window.location.pathname,
          window.location.search ? `?${new URLSearchParams(window.location.search).toString()}` : "",
        );
        getInteractionReporter().report({
          type: "filter",
          path,
          sessionId,
          detail: { params: { field, value } },
          dnt: isDnt(),
        });
      } catch {
        // 互动上报失败静默，不影响页面。
      }
    };
    document.addEventListener("click", onClick);
    document.addEventListener("change", onChange);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("change", onChange);
    };
  }, []);

  return null;
}
