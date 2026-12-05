/**
 * F1 前台接线修复组测试（N01–N05、N10、N15，2026-11-28）。
 * 全部 hermetic：上游 fetch 以 vi.stubGlobal 模拟，不访问真实网络；
 * D1 用 tests/fake-d1.ts 的 node:sqlite 内存替身（+ migration-004-points）。
 * 覆盖：OAuth 配置布尔状态、用户中心积分/等级/签到、分类 D1 优先、
 * 轮播动态计数与首页文案接 site_texts、浏览器文案 21 链、浏览器服务端
 * 全量筛选 + 分页上限后台可配。
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, afterEach, beforeAll } from "vitest";
import { getOAuthProviderStatus } from "@/lib/oauth-providers";
import { getAccountPointsSummary, todayStr } from "@/lib/user-points";
import {
  parseLocalizedText,
  encodeLocalizedText,
  isValidLocalizedText,
  resolveCategoryName,
  resolveCategoryLabel,
  resolveCategoryDescription,
  getCategoryDisplayMap,
  categoryDisplayFallback,
} from "@/lib/categories";
import {
  getExplorerTxConfig,
  DEFAULT_EXPLORER_TX_MAX_PAGES,
  DEFAULT_EXPLORER_TX_FILTER_SCAN_PAGES,
} from "@/lib/chains/tx-config";
import { queryChain20 } from "@/lib/chains";
import { createMempoolAdapter } from "@/lib/chains/utxo";
import type { Dictionary } from "@/lib/i18n";

const { db, makeD1 } = await import("./fake-d1");
const d1 = makeD1(db);

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const LOCALES_9 = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"] as const;

function readLocale(locale: string): Record<string, Record<string, string>> {
  return JSON.parse(fs.readFileSync(path.join(process.cwd(), "locales", `${locale}.json`), "utf8")) as Record<
    string,
    Record<string, string>
  >;
}

function readSource(rel: string): string {
  return fs.readFileSync(path.join(process.cwd(), rel), "utf8");
}

/* ------------------------------------------------------------------ */
/* N01：OAuth 配置布尔状态                                               */
/* ------------------------------------------------------------------ */

