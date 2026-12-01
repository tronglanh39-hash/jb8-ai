import { test, expect } from "playwright/test";

const GENESIS = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";
const BTC_URL = `/api/blockchain?chain=btc&query=${GENESIS}&type=address`;

/**
 * BTC 浏览器查询：创世地址余额。
 * Blockstream 口径约 57.72 BTC（不含创世 coinbase），Blockchair /
 * blockchain.info 口径约 107.73 BTC（含创世 coinbase），两者都接受。
 * 环境限制：本沙箱 workerd 出站 fetch 无法直连外网（认证 MITM 代理，
 * 仅 curl/Node 走代理环境变量），本地预览里上游一律 502；
 * 此时本用例 skip，并在报告里用直连上游的实测余额另行核实。
 */
test.describe("BTC 浏览器查询", () => {
  test("创世地址余额约 57.72 或约 107.73 BTC", async ({ request }) => {
    const res = await request.get(BTC_URL);
    const body = await res.json();
    if (!body.ok) {
      test.skip(
        body?.error?.code === "UPSTREAM_ERROR",
        `上游不可达（本地沙箱 workerd 出站受限）：${body?.error?.message ?? res.status()}`,
      );
      expect(body.ok).toBe(true); // 非上游原因的失败不 skip，直接失败
    }
    expect(res.status()).toBe(200);
    // 地址数据形态：lib/chains/utxo.ts BtcAddressData.balanceSats（聪）。
    const data = body.data as { balanceSats?: number };
    expect(typeof data.balanceSats).toBe("number");
    const balance = (data.balanceSats as number) / 1e8;
    const close = (v: number, target: number) => Math.abs(v - target) < 1;
    expect(
      close(balance as number, 57.72) || close(balance as number, 107.73),
      `余额 ${balance} BTC 不在 57.72 / 107.73 附近`,
    ).toBe(true);
  });

  test("结果页渲染不崩（上游失败时显示错误态而非白屏）", async ({ page }) => {
    const res = await page.goto(`/zh-CN/explorer/result?q=${GENESIS}&chain=btc&type=address`, {
      waitUntil: "domcontentloaded",
    });
    expect(res?.status()).toBe(200);
    await expect(page.locator("body")).toContainText(/Bitcoin|BTC|查询失败|上游|失败/);
  });
});
