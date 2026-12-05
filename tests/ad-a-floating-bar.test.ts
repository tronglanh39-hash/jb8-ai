/**
 * AD-A 底部悬浮广告条单元测试（2026-11-30，第二批 AD-A 包）。
 *
 * 覆盖（vitest + node 环境，无 jsdom，故只测纯逻辑与契约）：
 *  - lib/floating-ad.ts：关闭记忆值编解码、7 天窗口、后台天数校验 1–30、
 *    Cookie 双写串、弹窗当日抑制判定、路径语言、滚动触发、键盘判定、
 *    横屏判定、投放/曝光/点击请求体、同一会话同一创意只计一次曝光；
 *  - lib/popup.ts resolveFloatingBarGate（互斥门）：弹窗已配置且当日未
 *    展示 → 浮条不出现；当日已展示 → 浮条可出现；未配置弹窗 → 浮条可出现；
 *  - 契约（读文件断言）：globals.css 的 :root 变量
 *    --jb8-floating-bar-h（移动端紧凑单行 61px、桌面端 66px，2026-12-01
 *    懂球帝式收紧；此前移动端两行 109px）；app/layout.tsx viewport 含
 *    viewport-fit=cover 与 interactive-widget=resizes-content；
 *    DeferredExtras 挂载 FloatingAdClient 且经 popup/serve 判互斥；
 *    PopupAd 含 Sponsored 标注。
 *
 * 不在本文件断言（须 staging / 真机核验，见 docs/BATCH2_ADA_20261130.md）：
 *  - 组件真实渲染、滑入动画、触摸目标、键盘顶起、安全区留白、横屏、
 *    客服浮钮、跨页关闭记忆、弹窗与浮条同一会话只出现一种的端到端。
 */
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  FLOATING_AD_DISMISS_DAYS_DEFAULT,
  FLOATING_AD_DISMISS_DAYS_MAX,
  FLOATING_AD_DISMISS_DAYS_MIN,
  FLOATING_AD_FREQ_CAP_PER_DAY_DEFAULT,
  FLOATING_AD_SHOWN_COUNT_KEY,
  FLOATING_AD_SLOT,
  FLOATING_AD_STORAGE_KEY,
  buildClickBody,
  buildDismissCookie,
  buildDismissedValue,
  buildImpressionBody,
  buildServeUrl,
  buildShownCountCookie,
  createImpressionTracker,
  decideAdMode,
  isDismissedWithin,
  isKeyboardOpen,
  isPopupShownThisSession,
  isShortLandscape,
  localeFromPath,
  parseDismissedValue,
  parseShownCount,
  readShownCount,
  recordShown,
  resolveDismissDays,
  resolveFreqCap,
  shouldTriggerByScroll,
} from "@/lib/floating-ad";
import { resolveFloatingBarGate } from "@/lib/popup";
import { setAdsEnabled } from "@/lib/ads";

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");

describe("关闭记忆（localStorage + Cookie 双写，默认 7 天）", () => {
  it("编解码往返：值含时间戳与 creativeId", () => {
    const now = new Date("2026-11-30T12:00:00.000Z");
    const raw = buildDismissedValue("cr_abc", now);
    expect(parseDismissedValue(raw)).toEqual({
      dismissedAt: "2026-11-30T12:00:00.000Z",
      creativeId: "cr_abc",
    });
  });

  it("非法值解析为 null，不当作已关闭", () => {
    expect(parseDismissedValue(null)).toBeNull();
    expect(parseDismissedValue("")).toBeNull();
    expect(parseDismissedValue("not-json")).toBeNull();
    expect(parseDismissedValue(JSON.stringify({ dismissedAt: "nope", creativeId: "x" }))).toBeNull();
    expect(parseDismissedValue(JSON.stringify({ dismissedAt: "2026-11-30T00:00:00.000Z" }))).toBeNull();
  });

  it("7 天窗口内不再出现，第 8 天恢复", () => {
    const dismissedAt = new Date("2026-11-30T12:00:00.000Z");
    const raw = buildDismissedValue("cr_abc", dismissedAt);
    expect(isDismissedWithin(raw, 7, new Date("2026-12-03T12:00:00.000Z"))).toBe(true);
    expect(isDismissedWithin(raw, 7, new Date("2026-12-07T11:59:59.000Z"))).toBe(true);
    expect(isDismissedWithin(raw, 7, new Date("2026-12-07T12:00:00.000Z"))).toBe(false);
    expect(isDismissedWithin(raw, 7, new Date("2026-12-08T12:00:00.000Z"))).toBe(false);
  });

  it("关闭是整条级的：换创意也不在窗口内重现（creativeId 只用于归因）", () => {
    const raw = buildDismissedValue("cr_old", new Date("2026-11-30T12:00:00.000Z"));
    expect(isDismissedWithin(raw, 7, new Date("2026-12-01T12:00:00.000Z"))).toBe(true);
    expect(parseDismissedValue(raw)?.creativeId).toBe("cr_old");
  });

  it("未来时间戳不视为已关闭", () => {
    const raw = buildDismissedValue("cr_abc", new Date("2026-12-05T12:00:00.000Z"));
    expect(isDismissedWithin(raw, 7, new Date("2026-11-30T12:00:00.000Z"))).toBe(false);
  });

  it("Cookie 双写串：键、max-age=天数、path=/、SameSite=Lax", () => {
    const cookie = buildDismissCookie(
      FLOATING_AD_STORAGE_KEY,
      buildDismissedValue("cr_abc", new Date("2026-11-30T12:00:00.000Z")),
      7,
    );
    expect(cookie.startsWith(`${FLOATING_AD_STORAGE_KEY}=`)).toBe(true);
    expect(cookie).toContain("max-age=604800");
    expect(cookie).toContain("path=/");
    expect(cookie).toContain("SameSite=Lax");
  });
});

