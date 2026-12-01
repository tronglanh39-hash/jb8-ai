/**
 * JB8.ai 五阶段整改第二批 · P2-F（2026-11-30）测试。
 * 全部为 hermetic 单元测试，不访问真实网络，不碰 D1：
 * - E-11：方向筛选（applyTxFilters 的 direction 字段；in/out/self 精确匹配，
 *   direction 缺失/unknown 不命中任一方向；可与状态/金额组合）；
 * - E-11：筛选进 URL（resultHref 透传 direction、清单个筛选即去掉该参数、
 *   快筛/标签链接回第 1 页——page=1 时不带 page 参数）；
 * - E-12：CSV 导出与当前筛选/页码一致（exportHref 带当前页码，不再恒为
 *   第 1 页；tab=balances 仍导出 txs；全部筛选参数透传）；
 * - 2026-11-30 缺陷修复（§2）：sliceDisplayedTxs（第 1 页先览 25 笔、
 *   其余页累计全量）——屏幕显示与 CSV 导出同一函数、同一口径；
 *   csvScopeNote 动态 {count} 文案十语言已同步（fmtTemplate 代入后与
 *   实际导出行数一致）。
 * - E-13：notSupported 枚举化（hasNotSupportedFeature；未设置/空列表为 false）；
 * - 文案：7 个新 key 的英文兜底（en 与 ru 在 locales/*.json 补翻译前均显示英文，
 *   与 P2-D 口径一致；csvScopeNote 新措辞已入十语言词典，见下方断言）。
 * 组件渲染（FilterForm 抽屉/标签）不在此覆盖：它是 "use client" + next/link，
 * 沿用本仓既有做法只测纯函数；视觉与线上行为走 staging 真机核验（见报告）。
 */
import { describe, expect, it } from "vitest";
import { applyTxFilters } from "@/lib/chains/common";
import {
  coerceNotSupportedFeatures,
  hasNotSupportedFeature,
  type TxSummary,
} from "@/lib/chains/types";
import { getLabels } from "@/app/[locale]/explorer/result/_components/labels";
import {
  exportHref,
  fmtTemplate,
  resultHref,
  sliceDisplayedTxs,
} from "@/app/[locale]/explorer/result/_components/utils";
import type { ExplorerQuery } from "@/app/[locale]/explorer/result/_components/types";

function baseQuery(overrides?: Partial<ExplorerQuery>): ExplorerQuery {
  return {
    q: "TNPeeT1",
    chain: "tron",
    type: "address",
    page: 1,
    token: "all",
    tab: "txs",
    from: "",
    to: "",
    status: "",
    minAmount: "",
    maxAmount: "",
    dateFrom: "",
    dateTo: "",
    ...overrides,
  };
}

function tx(overrides?: Partial<TxSummary>): TxSummary {
  return {
    hash: "hash-1",
    blockHeight: 100,
    timestamp: "2026-11-30T00:00:00.000Z",
    from: "TFrom",
    to: "TTo",
    amount: "10",
    amountRaw: "10000000",
    fee: "1",
    status: "confirmed",
    direction: "in",
    ...overrides,
  };
}

