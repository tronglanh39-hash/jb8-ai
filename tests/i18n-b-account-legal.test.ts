/**
 * B 组（V3.8 本地化修复）回归测试：用户中心 / 登录注册 / 法律 / 品牌。
 *
 * 覆盖：
 * - docs/i18n-patch-b.json：9 语言键一致、值非空、非 CJK 语言无中文字符；
 * - lib/account-strings.ts：labels 九语言齐全、与字典一致、site_texts 覆盖生效；
 * - lib/auth-errors.ts：错误码 × 9 语言文案齐全、旧中文串映射正确；
 * - app/api/auth/email/*：错误码 + 按 Accept-Language 本地化 message（内存 D1 实测）；
 * - lib/legal-content.ts：7 篇 × 9 语言全文齐全、风险披露 18/21 岁提示不漏、
 *   cms_article_translations 已发布行优先、草稿行不生效；
 * - 源码扫描：B 组 5 个前台文件去注释后无中文硬编码、无无参日期格式化调用。
 */
import { describe, expect, it, vi, beforeAll } from "vitest";
import fs from "node:fs";
import path from "node:path";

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
  };
});

const { db, cookieJar, makeD1 } = await import("./fake-d1");

import { LOCALES, getDictionary, type Dictionary, type Locale } from "@/lib/i18n";
import { getAccountLabels } from "@/lib/account-strings";
import {
  AUTH_ERROR_CODES, AUTH_ERROR_MESSAGES, authErrorCodeFromLegacyMessage, type AuthErrorCode,
} from "@/lib/auth-errors";
import {
  LEGAL_CONTENT, LEGAL_OTHER_PAGES, LEGAL_PAGE_SLUGS, getLegalContent, getLegalTitles,
} from "@/lib/legal-content";

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const CJK = /[\u4e00-\u9fff]/;
const NO_CJK_LOCALES = ["en", "ko", "th", "es", "fr", "ar"] as const;

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

/** 补丁字典与 locales/*.json 深度合并（模拟总协调人应用补丁后的字典）。 */
async function patchedDictionary(locale: Locale): Promise<Dictionary> {
  const base = (await getDictionary(locale)) as unknown as Dictionary;
  const patch = JSON.parse(read("docs/i18n-patch-b.json")) as Record<
    string,
    Record<string, Record<string, string>>
  >;
  const out: Dictionary = JSON.parse(JSON.stringify(base)) as Dictionary;
  for (const [section, keys] of Object.entries(patch[locale] ?? {})) {
    out[section] = { ...(out[section] ?? {}), ...keys };
  }
  return out;
}