describe("N01 OAuth 配置状态（只读布尔，绝不暴露密钥）", () => {
  it("无任何环境变量 → 两者都未配置", () => {
    expect(getOAuthProviderStatus({})).toEqual({ google: false, telegram: false });
  });
  it("Google 双变量齐全 → 仅 Google 可用", () => {
    expect(
      getOAuthProviderStatus({ GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret" }),
    ).toEqual({ google: true, telegram: false });
  });
  it("Telegram 双变量齐全 → 仅 Telegram 可用", () => {
    expect(
      getOAuthProviderStatus({ TELEGRAM_BOT_TOKEN: "tok", TELEGRAM_BOT_ID: "123" }),
    ).toEqual({ google: false, telegram: true });
  });
  it("只配一半变量 → 仍未配置（不模拟成功）", () => {
    expect(getOAuthProviderStatus({ GOOGLE_CLIENT_ID: "id" })).toEqual({ google: false, telegram: false });
    expect(getOAuthProviderStatus({ TELEGRAM_BOT_TOKEN: "tok" })).toEqual({ google: false, telegram: false });
  });
  it("返回值只含布尔，不含任何密钥值", () => {
    const status = getOAuthProviderStatus({ GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "s3cr3t" });
    expect(typeof status.google).toBe("boolean");
    expect(JSON.stringify(status)).not.toContain("s3cr3t");
  });
  it("未配置标注本地化：九语言词典 login.oauthNotConfigured 均非空", () => {
    for (const locale of LOCALES_9) {
      const v = readLocale(locale).login?.oauthNotConfigured ?? "";
      expect(v.trim().length, `${locale} login.oauthNotConfigured`).toBeGreaterThan(0);
    }
    expect(readLocale("zh-CN").login?.oauthNotConfigured).toBe("未配置");
  });

  it("登录页接线：按钮状态走 getOAuthLoginStatus（配置 AND 回调就绪），回调 501 时入口下线", () => {
    // 2026-12-02 前端 P1：回调返回 501，登录入口已下线。旧断言按按钮在
    // page.tsx 内联渲染时写的，现按钮在 AuthForms（account/client.tsx）
    // 内、page.tsx 只传就绪状态，故按新接线断言。
    const loginSrc = readSource("app/[locale]/login/page.tsx");
    expect(loginSrc).toContain("getOAuthLoginStatus");
    expect(loginSrc).not.toContain("getOAuthProviderStatus");
    expect(loginSrc).toContain("oauth={oauth}");
    // 门：配置 AND 回调就绪才为 true；回调未实现时恒 false。
    const providersSrc = readSource("lib/oauth-providers.ts");
    expect(providersSrc).toContain("OAUTH_CALLBACK_READY = false");
    expect(providersSrc).toContain("getOAuthLoginStatus");
    // AuthForms：就绪时才渲染授权入口，未就绪时整块不渲染、只留说明文案。
    const formsSrc = readSource("app/[locale]/account/client.tsx");
    expect(formsSrc).toContain('href="/api/auth/google"');
    expect(formsSrc).toContain('href="/api/auth/telegram"');
    expect(formsSrc).toContain("oauth.google || oauth.telegram");
    // 账号安全区绑定入口同样只在就绪时给链接，未就绪时给“暂不可用/未配置”。
    const accountSrc = readSource("app/[locale]/account/page.tsx");
    expect(accountSrc).toContain("oauthLogin.google ?");
    expect(accountSrc).toContain("oauthLogin.telegram ?");
    expect(accountSrc).toContain("googleUnavailable");
    expect(accountSrc).toContain("telegramUnavailable");
  });
  it("用户中心接线：绑定入口与配置状态文案齐全", () => {
    const src = readSource("app/[locale]/account/page.tsx");
    expect(src).toContain("googleLoginConfigured");
    expect(src).toContain("telegramLoginConfigured");
    expect(src).toContain("bindGoogle");
    expect(src).toContain("bindTelegram");
  });
});

/* ------------------------------------------------------------------ */
/* N02：用户中心积分 / 等级 / 签到                                       */
/* ------------------------------------------------------------------ */

describe("N02 用户中心积分 / 等级 / 签到摘要", () => {
  beforeAll(() => {
    // migration-004 引用 community_posts，须先应用 migration-003（同 tests/community.test.ts）。
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-003-v38.sql"), "utf8"));
    db.exec(fs.readFileSync(path.join(process.cwd(), "database/migration-004-points.sql"), "utf8"));
  });

  it("有积分用户：150 分 → V2 探索者，下一级 V3（300 分），进度 0.25", async () => {
    db.exec(
      `INSERT OR REPLACE INTO user_points (user_id, points_total, points_available) VALUES ('f1-u150', 150, 120)`,
    );
    db.exec(`INSERT OR REPLACE INTO user_levels (user_id, level, manual_lock) VALUES ('f1-u150', 2, 0)`);
    const s = await getAccountPointsSummary(d1, "f1-u150");
    expect(s.pointsTotal).toBe(150);
    expect(s.pointsAvailable).toBe(120);
    expect(s.level).toBe(2);
    expect(s.levelName).toBe("探索者");
    expect(s.nextLevel).toBe(3);
    expect(s.nextMinPoints).toBe(300);
    expect(s.progress).toBeCloseTo(0.25, 6);
  });

  it("今日已签到：连续 3 天 → 今日已签到，下次奖励 10 + min(20, 3×2) = 16", async () => {
    const today = todayStr();
    db.exec(
      `INSERT OR REPLACE INTO checkins (user_id, check_date, streak, points_awarded) VALUES ('f1-u150', '${today}', 3, 16)`,
    );
    const s = await getAccountPointsSummary(d1, "f1-u150");
    expect(s.checkedInToday).toBe(true);
    expect(s.streak).toBe(3);
    expect(s.nextCheckinReward).toBe(16);
  });

  it("新用户（无任何记录）：0 分 / V1 / 未签到，不编造数据", async () => {
    const s = await getAccountPointsSummary(d1, "f1-fresh-user");
    expect(s.pointsTotal).toBe(0);
    expect(s.pointsAvailable).toBe(0);
    expect(s.level).toBe(1);
    expect(s.nextLevel).toBe(2);
    expect(s.checkedInToday).toBe(false);
    expect(s.streak).toBe(0);
  });
});

/* ------------------------------------------------------------------ */
/* N03：分类名 / 描述以 D1 为准                                          */
/* ------------------------------------------------------------------ */

describe("N03 分类名 / 描述（D1 platform_categories 为准）", () => {
  const dict = {
    category: {
      cex: "字典 CEX",
      dex: "字典 DEX",
      casino: "字典 Casino",
      "fun-web": "字典 Fun Web",
      "new-cat": "字典新分类",
    },
    categoryDesc: { cex: "字典 CEX 描述", "new-cat": "字典新分类描述" },
  } as unknown as Dictionary;

  it("parseLocalizedText：纯文本直返；JSON 按语言 → en 回退", () => {
    expect(parseLocalizedText("Crypto CEX", "en")).toBe("Crypto CEX");
    expect(parseLocalizedText('{"zh-CN":"中文","en":"EN"}', "en")).toBe("EN");
    expect(parseLocalizedText('{"zh-CN":"中文","en":"EN"}', "zh-CN")).toBe("中文");
    expect(parseLocalizedText('{"zh-CN":"中文"}', "en")).toBeNull();
    expect(parseLocalizedText("", "en")).toBeNull();
    expect(parseLocalizedText("   ", "zh-CN")).toBeNull();
  });

  it("encodeLocalizedText：单语言存纯文本，多语言存 JSON（键按 LOCALES 顺序）", () => {
    expect(encodeLocalizedText({ en: "Only EN" })).toBe("Only EN");
    expect(encodeLocalizedText({ "zh-CN": "中文", en: "EN" })).toBe('{"zh-CN":"中文","en":"EN"}');
    expect(encodeLocalizedText({ en: "EN", "zh-CN": "中文" })).toBe('{"zh-CN":"中文","en":"EN"}');
    expect(encodeLocalizedText({})).toBe("");
    expect(encodeLocalizedText({ "zh-CN": "  ", en: "" })).toBe("");
  });

  it("isValidLocalizedText：空名与全空 JSON 非法；纯文本与至少一语言合法", () => {
    expect(isValidLocalizedText("")).toBe(false);
    expect(isValidLocalizedText("   ")).toBe(false);
    expect(isValidLocalizedText("CEX")).toBe(true);
    expect(isValidLocalizedText('{"zh-CN":"","en":""}')).toBe(false);
    expect(isValidLocalizedText('{"zh-CN":"新分类"}')).toBe(true);
    expect(isValidLocalizedText("{not-json")).toBe(false);
    expect(isValidLocalizedText(undefined)).toBe(false);
  });

  it("分类名永不为空：空 D1 名回退 slug", () => {
    expect(resolveCategoryName("", "new-slug", "zh-CN")).toBe("new-slug");
    expect(resolveCategoryName(null, "cex", "en")).toBe("Crypto CEX");
    expect(resolveCategoryLabel("", dict, "mystery", "en")).toBe("mystery");
    expect(resolveCategoryDescription("", dict, "mystery", "en")).toBe("");
  });

  it("getCategoryDisplayMap：JSON 语言值优先于词典；纯文本 D1 名作最后回退", async () => {
    db.exec(`INSERT OR REPLACE INTO platform_categories (slug, name, description, sort_order, active) VALUES
      ('cex', 'Crypto CEX', '中心化交易所', 1, 1),
      ('new-cat', '{"zh-CN":"新分类","en":"New Category"}', '{"zh-CN":"新分类描述","en":"New category description"}', 9, 1),
      ('empty-cat', '', '', 10, 1)`);
    const zh = await getCategoryDisplayMap(d1, "zh-CN", dict);
    expect(zh.get("cex")?.brand).toBe("Crypto CEX");
    expect(zh.get("cex")?.label).toBe("字典 CEX");
    expect(zh.get("new-cat")?.label).toBe("新分类");
    expect(zh.get("new-cat")?.description).toBe("新分类描述");
    expect(zh.get("empty-cat")?.brand).toBe("empty-cat");
    expect(zh.get("empty-cat")?.label).toBe("empty-cat");
    const en = await getCategoryDisplayMap(d1, "en", dict);
    expect(en.get("new-cat")?.label).toBe("New Category");
    expect(en.get("new-cat")?.description).toBe("New category description");
    db.exec(`DELETE FROM platform_categories WHERE slug IN ('new-cat', 'empty-cat')`);
  });

  it("无 D1 时回退词典 / 内置名，永不抛错、永不为空", () => {
    const fb = categoryDisplayFallback("cex", "zh-CN", dict);
    expect(fb.brand).toBe("Crypto CEX");
    expect(fb.label).toBe("字典 CEX");
    expect(categoryDisplayFallback("mystery", "en", dict).label).toBe("mystery");
  });

  it("API 校验接线：POST/PATCH 分类用 isValidLocalizedText 校验名称", () => {
    expect(readSource("app/api/admin/platform-categories/route.ts")).toContain("isValidLocalizedText");
    expect(readSource("app/api/admin/platform-categories/[slug]/route.ts")).toContain("isValidLocalizedText");
  });

  it("后台接线：分类管理页有“改名 / 翻译”九语言编辑入口", () => {
    const src = readSource("app/admin/platforms/page.tsx");
    expect(src).toContain("改名 / 翻译");
    expect(src).toContain("catEdit");
    expect(src).toContain("encodeLocalizedText");
  });
});

/* ------------------------------------------------------------------ */
/* N04/N05：轮播动态计数、首页文案接 site_texts                          */
/* ------------------------------------------------------------------ */

describe("N04/N05 轮播计数与首页文案", () => {
  it("九语言 partnersSub 均为 {count} 模板，不再写死 44", () => {
    for (const locale of LOCALES_9) {
      const sub = readLocale(locale).home?.partnersSub ?? "";
      expect(sub).toContain("{count}");
      expect(sub).not.toContain("44");
    }
  });

  it("首页接线：副标题用 site_texts partners_subtitle + {count} 动态计数", () => {
    const src = readSource("app/[locale]/(home)/page.tsx");
    expect(src).toMatch(/ov\(\s*"home",\s*"partners_subtitle"/);
    expect(src).toContain("carouselPlatforms.length");
    expect(src).not.toContain('"44 家"');
  });

  it("首页接线：入口卡片与奖励标题走 site_texts（后台全站文案可改）；游戏卡走词典 game.*", () => {
    const src = readSource("app/[locale]/(home)/page.tsx");
    for (const key of ["entry_apps", "entry_apps_desc", "rewards_title"]) {
      expect(src).toMatch(new RegExp(`ov\\(\\s*"home",\\s*"${key}"`));
    }
    // 趣社区下架阶段 3（2026-12-05）：首张入口卡改为游戏卡，文案走 10 语种词典
    // game.title / game.subtitle（entry_fun / entry_fun_desc 已下线，覆写键闲置见
    // IMPLEMENTATION.md 遗留），不再走 site_texts。
    expect(src).toContain('t(dict, "game.title", "JB8 Games")');
    expect(src).toContain('t(dict, "game.subtitle", "Play games on JB8.ai.")');
    expect(src).not.toMatch(/ov\(\s*"home",\s*"entry_fun"/);
  });

  it("文案目录注册：新 home/auth/account 键可在后台内容编辑页改", () => {
    const catalog = readSource("app/api/admin/texts/route.ts");
    for (const key of ["partners_subtitle", "entry_fun", "entry_fun_desc", "entry_apps", "entry_apps_desc", "rewards_title"]) {
      expect(catalog).toContain(`key: "${key}"`);
    }
    expect(catalog).toContain('key: "oauth_not_configured"');
    for (const key of ["pointsLevel", "pointsTotal", "levelLine", "checkinStreak", "goCheckin", "bindGoogle", "oauthAvailable"]) {
      expect(catalog).toContain(`key: "${key}"`);
    }
  });
});

/* ------------------------------------------------------------------ */
/* N10：浏览器文案 21 链、officialEmpty 无乱码                           */
/* ------------------------------------------------------------------ */

describe("N10 浏览器文案", () => {
  it("九语言 explorer.hint 均称 21 链并列出全部链名", () => {
    for (const locale of LOCALES_9) {
      const hint = readLocale(locale).explorer?.hint ?? "";
      expect(hint).toContain("21");
      for (const chain of ["BTC", "ETH", "TRON", "BNB", "SOL", "TON", "Cardano", "Stellar"]) {
        expect(hint).toContain(chain);
      }
    }
  });

  it("九语言词典文件无 U+FFFD 替换字符；officialEmpty 干净非空", () => {
    for (const locale of LOCALES_9) {
      const raw = fs.readFileSync(path.join(process.cwd(), "locales", `${locale}.json`));
      expect(raw.includes(Buffer.from([0xef, 0xbf, 0xbd]))).toBe(false);
      expect(raw.toString("utf8")).not.toContain("�");
      const empty = readLocale(locale).home?.officialEmpty ?? "";
      expect(empty.length).toBeGreaterThan(0);
      expect(empty).not.toContain("�");
    }
    expect(readLocale("zh-CN").home.officialEmpty).toBe("暂无官方置顶帖。");
  });

  it("英文 fallback 称 21 链，不再称 20 链", () => {
    const src = readSource("app/[locale]/explorer/page.tsx");
    expect(src).toContain("Supports 21 chains.");
    expect(src).not.toContain("Supports 20 chains.");
  });
});

/* ------------------------------------------------------------------ */
/* N15：浏览器服务端全量筛选 + 分页（mock BTC mempool）                   */
/* ------------------------------------------------------------------ */

const GENESIS = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";
const FILTER_ADDR = "1FilterTarget111111111111111111111";

function mempoolTx(i: number, from: string) {
  return {
    txid: String(i).padStart(64, "0"),
    status: { confirmed: true, block_height: 900000 - i, block_time: 1700000000 - i * 600 },
    fee: 1000,
    vin: [{ prevout: { scriptpubkey_address: from, value: 5000000 } }],
    vout: [{ scriptpubkey_address: GENESIS, value: 4000000 }],
  };
}

/** totalRawPages：mock 上游共有的 25 笔/页原始页数（之后返回空页，上游取尽）。
 * 注意 mempool 的 UI 页定义（既有口径）：UI 第 N 页 = 原始第 N 页的前 10 笔，
 * 故扫描合并的第 1..2 页为全局索引 [0..9, 25..34]（原始页内 10..24 不进任何 UI 页）。
 * 筛选命中点须落在被收集的前 10 笔里：取索引 5（第 1 页）与 28（第 2 页）。 */
function stubMempool(totalRawPages: number) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const u = String(url);
      if (u.includes("/txs")) {
        // B 轮 2026-11-28：分页端点由旧 `/txs?after=<txid>` 改为 Esplora 标准
        // `/txs/chain/<last_txid>`（旧参数经实测在 Blockstream 与 mempool.space
        // 上均被忽略，第 2 页会重复返回第 1 页）。mock 的 txid 即零填充的全局
        // 索引，故从路径末段解析游标；无游标时从 0 开始。
        const chainMatch = /\/txs\/chain\/(\d+)/.exec(u);
        const start = chainMatch ? Number.parseInt(chainMatch[1], 10) + 1 : 0;
        const pageIndex = Math.floor(start / 25);
        if (pageIndex >= totalRawPages) return jsonResponse([]);
        const txs = [];
        for (let i = start; i < start + 25; i++) {
          txs.push(mempoolTx(i, i === 5 || i === 28 ? FILTER_ADDR : GENESIS));
        }
        return jsonResponse(txs);
      }
      if (u.includes("/address/")) {
        return jsonResponse({
          address: GENESIS,
          chain_stats: { funded_txo_sum: 5772026550, spent_txo_sum: 0, tx_count: 67596 },
          mempool_stats: { funded_txo_sum: 0, spent_txo_sum: 0, tx_count: 0 },
        });
      }
      if (u.includes("coingecko")) {
        return jsonResponse({ bitcoin: { usd: 58000, usd_24h_change: 0 } });
      }
      return jsonResponse({});
    }),
  );
}

