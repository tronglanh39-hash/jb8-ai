/**
 * JB8.ai — 弹窗广告前端组件（V3.8 第 3 节，E 组）。
 *
 * - 只弹一条广告（后台只配一条；未配置时本组件什么都不渲染、不展示示例弹窗）。
 * - 两个位置二选一：主页中央弹窗（遮罩 + 居中卡片）或右下角弹窗
 *   （全站右下角浮动卡片，H5 为底部上方浮动卡片，不遮挡关键操作按钮）。
 * - 默认延迟 5 秒弹出、每会话最多 1 次（frequency=session，2026-11-30 起默认）；
 *   关闭（×，右下角只有 ×）后本会话不再展示（sessionStorage 会话键）；
 *   遮罩不拦截点击（2026-12-02 修复：中央弹窗在场时页面仍可点——遮罩
 *   pointer-events-none，卡片 pointer-events-auto；此前全屏遮罩拦截全部
 *   点击，390px 下筛选首点命中遮罩、30 秒超时，是走查④“首点无反应”
 *   的真因。投放规则不变：延迟/频次/抑制/曝光上报均未动，关闭仍走 ×）。
 *   day/week 频次时关闭或勾选“今天不再显示”后当天不再展示（localStorage +
 *   Cookie + 服务端 popup_events 频控三重保障）。
 * - 滑入 300ms 缓动、关闭淡出 200ms；尊重 prefers-reduced-motion；
 *   视频素材不自动播放、无声音；素材懒加载。
 * - 统计：实际展示才上报曝光（impression）；点击、关闭分别上报。
 *
 * 集成：总协调人在布局中挂载一次 <PopupAd /> 即可（全站只需一个实例）。
 */
"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import type { PopupStrings } from "@/lib/apps-strings";
import { getOrCreateViewerToken } from "@/lib/floating-ad";

/** 未传 strings 时的英文兜底（布局正常会传入字典值）。 */
const DEFAULT_STRINGS: PopupStrings = {
  close: "Close popup",
  learnMore: "Learn more",
  dontShowToday: "Don't show again today",
};

/** 赞助标注英文兜底（= 词典 common.sponsored 的 en 值；待接线见下）。 */
const DEFAULT_SPONSORED = "Sponsored";

/**
 * 投放查询超时（2026-12-01 触发健壮性修复 §4.2）：无界 fetch 挂起时弹窗永不
 * 自查完成，DeferredExtras 的 mode 也卡住；超时即判不可用并报 onUnavailable，
 * 由调用方切浮条兜底。
 */
const POPUP_SERVE_TIMEOUT_MS = 6000;

type Position = "center" | "bottom-right";

interface ServeAd {
  id: string;
  title: string;
  body: string;
  image_url: string;
  target_url: string;
  position: Position;
  delay_seconds: number;
  trigger: "delay" | "scroll" | "immediate";
  frequency?: "day" | "week" | "session";
}

function storageKey(id: string): string {
  return `jb8-popup-closed-${id}`;
}

/** 会话抑制键：frequency=session 时展示成功即写，会话内不再弹。 */
function sessionShownKey(id: string): string {
  return `jb8-popup-shown-${id}`;
}

function suppressedThisSession(id: string): boolean {
  try {
    return sessionStorage.getItem(sessionShownKey(id)) === "1";
  } catch {
    return false;
  }
}

function suppressThisSession(id: string): void {
  try {
    sessionStorage.setItem(sessionShownKey(id), "1");
  } catch {
    // 忽略：隐私模式下 sessionStorage 不可用时仍有服务端频控兜底（day/week）
    // 与 shownRef 会话内单次兜底。
  }
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function suppressedToday(id: string): boolean {
  try {
    if (localStorage.getItem(storageKey(id)) === todayStr()) return true;
    return document.cookie.split(";").some((c) => c.trim() === `${storageKey(id)}=${todayStr()}`);
  } catch {
    return false;
  }
}

function suppressToday(id: string): void {
  try {
    localStorage.setItem(storageKey(id), todayStr());
  } catch {
    // 忽略：隐私模式下 localStorage 不可用时仍有 Cookie 兜底。
  }
  document.cookie = `${storageKey(id)}=${todayStr()}; path=/; max-age=86400; SameSite=Lax`;
}

async function postEvent(type: "impression" | "click" | "close"): Promise<void> {
  try {
    // viewer token（2026-12-01 挂载修复）：与 serve 侧同一 token，
    // 曝光才能记到频控要查的那一行；否则频控永远拦不住。
    await fetch("/api/ads/popup/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, viewer: getOrCreateViewerToken() }),
    });
  } catch {
    // 统计上报失败不影响展示与关闭。
  }
}

