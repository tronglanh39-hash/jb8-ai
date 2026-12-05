/**
 * 测试广告组实测（2026-11-28，用户决定：广告位全部开启，放一张测试广告）。
 * vitest + node:sqlite 内存 D1 替身 + migration-026-test-ads.sql。
 * 覆盖：创意文件内容（测试标识、无虚假优惠）、7 个广告位各一条有效投放
 *（serveAd / getAdForSlot / 社区横幅）、E 位仅移动端可投、F 位浮条专用
 *（全设备可投）、弹窗一条
 *（延迟 5 秒、每天 1 次、关闭后当天不再展示）、种子 SQL 幂等重放。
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

const HOME_URL = "https://jb8-ai.tronglanh39.workers.dev/zh-CN";
const BANNER_IMG = "https://jb8-ai.tronglanh39.workers.dev/ads/jb8-test-ad-banner.svg";
const CARD_IMG = "https://jb8-ai.tronglanh39.workers.dev/ads/jb8-test-ad-card.svg";

const apply = (file: string) =>
  db.exec(fs.readFileSync(path.join(process.cwd(), "database", file), "utf8"));

describe("测试广告投放（内存 D1 实测）", () => {
  // 广告总开关默认关闭（2026-12-03）：投放逻辑测试须显式开启，用完关回；
  // 开关本身的默认关闭行为由 tests/ads-shutdown.test.ts 断言。
  beforeEach(() => setAdsEnabled(true));
  afterEach(() => setAdsEnabled(false));
  beforeAll(async () => {
    apply("migration-003-v38.sql");
    apply("migration-007-locale-columns.sql");
    apply("migration-009-community-banner-slot.sql");
    apply("migration-026-test-ads.sql");
  });

  it("创意文件存在：JB8.ai 品牌测试图，印有测试标识，无虚假优惠文案", () => {
    for (const file of ["jb8-test-ad-banner.svg", "jb8-test-ad-card.svg"]) {
      const p = path.join(process.cwd(), "public/ads", file);
      expect(fs.existsSync(p)).toBe(true);
      const svg = fs.readFileSync(p, "utf8");
      expect(svg).toContain("测试广告");
      expect(svg).toContain("TEST");
      expect(svg).toContain("JB8");
      // 不冒充真实广告主、不写虚假优惠或收益承诺：只允许免责式出现。
      expect(svg).not.toContain("返佣");
      expect(svg).not.toContain("赚钱");
      expect(svg).toContain("无任何优惠或收益承诺");
      // 品牌色：深紫 / 蓝紫 + 低饱和金。
      expect(svg).toContain("#1b1440");
      expect(svg).toContain("#c9a86a");
    }
    const banner = fs.readFileSync(path.join(process.cwd(), "public/ads/jb8-test-ad-banner.svg"), "utf8");
    expect(banner).toContain('width="1200"');
    expect(banner).toContain('height="300"');
  });

  it("7 个广告位各有一条 active 测试活动 + 已审核测试素材，落地均为本站首页", async () => {
    const { serveAd } = await import("@/lib/ads");
    const d1 = (await import("./fake-d1")).makeD1(db);
    const slots = ["A", "B", "C", "D", "E", "F"] as const;
    for (const slot of slots) {
      const ad = await serveAd(d1 as never, slot, { locale: "zh-CN", device: "desktop" });
      if (slot === "E") {
        // E 只投移动端：桌面请求无投放。
        expect(ad).toBeNull();
        continue;
      }
      expect(ad, `slot ${slot} 应有测试投放`).not.toBeNull();
      expect(ad!.source).toBe("d1");
      expect(ad!.demo).toBeUndefined();
      expect(ad!.advertiser).toContain("测试");
      expect(ad!.title).toContain("测试广告");
      expect(ad!.targetUrl).toBe(HOME_URL);
      expect(ad!.imageUrl).toMatch(/^https:\/\/jb8-ai\.tronglanh39\.workers\.dev\/ads\/jb8-test-ad-(banner|card)\.svg$/);
    }
    const mobileE = await serveAd(d1 as never, "E", { locale: "zh-CN", device: "mobile" });
    expect(mobileE).not.toBeNull();
    expect(mobileE!.targetUrl).toBe(HOME_URL);
    expect(mobileE!.imageUrl).toBe(BANNER_IMG);
    // A / D 用卡片图，其余用横幅图。
    const a = await serveAd(d1 as never, "A", { locale: "zh-CN", device: "desktop" });
    expect(a!.imageUrl).toBe(CARD_IMG);
    const b = await serveAd(d1 as never, "B", { locale: "zh-CN", device: "desktop" });
    expect(b!.imageUrl).toBe(BANNER_IMG);
  });

  it("前台取数口径（lib/content）：A–F 均取到测试广告，链接为本站首页", async () => {
    const { getAdForSlot } = await import("@/lib/content");
    for (const slot of ["A", "B", "C", "D", "E", "F"] as const) {
      const ad = await getAdForSlot(slot, "zh-CN");
      expect(ad, `getAdForSlot(${slot}) 应有测试投放`).not.toBeNull();
      expect(ad!.advertiser).toContain("测试");
      expect(ad!.targetUrl).toBe(HOME_URL);
      expect(ad!.imageUrl).toMatch(/jb8-test-ad-(banner|card)\.svg$/);
    }
  });

  it("趣社区置顶横幅（COMMUNITY_BANNER）取到测试广告；活动暂停后取不到（P0-2 方案 A）", async () => {
    const { getCommunityBanner } = await import("@/lib/community");
    const d1 = (await import("./fake-d1")).makeD1(db);
    const banner = await getCommunityBanner(d1 as never, "zh-CN");
    expect(banner).not.toBeNull();
    expect(banner!.title).toContain("测试广告");
    expect(banner!.imageUrl).toBe(BANNER_IMG);
    expect(banner!.targetUrl).toBe(HOME_URL);
    expect(banner!.campaignId).toBe("camp-test-community-banner");
    // P0-2(a)：暂停活动后横幅不再投放（与线上 D1 同款 UPDATE）；素材与广告位行不动。
    db.exec("UPDATE ad_campaigns SET status = 'paused' WHERE id = 'camp-test-community-banner'");
    expect(await getCommunityBanner(d1 as never, "zh-CN")).toBeNull();
    // 恢复 active，避免影响后续测试。
    db.exec("UPDATE ad_campaigns SET status = 'active' WHERE id = 'camp-test-community-banner'");
    expect(await getCommunityBanner(d1 as never, "zh-CN")).not.toBeNull();
  });

  it("种子 SQL 幂等：重放一次不产生重复素材 / 活动", () => {
    apply("migration-026-test-ads.sql");
    const creatives = db.prepare("SELECT COUNT(*) AS n FROM ad_creatives WHERE id LIKE 'cr-test-%'").get() as { n: number };
    expect(creatives.n).toBe(7);
    const campaigns = db.prepare("SELECT COUNT(*) AS n FROM ad_campaigns WHERE id LIKE 'camp-test-%'").get() as { n: number };
    expect(campaigns.n).toBe(7);
    const slots = db.prepare("SELECT COUNT(*) AS n FROM ad_slots WHERE active = 1").get() as { n: number };
    expect(slots.n).toBeGreaterThanOrEqual(7);
  });

  it("弹窗：每种语言一条测试广告，延迟 5 秒、每天 1 次、位置 center、仅首页", async () => {
    const { resolveServe, recordPopupEvent, viewerHash } = await import("@/lib/popup");
    const d1 = (await import("./fake-d1")).makeD1(db);
    const rows = db.prepare("SELECT locale, position, delay_seconds, frequency, pages, devices, trigger, enabled FROM popup_ad WHERE enabled = 1").all() as Array<Record<string, unknown>>;
    expect(rows.map((r) => r.locale).sort()).toEqual(["en", "zh-CN"]);
    for (const r of rows) {
      expect(r.position).toBe("center");
      expect(r.delay_seconds).toBe(5);
      expect(r.frequency).toBe("day");
      expect(r.pages).toBe("home");
      expect(r.devices).toBe("all");
      expect(r.trigger).toBe("delay");
    }
    const first = await resolveServe(d1 as never, { pathname: "/zh-CN", device: "pc", ip: "203.0.113.7", ua: "test-agent/1.0" });
    expect(first.reason).toBe("ok");
    expect(first.ad).not.toBeNull();
    expect(first.ad!.title).toContain("TEST");
    expect(first.ad!.image_url).toBe(BANNER_IMG);
    expect(first.ad!.target_url).toContain("jb8-ai.tronglanh39.workers.dev/zh-CN");
    expect(first.ad!.position).toBe("center");
    expect(first.ad!.delay_seconds).toBe(5);
    // 展示一次后，同一访客当天再次请求应被频控挡住。
    const hash = await viewerHash("203.0.113.7", "test-agent/1.0");
    expect(await recordPopupEvent(d1 as never, { popupId: "popup", type: "impression", viewerHash: hash })).toBe(true);
    const second = await resolveServe(d1 as never, { pathname: "/zh-CN", device: "pc", ip: "203.0.113.7", ua: "test-agent/1.0" });
    expect(second.ad).toBeNull();
    expect(second.reason).toBe("frequency_limited");
    // 英文首页取到英文行。
    const en = await resolveServe(d1 as never, { pathname: "/en", device: "pc", ip: "203.0.113.8", ua: "test-agent/1.0" });
    expect(en.ad).not.toBeNull();
    expect(en.ad!.locale).toBe("en");
  });

  it("投放接口 /api/ads/serve：C 与 E 位可取到测试广告", async () => {
    const serve = await import("@/app/api/ads/serve/route");
    const get = async (q: string) => {
      const r = await serve.GET(new Request(`http://localhost/api/ads/serve${q}`));
      return { status: r.status, body: (await r.json()) as { ok: boolean; ad: { targetUrl: string; imageUrl: string } | null } };
    };
    const c = await get("?slot=C&locale=zh-CN&device=desktop");
    expect(c.status).toBe(200);
    expect(c.body.ad?.targetUrl).toBe(HOME_URL);
    const eMobile = await get("?slot=E&locale=zh-CN&device=mobile");
    expect(eMobile.status).toBe(200);
    expect(eMobile.body.ad?.imageUrl).toBe(BANNER_IMG);
    const eDesktop = await get("?slot=E&locale=zh-CN&device=desktop");
    expect(eDesktop.status).toBe(200);
    expect(eDesktop.body.ad).toBeNull();
  });
});
