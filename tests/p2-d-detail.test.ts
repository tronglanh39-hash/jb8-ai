/**
 * JB8.ai 五阶段整改第二批 · P2-D（2026-11-30）测试。
 * 全部为 hermetic 单元测试，不访问真实网络，不碰 D1：
 * - 裸代币名口子：isBareKnownTokenName 的判定 + 已核实合约数据存在性；
 * - E-7：Result / 确认状态映射、相对+绝对 UTC 时间；
 * - E-6：持仓搜索/排序/分页纯函数、25 条先览常量；
 * - 文案：新 key 的英文兜底（en 与 ru 在 locales/*.json 补翻译前均显示英文）。
 * 组件渲染（AddressResult / TxResult / BlockResult / TokenResult）不在此
 * 覆盖：它们是 RSC + next/link，沿用本仓既有做法（explorer-d.test.ts）
 * 只测 lib/组件纯函数；视觉与线上行为走 staging 真机核验（见报告）。
 */
import { describe, expect, it } from "vitest";
import { KNOWN_TOKENS20, knownTokenContract, resolveKnownToken } from "@/lib/chains/types";
import { getLabels } from "@/app/[locale]/explorer/result/_components/labels";
import {
  HOLDINGS_PAGE_SIZE,
  PREVIEW_TX_COUNT,
  filterHoldingViews,
  formatRelativeTime,
  formatUtcAbsolute,
  isBareKnownTokenName,
  paginateHoldingViews,
  sortHoldingViews,
  txConfirmationState,
  txResultKind,
  type HoldingView,
} from "@/app/[locale]/explorer/result/_components/utils";

const REL_LABELS = {
  timeJustNow: "just now",
  timeMinutesAgo: "{count} min ago",
  timeHoursAgo: "{count} h ago",
  timeDaysAgo: "{count} d ago",
};

describe("P2-D 裸代币名口子：isBareKnownTokenName", () => {
  it("USDT / Tether（大小写/空格不敏感）是裸代币名，必须拦截", () => {
    expect(isBareKnownTokenName("USDT")).toBe(true);
    expect(isBareKnownTokenName("usdt")).toBe(true);
    expect(isBareKnownTokenName("  Tether  ")).toBe(true);
  });

  it("已核实合约地址不是裸名：走正常代币详情，不拦截", () => {
    expect(isBareKnownTokenName("0xdAC17F958D2ee523a2206206994597C13D831EC7")).toBe(false);
    expect(isBareKnownTokenName("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t")).toBe(false);
    expect(knownTokenContract("0xdAC17F958D2ee523a2206206994597C13D831EC7")?.chain).toBe("eth");
    expect(knownTokenContract("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t")?.chain).toBe("tron");
  });

  it("未收录的代币名 / 普通地址 / 空输入不拦截（走原有无法识别分支）", () => {
    expect(isBareKnownTokenName("PEPE")).toBe(false);
    expect(isBareKnownTokenName("")).toBe(false);
    expect(isBareKnownTokenName("0xde0b295669a9fd93d5f28d9ec85e40f4cb697bae")).toBe(false);
    expect(resolveKnownToken("PEPE")).toBeNull();
  });

  it("拦截页有真实数据可列：USDT 已核实合约覆盖 ETH / BSC / TRON", () => {
    const usdt = KNOWN_TOKENS20.find((t) => t.symbol === "USDT");
    expect(usdt).toBeDefined();
    expect(usdt?.contracts.eth).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(usdt?.contracts.bsc).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(usdt?.contracts.tron).toMatch(/^T[1-9A-HJ-NP-Za-km-z]{33}$/);
  });
});

