/**
 * 弹窗 viewer token 单元测试（2026-12-01 悬浮条/弹窗挂载修复）：
 * 根因——弹窗服务端频控按 IP+UA 哈希识别 viewer；云端浏览器、NAT、
 * CGNAT、办公室网络等共享出口 IP 时，一个浏览器的 1 次曝光会把同一
 * 出口 IP 下所有浏览器当天的弹窗都拦住（frequency_limited），前端
 * 兜底浮条又因自身取数/本地计数问题同样不出现，造成双无。
 * 修复——客户端每个浏览器一个随机 viewer token（localStorage + Cookie
 * 双写，见 lib/floating-ad.ts getOrCreateViewerToken），服务端频控改按
 * token 哈希计（见 lib/popup.ts viewerHashForRequest）；频控规则本身
 * 不变（仍每天 1 次，按 viewer 计），只修 viewer 的识别方式。
 *
 * 覆盖：
 *  - token 哈希与 IP+UA 哈希分属不同命名空间，永不碰撞；
 *  - 无 token 时回退 IP+UA（老客户端 / 直接调接口兼容）；
 *  - 同一 IP+UA 下两个不同 token 互不干扰（A 曝光后 B 仍可弹）；
 *  - 同一 token 曝光后再次请求被频控拦住（1 次/天仍生效）；
 *  - token 曝光不影响无 token 请求（命名空间隔离，双向）；
 *  - getOrCreateViewerToken：同一浏览器内稳定、持久化到 localStorage、
 *    已有 token 时不重新生成、存储不可用时仍能生成可用值。
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import {
  recordPopupEvent,
  resolveServe,
  viewerHash,
  viewerHashForRequest,
  viewerTokenHash,
} from "@/lib/popup";
import { setAdsEnabled } from "@/lib/ads";
import { getOrCreateViewerToken, VIEWER_TOKEN_KEY } from "@/lib/floating-ad";
import type { D1Like } from "@/lib/d1";

const NOW = new Date("2026-12-01T12:00:00Z"); // 当天轮换 id = popup-adult
const TODAY = "2026-12-01";

const popupRow = {
  id: "popup-adult",
  locale: "zh-CN",
  title: "t",
  body: "b",
  image_url: "",
  target_url: "https://example.com",
  utm: "",
  position: "center",
  delay_seconds: 5,
  frequency: "day",
  pages: "all",
  devices: "all",
  trigger: "delay",
  starts_at: "2026-11-30",
  ends_at: "2027-05-28",
  enabled: 1,
  created_at: "",
  updated_at: "",
};

/** 有状态的最小 D1 替身：popup_ad 固定一行；popup_events 用 Set 记录。 */
function makeDb() {
  const events = new Set<string>(); // `${popupId}|${type}|${hash}|${day}`
  const prepare = (sql: string) => ({
    bind: (...args: unknown[]) => ({
      first: async () => {
        if (sql.includes("FROM popup_ad")) return popupRow as never;
        if (sql.includes("FROM popup_events")) {
          if (sql.includes("day >= ?")) {
            // hasShownRecently：(popupId, hash, since)，type 固定 impression。
            const [popupId, hash, since] = args as [string, string, string];
            for (const key of events) {
              const [p, t, h, d] = key.split("|");
              if (p === popupId && t === "impression" && h === hash && d >= since) return { x: 1 };
            }
            return null;
          }
          // recordPopupEvent 去重检查：(popupId, type, hash, day)。
          const [popupId, type, hash, day] = args as [string, string, string, string];
          return events.has(`${popupId}|${type}|${hash}|${day}`) ? { x: 1 } : null;
        }
        return null;
      },
      run: async () => {
        if (sql.startsWith("INSERT INTO popup_events")) {
          const [, popupId, type, hash, day] = args as [string, string, string, string, string, string];
          events.add(`${popupId}|${type}|${hash}|${day}`);
        }
        return { success: true };
      },
      all: async () => ({ results: [] }),
    }),
    first: async () => null,
    all: async () => ({ results: [] }),
    run: async () => ({ success: true }),
  });
  return { prepare } as unknown as D1Like;
}

const baseOpts = {
  pathname: "/zh-CN",
  device: "pc",
  ip: "203.0.113.7", // 模拟共享出口 IP
  ua: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0",
  now: NOW,
};

describe("viewer 哈希命名空间", () => {
  it("token 哈希与 IP+UA 哈希不同（前缀隔离，永不碰撞）", async () => {
    const tokenHash = await viewerTokenHash("some-token");
    const ipHash = await viewerHash("203.0.113.7", "Mozilla/5.0");
    expect(tokenHash).not.toBe(ipHash);
    expect(tokenHash.length).toBeGreaterThan(0);
    expect(ipHash.length).toBeGreaterThan(0);
  });

  it("viewerHashForRequest：有 token 用 token，无 token 回退 IP+UA", async () => {
    expect(await viewerHashForRequest("1.2.3.4", "ua", "tok-1")).toBe(await viewerTokenHash("tok-1"));
    expect(await viewerHashForRequest("1.2.3.4", "ua", "")).toBe(await viewerHash("1.2.3.4", "ua"));
    expect(await viewerHashForRequest("1.2.3.4", "ua", null)).toBe(await viewerHash("1.2.3.4", "ua"));
    expect(await viewerHashForRequest("1.2.3.4", "ua")).toBe(await viewerHash("1.2.3.4", "ua"));
    expect(await viewerHashForRequest("1.2.3.4", "ua", "  ")).toBe(await viewerHash("1.2.3.4", "ua"));
  });
});

