/**
 * D 组 i18n 回归测试（2026-11-26，TRANSLATION_AUDIT.md 附录 3 盲区补断言）。
 *
 * 覆盖范围（只断言 D 组归属）：
 *  1. 链备注九语言（D-04）：NOTE_I18N 全量 key × 9 语言逐一翻译，
 *     未命中映射 → 通用英文，绝不返回中文；动态模板（前 20 种 / 备用
 *     节点 / USDT 合约）同样九语言；ChainError 原文经 translateChainError
 *     翻译后展示。
 *  2. site_texts 为空 / 只有 zh-CN 行时的回退（D-05）：非中文页绝不
 *     拿到中文行；zh-TW 可回退 zh-CN。
 *  3. 去注释扫描：D 组归属文件去注释后无中文硬编码（Header 语言自名、
 *     site-config 中文页默认值、translate.ts 后台报错除外，见白名单）。
 *  4. t() key 存在性：D 组归属文件全部 t() 调用的 key 必须真实存在
 *     于 9 语言字典；ov() 的英文 fallback 不得含中文。
 *  5. ja 字典 F-02 四值复核：通知/正常/方向/今日是合法日文汉字词。
 *  6. 日期/数字按页面语言格式化（D-07）：归属文件无无参
 *     toLocaleString/DateString/TimeString；价格板/榜单用
 *     Intl.NumberFormat(locale) / toLocaleString(locale)。
 *
 * 别组文件的扫描断言（平台详情页/用户中心/登录/法律/品牌/社区/
 * AdSlotClient/通知文案）已写好但 describe.skip：那些文件的修复
 * 是 A/B/C 组的工作，等他们修完后由总协调人取消 skip 统一跑。
 * 本文件运行绿灯不代表别组已完成。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { translateChainNote, translateChainError } from "@/lib/chains/notes-i18n";
import {
  getPublishedSiteTexts,
  getSiteText,
  siteTextFallbackLocales,
} from "@/lib/site-config";
import { getAppsStrings, getLeaderboardStrings, getPlatformCardStrings } from "@/lib/apps-strings";
import { makeD1 } from "./fake-d1";

const root = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const CJK = /[\u4e00-\u9fff]/;
const KANA = /[\u3040-\u30ff]/;
const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"] as const;

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

function loadDict(locale: string): Record<string, Record<string, string>> {
  return JSON.parse(read(`locales/${locale}.json`)) as Record<string, Record<string, string>>;
}

/** NOTE_I18N 的全部中文 key（从源码提取，不依赖未导出的表）。 */
function noteKeys(): string[] {
  const src = read("lib/chains/notes-i18n.ts");
  return [...src.matchAll(/^  "([^"]+)": \{$/gm)].map((m) => m[1]);
}