describe("P2-D E-7：Result + Status 双字段映射", () => {
  it("txResultKind：confirmed→成功、failed→失败、pending→待确认、未知→未知", () => {
    expect(txResultKind("confirmed")).toBe("success");
    expect(txResultKind("failed")).toBe("failed");
    expect(txResultKind("pending")).toBe("pending");
    expect(txResultKind("unknown")).toBe("unknown");
    expect(txResultKind("bogus")).toBe("unknown");
  });

  it("txConfirmationState：失败交易本身已上链，算已确认；待确认算未确认", () => {
    expect(txConfirmationState("confirmed")).toBe("confirmed");
    expect(txConfirmationState("failed")).toBe("confirmed");
    expect(txConfirmationState("pending")).toBe("unconfirmed");
    expect(txConfirmationState("unknown")).toBe("unknown");
  });
});

describe("P2-D E-7/E-8：相对时间 + 绝对 UTC", () => {
  const NOW = Date.parse("2026-11-30T12:00:00.000Z");

  it("formatUtcAbsolute：ISO 转 'YYYY-MM-DD HH:mm:ss UTC'，非法值原样返回", () => {
    expect(formatUtcAbsolute("2026-11-30T12:00:00.000Z")).toBe("2026-11-30 12:00:00 UTC");
    expect(formatUtcAbsolute("not-a-date")).toBe("not-a-date");
  });

  it("formatRelativeTime：刚刚 / 分钟 / 小时 / 天四档", () => {
    expect(formatRelativeTime("2026-11-30T11:59:45.000Z", NOW, REL_LABELS)).toBe("just now");
    expect(formatRelativeTime("2026-11-30T11:55:00.000Z", NOW, REL_LABELS)).toBe("5 min ago");
    expect(formatRelativeTime("2026-11-30T09:00:00.000Z", NOW, REL_LABELS)).toBe("3 h ago");
    expect(formatRelativeTime("2026-11-28T12:00:00.000Z", NOW, REL_LABELS)).toBe("2 d ago");
  });

  it("formatRelativeTime：未来时间不编负数，按刚刚处理；非法值原样返回", () => {
    expect(formatRelativeTime("2026-11-30T13:00:00.000Z", NOW, REL_LABELS)).toBe("just now");
    expect(formatRelativeTime("garbage", NOW, REL_LABELS)).toBe("garbage");
  });
});

describe("P2-D E-6：持仓搜索 / 排序 / 分页", () => {
  const VIEWS: HoldingView[] = [
    { key: "native", symbol: "TRX", name: "TRON", contractAddress: null, balanceNum: 100, valueUsd: 30 },
    { key: "usdt", symbol: "USDT", name: "Tether USD", contractAddress: "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t", balanceNum: 919, valueUsd: 919 },
    { key: "dust", symbol: "@SBQB", name: "Telegram @SBQB", contractAddress: "TFpXLmXcxhY4xoCLQK9ZK2L5T5XnjHC2ge", balanceNum: 8888, valueUsd: null },
    { key: "zero", symbol: "ZERO", name: "Zero Token", contractAddress: "TZero00000000000000000000000000000001", balanceNum: 0, valueUsd: 0 },
  ];

  it("搜索：符号 / 名称 / 合约地址子串，大小写不敏感；空查询返回全部", () => {
    expect(filterHoldingViews(VIEWS, "usdt").map((v) => v.key)).toEqual(["usdt"]);
    expect(filterHoldingViews(VIEWS, "tether").map((v) => v.key)).toEqual(["usdt"]);
    expect(filterHoldingViews(VIEWS, "TR7NHq").map((v) => v.key)).toEqual(["usdt"]);
    expect(filterHoldingViews(VIEWS, "sbqb").map((v) => v.key)).toEqual(["dust"]);
    expect(filterHoldingViews(VIEWS, "zzz")).toEqual([]);
    expect(filterHoldingViews(VIEWS, "  ")).toHaveLength(4);
  });

  it("排序：估值降序/升序无报价沉底；余额降序；名称按符号 A-Z", () => {
    expect(sortHoldingViews(VIEWS, "value-desc").map((v) => v.key)).toEqual(["usdt", "native", "zero", "dust"]);
    expect(sortHoldingViews(VIEWS, "value-asc").map((v) => v.key)).toEqual(["zero", "native", "usdt", "dust"]);
    expect(sortHoldingViews(VIEWS, "balance-desc").map((v) => v.key)).toEqual(["dust", "usdt", "native", "zero"]);
    expect(sortHoldingViews(VIEWS, "name-asc").map((v) => v.key)).toEqual(["dust", "native", "usdt", "zero"]);
  });

  it("分页：按页切片；越界页钳制到最后一页，不返回空页", () => {
    expect(paginateHoldingViews(VIEWS, 1, 2).map((v) => v.key)).toEqual(["native", "usdt"]);
    expect(paginateHoldingViews(VIEWS, 2, 2).map((v) => v.key)).toEqual(["dust", "zero"]);
    expect(paginateHoldingViews(VIEWS, 99, 2).map((v) => v.key)).toEqual(["dust", "zero"]);
    expect(paginateHoldingViews([], 1, 2)).toEqual([]);
  });

  it("常量：先览 25 条、持仓每页 10 条（分页契约 PAGE_SIZE=10 不变）", () => {
    expect(PREVIEW_TX_COUNT).toBe(25);
    expect(HOLDINGS_PAGE_SIZE).toBe(10);
  });
});