describe("补丁 docs/i18n-patch-b.json", () => {
  const patch = JSON.parse(read("docs/i18n-patch-b.json")) as Record<
    string,
    Record<string, Record<string, string>>
  >;

  it("10 语言齐全；account 组 75 key、brand 组 10 key、login 组 5 个新 key、platform 组 4 key、platformCard 组 1 key，键一致", () => {
    expect(Object.keys(patch).sort()).toEqual([...LOCALES].sort());
    const accountKeys = Object.keys(patch["zh-CN"].account).sort();
    expect(accountKeys).toHaveLength(75);
    expect(Object.keys(patch["zh-CN"].brand).sort()).toHaveLength(10);
    expect(Object.keys(patch["zh-CN"].login).sort()).toEqual([
      "backHome",
      "intro",
      "noMergeNote",
      "orDivider",
      "registerTitle",
    ]);
    // Fun Web（B 组，2026-11-27）：详情页 18+ 徽章 / 官方 Logo 说明 / 合规区 + 卡片 18+ 徽章。
    expect(Object.keys(patch["zh-CN"].platform).sort()).toEqual([
      "adultOnlyBadge",
      "funWebComplianceBody",
      "funWebComplianceTitle",
      "officialLogoNote",
    ]);
    expect(Object.keys(patch["zh-CN"].platformCard).sort()).toEqual(["adultOnly"]);
    for (const locale of LOCALES) {
      expect(Object.keys(patch[locale].account).sort()).toEqual(accountKeys);
      expect(Object.keys(patch[locale].brand).sort()).toEqual(
        Object.keys(patch["zh-CN"].brand).sort(),
      );
      expect(Object.keys(patch[locale].login).sort()).toEqual(
        Object.keys(patch["zh-CN"].login).sort(),
      );
      expect(Object.keys(patch[locale].platform).sort()).toEqual(
        Object.keys(patch["zh-CN"].platform).sort(),
      );
      expect(Object.keys(patch[locale].platformCard).sort()).toEqual(
        Object.keys(patch["zh-CN"].platformCard).sort(),
      );
    }
  });

  it("全部值非空字符串；en/ko/th/es/fr/ar 值里无中文字符；模板占位符齐全", () => {
    for (const locale of LOCALES) {
      for (const [section, keys] of Object.entries(patch[locale])) {
        for (const [key, value] of Object.entries(keys)) {
          expect(typeof value, `${locale}.${section}.${key}`).toBe("string");
          expect(value.length, `${locale}.${section}.${key}`).toBeGreaterThan(0);
          if ((NO_CJK_LOCALES as readonly string[]).includes(locale)) {
            expect(CJK.test(value), `${locale}.${section}.${key} 不应含中文: ${value}`).toBe(false);
          }
        }
      }
    }
    // 模板占位符在九语言中一致（丢占位符会在渲染时漏数字/日期）。
    for (const key of ["registeredOn", "postStats", "ratingStars", "createdAt", "validUntil"]) {
      for (const locale of LOCALES) {
        const v = patch[locale].account[key];
        for (const ph of ["{date}", "{views}", "{likes}", "{rating}", "{platform}"]) {
          if (patch["zh-CN"].account[key].includes(ph)) {
            expect(v, `${locale}.account.${key} 缺占位符 ${ph}`).toContain(ph);
          }
        }
      }
    }
    expect(patch["zh-CN"].brand.categoryHeading).toContain("{label}");
    expect(patch["zh-CN"].brand.categoryHeading).toContain("{count}");
    expect(patch["en"].brand.intro).toContain("{count}");
    // Fun Web 合规文案九语言都须写明 18+。
    for (const locale of LOCALES) {
      expect(patch[locale].platform.funWebComplianceBody).toContain("18+");
      expect(patch[locale].platform.adultOnlyBadge).toContain("18+");
      expect(patch[locale].platformCard.adultOnly).toBe("18+");
    }
  });
});

describe("用户中心 labels（lib/account-strings.ts）", () => {
  it("九语言 labels 全部非空；en/ko/th/es/fr/ar 无中文；errors 与 auth-errors 表同值", async () => {
    for (const locale of LOCALES) {
      const dict = await patchedDictionary(locale);
      const labels = getAccountLabels(dict, locale);
      const flat: Record<string, string> = {};
      for (const [k, v] of Object.entries(labels)) {
        if (typeof v === "string") flat[k] = v;
      }
      for (const [k, v] of Object.entries(flat)) {
        expect(v.length, `${locale}.labels.${k}`).toBeGreaterThan(0);
        if ((NO_CJK_LOCALES as readonly string[]).includes(locale)) {
          expect(CJK.test(v), `${locale}.labels.${k} 不应含中文: ${v}`).toBe(false);
        }
      }
      // 通知类型标签复用字典 notifications.type*（不是另造的中文表）。
      expect(labels.notifTypes.system).toBe(dict.notifications.typeSystem);
      expect(labels.notifTypes.reply).toBe(dict.notifications.typeReply);
      expect(labels.notifTypes.moderation).toBe(dict.notifications.typeModeration);
      expect(labels.notifTypes.ban).toBe(dict.notifications.typeBan);
      expect(labels.notifTypes.demotion).toBe(dict.notifications.typeDemotion);
      // errors 与 API 路由共用同一张表。
      for (const code of AUTH_ERROR_CODES) {
        expect(labels.errors[code]).toBe(AUTH_ERROR_MESSAGES[code][locale]);
      }
      expect(labels.locale).toBe(locale);
    }
  });

  it("site_texts 已发布行优先于字典（后台覆盖入口）", async () => {
    const dict = await patchedDictionary("en");
    const texts = new Map<string, string>([
      ["account:title", "My Custom Center"],
      ["account:profile", "My Profile (custom)"],
    ]);
    const labels = getAccountLabels(dict, "en", texts);
    expect(labels.title).toBe("My Custom Center");
    expect(labels.profile).toBe("My Profile (custom)");
    // 未覆盖的键仍走字典。
    expect(labels.security).toBe(dict.account.security);
    const plain = getAccountLabels(dict, "en");
    expect(plain.title).toBe(dict.account.title);
  });
});

