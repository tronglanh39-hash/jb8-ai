/**
 * 返佣文案清理改写组（2026-11-28，用户 2026-11-28 01:54 决定）实测：
 * 交易所（CEX/DEX）介绍与 FAQ Q1 全语言无返佣/佣金/分成词。
 * 内存 D1（node:sqlite）：seedIfEmpty（lib/data/platforms.ts）+
 * migration-022 两遍 + migration-027（本次 UPDATE 文件）两遍，验证幂等。
 * 只用本地库，不动线上 D1，不改奖励行。
 *
 * 断言口径（与 docs/REBATE_CLEANUP_HITS_20261128.md §10.2 逐句复核一致）：
 * 硬禁词在介绍/FAQ Q1 语境下一律计入；ko 수수료、es comisión/comisiones、
 * fr commission/remise、ja 報酬、th รายได้、ar حصة 等中性词只在推荐/联盟
 * 分成句中计入（须与门控词同句出现），不得把中性手续费语境误判。
 * 拉丁文只折叠重音（comisión→comision），不用 NFD 分解——NFD 会拆散
 * 韩文音节、日文浊点、阿拉伯文 hamza 与泰文声调符，造成漏检。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeAll } from "vitest";

const { db, makeD1 } = await import("./fake-d1");

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

const SLUGS = ["bingx", "coinex", "dydx", "htx", "jupiter", "lighter", "mexc", "paradex", "phemex"];
const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"];
const Q2_ZH =
  "仅限18+合规地区用户。请遵守当地法律法规。";
// 2026-11-28 用户决定：交易所 Q2 披露句已去掉。赌场 Q2 仍保留披露句：
const Q2_ZH_CASINO =
  "仅限18+合规地区用户。本页包含联盟佣金链接，但不影响平台的独立客观排名。请遵守当地法律法规。";

const ACCENT: Record<string, string> = {
  à: "a", á: "a", â: "a", ã: "a", ä: "a", å: "a",
  è: "e", é: "e", ê: "e", ë: "e",
  ì: "i", í: "i", î: "i", ï: "i",
  ò: "o", ó: "o", ô: "o", õ: "o", ö: "o",
  ù: "u", ú: "u", û: "u", ü: "u",
  ý: "y", ÿ: "y", ñ: "n", ç: "c",
};

function normalize(text: string): string {
  return text
    .split("")
    .map((c) => ACCENT[c] ?? c)
    .join("")
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/[–—]/g, "-");
}

const HARD: RegExp[] = [
  /返佣|佣金|分成|分润|联盟|推荐|返利|次级|聯盟|推薦|傭/,
  /rebate|commission|affiliate|referral|referrer|revshare|fee[\s-]?share|revenue[\s-]?share|cashback|partner program|sub-affiliate/,
  /리베이트|커미션|제휴|추천|파트너 프로그램|앰배서더/,
  /リベート|コミッション|アフィリエイト|紹介プログラム|紹介収益|紹介報酬|パートナープログラム|アンバサダー/,
  /عمولة|الإحالة|برنامج الإحالة|التابعين|برنامج الشركاء/,
  /คอมมิชชัน|คอมมิชชั่น|โปรแกรมพันธมิตร|โปรแกรมแนะนำ|ส่วนแบ่งค่าธรรมเนียม|แบ่งรายได้|รางวัลแนะนำ/,
  /afiliad|recomend|repart|cashback|programa (?:global )?de socios|embajadores/,
  /affiliation|parrainage|remboursement|retrocommission|programme de partenaires|programme d'ambassadeurs/,
];

/** 中性词 + 门控词：仅同句共现时计入。 */
const GATED: Array<[string, RegExp]> = [
  ["수수료", /제휴|추천|파트너|수익 배분|수익배분/],
  ["報酬", /アフィリエイト|紹介|パートナー/],
  ["حصة", /الإحالة|الإيرادات|الشريك|التابع/],
  ["รายได้", /แนะนำ|พันธมิตร|แบ่ง|ส่วนแบ่ง/],
  ["comision", /afiliad|recomend|repart|participacion|ingresos|socios|embajadores/],
  ["commission", /affiliation|parrainage|part des revenus|partenaires|ambassadeur/],
  ["remise", /affiliation|parrainage|part des revenus/],
];

