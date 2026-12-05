/**
 * 太阳系面板顶栏加固测试（2026-12-05，lane solar-panel-topbar-harden）。
 * 背景：45px 修复后 live 浏览器在 1920 下测得 BTC 价格与按钮间隙仅 ~4–6px；
 * BTC 上 $100k（11 字符）即滑到按钮之下；链名亦截断为“Ethere… ETH”。
 * 根因：300px 面板下按钮（~116px）+ logo（36px）只给中间列留 ~90px，
 * 价格（11 字符 ~121px）与最长链名“BNB Smart Chain”（~113px）都装不下。
 * 加固：顶栏改纵向排布——返回按钮独占一行、身份行全宽、价格行全宽，
 * 价格与链名不再与按钮抢横向空间；价格本身永不截断。
 * 断言：源码结构（纵向顺序、价格行全宽、价格不截断、链名 title）+
 * 最坏情形数值口径（formatUsd / formatPct）+ 最长链名。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { buildSolarChains, formatPct, formatUsd } from "@/lib/solar-system";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

describe("顶栏加固（2026-12-05）：纵向排布，价格与链名永不撞按钮", () => {
  const src = read("components/home/solar-system/ChainDashboard.tsx");
  const lines = src.split("\n");
  const headerIdx = lines.findIndex((l) =>
    l.includes('<div className="border-b border-white/10 px-4 py-3">'),
  );
  const btnIdx = lines.findIndex((l) => l.includes("onClick={onBack}"));
  const identityIdx = lines.findIndex((l) => l.includes("mt-2.5 flex items-center"));
  const priceRowIdx = lines.findIndex((l) =>
    l.includes("flex flex-wrap items-baseline gap-x-2"),
  );

  it("顶栏容器为块级纵向容器，不是单行 flex（按钮不再与中间列同行）", () => {
    expect(headerIdx).toBeGreaterThanOrEqual(0);
    expect(lines[headerIdx]).not.toContain("flex items-center");
  });

  it("纵向顺序：返回按钮 → 身份行 → 价格行（按钮独占首行）", () => {
    expect(btnIdx).toBeGreaterThan(headerIdx);
    expect(identityIdx).toBeGreaterThan(btnIdx);
    expect(priceRowIdx).toBeGreaterThan(identityIdx);
  });

  it("价格行是顶栏容器的直接子级（全宽，不嵌在被按钮挤压的 flex-1 中间列里）", () => {
    expect(priceRowIdx).toBeGreaterThanOrEqual(0);
    // 直接子级与身份行同缩进（8 空格）；旧结构的价格行嵌在 flex-1 内（12 空格）。
    expect(lines[priceRowIdx].startsWith("        <div")).toBe(true);
    expect(lines[identityIdx].startsWith("        <div")).toBe(true);
  });

  it("价格 span 不截断（无 truncate）：价格必须完整可读，不许用省略号藏位数", () => {
    const anchor = lines.findIndex((l) => l.includes("formatUsd(data.priceUsd)"));
    expect(anchor).toBeGreaterThanOrEqual(0);
    for (let i = anchor; i >= 0; i--) {
      if (lines[i].includes("<span className=")) {
        expect(lines[i]).not.toContain("truncate");
        return;
      }
    }
    throw new Error("未找到价格 span");
  });

  it("涨跌幅 span 不换行不断裂（whitespace-nowrap + shrink-0），整段可见", () => {
    const anchor = lines.findIndex((l) => l.includes("formatPct(change)"));
    expect(anchor).toBeGreaterThanOrEqual(0);
    for (let i = anchor; i >= 0; i--) {
      if (lines[i].includes("<span className=")) {
        expect(lines[i]).toContain("whitespace-nowrap");
        expect(lines[i]).toContain("shrink-0");
        return;
      }
    }
    throw new Error("未找到涨跌幅 span");
  });

  it("链名 span 带 title={chain.name}（悬停见全名；全宽身份行下现行链名均不触发截断）", () => {
    const anchor = lines.findIndex((l) => l.includes("{chain.name}</span>"));
    expect(anchor).toBeGreaterThanOrEqual(0);
    expect(lines[anchor]).toContain("title={chain.name}");
  });
});

describe("顶栏加固：最坏情形数值口径（价格与涨跌幅的最长字符串）", () => {
  it("formatUsd：$100k 带小数 10 字符、$999,999.99 为 11 字符上限", () => {
    expect(formatUsd(44748.44)).toBe("$44,748.44");
    expect(formatUsd(100000.5)).toBe("$100,000.5");
    expect(formatUsd(999999.99)).toBe("$999,999.99");
    expect(formatUsd(999999.99).length).toBe(11);
  });

  it("formatPct：三位数涨跌幅 8 字符（+100.00% / -99.99%）", () => {
    expect(formatPct(100)).toBe("+100.00%");
    expect(formatPct(-99.99)).toBe("-99.99%");
  });
});

describe("顶栏加固：最长链名（身份行全宽 220px 须装下全名 + ticker）", () => {
  it("21 链最长链名为“BNB Smart Chain”（15 字符）；若未来新增更长链名，本断言失败即须复核身份行", () => {
    const chains = buildSolarChains();
    expect(chains.length).toBe(21);
    const longest = chains.reduce((a, c) => (c.name.length > a.name.length ? c : a));
    expect(longest.name).toBe("BNB Smart Chain");
    expect(longest.name.length).toBe(15);
    for (const c of chains) {
      expect(c.name.length, `${c.id} 链名`).toBeLessThanOrEqual(15);
    }
  });
});