describe("认证错误码表（lib/auth-errors.ts）", () => {
  it("全部错误码 × 9 语言文案齐全非空；非 CJK 语言无中文", () => {
    for (const code of AUTH_ERROR_CODES) {
      for (const locale of LOCALES) {
        const v = AUTH_ERROR_MESSAGES[code][locale];
        expect(typeof v, `${code}.${locale}`).toBe("string");
        expect(v.length, `${code}.${locale}`).toBeGreaterThan(0);
        if ((NO_CJK_LOCALES as readonly string[]).includes(locale)) {
          expect(CJK.test(v), `${code}.${locale} 不应含中文: ${v}`).toBe(false);
        }
      }
    }
  });

  it("user-auth.ts 旧中文错误串映射到正确错误码", () => {
    const cases: Array<[string, AuthErrorCode]> = [
      ["邮箱格式不正确", "INVALID_EMAIL"],
      ["密码至少 8 位，且包含字母与数字", "WEAK_PASSWORD"],
      ["新密码至少 8 位，且包含字母与数字", "WEAK_PASSWORD"],
      ["昵称须为 1–30 个字符", "INVALID_DISPLAY_NAME"],
      ["当前网络已被限制注册", "IP_BANNED_REGISTER"],
      ["当前网络已被限制登录", "IP_BANNED_LOGIN"],
      ["该邮箱已被注册", "EMAIL_TAKEN"],
      ["注册写入后读取失败", "WRITE_FAILED"],
      ["邮箱与密码均为必填", "MISSING_CREDENTIALS"],
      ["登录失败次数过多，请 10 分钟后再试", "RATE_LIMITED"],
      ["账号已被封禁，请联系管理员", "ACCOUNT_BANNED"],
      ["账号或密码错误", "INVALID_CREDENTIALS"],
      ["当前密码不正确", "WRONG_CURRENT_PASSWORD"],
      ["用户不存在", "USER_NOT_FOUND"],
    ];
    for (const [msg, code] of cases) {
      expect(authErrorCodeFromLegacyMessage(msg)).toBe(code);
    }
    expect(authErrorCodeFromLegacyMessage("未知错误串")).toBe("VALIDATION");
  });
});

describe("法律全文（lib/legal-content.ts）", () => {
  it("7 篇 × 9 语言标题与正文齐全非空；ru 一期无全文（回退 en，见下个用例）", () => {
    for (const slug of LEGAL_PAGE_SLUGS) {
      for (const locale of LOCALES) {
        if (locale === "ru") {
          // ru 一期不译：内置无 ru 行，读路径回退 en（getLegalContent 断言见下）。
          expect(LEGAL_CONTENT[slug].ru).toBeUndefined();
          continue;
        }
        const entry = LEGAL_CONTENT[slug][locale];
        if (!entry) throw new Error(`missing legal builtin ${slug}.${locale}`);
        expect(entry.title.length, `${slug}.${locale}.title`).toBeGreaterThan(0);
        expect(entry.body.length, `${slug}.${locale}.body`).toBeGreaterThanOrEqual(3);
        for (const p of entry.body) expect(p.length).toBeGreaterThan(0);
      }
    }
    for (const locale of LOCALES) {
      if (locale === "ru") {
        expect(LEGAL_OTHER_PAGES.ru).toBeUndefined();
        continue;
      }
      const label = LEGAL_OTHER_PAGES[locale];
      if (!label) throw new Error(`missing LEGAL_OTHER_PAGES.${locale}`);
      expect(label.length).toBeGreaterThan(0);
    }
  });

  it("风险披露九语言都写明 18 / 21 岁年龄要求与博彩成瘾风险", () => {
    for (const locale of LOCALES) {
      if (locale === "ru") continue; // ru 无内置全文，回退 en（en 已断言含 18/21）。
      const entry = LEGAL_CONTENT.risk[locale];
      if (!entry) throw new Error(`missing legal builtin risk.${locale}`);
      const text = entry.body.join(" ");
      expect(text, `risk.${locale} 须含 18`).toContain("18");
      expect(text, `risk.${locale} 须含 21`).toContain("21");
    }
  });

  it("en/ko/th/es/fr/ar 法律正文无中文字符（zh-TW 用繁体，ja 用日文）", () => {
    for (const slug of LEGAL_PAGE_SLUGS) {
      for (const locale of NO_CJK_LOCALES) {
        const entry = LEGAL_CONTENT[slug][locale];
        if (!entry) throw new Error(`missing legal builtin ${slug}.${locale}`);
        const text = entry.body.join(" ");
        expect(CJK.test(text), `${slug}.${locale} 不应含中文`).toBe(false);
      }
    }
  });
});

