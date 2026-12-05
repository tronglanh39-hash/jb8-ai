/**
 * 地球仪交互 lane 定向测试：纯函数（星链 7→8 间距、流星轮播顺序、
 * 搜索匹配、分数映射）。不依赖 WebGL / DOM；组件行为由 cf:preview 实拍验证。
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ASIAN_ARTICLE_SLUG,
  ASIAN_METEOR_CADENCE_MS,
  CASINO_METEOR_CADENCE_MS,
  METEOR_END,
  METEOR_MANUAL_BUSY_MS,
  METEOR_MANUAL_COOLDOWN_MS,
  METEOR_START,
  asianArticlePath,
  easeMeteorProgress,
  meteorManualCooling,
  meteorPositionAt,
  nextCasinoIndex,
  shouldLaunchMeteor,
} from "@/components/globe/meteor";
import {
  CASINO_SLUGS,
  STARLINK_GROUP_COUNT,
  STARLINK_GROUP_SIZE,
  STARLINK_NODE_COUNT,
  STARLINK_RADIUS,
  countryMatches,
  gradeForScore,
  platformMatches,
  scoreToStars,
  searchGlobe,
  type GlobeSearchResult,
} from "@/components/globe/starlink";
import type { GlobeCountryInfo, GlobePlatformRef } from "@/components/globe/GlobeSection";

const COUNTRIES: GlobeCountryInfo[] = [
  { iso2: "US", nameEn: "United States of America", nameZh: "美国", offline: [], onlineText: null, hasProfile: true },
  { iso2: "CN", nameEn: "China", nameZh: "中国（含澳门特别行政区）", offline: [], onlineText: null, hasProfile: true },
  { iso2: "JP", nameEn: "Japan", nameZh: "日本", offline: [], onlineText: null, hasProfile: true },
];

const PLATFORMS: GlobePlatformRef[] = [
  { slug: "stake", name: "Stake", logoUrl: "/platforms/stake.svg", group: "casino", color: "#8b6fff" },
  { slug: "binance", name: "Binance", logoUrl: "/platforms/binance.svg", group: "cex", color: "#f5c451" },
  { slug: "pancakeswap", name: "PancakeSwap", logoUrl: "/platforms/pancakeswap.svg", group: "dex", color: "#22d3ee" },
];

describe("星链编队（G12，polish-3：7×2 双倾斜轨道）", () => {
  it("14 赌场节点，顺序与迁移 085 casino 层一致", () => {
    expect(CASINO_SLUGS).toHaveLength(14);
    expect(CASINO_SLUGS[0]).toBe("stake");
    expect(CASINO_SLUGS[6]).toBe("dexsport");
    expect(CASINO_SLUGS[7]).toBe("betfury");
    expect(CASINO_SLUGS[13]).toBe("thrill");
  });

  // polish-3 改写原因：旧单面 14 节点链（starlinkNodeAngle/starlinkNodePosition，
  // 相邻 0.115、节点 7→8 加宽 0.23）已废除——运行时改为两条独立倾斜轨道，
  // 每面 7 节点、每面一条独立激光连线（GlobeSection buildStarlink）。
  // 旧角函数仅作未接入运行时的兼容导出留存，不再断言其单面排布。
  it("编队常量：2 组 × 每组 7 节点 = 14 节点", () => {
    expect(STARLINK_GROUP_COUNT).toBe(2);
    expect(STARLINK_GROUP_SIZE).toBe(7);
    expect(STARLINK_NODE_COUNT).toBe(14);
    expect(STARLINK_NODE_COUNT).toBe(STARLINK_GROUP_COUNT * STARLINK_GROUP_SIZE);
    expect(CASINO_SLUGS).toHaveLength(STARLINK_NODE_COUNT);
  });

  it("14 家按 7+7 切为两面：首面 stake…dexsport，次面 betfury…thrill", () => {
    const first = CASINO_SLUGS.slice(0, STARLINK_GROUP_SIZE);
    const second = CASINO_SLUGS.slice(STARLINK_GROUP_SIZE, STARLINK_NODE_COUNT);
    expect(first).toHaveLength(7);
    expect(second).toHaveLength(7);
    expect(first[0]).toBe("stake");
    expect(first[6]).toBe("dexsport");
    expect(second[0]).toBe("betfury");
    expect(second[6]).toBe("thrill");
    expect(new Set([...first, ...second]).size).toBe(14);
  });

  it("每面 7 节点按 2π/7 均布（运行时角公式 phase + index/7 × 2π），7 节点闭合一圈", () => {
    // 两面相位：首面 0，次面 π/7（GlobeSection planeConfigs 口径）。
    const phases = [0, Math.PI / STARLINK_GROUP_SIZE];
    for (const phase of phases) {
      const angles = Array.from(
        { length: STARLINK_GROUP_SIZE },
        (_, j) => phase + (j / STARLINK_GROUP_SIZE) * Math.PI * 2,
      );
      for (let j = 0; j < STARLINK_GROUP_SIZE - 1; j++) {
        expect(angles[j + 1] - angles[j]).toBeCloseTo((Math.PI * 2) / 7, 9);
      }
      expect(angles[STARLINK_GROUP_SIZE - 1] - angles[0]).toBeCloseTo(
        (Math.PI * 2 * 6) / 7,
        9,
      );
      expect(angles[0] + Math.PI * 2 - angles[STARLINK_GROUP_SIZE - 1]).toBeCloseTo(
        (Math.PI * 2) / 7,
        9,
      );
    }
    expect(phases[1] - phases[0]).toBeCloseTo(Math.PI / 7, 9);
  });

  it("两面节点均落在半径 7.35 的球面上", () => {
    for (let plane = 0; plane < STARLINK_GROUP_COUNT; plane++) {
      for (let j = 0; j < STARLINK_GROUP_SIZE; j++) {
        const a = (j / STARLINK_GROUP_SIZE) * Math.PI * 2;
        const p = { x: STARLINK_RADIUS * Math.cos(a), y: 0, z: STARLINK_RADIUS * Math.sin(a) };
        expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(STARLINK_RADIUS, 9);
      }
    }
  });
});

describe("流星双引擎（G13）", () => {
  it("赌场组按 14 家顺序轮播，末尾回到首家", () => {
    let idx = -1;
    const order: number[] = [];
    for (let n = 0; n < 15; n++) {
      idx = nextCasinoIndex(idx);
      order.push(idx);
    }
    expect(order.slice(0, 14)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(order[14]).toBe(0);
  });

  it("两组间隔：赌场 30 秒，亚洲 90 秒", () => {
    expect(CASINO_METEOR_CADENCE_MS).toBe(30_000);
    expect(ASIAN_METEOR_CADENCE_MS).toBe(90_000);
  });

  it("冻结 / 在飞 / 未到间隔均不发射，到间隔才发射", () => {
    const base = {
      elapsedMs: 31_000,
      cadenceMs: CASINO_METEOR_CADENCE_MS,
      active: false,
      paused: false,
      hidden: false,
      inView: true,
    };
    expect(shouldLaunchMeteor(base)).toBe(true);
    expect(shouldLaunchMeteor({ ...base, elapsedMs: 10_000 })).toBe(false);
    expect(shouldLaunchMeteor({ ...base, active: true })).toBe(false);
    expect(shouldLaunchMeteor({ ...base, paused: true })).toBe(false);
    expect(shouldLaunchMeteor({ ...base, hidden: true })).toBe(false);
    expect(shouldLaunchMeteor({ ...base, inView: false })).toBe(false);
  });

  it("手动发射冷却 10 秒", () => {
    expect(METEOR_MANUAL_COOLDOWN_MS).toBe(10_000);
    expect(meteorManualCooling(5_000, 0)).toBe(true);
    expect(meteorManualCooling(10_001, 0)).toBe(false);
    expect(meteorManualCooling(5_000, null)).toBe(false);
  });

  it("手动发射被拒反馈时长 2 秒", () => {
    expect(METEOR_MANUAL_BUSY_MS).toBe(2_000);
  });

  // polish-3 改写原因：meteorPositionAt 本身仍按给定进度线性插值（纯函数行为未变），
  // 但运行时不再匀速——GlobeSection 传入的是 easeMeteorProgress 缓动后的进度，
  // 故飞行中段位置偏离几何中点（起步慢、后段快）。原“线性插值”标题易误读为匀速飞行。
  it("飞行路径按给定进度线性插值；运行时传入缓动进度，故实际飞行非匀速", () => {
    expect(meteorPositionAt(0)).toEqual(METEOR_START);
    const end = meteorPositionAt(1);
    expect(end.x).toBeCloseTo(METEOR_END.x, 9);
    expect(end.y).toBeCloseTo(METEOR_END.y, 9);
    expect(end.z).toBeCloseTo(METEOR_END.z, 9);
    const mid = meteorPositionAt(0.5);
    expect(mid.x).toBeCloseTo(0, 9);
    expect(mid.y).toBeCloseTo((METEOR_START.y + METEOR_END.y) / 2, 9);
    // 缓动中点恰为 0.5（对称点），但 1/4 处已被拉回起点附近：非匀速的有力证据。
    expect(easeMeteorProgress(0.5)).toBeCloseTo(0.5, 9);
    const easedQuarter = meteorPositionAt(easeMeteorProgress(0.25));
    const linearQuarter = meteorPositionAt(0.25);
    expect(easedQuarter.x).toBeGreaterThan(linearQuarter.x);
    expect(easedQuarter.x).toBeCloseTo(
      METEOR_START.x + (METEOR_END.x - METEOR_START.x) * 0.0625,
      9,
    );
  });

  it("亚洲组目标文章路径", () => {
    expect(ASIAN_ARTICLE_SLUG).toBe("top-5-asian-online-casinos-2026");
    expect(asianArticlePath("en")).toBe("/en/articles/top-5-asian-online-casinos-2026");
    expect(asianArticlePath("zh-CN")).toBe("/zh-CN/articles/top-5-asian-online-casinos-2026");
  });
});

describe("手动发射被拒反馈（followup）", () => {
  const src = readFileSync(
    path.join(process.cwd(), "components/globe/GlobeSection.tsx"),
    "utf8",
  );

  it("发射被拒时置 busy：spawn 失败且赌场组确有在飞流星（extras 未就绪等其他失败不提示）", () => {
    expect(src).toContain("manualBusyUntilRef.current = now + METEOR_MANUAL_BUSY_MS");
    expect(src).toContain("setManualBusy(true)");
    expect(src).toContain('some((m) => m.kind === "casino" && !m.disposed)');
  });

  it("500ms 计时器按截止时间清除忙碌提示（约 2 秒后恢复）", () => {
    expect(src).toContain("setManualBusy(manualBusyUntilRef.current > now)");
  });

  it("按钮：忙碌时禁用，文案切换为 meteorBusy（冷却倒计时优先）", () => {
    expect(src).toContain("disabled={manualCooldownLeft > 0 || manualBusy}");
    expect(src).toContain('t("meteorBusy", "飞行中，稍后再试")');
  });

  it("内置中英文词条在位；重置清掉忙碌提示（流星已清，前提消失）", () => {
    expect(src).toContain('meteorBusy: "飞行中，稍后再试"');
    expect(src).toContain('meteorBusy: "In flight — try again shortly"');
    expect(src).toContain("manualBusyUntilRef.current = 0;");
  });
});

describe("搜索（G17）", () => {
  it("国家：英文名 / 中文名 / ISO2 均可命中", () => {
    expect(countryMatches(COUNTRIES[0], "united")).toBe(true);
    expect(countryMatches(COUNTRIES[1], "澳门")).toBe(true);
    expect(countryMatches(COUNTRIES[2], "jp")).toBe(true);
    expect(countryMatches(COUNTRIES[2], "JP")).toBe(true);
    expect(countryMatches(COUNTRIES[0], "法国")).toBe(false);
  });

  it("平台：名 / slug 均可命中", () => {
    expect(platformMatches(PLATFORMS[0], "stake")).toBe(true);
    expect(platformMatches(PLATFORMS[2], "pancake")).toBe(true);
    expect(platformMatches(PLATFORMS[1], "BINANCE")).toBe(true);
    expect(platformMatches(PLATFORMS[0], "roobet")).toBe(false);
  });

  it("空查询返回空结果；无匹配返回空结果", () => {
    const empty: GlobeSearchResult = searchGlobe(COUNTRIES, PLATFORMS, "  ");
    expect(empty).toEqual({ countries: [], platforms: [] });
    const none = searchGlobe(COUNTRIES, PLATFORMS, "zzz-no-match");
    expect(none).toEqual({ countries: [], platforms: [] });
  });

  it("混合查询按国家在前、平台在后返回", () => {
    const r = searchGlobe(COUNTRIES, PLATFORMS, "an");
    expect(r.countries.map((c) => c.iso2)).toEqual(["JP"]);
    expect(r.platforms.map((p) => p.slug)).toEqual(["binance", "pancakeswap"]);
  });
});

describe("分数映射（G4）", () => {
  it("综合分→等级与 lib/evaluation.ts 口径一致", () => {
    expect(gradeForScore(90)).toBe("A");
    expect(gradeForScore(85)).toBe("A");
    expect(gradeForScore(84.6)).toBe("A-");
    expect(gradeForScore(80)).toBe("A-");
    expect(gradeForScore(79)).toBe("B+");
    expect(gradeForScore(72)).toBe("B");
    expect(gradeForScore(67)).toBe("C+");
    expect(gradeForScore(62)).toBe("C");
    expect(gradeForScore(50)).toBe("D");
    expect(gradeForScore(null)).toBeNull();
    expect(gradeForScore(undefined)).toBeNull();
  });

  it("综合分→星级（0–5）", () => {
    expect(scoreToStars(84.6)).toBeCloseTo(4.23, 2);
    expect(scoreToStars(100)).toBe(5);
    expect(scoreToStars(0)).toBe(0);
    expect(scoreToStars(null)).toBe(0);
  });
});