describe("后台可配天数（1–30，默认 7 天，非法回落）", () => {
  it("默认 7 天", () => {
    expect(FLOATING_AD_DISMISS_DAYS_DEFAULT).toBe(7);
    expect(FLOATING_AD_DISMISS_DAYS_MIN).toBe(1);
    expect(FLOATING_AD_DISMISS_DAYS_MAX).toBe(30);
  });

  it("数值夹在 [1, 30]，非数值回落默认", () => {
    expect(resolveDismissDays(7)).toBe(7);
    expect(resolveDismissDays("14")).toBe(14);
    expect(resolveDismissDays(0)).toBe(1);
    expect(resolveDismissDays(-3)).toBe(1);
    expect(resolveDismissDays(45)).toBe(30);
    expect(resolveDismissDays("abc")).toBe(7);
    expect(resolveDismissDays(undefined)).toBe(7);
    expect(resolveDismissDays(null)).toBe(7);
    expect(resolveDismissDays("")).toBe(7);
  });
});

describe("每日每用户上限（2026-11-30 第二阶段：客户端计数，默认 3 次/天）", () => {
  it("默认 3 次，下限 1，非法回落默认", () => {
    expect(FLOATING_AD_FREQ_CAP_PER_DAY_DEFAULT).toBe(3);
    expect(resolveFreqCap(3)).toBe(3);
    expect(resolveFreqCap("1")).toBe(1);
    expect(resolveFreqCap(0)).toBe(1);
    expect(resolveFreqCap(-2)).toBe(1);
    expect(resolveFreqCap(99)).toBe(99);
    expect(resolveFreqCap("abc")).toBe(3);
    expect(resolveFreqCap(undefined)).toBe(3);
    expect(resolveFreqCap(null)).toBe(3);
    expect(resolveFreqCap("")).toBe(3);
  });

  it("parseShownCount：格式错/跨天返回 null，当天计数正常解析", () => {
    const today = new Date().toISOString().slice(0, 10);
    expect(parseShownCount(null)).toBeNull();
    expect(parseShownCount("not-json")).toBeNull();
    expect(parseShownCount(JSON.stringify({ date: today, count: 2 }))).toEqual({ date: today, count: 2 });
    expect(parseShownCount(JSON.stringify({ date: "2020-01-01", count: 2 }))).toBeNull();
    expect(parseShownCount(JSON.stringify({ date: today, count: -1 }))).toBeNull();
  });

  it("readShownCount / recordShown：无存储时按 0 计，计数双写后可读，跨天归零", () => {
    // node 环境无 localStorage/document：函数内部 try/catch 兜底，返回 0。
    expect(readShownCount()).toBe(0);
    expect(recordShown()).toBe(1);
    expect(readShownCount()).toBe(0);
    expect(buildShownCountCookie(FLOATING_AD_SHOWN_COUNT_KEY, '{"date":"2026-11-30","count":1}')).toContain(
      "max-age=86400",
    );
  });
});