describe("法律页读 cms_article_translations（内存 D1 实测）", () => {
  beforeAll(() => {
    // 统一表由 database/cms/migration-001-articles.sql 建表、
    // database/migration-030-articles-merge.sql 并入旧表与静态种子（2026-11-28 合并基线）。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/cms/migration-001-articles.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-030-articles-merge.sql"), "utf8"));
    db.exec(
      `INSERT INTO cms_articles (id, slug, category, status, author, publish_at) VALUES
        ('art-risk', 'risk', 'announcements', 'published', 'test-admin', '2026-01-01'),
        ('art-about', 'about', 'announcements', 'published', 'test-admin', '2026-01-01');`,
    );
  });

  it("已发布翻译行优先；草稿行不生效；无行回退内置全文", async () => {
    const d1 = makeD1(db);
    // 无翻译行：回退内置英文全文。
    const enRisk = LEGAL_CONTENT.risk.en;
    const koRisk = LEGAL_CONTENT.risk.ko;
    const enAbout = LEGAL_CONTENT.about.en;
    if (!enRisk || !koRisk || !enAbout) throw new Error("missing legal builtin en/ko");
    const fallback = await getLegalContent(d1 as never, "risk", "en");
    expect(fallback?.title).toBe(enRisk.title);
    // 草稿行：仍回退内置全文。
    db.exec(
      `INSERT INTO cms_article_translations (article_id, locale, seo_title, meta_description, h1, body_markdown, status) VALUES
        ('art-risk', 'en', 'Draft Title', 'Draft description.', 'Draft Title', 'Draft body.', 'draft');`,
    );
    const draft = await getLegalContent(d1 as never, "risk", "en");
    expect(draft?.title).toBe(enRisk.title);
    // 发布行：优先用表里的标题与正文（按空行分段）。
    db.exec(
      `INSERT INTO cms_article_translations (article_id, locale, seo_title, meta_description, h1, body_markdown, status) VALUES
        ('art-risk', 'en', 'Custom Risk Title', 'Custom risk description.', 'Custom Risk Title', 'Para one.\n\nPara two.', 'published')
        ON CONFLICT(article_id, locale) DO UPDATE SET seo_title = excluded.seo_title, meta_description = excluded.meta_description, h1 = excluded.h1, body_markdown = excluded.body_markdown, status = excluded.status;`,
    );
    const custom = await getLegalContent(d1 as never, "risk", "en");
    expect(custom?.title).toBe("Custom Risk Title");
    expect(custom?.body).toEqual(["Para one.", "Para two."]);
    // 其他语言无行：仍回退该语言内置全文。
    const ko = await getLegalContent(d1 as never, "risk", "ko");
    expect(ko?.title).toBe(koRisk.title);
    // 页尾标题表同样优先用已发布译名。
    const titles = await getLegalTitles(d1 as never, "en");
    expect(titles.risk).toBe("Custom Risk Title");
    expect(titles.about).toBe(enAbout.title);
  });

  it("ru 法律页一期回退 en：无 ru 全文、无 ru 翻译行时标题与正文取 en", async () => {
    const d1 = makeD1(db);
    const ruRisk = await getLegalContent(d1 as never, "risk", "ru");
    expect(ruRisk?.title).toBe(LEGAL_CONTENT.risk.en?.title);
    expect(ruRisk?.body).toEqual(LEGAL_CONTENT.risk.en?.body);
    const ruTitles = await getLegalTitles(d1 as never, "ru");
    expect(ruTitles.risk).toBe(LEGAL_CONTENT.risk.en?.title);
    expect(ruTitles.about).toBe(LEGAL_CONTENT.about.en?.title);
  });

  it("无库时回退内置全文，不抛错", async () => {
    const entry = await getLegalContent(null, "terms", "fr");
    expect(entry?.title).toBe(LEGAL_CONTENT.terms.fr?.title);
    const titles = await getLegalTitles(null, "fr");
    expect(titles.terms).toBe(LEGAL_CONTENT.terms.fr?.title);
  });
});