describe("P2-F E-12：exportHref 与当前筛选/页码一致", () => {
  it("第 1 页不带 page 参数（与旧行为一致，接口缺省即第 1 页）", () => {
    const url = new URL(exportHref(baseQuery({ page: 1 })), "http://x");
    expect(url.searchParams.get("page")).toBeNull();
    expect(url.pathname).toBe("/api/blockchain/export");
    expect(url.searchParams.get("chain")).toBe("tron");
  });

  it("第 3 页带 page=3，不再恒为第 1 页", () => {
    const url = new URL(exportHref(baseQuery({ page: 3 })), "http://x");
    expect(url.searchParams.get("page")).toBe("3");
  });

  it("全部筛选参数透传：token / 方向 / 状态 / 收发方 / 金额 / 日期", () => {
    const url = new URL(
      exportHref(
        baseQuery({
          page: 2,
          token: "USDT",
          direction: "out",
          status: "confirmed",
          from: "TFrom",
          to: "TTo",
          minAmount: "5",
          maxAmount: "100",
          dateFrom: "2026-11-01",
          dateTo: "2026-11-30",
        }),
      ),
      "http://x",
    );
    const p = url.searchParams;
    expect(p.get("page")).toBe("2");
    expect(p.get("token")).toBe("USDT");
    expect(p.get("direction")).toBe("out");
    expect(p.get("status")).toBe("confirmed");
    expect(p.get("from")).toBe("TFrom");
    expect(p.get("to")).toBe("TTo");
    expect(p.get("minAmount")).toBe("5");
    expect(p.get("maxAmount")).toBe("100");
    expect(p.get("dateFrom")).toBe("2026-11-01");
    expect(p.get("dateTo")).toBe("2026-11-30");
  });

  it("balances 页签仍导出 txs（余额页无交易列表可导）", () => {
    const url = new URL(exportHref(baseQuery({ tab: "balances", page: 2 })), "http://x");
    expect(url.searchParams.get("tab")).toBe("txs");
    expect(url.searchParams.get("page")).toBe("2");
  });
});

describe("P2-F E-11：resultHref 透传方向、清除单个筛选、回第 1 页", () => {
  it("direction 进 URL，可收藏分享", () => {
    const url = new URL(resultHref("en", baseQuery({ direction: "in" })), "http://x");
    expect(url.searchParams.get("direction")).toBe("in");
  });

  it("清除单个筛选只去掉该参数，其余筛选保留", () => {
    const url = new URL(
      resultHref("en", baseQuery({ direction: "out", status: "failed", token: "USDT" }), {
        direction: "",
      }),
      "http://x",
    );
    expect(url.searchParams.get("direction")).toBeNull();
    expect(url.searchParams.get("status")).toBe("failed");
    expect(url.searchParams.get("token")).toBe("USDT");
  });

  it("快筛/标签链接回第 1 页：page=1 时不带 page 参数", () => {
    const url = new URL(
      resultHref("en", baseQuery({ page: 3, token: "USDT" }), { page: 1, token: "native" }),
      "http://x",
    );
    expect(url.searchParams.get("page")).toBeNull();
    expect(url.searchParams.get("token")).toBe("native");
  });
});

describe("P2-F E-11：applyTxFilters 方向筛选", () => {
  const rows = [
    tx({ hash: "h-in", direction: "in", status: "confirmed", amount: "10" }),
    tx({ hash: "h-out", direction: "out", status: "confirmed", amount: "20" }),
    tx({ hash: "h-self", direction: "self", status: "failed", amount: "30" }),
    tx({ hash: "h-unknown", direction: "unknown", status: "confirmed", amount: "40" }),
    tx({ hash: "h-none", direction: undefined, status: "confirmed", amount: "50" }),
  ];

  it("direction=in 只留转入", () => {
    expect(applyTxFilters(rows, "tron", { direction: "in" }).map((t) => t.hash)).toEqual(["h-in"]);
  });

  it("direction=out 只留转出", () => {
    expect(applyTxFilters(rows, "tron", { direction: "out" }).map((t) => t.hash)).toEqual(["h-out"]);
  });

  it("direction=self 只留自转", () => {
    expect(applyTxFilters(rows, "tron", { direction: "self" }).map((t) => t.hash)).toEqual([
      "h-self",
    ]);
  });

  it("方向未知 / 未设方向的交易不命中任一方向", () => {
    const got = applyTxFilters(rows, "tron", { direction: "in" }).map((t) => t.hash);
    expect(got).not.toContain("h-unknown");
    expect(got).not.toContain("h-none");
  });

  it("不设 direction 时全部返回（旧行为不变）", () => {
    expect(applyTxFilters(rows, "tron", {}).length).toBe(5);
  });

  it("方向可与状态、金额组合", () => {
    const got = applyTxFilters(rows, "tron", {
      direction: "in",
      status: "confirmed",
      minAmount: 5,
      maxAmount: 15,
    }).map((t) => t.hash);
    expect(got).toEqual(["h-in"]);
    expect(
      applyTxFilters(rows, "tron", { direction: "in", minAmount: 15 }).map((t) => t.hash),
    ).toEqual([]);
  });
});