describe("P2-D 文案：新 key 英文兜底（locales/*.json 补翻译前）", () => {
  it("en：新 key 返回英文兜底，旧 key 不变", async () => {
    const labels = await getLabels("en");
    expect(labels.noData).toBe("Not available");
    expect(labels.copy).toBe("Copy");
    expect(labels.bareTokenTitle).toBe("A contract address is required");
    expect(labels.bareTokenBody).toContain("{q}");
    expect(labels.verifiedContracts).toBe("Verified contract addresses");
    expect(labels.txResult).toBe("Result");
    expect(labels.txResultSuccess).toBe("Success");
    expect(labels.txResultFailed).toBe("Failed");
    expect(labels.statusUnconfirmed).toBe("Unconfirmed");
    expect(labels.confirmations).toBe("Confirmations");
    expect(labels.moreDetails).toBe("More details");
    expect(labels.txNonce).toBe("Nonce");
    expect(labels.txPosition).toBe("Position in block");
    expect(labels.gasLimit).toBe("Gas limit");
    expect(labels.gasUsed).toBe("Gas used");
    expect(labels.gasPrice).toBe("Gas price");
    expect(labels.eventLogs).toBe("Event logs");
    expect(labels.tokenTransfers).toBe("Token transfers");
    expect(labels.blockStatus).toBe("Status");
    expect(labels.blockSize).toBe("Size");
    expect(labels.blockProducer).toBe("Block producer / validator");
    expect(labels.blockReward).toBe("Block reward");
    expect(labels.parentHash).toBe("Parent hash");
    expect(labels.blockTxList).toBe("Transactions in this block");
    expect(labels.tokenPrice).toBe("Price");
    expect(labels.marketCap).toBe("Market cap");
    expect(labels.sameNameWarningTitle).toBe("Same-name token risk");
    expect(labels.sameNameWarningBody).toContain("{contract}");
    expect(labels.sectionResources).toBe("Chain-native resources");
    expect(labels.holdingsSearch).toBe("Search holdings");
    expect(labels.viewAllTx).toBe("View all transactions");
    expect(labels.timeJustNow).toBe("just now");
    expect(labels.timeMinutesAgo).toBe("{count} min ago");
  });

  it("ru：旧 key 已翻译，新 key 暂显示英文兜底（待词典 lane 补翻译）", async () => {
    const labels = await getLabels("ru");
    expect(labels.noData).toBe("Нет данных");
    expect(labels.copy).toBe("Копировать");
    expect(labels.bareTokenTitle).toBe("A contract address is required");
    expect(labels.txResult).toBe("Result");
    expect(labels.confirmations).toBe("Confirmations");
    expect(labels.sameNameWarningTitle).toBe("Same-name token risk");
    expect(labels.viewAllTx).toBe("View all transactions");
  });
});