describe("登录注册 API 错误码化（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"));
  });

  const req = (url: string, init?: RequestInit) => new Request(`http://localhost${url}`, init);
  const json = (body: unknown, acceptLanguage = "en") =>
    req("", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "test-agent/1.0",
        "Accept-Language": acceptLanguage,
      },
      body: JSON.stringify(body),
    });
  const call = async (res: Promise<Response>) => {
    const r = await res;
    const body = (await r.json()) as {
      ok: boolean;
      data?: Record<string, unknown>;
      error?: { code: string; message: string };
    };
    return { status: r.status, body };
  };

  it("注册：弱密码 WEAK_PASSWORD；邮箱格式错 INVALID_EMAIL；重复注册 EMAIL_TAKEN；message 按 Accept-Language 本地化", async () => {
    const register = await import("@/app/api/auth/email/register/route");
    const weakEn = await call(
      register.POST(json({ email: "b-weak@test.local", password: "123", display_name: "B" })),
    );
    expect(weakEn.status).toBe(400);
    expect(weakEn.body.error?.code).toBe("WEAK_PASSWORD");
    expect(weakEn.body.error?.message).toBe(AUTH_ERROR_MESSAGES.WEAK_PASSWORD.en);
    expect(CJK.test(weakEn.body.error?.message ?? "")).toBe(false);
    const weakZh = await call(
      register.POST(json({ email: "b-weak@test.local", password: "123", display_name: "B" }, "zh-CN")),
    );
    expect(weakZh.body.error?.code).toBe("WEAK_PASSWORD");
    expect(weakZh.body.error?.message).toBe(AUTH_ERROR_MESSAGES.WEAK_PASSWORD["zh-CN"]);
    const badEmail = await call(
      register.POST(json({ email: "not-an-email", password: "Test1234", display_name: "B" })),
    );
    expect(badEmail.status).toBe(400);
    expect(badEmail.body.error?.code).toBe("INVALID_EMAIL");
    const okRes = await call(
      register.POST(json({ email: "b-user@test.local", password: "Test1234", display_name: "B 用户" })),
    );
    expect(okRes.status).toBe(201);
    const dup = await call(
      register.POST(json({ email: "b-user@test.local", password: "Test1234", display_name: "重复" })),
    );
    expect(dup.status).toBe(409);
    expect(dup.body.error?.code).toBe("EMAIL_TAKEN");
  });

  it("登录：错密码 INVALID_CREDENTIALS（en 无中文）；空密码 MISSING_CREDENTIALS 400", async () => {
    const login = await import("@/app/api/auth/email/login/route");
    const bad = await call(
      login.POST(json({ email: "b-user@test.local", password: "wrong123" })),
    );
    expect(bad.status).toBe(401);
    expect(bad.body.error?.code).toBe("INVALID_CREDENTIALS");
    expect(bad.body.error?.message).toBe(AUTH_ERROR_MESSAGES.INVALID_CREDENTIALS.en);
    const badZh = await call(
      login.POST(json({ email: "b-user@test.local", password: "wrong123" }, "zh-CN")),
    );
    expect(badZh.body.error?.message).toBe(AUTH_ERROR_MESSAGES.INVALID_CREDENTIALS["zh-CN"]);
    const empty = await call(login.POST(json({ email: "b-user@test.local", password: "" })));
    expect(empty.status).toBe(400);
    expect(empty.body.error?.code).toBe("MISSING_CREDENTIALS");
    const okRes = await call(
      login.POST(json({ email: "b-user@test.local", password: "Test1234" })),
    );
    expect(okRes.status).toBe(200);
  });

  it("改密：未登录 UNAUTHENTICATED；错当前密码 WRONG_CURRENT_PASSWORD；正确改密后新密码可登录", async () => {
    const change = await import("@/app/api/auth/email/change-password/route");
    const login = await import("@/app/api/auth/email/login/route");
    cookieJar.clear();
    const noAuth = await call(
      change.POST(json({ current_password: "Test1234", new_password: "NewPass123" })),
    );
    expect(noAuth.status).toBe(401);
    expect(noAuth.body.error?.code).toBe("UNAUTHENTICATED");
    // 登录后（cookieJar 写入会话）再改密。
    await call(login.POST(json({ email: "b-user@test.local", password: "Test1234" })));
    const wrong = await call(
      change.POST(json({ current_password: "Wrong1234", new_password: "NewPass123" })),
    );
    expect(wrong.status).toBe(400);
    expect(wrong.body.error?.code).toBe("WRONG_CURRENT_PASSWORD");
    const weak = await call(
      change.POST(json({ current_password: "Test1234", new_password: "123" })),
    );
    expect(weak.status).toBe(400);
    expect(weak.body.error?.code).toBe("WEAK_PASSWORD");
    const okRes = await call(
      change.POST(json({ current_password: "Test1234", new_password: "NewPass123" })),
    );
    expect(okRes.status).toBe(200);
    expect(okRes.body.ok).toBe(true);
    cookieJar.clear();
    const relogin = await call(
      login.POST(json({ email: "b-user@test.local", password: "NewPass123" })),
    );
    expect(relogin.status).toBe(200);
  });

  it("会话：未登录 UNAUTHENTICATED；缺 session_id MISSING_SESSION_ID；撤销当前会话 CANNOT_REVOKE_CURRENT；不存在 NOT_FOUND", async () => {
    const sessions = await import("@/app/api/auth/email/sessions/route");
    const login = await import("@/app/api/auth/email/login/route");
    cookieJar.clear();
    const noAuth = await call(sessions.POST(json({ session_id: "x" })));
    expect(noAuth.status).toBe(401);
    expect(noAuth.body.error?.code).toBe("UNAUTHENTICATED");
    await call(login.POST(json({ email: "b-user@test.local", password: "NewPass123" })));
    const missing = await call(sessions.POST(json({})));
    expect(missing.status).toBe(400);
    expect(missing.body.error?.code).toBe("MISSING_SESSION_ID");
    const gone = await call(sessions.POST(json({ session_id: "no-such-session" })));
    expect(gone.status).toBe(404);
    expect(gone.body.error?.code).toBe("NOT_FOUND");
    // GET 列表取当前会话 id，再用它调撤销：应被拒绝。
    const getRes = await sessions.GET(
      new Request("http://localhost/api/auth/email/sessions", {
        headers: { "Accept-Language": "en" },
      }),
    );
    const getBody = (await getRes.json()) as {
      ok: boolean;
      data?: { sessions: Array<{ id: string; current: boolean }> };
    };
    expect(getRes.status).toBe(200);
    const current = (getBody.data?.sessions ?? []).find((s) => s.current);
    expect(current).toBeTruthy();
    const revokeCurrent = await call(
      sessions.POST(json({ session_id: current?.id ?? "" })),
    );
    expect(revokeCurrent.status).toBe(400);
    expect(revokeCurrent.body.error?.code).toBe("CANNOT_REVOKE_CURRENT");
  });
});

