/**
 * stale 提示接线定向测试（2026-12-05）。
 * 覆盖：formatStaleNote 的 stale:true/false 两态（有/无 updatedAt、
 * 非法时间、模板缺 {time}）、十语言 market.stale 词典键在位且含 {time}。
 * 说明：仓库未装 jsdom / @testing-library/react，PriceBoard /
 * MarketGrid / ChainWall 的渲染态无法挂载断言；组件接线由 tsc +
 * next build 覆盖，词典齐 key 由 tests/i18n-keys.test.ts 兜底。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { formatStaleNote } from "@/lib/market-stale";

const LOCALES_10 = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];
const CJK = /[\u4e00-\u9fff]/;
const readJson = (locale: string) =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), "locales", `${locale}.json`), "utf8")) as Record<
    string,
    Record<string, string>
  >;

describe("formatStaleNote：stale 两态", () => {
  const template = "Delayed quotes · data as of {time}";
  const updatedAt = "2026-12-05T00:30:00.000Z";

  it("stale:true 时返回文案，{time} 替换为 updatedAt 的本地时间", () => {
    const note = formatStaleNote(true, template, updatedAt, "en");
    expect(note).not.toBeNull();
    expect(note).toContain("Delayed quotes");
    expect(note).not.toContain("{time}");
    expect(note).toContain(new Date(updatedAt).toLocaleTimeString("en"));
  });

  it("stale:true 时中文模板同样替换 {time}", () => {
    const note = formatStaleNote(true, "行情延迟 · 数据截至 {time}", updatedAt, "zh-CN");
    expect(note).not.toBeNull();
    expect(note).toContain("行情延迟");
    expect(note).toContain(new Date(updatedAt).toLocaleTimeString("zh-CN"));
  });

  it("stale:false 时不显示（返回 null）", () => {
    expect(formatStaleNote(false, template, updatedAt, "en")).toBeNull();
  });

  it("旧快照无 stale 字段（undefined）时不显示", () => {
    expect(formatStaleNote(undefined, template, updatedAt, "en")).toBeNull();
  });

  it("stale:true 但无 updatedAt 时不显示", () => {
    expect(formatStaleNote(true, template, undefined, "en")).toBeNull();
  });

  it("stale:true 但 updatedAt 非法时不显示", () => {
    expect(formatStaleNote(true, template, "not-a-date", "en")).toBeNull();
  });

  it("模板缺 {time} 时把时间追加在文案后", () => {
    const note = formatStaleNote(true, "Delayed quotes", updatedAt, "en");
    expect(note).toBe(`Delayed quotes ${new Date(updatedAt).toLocaleTimeString("en")}`);
  });
});

describe("词典：十语言 market.stale 在位", () => {
  it("十语言均有 market.stale，非空且含 {time} 占位", () => {
    for (const loc of LOCALES_10) {
      const stale = readJson(loc).market?.stale;
      expect(stale, `${loc} 缺 market.stale`).toBeTruthy();
      expect(stale, `${loc} market.stale 缺 {time}`).toContain("{time}");
    }
  });

  it("非 CJK 语言的 market.stale 不含汉字", () => {
    for (const loc of ["en", "ko", "th", "es", "fr", "ar", "ru"]) {
      expect(CJK.test(readJson(loc).market.stale), `${loc} market.stale 含汉字`).toBe(false);
    }
  });
});

describe("词典：es/fr/ja search.placeholder 缩短（2026-12-05 小修复 lane 任务一）", () => {
  // 约束：四要素（钱包地址 / 交易哈希 / 区块高度 / 代币合约地址）齐全，
  // 长度须短于改前（es 122 字符、fr 118 字符、ja 47 字符）；像素宽度由
  // Playwright 真实渲染实测（Geist 14px，见检查点），此处只防文案回长。
  const FOUR_ELEMENTS: Record<string, string[]> = {
    es: ["billetera", "hash", "bloque", "contrato"],
    fr: ["portefeuille", "hash", "bloc", "contrat"],
    ja: ["ウォレットアドレス", "ハッシュ", "ブロック高", "トークンアドレス"],
  };
  const MAX_CHARS: Record<string, number> = { es: 122, fr: 118, ja: 47 };

  it.each(Object.keys(FOUR_ELEMENTS))("%s placeholder 四要素齐全且短于改前", (loc) => {
    const placeholder = readJson(loc).search?.placeholder as string;
    expect(placeholder, `${loc} 缺 search.placeholder`).toBeTruthy();
    for (const token of FOUR_ELEMENTS[loc]) {
      expect(placeholder, `${loc} placeholder 缺要素 ${token}`).toContain(token);
    }
    expect(placeholder.length, `${loc} placeholder 回长`).toBeLessThan(MAX_CHARS[loc]);
  });

  it("三语 placeholder_short 窄屏版未动（仍为改前短版）", () => {
    expect(readJson("es").search?.placeholder_short).toBe("Buscar dirección, hash, bloque o contrato…");
    expect(readJson("fr").search?.placeholder_short).toBe("Rechercher adresse, hash, bloc ou contrat…");
    expect(readJson("ja").search?.placeholder_short).toBe("アドレス、ハッシュ、ブロックを検索…");
  });
});
