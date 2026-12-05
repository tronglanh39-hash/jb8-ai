/**
 * 币图标源定向测试（2026-12-02 TON 404 修复 lane）：
 * spothq/cryptocurrency-icons 库内无 ton / pol / sui / apt / near
 * （jsdelivr flat 清单 + curl 逐个 404），这 5 个符号必须走本地
 * /coin-icons/；其余 13 个 21 链原生币符号仍走 jsdelivr。
 */
import { describe, expect, it } from "vitest";
import { coinIconUrl } from "@/components/explorer/CoinIcon";

const CDN =
  "https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/128/color/";

describe("coinIconUrl", () => {
  it("spothq 缺失的 5 个符号走本地文件（大小写不敏感）", () => {
    expect(coinIconUrl("TON")).toBe("/coin-icons/ton.png");
    expect(coinIconUrl("pol")).toBe("/coin-icons/pol.png");
    expect(coinIconUrl("SUI")).toBe("/coin-icons/sui.png");
    expect(coinIconUrl("apt")).toBe("/coin-icons/apt.png");
    expect(coinIconUrl("NEAR")).toBe("/coin-icons/near.png");
  });

  it("其余 13 个 21 链原生币符号仍走 jsdelivr spothq", () => {
    for (const s of [
      "BTC",
      "ETH",
      "TRX",
      "BNB",
      "SOL",
      "AVAX",
      "ATOM",
      "DOT",
      "LTC",
      "DOGE",
      "XRP",
      "ADA",
      "XLM",
    ]) {
      expect(coinIconUrl(s)).toBe(`${CDN}${s.toLowerCase()}.png`);
    }
  });
});