function isVideo(url: string): boolean {
  return /\.(mp4|webm|mov)(\?|#|$)/i.test(url);
}

/**
 * 弹窗 chrome 文案（关闭 / 了解更多 / 今天不再显示）由布局以 `strings`
 * 传入（locales/*.json 的 `popup` 组）；广告自身的标题/正文来自后台
 * 投放内容（按语言投放，见 /api/ads/popup/serve 的 locale 过滤）。
 * 本地化（A 组，V3.8 修复）：此前三处写死中文，在 /en 等页面会漏出中文。
 *
 * AD-A（2026-11-30）：补 Sponsored 标注（定稿 §6.1，弹窗此前缺失）。
 * sponsored 可选属性，默认英文 "Sponsored"（= 词典 common.sponsored 的
 * en 值）；待协调人一行接线：lib/apps-strings.ts 的 getPopupStrings 扩展
 * 取 common.sponsored，[locale]/layout.tsx 经 DeferredExtras 传入——
 * 本包独占文件不含这两处，故先以英文兜底，非英文页在接线前显示英文，
 * 永不漏中文。
 */
export default function PopupAd({
  strings = DEFAULT_STRINGS,
  sponsored = DEFAULT_SPONSORED,
  onUnavailable,
}: {
  strings?: PopupStrings;
  sponsored?: string;
  /**
   * 2026-11-30 回归修复兜底：本组件挂载后自查发现弹窗不可用
   * （serve 返回空 / 会话内已展示 / 当日已抑制 / 查询失败）时调用
   * 一次，调用方（DeferredExtras）把本页切到浮条，避免弹窗与浮条双无。
   * 弹窗已展示后再关闭不触发（关闭是展示后的状态，不是不可用）。
   */
  onUnavailable?: () => void;
}) {
  const pathname = usePathname();
  const [ad, setAd] = useState<ServeAd | null>(null);
  const [visible, setVisible] = useState(false);
  const [closing, setClosing] = useState(false);
  const [dontShowToday, setDontShowToday] = useState(false);
  const [reducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const shownRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  // onUnavailable 只触发一次（同一挂载内不可用只报一次，避免切页重查时
  // 重复回调）；回调本身走 ref，不进入 effect 依赖（render 期不写 ref，
  // 赋值放 effect，避免 react-hooks/refs 报错）。
  const onUnavailableRef = useRef(onUnavailable);
  useEffect(() => {
    onUnavailableRef.current = onUnavailable;
  });
  const unavailableFiredRef = useRef(false);
  const reportUnavailable = useCallback(() => {
    if (unavailableFiredRef.current) return;
    unavailableFiredRef.current = true;
    onUnavailableRef.current?.();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const device = window.innerWidth < 768 ? "h5" : "pc";
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), POPUP_SERVE_TIMEOUT_MS);
    fetch(`/api/ads/popup/serve?path=${encodeURIComponent(pathname ?? "/")}&device=${device}&viewer=${encodeURIComponent(getOrCreateViewerToken())}`, { signal: controller.signal })
      .then((r) => r.json())
      .then((j: { ok: boolean; data?: { ad: ServeAd | null } }) => {
        if (cancelled) return;
        if (!j.ok || !j.data?.ad) {
          // 服务端判定本次不可展示（频控命中 / 无广告 / 排期外等）：
          // 通知调用方切浮条，不留双无。
          reportUnavailable();
          return;
        }
        const next = j.data.ad;
        if (suppressedThisSession(next.id) || suppressedToday(next.id)) {
          reportUnavailable();
          return;
        }
        setAd(next);
      })
      .catch((err: unknown) => {
        // 投放查询失败时不弹、不报错打扰用户；但通知调用方切浮条。
        if (cancelled) return;
        if (err instanceof Error && err.name === "AbortError") {
          console.warn("[jb8 ads] popup serve timeout, falling back to floating");
        }
        reportUnavailable();
      })
      .finally(() => window.clearTimeout(timer));
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [pathname, reportUnavailable]);

  const show = useCallback(() => {
    if (shownRef.current) return;
    shownRef.current = true;
    setVisible(true);
    if (ad) suppressThisSession(ad.id);
    void postEvent("impression");
  }, [ad]);

  useEffect(() => {
    if (!ad) return;
    const delayMs = Math.max(0, (ad.delay_seconds || 5) * 1000);
    if (ad.trigger === "immediate") {
      show();
      return;
    }
    if (ad.trigger === "scroll") {
      const onScroll = () => {
        if (window.scrollY > 300) {
          window.removeEventListener("scroll", onScroll);
          timerRef.current = window.setTimeout(show, Math.min(delayMs, 1000));
        }
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      // 已在页面下方时直接按延迟弹出。
      if (window.scrollY > 300) onScroll();
      return () => {
        window.removeEventListener("scroll", onScroll);
        if (timerRef.current) window.clearTimeout(timerRef.current);
      };
    }
    timerRef.current = window.setTimeout(show, delayMs);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [ad, show]);

  const close = useCallback(() => {
    if (!ad || closing) return;
    setClosing(true);
    void postEvent("close");
    // “今天不再显示”勾选时无论频次都写天级抑制；未勾选时沿用旧行为
    //（frequency=session 靠会话键，day/week 写天级抑制）。
    if (dontShowToday || ad.frequency !== "session") suppressToday(ad.id);
    const wait = reducedMotion ? 0 : 200;
    window.setTimeout(() => {
      setVisible(false);
      setAd(null);
    }, wait);
  }, [ad, closing, dontShowToday, reducedMotion]);

  const clickAd = useCallback(() => {
    if (!ad) return;
    void postEvent("click");
  }, [ad]);

  if (!ad || !visible) return null;

  const enterMs = reducedMotion ? 0 : 300;
  const exitMs = reducedMotion ? 0 : 200;
  const cardStyle: CSSProperties = {
    transitionDuration: `${closing ? exitMs : enterMs}ms`,
    opacity: closing ? 0 : 1,
    transform: closing ? "translateY(8px)" : "translateY(0)",
  };

  const media = ad.image_url ? (
    isVideo(ad.image_url) ? (
      <video
        src={ad.image_url}
        controls
        muted
        playsInline
        preload="metadata"
        className="max-h-64 w-full rounded-xl object-cover"
      />
    ) : (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={ad.image_url} alt={ad.title} loading="lazy" className="max-h-64 w-full rounded-xl object-cover" />
    )
  ) : null;

  const body = (
    <>
      <p className="text-[11px] font-medium tracking-wide text-slate-400">{sponsored}</p>
      <div className="mt-1 flex items-start justify-between gap-3">
        <h2 className="text-base font-semibold text-slate-100">{ad.title}</h2>
        <button
          type="button"
          onClick={close}
          aria-label={strings.close}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 text-lg leading-none text-slate-300 hover:bg-white/10"
        >
          ×
        </button>
      </div>
      {media ? <div className="mt-3">{media}</div> : null}
      {ad.body ? <p className="mt-3 text-sm leading-relaxed text-slate-300">{ad.body}</p> : null}
      {ad.target_url ? (
        <a
          href={ad.target_url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={clickAd}
          className="btn-primary mt-4 w-full"
        >
          {strings.learnMore}
        </a>
      ) : null}
      {ad.position === "center" ? (
        <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-slate-400">
          <input
            type="checkbox"
            checked={dontShowToday}
            onChange={(e) => setDontShowToday(e.target.checked)}
          />
          {strings.dontShowToday}
        </label>
      ) : null}
    </>
  );

  if (ad.position === "center") {
    return (
      <div
        role="dialog"
        aria-modal="false"
        aria-label={ad.title}
        className="pointer-events-none fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4"
        style={{ transitionDuration: `${closing ? exitMs : enterMs}ms`, opacity: closing ? 0 : 1 }}
      >
        <div
          className="card pointer-events-auto w-full max-w-md transition-all ease-out"
          style={cardStyle}
        >
          {body}
        </div>
      </div>
    );
  }

  return (
    <aside
      role="dialog"
      aria-label={ad.title}
      className="card fixed right-4 bottom-20 z-[90] w-[calc(100vw-2rem)] max-w-sm transition-all ease-out sm:right-6 sm:bottom-6"
      style={cardStyle}
    >
      {body}
    </aside>
  );
}
