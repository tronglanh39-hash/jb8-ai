/**
 * FAQ Q2 披露句移除（F5，2026-11-28 用户 03:07 决定）实测：
 * 交易所（CEX/DEX）28 家 × 9 语言 = 252 行 Q2 答案去掉
 * 「本页包含联盟佣金链接…」一句（各语言译句）；答案其余部分
 * （18+ 合规地区、遵守当地法律法规）一字不动。
 * 赌场 15 家 × 9 语言 = 135 行 Q2 披露句保留；Fun Web 8 站 Q2 本无披露句，不动。
 *
 * 内存 D1（node:sqlite）：seedIfEmpty（43 家平台）+
 * seed-platform-faqs.sql（783 行）+ migration-022 两遍（378 行）+
 * Fun Web FAQ 行（seed-fun-web.sql 与 migration-018 的 platform_faqs
 * 行，216 行）+ migration-027 两遍（与线上库状态一致）。
 * 种子文件本身已改干净，故先把交易所 Q2 答案恢复为旧模板（模拟线上
 * D1 迁移前状态），再应用 migration-033 两遍，验证迁移本身有效且幂等。
 * 只用本地库，不动线上 D1。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeAll } from "vitest";

const { db, makeD1 } = await import("./fake-d1");

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"] as const;
type Locale = (typeof LOCALES)[number];

const EXCHANGES = [
  "1inch", "aster", "binance", "bitget", "bybit", "coinbase", "cwallet",
  "gate-io", "gmx", "hyperliquid", "imtoken", "kraken", "kucoin", "metamask",
  "okx", "pancakeswap", "tokenpocket", "uniswap", "upbit",
  "bingx", "coinex", "dydx", "htx", "jupiter", "lighter", "mexc", "paradex", "phemex",
];
const CASINOS = [
  "bc-game", "betfury", "betpanda", "cloudbet", "dexsport", "rainbet",
  "roobet", "shuffle", "stake", "thrill",
  "duelbits", "fortunejack", "gamdom", "rollbit", "sportsbet",
];
const FUNWEB = ["missav", "pornhub", "xvideos", "xnxx", "xhamster", "eslive", "nordvpn", "surfshark"];

/** 各语言披露句的特征片段（SQL LIKE 与正文 grep 共用）。 */
const DISC: Record<Locale, string> = {
  "zh-CN": "联盟佣金链接",
  "zh-TW": "聯盟佣金連結",
  en: "affiliate commission links",
  ko: "제휴 수수료 링크",
  ja: "アフィリエイトリンクが含まれています",
  ar: "روابط عمولة تابعة",
  th: "ค่าคอมมิชชันพันธมิตร",
  es: "comisión de afiliados",
  fr: "commission d'affiliation",
};

/** 交易所 Q2 旧答案（迁移前，含披露句）。 */
const OLD_ANS: Record<Locale, string> = {
  "zh-CN": "仅限18+合规地区用户。本页包含联盟佣金链接，但不影响平台的独立客观排名。请遵守当地法律法规。",
  "zh-TW": "僅限18+合規地區用戶。本頁包含聯盟佣金連結，但不影響平台的獨立客觀排名。請遵守當地法律法規。",
  en: "Only for users aged 18+ in compliant regions. This page contains affiliate commission links, which do not affect the platform's independent, objective ranking. Please follow your local laws and regulations.",
  ko: "18세 이상이며 규정을 준수하는 지역의 사용자만 이용할 수 있습니다. 이 페이지에는 제휴 수수료 링크가 포함되어 있지만, 플랫폼의 독립적이고 객관적인 순위에는 영향을 주지 않습니다. 현지 법규를 준수해 주세요.",
  ja: "18歳以上で、法令に適合する地域のユーザーのみご利用いただけます。本ページにはアフィリエイトリンクが含まれていますが、プラットフォームの独立した客観的なランキングには影響しません。現地の法令を遵守してください。",
  ar: "للمستخدمين البالغين 18 عامًا فأكثر في المناطق المتوافقة مع القوانين فقط. تحتوي هذه الصفحة على روابط عمولة تابعة، لكنها لا تؤثر على التصنيف المستقل والموضوعي للمنصة. يُرجى الالتزام بالقوانين واللوائح المحلية.",
  th: "สำหรับผู้ใช้ที่มีอายุ 18 ปีขึ้นไปในพื้นที่ที่ถูกต้องตามกฎหมายเท่านั้น หน้านี้มีลิงก์ค่าคอมมิชชันพันธมิตร แต่ไม่มีผลต่อการจัดอันดับที่เป็นอิสระและเป็นกลางของแพลตฟอร์ม โปรดปฏิบัติตามกฎหมายและข้อบังคับท้องถิ่น",
  es: "Solo para usuarios mayores de 18 años en regiones donde su uso es legal. Esta página contiene enlaces de comisión de afiliados, que no afectan la clasificación independiente y objetiva de la plataforma. Respeta las leyes y normativas locales.",
  fr: "Réservé aux utilisateurs de 18 ans et plus dans les régions conformes à la loi. Cette page contient des liens de commission d'affiliation, qui n'affectent pas le classement indépendant et objectif de la plateforme. Veuillez respecter les lois et réglementations locales.",
};

