/**
 * JB8.ai — 底部悬浮广告条展示组件 AD-A（2026-11-30，第二批 AD-A 包）。
 *
 * 形态（定稿 §6.1，2026-12-01 懂球帝式收紧）：懂球帝式底部固定横条，
 * 紧凑单行（图标 + 粗标题 + 灰色副标题 + 右侧药丸 CTA）+ 收起 chevron；
 * 关闭 × 视觉为 20px 小圆徽，绝对定位在条右上角（半叠在条顶缘），
 * 触摸区 44×44（2026-12-02 前端 P1：按钮盒 44px，圆徽贴其右下角，
 * 视觉位置不变）。移动端
 * 全宽贴底、单行约 60px + 安全区；桌面端 720px 居中卡片、圆角 16px +
 * 阴影、单行 64px。标题与副标题各只一行（line-clamp-1，超长截断，
 * 与懂球帝参考一致）。深色表面（站内 #2b1b60/97 系，与 #050914 页底
 * 拉开区分）+ 亮色描边。
 * 本组件只负责渲染（无状态、无请求）：触发、关闭记忆、收起、键盘避让、
 * 频控与曝光统计全在 FloatingAdClient；互斥状态机在 DeferredExtras。
 *
 * 文案来源：× 的 aria-label 与 CTA 文案走词典（popup.close /
 * popup.learnMore，由 DeferredExtras 经 popupStrings 传入，十语言已覆盖，
 * vi 回落英文——与 getPopupStrings 同口径）；sponsored / collapse /
 * expand 三个标签暂用英文兜底（与 AdSlotClient 的 FALLBACK_LABELS 同模式），
 * 待协调人一行接线：lib/apps-strings.ts 扩展取词（common.sponsored、
 * leaderboard.collapse / expand）并经 [locale]/layout.tsx 传入，见报告。
 */
import { useEffect, useState, type CSSProperties } from "react";

export interface FloatingAdCreative {
  creativeId: string;
  campaignId: string;
  title: string;
  body: string;
  imageUrl: string;
  targetUrl: string;
  advertiser: string;
}

/** × 与 CTA 由父级经 popupStrings 传入（词典）；其余三标签待接线，见文件头。 */
export interface FloatingAdStrings {
  close: string;
  learnMore: string;
}

export interface FloatingAdLabels {
  /** common.sponsored（十语言词典已有，待接线）。 */
  sponsored: string;
  /** leaderboard.collapse（十语言词典已有，待接线）。 */
  collapse: string;
  /** leaderboard.expand（十语言词典已有，待接线）。 */
  expand: string;
}

/** 英文兜底 = 词典 en 值；非英文页在接线完成前显示英文，永不漏中文。 */
export const FLOATING_AD_FALLBACK_LABELS: FloatingAdLabels = {
  sponsored: "Sponsored",
  collapse: "Collapse",
  expand: "Expand",
};

// 浮条底色（AD-A）：比页面底 #050914 更亮的紫面 + 描边/阴影，与页面底色
// 拉开区分（2026-11-30 缺陷修复前为 rgba(27,16,56,0.95)，与页底接近、
// 手机上几乎看不出是一条广告）。
const BAR_BG = "rgba(43, 27, 96, 0.97)";

