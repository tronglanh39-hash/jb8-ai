/**
 * I 组：奖励补齐 + 交易所奖励展示口径（2026-11-27）实测。
 * 内存 D1（node:sqlite）+ d1-schema + migration-006 + migration-011；
 * 旧态从两个奖励种子文件 + 扩容种子 + migration-015（ESLive）+ migration-018（VPN）
 * 中提取 platform_rewards 行还原（平台行用最小行补齐，affiliate_url 写哨兵值）；
 * 再把 migration-021 应用两遍，验证幂等与全部断言。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, beforeAll } from "vitest";

const { db } = await import("./fake-d1");

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"];
const SCOPE = [
  "binance", "okx", "bitget", "kucoin", "tokenpocket", "gmx", "hyperliquid", "aster",
  "pancakeswap", "imtoken", "mexc", "htx", "bingx", "coinex", "phemex", "dydx", "jupiter",
  "lighter", "paradex", "duelbits", "rollbit", "gamdom", "sportsbet", "fortunejack",
];
const CEXDEX = [
  "binance", "okx", "bitget", "kucoin", "tokenpocket", "gmx", "hyperliquid", "aster",
  "pancakeswap", "imtoken", "mexc", "htx", "bingx", "coinex", "phemex", "dydx", "jupiter",
  "lighter", "paradex",
];
const BANNED = /返佣|佣金|分成|联盟|推荐人|推荐计划|次级/;
const SLUG_CATEGORY: Record<string, string> = {
  binance: "cex", okx: "cex", bitget: "cex", kucoin: "cex", bybit: "cex",
  coinbase: "cex", kraken: "cex", gate: "cex", upbit: "cex", cwallet: "cex",
  mexc: "cex", htx: "cex", bingx: "cex", coinex: "cex", phemex: "cex",
  gmx: "dex", hyperliquid: "dex", aster: "dex", "1inch": "dex", pancakeswap: "dex",
  uniswap: "dex", tokenpocket: "dex", imtoken: "dex", metamask: "dex",
  dydx: "dex", jupiter: "dex", lighter: "dex", paradex: "dex",
  shuffle: "casino", thrill: "casino", betfury: "casino",
  betpanda: "casino", rainbet: "casino", cloudbet: "casino", dexsport: "casino",
  roobet: "casino", duelbits: "casino", rollbit: "casino", gamdom: "casino",
  sportsbet: "casino", fortunejack: "casino", bcgame: "casino",
  nordvpn: "fun-web", surfshark: "fun-web", eslive: "fun-web",
};

const readSql = (name: string) => fs.readFileSync(path.join(process.cwd(), "database", name), "utf8");

/** 从 SQL 文本中提取 INSERT ... INTO platform_rewards 的完整语句（按引号切分，防正文内分号误切）。 */
function extractRewardInserts(sql: string): string[] {
  const out: string[] = [];
  const re = /INSERT\s+(?:OR\s+REPLACE\s+)?INTO\s+platform_rewards\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sql)) !== null) {
    const start = m.index;
    let j = re.lastIndex;
    let inStr = false;
    while (j < sql.length) {
      const c = sql[j];
      if (inStr) {
        if (c === "'") {
          if (sql[j + 1] === "'") {
            j += 2;
            continue;
          }
          inStr = false;
        }
      } else if (c === "'") {
        inStr = true;
      } else if (c === ";") {
        j += 1;
        break;
      }
      j += 1;
    }
    out.push(sql.slice(start, j));
    re.lastIndex = j;
  }
  return out;
}

type RewardRow = {
  id: string;
  title: string;
  body: string;
  badge: string;
  status: string;
  source_url: string;
  verified_at: string;
  verified_by: string;
};

const rewardRow = (slug: string, locale: string) =>
  db
    .prepare(
      "SELECT id, title, body, badge, status, source_url, verified_at, verified_by FROM platform_rewards WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?) AND locale = ?",
    )
    .get(slug, locale) as RewardRow | undefined;