/** 交易所 Q2 新答案（迁移后，披露句已去，其余一字不动）。 */
const NEW_ANS: Record<Locale, string> = {
  "zh-CN": "仅限18+合规地区用户。请遵守当地法律法规。",
  "zh-TW": "僅限18+合規地區用戶。請遵守當地法律法規。",
  en: "Only for users aged 18+ in compliant regions. Please follow your local laws and regulations.",
  ko: "18세 이상이며 규정을 준수하는 지역의 사용자만 이용할 수 있습니다. 현지 법규를 준수해 주세요.",
  ja: "18歳以上で、法令に適合する地域のユーザーのみご利用いただけます。現地の法令を遵守してください。",
  ar: "للمستخدمين البالغين 18 عامًا فأكثر في المناطق المتوافقة مع القوانين فقط. يُرجى الالتزام بالقوانين واللوائح المحلية.",
  th: "สำหรับผู้ใช้ที่มีอายุ 18 ปีขึ้นไปในพื้นที่ที่ถูกต้องตามกฎหมายเท่านั้น โปรดปฏิบัติตามกฎหมายและข้อบังคับท้องถิ่น",
  es: "Solo para usuarios mayores de 18 años en regiones donde su uso es legal. Respeta las leyes y normativas locales.",
  fr: "Réservé aux utilisateurs de 18 ans et plus dans les régions conformes à la loi. Veuillez respecter les lois et réglementations locales.",
};

type Q2Row = { slug: string; locale: string; answer: string };

function q2Rows(): Q2Row[] {
  return db
    .prepare(
      "SELECT p.slug AS slug, f.locale AS locale, f.answer AS answer FROM platform_faqs f JOIN platforms p ON p.id = f.platform_id WHERE f.sort_order = 2 ORDER BY p.slug, f.locale",
    )
    .all() as Q2Row[];
}

function allFaqRows(): Array<{ id: string; answer: string }> {
  return db.prepare("SELECT id, answer FROM platform_faqs ORDER BY id").all() as Array<{ id: string; answer: string }>;
}

/** 迁移前快照（恢复旧答案后、应用 028 前）与迁移后快照。 */
const beforeQ2 = new Map<string, string>();
const afterQ2 = new Map<string, string>();
const beforeAllRows = new Map<string, string>();
const afterAllRows = new Map<string, string>();
let beforeCounts = { total: 0, q2: 0, exDisc: 0, caDisc: 0, fwDisc: 0 };