describe("P2-F E-13：notSupported 枚举化", () => {
  it("命中/未命中/未设置三种情况", () => {
    expect(hasNotSupportedFeature(["tx-list", "tx-lookup"], "tx-list")).toBe(true);
    expect(hasNotSupportedFeature(["tx-list"], "holders")).toBe(false);
    expect(hasNotSupportedFeature(undefined, "tx-list")).toBe(false);
    expect(hasNotSupportedFeature([], "price")).toBe(false);
  });

  it("旧适配器自由字符串收敛进枚举：未知值丢弃、空/未设置回 undefined", () => {
    expect(coerceNotSupportedFeatures(["holders", "bogus-feature"])).toEqual(["holders"]);
    expect(coerceNotSupportedFeatures(["bogus-feature"])).toBeUndefined();
    expect(coerceNotSupportedFeatures(undefined)).toBeUndefined();
    expect(coerceNotSupportedFeatures([])).toBeUndefined();
  });

  it("P2-D 已标“不提供”的字段均在枚举词汇内", () => {
    const vocab = [
      "tx-list",
      "tx-lookup",
      "tx-count",
      "holders",
      "price",
      "market-cap",
      "token-transfers",
      "confirmations",
      "block-txs",
      "chain-resources",
    ] as const;
    for (const feature of vocab) {
      expect(hasNotSupportedFeature([feature], feature)).toBe(true);
    }
  });
});

describe("2026-11-30 缺陷修复 §2：sliceDisplayedTxs 与 csvScopeNote 一致", () => {
  const rows30 = Array.from({ length: 30 }, (_, i) => tx({ hash: `h-${i}` }));
  const rows10 = Array.from({ length: 10 }, (_, i) => tx({ hash: `h-${i}` }));

  it("第 1 页：30 笔累计只显示前 25 笔（先览口径）", () => {
    const got = sliceDisplayedTxs(rows30, 1);
    expect(got.length).toBe(25);
    expect(got[0].hash).toBe("h-0");
    expect(got[24].hash).toBe("h-24");
  });

  it("第 1 页：不足 25 笔时全量显示（不补空行）", () => {
    expect(sliceDisplayedTxs(rows10, 1).length).toBe(10);
  });

  it("第 2 页起：累计行全量显示（不按页切 10 笔）", () => {
    expect(sliceDisplayedTxs(rows30, 2).length).toBe(30);
    expect(sliceDisplayedTxs(rows30, 3).length).toBe(30);
  });

  it("csvScopeNote：十语言模板均含 {count} 占位，代入后与实际行数一致", async () => {
    const locales = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];
    for (const locale of locales) {
      const labels = await getLabels(locale);
      expect(labels.csvScopeNote, `${locale}.csvScopeNote`).toContain("{count}");
      expect(fmtTemplate(labels.csvScopeNote, { count: "25" }), locale).toContain("25");
      expect(fmtTemplate(labels.csvScopeNote, { count: "25" }), locale).not.toContain("{count}");
    }
  });
});

describe("P2-F 文案：新 key 英文兜底（en / ru）", () => {
  const expected: Record<string, string> = {
    filterDirection: "Direction",
    filterQuick: "Quick filter",
    filterAmount: "Amount range",
    filterAmountUnset: "Not set",
    filterActive: "Active filters",
    filterRemove: "Remove this filter",
    filterClose: "Close",
  };

  it("en：新 key 显示英文兜底", async () => {
    const labels = await getLabels("en");
    for (const [key, value] of Object.entries(expected)) {
      expect(labels[key as keyof typeof labels], `en.${key}`).toBe(value);
    }
  });

  it("ru：翻译补齐前新 key 同样显示英文兜底（不串中文、不编造）", async () => {
    const labels = await getLabels("ru");
    for (const [key, value] of Object.entries(expected)) {
      expect(labels[key as keyof typeof labels], `ru.${key}`).toBe(value);
    }
  });
});