describe("出现时机 / 键盘 / 横屏（§6.2、§6.4）", () => {
  it("滚动超 120px 触发，120px 本身不触发", () => {
    expect(shouldTriggerByScroll(0)).toBe(false);
    expect(shouldTriggerByScroll(120)).toBe(false);
    expect(shouldTriggerByScroll(121)).toBe(true);
  });

  it("键盘判定：visualViewport 高度 < innerHeight × 0.75", () => {
    expect(isKeyboardOpen(500, 800)).toBe(true);
    expect(isKeyboardOpen(599, 800)).toBe(true);
    expect(isKeyboardOpen(600, 800)).toBe(false);
    expect(isKeyboardOpen(800, 800)).toBe(false);
  });

  it("横屏矮视口：高 < 500px 且宽 > 高时隐藏", () => {
    expect(isShortLandscape(800, 400)).toBe(true);
    expect(isShortLandscape(390, 844)).toBe(false);
    expect(isShortLandscape(800, 500)).toBe(false);
    expect(isShortLandscape(400, 400)).toBe(false);
  });

  it("路径取语言：/zh-CN、/en 命中，根路径与非法语言返回 null", () => {
    expect(localeFromPath("/zh-CN/")).toBe("zh-CN");
    expect(localeFromPath("/en/apps")).toBe("en");
    expect(localeFromPath("/ru")).toBe("ru");
    expect(localeFromPath("/")).toBeNull();
    expect(localeFromPath("/xx/")).toBeNull();
  });
});

describe("投放与统计请求体（经 serveAd / /api/ads/click / /api/ads/impression）", () => {
  it("投放走 slot F（浮条专用位，2026-11-30 第二阶段：不再复用 E），设备端明确传 mobile / desktop（不依赖不传不过滤的回退）", () => {
    expect(FLOATING_AD_SLOT).toBe("F");
    expect(buildServeUrl("zh-CN", "mobile")).toBe("/api/ads/serve?slot=F&locale=zh-CN&device=mobile");
    expect(buildServeUrl("en", "desktop")).toBe("/api/ads/serve?slot=F&locale=en&device=desktop");
  });

  it("曝光与点击体带 slot、campaignId 与创意 id", () => {
    const opts = { campaignId: "cmp_1", creativeId: "cr_1", locale: "zh-CN", device: "mobile" };
    expect(buildImpressionBody(opts)).toEqual({
      slot: "F",
      campaignId: "cmp_1",
      adId: "cr_1",
      locale: "zh-CN",
      device: "mobile",
    });
    expect(buildClickBody(opts)).toEqual({
      slot: "F",
      campaignId: "cmp_1",
      adId: "cr_1",
      locale: "zh-CN",
      device: "mobile",
    });
  });

  it("同一会话同一创意只计一次曝光，换创意重新计数", () => {
    const tracker = createImpressionTracker();
    expect(tracker.shouldCount("cr_1")).toBe(true);
    tracker.mark("cr_1");
    expect(tracker.shouldCount("cr_1")).toBe(false);
    expect(tracker.shouldCount("cr_2")).toBe(true);
  });
});

describe("互斥决策 decideAdMode（2026-11-30 回归修复：按页面重判）", () => {
  it("弹窗符合且当日未抑制、会话内未展示 → popup", () => {
    expect(decideAdMode({ id: "popup" }, false)).toBe("popup");
  });

  it("无广告 / 当日已抑制 / 会话内已展示 → floating", () => {
    expect(decideAdMode(null, false)).toBe("floating");
    expect(decideAdMode({ id: "popup" }, true)).toBe("floating");
    expect(decideAdMode(null, true)).toBe("floating");
  });

  it("isPopupShownThisSession：无 sessionStorage 时返回 false，不抛错", () => {
    expect(isPopupShownThisSession("popup")).toBe(false);
  });
});

