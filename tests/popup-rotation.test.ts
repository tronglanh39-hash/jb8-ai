/**
 * 弹窗轮换实测（2026-11-30，Top-5 B-弹窗 + 4a 会话频次）。
 * vitest + node:sqlite 内存 D1 替身 + migration-003 + 007 + 059。
 * 覆盖：UTC 年积日 mod 4 选篇（连续 4 天各一篇）、ru 走 en 回退、
 * 当日 id 无行时回退旧 id='popup'、排期外不弹、session 频次不触发
 * 服务端 frequency_limited、resolveServe 返回 frequency 字段。
 */
import { describe, expect, it, vi, beforeAll, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { setAdsEnabled } from "@/lib/ads";

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

const { db } = await import("./fake-d1");

const apply = (file: string) =>
  db.exec(fs.readFileSync(path.join(process.cwd(), "database", file), "utf8"));

// 与 tests/popup.test.ts 同款路由调用 helper（事件路由只用 getDb()，无需 next/headers mock）。
const req = (url: string, init?: RequestInit) =>
  new Request(`http://localhost${url}`, { headers: { "User-Agent": "test-agent/1.0" }, ...init });
const json = (body: unknown, method = "POST", headers: Record<string, string> = {}) =>
  req("", {
    method,
    headers: { "Content-Type": "application/json", "User-Agent": "test-agent/1.0", ...headers },
    body: JSON.stringify(body),
  });
type CallBody = {
  ok: boolean;
  data?: Record<string, unknown>;
  error?: { code: string; message: string };
};
const call = async (res: Promise<Response>): Promise<{ status: number; body: CallBody; text: string }> => {
  const r = await res;
  const body = (await r.json()) as CallBody;
  return { status: r.status, body, text: "" };
};

const ROW =
  "INSERT OR REPLACE INTO popup_ad (id, locale, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled) VALUES (?, ?, ?, '', '', '', '', 'center', 5, ?, 'all', 'all', 'delay', '2026-11-30T00:00:00Z', '2027-05-28T00:00:00Z', 1)";

function seedRotation() {
  const ids = ["popup-asian", "popup-casinos", "popup-exchanges", "popup-adult"];
  for (const id of ids) {
    for (const locale of ["zh-CN", "en"]) {
      db.exec("BEGIN");
      db.prepare(ROW).run(id, locale, `${id} ${locale}`, "day");
      db.exec("COMMIT");
    }
  }
  // 旧单行（回滚用）。
  db.prepare(ROW).run("popup", "zh-CN", "legacy asian zh-CN", "day");
}

describe("弹窗轮换（UTC 年积日 mod 4）", () => {
  // 广告总开关默认关闭（2026-12-03）：投放逻辑测试须显式开启，用完关回。
  beforeEach(() => setAdsEnabled(true));
  afterEach(() => setAdsEnabled(false));
  beforeAll(async () => {
    apply("migration-003-v38.sql");
    apply("migration-007-locale-columns.sql");
    apply("migration-059-popup-frequency-session-20261130.sql");
    seedRotation();
  });

  it("popupIdForDate：2026-11-30 起连续 4 天各一篇，顺序 2/3/0/1", async () => {
    const lib = await import("@/lib/popup");
    // 2026-11-30 为年积日 334，334 % 4 = 2 → exchanges。
    expect(lib.popupIdForDate(new Date("2026-11-30T00:00:00Z"))).toBe("popup-exchanges");
    expect(lib.popupIdForDate(new Date("2026-12-01T12:00:00Z"))).toBe("popup-adult");
    expect(lib.popupIdForDate(new Date("2026-12-02T23:59:59Z"))).toBe("popup-asian");
    expect(lib.popupIdForDate(new Date("2026-12-03T00:00:00Z"))).toBe("popup-casinos");
    expect(lib.popupIdForDate(new Date("2026-12-04T00:00:00Z"))).toBe("popup-exchanges");
  });

  it("getPopupAdForDay：按日取行；ru 无行走 en 回退", async () => {
    const lib = await import("@/lib/popup");
    const d1 = (await import("./fake-d1")).makeD1(db);
    const asian = await lib.getPopupAdForDay(d1 as never, "zh-CN", new Date("2026-12-02T00:00:00Z"));
    expect(asian?.id).toBe("popup-asian");
    expect(asian?.title).toBe("popup-asian zh-CN");
    const ru = await lib.getPopupAdForDay(d1 as never, "ru", new Date("2026-12-02T00:00:00Z"));
    expect(ru?.id).toBe("popup-asian");
    expect(ru?.locale).toBe("en");
  });

  it("resolveServe：返回当日篇 + frequency 字段；排期外返回 null", async () => {
    const lib = await import("@/lib/popup");
    const d1 = (await import("./fake-d1")).makeD1(db);
    const r = await lib.resolveServe(d1 as never, {
      pathname: "/zh-CN",
      device: "pc",
      ip: "1.2.3.4",
      ua: "test-agent/1.0",
      now: new Date("2026-12-03T00:00:00Z"),
    });
    expect(r.ad?.id).toBe("popup-casinos");
    expect(r.ad?.frequency).toBe("day");
    expect(r.reason).toBe("ok");
    const out = await lib.resolveServe(d1 as never, {
      pathname: "/zh-CN",
      device: "pc",
      ip: "1.2.3.4",
      ua: "test-agent/1.0",
      now: new Date("2027-05-29T00:00:00Z"),
    });
    expect(out.ad).toBeNull();
    expect(out.reason).toBe("disabled_or_out_of_schedule");
  });

  it("缺陷 A 回归：事件路由按当日轮换 id 记录；同日二次 serve 被 frequency_limited", async () => {
    // 自保：删除行测试可能已删部分行；重种保证当日轮换行存在。
    seedRotation();
    const lib = await import("@/lib/popup");
    const d1 = (await import("./fake-d1")).makeD1(db);
    const route = await import("@/app/api/ads/popup/event/route");
    const todayId = lib.popupIdForDate(new Date());
    const ip = "5.6.7.8";
    const ua = "test-agent/1.0";
    const hash = await lib.viewerHash(ip, ua);
    // 同日尚未展示：serve 应返回当日篇。
    const before = await lib.resolveServe(d1 as never, { pathname: "/zh-CN", device: "pc", ip, ua });
    expect(before.ad?.id).toBe(todayId);
    expect(before.reason).toBe("ok");
    // 路由上报 impression：应记为当日轮换 id（缺陷 A 之前记为 'popup'）。
    const r1 = await call(route.POST(json({ type: "impression" }, "POST", { "x-forwarded-for": ip })));
    expect(r1.status).toBe(200);
    expect(r1.body.data?.recorded).toBe(true);
    const row = db
      .prepare("SELECT popup_id, type, viewer_hash FROM popup_events WHERE viewer_hash = ? AND type = 'impression' ORDER BY rowid DESC LIMIT 1")
      .get(hash) as { popup_id: string; type: string; viewer_hash: string } | undefined;
    expect(row?.popup_id).toBe(todayId);
    // 同日再 serve：服务端 1 次/天频控应拦截。
    const after = await lib.resolveServe(d1 as never, { pathname: "/zh-CN", device: "pc", ip, ua });
    expect(after.ad).toBeNull();
    expect(after.reason).toBe("frequency_limited");
    // 同日再上报一次：去重，应 recorded=false。
    const r2 = await call(route.POST(json({ type: "impression" }, "POST", { "x-forwarded-for": ip })));
    expect(r2.body.data?.recorded).toBe(false);
  });

  it("缺陷 A 配套：轮换 id 事件可被 day 频控查到；getPopupStatsTotal 汇总全 id", async () => {
    const lib = await import("@/lib/popup");
    const d1 = (await import("./fake-d1")).makeD1(db);
    // 2026-12-01（年积日 335，335 % 4 = 3）→ popup-adult；用显式 today 使断言与运行日期无关。
    const hash = await lib.viewerHash("9.9.9.9", "test-agent/1.0");
    expect(await lib.hasShownRecently(d1 as never, "popup-adult", hash, "day", "2026-12-01")).toBe(false);
    const ok1 = await lib.recordPopupEvent(d1 as never, { popupId: "popup-adult", type: "impression", viewerHash: hash, day: "2026-12-01" });
    expect(ok1).toBe(true);
    expect(await lib.hasShownRecently(d1 as never, "popup-adult", hash, "day", "2026-12-01")).toBe(true);
    // 汇总：上一测试 1 次曝光（当日轮换 id）+ 本测试 1 次 = 至少 2 次；popup_id='all'。
    const total = await lib.getPopupStatsTotal(d1 as never);
    expect(total.popup_id).toBe("all");
    expect(total.impressions).toBeGreaterThanOrEqual(2);
  });

  it("当日轮换 id 无行时回退旧 id='popup'；旧行也没有时返回 null", async () => {
    const lib = await import("@/lib/popup");
    const d1 = (await import("./fake-d1")).makeD1(db);
    db.exec("DELETE FROM popup_ad WHERE id = 'popup-exchanges'");
    const fell = await lib.getPopupAdForDay(d1 as never, "zh-CN", new Date("2026-11-30T00:00:00Z"));
    expect(fell?.id).toBe("popup");
    db.exec("DELETE FROM popup_ad WHERE id = 'popup'");
    const none = await lib.getPopupAdForDay(d1 as never, "zh-CN", new Date("2026-11-30T00:00:00Z"));
    expect(none).toBeNull();
  });

  it("hasShownRecently：session 频次永不拦截；day 频次仍拦截", async () => {
    const lib = await import("@/lib/popup");
    const d1 = (await import("./fake-d1")).makeD1(db);
    const hash = await lib.viewerHash("1.2.3.4", "test-agent/1.0");
    await lib.recordPopupEvent(d1 as never, { popupId: "popup-casinos", type: "impression", viewerHash: hash });
    expect(await lib.hasShownRecently(d1 as never, "popup-casinos", hash, "session")).toBe(false);
    expect(await lib.hasShownRecently(d1 as never, "popup-casinos", hash, "day")).toBe(true);
  });
});