describe("N15 浏览器分页 / 筛选配置", () => {
  it("无配置时默认值：分页上限 10 页，筛选扫描 10 页", async () => {
    expect(await getExplorerTxConfig(null)).toEqual({
      maxPages: DEFAULT_EXPLORER_TX_MAX_PAGES,
      filterScanPages: DEFAULT_EXPLORER_TX_FILTER_SCAN_PAGES,
    });
    expect(DEFAULT_EXPLORER_TX_MAX_PAGES).toBe(10);
    expect(DEFAULT_EXPLORER_TX_FILTER_SCAN_PAGES).toBe(10);
  });

  it("后台配置生效；非法值回退默认，越界值钳制 1–50", async () => {
    await d1
      .prepare("INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)")
      .bind("explorer_tx_max_pages", "5")
      .run();
    await d1
      .prepare("INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)")
      .bind("explorer_tx_filter_scan_pages", "3")
      .run();
    expect(await getExplorerTxConfig(d1)).toEqual({ maxPages: 5, filterScanPages: 3 });
    await d1
      .prepare("INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)")
      .bind("explorer_tx_max_pages", "abc")
      .run();
    expect((await getExplorerTxConfig(d1)).maxPages).toBe(10);
    await d1
      .prepare("INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)")
      .bind("explorer_tx_max_pages", "99")
      .run();
    expect((await getExplorerTxConfig(d1)).maxPages).toBe(50);
    await d1
      .prepare("INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)")
      .bind("explorer_tx_max_pages", "0")
      .run();
    expect((await getExplorerTxConfig(d1)).maxPages).toBe(1);
    db.exec(`DELETE FROM system_settings WHERE key LIKE 'explorer_tx_%'`);
    expect(await getExplorerTxConfig(d1)).toEqual({ maxPages: 10, filterScanPages: 10 });
  });

  it("mempool 适配器 pages 选项：一次返回第 1..2 页合并交易（20 笔）", async () => {
    stubMempool(2);
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    const info = await adapter.getAddress(GENESIS, { pages: 2 });
    expect(info.txs).toHaveLength(20);
    // UI 第 1 页 = 原始第 1 页前 10 笔（索引 0..9），第 2 页 = 原始第 2 页
    // 前 10 笔（索引 25..34）；原始页内 10..24 不进任何 UI 页（既有口径）。
    expect(info.txs[0].hash).toBe(String(0).padStart(64, "0"));
    expect(info.txs[9].hash).toBe(String(9).padStart(64, "0"));
    expect(info.txs[10].hash).toBe(String(25).padStart(64, "0"));
    expect(info.txs[19].hash).toBe(String(34).padStart(64, "0"));
    // 在 2 页上限处停下且末页满 25 笔，上游可能还有更多 → hasMore 为真
    //（是否截断由入口按实际扫描量判定，见 queryChain20 扫描测试）。
    expect(info.txHasMore).toBe(true);
  });

  it("mempool 适配器无 pages 时：只返回当页（第 2 页 = 原始第 26–35 笔）", async () => {
    stubMempool(2);
    const adapter = createMempoolAdapter("btc", "Blockstream", "BTC");
    const info = await adapter.getAddress(GENESIS, { page: 2 });
    expect(info.txs).toHaveLength(10);
    expect(info.txs[0].hash).toBe(String(25).padStart(64, "0"));
    expect(info.txs[9].hash).toBe(String(34).padStart(64, "0"));
  });

  it("queryChain20 扫描模式：from 筛选命中第 1 页之外的交易（索引 5 与 28）", async () => {
    stubMempool(2);
    const info = await queryChain20("btc", "address", GENESIS, { page: 1, from: FILTER_ADDR });
    if (info.chain !== "btc" || !("txs" in info)) throw new Error("期望地址结果");
    expect(info.txs).toHaveLength(2);
    expect(info.txs.map((t) => t.hash)).toEqual([
      String(5).padStart(64, "0"),
      String(28).padStart(64, "0"),
    ]);
    // 筛选后总数为扫描窗口内的匹配数，不再是上游总数。
    expect(info.txCount).toBe(2);
    expect(info.txScannedCount).toBe(20);
    expect(info.txScanTruncated).toBe(false);
    expect(info.txHasMore).toBe(false);
  });

  it("queryChain20 扫描模式：筛选后分页正常（20 个匹配分 2 页）", async () => {
    stubMempool(2);
    // from="1" 同时匹配 GENESIS 与 FILTER_ADDR（均以 1 开头），即全部 20 笔。
    const p1 = await queryChain20("btc", "address", GENESIS, { page: 1, from: "1" });
    if (p1.chain !== "btc" || !("txs" in p1)) throw new Error("期望地址结果");
    expect(p1.txs).toHaveLength(10);
    expect(p1.txCount).toBe(20);
    expect(p1.txHasMore).toBe(true);
    const p2 = await queryChain20("btc", "address", GENESIS, { page: 2, from: "1" });
    if (p2.chain !== "btc" || !("txs" in p2)) throw new Error("期望地址结果");
    expect(p2.txs).toHaveLength(10);
    expect(p2.txCount).toBe(20);
    expect(p2.txHasMore).toBe(false);
    expect(p2.txs[0].hash).toBe(String(25).padStart(64, "0"));
  });

  it("queryChain20 分页上限：page=99 钳制到 10（第 10 页有数据，而非空页）", async () => {
    stubMempool(10);
    const info = await queryChain20("btc", "address", GENESIS, { page: 99 });
    if (info.chain !== "btc" || !("txs" in info)) throw new Error("期望地址结果");
    // 第 10 页 = 原始第 226–235 笔；未钳制时会走到空页（txs 为空）。
    expect(info.txs).toHaveLength(10);
    expect(info.txs[0].hash).toBe(String(225).padStart(64, "0"));
    // 到上限后不再提供下一页。
    expect(info.txHasMore).toBe(false);
  });

  it("queryChain20 无筛选时保持旧行为：当页 10 笔，上游总数不变", async () => {
    stubMempool(2);
    const info = await queryChain20("btc", "address", GENESIS, { page: 1 });
    if (info.chain !== "btc" || !("txs" in info)) throw new Error("期望地址结果");
    expect(info.txs).toHaveLength(10);
    expect(info.txCount).toBe(67596);
    expect(info.txScanTruncated).toBeUndefined();
  });

  it("接线：结果页与导出接口的分页上限走后台配置；后台有浏览器配置区", () => {
    // P2-0 拆分后：分页逻辑在 _components/AddressResult.tsx，入口 page.tsx 只留 getExplorerTxConfig 调用。
    const entry = readSource("app/[locale]/explorer/result/page.tsx");
    expect(entry).toContain("getExplorerTxConfig");
    const result = readSource("app/[locale]/explorer/result/_components/AddressResult.tsx");
    expect(result).toContain("query.page < maxPages");
    expect(result).toContain("filterScanLimited");
    expect(result).not.toContain("query.page < 3");
    expect(result).not.toContain("Math.min(3, Number(sp.page");
    const exp = readSource("app/api/blockchain/export/route.ts");
    expect(exp).toContain("getExplorerTxConfig");
    expect(exp).toContain("txCfg.maxPages");
    const settings = readSource("app/admin/settings/page.tsx");
    expect(settings).toContain("explorer_tx_max_pages");
    expect(settings).toContain("explorer_tx_filter_scan_pages");
  });
});
