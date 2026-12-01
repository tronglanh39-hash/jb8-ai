/**
 * P2-A E-1/E-2：统一搜索自动识别（6 类输入 × 2）+ 建议分组纯函数测试。
 * 建议分组只测纯函数 buildExplorerSuggestions（组件交互由 tsc/eslint 与
 * 人工验收覆盖；vitest 环境为 node，无 jsdom）。
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import {
  detectQuery20,
  knownTokenContract,
  matchChainsForQuery,
  resolveKnownToken,
} from "@/lib/chains/types";
import {
  buildExplorerSuggestions,
  buildResultHref,
  normalizeExplorerQuery,
  type ExplorerChainOption,
} from "@/components/explorer/SearchSuggestions";

const ALL_CHAINS: ExplorerChainOption[] = [
  { id: "btc", name: "Bitcoin", symbol: "BTC" },
  { id: "eth", name: "Ethereum", symbol: "ETH" },
  { id: "tron", name: "TRON", symbol: "TRX" },
  { id: "bsc", name: "BNB Smart Chain", symbol: "BNB" },
  { id: "solana", name: "Solana", symbol: "SOL" },
  { id: "ton", name: "TON", symbol: "TON" },
  { id: "arbitrum", name: "Arbitrum", symbol: "ARB" },
  { id: "optimism", name: "Optimism", symbol: "OP" },
  { id: "polygon", name: "Polygon", symbol: "POL" },
  { id: "base", name: "Base", symbol: "ETH" },
  { id: "avalanche", name: "Avalanche", symbol: "AVAX" },
  { id: "cosmos", name: "Cosmos", symbol: "ATOM" },
  { id: "sui", name: "Sui", symbol: "SUI" },
  { id: "aptos", name: "Aptos", symbol: "APT" },
  { id: "near", name: "NEAR", symbol: "NEAR" },
  { id: "polkadot", name: "Polkadot", symbol: "DOT" },
  { id: "litecoin", name: "Litecoin", symbol: "LTC" },
  { id: "dogecoin", name: "Dogecoin", symbol: "DOGE" },
  { id: "xrp", name: "XRP", symbol: "XRP" },
  { id: "cardano", name: "Cardano", symbol: "ADA" },
  { id: "stellar", name: "Stellar", symbol: "XLM" },
];

describe("P2-A E-1：自动识别 6 类输入", () => {
  it("0x 地址 / 0x 交易哈希", () => {
    expect(detectQuery20("0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045")).toEqual({ type: "address" });
    expect(detectQuery20(`0x${"ab".repeat(32)}`)).toEqual({ type: "tx" });
  });
  it("T 地址：普通 TRON 地址 / USDT 合约地址进代币详情", () => {
    expect(detectQuery20("T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb")).toEqual({ chain: "tron", type: "address" });
    expect(detectQuery20("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t")).toEqual({ chain: "tron", type: "token" });
  });
  it("Solana Base58：地址 / 交易签名", () => {
    expect(detectQuery20("4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM")).toEqual({
      chain: "solana",
      type: "address",
    });
    expect(detectQuery20("5".repeat(88))).toEqual({ chain: "solana", type: "tx" });
  });
  it("BTC 格式：legacy 1… / bech32 bc1q…", () => {
    expect(detectQuery20("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa")).toEqual({ chain: "btc", type: "address" });
    expect(detectQuery20("bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq")).toEqual({
      chain: "btc",
      type: "address",
    });
  });
  it("区块数字：短高度 / 长高度", () => {
    expect(detectQuery20("123456")).toEqual({ type: "block" });
    expect(detectQuery20("88312593")).toEqual({ type: "block" });
  });
  it("代币名：符号 USDT / 全名 Tether，均为代币类型、不猜链", () => {
    expect(detectQuery20("USDT")).toEqual({ type: "token" });
    expect(detectQuery20("Tether")).toEqual({ type: "token" });
    expect(detectQuery20("usdt")).toEqual({ type: "token" });
  });
  it("代币合约：ETH USDT 合约进 ETH 代币详情", () => {
    expect(detectQuery20("0xdAC17F958D2ee523a2206206994597C13D831ec7")).toEqual({
      chain: "eth",
      type: "token",
    });
    expect(knownTokenContract("0xdAC17F958D2ee523a2206206994597C13D831ec7")?.chain).toBe("eth");
    expect(resolveKnownToken("PEPE")).toBeNull();
  });
  it("识别不出返回 null，不跳错链", () => {
    expect(detectQuery20("hello world")).toBeNull();
    expect(detectQuery20("not-an-address")).toBeNull();
    expect(detectQuery20("")).toBeNull();
  });
});

describe("P2-A E-1：matchChainsForQuery 代币分支", () => {
  it("代币名 USDT 亮全部 7 条合约链", () => {
    expect(matchChainsForQuery("USDT", "token")).toEqual([
      "eth",
      "tron",
      "bsc",
      "arbitrum",
      "optimism",
      "polygon",
      "avalanche",
    ]);
  });
  it("代币合约按格式亮兼容链（P1 语义保留）；精确定链由 detectQuery20 做", () => {
    expect(matchChainsForQuery("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t", "token")).toEqual(["tron"]);
    expect(matchChainsForQuery("0xdAC17F958D2ee523a2206206994597C13D831ec7", "token")).toEqual([
      "eth",
      "bsc",
      "arbitrum",
      "optimism",
      "polygon",
      "base",
      "avalanche",
    ]);
    // 同一合约 detect 直接定链，不走候选链。
    expect(detectQuery20("0xdAC17F958D2ee523a2206206994597C13D831ec7")).toEqual({
      chain: "eth",
      type: "token",
    });
  });
  it("未知代币名返回 []（不编造链）", () => {
    expect(matchChainsForQuery("PEPE", "token")).toEqual([]);
  });
});

describe("P2-A E-2：建议分组 buildExplorerSuggestions", () => {
  it("TRON 地址：地址 (1)，一张完整地址卡片", () => {
    const g = buildExplorerSuggestions("T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb", "en", ALL_CHAINS);
    expect(g?.type).toBe("address");
    expect(g?.totalCount).toBe(1);
    expect(g?.suggestions).toHaveLength(1);
    expect(g?.suggestions[0].chain).toBe("tron");
    expect(g?.suggestions[0].chainName).toBe("TRON");
    expect(g?.suggestions[0].value).toBe("T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb");
    expect(g?.suggestions[0].href).toBe(
      "/en/explorer/result?q=T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb&chain=tron&type=address",
    );
  });
  it("0x40 地址：7 条 EVM 链各一张卡片（移动端先展示 4 条由组件截断）", () => {
    const g = buildExplorerSuggestions("0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", "en", ALL_CHAINS);
    expect(g?.type).toBe("address");
    expect(g?.totalCount).toBe(7);
    expect(g?.suggestions.map((s) => s.chain)).toEqual([
      "eth",
      "bsc",
      "arbitrum",
      "optimism",
      "polygon",
      "base",
      "avalanche",
    ]);
    expect(g?.suggestions[0].href).toContain("chain=eth&type=address");
  });
  it("代币名 USDT：7 条合约链卡片，链接带真实合约地址", () => {
    const g = buildExplorerSuggestions("USDT", "en", ALL_CHAINS);
    expect(g?.type).toBe("token");
    expect(g?.totalCount).toBe(7);
    const tron = g?.suggestions.find((s) => s.chain === "tron");
    expect(tron?.value).toBe("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t");
    expect(tron?.href).toContain("chain=tron&type=token");
    const eth = g?.suggestions.find((s) => s.chain === "eth");
    expect(eth?.value).toBe("0xdAC17F958D2ee523a2206206994597C13D831ec7");
  });
  it("区块高度：单卡片、不带链（进选链页，不猜链）", () => {
    const g = buildExplorerSuggestions("88312593", "en", ALL_CHAINS);
    expect(g?.type).toBe("block");
    expect(g?.totalCount).toBe(1);
    expect(g?.suggestions[0].chain).toBeNull();
    expect(g?.suggestions[0].href).toBe("/en/explorer/result?q=88312593&type=block");
  });
  it("64 位哈希：单卡片进选链页；Solana 签名直达 solana", () => {
    const hash = buildExplorerSuggestions("a".repeat(64), "en", ALL_CHAINS);
    expect(hash?.type).toBe("tx");
    expect(hash?.suggestions[0].chain).toBeNull();
    const sig = buildExplorerSuggestions("5".repeat(88), "en", ALL_CHAINS);
    expect(sig?.type).toBe("tx");
    expect(sig?.suggestions[0].chain).toBe("solana");
  });
  it("无法识别返回 null（调用方显示错误提示）", () => {
    expect(buildExplorerSuggestions("hello world", "en", ALL_CHAINS)).toBeNull();
    expect(buildExplorerSuggestions("", "en", ALL_CHAINS)).toBeNull();
    expect(buildExplorerSuggestions("   ", "en", ALL_CHAINS)).toBeNull();
  });
  it("只列已启用链：未启用的链不出现在建议里", () => {
    const tronOnly = [{ id: "tron", name: "TRON", symbol: "TRX" }] as ExplorerChainOption[];
    const g = buildExplorerSuggestions(
      "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
      "en",
      tronOnly,
    );
    expect(g?.type).toBe("address");
    expect(g?.totalCount).toBe(0);
    expect(g?.suggestions).toEqual([]);
    const usdt = buildExplorerSuggestions("USDT", "en", tronOnly);
    expect(usdt?.totalCount).toBe(1);
    expect(usdt?.suggestions[0].chain).toBe("tron");
  });
});

describe("P2-A E-2：查询归一化与结果链接", () => {
  it("千分位分隔符的区块高度去分隔符，其余输入不动", () => {
    expect(normalizeExplorerQuery("88,312,593")).toBe("88312593");
    expect(normalizeExplorerQuery("88 312 593")).toBe("88312593");
    expect(normalizeExplorerQuery(" 123456 ")).toBe("123456");
    expect(normalizeExplorerQuery("0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045")).toBe(
      "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
    );
    expect(normalizeExplorerQuery("hello world")).toBe("hello world");
  });
  it("千分位高度进建议分组", () => {
    const g = buildExplorerSuggestions("88,312,593", "en", ALL_CHAINS);
    expect(g?.type).toBe("block");
    expect(g?.suggestions[0].value).toBe("88312593");
  });
  it("buildResultHref：有链 / 无链 / 带类型", () => {
    expect(buildResultHref("zh-CN", { q: "abc", chain: "tron", type: "address" })).toBe(
      "/zh-CN/explorer/result?q=abc&chain=tron&type=address",
    );
    expect(buildResultHref("en", { q: "123", type: "block" })).toBe(
      "/en/explorer/result?q=123&type=block",
    );
    expect(buildResultHref("en", { q: "x" })).toBe("/en/explorer/result?q=x");
  });
});
