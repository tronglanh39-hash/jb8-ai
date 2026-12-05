/**
 * C 组翻译修复实测（vitest + node:sqlite 内存 D1 替身）。
 * 加载 database/d1-schema.sql + migration-003-v38.sql +
 * migration-006-platform-rewards.sql + migration-007-locale-columns.sql。
 * 覆盖：D-01 通知本地化、D-02 社区重定向 ?fallback=1、
 * E-01 官方帖按语言过滤与隐藏、D-06 弹窗按语言取、
 * docs/i18n-patch-c.json 完整性、社区错误码映射（中文 message 永不原样显示）、
 * 目标文件去注释后无残留中文硬编码（AdSlotClient / BannerAd / 社区 aria-label）。
 * G7 社区分类管理：后台分类 CRUD API（增删改名、排序、显隐）+ 前台按后台配置渲染
 * （列表页导航、详情页分类名、发帖校验），已有帖子不受显隐/删除守卫影响。
 */
import { describe, expect, it, vi, beforeAll, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { setAdsEnabled } from "@/lib/ads";

const mockState = vi.hoisted(() => ({ acceptLanguage: "" }));

vi.mock("@opennextjs/cloudflare", async () => {
  const m = await import("./fake-d1");
  return { getCloudflareContext: () => ({ env: { DB: m.makeD1(m.db) } }) };
});

vi.mock("next/headers", async () => {
  const m = await import("./fake-d1");
  return {
    cookies: async () => ({
      get: (name: string) => {
        const v = m.cookieJar.get(name);
        return v === undefined ? undefined : { value: v };
      },
      set: (name: string, value: string, opts?: { maxAge?: number }) => {
        if (opts?.maxAge === 0) m.cookieJar.delete(name);
        else m.cookieJar.set(name, value);
      },
    }),
    headers: async () => ({
      get: (name: string) =>
        name.toLowerCase() === "accept-language" ? mockState.acceptLanguage || null : null,
    }),
  };
});

// next/navigation：redirect 抛带 URL 的错，供断言重定向目标。
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

// app/[locale]/layout 会 import rtl.css，测试里只用 asLocale（= normalizeLocale）。
vi.mock("@/app/[locale]/layout", () => ({
  asLocale: (value: string) =>
    ["zh-CN", "en", "ja", "ko", "zh-TW", "th", "es", "fr", "ar"].includes(value) ? value : "zh-CN",
}));

const { db, cookieJar, makeD1 } = await import("./fake-d1");

const CJK = /[\u4e00-\u9fff]/;
const LOCALES = ["zh-CN", "en", "ja", "ko", "zh-TW", "th", "es", "fr", "ar"] as const;

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");
}

async function redirectUrl(fn: () => Promise<unknown>): Promise<string | null> {
  try {
    await fn();
    return null;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const m = msg.match(/^NEXT_REDIRECT:(.+)$/);
    if (m) return m[1];
    throw e;
  }
}