describe("B 组前台文件源码扫描", () => {
  const files = [
    "app/[locale]/account/client.tsx",
    "app/[locale]/account/page.tsx",
    "app/[locale]/login/page.tsx",
    "app/[locale]/legal/[page]/page.tsx",
    "app/[locale]/brand/page.tsx",
  ];

  it("去注释后无中文硬编码", () => {
    for (const f of files) {
      const code = stripComments(read(f));
      expect(CJK.test(code), `${f} 去注释后仍含中文`).toBe(false);
    }
  });

  it("日期一律按页面语言格式化，无无参 toLocaleString/toLocaleDateString", () => {
    for (const f of [
      "app/[locale]/account/client.tsx",
      "app/[locale]/account/page.tsx",
    ]) {
      const code = stripComments(read(f));
      expect(code, `${f} 含无参日期格式化调用`).not.toMatch(
        /toLocale(String|DateString|TimeString)\(\)/,
      );
      expect(code, `${f} 应按页面语言格式化日期`).toMatch(/toLocale(String|DateString)\(locale\)/);
    }
  });

  it("用户中心客户端不再原样展示服务端 message（只按错误码取文案）", () => {
    const code = stripComments(read("app/[locale]/account/client.tsx"));
    expect(code).not.toContain("j.error?.message ??");
    expect(code).toContain("labels.errors[code]");
  });

  it("法律页为 force-dynamic（后台改完发布立即生效）", () => {
    const code = stripComments(read("app/[locale]/legal/[page]/page.tsx"));
    expect(code).toContain('export const dynamic = "force-dynamic"');
    expect(code).toContain("getLegalContent");
    expect(code).toContain("getLegalTitles");
  });

  it("品牌页分类标签复用 category 组、平台 alt 复用 platformCard.brandAlt", () => {
    const code = stripComments(read("app/[locale]/brand/page.tsx"));
    // F1（N03）：分类标签改由 D1 platform_categories 为准（getCategoryDisplayMap），
    // 品牌页不再直接调 categoryLabel(dict)；词典 category 组仍为缺译回退，
    // 集中在 lib/categories.ts resolveCategoryLabel 内调用 categoryLabel(dict)。
    expect(code).toContain("getCategoryDisplayMap");
    expect(code).toContain("cardStrings.brandAlt");
    expect(code).not.toContain("CATEGORY_LABEL");
    const helper = stripComments(read("lib/categories.ts"));
    expect(helper).toContain("categoryLabel(dict, slug");
  });
});
