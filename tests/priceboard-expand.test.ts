/**
 * “View more coins” 死控件修复测试（2026-12-04，gap-scan 14:22 生产实测）。
 *
 * 根因：PriceBoard 的展开按钮点击后立即 setExpanded 翻文案，而
 * /api/market?all=1 取数失败（冷启动 1102/超时）时 coins 保持 6 条，
 * 文案已变 “Show less”——点了没反应的死控件。
 * 修法：展开先取数，只有真拿到比收起态更多的币种才翻文案；失败保持
 * 收起（failed 标注 + 重试），展开清单无新增时提示无更多币种。
 * 另覆 isCjkLocale：社区页 “Current language（English）” 全角括号修复，
 * 括号样式按页面语言走（CJK 全角、其余半角）。
 *
 * 注意：vitest 环境为 node、无 jsdom，点按交互无法跑 DOM；此处覆盖
 * 可单测的判定纯函数 + 首屏静态渲染（按钮文案/aria-expanded/6 张卡），
 * 展开前后的币种数变化以本地 preview 实拍核对（见 lane 检查点）。
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PriceBoard, { resolveExpandResult, type MarketInitialData } from "@/components/PriceBoard";
import { isCjkLocale } from "@/lib/i18n";

function coin(id: string, symbol: string, name: string) {
  return { id, symbol, name, price: 100, change24h: 1.5, volume24h: 1000000, sparkline: [1, 2, 3] };
}

const SIX: MarketInitialData = {
  items: [
    coin("bitcoin", "BTC", "Bitcoin"),
    coin("ethereum", "ETH", "Ethereum"),
    coin("solana", "SOL", "Solana"),
    coin("tron", "TRX", "TRON"),
    coin("binancecoin", "BNB", "BNB"),
    coin("the-open-network", "TON", "Toncoin"),
  ],
  source: "coingecko",
  updatedAt: "2026-12-04T06:00:00.000Z",
};

describe("resolveExpandResult：只有真拿到更多币种才展开", () => {
  it("取数失败（-1）→ 保持收起，不翻文案", () => {
    expect(resolveExpandResult(-1, 6)).toBe("stay-collapsed");
  });

  it("拿到 20 条 > 收起 6 条 → 展开", () => {
    expect(resolveExpandResult(20, 6)).toBe("expand");
  });

  it("展开清单与收起一样多（6 条）→ 不展开，提示无更多币种", () => {
    expect(resolveExpandResult(6, 6)).toBe("no-more");
  });

  it("展开清单比收起少 → 不展开，提示无更多币种", () => {
    expect(resolveExpandResult(3, 6)).toBe("no-more");
  });

  it("收起态为空快照时拿到币种 → 展开", () => {
    expect(resolveExpandResult(6, 0)).toBe("expand");
  });
});

describe("isCjkLocale：括号样式按页面语言走", () => {
  it("zh-CN / zh-TW / ja / ko 用全角括号", () => {
    for (const locale of ["zh-CN", "zh-TW", "ja", "ko"]) {
      expect(isCjkLocale(locale)).toBe(true);
    }
  });

  it("en / es / fr / ar / ru / th 用半角括号", () => {
    for (const locale of ["en", "es", "fr", "ar", "ru", "th"]) {
      expect(isCjkLocale(locale)).toBe(false);
    }
  });
});

describe("PriceBoard 首屏静态渲染：收起态按钮不预翻文案", () => {
  it("6 条快照渲染 6 张卡，按钮为 View more coins 且 aria-expanded=false", () => {
    const html = renderToStaticMarkup(
      createElement(PriceBoard, { dict: {}, initialData: SIX, locale: "en" }),
    );
    expect(html).toContain("View more coins");
    expect(html).not.toContain("Show less");
    expect(html).toContain('aria-expanded="false"');
    for (const symbol of ["BTC", "ETH", "SOL", "TRX", "BNB", "TON"]) {
      expect(html).toContain(symbol);
    }
  });
});