describe("D-04 链备注九语言", () => {
  it("映射表全量 key × 9 语言：中文页原样、非中文页无中文（ja 须含假名）", () => {
    const keys = noteKeys();
    expect(keys.length).toBeGreaterThan(100);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) {
      for (const locale of LOCALES) {
        const out = translateChainNote(key, locale);
        expect(typeof out, `${locale}: ${key}`).toBe("string");
        expect(out.length, `${locale}: ${key}`).toBeGreaterThan(0);
        if (locale.startsWith("zh")) {
          expect(out).toBe(key);
        } else if (locale === "ja") {
          expect(out, `ja 应为日文而非照抄中文: ${key}`).not.toBe(key);
          expect(KANA.test(out), `ja 译文应含假名: ${key} -> ${out}`).toBe(true);
        } else {
          expect(CJK.test(out), `${locale} 译文不得含中文: ${key} -> ${out}`).toBe(false);
          expect(out, `${locale} 不得只回通用英文: ${key}`).not.toBe(
            "Additional on-chain data is limited; see the data source.",
          );
        }
      }
    }
  });

  it("抽查：高频备注九语言译文与原文逐一对应", () => {
    const cases: Array<{ zh: string; en: string; ko: string; ja: string }> = [
      {
        zh: "BTC 为 UTXO 链，无 Token 合约。",
        en: "BTC is a UTXO chain with no token contracts.",
        ko: "BTC는 UTXO 체인으로 토큰 컨트랙트가 없습니다.",
        ja: "BTCはUTXOチェーンで、トークンコントラクトはありません。",
      },
      {
        zh: "最近交易列表暂不可用，仅展示余额。",
        en: "The recent transaction list is unavailable; only the balance is shown.",
        ko: "최근 거래 목록을 현재 사용할 수 없으며, 잔액만 표시됩니다.",
        ja: "最近の取引一覧は現在利用できず、残高のみ表示されます。",
      },
      {
        zh: "示例：Vitalik 地址",
        en: "Example: Vitalik's address",
        ko: "예시: Vitalik 주소",
        ja: "例：Vitalikのアドレス",
      },
      {
        zh: "比特币主网：地址余额、交易、区块高度查询。",
        en: "Bitcoin mainnet: address balances, transactions and block height lookups.",
        ko: "비트코인 메인넷: 주소 잔액, 거래, 블록 높이 조회.",
        ja: "ビットコインメインネット：アドレス残高、取引、ブロック高の照会。",
      },
    ];
    for (const c of cases) {
      expect(translateChainNote(c.zh, "en")).toBe(c.en);
      expect(translateChainNote(c.zh, "ko")).toBe(c.ko);
      expect(translateChainNote(c.zh, "ja")).toBe(c.ja);
      for (const locale of ["ar", "th", "es", "fr"] as const) {
        const out = translateChainNote(c.zh, locale);
        expect(CJK.test(out)).toBe(false);
        expect(out).not.toBe("Additional on-chain data is limited; see the data source.");
      }
    }
  });

  it("动态模板备注九语言：前 20 种 / 备用节点 / BTC 备用源 / USDT 合约", () => {
    const samples = [
      "代币余额仅展示前 20 种，共 123 种。",
      "主节点不可用，已自动切换到备用节点 example.com（第 2 个节点）。",
      "主节点不可用，已自动切换到备用节点（第 3 个节点）。",
      "主节点 Blockstream 不可用，已自动切换到备用数据源 Blockchair。",
      "该合约为 USDT（ERC-20，arbitrum链），不与其他链的 USDT 合约混淆。",
    ];
    for (const s of samples) {
      for (const locale of LOCALES) {
        const out = translateChainNote(s, locale);
        if (locale.startsWith("zh")) {
          expect(out).toBe(s);
        } else if (locale === "ja") {
          expect(KANA.test(out)).toBe(true);
        } else {
          expect(CJK.test(out), `${locale}: ${s} -> ${out}`).toBe(false);
          expect(out).not.toBe("Additional on-chain data is limited; see the data source.");
        }
      }
    }
    expect(translateChainNote(samples[0], "en")).toContain("123");
    expect(translateChainNote(samples[1], "en")).toContain("example.com");
    expect(translateChainNote(samples[4], "en")).toContain("arbitrum");
  });

  it("未命中映射：非中文页返回通用英文，中文页原样，英文原文原样返回", () => {
    const unknown = "某条未来新增的中文备注。";
    expect(translateChainNote(unknown, "en")).toBe(
      "Additional on-chain data is limited; see the data source.",
    );
    expect(translateChainNote(unknown, "ko")).toBe(
      "Additional on-chain data is limited; see the data source.",
    );
    expect(translateChainNote(unknown, "zh-CN")).toBe(unknown);
    expect(translateChainNote("Already English.", "ko")).toBe("Already English.");
  });

  it("ChainError 原文：静态错误九语言翻译，未知中文错误返回通用英文提示", () => {
    const err = "上游未返回最新区块高度";
    expect(translateChainError(err, "en")).toBe(
      "The upstream did not return the latest block height.",
    );
    expect(translateChainError(err, "zh-CN")).toBe(err);
    for (const locale of ["ko", "ar", "th", "es", "fr"] as const) {
      expect(CJK.test(translateChainError(err, locale))).toBe(false);
    }
    expect(KANA.test(translateChainError(err, "ja"))).toBe(true);
    const unknownErr = "某条未知的中文上游错误。";
    expect(translateChainError(unknownErr, "en")).toBe("Query failed. Please try again later.");
    expect(translateChainError(unknownErr, "zh-TW")).toBe(unknownErr);
    expect(translateChainError("network down", "ko")).toBe("network down");
  });
});

