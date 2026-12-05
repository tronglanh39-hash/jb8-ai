/**
 * B6 getSolarChainMarket 分支单测（2026-12-05，lane solar-panel-topbar-b6）。
 * lib/market 全 mock，不访问真实网络。路由模块只在 beforeAll 导入一次
 * （它拉起 lib/chains 适配器图谱，首 import 约数秒；逐用例 resetModules
 * 会反复重 import 并在机器繁忙时超时，改用 clearAllMocks 清调用历史）。
 * 断言：清单内走统一快照投影、清单外回退单币调用、统一快照为空时返回
 * null 且不另取单币、投影价为 null 时不回退（与首页同口径）。
 */
import { describe, expect, it, vi, beforeAll, beforeEach } from "vitest";

vi.mock("@/lib/market", () => ({
  getUnifiedMarketSnapshot: vi.fn(),
  projectMarketSnapshot: vi.fn(),
  isUnifiedSubset: vi.fn(),
  getMarketSnapshotForCoins: vi.fn(),
}));

const fakeCoin = {
  id: "ethereum",
  symbol: "ETH",
  name: "Ethereum",
  price: 1568.91,
  change24h: 4.99,
  volume24h: 123456789,
  volumeScope: "market",
  marketCap: 188000000000,
  circulatingSupply: 120000000,
  sparkline: [1500, 1550, 1568],
};

const fakeUnified = {
  items: [fakeCoin],
  source: "coingecko",
  updatedAt: "2026-12-05T03:00:00.000Z",
  refreshSeconds: 30,
};

describe("getSolarChainMarket 分支", () => {
  let market: typeof import("@/lib/market");
  let route: typeof import("@/app/api/solar-system/route");

  beforeAll(async () => {
    market = await import("@/lib/market");
    route = await import("@/app/api/solar-system/route");
  }, 30000);

  beforeEach(() => {
    // mock 模块实例跨用例复用：不清调用历史，上个用例的调用会漏进下个
    // 用例的 not.toHaveBeenCalled 断言；实现由各用例自行重设。
    vi.clearAllMocks();
  });

  it("清单内币种：走统一快照投影，不调单币", async () => {
    vi.mocked(market.isUnifiedSubset).mockReturnValue(true);
    vi.mocked(market.getUnifiedMarketSnapshot).mockResolvedValue(fakeUnified as never);
    vi.mocked(market.projectMarketSnapshot).mockReturnValue({
      ...fakeUnified,
      items: [fakeCoin],
    } as never);
    const out = await route.getSolarChainMarket("ethereum", "ETH", "Ethereum");
    expect(out).toEqual(fakeCoin);
    expect(market.getUnifiedMarketSnapshot).toHaveBeenCalledTimes(1);
    expect(market.projectMarketSnapshot).toHaveBeenCalledWith(fakeUnified, [
      { id: "ethereum", symbol: "ETH", name: "Ethereum" },
    ]);
    expect(market.getMarketSnapshotForCoins).not.toHaveBeenCalled();
  });

  it("清单外币种：回退单币调用，不调统一快照", async () => {
    vi.mocked(market.isUnifiedSubset).mockReturnValue(false);
    vi.mocked(market.getMarketSnapshotForCoins).mockResolvedValue({
      ...fakeUnified,
      items: [{ ...fakeCoin, id: "no-such-coin" }],
    } as never);
    const out = await route.getSolarChainMarket("no-such-coin", "NSC", "No Such");
    expect(out?.id).toBe("no-such-coin");
    expect(market.getUnifiedMarketSnapshot).not.toHaveBeenCalled();
    expect(market.getMarketSnapshotForCoins).toHaveBeenCalledWith([
      { id: "no-such-coin", symbol: "NSC", name: "No Such" },
    ]);
  });

  it("统一快照为空（超时/失败）：返回 null，不另取单币", async () => {
    vi.mocked(market.isUnifiedSubset).mockReturnValue(true);
    vi.mocked(market.getUnifiedMarketSnapshot).mockResolvedValue(null as never);
    const out = await route.getSolarChainMarket("ethereum", "ETH", "Ethereum");
    expect(out).toBeNull();
    expect(market.getMarketSnapshotForCoins).not.toHaveBeenCalled();
  });

  it("投影价为 null（坏相位）：返回空条目，不回退单币（与首页同口径）", async () => {
    vi.mocked(market.isUnifiedSubset).mockReturnValue(true);
    vi.mocked(market.getUnifiedMarketSnapshot).mockResolvedValue(fakeUnified as never);
    vi.mocked(market.projectMarketSnapshot).mockReturnValue({
      ...fakeUnified,
      items: [{ ...fakeCoin, price: null }],
    } as never);
    const out = await route.getSolarChainMarket("ethereum", "ETH", "Ethereum");
    expect(out?.price).toBeNull();
    expect(market.getMarketSnapshotForCoins).not.toHaveBeenCalled();
  });
});