describe("FAQ Q2 披露句移除 migration-033（内存 D1 实测）", () => {
  beforeAll(async () => {
    db.exec(read("database/migration-006-platform-rewards.sql")); // platform_faqs 表
    db.exec(read("database/migration-012-detail-sections.sql")); // 022 §3 前置
    db.exec(read("database/migration-019-funweb-subcategories.sql")); // J 组同款前置
    const { seedIfEmpty } = await import("@/lib/d1");
    await seedIfEmpty(makeD1(db)); // 43 家平台
    db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name) VALUES ('fun-web', 'Fun Web')").run();
    for (const [i, slug] of FUNWEB.entries()) {
      db.prepare(
        "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, sort_order) VALUES (?, ?, ?, 'fun-web', ?, ?)",
      ).run(`t-${slug}`, slug, slug, `https://example.com/${slug}`, (i + 1) * 10);
    }
    db.exec(read("database/migration-016-tags.sql")); // 022 §4 前置（平台行落库后）
    db.exec(read("database/seed-platform-faqs.sql")); // 29 家 × 9 语言 × 3 条 = 783 行
    db.exec(read("database/migration-022-content-enrichment.sql"));
    db.exec(read("database/migration-022-content-enrichment.sql"));
    // Fun Web FAQ 行：只取两文件的 platform_faqs INSERT 行（216 行），
    // 平台行已在上面手动补种，不跑整文件（整文件要 migration-015 的列）。
    for (const f of ["database/seed-fun-web.sql", "database/migration-018-funweb-vpn.sql"]) {
      for (const line of read(f).split("\n")) {
        if (/^INSERT OR (REPLACE|IGNORE) INTO platform_faqs /.test(line)) db.exec(line);
      }
    }
    db.exec(read("database/migration-027-rebate-cleanup-20261128.sql"));
    db.exec(read("database/migration-027-rebate-cleanup-20261128.sql"));

    // 恢复旧答案，模拟线上 D1 迁移前状态（种子文件本身已改干净）。
    for (const loc of LOCALES) {
      db.prepare(
        "UPDATE platform_faqs SET answer = ? WHERE locale = ? AND sort_order = 2 AND platform_id IN (SELECT id FROM platforms WHERE category IN ('cex','dex'))",
      ).run(OLD_ANS[loc], loc);
    }
    for (const r of q2Rows()) beforeQ2.set(`${r.slug}/${r.locale}`, r.answer);
    for (const r of allFaqRows()) beforeAllRows.set(r.id, r.answer);
    beforeCounts = {
      total: (db.prepare("SELECT COUNT(*) AS n FROM platform_faqs").get() as { n: number }).n,
      q2: (db.prepare("SELECT COUNT(*) AS n FROM platform_faqs WHERE sort_order = 2").get() as { n: number }).n,
      exDisc: q2Rows().filter((r) => EXCHANGES.includes(r.slug) && r.answer.includes(DISC[r.locale as Locale])).length,
      caDisc: q2Rows().filter((r) => CASINOS.includes(r.slug) && r.answer.includes(DISC[r.locale as Locale])).length,
      fwDisc: q2Rows().filter((r) => FUNWEB.includes(r.slug) && r.answer.includes(DISC[r.locale as Locale])).length,
    };

    // 应用 migration-033 两遍：验证有效 + 幂等。
    db.exec(read("database/migration-033-faq-q2-disclosure-removal-20261128.sql"));
    db.exec(read("database/migration-033-faq-q2-disclosure-removal-20261128.sql"));
    for (const r of q2Rows()) afterQ2.set(`${r.slug}/${r.locale}`, r.answer);
    for (const r of allFaqRows()) afterAllRows.set(r.id, r.answer);
  });

  it("迁移前模拟：Q2 共 459 行（交易所 252 + 赌场 135 + Fun Web 72），披露句分布正确", () => {
    expect(beforeCounts.total).toBe(783 + 378 + 216); // 1377 行
    expect(beforeCounts.q2).toBe(459);
    expect(beforeCounts.exDisc).toBe(28 * 9);
    expect(beforeCounts.caDisc).toBe(15 * 9);
    expect(beforeCounts.fwDisc).toBe(0);
    // 迁移前交易所 Q2 答案逐字等于旧模板（模拟状态本身正确）。
    for (const slug of EXCHANGES) {
      for (const loc of LOCALES) {
        expect(beforeQ2.get(`${slug}/${loc}`), `${slug}/${loc} 旧答案`).toBe(OLD_ANS[loc]);
      }
    }
  });

  it("交易所 Q2：252 行披露句清零，答案逐字等于新模板（28 家 × 9 语言全量）", () => {
    for (const slug of EXCHANGES) {
      for (const loc of LOCALES) {
        const ans = afterQ2.get(`${slug}/${loc}`);
        expect(ans, `${slug}/${loc} 缺失`).toBeTruthy();
        expect(ans, `${slug}/${loc} 仍含披露句`).not.toContain(DISC[loc]);
        expect(ans, `${slug}/${loc} 答案`).toBe(NEW_ANS[loc]);
        // 其余部分完整：18+ 年龄门槛表述仍在（各语言写法不同，均含 18）。
        expect(ans, `${slug}/${loc} 缺 18`).toContain("18");
      }
    }
    const exDiscAfter = q2Rows().filter(
      (r) => EXCHANGES.includes(r.slug) && r.answer.includes(DISC[r.locale as Locale]),
    ).length;
    expect(exDiscAfter).toBe(0);
  });

  it("赌场 Q2 不动：135 行披露句仍在，答案逐字等于旧模板", () => {
    for (const slug of CASINOS) {
      for (const loc of LOCALES) {
        expect(afterQ2.get(`${slug}/${loc}`), `${slug}/${loc}`).toBe(OLD_ANS[loc]);
        expect(afterQ2.get(`${slug}/${loc}`), `${slug}/${loc} 披露句`).toContain(DISC[loc]);
        expect(afterQ2.get(`${slug}/${loc}`), `${slug}/${loc} 与迁移前一致`).toBe(beforeQ2.get(`${slug}/${loc}`));
      }
    }
  });

  it("Fun Web Q2 不动：72 行无披露句，迁移前后答案一字未变", () => {
    for (const slug of FUNWEB) {
      for (const loc of LOCALES) {
        const ans = afterQ2.get(`${slug}/${loc}`);
        expect(ans, `${slug}/${loc} 缺失`).toBeTruthy();
        expect(ans, `${slug}/${loc} 不应含披露句`).not.toContain(DISC[loc]);
        expect(ans, `${slug}/${loc} 与迁移前一致`).toBe(beforeQ2.get(`${slug}/${loc}`));
      }
    }
  });

  it("其余不动：Q1/Q3 行与总行数不变，迁移后全表快照除 252 行外一致", () => {
    expect(afterAllRows.size).toBe(beforeAllRows.size);
    expect(afterAllRows.size).toBe(1377);
    const changed = [...beforeAllRows.keys()].filter((id) => beforeAllRows.get(id) !== afterAllRows.get(id));
    expect(changed.length).toBe(252);
    expect(changed.every((id) => /-2$/.test(id))).toBe(true);
    for (const id of changed) {
      expect(afterAllRows.get(id), id).not.toContain("联盟");
    }
  });

  it("种子文件静态核查：三处种子/迁移文件交易所 Q2 披露句 0 残留、赌场 Q2 披露句全保留、答案逐字正确", () => {
    const files: Array<[string, number, number]> = [
      // [文件， 交易所 Q2 行数， 赌场 Q2 行数]
      ["database/seed-platform-faqs.sql", 19 * 9, 10 * 9],
      ["database/migration-022-content-enrichment.sql", 9 * 9, 5 * 9],
      ["database/seed-expansion-candidates-20261127.sql", 9 * 2, 5 * 2],
    ];
    const rowRe =
      /INSERT OR (?:REPLACE|IGNORE) INTO platform_faqs \(id, platform_id, locale, question, answer, sort_order, status, created_by\) VALUES \('([^']+)', \(SELECT id FROM platforms WHERE slug = '([a-z0-9-]+)'\), '([a-zA-Z-]+)', '((?:[^']|'')*)', '((?:[^']|'')*)', (\d),/;
    for (const [f, exTotal, caTotal] of files) {
      let ex = 0;
      let exDisc = 0;
      let ca = 0;
      let caDisc = 0;
      for (const line of read(f).split("\n")) {
        const m = rowRe.exec(line);
        if (!m || m[6] !== "2") continue;
        const slug = m[2];
        const loc = m[3] as Locale;
        const ans = m[5].replace(/''/g, "'");
        if (EXCHANGES.includes(slug)) {
          ex++;
          if (ans.includes(DISC[loc])) exDisc++;
          expect(ans, `${f} ${slug}/${loc} 答案`).toBe(NEW_ANS[loc]);
        } else if (CASINOS.includes(slug)) {
          ca++;
          if (ans.includes(DISC[loc])) caDisc++;
          expect(ans, `${f} ${slug}/${loc} 答案`).toBe(OLD_ANS[loc]);
        }
      }
      expect(ex, `${f} 交易所 Q2 行数`).toBe(exTotal);
      expect(exDisc, `${f} 交易所 Q2 披露残留`).toBe(0);
      expect(ca, `${f} 赌场 Q2 行数`).toBe(caTotal);
      expect(caDisc, `${f} 赌场 Q2 披露保留`).toBe(caTotal);
    }
    // 种子副本一致：seed-expansion-candidates 的 28 行与 migration-022 同 id 行答案相同。
    const readAnswers = (f: string) => {
      const map = new Map<string, string>();
      for (const line of read(f).split("\n")) {
        const m = rowRe.exec(line);
        if (m) map.set(m[1], m[5].replace(/''/g, "'"));
      }
      return map;
    };
    const exp = readAnswers("database/seed-expansion-candidates-20261127.sql");
    const m22 = readAnswers("database/migration-022-content-enrichment.sql");
    for (const [id, ans] of exp) {
      if (!id.endsWith("-2")) continue;
      expect(m22.get(id), `副本一致 ${id}`).toBe(ans);
    }
  });

  it("迁移文件自查：migration-033 只含 9 条 UPDATE，均带类别 + 披露句 LIKE 守卫", () => {
    const sql = read("database/migration-033-faq-q2-disclosure-removal-20261128.sql");
    const noComments = sql
      .split("\n")
      .filter((l) => !l.trimStart().startsWith("--"))
      .join("\n");
    const updates = noComments
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s.startsWith("UPDATE platform_faqs SET"));
    expect(updates).toHaveLength(9);
    for (const u of updates) {
      expect(u).toContain("category IN ('cex', 'dex')");
      expect(u).toContain("sort_order = 2");
      expect(u).toContain("LIKE '%");
    }
    expect(sql).not.toContain("casino");
    expect(sql).not.toContain("fun-web");
  });
});