describe("C 组翻译修复（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-006-platform-rewards.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-007-locale-columns.sql"), "utf8"));
    // 059（2026-11-30，第二阶段）：popup_ad.frequency CHECK 拓宽到 session；
    // validatePopupInput 默认 frequency='session'，无 059 时 upsert 触 CHECK 失败。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-059-popup-frequency-session-20261130.sql"), "utf8"));
  });

  describe("D-01 通知本地化", () => {
    it("localizedNotifText：9 语言 × 4 种通知，非中文语言无中文；中/繁体中文正确", async () => {
      const lib = await import("@/lib/user-auth");
      for (const locale of LOCALES) {
        for (const kind of ["welcome", "newSession", "passwordChanged", "deleteRequest"] as const) {
          const text = await lib.localizedNotifText(kind, locale);
          expect(text.title.length).toBeGreaterThan(0);
          expect(text.body.length).toBeGreaterThan(0);
          if (locale === "zh-CN" || locale === "zh-TW") {
            expect(CJK.test(text.title)).toBe(true);
          } else if (locale === "ja") {
            // 日语正文含汉字是合法的：断言标题与正文含假名（确为日语，非中文）
            expect(/[\u3040-\u30ff]/.test(text.title)).toBe(true);
            expect(/[\u3040-\u30ff]/.test(text.body)).toBe(true);
          } else {
            expect(CJK.test(text.title)).toBe(false);
            expect(CJK.test(text.body)).toBe(false);
          }
        }
      }
      expect((await lib.localizedNotifText("welcome", "zh-CN")).title).toBe("欢迎加入 JB8.ai");
      expect((await lib.localizedNotifText("welcome", "en")).title).toBe("Welcome to JB8.ai");
      // zh-TW：补丁未并入 locales 前取中文 fallback（简体，与既有 t() 约定一致）；
      // 并入后取字典繁体值。两种都是中文，对繁体用户正确；补丁值另在下文断言。
      const twTitle = (await lib.localizedNotifText("welcome", "zh-TW")).title;
      expect(["歡迎加入 JB8.ai", "欢迎加入 JB8.ai"]).toContain(twTitle);
      const patch = JSON.parse(
        fs.readFileSync(path.join(process.cwd(), "docs/i18n-patch-c.json"), "utf8"),
      ) as Record<string, Record<string, Record<string, string>>>;
      expect(patch["zh-TW"].notifications.welcomeTitle).toBe("歡迎加入 JB8.ai");
    // 30s：用例内动态 import lib/user-auth，全量并行负载下转换偶超默认 5s，断言本身不变。
    }, 30000);

    it("注册：显式 locale=en → 英文欢迎通知；locale=ko → 英文兜底（无中文）；默认 → 中文", async () => {
      const lib = await import("@/lib/user-auth");
      const d1 = makeD1(db) as never;
      const en = await lib.registerUser(d1, { email: "c-en@test.local", password: "Test1234", displayName: "EN" }, "", "en");
      expect("user" in en).toBe(true);
      const ko = await lib.registerUser(d1, { email: "c-ko@test.local", password: "Test1234", displayName: "KO" }, "", "ko");
      expect("user" in ko).toBe(true);
      const zh = await lib.registerUser(d1, { email: "c-zh@test.local", password: "Test1234", displayName: "ZH" });
      expect("user" in zh).toBe(true);
      const rows = db
        .prepare("SELECT title, body FROM notifications ORDER BY created_at ASC")
        .all() as Array<{ title: string; body: string }>;
      const byEmail = (email: string) => {
        const u = db.prepare("SELECT id FROM users WHERE provider_id = ?").get(email) as { id: string };
        return db.prepare("SELECT title, body FROM notifications WHERE user_id = ?").get(u.id) as {
          title: string;
          body: string;
        };
      };
      expect(byEmail("c-en@test.local").title).toBe("Welcome to JB8.ai");
      expect(CJK.test(byEmail("c-ko@test.local").title)).toBe(false);
      expect(CJK.test(byEmail("c-ko@test.local").body)).toBe(false);
      expect(byEmail("c-zh@test.local").title).toBe("欢迎加入 JB8.ai");
      expect(rows.length).toBeGreaterThanOrEqual(3);
    });

    it("改密与注销：locale=en → 英文通知", async () => {
      const lib = await import("@/lib/user-auth");
      const d1 = makeD1(db) as never;
      const r = await lib.registerUser(d1, { email: "c-pw@test.local", password: "Test1234", displayName: "PW" }, "", "en");
      expect("user" in r).toBe(true);
      const userId = (r as { user: { id: string } }).user.id;
      const changed = await lib.changePassword(d1, userId, "Test1234", "NewPass123", undefined, "en");
      expect(changed).toEqual({ ok: true });
      const titles = (db.prepare("SELECT title FROM notifications WHERE user_id = ? ORDER BY created_at ASC").all(userId) as Array<{ title: string }>).map((x) => x.title);
      expect(titles).toContain("Password changed");
      const u = (await lib.registerUser(d1, { email: "c-del@test.local", password: "Test1234", displayName: "DEL" }, "", "en")) as { user: { id: string; email: string; display_name: string; avatar_url: string; bio: string; provider: string; status: string; created_at: string } };
      await lib.requestAccountDeletion(d1, u.user, "test", "en");
      const delTitles = (db.prepare("SELECT title FROM notifications WHERE user_id = ?").all(u.user.id) as Array<{ title: string }>).map((x) => x.title);
      expect(delTitles).toContain("Account deletion request submitted");
    });

    it("登录异地提醒：过期会话后重新登录 → 英文提醒", async () => {
      const lib = await import("@/lib/user-auth");
      const d1 = makeD1(db) as never;
      const r = await lib.registerUser(d1, { email: "c-login@test.local", password: "Test1234", displayName: "LG" }, "", "en");
      const userId = (r as { user: { id: string } }).user.id;
      await lib.createUserSession(d1, userId);
      db.exec(`UPDATE user_sessions SET expires_at = '2000-01-01T00:00:00.000Z' WHERE user_id = '${userId}'`);
      const logged = await lib.loginUser(d1, { email: "c-login@test.local", password: "Test1234", ip: "1.2.3.4", ua: "t", locale: "en" });
      expect("user" in logged).toBe(true);
      const titles = (db.prepare("SELECT title FROM notifications WHERE user_id = ? ORDER BY created_at DESC").all(userId) as Array<{ title: string }>).map((x) => x.title);
      expect(titles).toContain("New session sign-in alert");
    });

    it("resolveUserLocale：显式 > Cookie > Accept-Language > 默认 zh-CN", async () => {
      const lib = await import("@/lib/user-auth");
      cookieJar.delete("jb8-locale");
      mockState.acceptLanguage = "";
      expect(await lib.resolveUserLocale("ja")).toBe("ja");
      cookieJar.set("jb8-locale", "fr");
      expect(await lib.resolveUserLocale()).toBe("fr");
      cookieJar.delete("jb8-locale");
      mockState.acceptLanguage = "ko-KR,ko;q=0.9,en;q=0.8";
      expect(await lib.resolveUserLocale()).toBe("ko");
      mockState.acceptLanguage = "zh-TW,zh;q=0.9";
      expect(await lib.resolveUserLocale()).toBe("zh-TW");
      mockState.acceptLanguage = "de-DE,de;q=0.9";
      expect(await lib.resolveUserLocale()).toBe("en");
      mockState.acceptLanguage = "";
      expect(await lib.resolveUserLocale()).toBe("zh-CN");
      cookieJar.delete("jb8-locale");
    });
  });

  describe("D-02 社区重定向 ?fallback=1", () => {
    it("列表/详情/发帖/我的内容：ko/ja 重定向到 /en/...?fallback=1", async () => {
      const list = await import("@/app/[locale]/community/page");
      const detail = await import("@/app/[locale]/community/[id]/page");
      const fresh = await import("@/app/[locale]/community/new/page");
      const mine = await import("@/app/[locale]/community/mine/page");
      expect(
        await redirectUrl(() =>
          list.default({ params: Promise.resolve({ locale: "ko" }), searchParams: Promise.resolve({}) }),
        ),
      ).toBe("/en/community?fallback=1");
      expect(
        await redirectUrl(() =>
          detail.default({
            params: Promise.resolve({ locale: "ja", id: "post1" }),
            searchParams: Promise.resolve({}),
          }),
        ),
      ).toBe("/en/community/post1?fallback=1");
      expect(
        await redirectUrl(() =>
          fresh.default({ params: Promise.resolve({ locale: "ko" }), searchParams: Promise.resolve({}) }),
        ),
      ).toBe("/en/community/new?fallback=1");
      expect(
        await redirectUrl(() =>
          mine.default({ params: Promise.resolve({ locale: "ko" }), searchParams: Promise.resolve({}) }),
        ),
      ).toBe("/en/community/mine?fallback=1");
    // 30s：用例内动态 import 四个社区页模块，并行负载下转换偶超默认 5s，断言本身不变。
    }, 30000);
  });

  describe("E-01 官方帖按语言过滤与隐藏", () => {
    beforeAll(async () => {
      db.exec("DELETE FROM community_posts");
      const ins = (id: string, title: string, locale: string, official = 1) =>
        db.exec(
          `INSERT INTO community_posts (id, category, title, body, author_user_id, author_label, status, official, pinned_home, locale, created_at, updated_at) VALUES ('${id}', 'daily', '${title}', 'body', '', 'JB8', 'published', ${official}, 1, '${locale}', datetime('now'), datetime('now'))`,
        );
      ins("off-zh", "中文官方帖", "zh-CN");
      ins("off-en", "English official post", "en");
      ins("off-ko", "한국어 공식 게시물", "ko");
      ins("user-zh", "普通中文帖", "zh-CN", 0);
    });

    it("listOfficialPosts：按语言取，缺语言时回退 en，绝不回退中文", async () => {
      const lib = await import("@/lib/community");
      const d1 = makeD1(db) as never;
      expect((await lib.listOfficialPosts(d1, 10, "en")).map((p) => p.id)).toEqual(["off-en"]);
      expect((await lib.listOfficialPosts(d1, 10, "zh-CN")).map((p) => p.id)).toEqual(["off-zh"]);
      expect((await lib.listOfficialPosts(d1, 10, "ko")).map((p) => p.id)).toEqual(["off-ko"]);
      expect((await lib.listOfficialPosts(d1, 10, "ja")).map((p) => p.id)).toEqual(["off-en"]);
      expect((await lib.listOfficialPosts(d1, 10, "fr")).map((p) => p.id)).toEqual(["off-en"]);
      expect((await lib.listOfficialPosts(d1, 10, "zh-TW")).map((p) => p.id)).toEqual(["off-zh"]);
    });

    it("listOfficialPosts：无当前语言且无 en 行时返回 []（首页该区隐藏）", async () => {
      const lib = await import("@/lib/community");
      const d1 = makeD1(db) as never;
      db.exec("DELETE FROM community_posts WHERE id = 'off-en'");
      expect(await lib.listOfficialPosts(d1, 10, "ja")).toEqual([]);
      expect(await lib.listOfficialPosts(d1, 10, "fr")).toEqual([]);
      expect((await lib.listOfficialPosts(d1, 10, "zh-CN")).map((p) => p.id)).toEqual(["off-zh"]);
      db.exec(
        `INSERT INTO community_posts (id, category, title, body, author_user_id, author_label, status, official, pinned_home, locale, created_at, updated_at) VALUES ('off-en', 'daily', 'English official post', 'body', '', 'JB8', 'published', 1, 1, 'en', datetime('now'), datetime('now'))`,
      );
    });

    it("officialPostLocaleChain：zh-CN 只取中文；zh-TW 可读简体；其他语言回退 en", async () => {
      const lib = await import("@/lib/community");
      expect(lib.officialPostLocaleChain("zh-CN")).toEqual(["zh-CN"]);
      expect(lib.officialPostLocaleChain("zh-TW")).toEqual(["zh-TW", "zh-CN", "en"]);
      expect(lib.officialPostLocaleChain("en")).toEqual(["en"]);
      expect(lib.officialPostLocaleChain("ja")).toEqual(["ja", "en"]);
    });

    it("不传 locale 时保持旧行为（不按语言过滤，供 /api/community/official 沿用）", async () => {
      const lib = await import("@/lib/community");
      const d1 = makeD1(db) as never;
      const ids = (await lib.listOfficialPosts(d1, 10)).map((p) => p.id).sort();
      expect(ids).toEqual(["off-en", "off-ko", "off-zh"]);
    });
  });

  describe("D-06 弹窗按语言取", () => {
    // 广告总开关默认关闭（2026-12-03）：resolveServe 测试须显式开启，用完关回。
    beforeEach(() => setAdsEnabled(true));
    afterEach(() => setAdsEnabled(false));
    const cols =
      "(id, title, body, image_url, target_url, utm, position, delay_seconds, frequency, pages, devices, trigger, starts_at, ends_at, enabled, locale, created_at, updated_at)";
    const seed = () => {
      db.exec("DELETE FROM popup_ad");
      db.exec(
        `INSERT INTO popup_ad ${cols} VALUES ('popup', '中文弹窗', '中文文案', '', 'https://example.com/zh', '', 'center', 5, 'day', 'all', 'all', 'delay', NULL, NULL, 1, 'zh-CN', datetime('now'), datetime('now'))`,
      );
      db.exec(
        `INSERT INTO popup_ad ${cols} VALUES ('popup', 'English popup', 'English copy', '', 'https://example.com/en', '', 'center', 5, 'day', 'all', 'all', 'delay', NULL, NULL, 1, 'en', datetime('now'), datetime('now'))`,
      );
    };
    beforeAll(seed);

    it("getPopupAd：按语言取行；无当前语言行时回退 en；默认取 zh-CN 行", async () => {
      const lib = await import("@/lib/popup");
      const d1 = makeD1(db) as never;
      expect((await lib.getPopupAd(d1, "zh-CN"))?.title).toBe("中文弹窗");
      expect((await lib.getPopupAd(d1, "en"))?.title).toBe("English popup");
      expect((await lib.getPopupAd(d1, "ko"))?.title).toBe("English popup");
      expect((await lib.getPopupAd(d1, "ja"))?.title).toBe("English popup");
      expect((await lib.getPopupAd(d1))?.title).toBe("中文弹窗");
    });

    it("resolveServe：按路径语言取广告；只有中文行时非中文路径不弹", async () => {
      const lib = await import("@/lib/popup");
      const d1 = makeD1(db) as never;
      const base = { device: "pc", ip: "", ua: "test-agent/1.0" };
      expect((await lib.resolveServe(d1, { ...base, pathname: "/zh-CN" })).ad?.title).toBe("中文弹窗");
      expect((await lib.resolveServe(d1, { ...base, pathname: "/en" })).ad?.title).toBe("English popup");
      expect((await lib.resolveServe(d1, { ...base, pathname: "/ko/community" })).ad?.title).toBe("English popup");
      db.exec("DELETE FROM popup_ad WHERE locale = 'en'");
      const koOnly = await lib.resolveServe(d1, { ...base, pathname: "/ko" });
      expect(koOnly.ad).toBeNull();
      expect(koOnly.reason).toBe("no_ad");
      expect((await lib.resolveServe(d1, { ...base, pathname: "/zh-CN" })).ad?.title).toBe("中文弹窗");
      seed();
    });

    it("localeFromPathname：语言首页取语言，根路径与非法语言返回 null", async () => {
      const lib = await import("@/lib/popup");
      expect(lib.localeFromPathname("/zh-CN")).toBe("zh-CN");
      expect(lib.localeFromPathname("/en/apps")).toBe("en");
      expect(lib.localeFromPathname("/ko/community")).toBe("ko");
      expect(lib.localeFromPathname("/")).toBeNull();
      expect(lib.localeFromPathname("/xx")).toBeNull();
    });

    it("upsertPopupAd：按 (id, locale) 写回，en 行与 zh 行互不覆盖；校验默认 zh-CN", async () => {
      const lib = await import("@/lib/popup");
      const d1 = makeD1(db) as never;
      const v = lib.validatePopupInput({ title: "EN2", target_url: "https://example.com/2", locale: "en", enabled: 1 });
      expect("value" in v).toBe(true);
      if ("value" in v) {
        const row = await lib.upsertPopupAd(d1, v.value);
        expect(row.locale).toBe("en");
        expect(row.title).toBe("EN2");
      }
      expect((await lib.getPopupAd(d1, "zh-CN"))?.title).toBe("中文弹窗");
      const def = lib.validatePopupInput({ title: "X" });
      expect("value" in def && (def as { value: { locale: string } }).value.locale).toBe("zh-CN");
      const bad = lib.validatePopupInput({ title: "X", locale: "xx" });
      expect("error" in bad).toBe(true);
      seed();
    });
  });

  describe("字典补丁 patch-c.json", () => {
    it("9 语言 × community 25 key + notifications 8 key，key 集一致；非中文语言无 CJK", () => {
      const patch = JSON.parse(
        fs.readFileSync(path.join(process.cwd(), "docs/i18n-patch-c.json"), "utf8"),
      ) as Record<string, Record<string, Record<string, string>>>;
      expect(Object.keys(patch).sort()).toEqual([...LOCALES].sort());
      for (const loc of LOCALES) {
        expect(Object.keys(patch[loc].community).length).toBe(25);
        expect(Object.keys(patch[loc].notifications).length).toBe(8);
        expect(Object.keys(patch[loc].community).sort()).toEqual(
          Object.keys(patch["zh-CN"].community).sort(),
        );
        expect(Object.keys(patch[loc].notifications).sort()).toEqual(
          Object.keys(patch["zh-CN"].notifications).sort(),
        );
      }
      for (const loc of ["en", "ko", "ar", "th", "es", "fr"] as const) {
        for (const group of Object.values(patch[loc])) {
          for (const value of Object.values(group)) {
            expect(CJK.test(value)).toBe(false);
          }
        }
      }
      for (const groupName of ["community", "notifications"] as const) {
        for (const [key, value] of Object.entries(patch.ja[groupName])) {
          expect(value).not.toBe(patch["zh-CN"][groupName][key]);
        }
      }
    });
  });

  describe("社区错误码映射", () => {
    it("communityErrorMessage：按 code 取双语文案，中文 message 永不原样显示", async () => {
      const mod = await import("@/app/[locale]/community/_components/errorText");
      const enLabels = mod.buildCommunityLabels({}, "en");
      const zhLabels = mod.buildCommunityLabels({}, "zh-CN");
      expect(mod.communityErrorMessage({ code: "RATE_LIMITED", message: "发帖太频繁，请 30 秒后再试" }, enLabels)).toBe(
        "Too frequent. Please try again later.",
      );
      expect(mod.communityErrorMessage({ code: "VALIDATION", message: "标题须为 2–120 字" }, zhLabels)).toBe(
        "提交内容不符合要求，请检查后重试。",
      );
      expect(mod.communityErrorMessage({ code: "UNKNOWN_CODE", message: "中文原文" }, enLabels)).toBe(
        "Action failed. Please try again.",
      );
      expect(mod.communityErrorMessage(undefined, enLabels)).toBe("Action failed. Please try again.");
      expect(CJK.test(mod.DEFAULT_COMMUNITY_LABELS_EN.errorGeneric)).toBe(false);
    });

    it("buildCommunityLabels：字典有值时优先用字典，缺 key 时按页面语言 fallback", async () => {
      const mod = await import("@/app/[locale]/community/_components/errorText");
      const dict = { community: { viewImages: "DICT-VALUE" } } as never;
      expect(mod.buildCommunityLabels(dict, "en").viewImages).toBe("DICT-VALUE");
      expect(mod.buildCommunityLabels({}, "en").viewImages).toBe("View post images");
      expect(mod.buildCommunityLabels({}, "zh-CN").viewImages).toBe("查看帖子图片");
    });
  });

  describe("目标文件去注释后无残留中文硬编码", () => {
    it("AdSlotClient / BannerAd / 社区 aria-label / 铃铛日期", () => {
      const adSlot = stripComments(
        fs.readFileSync(path.join(process.cwd(), "components/AdSlotClient.tsx"), "utf8"),
      );
      expect(adSlot).not.toContain("了解更多");
      expect(adSlot).not.toContain("Sponsored / 广告");
      expect(adSlot).not.toContain('aria-label="广告"');
      const banner = stripComments(
        fs.readFileSync(path.join(process.cwd(), "app/[locale]/community/_components/BannerAd.tsx"), "utf8"),
      );
      expect(banner).not.toContain('"广告"');
      expect(banner).not.toContain("关闭广告");
      const list = stripComments(
        fs.readFileSync(path.join(process.cwd(), "app/[locale]/community/page.tsx"), "utf8"),
      );
      expect(list).not.toContain('aria-label="查看帖子图片"');
      expect(list).not.toContain('aria-label="分类"');
      const mine = stripComments(
        fs.readFileSync(path.join(process.cwd(), "app/[locale]/community/mine/page.tsx"), "utf8"),
      );
      expect(mine).not.toContain('aria-label="查看帖子图片"');
      const detail = stripComments(
        fs.readFileSync(path.join(process.cwd(), "app/[locale]/community/[id]/page.tsx"), "utf8"),
      );
      expect(detail).not.toContain('aria-label="面包屑"');
      expect(detail).toContain("?fallback=1");
      const bell = stripComments(
        fs.readFileSync(path.join(process.cwd(), "components/NotificationBell.tsx"), "utf8"),
      );
      expect(bell).toContain("toLocaleString(locale)");
      expect(bell).not.toMatch(/toLocaleString\(\)/);
    });
  });

  describe("G7 社区分类管理（后台入口 + 前台按后台配置渲染）", () => {

    // React 元素树含循环引用（组件模块命名空间），JSON.stringify 需去环。
    function stringifyEl(el: unknown): string {
      const seen = new WeakSet<object>();
      return JSON.stringify(el, (_k, v) => {
        if (typeof v === "object" && v !== null) {
          if (seen.has(v)) return undefined;
          seen.add(v);
        }
        return v;
      });
    }
    // 2026-12-03 community-skeleton：分类导航移进页内 Suspense 后的
    // CommunityListContent（async 服务端组件）。stringifyEl 只序列化
    // 未执行的元素树，拿不到它内部查库后才渲染的分类名，故先把树里
    // 的 async 组件逐个 await 展开；Link 等同步组件不执行，只递归
    // 其 children 取文本（导航名即 Link 的 children 字符串）。
    async function resolveServerComponents(el: unknown): Promise<unknown> {
      if (Array.isArray(el)) return Promise.all(el.map(resolveServerComponents));
      if (el && typeof el === "object") {
        const rec = el as { type?: unknown; props?: Record<string, unknown> };
        if (
          typeof rec.type === "function" &&
          Object.prototype.toString.call(rec.type) === "[object AsyncFunction]"
        ) {
          const out = await (rec.type as (p: Record<string, unknown>) => Promise<unknown>)(rec.props ?? {});
          return resolveServerComponents(out);
        }
        if (rec.props && "children" in rec.props) {
          return {
            ...rec,
            props: { ...rec.props, children: await resolveServerComponents(rec.props.children) },
          };
        }
      }
      return el;
    }
    const req2 = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
    const json = (body: unknown, method = "POST") =>
      req2("", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const callRes = async (res: Promise<Response>) => {
      const r = await res;
      const body = (await r.json()) as Record<string, unknown>;
      return { status: r.status, body };
    };
    const dataOf = (b: Record<string, unknown>) => b.data as Record<string, unknown>;
    const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });
    let adminSession = "";

    async function makeUser(id: string, email: string, name: string): Promise<string> {
      const { sha256Hex } = await import("@/lib/auth");
      db.exec(
        `INSERT OR IGNORE INTO users (id, provider, provider_id, email, display_name) VALUES ('${id}', 'google', '${id}', '${email}', '${name}')`,
      );
      const token = `token-${id}-${Date.now()}`;
      const hash = await sha256Hex(token);
      db.exec(
        `INSERT INTO user_sessions (id, user_id, token_hash, expires_at) VALUES ('sess-${id}', '${id}', '${hash}', '2099-01-01T00:00:00.000Z')`,
      );
      return token;
    }
    function asAdmin() {
      cookieJar.set("jb8_admin_session", adminSession);
    }
    function asUser(token: string) {
      cookieJar.set("jb8-user", token);
    }

    beforeAll(async () => {
      // 列表/详情页渲染还需要 community_settings（004）、display_overrides（005）、
      // site_texts 与 users/admin_users（d1-schema.sql）。全部幂等，可重复应用。
      db.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));
      db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-004-points.sql"), "utf8"));
      db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-005-display-overrides.sql"), "utf8"));
      const setup = await import("@/app/api/admin/setup/route");
      const created = await callRes(setup.POST(json({ email: "admin@test.local", display_name: "Test Admin", password: "Test1234" })));
      expect(created.status).toBe(201);
      const login = await import("@/app/api/admin/auth/login/route");
      const logged = await callRes(login.POST(json({ email: "admin@test.local", password: "Test1234" })));
      expect(logged.status).toBe(200);
      adminSession = cookieJar.get("jb8_admin_session") ?? "";
      expect(adminSession).toBeTruthy();
    });

    it("lib：种子 4 分类按排序返回；可投稿分类排除 home", async () => {
      const lib = await import("@/lib/community");
      const all = await lib.getCommunityCategories(makeD1(db));
      expect(all.map((c) => c.slug)).toEqual(["home", "daily", "bazaar", "deals"]);
      expect(all[0]?.nameZh).toBe("首页推荐");
      expect(all[3]?.nameEn).toBe("Deals & Savings");
      const postable = await lib.getPostableCommunityCategories(makeD1(db));
      expect(postable.map((c) => c.slug)).toEqual(["daily", "bazaar", "deals"]);
      expect(await lib.getCommunityCategorySlugs(makeD1(db))).toContain("home");
    });

    it("管理 API：未登录 401；新建/重名/非法 slug/改 slug 校验；改名/排序/显隐生效", async () => {
      const route = await import("@/app/api/admin/community/categories/route");
      cookieJar.delete("jb8_admin_session");
      const anon = await callRes(route.GET());
      expect(anon.status).toBe(401);
      asAdmin();
      const created = await callRes(
        route.POST(json({ slug: "zeta-zone", name_zh: "泽塔专区", name_en: "ZetaZone", sort_order: 1 })),
      );
      expect(created.status).toBe(201);
      expect((dataOf(created.body).category as { slug: string }).slug).toBe("zeta-zone");
      const dup = await callRes(
        route.POST(json({ slug: "zeta-zone", name_zh: "重复", name_en: "Dup", sort_order: 9 })),
      );
      expect(dup.status).toBe(409);
      const bad = await callRes(
        route.POST(json({ slug: "Bad Slug!", name_zh: "坏", name_en: "Bad", sort_order: 9 })),
      );
      expect(bad.status).toBe(400);
      const detail = await import("@/app/api/admin/community/categories/[slug]/route");
      const renamed = await callRes(
        detail.PATCH(json({ name_zh: "泽塔活动区", name_en: "Zeta Events", sort_order: 4 }, "PATCH"), ctx({ slug: "zeta-zone" })),
      );
      expect(renamed.status).toBe(200);
      expect((dataOf(renamed.body).category as { name_en: string }).name_en).toBe("Zeta Events");
      const slugChange = await callRes(
        detail.PATCH(json({ slug: "other", name_en: "Other" }, "PATCH"), ctx({ slug: "zeta-zone" })),
      );
      expect(slugChange.status).toBe(400);
      const hidden = await callRes(detail.PATCH(json({ active: false }, "PATCH"), ctx({ slug: "zeta-zone" })));
      expect(hidden.status).toBe(200);
      expect((dataOf(hidden.body).category as { active: boolean }).active).toBe(false);
      const pub = await import("@/app/api/community/categories/route");
      const pubList = await callRes(pub.GET());
      expect(pubList.status).toBe(200);
      expect((dataOf(pubList.body).items as { slug: string }[]).map((c) => c.slug)).not.toContain("zeta-zone");
      const shown = await callRes(detail.PATCH(json({ active: true }, "PATCH"), ctx({ slug: "zeta-zone" })));
      expect(shown.status).toBe(200);
      const pubList2 = await callRes(pub.GET());
      expect((dataOf(pubList2.body).items as { slug: string }[]).map((c) => c.slug)).toContain("zeta-zone");
      const list = await callRes(route.GET());
      expect(list.status).toBe(200);
      expect((dataOf(list.body).items as { slug: string }[]).map((c) => c.slug)).toContain("zeta-zone");
    });

    it("新建分类可发帖；隐藏后已有帖子仍可筛选访问；有帖子的分类不可删除", async () => {
      const token = await makeUser("g7u1", "g7u1@test.local", "分类测试员");
      asUser(token);
      const posts = await import("@/app/api/community/posts/route");
      const created = await callRes(
        posts.POST(
          req2("", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              title: "泽塔专区首帖",
              body: "这是新分类下的一篇测试帖子，内容足够长。",
              category: "zeta-zone",
              tags: [],
            }),
          }),
        ),
      );
      expect(created.status).toBe(201);
      const postId = (dataOf(created.body).post as { id: string }).id;
      const listed = await callRes(posts.GET(req2("/api/community/posts?category=zeta-zone")));
      expect((dataOf(listed.body).items as { id: string }[]).map((p) => p.id)).toContain(postId);
      // 隐藏分类：已有帖子仍可按原分类筛选、访问详情。
      asAdmin();
      const detail = await import("@/app/api/admin/community/categories/[slug]/route");
      const hidden = await callRes(detail.PATCH(json({ active: false }, "PATCH"), ctx({ slug: "zeta-zone" })));
      expect(hidden.status).toBe(200);
      const stillListed = await callRes(posts.GET(req2("/api/community/posts?category=zeta-zone")));
      expect((dataOf(stillListed.body).items as { id: string }[]).map((p) => p.id)).toContain(postId);
      const blocked = await callRes(detail.DELETE(req2("", { method: "DELETE" }), ctx({ slug: "zeta-zone" })));
      expect(blocked.status).toBe(400);
      expect(String((blocked.body.error as { message?: string }).message ?? "")).toContain("帖子");
      // 详情页分类名取自后台表（英文页显示英文名）。
      const detailPage = await import("@/app/[locale]/community/[id]/page");
      const el = await detailPage.default({
        params: Promise.resolve({ locale: "en", id: postId }),
        searchParams: Promise.resolve({}),
      });
      const html = stringifyEl(el);
      expect(html).toContain("Zeta Events");
      expect(html).toContain("泽塔专区首帖");
      // 恢复显示，供后续测试使用。
      await callRes(detail.PATCH(json({ active: true }, "PATCH"), ctx({ slug: "zeta-zone" })));
    });

    it("前台列表页导航按后台配置渲染：改名/排序即时可见，隐藏分类不进导航", async () => {
      asAdmin();
      const detail = await import("@/app/api/admin/community/categories/[slug]/route");
      const renamed = await callRes(detail.PATCH(json({ name_en: "Daily Life", sort_order: 3 }, "PATCH"), ctx({ slug: "daily" })));
      expect(renamed.status).toBe(200);
      const moved = await callRes(detail.PATCH(json({ sort_order: 0 }, "PATCH"), ctx({ slug: "deals" })));
      expect(moved.status).toBe(200);
      const hidden = await callRes(detail.PATCH(json({ active: false }, "PATCH"), ctx({ slug: "zeta-zone" })));
      expect(hidden.status).toBe(200);
      const listPage = await import("@/app/[locale]/community/page");
      const el = await listPage.default({
        params: Promise.resolve({ locale: "en" }),
        searchParams: Promise.resolve({}),
      });
      const html = stringifyEl(await resolveServerComponents(el));
      // 改名即时可见；排序即时可见（deals 在 daily 之前）。
      expect(html).toContain("Daily Life");
      expect(html.indexOf("Deals & Savings")).toBeLessThan(html.indexOf("Daily Life"));
      // 隐藏的 zeta-zone 不进导航（帖子标题不含该词，避免误判）。
      expect(html).not.toContain("Zeta Events");
      // 恢复原状。
      await callRes(detail.PATCH(json({ name_en: "Daily", sort_order: 1 }, "PATCH"), ctx({ slug: "daily" })));
      await callRes(detail.PATCH(json({ sort_order: 3 }, "PATCH"), ctx({ slug: "deals" })));
      await callRes(detail.PATCH(json({ active: true }, "PATCH"), ctx({ slug: "zeta-zone" })));
      const el2 = await listPage.default({
        params: Promise.resolve({ locale: "zh-CN" }),
        searchParams: Promise.resolve({}),
      });
      const html2 = stringifyEl(await resolveServerComponents(el2));
      expect(html2).toContain("日常生活");
      expect(html2).toContain("泽塔活动区");
    });

    it("删除空分类成功；home 聚合分类不可删；非法输入被拒绝", async () => {
      asAdmin();
      const route = await import("@/app/api/admin/community/categories/route");
      const detail = await import("@/app/api/admin/community/categories/[slug]/route");
      const created = await callRes(
        route.POST(json({ slug: "temp-cat", name_zh: "临时分类", name_en: "Temp Cat", sort_order: 9 })),
      );
      expect(created.status).toBe(201);
      const deleted = await callRes(detail.DELETE(req2("", { method: "DELETE" }), ctx({ slug: "temp-cat" })));
      expect(deleted.status).toBe(200);
      const list = await callRes(route.GET());
      expect((dataOf(list.body).items as { slug: string }[]).map((c) => c.slug)).not.toContain("temp-cat");
      const homeDel = await callRes(detail.DELETE(req2("", { method: "DELETE" }), ctx({ slug: "home" })));
      expect(homeDel.status).toBe(400);
      const missing = await callRes(detail.DELETE(req2("", { method: "DELETE" }), ctx({ slug: "no-such-cat" })));
      expect(missing.status).toBe(404);
      const badUpdate = await callRes(detail.PATCH(json({ name_zh: "" }, "PATCH"), ctx({ slug: "daily" })));
      expect(badUpdate.status).toBe(400);
      // lib 层删除守卫与输入校验与 API 一致。
      const lib = await import("@/lib/community");
      const homeDelLib = await lib.deleteCommunityCategory(makeD1(db), "home");
      expect("error" in homeDelLib ? homeDelLib.error : "").toContain("聚合分类");
      expect(lib.validateCommunityCategoryInput({ slug: "ok-1", name_zh: "好", name_en: "OK", sort_order: 1 })).toHaveProperty("value");
      const badInput = lib.validateCommunityCategoryInput({ slug: "Bad!", name_zh: "好", name_en: "OK" });
      expect("error" in badInput ? badInput.error : "").toBeTruthy();
    });

    it("lib：表空时回退内置常量（旧库/异常不白屏），随后恢复种子", async () => {
      const lib = await import("@/lib/community");
      db.exec("DELETE FROM community_categories");
      const fallback = await lib.getCommunityCategories(makeD1(db));
      expect(fallback.map((c) => c.slug)).toEqual(["home", "daily", "bazaar", "deals"]);
      expect(await lib.getActiveCommunityCategories(makeD1(db))).toHaveLength(4);
      db.exec(
        `INSERT OR IGNORE INTO community_categories (slug, name_zh, name_en, sort_order) VALUES
          ('home', '首页推荐', 'Home', 0),
          ('daily', '日常生活', 'Daily', 1),
          ('bazaar', '自由集市', 'Bazaar', 2),
          ('deals', '羊毛分享', 'Deals & Savings', 3)`,
      );
      // zeta-zone 是本轮新建的测试分类，恢复其当前状态（改名后），保持与其他测试一致。
      db.exec(
        `INSERT OR IGNORE INTO community_categories (slug, name_zh, name_en, sort_order, active) VALUES
          ('zeta-zone', '泽塔活动区', 'Zeta Events', 4, 1)`,
      );
      const restored = await lib.getCommunityCategories(makeD1(db));
      expect(restored.map((c) => c.slug)).toContain("zeta-zone");
    });
  });
});