describe("D-05 site_texts 回退链：中文只兜底中文页", () => {
  function seedDb(rows: Array<{ page: string; key: string; locale: string; value: string }>) {
    const mem = new DatabaseSync(":memory:");
    mem.exec(read("database/d1-schema.sql"));
    mem.exec(read("database/migration-003-v38.sql"));
    const stmt = mem.prepare(
      "INSERT INTO site_texts (id, page, key, locale, value, status) VALUES (?, ?, ?, ?, ?, 'published')",
    );
    rows.forEach((r) => stmt.run(`${r.page}:${r.key}:${r.locale}`, r.page, r.key, r.locale, r.value));
    return makeD1(mem);
  }

  it("回退链本身：非中文页不含 zh-CN，zh-TW 含 zh-CN", () => {
    expect(siteTextFallbackLocales("ko")).toEqual(["ko", "en"]);
    expect(siteTextFallbackLocales("en")).toEqual(["en"]);
    expect(siteTextFallbackLocales("zh-CN")).toEqual(["zh-CN", "en"]);
    expect(siteTextFallbackLocales("zh-TW")).toEqual(["zh-TW", "zh-CN", "en"]);
    for (const locale of ["en", "ko", "ja", "ar", "th", "es", "fr"] as const) {
      expect(siteTextFallbackLocales(locale)).not.toContain("zh-CN");
    }
  });

  it("只有 zh-CN 行时：ko/en 页返回 null（调用方用词典兜底），zh 页拿到中文行", async () => {
    const db = seedDb([
      { page: "home", key: "hero_subtitle", locale: "zh-CN", value: "中文副标题" },
    ]);
    expect(await getSiteText(db as never, "home", "hero_subtitle", "ko")).toBeNull();
    expect(await getSiteText(db as never, "home", "hero_subtitle", "en")).toBeNull();
    expect(await getSiteText(db as never, "home", "hero_subtitle", "zh-CN")).toBe("中文副标题");
    expect(await getSiteText(db as never, "home", "hero_subtitle", "zh-TW")).toBe("中文副标题");
    const koMap = await getPublishedSiteTexts(db as never, "ko");
    expect(koMap.size).toBe(0);
    const twMap = await getPublishedSiteTexts(db as never, "zh-TW");
    expect(twMap.get("home:hero_subtitle")).toBe("中文副标题");
  });

  it("有 en 行时：ko 页优先取 en 行而非 zh-CN 行；无 D1 时返回空", async () => {
    const db = seedDb([
      { page: "home", key: "hero_subtitle", locale: "zh-CN", value: "中文副标题" },
      { page: "home", key: "hero_subtitle", locale: "en", value: "English subtitle" },
    ]);
    expect(await getSiteText(db as never, "home", "hero_subtitle", "ko")).toBe("English subtitle");
    expect(await getSiteText(db as never, "home", "hero_subtitle", "ja")).toBe("English subtitle");
    const koMap = await getPublishedSiteTexts(db as never, "ko");
    expect(koMap.get("home:hero_subtitle")).toBe("English subtitle");
    expect(await getSiteText(null, "home", "hero_subtitle", "ko")).toBeNull();
    expect((await getPublishedSiteTexts(null, "ko")).size).toBe(0);
  });
});