describe("互斥门 resolveFloatingBarGate（lib/popup.ts）", () => {
  // 广告总开关默认关闭（2026-12-03）：互斥门经 resolveServe 判定，测试须显式开启，用完关回。
  beforeEach(() => setAdsEnabled(true));
  afterEach(() => setAdsEnabled(false));
  // 最小 D1 替身：按 SQL 区分 popup_ad 与 popup_events 查询。
  const makeDb = (opts: { popupRow: Record<string, unknown> | null; shownToday: boolean }) => {
    const prepare = (sql: string) => ({
      bind: () => ({
        first: async () => {
          if (sql.includes("FROM popup_ad")) return opts.popupRow;
          if (sql.includes("FROM popup_events")) return opts.shownToday ? { x: 1 } : null;
          return null;
        },
      }),
    });
    return { prepare } as unknown as Parameters<typeof resolveFloatingBarGate>[0];
  };

  const popupRow = {
    id: "popup",
    locale: "zh-CN",
    title: "t",
    body: "b",
    image_url: "",
    target_url: "https://example.com",
    utm: "",
    position: "bottom-right",
    delay_seconds: 5,
    frequency: "day",
    pages: "all",
    devices: "all",
    trigger: "delay",
    starts_at: null,
    ends_at: null,
    enabled: 1,
    created_at: "",
    updated_at: "",
  };

  it("弹窗已配置且当日未展示 → 浮条不出现", async () => {
    const gate = await resolveFloatingBarGate(makeDb({ popupRow, shownToday: false }), {
      pathname: "/zh-CN",
      device: "h5",
      ip: "1.2.3.4",
      ua: "test-agent/1.0",
    });
    expect(gate.popupWillShow).toBe(true);
    expect(gate.popupReason).toBe("ok");
  });

  it("弹窗当日已展示（服务端频控）→ 浮条可出现", async () => {
    const gate = await resolveFloatingBarGate(makeDb({ popupRow, shownToday: true }), {
      pathname: "/zh-CN",
      device: "h5",
      ip: "1.2.3.4",
      ua: "test-agent/1.0",
    });
    expect(gate.popupWillShow).toBe(false);
    expect(gate.popupReason).toBe("frequency_limited");
  });

  it("未配置弹窗 → 浮条可出现", async () => {
    const gate = await resolveFloatingBarGate(makeDb({ popupRow: null, shownToday: false }), {
      pathname: "/zh-CN",
      device: "h5",
      ip: "1.2.3.4",
      ua: "test-agent/1.0",
    });
    expect(gate.popupWillShow).toBe(false);
    expect(gate.popupReason).toBe("no_ad");
  });
});