const countRows = (slug: string) =>
  (db.prepare("SELECT COUNT(*) AS n FROM platform_rewards WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?)").get(slug) as { n: number }).n;

let migration021 = "";
let affiliateBefore: Array<{ slug: string; affiliate_url: string }> = [];

describe("I 组奖励补齐 migration-021（内存 D1 实测）", () => {
  beforeAll(() => {
    db.exec(readSql("migration-006-platform-rewards.sql"));
    db.exec(readSql("migration-011-rewards-traceability.sql"));
    // 旧态：平台行（最小行）+ 奖励行（从既有文件提取）。
    const rewardFiles = [
      "seed-platform-rewards-20261127.sql",
      "seed-platform-rewards-bcgame.sql",
      "seed-expansion-candidates-20261127.sql",
      "migration-015-funweb-adjust.sql",
      "migration-018-funweb-vpn.sql",
    ];
    const slugs = new Set<string>();
    const sqlByFile = new Map<string, string>();
    for (const name of rewardFiles) {
      const sql = readSql(name);
      sqlByFile.set(name, sql);
      for (const m of sql.matchAll(/WHERE slug = '([^']+)'/g)) slugs.add(m[1]);
    }
    for (const [slug, label] of [["cex", "CEX"], ["dex", "DEX"], ["casino", "Casino"], ["fun-web", "Fun Web"]] as const) {
      db.prepare("INSERT OR IGNORE INTO platform_categories (slug, name, description, sort_order, active) VALUES (?, ?, '', 1, 1)").run(slug, label);
    }
    let i = 0;
    for (const slug of [...slugs].sort()) {
      db.prepare(
        "INSERT OR IGNORE INTO platforms (id, slug, name, category, official_url, affiliate_url, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)",
      ).run(`seed_${slug}`, slug, slug, SLUG_CATEGORY[slug] ?? "cex", "https://example.com", `https://example.com/aff/${slug}`, i++);
    }
    let restored = 0;
    for (const name of rewardFiles) {
      for (const stmt of extractRewardInserts(sqlByFile.get(name)!)) {
        db.exec(stmt);
        restored += 1;
      }
    }
    // 旧态共 316 行：252（28 家，BK8 已下线）+ 9（BC.GAME）+ 28（新 14 家 zh-CN/en）+ 9（ESLive）+ 18（VPN）。
    expect(restored).toBe(316);
    expect(countRows("binance")).toBe(9);
    expect(countRows("mexc")).toBe(2);
    expect(countRows("nordvpn")).toBe(9);
    expect(countRows("eslive")).toBe(9);

    affiliateBefore = db.prepare("SELECT slug, affiliate_url FROM platforms ORDER BY slug").all() as typeof affiliateBefore;
    migration021 = readSql("migration-021-rewards-completion.sql");
    // 应用两遍（幂等）。
    db.exec(migration021);
    db.exec(migration021);
  });

  it("迁移后行数正确：316 旧行 + 98 新增行 = 414 行", () => {
    const n = (db.prepare("SELECT COUNT(*) AS n FROM platform_rewards").get() as { n: number }).n;
    expect(n).toBe(414);
  });

  it("24 家 scope 平台每家 9 行齐全", () => {
    for (const slug of SCOPE) expect(countRows(slug)).toBe(9);
  });

  it("scope 内非草稿行 source_url 为 HTTPS、核验日期与核验人齐全", () => {
    const bad = db
      .prepare(
        `SELECT pr.id FROM platform_rewards pr JOIN platforms p ON p.id = pr.platform_id
         WHERE p.slug IN (${SCOPE.map(() => "?").join(",")}) AND pr.status != 'draft'
         AND (pr.source_url NOT LIKE 'https://%' OR pr.verified_at != '2026-11-27' OR pr.verified_by != 'rewards-completion-20261127')`,
      )
      .all(...SCOPE) as Array<{ id: string }>;
    expect(bad).toEqual([]);
  });

  it("5 家待核实结论：Binance/OKX/Bitget 转已核实，KuCoin/TokenPocket 仍待核实（BK8 已下线，不在 scope 内）", () => {
    const binance = rewardRow("binance", "zh-CN")!;
    expect(binance.status).toBe("published");
    expect(binance.body).toContain("100 美元");
    expect(binance.source_url).toContain("binance.com/en/support/faq/how-to-get-welcome-rewards");
    expect(rewardRow("okx", "zh-CN")!.status).toBe("published");
    expect(rewardRow("okx", "zh-CN")!.body).toContain("100%");
    expect(rewardRow("bitget", "zh-CN")!.status).toBe("published");
    expect(rewardRow("bitget", "zh-CN")!.body).toContain("6,000 USDT");
    expect(rewardRow("kucoin", "zh-CN")!.status).toBe("pending_verification");
    expect(rewardRow("tokenpocket", "zh-CN")!.status).toBe("pending_verification");
    // 待核实行无 badge、无 CTA（沿用旧行约定）。
    expect(rewardRow("kucoin", "zh-CN")!.badge).toBe("");
    expect(rewardRow("tokenpocket", "zh-CN")!.badge).toBe("");
  });

  it("交易所奖励文案不含返佣分成数字（全部 19 家 CEX/DEX × 9 语言）", () => {
    const bad: Array<{ slug: string; locale: string; field: string; value: string }> = [];
    for (const slug of CEXDEX) {
      const rows = db
        .prepare(
          "SELECT locale, title, body, badge FROM platform_rewards WHERE platform_id = (SELECT id FROM platforms WHERE slug = ?)",
        )
        .all(slug) as Array<{ locale: string; title: string; body: string; badge: string }>;
      expect(rows).toHaveLength(9);
      for (const r of rows) {
        for (const field of ["title", "body", "badge"] as const) {
          if (r[field] && BANNED.test(r[field])) bad.push({ slug, locale: r.locale, field, value: r[field] });
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("旧交易所返佣口径改写：GMX/Hyperliquid/Aster 只留新用户一侧优惠；已结束行无推荐奖励数字", () => {
    const gmx = rewardRow("gmx", "zh-CN")!;
    expect(gmx.title).toBe("GMX 手续费折扣");
    expect(gmx.body).not.toContain("5%–15%");
    expect(gmx.body).toContain("5% 或 10% 折扣");
    expect(gmx.badge).toBe("手续费折扣 5%–10%");
    const hyper = rewardRow("hyperliquid", "zh-CN")!;
    expect(hyper.title).toBe("Hyperliquid 手续费折扣");
    expect(hyper.body).toContain("4% 折扣");
    expect(hyper.badge).toBe("4% 手续费折扣");
    const aster = rewardRow("aster", "zh-CN")!;
    expect(aster.title).toBe("Aster 手续费返还");
    expect(aster.badge).toBe("5% 手续费返还");
    expect(aster.body).toContain("5% 手续费返还");
    const cake = rewardRow("pancakeswap", "zh-CN")!;
    expect(cake.status).toBe("ended");
    expect(cake.body).toContain("已归档下线");
    expect(cake.body).not.toContain("3%");
    const im = rewardRow("imtoken", "zh-CN")!;
    expect(im.status).toBe("ended");
    expect(im.body).toContain("2026-03-16");
  });

  it("新 14 家：9 家 CEX/DEX 改写为用户向福利，5 家 Casino 补齐 7 语言与 badge", () => {
    expect(rewardRow("mexc", "zh-CN")!.body).toContain("10,000 USDT");
    expect(rewardRow("mexc", "zh-CN")!.body).not.toContain("70%");
    expect(rewardRow("htx", "zh-CN")!.body).toContain("100 USDT");
    expect(rewardRow("bingx", "zh-CN")!.body).toContain("7,700 USDT");
    expect(rewardRow("coinex", "zh-CN")!.body).toContain("100 USDT");
    expect(rewardRow("phemex", "zh-CN")!.body).toContain("15,000 USDT");
    expect(rewardRow("dydx", "zh-CN")!.title).toBe("dYdX 手续费优惠");
    expect(rewardRow("dydx", "zh-CN")!.badge).toContain("$550");
    expect(rewardRow("jupiter", "zh-CN")!.title).toBe("Jupiter 持卡消费返现");
    expect(rewardRow("jupiter", "zh-CN")!.body).toContain("2%");
    expect(rewardRow("lighter", "zh-CN")!.title).toBe("Lighter 手续费优惠");
    expect(rewardRow("lighter", "zh-CN")!.body).toContain("0 手续费");
    expect(rewardRow("paradex", "zh-CN")!.title).toBe("Paradex XP 奖励");
    expect(rewardRow("paradex", "zh-CN")!.body).toContain("5% XP");
    // 7 语言补行（以 ko 为例）与 Casino badge。
    expect(rewardRow("mexc", "ko")!.body).toContain("10,000 USDT");
    expect(rewardRow("duelbits", "ko")!.badge).toContain("500");
    expect(rewardRow("rollbit", "ko")!.badge).toContain("15%");
    expect(rewardRow("gamdom", "ko")!.badge).toContain("15%");
    expect(rewardRow("fortunejack", "ko")!.badge).toContain("500%");
    const sportsbet = rewardRow("sportsbet", "zh-CN")!;
    expect(sportsbet.body).toContain("体育流水 10x");
    expect(sportsbet.body).toContain("娱乐场 40x");
    expect(sportsbet.badge).toBe("100% 最高 300 USDT");
    // 九语言行齐全（以 mexc / duelbits 为例）。
    for (const loc of LOCALES) {
      expect(rewardRow("mexc", loc)).toBeDefined();
      expect(rewardRow("duelbits", loc)).toBeDefined();
    }
  });

  it("VPN 18 行与 ESLive 9 行未被 migration-021 改动", () => {
    expect(countRows("nordvpn") + countRows("surfshark")).toBe(18);
    expect(countRows("eslive")).toBe(9);
    const touched = db
      .prepare(
        "SELECT COUNT(*) AS n FROM platform_rewards WHERE platform_id IN (SELECT id FROM platforms WHERE slug IN ('nordvpn','surfshark','eslive')) AND verified_by = 'rewards-completion-20261127'",
      )
      .get() as { n: number };
    expect(touched.n).toBe(0);
    // ESLive 行 source_url 仍为空（已知格式缺口：官方 URL 未核实，不可编造填补）。
    const eslive = rewardRow("eslive", "zh-CN")!;
    expect(eslive.source_url).toBe("");
    expect(eslive.verified_by).toBe("用户提供");
  });

  it("migration-021 不碰 platforms 表与推广链接", () => {
    expect(migration021).not.toContain("affiliate_url");
    expect(migration021).not.toMatch(/UPDATE\s+platforms|DELETE\s+FROM\s+platforms/i);
    const after = db.prepare("SELECT slug, affiliate_url FROM platforms ORDER BY slug").all() as typeof affiliateBefore;
    expect(after).toEqual(affiliateBefore);
  });

  it("迁移幂等：再应用一次行数与内容不变", () => {
    const before = db
      .prepare("SELECT id, title, body, terms, cta_label, badge, disclaimer, status, source_url, verified_at, verified_by FROM platform_rewards ORDER BY id")
      .all();
    db.exec(migration021);
    const after = db
      .prepare("SELECT id, title, body, terms, cta_label, badge, disclaimer, status, source_url, verified_at, verified_by FROM platform_rewards ORDER BY id")
      .all();
    expect(after).toEqual(before);
  });
});