/** 返回命中词（空数组 = 干净）。 */
export function rebateViolations(text: string): string[] {
  const n = normalize(text);
  const out: string[] = [];
  for (const rx of HARD) {
    const m = rx.exec(n);
    if (m) out.push(m[0]);
  }
  for (const [word, gate] of GATED) {
    if (n.includes(word) && gate.test(n)) out.push(`${word}+context`);
  }
  return out;
}

type TextRow = { slug: string; locale: string; field: string; text: string };

describe("返佣文案清理 migration-027（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(read("database/migration-006-platform-rewards.sql")); // platform_faqs 表
    db.exec(read("database/migration-012-detail-sections.sql")); // 022 §3 前置
    db.exec(read("database/migration-019-funweb-subcategories.sql")); // J 组同款前置
    const { seedIfEmpty } = await import("@/lib/d1");
    await seedIfEmpty(makeD1(db)); // 43 家平台 + zh-CN 翻译行
    // 022 §3 ESLive 三区行要求 eslive 平台行存在（J 组同款最小行；seedIfEmpty 不种 Fun Web）。
    db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name) VALUES ('fun-web', 'Fun Web')").run();
    for (const [i, slug] of ["missav", "pornhub", "xvideos", "xnxx", "xhamster", "eslive", "nordvpn", "surfshark"].entries()) {
      db.prepare(
        "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, sort_order) VALUES (?, ?, ?, 'fun-web', ?, ?)",
      ).run(`t-${slug}`, slug, slug, `https://example.com/${slug}`, (i + 1) * 10);
    }
    db.exec(read("database/migration-016-tags.sql")); // 022 §4 前置（平台行落库后）
    db.exec(read("database/migration-022-content-enrichment.sql"));
    db.exec(read("database/migration-022-content-enrichment.sql"));
    db.exec(read("database/migration-027-rebate-cleanup-20261128.sql"));
    db.exec(read("database/migration-027-rebate-cleanup-20261128.sql"));
  });

  function introRows(): TextRow[] {
    const rows = db
      .prepare(
        "SELECT p.slug AS slug, p.tagline AS tagline, p.description AS description FROM platforms p WHERE p.category IN ('cex','dex')",
      )
      .all() as Array<{ slug: string; tagline: string; description: string }>;
    const out: TextRow[] = [];
    for (const r of rows) {
      out.push({ slug: r.slug, locale: "zh-CN", field: "platforms.tagline", text: r.tagline });
      out.push({ slug: r.slug, locale: "zh-CN", field: "platforms.description", text: r.description });
    }
    const trs = db
      .prepare(
        "SELECT p.slug AS slug, t.locale AS locale, t.tagline AS tagline, t.description AS description FROM platform_translations t JOIN platforms p ON p.id = t.platform_id WHERE p.category IN ('cex','dex')",
      )
      .all() as Array<{ slug: string; locale: string; tagline: string; description: string }>;
    for (const r of trs) {
      out.push({ slug: r.slug, locale: r.locale, field: "translations.tagline", text: r.tagline });
      out.push({ slug: r.slug, locale: r.locale, field: "translations.description", text: r.description });
    }
    return out;
  }

  function faq1Rows(): TextRow[] {
    const rows = db
      .prepare(
        "SELECT p.slug AS slug, f.locale AS locale, f.answer AS answer FROM platform_faqs f JOIN platforms p ON p.id = f.platform_id WHERE p.category IN ('cex','dex') AND f.sort_order = 1",
      )
      .all() as Array<{ slug: string; locale: string; answer: string }>;
    return rows.map((r) => ({ slug: r.slug, locale: r.locale, field: "faqs.Q1", text: r.answer }));
  }

  it("检查器本身：旧口径样本命中，中性手续费语境不误判", () => {
    const positive = [
      "联盟返佣最高 50%。",
      "affiliate commission of up to 50%",
      "추천 프로그램은 최대 30%의 수수료를 지급합니다。",
      "Le programme d'affiliation verse jusqu'à 60 % de commission.",
      "アフィリエイト報酬は最大50%。",
      "عمولة الشركاء التابعين تصل إلى 50%。",
      "ค่าคอมมิชชันพันธมิตรสูงสุด 50%",
      "comisión de afiliados de hasta el 50 %",
      "第二季聯盟計劃最高 25%。",
      "鏈上推薦計劃錢包自助開通。",
    ];
    for (const t of positive) expect(rebateViolations(t).length, t).toBeGreaterThan(0);
    const neutral = [
      "新人享 20% 手续费折扣。",
      "Trading fees are low.",
      "거래 수수료가 저렴합니다。",
      "Las comisiones de trading son bajas.",
      "Des frais de trading réduits.",
      "取引手数料が安いです。",
      "新用户手续费返还券。",
      "Jupiter 卡消费 2% 返现。",
    ];
    for (const t of neutral) expect(rebateViolations(t), t).toEqual([]);
  });

  it("A 清单：9 家介绍（28 家 CEX/DEX 全量）与 FAQ Q1 全语言无返佣/佣金/分成词", () => {
    const intros = introRows();
    // 28 家基础行 + 翻译行：zh-CN 28 行 + 022 的 9 家 × 8 语言 = 100 行翻译。
    const trCount = (
      db.prepare(
        "SELECT COUNT(*) AS n FROM platform_translations t JOIN platforms p ON p.id = t.platform_id WHERE p.category IN ('cex','dex')",
      ).get() as { n: number }
    ).n;
    expect(trCount).toBe(28 + 9 * 8);
    for (const slug of SLUGS) {
      const locs = db
        .prepare(
          "SELECT locale FROM platform_translations WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?) ORDER BY locale",
        )
        .all(slug) as Array<{ locale: string }>;
      expect(locs.map((r) => r.locale).sort(), `${slug} 翻译语言`).toEqual([...LOCALES].sort());
    }
    const badIntro = intros.filter((r) => rebateViolations(r.text).length > 0);
    expect(badIntro.map((r) => `${r.slug}/${r.locale}/${r.field}:${rebateViolations(r.text).join(",")}`)).toEqual([]);

    const faqs = faq1Rows();
    expect(faqs.filter((r) => SLUGS.includes(r.slug)).length).toBe(9 * 9);
    const badFaq = faqs.filter((r) => rebateViolations(r.text).length > 0);
    expect(badFaq.map((r) => `${r.slug}/${r.locale}:${rebateViolations(r.text).join(",")}`)).toEqual([]);
  });

  it("en tagline 已补译：9 家 en tagline 均不含 CJK", () => {
    const cjk = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/;
    for (const slug of SLUGS) {
      const row = db
        .prepare(
          "SELECT tagline FROM platform_translations WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?) AND locale = 'en'",
        )
        .get(slug) as { tagline: string };
      expect(row?.tagline, `${slug}/en tagline`).toBeTruthy();
      expect(row.tagline, `${slug}/en tagline 仍为中文`).not.toMatch(cjk);
    }
  });

  it("Q1 答案与介绍译文一致（J 组同款规则，非 zh-CN 语言）", () => {
    for (const slug of SLUGS) {
      for (const loc of LOCALES.filter((l) => l !== "zh-CN")) {
        const faq = db
          .prepare(
            "SELECT answer FROM platform_faqs WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?) AND locale = ? AND sort_order = 1",
          )
          .get(slug, loc) as { answer: string };
        const desc = db
          .prepare(
            "SELECT description FROM platform_translations WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?) AND locale = ?",
          )
          .get(slug, loc) as { description: string };
        expect(faq.answer, `${slug}/${loc} Q1`).toBe(desc.description);
      }
    }
  });

  it("B 披露句已去：9 家 Q2 模板无联盟佣金披露句（2026-11-28 用户决定），其余合规表述完整；赌场 Q2 披露句保留", () => {
    for (const slug of SLUGS) {
      const zh = db
        .prepare(
          "SELECT answer FROM platform_faqs WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?) AND locale = 'zh-CN' AND sort_order = 2",
        )
        .get(slug) as { answer: string };
      expect(zh.answer, `${slug} Q2 zh-CN`).toBe(Q2_ZH);
      const en = db
        .prepare(
          "SELECT answer FROM platform_faqs WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?) AND locale = 'en' AND sort_order = 2",
        )
        .get(slug) as { answer: string };
      expect(en.answer, `${slug} Q2 en`).toBe(
        "Only for users aged 18+ in compliant regions. Please follow your local laws and regulations.",
      );
      expect(en.answer, `${slug} Q2 en 仍含披露`).not.toContain("affiliate");
    }
    // 赌场对照：rollbit Q2 披露句原样保留。
    const rollbitZh = db
      .prepare(
        "SELECT answer FROM platform_faqs WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'rollbit') AND locale = 'zh-CN' AND sort_order = 2",
      )
      .get() as { answer: string };
    expect(rollbitZh.answer, "rollbit Q2 zh-CN").toBe(Q2_ZH_CASINO);
  });

  it("范围守卫：赌场行已随 migration-034 同步改写（介绍干净，见 tests/casino-rebate-cleanup-20261128.test.ts）", () => {
    const rollbit = db.prepare("SELECT tagline FROM platforms WHERE slug = 'rollbit'").get() as { tagline: string };
    expect(rollbit.tagline).not.toContain("推荐返佣");
    expect(rebateViolations(rollbit.tagline)).toEqual([]);
    expect(rollbit.tagline).toBe("加密娱乐场与 1000 倍杠杆交易平台，首日 15% 返水。");
    const duelbitsEn = db
      .prepare(
        "SELECT description FROM platform_translations WHERE platform_id = (SELECT id FROM platforms WHERE slug = 'duelbits') AND locale = 'en'",
      )
      .get() as { description: string };
    expect(duelbitsEn.description).not.toContain("revenue share");
    expect(rebateViolations(duelbitsEn.description)).toEqual([]);
    expect(duelbitsEn.description).toBe(
      "A crypto casino and sportsbook offering 4,000–5,000+ games; the Rookie Rush new-player offer includes 500 free spins and a $100 free bet, plus Ace's Rewards rakeback.",
    );
  });

  it("种子副本同步：lib/data/platforms.ts 的 9 家介绍干净", async () => {
    const { PLATFORMS } = (await import("@/lib/data/platforms")) as {
      PLATFORMS: Array<{ slug: string; tagline: string; description: string }>;
    };
    for (const slug of SLUGS) {
      const p = PLATFORMS.find((x) => x.slug === slug);
      expect(p, slug).toBeTruthy();
      expect(rebateViolations(p!.tagline), `${slug} tagline`).toEqual([]);
      expect(rebateViolations(p!.description), `${slug} description`).toEqual([]);
    }
  });

  it("种子文件静态核查：9 家介绍与 FAQ Q1 行干净（奖励旧行与 Q2 不在核查范围）", () => {
    const files = [
      "database/seed.sql",
      "database/migration-022-content-enrichment.sql",
      "database/seed-expansion-candidates-20261127.sql",
      "database/migration-027-rebate-cleanup-20261128.sql",
    ];
    const hitsSlug = (line: string, slug: string) =>
      line.includes(`'cand_${slug}'`) ||
      line.includes(`slug = '${slug}'`) ||
      line.includes(`('${slug}',`) ||
      line.includes(`faq-${slug}-`);
    for (const f of files) {
      const lines = read(f).split("\n");
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (line.includes("platform_rewards")) continue;
        if (/faq-[a-z0-9-]+-[a-z]{2}(?:-[A-Z]{2})?-[23]/.test(line)) continue;
        if (!SLUGS.some((s) => hitsSlug(line, s))) continue;
        expect(rebateViolations(line), `${f}:${i + 1}`).toEqual([]);
      }
    }
  });
});
