/**
 * 区块链浏览器搜索框自动识别（需求 8 点）定向测试。
 * 全部 hermetic：上游 fetch 以 vi.stubGlobal 模拟，不访问真实网络。
 * 校验向量来源：SHA-256 / Keccak-256 标准向量、EIP-55 规范向量、
 * BIP-173 有效地址、CHAIN_METAS 示例地址。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import {
  addressHasActivity,
  getCachedProbe,
  ipProbeAllowed,
  probeAddressOnChain,
  probeChains,
  resetProbeCache,
  resetProbeRateLimits,
} from "@/lib/chains/probe";
import type { EndpointSet } from "@/lib/chains/config";
import type { AddressInfo20 } from "@/lib/chains/types";
import {
  bech32Decode,
  cleanExplorerInput,
  checksumValidForChain,
  keccak256Hex,
  sha256,
  validCandidateChains,
  validateBase58Check,
  validateEvmAddress,
} from "@/lib/chains/validate";

afterEach(() => {
  vi.unstubAllGlobals();
  resetProbeCache();
  resetProbeRateLimits();
});

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

describe("SHA-256 / Keccak-256（纯 TS 实现）", () => {
  it("SHA-256 标准向量", () => {
    expect(hex(sha256(new TextEncoder().encode("")))).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(hex(sha256(new TextEncoder().encode("abc")))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
  it("Keccak-256 标准向量", () => {
    expect(keccak256Hex(new TextEncoder().encode(""))).toBe(
      "c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470",
    );
    expect(keccak256Hex(new TextEncoder().encode("abc"))).toBe(
      "4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45",
    );
  });
});

describe("EIP-55（0x40 地址）", () => {
  it("规范校验和地址通过", () => {
    for (const a of [
      "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed",
      "0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359",
      "0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB",
      "0xD1220A0cf47c7B9Be7A2E6BA89F429762e7b9aDb",
      "0xdAC17F958D2ee523a2206206994597C13D831ec7", // USDT 合约
    ]) {
      expect(validateEvmAddress(a)).toEqual({ valid: true, checksumVerified: true });
    }
  });
  it("全小写/全大写视为格式有效（未校验大小写）", () => {
    expect(validateEvmAddress("0xd8da6bf26964af9d7eed9e03e53415d37aa96045")).toEqual({
      valid: true,
      checksumVerified: false,
    });
  });
  it("改一位十六进制数字 → 校验和失效", () => {
    // 末位 d→e、首位 5→6：新地址的校验和大小写分布几乎必然与原大小写不符。
    expect(validateEvmAddress("0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAee").valid).toBe(false);
    expect(validateEvmAddress("0x6aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed").valid).toBe(false);
  });
  it("长度/字符不对 → 无效", () => {
    expect(validateEvmAddress("0xd8da6bf26964af9d7eed9e03e53415d37aa96").valid).toBe(false);
    expect(validateEvmAddress("0xd8da6bf26964af9d7eed9e03e53415d37aa9604g").valid).toBe(false);
  });
});

describe("base58check", () => {
  it("BTC 创世地址通过（版本 0x00）", () => {
    const r = validateBase58Check("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa");
    expect(r.valid).toBe(true);
    expect(r.version).toBe(0x00);
  });
  it("TRON 地址通过（版本 0x41）", () => {
    const r = validateBase58Check("T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb");
    expect(r.valid).toBe(true);
    expect(r.version).toBe(0x41);
  });
  it("DOGE 地址通过（版本 0x1e）", () => {
    const r = validateBase58Check("DQyfNhuqN9mseL9YmgW8Sh7GNDjUn6oC1R");
    expect(r.valid).toBe(true);
    expect(r.version).toBe(0x1e);
  });
  it("改一位字符 → 校验和失败", () => {
    expect(validateBase58Check("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNb").valid).toBe(false);
    expect(validateBase58Check("T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwc").valid).toBe(false);
  });
});

describe("bech32 / bech32m", () => {
  it("BIP-173 有效地址解码", () => {
    const d = bech32Decode("bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh");
    expect(d?.hrp).toBe("bc");
    expect(d?.variant).toBe("bech32");
    const d2 = bech32Decode("BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4");
    expect(d2?.hrp).toBe("bc");
  });
  it("Cosmos 示例地址解码", () => {
    const d = bech32Decode("cosmos1hsk6jryyqjfhp5dhc55tc9jtckygx0eph6dd02");
    expect(d?.hrp).toBe("cosmos");
    expect(d?.variant).toBe("bech32");
  });
  it("改一位字符 / 大小写混合 → 解码失败", () => {
    expect(bech32Decode("bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wli")).toBeNull();
    expect(bech32Decode("bc1Qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh")).toBeNull();
  });
});

describe("输入清洗", () => {
  it("去掉全部空格、换行、制表符", () => {
    expect(cleanExplorerInput("  0xd8da6bf2\n6964af9d7eed9e03e53415d37aa96045\t")).toBe(
      "0xd8da6bf26964af9d7eed9e03e53415d37aa96045",
    );
    expect(cleanExplorerInput("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa\n")).toBe(
      "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa",
    );
  });
});

describe("候选链收窄（格式 + 校验和）", () => {
  const enabled = [
    "btc", "eth", "tron", "bsc", "solana", "ton", "arbitrum", "optimism",
    "polygon", "base", "avalanche", "cosmos", "sui", "aptos", "near",
    "polkadot", "litecoin", "dogecoin", "xrp", "cardano", "stellar",
  ] as const;
  it("0x40 小写地址 → 7 条 EVM 链", () => {
    expect(
      validCandidateChains("0xd8da6bf26964af9d7eed9e03e53415d37aa96045", "address", [...enabled]),
    ).toEqual(["eth", "bsc", "arbitrum", "optimism", "polygon", "base", "avalanche"]);
  });
  it("EIP-55 校验和错 → 无候选链", () => {
    expect(
      validCandidateChains("0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAED", "address", [...enabled]),
    ).toEqual([]);
  });
  it("BTC 创世地址 → 仅 BTC；TRON 地址 → 仅 TRON", () => {
    expect(validCandidateChains("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa", "address", [...enabled])).toEqual(["btc"]);
    expect(validCandidateChains("T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb", "address", [...enabled])).toEqual(["tron"]);
  });
  it("base58check 错一位的 BTC 形态 → 无候选链（不误判为 Solana）", () => {
    expect(validCandidateChains("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNb", "address", [...enabled])).toEqual([]);
  });
  it("纯数字区块高度 → 全部链（不探测，由上次所选链兜底）", () => {
    expect(validCandidateChains("88312593", "block", [...enabled])).toHaveLength(21);
  });
  it("按链校验：XRP / Cosmos / Cardano 各自通过", () => {
    expect(checksumValidForChain("r9cZA1mLK5R5Am25ArfXFmqgNwjZgnfk59", "xrp")).toBe(true);
    expect(checksumValidForChain("cosmos1hsk6jryyqjfhp5dhc55tc9jtckygx0eph6dd02", "cosmos")).toBe(true);
    expect(
      checksumValidForChain(
        "addr1q92vx998ze8f33r40xe09x2g9ryrjkx0xff80dr5tdjk7qjlcm6syyknm87ntldaxg2nqvvdp6fry4g9y4phkeue0nmsegchle",
        "cardano",
      ),
    ).toBe(true);
  });
});

describe("地址有数据判定", () => {
  const base = {
    chain: "eth",
    address: "0x0",
    balance: "0",
    balanceRaw: "0",
    symbol: "ETH",
    txCount: null,
    txs: [],
    tokens: [],
    totalValueUsd: null,
    priceUsd: null,
    priceSource: null,
    txHasMore: false,
    source: "test",
    fetchedAt: new Date().toISOString(),
  } as AddressInfo20;
  it("余额 0、无交易、无代币 → 无数据", () => {
    expect(addressHasActivity(base)).toBe(false);
  });
  it("余额非零 / 有交易 / 有代币 → 有数据", () => {
    expect(addressHasActivity({ ...base, balanceRaw: "100" })).toBe(true);
    expect(addressHasActivity({ ...base, txCount: 3 })).toBe(true);
    expect(addressHasActivity({ ...base, txs: [{ hash: "0x1" } as never] })).toBe(true);
  });
});

describe("探测缓存与限流", () => {
  it("同一输入 45 秒内命中缓存", async () => {
    // EVM 探测：余额 0、nonce 0 → not_found；第二次调用不再发请求。
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        calls += 1;
        const body = JSON.parse(String(init?.body ?? "{}")) as { method?: string };
        const result = body.method === "eth_getBalance" ? "0x0" : "0x0";
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: "jb8-probe", result }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );
    const q = "0xd8da6bf26964af9d7eed9e03e53415d37aa96045";
    const first = await probeChains(q, "address", ["eth"]);
    expect(first.cached).toBe(false);
    expect(first.found).toEqual([]);
    const cached = getCachedProbe(q, "address");
    expect(cached).not.toBeNull();
    expect(cached?.cached).toBe(true);
    const second = await probeChains(q, "address", ["eth"]);
    expect(second.cached).toBe(true);
    expect(calls).toBe(2); // 只第一次发了 balance + nonce 两次请求
  });
  it("每 IP 每分钟 30 次上限", () => {
    const ip = "203.0.113.9";
    for (let i = 0; i < 30; i++) expect(ipProbeAllowed(ip)).toBe(true);
    expect(ipProbeAllowed(ip)).toBe(false);
    expect(ipProbeAllowed("198.51.100.1")).toBe(true);
  });
});

describe("单链探测（EVM 轻量）", () => {
  const evmConfig: EndpointSet = {
    urls: ["https://ethereum.publicnode.com"],
    timeoutMs: 8000,
    cacheTtlS: 30,
    status: "active",
    configSource: "default",
    dataSource: "Ethereum public RPC",
    rateLimitPerMin: 60,
  };
  const q = "0xd8da6bf26964af9d7eed9e03e53415d37aa96045";

  function mockEvm(balance: string, nonce: string): void {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as { method?: string };
        const result = body.method === "eth_getBalance" ? balance : nonce;
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: "jb8-probe", result }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }),
    );
  }

  it("余额非零 → found；余额与 nonce 均为零 → not_found", async () => {
    mockEvm("0x1", "0x0");
    expect((await probeAddressOnChain("eth", q, evmConfig)).status).toBe("found");
    mockEvm("0x0", "0x5");
    expect((await probeAddressOnChain("eth", q, evmConfig)).status).toBe("found");
    mockEvm("0x0", "0x0");
    expect((await probeAddressOnChain("eth", q, evmConfig)).status).toBe("not_found");
  });

  it("某链超时记 timeout（不抛错、不影响其他链）", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Promise<Response>(() => {})));
    const r = await probeAddressOnChain("eth", q, evmConfig);
    expect(r.status).toBe("timeout");
    expect(r.latencyMs).toBeGreaterThanOrEqual(3000);
    expect(r.latencyMs).toBeLessThan(5000);
  }, 10000);
});