describe("契约（读文件断言，防回归）", () => {
  it("globals.css 的 --jb8-floating-bar-h：移动端紧凑单行 61px、桌面端 66px（2026-12-01 懂球帝式收紧，含描边）", () => {
    const css = read("app/globals.css");
    expect(css).toContain("--jb8-floating-bar-h: 61px");
    expect(css).toContain("--jb8-floating-bar-h: 66px");
  });

  it("底部补偿用文档末尾占位 div（2026-12-02 遮挡修复）：.floating-ad-spacer 高 = 条高 + 底偏移 + 安全区，桌面端含 20px 底偏移；不用 html padding-bottom（Chromium 下不扩展滚动区，实测 delta 0）", () => {
    const css = read("app/globals.css");
    expect(css).toContain("--jb8-floating-bar-offset-bottom: 0px");
    expect(css).toContain("--jb8-floating-bar-offset-bottom: 20px");
    expect(css).toContain(".floating-ad-spacer");
    expect(css).toContain(
      "var(--jb8-floating-bar-h, 60px) + var(--jb8-floating-bar-offset-bottom, 0px)",
    );
    // 1px 裕量：页脚 fractional 高度会让末行压进条顶约 0.25px（390px e2e 实测）。
    expect(css).toContain("env(safe-area-inset-bottom, 0px) + 1px");
    const src = read("components/FloatingAdClient.tsx");
    expect(src).toContain("floating-ad-spacer");
    expect(src).toContain('aria-hidden="true"');
    // 根因：html padding-bottom 在 Chromium 下不扩展滚动区，禁止再用。
    expect(src).not.toContain("paddingBottom");
    expect(src).not.toContain('removeProperty("padding-bottom")');
  });

  it("FloatingAd 懂球帝式收紧：单行栅格 + 20px 小 × 在条右上角，触摸区 44×44（2026-12-01，2026-12-02 前端 P1 放大触摸区）", () => {
    const css = read("app/globals.css");
    expect(css).toContain('grid-template-areas: "thumb text cta chevron"');
    expect(css).not.toContain("floating-ad-close");
    const src = read("components/FloatingAd.tsx");
    expect(src).toContain("floating-ad-text");
    // 44px 按钮盒，20px 圆徽贴其右下角（视觉位置与原来完全一致）；
    // 旧锚点 -top-2.5 已随盒子放大而改为 -top-[34px]。
    expect(src).toContain("-top-[34px] end-2");
    expect(src).toContain("h-11 w-11");
    expect(src).toContain("h-5 w-5");
    expect(src).toContain("aria-label={strings.close}");
  });

  it("app/[locale]/layout.tsx viewport 含 viewport-fit=cover 与 interactive-widget=resizes-content", () => {
    // 2026-12-02 lang 修复（多根布局）：顶层 app/layout.tsx 已删除，viewport 现由
    // app/[locale]/layout.tsx 定义（app/(root)/layout.tsx 同款定义）。
    const layout = read("app/[locale]/layout.tsx");
    expect(layout).toContain('viewportFit: "cover"');
    expect(layout).toContain('interactiveWidget: "resizes-content"');
    expect(layout).toContain('width: "device-width"');
    // 不禁用用户缩放（无障碍）：viewport 对象里不设 maximumScale / userScalable
    //（注释里提到这两个词不算设置，故断言带冒号的赋值形式）。
    expect(layout).not.toContain("maximumScale:");
    expect(layout).not.toContain("userScalable:");
  });

  it("DeferredExtras 挂载 FloatingAdClient 且经 popup/serve 判互斥（按页面重判，无会话记忆）", () => {
    const src = read("components/DeferredExtras.tsx");
    expect(src).toContain("FloatingAdClient");
    expect(src).toContain("/api/ads/popup/serve");
    // 回归修复（2026-11-30）：决策走纯函数 decideAdMode，按页面重判；
    // 旧的会话记忆键已删除，mode 初始值恒为 "pending"（水合一致，
    // 渲染期不读 sessionStorage，避免 React #418）。
    expect(src).toContain("decideAdMode");
    expect(src).toContain("onUnavailable");
    expect(src).toContain('useState<AdMode>("pending")');
    expect(src).not.toContain("readStoredMode");
    // 旧会话记忆键已删除：代码里不再出现常量名（注释里提及旧键名不算）。
    expect(src).not.toContain("FLOATING_AD_SESSION_MODE_KEY");
    // 渲染期与决策期均不读写 sessionStorage（注释里提及旧键名不算）。
    expect(src).not.toContain("sessionStorage.getItem");
    expect(src).not.toContain("sessionStorage.setItem");
    expect(src).toContain("isPopupSuppressedToday");
    expect(src).toContain("isPopupShownThisSession");
  });

  it("PopupAd 不可用时经 onUnavailable 回调通知调用方切浮条", () => {
    const src = read("components/PopupAd.tsx");
    expect(src).toContain("onUnavailable");
    expect(src).toContain("reportUnavailable");
    expect(src).toContain("suppressedThisSession");
    expect(src).toContain("suppressedToday");
  });

  it("FloatingAdClient 经 serveAd 投放（slot E）且 CTA/曝光走 /api/ads/click、/api/ads/impression", () => {
    const src = read("components/FloatingAdClient.tsx");
    expect(src).toContain("buildServeUrl");
    expect(src).toContain("/api/ads/impression");
    expect(src).toContain("/api/ads/click");
    expect(src).toContain("jb8_floating_ad_dismissed_v1");
    expect(src).toContain("visualViewport");
  });

  it("FloatingAd 含 Sponsored 标注、× 关闭（44×44）、收起 chevron 与 rel sponsored", () => {
    const src = read("components/FloatingAd.tsx");
    expect(src).toContain("labels.sponsored");
    expect(src).toContain('rel="sponsored nofollow noopener"');
    expect(src).toContain("h-11 w-11");
    expect(src).toContain("aria-label={strings.close}");
    expect(src).toContain("aria-label={labels.collapse}");
    expect(src).toContain("aria-label={labels.expand}");
  });

  it("PopupAd 补了 Sponsored 标注", () => {
    const src = read("components/PopupAd.tsx");
    expect(src).toContain("Sponsored");
    expect(src).toContain("{sponsored}");
  });

  it("PopupAd：“今天不再显示”勾选后关闭写天级抑制；关闭 × 为 44px 触摸区（2026-12-02 前端 P1）", () => {
    const src = read("components/PopupAd.tsx");
    // close() 必须读 dontShowToday——此前只被 checkbox 读写，勾选与否行为相同。
    expect(src).toContain("dontShowToday || ad.frequency");
    expect(src).toContain("suppressToday(ad.id)");
    // 关闭 × 44×44（此前 px-2 py-0.5 约 20px，手机难关）。
    expect(src).toContain("h-11 w-11");
    expect(src).not.toContain("px-2 py-0.5");
  });
});
