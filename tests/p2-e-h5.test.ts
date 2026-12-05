/**
 * JB8.ai 五阶段整改第二批 · P2-E（2026-11-30）测试：浏览器 H5（E-14 / B-5）。
 * 全部为 hermetic 单元测试，不访问真实网络，不碰 D1：
 * - TxTable 移动端卡片：只放时间 / 收发 / 金额 / 状态（IN/OUT 徽章），
 *   其余列进“更多详情”折叠，哈希 break-all + 行内复制按钮；
 *   桌面表格原样保留（字段口径与 P2-D 一致，不重测数据逻辑）；
 * - CopyButton：≥44px 触摸目标、行内图标、初始态文案；
 * - AddressResult：链切换器移动端全宽下拉、资产卡满宽（去右侧留白）、
 *   “Page X of N”文字分页、操作按钮 ≥44px、持仓搜索/排序/分页可渲染；
 * - 文案：零新增 key——移动端复用的 key 在十语言下均非空；
 * - globals.css：.card 移动端内边距 + overflow-x: clip，且 AD-A 的
 *   --jb8-floating-bar-h 变量原样保留。
 * 组件渲染用 renderToStaticMarkup（沿用 P2-E 探针验证过的做法，RSC +
 * next/link 在 node 环境可静态渲染）；视觉与真机行为走 staging 验收。
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server";
import { LOCALES } from "@/lib/i18n";
import { CHAIN_METAS, type AddressInfo20, type TxSummary } from "@/lib/chains/types";
import { getLabels } from "@/app/[locale]/explorer/result/_components/labels";
import type { ExplorerQuery, ResultLabels } from "@/app/[locale]/explorer/result/_components/types";
import { fmtTemplate } from "@/app/[locale]/explorer/result/_components/utils";
import { TxTable } from "@/app/[locale]/explorer/result/_components/TxTable";
import { AddressResult } from "@/app/[locale]/explorer/result/_components/AddressResult";
import CopyButton from "@/app/[locale]/explorer/result/CopyButton";

const QUERY: ExplorerQuery = {
  q: "0xde0b295669a9fd93d5f28d9ec85e40f4cb697bae",
  chain: "eth",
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
};

const TX_IN: TxSummary = {
  hash: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  blockHeight: 19000000,
  timestamp: "2026-11-30T00:00:00Z",
  from: "0x1111111111111111111111111111111111111111",
  to: "0xde0b295669a9fd93d5f28d9ec85e40f4cb697bae",
  amount: "1.5",
  amountRaw: "1500000000000000000",
  fee: null,
  status: "confirmed",
  isTokenTransfer: false,
  tokenSymbol: null,
  tokenContract: null,
  direction: "in",
};

const TX_OUT_TOKEN: TxSummary = {
  hash: "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  blockHeight: 19000001,
  timestamp: "2026-11-30T01:00:00Z",
  from: "0xde0b295669a9fd93d5f28d9ec85e40f4cb697bae",
  to: "0x2222222222222222222222222222222222222222",
  // P1 E-3 精度缺失口径：金额 null、原值有值 → 显示原值 + 精度缺失说明。
  amount: null,
  amountRaw: "2500000",
  fee: null,
  status: "confirmed",
  isTokenTransfer: true,
  tokenSymbol: "USDT",
  tokenContract: "0xdAC17F958D2ee523a2206206994597C13D831EC7",
  direction: "out",
};

const TX_NON_TRANSFER: TxSummary = {
  hash: "0xcccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
  blockHeight: 19000002,
  timestamp: "2026-11-30T02:00:00Z",
  from: "0xde0b295669a9fd93d5f28d9ec85e40f4cb697bae",
  to: null,
  amount: null,
  amountRaw: null,
  fee: null,
  status: "confirmed",
  isTokenTransfer: false,
  tokenSymbol: null,
  tokenContract: null,
  direction: "unknown",
  isTransfer: false,
};

function addressFixture(overrides: Partial<AddressInfo20> = {}): AddressInfo20 {
  return {
    chain: "eth",
    address: "0xde0b295669a9fd93d5f28d9ec85e40f4cb697bae",
    balance: "1.5",
    balanceRaw: "1500000000000000000",
    symbol: "ETH",
    txCount: 30,
    txs: [TX_IN, TX_OUT_TOKEN],
    tokens: [],
    totalValueUsd: 3000,
    priceUsd: 2000,
    priceChange24h: 1.5,
    totalChange24h: 2,
    priceSource: "coingecko",
    priceSources: ["coingecko"],
    excludedFromTotal: [],
    tokenTxs: [],
    tokenTxCount: 0,
    tokenTxHasMore: false,
    txHasMore: true,
    txScanTruncated: false,
    txScannedCount: 10,
    source: "Etherscan",
    fetchedAt: "2026-11-30T03:00:00Z",
    notSupported: [],
    notes: [],
    ...overrides,
  };
}

async function renderAddress(labels: ResultLabels, data: AddressInfo20, query: ExplorerQuery) {
  // AddressResult 是 async Server Component（内含 await lookupRiskAddress），
  // renderToStaticMarkup 是同步渲染器、遇到 suspend 直接抛错；改走流式渲染
  // renderToReadableStream（支持 async 组件），读完流得到完整 HTML。
  const stream = await renderToReadableStream(
    createElement(AddressResult, {
      data,
      locale: "en",
      labels,
      query,
      enabledChains: [CHAIN_METAS.eth, CHAIN_METAS.bsc, CHAIN_METAS.tron],
      hasAd: false,
      maxPages: 5,
      scanCount: 30,
    }),
  );
  await stream.allReady;
  const html = await new Response(stream).text();
  // 流式渲染在相邻动态文本间插 <!-- --> 分隔（如 "Ethereum<!-- --> (<!-- -->ETH<!-- -->)")，
  // 而静态渲染不插；断言针对可见文本，去掉注释标记后再比对。
  return html.replace(/<!--[\s\S]*?-->/g, "");
}

describe("P2-E TxTable：移动端卡片只放时间 / 收发 / 金额 / 状态", () => {
  it("卡片含 IN/OUT 徽章与金额，桌面表格同时保留", async () => {
    const labels = await getLabels("en");
    const html = renderToStaticMarkup(
      TxTable({ txs: [TX_IN, TX_OUT_TOKEN], locale: "en", query: QUERY, symbol: "ETH", labels }),
    );
    // 移动端卡片容器（<md 可见）与桌面表格容器（≥md 可见）同时存在。
    expect(html).toContain("mt-4 space-y-3 md:hidden");
    expect(html).toContain("mt-4 hidden overflow-x-auto md:block");
    // IN/OUT 徽章（方向相对被查地址）与金额。
    expect(html).toContain(labels.inbound);
    expect(html).toContain(labels.outbound);
    expect(html).toContain("1.5 ETH");
    // 卡片正文用 text-base（≥16px）；桌面表格保留 min-w 宽表（仅 ≥md 显示）。
    // 2026-11-30 缺陷修复 §2：min-w 880→840px + 时间列可换行，消除 1919px
    // 桌面横向滚动条（广告栏占 300px 后表区仅 868px，880px 底宽必溢出）。
    expect(html).toContain("min-w-[840px]");
  });

  it("其余列进“更多详情”：哈希全值 break-all + 行内复制按钮", async () => {
    const labels = await getLabels("en");
    const html = renderToStaticMarkup(
      TxTable({ txs: [TX_IN], locale: "en", query: QUERY, symbol: "ETH", labels }),
    );
    expect(html).toContain(labels.moreDetails);
    // 完整哈希（非截断）在卡片详情内，且带 break-all 换行类。
    expect(html).toContain(TX_IN.hash);
    expect(html).toContain("break-all");
    // 行内复制按钮：初始态显示 Copy 文案，带 aria-label。
    expect(html).toContain(`aria-label="${labels.copy}"`);
  });

  it("非转移类交易不显示 IN/OUT，只显示类型", async () => {
    const labels = await getLabels("en");
    const html = renderToStaticMarkup(
      TxTable({ txs: [TX_NON_TRANSFER], locale: "en", query: QUERY, symbol: "ETH", labels }),
    );
    // 非转移行显示 —，不出现方向徽章文本。
    expect(html).toContain("—");
    expect(html).not.toContain(labels.inbound);
    expect(html).not.toContain(labels.outbound);
  });

  it("代币精度缺失口径不变：原值 + 精度缺失说明", async () => {
    const labels = await getLabels("en");
    const html = renderToStaticMarkup(
      TxTable({ txs: [TX_OUT_TOKEN], locale: "en", query: QUERY, symbol: "ETH", labels }),
    );
    expect(html).toContain("2500000");
    expect(html).toContain(labels.precisionUnavailable);
    // 2026-11-30 缺陷修复 §2：说明另起一行且可换行（block + whitespace-normal），
    // 不再随金额格 nowrap 单行撑出 868px 表区；数值本身仍单行。
    expect(html).toContain("block text-xs whitespace-normal text-slate-400");
  });
});

describe("P2-E CopyButton：≥44px + 图标 + 反馈态类名", () => {
  it("初始态：min-h-11/min-w-11、剪贴板图标、Copy 文案", () => {
    // Client 组件须经 React 渲染（直接调用会触发 hooks 报错）。
    const html = renderToStaticMarkup(
      createElement(CopyButton, { text: "0xabc", copyLabel: "Copy", copiedLabel: "Copied" }),
    );
    expect(html).toContain("min-h-11");
    expect(html).toContain("min-w-11");
    expect(html).toContain("<svg");
    expect(html).toContain(">Copy<");
    expect(html).toContain('aria-label="Copy"');
    expect(html).not.toContain(">Copied<");
  });
});

describe("P2-E AddressResult：链切换下拉、资产卡满宽、Page X of N", () => {
  it("移动端链切换器为全宽下拉（<details>），桌面端保持 chips 行", async () => {
    const labels = await getLabels("en");
    const html = await renderAddress(labels, addressFixture(), QUERY);
    expect(html).toContain('<details class="md:hidden">');
    expect(html).toContain("Ethereum (ETH)");
    expect(html).toContain('class="hidden flex-wrap items-center gap-2 md:flex"');
    // 不兼容链（TRON，0x 地址格式不匹配）以下拉行置灰显示，带原因 title。
    expect(html).toContain("TRON");
    expect(html).toContain("line-through");
  });

  it("资产卡移动端满宽：标题区 w-full、dl grid-cols-2 w-full，无右侧留白源", async () => {
    const labels = await getLabels("en");
    const html = await renderAddress(labels, addressFixture(), QUERY);
    expect(html).toContain('class="w-full sm:w-auto sm:min-w-0"');
    expect(html).toContain("grid w-full grid-cols-2 gap-x-4 gap-y-2");
  });

  it("有更多页时页脚只写当前页（不写“/ N”），并有 View all 入口（2026-11-30 缺陷修复 §2）", async () => {
    const labels = await getLabels("en");
    const html = await renderAddress(labels, addressFixture(), QUERY);
    expect(html).toContain(fmtTemplate(labels.page, { page: "1" }));
    // N 是后台分页上限（默认 10 页），不是总页数，不再写进页脚；
    // 上限仍由 pageLimitNote 在触顶时说明。
    expect(html).not.toContain(`${fmtTemplate(labels.page, { page: "1" })} /`);
    expect(html).toContain(labels.viewAllTx);
    // 操作按钮触摸目标 ≥44px。
    expect(html).toContain("inline-flex min-h-11 items-center justify-center rounded-full bg-violet-500/90");
  });

  it("已全部载入时页脚只写当前页，无 View all", async () => {
    const labels = await getLabels("en");
    const html = await renderAddress(
      labels,
      addressFixture({ txCount: 2, txHasMore: false }),
      QUERY,
    );
    expect(html).toContain(fmtTemplate(labels.page, { page: "1" }));
    expect(html).not.toContain(`${fmtTemplate(labels.page, { page: "1" })} /`);
    expect(html).not.toContain(labels.viewAllTx);
  });

  it("P2-D 持仓搜索/排序/分页在移动端布局内可渲染", async () => {
    const labels = await getLabels("en");
    const html = await renderAddress(labels, addressFixture(), QUERY);
    expect(html).toContain(`aria-label="${labels.holdingsSearch}"`);
    expect(html).toContain(`placeholder="${labels.holdingsSearchPlaceholder}"`);
    expect(html).toContain(`aria-label="${labels.holdingsSort}"`);
    expect(html).toContain(labels.holdingsSortValueDesc);
  });
});

describe("P2-E 文案：零新增 key，移动端复用的 key 十语言均非空", () => {
  // 移动端用到的全部文案均复用既有 key（labels.ts / types.ts 未动）：
  // page / moreDetails / switchChain / sender / receiver / txHash / block /
  // txType / time / amount / status / inbound / outbound / viewAllTx /
  // loadMore / showLess / prevPage / nextPage / copy / copied /
  // holdingsSearch / holdingsSearchPlaceholder / holdingsSort /
  // holdingsSortValueDesc / holdingsShowing / incompatWhy。
  const REUSED_KEYS = [
    "page",
    "moreDetails",
    "switchChain",
    "sender",
    "receiver",
    "txHash",
    "block",
    "txType",
    "time",
    "amount",
    "status",
    "inbound",
    "outbound",
    "viewAllTx",
    "loadMore",
    "showLess",
    "prevPage",
    "nextPage",
    "copy",
    "copied",
    "holdingsSearch",
    "holdingsSearchPlaceholder",
    "holdingsSort",
    "holdingsSortValueDesc",
    "holdingsShowing",
    "incompatWhy",
  ] as const;

  it("en 兜底值与预期一致", async () => {
    const labels = await getLabels("en");
    expect(labels.page).toBe("Page {page}");
    expect(labels.moreDetails).toBe("More details");
    expect(labels.switchChain).toBe("Switch chain");
  });

  it("十语言（含 ru）下复用 key 全部非空", async () => {
    expect(LOCALES).toHaveLength(10);
    for (const locale of LOCALES) {
      const labels = await getLabels(locale);
      for (const key of REUSED_KEYS) {
        expect(
          typeof labels[key] === "string" && labels[key].length > 0,
          `${locale} 缺失 ${key}`,
        ).toBe(true);
      }
    }
  });
});

describe("P2-E globals.css：.card 移动端内边距 + overflow-x，AD-A 变量随紧凑单行布局调整（2026-12-01 懂球帝式收紧）", () => {
  const css = readFileSync(
    fileURLToPath(new URL("../app/globals.css", import.meta.url)),
    "utf8",
  );

  it("AD-A 的 --jb8-floating-bar-h：移动端紧凑单行 61px、桌面端 66px", () => {
    expect(css).toContain("--jb8-floating-bar-h: 61px;");
    expect(css).toContain("--jb8-floating-bar-h: 66px;");
  });

  it("整页 overflow-x: clip，.card 在 390px 档内边距收窄到 1rem", () => {
    expect(css).toContain("overflow-x: clip;");
    expect(css).not.toContain("overflow-x: hidden;");
    const mobileBlock = css.slice(css.indexOf("@media (max-width: 767px) {", css.indexOf("P2-E E-14")));
    expect(mobileBlock).toContain(".card");
    expect(mobileBlock).toContain("padding: 1rem;");
    expect(mobileBlock).toContain(".explorer-h5");
  });
});