describe("resolveServe 按 token 计频控（共享出口 IP 场景）", () => {
  // 广告总开关默认关闭（2026-12-03）：投放逻辑测试须显式开启，用完关回。
  beforeEach(() => setAdsEnabled(true));
  afterEach(() => setAdsEnabled(false));
  it("同一 IP+UA 下两个不同 token 互不干扰：A 曝光后 B 仍可弹", async () => {
    const db = makeDb();
    // A 浏览器先曝光。
    const hashA = await viewerHashForRequest(baseOpts.ip, baseOpts.ua, "token-browser-A");
    expect(await recordPopupEvent(db, { popupId: "popup-adult", type: "impression", viewerHash: hashA, day: TODAY })).toBe(true);
    // A 再请求：被频控拦住。
    const againA = await resolveServe(db, { ...baseOpts, viewerToken: "token-browser-A" });
    expect(againA.ad).toBeNull();
    expect(againA.reason).toBe("frequency_limited");
    // B 浏览器（同一出口 IP、同一 UA、不同 token）：不受 A 影响，仍可弹。
    const firstB = await resolveServe(db, { ...baseOpts, viewerToken: "token-browser-B" });
    expect(firstB.ad).not.toBeNull();
    expect(firstB.reason).toBe("ok");
  });

  it("无 token 时回退 IP+UA：同一 IP+UA 曝光后再次请求被拦（老行为不变）", async () => {
    const db = makeDb();
    const hash = await viewerHash(baseOpts.ip, baseOpts.ua);
    expect(await recordPopupEvent(db, { popupId: "popup-adult", type: "impression", viewerHash: hash, day: TODAY })).toBe(true);
    const again = await resolveServe(db, { ...baseOpts });
    expect(again.ad).toBeNull();
    expect(again.reason).toBe("frequency_limited");
  });

  it("token 曝光不影响无 token 请求（命名空间隔离）", async () => {
    const db = makeDb();
    const hashA = await viewerHashForRequest(baseOpts.ip, baseOpts.ua, "token-browser-A");
    await recordPopupEvent(db, { popupId: "popup-adult", type: "impression", viewerHash: hashA, day: TODAY });
    // 无 token 请求走 IP+UA 哈希，与 token 哈希不同，不被拦。
    const noToken = await resolveServe(db, { ...baseOpts });
    expect(noToken.ad).not.toBeNull();
    expect(noToken.reason).toBe("ok");
  });

  it("无 token 曝光不影响带 token 请求（命名空间隔离，反向）", async () => {
    const db = makeDb();
    const hash = await viewerHash(baseOpts.ip, baseOpts.ua);
    await recordPopupEvent(db, { popupId: "popup-adult", type: "impression", viewerHash: hash, day: TODAY });
    const withToken = await resolveServe(db, { ...baseOpts, viewerToken: "token-browser-A" });
    expect(withToken.ad).not.toBeNull();
    expect(withToken.reason).toBe("ok");
  });
});

describe("getOrCreateViewerToken（lib/floating-ad.ts）", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubStorage() {
    const ls = new Map<string, string>();
    let cookie = "";
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => (ls.has(k) ? ls.get(k)! : null),
      setItem: (k: string, v: string) => {
        ls.set(k, v);
      },
      removeItem: (k: string) => {
        ls.delete(k);
      },
    });
    vi.stubGlobal(
      "document",
      {},
    );
    Object.defineProperty(globalThis.document, "cookie", {
      get: () => cookie,
      set: (v: string) => {
        cookie = v;
      },
      configurable: true,
    });
    return { ls, getCookie: () => cookie };
  }

  it("同一浏览器内多次调用返回同一个 token，且写进 localStorage", () => {
    const { ls, getCookie } = stubStorage();
    const a = getOrCreateViewerToken();
    const b = getOrCreateViewerToken();
    expect(a).toBe(b);
    expect(a.length).toBeGreaterThan(0);
    expect(ls.get(VIEWER_TOKEN_KEY)).toBe(a);
    expect(getCookie()).toContain(`${VIEWER_TOKEN_KEY}=`);
  });

  it("localStorage 已有 token 时直接复用，不重新生成", () => {
    const { ls } = stubStorage();
    ls.set(VIEWER_TOKEN_KEY, "existing-token-123");
    expect(getOrCreateViewerToken()).toBe("existing-token-123");
  });

  it("localStorage 不可用时仍能生成可用 token（不抛错）", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    });
    vi.stubGlobal("document", { cookie: "" });
    const token = getOrCreateViewerToken();
    expect(typeof token).toBe("string");
    expect(token.length).toBeGreaterThan(0);
  });
});
