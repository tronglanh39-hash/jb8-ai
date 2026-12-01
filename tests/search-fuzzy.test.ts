/**
 * A 组 B6：Web3 模糊搜索回归测试。
 * 覆盖精确 / 前缀 / 子串 / 大小写 / 多词 / 别名 / 分隔符 / 容错 /
 * 子序列 / 分类词 / 空查询 / 无结果 / 排序（精确与前缀优先）。
 */
import { describe, expect, it } from "vitest";
import {
  compactSearchText,
  editDistance,
  filterPlatforms,
  normalizeSearchText,
  searchPlatforms,
  type SearchablePlatform,
} from "@/lib/search";

const FIXTURES: SearchablePlatform[] = [
  { slug: "binance", name: "Binance", category: "cex", tagline: "Global crypto exchange", description: "One of the largest crypto trading platforms in the world, offering spot and derivatives trading." },
  { slug: "okx", name: "OKX", category: "cex", tagline: "Crypto exchange and Web3 wallet", description: "A crypto platform offering spot and derivatives trading plus Web3 wallet services." },
  { slug: "gate-io", name: "Gate.io", category: "cex", tagline: "Crypto exchange", description: "A crypto exchange offering spot, futures and wealth-management services." },
  { slug: "1inch", name: "1inch", category: "dex", tagline: "DEX aggregator", description: "A decentralized exchange aggregator that pools liquidity across DEXs to help users find better swap routes." },
  { slug: "uniswap", name: "Uniswap", category: "dex", tagline: "AMM DEX", description: "One of the most iconic AMM DEXs, supporting token swaps and liquidity provision across multiple chains." },
  { slug: "pancakeswap", name: "Pancake", category: "dex", tagline: "AMM DEX on BNB Chain", description: "An automated market maker DEX that started on BNB Chain, offering swaps and liquidity services." },
  { slug: "hyperliquid", name: "Hyperliquid", category: "dex", tagline: "On-chain perpetuals", description: "A decentralized exchange focused on on-chain perpetuals trading, running on its own Layer 1 chain." },
  { slug: "aster", name: "Aster", category: "dex", tagline: "Decentralized perpetuals", description: "A decentralized perpetuals exchange offering spot and perpetuals trading across multiple chains." },
  { slug: "metamask", name: "MetaMask", category: "dex", tagline: "Self-custody wallet", description: "A widely used self-custody crypto wallet offering a Web3 gateway via browser extension and mobile app." },
  { slug: "stake", name: "Stake", category: "casino", tagline: "Crypto entertainment", description: "A well-known crypto entertainment platform offering a variety of games and sports betting." },
];

const CATEGORY_LABEL: Record<string, string> = {
  cex: "Crypto CEX",
  dex: "Chain DEX",
  casino: "Crypto Casino",
};

const opts = {
  categoryLabel: (p: SearchablePlatform) => CATEGORY_LABEL[p.category] ?? p.category,
};

const slugs = (q: string) => filterPlatforms(FIXTURES, q, opts).map((p) => p.slug);

describe("归一化", () => {
  it("小写、去重音、分隔符统一", () => {
    expect(normalizeSearchText("  Gate.IO ")).toBe("gate io");
    expect(normalizeSearchText("CAFÉ")).toBe("cafe");
    expect(compactSearchText("Gate.io")).toBe("gateio");
  });

  it("编辑距离上限提前返回", () => {
    expect(editDistance("binace", "binance", 2)).toBe(1);
    expect(editDistance("okx", "binance", 2)).toBeGreaterThan(2);
  });
});

describe("精确 / 前缀 / 子串 / 大小写", () => {
  it("精确命中排第一", () => {
    expect(slugs("binance")[0]).toBe("binance");
    expect(slugs("BINANCE")[0]).toBe("binance");
    expect(slugs("Binance")[0]).toBe("binance");
  });

  it("前缀命中优先于子串命中", () => {
    // "bin" 是 Binance 的前缀；"nance" 只是子串，两者都命中但前缀分更高。
    const ranked = searchPlatforms(FIXTURES, "bin", opts);
    expect(ranked[0].platform.slug).toBe("binance");
    const sub = searchPlatforms(FIXTURES, "nance", opts);
    expect(sub[0].platform.slug).toBe("binance");
    expect(ranked[0].score).toBeGreaterThan(sub[0].score);
  });

  it("短前缀命中名称", () => {
    expect(slugs("ok")[0]).toBe("okx");
    expect(slugs("uni")[0]).toBe("uniswap");
  });

  it("子串命中描述", () => {
    expect(slugs("wallet")).toContain("metamask");
    expect(slugs("wallet")).toContain("okx");
  });
});

describe("别名 / 分隔符 / 多词", () => {
  it("旧名与简称是别名", () => {
    expect(slugs("okex")).toEqual(["okx"]);
    expect(slugs("cake")).toEqual(["pancakeswap"]);
  });

  it("分隔符差异不影响匹配", () => {
    expect(slugs("gate io")).toEqual(["gate-io"]);
    expect(slugs("gateio")).toEqual(["gate-io"]);
    expect(slugs("1 inch")).toEqual(["1inch"]);
  });

  it("多词查询要求每个词都命中（AND）", () => {
    // "crypto casino"：crypto 命中描述/分类、casino 命中分类。
    expect(slugs("crypto casino")).toEqual(["stake"]);
    // "binance wallet"：没有平台同时命中两个词。
    expect(slugs("binance wallet")).toEqual([]);
  });

  it("分类词命中该分类全部平台", () => {
    expect(slugs("casino")).toEqual(["stake"]);
    expect(slugs("perp")).toEqual(["aster", "hyperliquid"]);
  });
});

describe("容错与子序列", () => {
  it("一两个字母打错仍能命中", () => {
    expect(slugs("binace")[0]).toBe("binance");
    expect(slugs("uniswa")[0]).toBe("uniswap");
  });

  it("子序列少打字母能命中", () => {
    expect(slugs("bnc")).toContain("binance");
    expect(slugs("pancakswp")).toContain("pancakeswap");
  });

  it("无结果与空查询返回空数组", () => {
    expect(slugs("xyzqqq")).toEqual([]);
    expect(slugs("")).toEqual([]);
    expect(slugs("   ")).toEqual([]);
  });
});

describe("排序", () => {
  it("精确命中分数高于前缀，前缀高于子串", () => {
    const exact = searchPlatforms(FIXTURES, "okx", opts)[0].score;
    const prefix = searchPlatforms(FIXTURES, "ok", opts)[0].score;
    expect(exact).toBeGreaterThan(prefix);
  });

  it("同分按名称升序，名称命中优先于描述命中", () => {
    // "swap"：Uniswap 是名称命中，Pancake 是 slug 子串命中（slug "pancakeswap" 含 "swap"），1inch 只是描述命中，
    // 故前两者在前、同分按名称升序，1inch 在后。
    expect(slugs("swap")).toEqual(["pancakeswap", "uniswap", "1inch"]);
  });
});