describe("D 组归属文件去注释扫描：无中文硬编码", () => {
  const RENDERED = [
    "app/[locale]/explorer/page.tsx",
    "app/[locale]/explorer/result/page.tsx",
    "app/[locale]/explorer/result/_components/AddressResult.tsx",
    "app/[locale]/explorer/result/_components/BlockResult.tsx",
    "app/[locale]/explorer/result/_components/FilterForm.tsx",
    "app/[locale]/explorer/result/_components/HoldingRow.tsx",
    "app/[locale]/explorer/result/_components/SourceLine.tsx",
    "app/[locale]/explorer/result/_components/TokenResult.tsx",
    "app/[locale]/explorer/result/_components/TxResult.tsx",
    "app/[locale]/explorer/result/_components/TxTable.tsx",
    "app/[locale]/explorer/result/_components/labels.ts",
    "app/[locale]/explorer/result/CopyButton.tsx",
    "components/PriceBoard.tsx",
    "components/Leaderboard.tsx",
    "app/[locale]/(home)/page.tsx",
    "app/[locale]/search/page.tsx",
    "app/[locale]/apps/page.tsx",
    "app/[locale]/apps/[category]/page.tsx",
    "app/[locale]/apps/PlatformCard.tsx",
    "components/Footer.tsx",
    "lib/apps-strings.ts",
  ];
  // P1 L-4：lib/i18n.ts 不再进零中文清单——语言自名配置（LANGUAGES）是
  // 唯一来源，3 行 endonym（简体中文/日本語/繁體中文）为合法数据，见下专测。
  it("渲染文件去注释后零中文字符", () => {
    for (const f of RENDERED) {
      const code = stripComments(read(f));
      expect(CJK.test(code), `${f} 去注释后仍含中文`).toBe(false);
    }
  });

  it("Header 仅剩语言自名（简体中文/日本語/繁體中文为合法 endonym）", () => {
    // P1 L-4：自称配置上移至 lib/i18n.ts LANGUAGES（唯一来源，Header 只
    // 导入渲染），Header 本身去注释后零中文；3 行 endonym 改由 lib/i18n.ts 专测覆盖。
    const headerCode = stripComments(read("components/Header.tsx"));
    expect(CJK.test(headerCode), "Header 去注释后不应含中文").toBe(false);
    const i18nCode = stripComments(read("lib/i18n.ts"));
    const hits = i18nCode.split("\n").filter((ln) => CJK.test(ln));
    expect(hits.length).toBe(3);
    expect(hits.join("\n")).toContain("简体中文");
    expect(hits.join("\n")).toContain("日本語");
    expect(hits.join("\n")).toContain("繁體中文");
  });

  it("site-config 的中文只出现在 zh-CN/zh-TW 内置默认值里", () => {
    const code = stripComments(read("lib/site-config.ts"));
    const hits = code.split("\n").filter((ln) => CJK.test(ln));
    expect(hits.length).toBeGreaterThan(0);
    for (const ln of hits) {
      expect(
        ln.includes("DEFAULT_NAV_ITEMS") ||
          ln.includes('"zh-CN"') ||
          ln.includes('"zh-TW"') ||
          ln.includes("label:") ||
          ln.includes("labelEn:"),
        `site-config 中文行应在中文默认值内: ${ln.trim()}`,
      ).toBe(true);
    }
  });

  it("translate.ts 的中文只出现在后台翻译任务的 Error 里（后台为中文运营界面）", () => {
    const code = stripComments(read("lib/translate.ts"));
    // 先剔除全部 throw new Error(…) 构造（可能跨行）与 error: 字段行，
    // 剩余代码不得再有中文——这些中文只进后台翻译任务的 job.error，
    // 不展示给前台用户。
    const withoutErrors = code
      .replace(/throw new Error\([\s\S]*?\);/g, "")
      .split("\n")
      .filter((ln) => !ln.includes("error:"))
      .join("\n");
    expect(CJK.test(withoutErrors)).toBe(false);
    expect(code.split("\n").filter((ln) => CJK.test(ln)).length).toBeGreaterThan(0);
  });

  it("t()/ov()/pick() 调用中无中文 fallback（与 pick() 口径一致）", () => {
    const files = [...RENDERED, "components/Header.tsx", "lib/site-config.ts", "lib/translate.ts"];
    const call = /\b(t|ov|pick)\s*\(/;
    for (const f of files) {
      const code = stripComments(read(f));
      code.split("\n").forEach((ln, i) => {
        expect(
          !(call.test(ln) && CJK.test(ln)),
          `${f}:${i + 1} t()/ov()/pick() 不得用中文 fallback: ${ln.trim()}`,
        ).toBe(true);
      });
    }
  });
});

describe("t() key 存在性：D 组归属文件的 key 必须真实存在于字典", () => {
  it("全部 t('section.key') 调用在 9 语言字典里都有该 key", () => {
    const dicts = LOCALES.map((l) => loadDict(l));
    const files = [
      "app/[locale]/explorer/page.tsx",
      "app/[locale]/explorer/result/page.tsx",
      "app/[locale]/explorer/result/_components/AddressResult.tsx",
      "app/[locale]/explorer/result/_components/BlockResult.tsx",
      "app/[locale]/explorer/result/_components/FilterForm.tsx",
      "app/[locale]/explorer/result/_components/HoldingRow.tsx",
      "app/[locale]/explorer/result/_components/SourceLine.tsx",
      "app/[locale]/explorer/result/_components/TokenResult.tsx",
      "app/[locale]/explorer/result/_components/TxResult.tsx",
      "app/[locale]/explorer/result/_components/TxTable.tsx",
      "app/[locale]/explorer/result/_components/labels.ts",
      "app/[locale]/(home)/page.tsx",
      "app/[locale]/search/page.tsx",
      "components/PriceBoard.tsx",
      "components/Header.tsx",
      "components/Footer.tsx",
    ];
    const found = new Set<string>();
    for (const f of files) {
      const code = stripComments(read(f));
      // 只认真正的 t() 取词调用：t(dict, 'section.key', …) 或
      // t('section.key', …)。不用裸 t\( 匹配——会误抓 params.set(
      // / .split( 等以 t( 结尾的调用。
      for (const m of code.matchAll(/\bt\(\s*dict,\s*['"]([A-Za-z0-9_.]+)['"]/g)) {
        const raw = m[1];
        if (raw.includes(".")) found.add(raw);
        else if (f.endsWith("search/page.tsx")) found.add(`siteSearch.${raw}`);
      }
      for (const m of code.matchAll(/\bt\(\s*['"]([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)['"]/g)) {
        found.add(m[1]);
      }
      // 模板 key：footer.legal_${slug}，逐个 slug 核对
      if (code.includes("footer.legal_")) {
        for (const slug of ["about", "terms", "privacy", "risk", "cookies", "affiliate-disclosure", "disclaimer"]) {
          found.add(`footer.legal_${slug}`);
        }
      }
    }
    expect(found.size).toBeGreaterThan(50);
    for (const full of found) {
      const [section, key] = full.split(".");
      for (let i = 0; i < LOCALES.length; i++) {
        const value = dicts[i][section]?.[key];
        expect(
          typeof value === "string" && value.length > 0,
          `${LOCALES[i]} 缺少字典 key ${full}`,
        ).toBe(true);
      }
    }
    // 附录 2 的 5 个缺失 platform.* key 不得出自 D 组文件
    for (const bad of ["platform.visit", "platform.official", "platform.announcements", "platform.noAnnouncements", "platform.related"]) {
      expect(found.has(bad), `D 组文件不应引用缺失 key ${bad}`).toBe(false);
    }
  });

  it("apps/榜单/卡片取词：缺 key 时英文兜底，真实字典取词非空", () => {
    const empty = {} as never;
    expect(getAppsStrings(empty).subtitle).toMatch(/^Discover/);
    expect(getLeaderboardStrings(empty).title).toBe("Click Leaderboard");
    expect(getPlatformCardStrings(empty).viewDetails).toBe("View details");
    for (const locale of LOCALES) {
      const dict = loadDict(locale) as never;
      expect(getAppsStrings(dict).subtitle.length).toBeGreaterThan(0);
      expect(getLeaderboardStrings(dict).title.length).toBeGreaterThan(0);
      expect(getPlatformCardStrings(dict).viewDetails.length).toBeGreaterThan(0);
    }
  });
});

describe("F-02 ja 字典四值复核：合法日文汉字词，非漏翻", () => {
  it("notifications.label / explorer.statusOk / explorer.direction / leaderboard.rangeToday", () => {
    const ja = loadDict("ja");
    const zh = loadDict("zh-CN");
    // 四值与 zh-CN 相同，但均为日语中合法的汉字词（通知=つうち/正常=せいじょう/
    // 方向=ほうこう/今日=きょう）。日语常用纯汉字词（如 検索/取引/残高），
    // 故“与中文相同”本身不能断定漏翻；以下断言把与 zh-CN 相同的 ja 值
    // 锁定为恰好 14 个：4 个日文汉字词 + 7 个英文品牌词（两边同为英文，
    // 含合并 patch-b 后新增的 brand.faviconAlt="JB8.ai Favicon"）
    // + 2 个合并补丁新增的合法同值：apps.sortLatest="最新"（日语 さいしん）、
    // platformCard.adultOnly="18+"（语言无关的年龄标记）
    // + 1 个 MFA 新增的语言无关值：mfa.codePlaceholder="123456"（纯数字占位）。
    // P1 E 组新增 1 个语言无关值：explorer.timezoneUtc="UTC"（通用缩写，
    // 九语言同值），同值清单由 14 个变为 15 个。
    // 第二批新增 2 个语言无关值：explorer.homeTps="TPS"（通用缩写）、
    // explorer.txNonce="Nonce"（技术术语，日/中同形），同值清单由 15 个变为 17 个。
    // 六维动态新增 6 个语言无关值：updates.channelX/Telegram/Youtube/
    // Discord/Medium/Reddit（渠道名拉丁原文，十语言同值），同值清单由 17 个变为 23 个。
    // 六维更名新增 1 个语言无关值：category.casino="We3 Betting"（D1 更名决定，
    // 产品名十语言统一，与 nav.casino 同口径），同值清单由 23 个变为 24 个。
    // 六维评测补齐曾新增 1 个同值：evaluation.methodology（D7 方法论声明原文，
    // 各语种均展示中文原文），同值清单由 24 个变为 25 个；2026-12-02 方法论
    // 已按语种翻译（en + 7 语），ja 不再与 zh-CN 同值，从清单移除，27 个变为 26 个。
    // 六维评测补齐另新增 2 个同值：evaluation.shareTelegram="Telegram"、
    // evaluation.shareX="X"（分享按钮品牌名，中英文同形），同值清单由 25 个变为 27 个。
    // 太阳系/地球仪新增 11 个语言无关值：solarSystem.* 9 个（KPI 大写英文标签，
    // 十语言同值，zh-CN 自身亦为英文原文）+ globe.filterCex/filterDex 2 个
    // （CEX/DEX 通用缩写，十语言同值），同值清单由 26 个变为 37 个。
    expect(ja.notifications.label).toBe("通知");
    expect(ja.explorer.statusOk).toBe("正常");
    expect(ja.explorer.direction).toBe("方向");
    expect(ja.leaderboard.rangeToday).toBe("今日");
    const same: string[] = [];
    for (const [section, entries] of Object.entries(ja)) {
      for (const [key, value] of Object.entries(entries)) {
        if (zh[section]?.[key] === value) same.push(`${section}.${key}`);
      }
    }
    expect(same.sort()).toEqual(
      [
        "apps.sortLatest",
        "brand.faviconAlt",
        "category.casino",
        "evaluation.shareTelegram",
        "evaluation.shareX",
        "explorer.direction",
        "explorer.homeTps",
        "explorer.statusOk",
        "explorer.timezoneUtc",
        "explorer.txNonce",
        "globe.filterCex",
        "globe.filterDex",
        "home.casinoTrack",
        "home.partners",
        "leaderboard.rangeToday",
        "mfa.codePlaceholder",
        "nav.apps",
        "nav.casino",
        "nav.cex",
        "nav.dex",
        "notifications.label",
        "platformCard.adultOnly",
        "solarSystem.activeUsers",
        "solarSystem.demo",
        "solarSystem.hashRate",
        "solarSystem.kpiSubGas",
        "solarSystem.networkActivity",
        "solarSystem.totalBlocks",
        "solarSystem.transactions",
        "solarSystem.volume24h",
        "solarSystem.volumeTrend",
        "updates.channelDiscord",
        "updates.channelMedium",
        "updates.channelReddit",
        "updates.channelTelegram",
        "updates.channelX",
        "updates.channelYoutube",
      ].sort(),
    );
  });
});

describe("D-07 日期/数字按页面语言格式化", () => {
  const OWNED = [
    "app/[locale]/explorer/page.tsx",
    "app/[locale]/explorer/result/page.tsx",
    "app/[locale]/explorer/result/_components/AddressResult.tsx",
    "app/[locale]/explorer/result/_components/BlockResult.tsx",
    "app/[locale]/explorer/result/_components/FilterForm.tsx",
    "app/[locale]/explorer/result/_components/HoldingRow.tsx",
    "app/[locale]/explorer/result/_components/SourceLine.tsx",
    "app/[locale]/explorer/result/_components/TokenResult.tsx",
    "app/[locale]/explorer/result/_components/TxResult.tsx",
    "app/[locale]/explorer/result/_components/TxTable.tsx",
    "app/[locale]/explorer/result/CopyButton.tsx",
    "components/PriceBoard.tsx",
    "components/Leaderboard.tsx",
    "app/[locale]/(home)/page.tsx",
    "app/[locale]/search/page.tsx",
    "app/[locale]/apps/page.tsx",
    "app/[locale]/apps/[category]/page.tsx",
    "app/[locale]/apps/PlatformCard.tsx",
    "components/Header.tsx",
    "components/Footer.tsx",
  ];
  it("归属文件无无参 toLocaleString/DateString/TimeString", () => {
    for (const f of OWNED) {
      const code = stripComments(read(f));
      expect(
        /toLocale(String|DateString|TimeString)\(\)/.test(code),
        `${f} 不得有无参日期格式调用`,
      ).toBe(false);
    }
  });

  it("结果页经 <ExplorerTime> 格式化（L-3 时区切换器新规）；价格板/榜单用 Intl 数字格式", () => {
    // E 组 P1：结果页时间不再走 formatDateTime(value, locale)（与时区切换器
    // <ExplorerTime> / TimezoneToggle 新规冲突），改由 ExplorerTime 按
    // 用户所选时区（UTC/本地，explorer.timezone*）渲染；旧断言作废。
    // P2-0 拆分后：时间渲染在 _components 内（SourceLine / TxTable / TxResult / BlockResult）。
    const result = [
      "app/[locale]/explorer/result/_components/SourceLine.tsx",
      "app/[locale]/explorer/result/_components/TxTable.tsx",
      "app/[locale]/explorer/result/_components/TxResult.tsx",
      "app/[locale]/explorer/result/_components/BlockResult.tsx",
    ]
      .map((f) => read(f))
      .join("\n");
    expect(result).toContain("<ExplorerTime value={fetchedAt} locale={locale} />");
    expect(result).toContain("<ExplorerTime value={tx.timestamp} locale={locale} />");
    expect(result).toContain("<ExplorerTime value={data.timestamp} locale={locale} />");
    expect(result, "结果页不得再用 formatDateTime 直出时间").not.toContain("formatDateTime(");
    const board = read("components/PriceBoard.tsx");
    // 2026-12-02 行情统一：数字格式移到共用模块 components/market/format.ts
    //（主页与浏览器页共用），断言跟随代码走；时间格式仍在 PriceBoard 内。
    const marketFormat = read("components/market/format.ts");
    expect(marketFormat).toContain("Intl.NumberFormat(locale");
    expect(board).toContain("toLocaleTimeString(locale)");
    const board2 = read("components/Leaderboard.tsx");
    expect(board2).toContain("toLocaleString(locale)");
    const home = read("app/[locale]/(home)/page.tsx");
    expect(home).toContain("toLocaleDateString(locale)");
    expect(home).toContain("locale={locale}");
  });
});

// 别组文件扫描断言：A/B/C 组修复完成后取消 skip，由总协调人统一跑。
// A/B 组 8 文件 + BannerAd/AdSlotClient/铃铛：去注释后零中文。
// 社区 9 文件与通知 user-auth.ts：中文只允许出现在 zh 分支
// （社区 zh/en 双语 TEXT 表、通知 zh/en 回退表、三元 else 分支），
// 属于既定双语设计，不是漏翻；裸中文（无 zh 分支保护）仍算失败。
describe("别组文件去注释扫描（A/B/C 组）", () => {
  const ZERO_CJK: Record<string, string> = {
    "A 组-平台详情页": "app/[locale]/platform/[slug]/page.tsx",
    "A 组-评价区": "app/[locale]/platform/[slug]/ReviewSection.tsx",
    "A 组-星级": "components/RatingStars.tsx",
    "B 组-用户中心客户端": "app/[locale]/account/client.tsx",
    "B 组-用户中心服务端": "app/[locale]/account/page.tsx",
    "B 组-登录页": "app/[locale]/login/page.tsx",
    "B 组-法律页": "app/[locale]/legal/[page]/page.tsx",
    "B 组-品牌页": "app/[locale]/brand/page.tsx",
    "C 组-社区横幅广告": "app/[locale]/community/_components/BannerAd.tsx",
    "C 组-广告位客户端": "components/AdSlotClient.tsx",
    "C 组-通知铃铛": "components/NotificationBell.tsx",
  };
  for (const [name, f] of Object.entries(ZERO_CJK)) {
    it(`${name}（${f}）去注释后零中文`, () => {
      expect(CJK.test(stripComments(read(f))), `${f} 去注释后仍含中文`).toBe(false);
    });
  }
});

describe("双语文案文件：中文只出现在 zh 分支", () => {
  const GUARDED: Record<string, string> = {
    "C 组-社区列表": "app/[locale]/community/page.tsx",
    "C 组-社区详情": "app/[locale]/community/[id]/page.tsx",
    "C 组-我的内容": "app/[locale]/community/mine/page.tsx",
    "C 组-发帖页": "app/[locale]/community/new/page.tsx",
    "C 组-发帖表单": "app/[locale]/community/_components/PostForm.tsx",
    "C 组-评论区": "app/[locale]/community/_components/CommentSection.tsx",
    "C 组-帖子操作": "app/[locale]/community/_components/PostActions.tsx",
    "C 组-签到卡": "app/[locale]/community/_components/CheckinCard.tsx",
    "C 组-通知文案": "lib/user-auth.ts",
  };
  // 逐行判定含中文的行是否受 zh 分支保护：
  // (1) 行内 `zh: "中文"` / `"zh-CN": "中文"` 属性值（先剥掉再判定）；
  // (2) `en ? "EN" : "中文"` 三元 else 分支；
  // (3) 属性值行，且最近的上方 `(zh|en): {`（含 "zh-CN" 引号键）开口是 zh。
  function guardedLines(src: string): string[] {
    const lines = stripComments(src).split("\n");
    const bad: string[] = [];
    let lastBlock: "zh" | "en" | null = null;
    lines.forEach((line, idx) => {
      const opener = line.match(/^\s*"?(zh-CN|zh|en)"?\s*:\s*\{/);
      if (opener) lastBlock = opener[1] === "en" ? "en" : "zh";
      // 剥掉行内 zh 属性值（`zh: "…"`, `"zh-CN": "…"`），剩下的中文才需判定
      const rest = line.replace(/"?(zh-CN|zh)"?\s*:\s*"[^"]*"/g, '""');
      if (!CJK.test(rest)) return;
      // 三元 else 分支：行内最后一个冒号前有 `?`、冒号后含中文
      // （覆盖 `en ? "EN" : "中文"` 与 `locale === "en" ? "EN" : "中文"` 两种写法）
      const lastColon = rest.lastIndexOf(":");
      if (lastColon >= 0 && rest.slice(0, lastColon).includes("?") && CJK.test(rest.slice(lastColon + 1))) return;
      if (/^\s*[\w$]+\s*:/.test(rest) && lastBlock === "zh") return;
      bad.push(`${idx + 1}: ${line.trim().slice(0, 120)}`);
    });
    return bad;
  }
  for (const [name, f] of Object.entries(GUARDED)) {
    it(`${name}（${f}）中文只出现在 zh 分支`, () => {
      expect(guardedLines(read(f))).toEqual([]);
    });
  }
});
