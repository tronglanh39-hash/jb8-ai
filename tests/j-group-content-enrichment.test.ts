/**
 * J 组内容丰富度补齐（2026-11-27，用户 2026-11-27 23:47 追加决定）实测：
 * migration-022（新 14 家介绍 112 行 / FAQ 378 行 / ESLive 三区 27 行 /
 * Fun Web 打标 10 行）+ lib/detail-sections.ts 的 Fun Web 三类新模板
 * （adult-video / sports-live / vpn）与 6 家逐家覆盖。
 * 内存 D1（node:sqlite）；只用本地库，不动线上 D1，不改奖励行。
 *
 * 前置核实（本测试不重复造数据，只断言）：
 * - Fun Web 8 站 FAQ 已由 B 组（seed-fun-web.sql）与 G 组（migration-018）
 *   补齐九语言 × 3 条，介绍九语言齐全：022 不重复生成，本测试只断言
 *   022 未覆盖/未改动它们（FAQ 行数仍为 B/G 组种子值时由前台读到）。
 * - 新 14 家奖励行目前为 0（I 组负责核实补齐，不在本测试断言，避免
 *   把别组的缺口写成 J 组的回归条件；缺口见 docs/J_GROUP_CONTENT_ENRICHMENT_20261127.md §5）。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeAll } from "vitest";

const { db, makeD1 } = await import("./fake-d1");
const d1 = makeD1(db);

const {
  DETAIL_SECTIONS,
  getDetailSectionsForPlatform,
  getTemplateSection,
} = await import("@/lib/detail-sections");
import type { Locale } from "@/lib/i18n";

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"] as const;

const NEW14: Array<[string, string]> = [
  ["mexc", "cex"], ["htx", "cex"], ["bingx", "cex"], ["coinex", "cex"], ["phemex", "cex"],
  ["dydx", "dex"], ["jupiter", "dex"], ["lighter", "dex"], ["paradex", "dex"],
  ["duelbits", "casino"], ["rollbit", "casino"], ["gamdom", "casino"],
  ["sportsbet", "casino"], ["fortunejack", "casino"],
];
const FUNWEB: Array<[string, string]> = [
  ["missav", "adult-video"], ["pornhub", "adult-video"], ["xvideos", "adult-video"],
  ["xnxx", "adult-video"], ["xhamster", "adult-video"],
  ["eslive", "sports-live"], ["nordvpn", "vpn"], ["surfshark", "vpn"],
];

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

function addPlatform(slug: string, category: string, sortOrder: number) {
  db.prepare(
    "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, sort_order) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(`pl-${slug}`, slug, slug, category, `https://example.com/${slug}`, sortOrder);
}

describe("J 组内容丰富度补齐 migration-022（内存 D1 实测）", () => {
  beforeAll(() => {
    db.exec(read("database/migration-006-platform-rewards.sql")); // platform_faqs / platform_rewards
    db.exec(read("database/migration-012-detail-sections.sql")); // platform_detail_sections
    db.exec(read("database/migration-019-funweb-subcategories.sql")); // 子类目 + 翻译
    for (const [slug, name] of [
      ["cex", "CEX"], ["dex", "Chain DEX"], ["casino", "Crypto Casino"], ["fun-web", "Fun Web"],
    ] as const) {
      db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name) VALUES (?, ?)").run(slug, name);
    }
    let order = 1;
    for (const [slug, category] of NEW14) addPlatform(slug, category, order++);
    order = 1;
    for (const [slug] of FUNWEB) addPlatform(slug, "fun-web", order++);
    addPlatform("gmgn", "dex", 99);
    addPlatform("somefun", "fun-web", 99);
    // 016 打标（含新 14 家的 131 条 Web3 打标）须在平台行落库后执行。
    db.exec(read("database/migration-016-tags.sql"));
    // 022 执行两次：幂等。
    db.exec(read("database/migration-022-content-enrichment.sql"));
    db.exec(read("database/migration-022-content-enrichment.sql"));
  });

  it("§1 新 14 家介绍：每家 8 语言行齐全（zh-TW + 7 语言），tagline 与 description 均非空", () => {
    for (const [slug] of NEW14) {
      for (const loc of ["zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"] as const) {
        const row = db
          .prepare("SELECT tagline, description FROM platform_translations WHERE platform_id = ? AND locale = ? AND status = 'published'")
          .get(`pl-${slug}`, loc) as { tagline: string; description: string } | undefined;
        expect(row, `${slug}/${loc}`).toBeTruthy();
        expect(row?.tagline.trim().length, `${slug}/${loc} tagline`).toBeGreaterThan(0);
        expect(row?.description.trim().length, `${slug}/${loc} description`).toBeGreaterThan(0);
      }
    }
    const n = (db.prepare("SELECT COUNT(*) AS n FROM platform_translations WHERE platform_id LIKE 'pl-%'").get() as { n: number }).n;
    expect(n).toBe(14 * 8); // 只含 022 的 112 行（fixture 无 zh-CN 种子行）
    // 抽查：翻译为直译，不改事实——MEXC 英文介绍含成立年份 2018；繁体与简体不同文。
    const en = db.prepare("SELECT description FROM platform_translations WHERE platform_id = 'pl-mexc' AND locale = 'en'").get() as { description: string };
    expect(en.description).toContain("2018");
    const tw = db.prepare("SELECT description FROM platform_translations WHERE platform_id = 'pl-mexc' AND locale = 'zh-TW'").get() as { description: string };
    expect(tw.description).toContain("成立於 2018 年");
    expect(tw.description).not.toContain("成立于");
  });

  it("§2 新 14 家 FAQ：每家 9 语言 × 3 条；Q1 答案与介绍译文一致；Q2 为统一合规答案", () => {
    for (const [slug] of NEW14) {
      for (const loc of LOCALES) {
        const rows = db
          .prepare("SELECT sort_order, question, answer FROM platform_faqs WHERE platform_id = ? AND locale = ? AND status = 'published' ORDER BY sort_order")
          .all(`pl-${slug}`, loc) as Array<{ sort_order: number; question: string; answer: string }>;
        expect(rows.map((r) => r.sort_order), `${slug}/${loc}`).toEqual([1, 2, 3]);
        expect(rows.every((r) => r.question.trim().length > 0 && r.answer.trim().length > 0)).toBe(true);
        // Q1 答案 = 该语言介绍译文（与 §1 同一文本）。
        const desc = db.prepare("SELECT description FROM platform_translations WHERE platform_id = ? AND locale = ?").get(`pl-${slug}`, loc) as { description: string } | undefined;
        if (loc !== "zh-CN") expect(rows[0].answer).toBe(desc?.description);
      }
    }
    const n = (db.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE platform_id LIKE 'pl-%'").get() as { n: number }).n;
    expect(n).toBe(14 * 9 * 3); // 378 行
    // Q2 统一合规答案逐字取自既有种子（binance 行）：抽查中英。
    // 2026-11-28 用户决定：交易所 Q2 去掉联盟佣金披露句（赌场 Q2 保留，见
    // tests/faq-q2-disclosure-20261128.test.ts）；答案其余部分（18+、守法）不动。
    const q2zh = db.prepare("SELECT answer FROM platform_faqs WHERE platform_id = 'pl-mexc' AND locale = 'zh-CN' AND sort_order = 2").get() as { answer: string };
    expect(q2zh.answer).toBe("仅限18+合规地区用户。请遵守当地法律法规。");
    const q2en = db.prepare("SELECT answer FROM platform_faqs WHERE platform_id = 'pl-mexc' AND locale = 'en' AND sort_order = 2").get() as { answer: string };
    expect(q2en.answer).toContain("Only for users aged 18+ in compliant regions.");
    // 前台读取：韩语 FAQ 原文直读，无英文回退。
    return import("@/lib/rewards").then(async ({ getPlatformFaqs }) => {
      const faqs = await getPlatformFaqs(d1, "mexc", "ko");
      expect(faqs).toHaveLength(3);
      expect(faqs.every((f) => f.translation_status === "native")).toBe(true);
    });
  });

  it("§3 ESLive 三区逐家行：9 语言 × 3 区，DB 行优先于模板，含试用条件", async () => {
    const n = (db.prepare("SELECT COUNT(*) AS n FROM platform_detail_sections WHERE platform_id = 'pl-eslive'").get() as { n: number }).n;
    expect(n).toBe(27);
    for (const loc of LOCALES) {
      const rows = await getDetailSectionsForPlatform(d1, "eslive", loc, "fun-web");
      expect(rows.map((s) => s.section), `eslive/${loc}`).toEqual(["eligibility", "guide", "risk"]);
      expect(rows.every((s) => s.source === "db"), `eslive/${loc} source`).toBe(true);
      expect(rows.every((s) => s.translation_status === "native"), `eslive/${loc} native`).toBe(true);
    }
    const zh = await getDetailSectionsForPlatform(d1, "eslive", "zh-CN", "fun-web");
    expect(zh.find((s) => s.section === "eligibility")?.body).toContain("验证邮箱可免费试用 1 小时");
    expect(zh.find((s) => s.section === "eligibility")?.body).toContain("验证 Telegram 可免费试用 12 小时");
    expect(zh.find((s) => s.section === "guide")?.body).toContain("多语种直播源");
  });

  it("§4 Fun Web 打标：8 站 10 行；新 14 家打标仍走 migration-016", async () => {
    const { getTagsForPlatforms } = await import("@/lib/tags");
    const got = await getTagsForPlatforms(d1, FUNWEB.map(([s]) => s), "zh-CN");
    const slugs = (s: string) => (got.get(s) ?? []).map((t) => t.slug).sort();
    expect(slugs("missav")).toEqual(["adult-video"]);
    expect(slugs("pornhub")).toEqual(["adult-video"]);
    expect(slugs("xvideos")).toEqual(["adult-video"]);
    expect(slugs("xnxx")).toEqual(["adult-video"]);
    expect(slugs("xhamster")).toEqual(["adult-video", "live-stream"]);
    expect(slugs("eslive")).toEqual(["live-stream", "sports-live"]);
    expect(slugs("nordvpn")).toEqual(["vpn"]);
    expect(slugs("surfshark")).toEqual(["vpn"]);
    // 标签名九语言：VPN 标签在 ar 下仍为 VPN 原文（无回退标记）。
    const ar = await getTagsForPlatforms(d1, ["nordvpn"], "ar");
    expect(ar.get("nordvpn")).toEqual([{ slug: "vpn", name: "VPN", fallback: false }]);
    // 新 14 家：016 的打标未被 022 覆盖或删除。
    const web3 = await getTagsForPlatforms(d1, ["mexc", "rollbit", "dydx"], "en");
    expect((web3.get("mexc") ?? []).map((t) => t.slug).sort()).toEqual(["futures", "spot", "staking"]);
    expect((web3.get("rollbit") ?? []).map((t) => t.slug)).toContain("futures");
    expect((web3.get("dydx") ?? []).map((t) => t.slug)).toEqual(["futures"]);
    const n = (db.prepare("SELECT COUNT(*) AS n FROM platform_tags WHERE platform_id LIKE 'pl-%'").get() as { n: number }).n;
    expect(n).toBe(10 + 38); // Fun Web 10 行 + 新 14 家 38 行（016 种子：3+4+4+2+3+1+2+2+1+3+4+3+3+3）
  });

  it("三区新模板：Fun Web 三类 × 九语言 × 三区全部非空；标题与正文齐全", () => {
    for (const cat of ["adult-video", "sports-live", "vpn"] as const) {
      for (const locale of LOCALES as unknown as Locale[]) {
        for (const section of DETAIL_SECTIONS) {
          const got = getTemplateSection(cat, locale, section);
          expect(got, `${cat}/${locale}/${section}`).not.toBeNull();
          expect(got?.text.title.trim().length).toBeGreaterThan(0);
          expect(got?.text.body.trim().length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("三区前台读取：Fun Web 各站按子类目取模板，九语言原文直读；新 14 家模板 + 逐家覆盖", async () => {
    // 成人站：模板，18+ 在列；韩语原文直读。
    const missavKo = await getDetailSectionsForPlatform(d1, "missav", "ko", "fun-web");
    expect(missavKo.map((s) => s.section)).toEqual(["eligibility", "guide", "risk"]);
    expect(missavKo.every((s) => s.source === "template" && s.translation_status === "native")).toBe(true);
    expect(missavKo.find((s) => s.section === "eligibility")?.body).toContain("18+");
    // VPN：模板含合法使用提示。
    const nordFr = await getDetailSectionsForPlatform(d1, "nordvpn", "fr", "fun-web");
    expect(nordFr.map((s) => s.section)).toEqual(["eligibility", "guide", "risk"]);
    expect(nordFr.find((s) => s.section === "risk")?.body).toContain("VPN");
    // 新 14 家：类别模板原文直读；逐家覆盖只改一区，其余区仍为模板。
    const mexcKo = await getDetailSectionsForPlatform(d1, "mexc", "ko", "cex");
    expect(mexcKo.map((s) => s.section)).toEqual(["eligibility", "guide", "risk"]);
    expect(mexcKo.every((s) => s.source === "template" && s.translation_status === "native")).toBe(true);
    const dydxEn = await getDetailSectionsForPlatform(d1, "dydx", "en", "dex");
    expect(dydxEn.find((s) => s.section === "eligibility")?.source).toBe("override");
    expect(dydxEn.find((s) => s.section === "eligibility")?.body).toContain("USDC");
    expect(dydxEn.find((s) => s.section === "guide")?.source).toBe("template");
    const rollbitZh = await getDetailSectionsForPlatform(d1, "rollbit", "zh-CN", "casino");
    expect(rollbitZh.find((s) => s.section === "guide")?.source).toBe("override");
    expect(rollbitZh.find((s) => s.section === "guide")?.body).toContain("1000");
    const phemexZh = await getDetailSectionsForPlatform(d1, "phemex", "zh-CN", "cex");
    expect(phemexZh.find((s) => s.section === "risk")?.source).toBe("override");
    expect(phemexZh.find((s) => s.section === "risk")?.body).toContain("8,500");
    // 未列入映射表的 Fun Web slug：无模板、只读 DB 行（无行即空，不编造）。
    expect(await getDetailSectionsForPlatform(d1, "somefun", "zh-CN", "fun-web")).toEqual([]);
    // GMGN 仍排除。
    expect(await getDetailSectionsForPlatform(d1, "gmgn", "zh-CN", "dex")).toEqual([]);
  });

  it("九语言 parity：标签名 16 × 9 齐全；子类目名 4 × 9 齐全", () => {
    const tagNames = (db.prepare("SELECT COUNT(*) AS n FROM tag_translations").get() as { n: number }).n;
    expect(tagNames).toBe(16 * 9);
    const subNames = (db.prepare("SELECT COUNT(*) AS n FROM fun_web_subcategory_translations").get() as { n: number }).n;
    expect(subNames).toBe(4 * 9);
    const subs = db.prepare("SELECT s.slug AS slug, t.locale AS locale, t.name AS name FROM fun_web_subcategory_translations t JOIN fun_web_subcategories s ON s.id = t.subcategory_id ORDER BY slug, locale").all() as Array<{ slug: string; locale: string; name: string }>;
    expect(subs.every((r) => r.name.trim().length > 0)).toBe(true);
    expect(subs.filter((r) => r.slug === "adult-video" && r.locale === "zh-CN")[0]?.name).toBe("成人视频");
  });
});