export default function FloatingAd({
  ad,
  strings,
  labels = FLOATING_AD_FALLBACK_LABELS,
  collapsed,
  barRef,
  onClose,
  onCollapse,
  onExpand,
  onCtaClick,
}: {
  ad: FloatingAdCreative;
  strings: FloatingAdStrings;
  labels?: FloatingAdLabels;
  /** 收起后只渲染右下角 44px 圆形浮钮（§6.3，仅会话内有效）。 */
  collapsed: boolean;
  /** 父级挂 IntersectionObserver（阈值 0.5，同一会话同一创意只计一次曝光）。 */
  barRef: (el: HTMLElement | null) => void;
  onClose: () => void;
  onCollapse: () => void;
  onExpand: () => void;
  /** CTA 点击：父级先 POST /api/ads/click 再放行跳转（AdSlotClient 同模式）。 */
  onCtaClick: () => void;
}) {
  // 滑入：250ms ease-out（§6.2）；尊重 prefers-reduced-motion。
  // 初次挂载经 rAF 置 entered（回调内 setState，非 effect 体内同步调用）；
  // 收起（collapsed=true）时本组件改渲染浮钮，条卸载；重新展开时
  // FloatingAdClient 换 key 重挂本组件，entered 复位，滑入重新播放。
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(raf);
  }, [collapsed]);

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onExpand}
        aria-label={labels.expand}
        className="fixed end-4 bottom-[calc(16px+env(safe-area-inset-bottom,0px))] z-[80] flex h-11 w-11 items-center justify-center rounded-full shadow-xl shadow-black/50 transition hover:bg-[#2d1b69] motion-reduce:transition-none"
        style={{ background: BAR_BG, color: "#ffffff" }}
      >
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="M5 12.5 10 7.5l5 5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    );
  }

  const barStyle: CSSProperties = {
    background: BAR_BG,
    // 安全区：env() 生效的前提是 viewport-fit=cover（三根布局已补）；
    // constant() 回退只覆盖 iOS 11.0–11.2，现代浏览器 env() 带 0px 兜底即可。
    paddingBottom: "env(safe-area-inset-bottom, 0px)",
    transform: entered ? "translateY(0)" : "translateY(110%)",
    opacity: entered ? 1 : 0,
    transition: "transform 250ms ease-out, opacity 250ms ease-out",
  };

  // 缩略图（2026-11-30 缺陷修复）：亮底白底 + object-contain 全图可见，
  // 不再 object-cover 裁暗角——深色横图封面（如亚洲 Top-5 封面）在 40px
  // 裁切后只剩一小块暗色、字完全看不清；白底衬托后金色标题可读。
  const icon = ad.imageUrl ? (
    <span className="floating-ad-thumb flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white ring-1 ring-white/25 md:h-11 md:w-11">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={ad.imageUrl} alt="" loading="lazy" className="h-full w-full object-contain" />
    </span>
  ) : (
    <span
      aria-hidden="true"
      className="floating-ad-thumb flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-white/10 text-base font-bold text-white md:h-11 md:w-11"
    >
      {(ad.title || ad.advertiser || "J").slice(0, 1)}
    </span>
  );

  return (
    <div className="fixed inset-x-0 bottom-0 z-[80] md:inset-x-auto md:bottom-5 md:left-1/2 md:w-[calc(100%-48px)] md:max-w-[720px] md:-translate-x-1/2">
      <aside
        ref={barRef}
        role="region"
        aria-label={ad.title}
        className="relative w-full border-t border-white/25 shadow-[0_-8px_30px_rgba(0,0,0,0.55)] md:rounded-2xl md:border md:border-white/15 md:shadow-2xl md:shadow-black/50"
        style={barStyle}
      >
        {/* 关闭 ×（2026-12-01 懂球帝式收紧）：视觉仍是 20px 小圆徽，
            半叠在条顶缘；触摸区放大到 44×44（2026-12-02 前端 P1）——
            按钮盒 44px，圆徽贴在其右下角（视觉位置与原来完全一致，
            底缘在条顶 +10px）；触摸区向上/左延伸，不盖住条内收起
            chevron（其顶缘在条顶 +8px），也不伸出视口右缘。 */}
        <button
          type="button"
          onClick={onClose}
          aria-label={strings.close}
          className="group absolute -top-[34px] end-2 z-10 flex h-11 w-11 items-end justify-end"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-xs leading-none text-white ring-1 ring-white/30 shadow-lg transition group-hover:bg-black/90 motion-reduce:transition-none">
            ×
          </span>
        </button>
        {/* 紧凑单行栅格（见 app/globals.css .floating-ad-grid）：图标 +
            文案（标题/副标题上下叠放，各一行）+ CTA + 收起 chevron；
            桌面端同一栅格。 */}
        <div className="floating-ad-grid px-3 py-2 md:h-16 md:px-4 md:py-0">
          {icon}
          <div className="floating-ad-text min-w-0">
            <p className="line-clamp-1 min-w-0 text-[15px] leading-snug font-semibold text-white md:text-base">
              {ad.title}
            </p>
            <p className="mt-0.5 line-clamp-1 min-w-0 text-xs leading-snug text-white/70">
              <span className="text-[11px] font-medium text-white/60">{labels.sponsored}</span>
              {ad.body ? <span> · {ad.body}</span> : null}
            </p>
          </div>
          <a
            href={ad.targetUrl}
            target="_blank"
            rel="sponsored nofollow noopener"
            onClick={onCtaClick}
            className="floating-ad-cta inline-flex h-9 max-w-[120px] shrink-0 items-center justify-center justify-self-end truncate rounded-full bg-amber-400 px-4 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 motion-reduce:transition-none md:h-10 md:px-5 max-[359px]:max-w-[76px] max-[359px]:px-3"
          >
            {strings.learnMore}
          </a>
          <button
            type="button"
            onClick={onCollapse}
            aria-label={labels.collapse}
            className="floating-ad-collapse flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white motion-reduce:transition-none"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path
                d="M5 7.5 10 12.5l5-5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </aside>
    </div>
  );
}
