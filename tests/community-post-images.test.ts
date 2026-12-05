/**
 * 社区种子帖子配图映射回归测试（换色 C 队列 A，2026-12-03）。
 * 15 篇种子帖子各配一张与标题匹配的图，不复用、不 404。
 * 映射事实来源：生产 D1 community_posts（2026-12-03 16:xx 只读核实，
 * 15 行 published），新图文件在 public/community-posts/。
 * 配图数据本身在 D1（UPDATE 见
 * ~/workspace/data-files/community-post-images-20261203/update-images.sql），
 * 本测试只验映射目标文件存在且为合法 800x450 SVG。
 */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const POST_IMAGES: Array<{ id: string; title: string; image: string }> = [
  { id: "post_mwwhnh41znyfxbsr", title: "防骗公告：JB8.ai 绝不会以任何名义索要你的助记词", image: "/community-posts/anti-scam-shield.svg" },
  { id: "post_mwwhm0l1anmnv9u5", title: "新手必读：第一次买币之前，先搞懂这 5 件事", image: "/community-posts/beginner-first-steps.svg" },
  { id: "post_mwwhkkyptumrs2cv", title: "JB8.ai 趣社区发帖指南：先看这篇再发帖", image: "/community-posts/community-posting-guide.svg" },
  { id: "post_mwwhj4n3ojdocucn", title: "出两本 Web3 入门书：《精通比特币》《加密资产入门》，包邮", image: "/community-posts/books-for-sale.svg" },
  { id: "post_mwwhj2c1dcqinjqx", title: "闲置 USDT 小额兑换：长期收售，汇率按实时价", image: "/community-posts/usdt-exchange.svg" },
  { id: "post_mwwhizzidfqedqxm", title: "求购：想收一个二手的 Trezor，预算 500 以内", image: "/community-posts/hardware-wallet.svg" },
  { id: "post_mwwhhj0b6nk9oqe6", title: "出一套闲置硬件钱包（Ledger Nano S Plus，9 成新）", image: "/community-posts/ledger-for-sale.svg" },
  { id: "post_mwwhhgdt34b3wbhy", title: "冷钱包 + 多签：我给家里人做的资产保管方案", image: "/community-posts/cold-storage-multisig.svg" },
  { id: "post_mwwhg06txffmzk4b", title: "稳定币理财小结：年化 5% 的地方我都试了一遍", image: "/community-posts/stablecoin.svg" },
  { id: "post_mwwhfxiwl8p6obq1", title: "交易所新人礼包横评：哪家给的实在？", image: "/community-posts/welcome-bonus.svg" },
  { id: "post_mwwheh48edoxfnrk", title: "每月白嫖 Gas：这几个 Layer 2 的免费额度别浪费", image: "/community-posts/layer2-free-gas.svg" },
  { id: "post_mwwhefs7xfl2qp6z", title: "CEX 和 DEX 到底怎么选？一张图讲清", image: "/community-posts/dex-vs-cex.svg" },
  { id: "post_mwwhczkwc01owwiy", title: "空投不是天上掉馅饼：我踩过的 3 个坑", image: "/community-posts/airdrop-guide.svg" },
  { id: "post_mwwhcxlmwu737ty6", title: "以太坊 Gas 费太贵？这 4 个错峰技巧亲测有效", image: "/community-posts/gas-fees.svg" },
  { id: "post_mwwhc7m799fwfcw9", title: "新手第一课：助记词到底该怎么保管", image: "/community-posts/wallet-security.svg" },
];

const PUBLIC_DIR = join(process.cwd(), "public");

describe("community seed post images", () => {
  it("covers all 15 seed posts with distinct images", () => {
    expect(POST_IMAGES).toHaveLength(15);
    const images = POST_IMAGES.map((p) => p.image);
    expect(new Set(images).size).toBe(15);
    const ids = POST_IMAGES.map((p) => p.id);
    expect(new Set(ids).size).toBe(15);
  });

  it.each(POST_IMAGES)("$id uses an existing 800x450 SVG ($image)", ({ image }) => {
    const file = join(PUBLIC_DIR, image);
    expect(existsSync(file)).toBe(true);
    const content = readFileSync(file, "utf8");
    expect(content).toContain("<svg");
    expect(content).toContain('viewBox="0 0 800 450"');
    expect(content).toContain('width="800"');
    expect(content).toContain('height="450"');
  });
});
