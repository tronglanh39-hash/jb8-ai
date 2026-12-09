/**
 * 太阳系多链星轨系统测试（2026-12-03）。
 * 纯函数单测（注册表 / 轨道数学 / Logo 规则 / 格式化）+ 源码断言
 * （舞台动效与节制、看板 DEMO、挂载、词典、迁移 081）。
 * 不渲染 Three.js（动效需浏览器复验，见检查点）；只断言可静态验证的契约。
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { coinIconUrl } from "@/components/explorer/CoinIcon";
import { CHAIN_METAS, type ChainId20 } from "@/lib/chains/types";
import {
  BLOOM_DURATION_MS,
  METEOR_DURATION_MS,
  METEOR_INTERVAL_MS,
  MIN_VISIBLE_RADIUS,
  SOLAR_CHAINS,
  beltRockParams,
  buildSolarChains,
  coinIconUrlForSymbol,
  fetchChainList,
  formatCompact,
  formatPct,
  formatUsd,
  getSolarChain,
  goldenAngleSlot,
  keplerRadius,
  mulberry32,
  orbitRadiusForMode,
  placeExtraChain,
  radiusForMode,
} from "@/lib/solar-system";

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");

const EXPECTED_SOLAR_KEYS = [
  "backToOrbit", "blocks", "demo", "live", "loading",
  "nextUpdateIn", "noData", "scaleReal", "scaleVisual", "searchPlaceholder",
  "subtitle", "title", "totalBlocks", "viewAll", "volume24h",
  // 2026-12-04 solar-panel-i18n：KPI 副标题 + 面板字段本地化新增 10 键，
  // 2026-12-09 DEMO 隐藏删除其中 5 键（kpiSubTransactions / kpiSubActiveUsers /
  // kpiSubHashRate / kpiSubGas / demoData），其余 5 键保留。
  "kpiSubTotalBlocks", "kpiSubVolume24h",
  "networkStatistics", "collapse", "expand", "retry",
  // 2026-12-04 solar-panel-demo-display：DEMO 展示修复新增 2 键，
  // 2026-12-09 DEMO 隐藏删除 demoData，priceRefreshNote 保留。
  "priceRefreshNote",
  // 2026-12-09 DEMO 隐藏删除的旧键：activeUsers / hashRate / largeTransactions /
  // networkActivity / transactions / volumeTrend（DEMO KPI 标签、图表标题、大额交易节）。
];

describe("天体注册表：21 链各唯一一次", () => {
  it("共 21 条，与 CHAIN_METAS 一一对应", () => {
    const chains = buildSolarChains();
    expect(chains).toHaveLength(21);
    expect(new Set(chains.map((c) => c.id)).size).toBe(21);
    for (const id of Object.keys(CHAIN_METAS)) {
      expect(chains.some((c) => c.id === id), `缺链 ${id}`).toBe(true);
    }
  });
  it("太阳 BTC；8 行星；ETH 卫星 ARB/OP/Base；小行星带 5 链；柯伊伯带 4 链", () => {
    const byId = new Map(SOLAR_CHAINS.map((c) => [c.id, c]));
    expect(byId.get("btc")?.role).toBe("sun");
    for (const id of ["solana", "bsc", "eth", "tron", "xrp", "avalanche", "sui", "ton"] as ChainId20[]) {
      expect(byId.get(id)?.role).toBe("planet");
    }
    for (const id of ["arbitrum", "optimism", "base"] as ChainId20[]) {
      const m = byId.get(id);
      expect(m?.role).toBe("moon");
      expect(m?.parentChainId).toBe("eth");
    }
    for (const id of ["polygon", "aptos", "near", "cosmos", "polkadot"] as ChainId20[]) {
      expect(byId.get(id)?.role).toBe("asteroid");
    }
    for (const id of ["litecoin", "dogecoin", "cardano", "stellar"] as ChainId20[]) {
      expect(byId.get(id)?.role).toBe("kuiper");
    }
  });
  it("金星逆向慢转（rotationSec 为负）、天王星 97.8° 侧倾、土星有环", () => {
    expect(getSolarChain("bsc")?.rotationSec).toBeLessThan(0);
    expect(getSolarChain("sui")?.axialTiltDeg).toBe(97.8);
    expect(getSolarChain("avalanche")?.rings).toBe("saturn");
    expect(getSolarChain("sui")?.rings).toBe("uranus");
  });
  it("半径与轨道：视觉压缩下小天体不低于最小可见下限", () => {
    for (const c of SOLAR_CHAINS) {
      expect(c.radius, `${c.id} 半径`).toBeGreaterThanOrEqual(MIN_VISIBLE_RADIUS);
      expect(radiusForMode(c, "compressed")).toBe(c.radius);
      expect(radiusForMode(c, "real")).toBeGreaterThanOrEqual(MIN_VISIBLE_RADIUS);
    }
    expect(MIN_VISIBLE_RADIUS).toBeGreaterThanOrEqual(0.25);
  });
  it("真实比例下海王星轨道远于视觉压缩", () => {
    const ton = getSolarChain("ton");
    expect(ton).toBeTruthy();
    expect(orbitRadiusForMode(ton!, "real")).toBeGreaterThan(ton!.orbit.a);
  });
});

describe("Logo 规则：与 CoinIcon coinIconUrl 一致，绝不手绘", () => {
  it("21 链 logoUrl 与 CoinIcon 输出逐一相同", () => {
    for (const c of SOLAR_CHAINS) {
      expect(c.logoUrl, c.id).toBe(coinIconUrl(c.symbol));
      expect(coinIconUrlForSymbol(c.symbol), c.id).toBe(coinIconUrl(c.symbol));
    }
  });
  it("ton/pol/sui/apt/near 走本地 /coin-icons/，其余走 jsdelivr", () => {
    for (const s of ["TON", "POL", "SUI", "APT", "NEAR"]) {
      expect(coinIconUrlForSymbol(s)).toMatch(/^\/coin-icons\//);
    }
    expect(coinIconUrlForSymbol("BTC")).toContain("cdn.jsdelivr.net");
    expect(coinIconUrlForSymbol("ETH")).toContain("cdn.jsdelivr.net");
  });
  it("源码中无手绘 Logo 路径表", () => {
    expect(read("lib/solar-system.ts")).not.toContain("CHAIN_LOGO_SVG");
  });
});

describe("轨道数学与常量", () => {
  it("绽放 2.4 秒（用户要求 2~2.5 秒）、流星每 5 分钟、单颗 1.8 秒", () => {
    expect(BLOOM_DURATION_MS).toBeGreaterThanOrEqual(2000);
    expect(BLOOM_DURATION_MS).toBeLessThanOrEqual(2500);
    expect(METEOR_INTERVAL_MS).toBe(300_000);
    expect(METEOR_DURATION_MS).toBe(1800);
  });
  it("黄金角槽位确定性且不重叠", () => {
    const a = goldenAngleSlot(0, 2.5);
    const b = goldenAngleSlot(1, 2.5);
    expect(a.phaseDeg).toBe(0);
    expect(Math.abs(b.phaseDeg - 137.508)).toBeLessThan(0.001);
    expect(goldenAngleSlot(3, 2.5).phaseDeg).toBeCloseTo((3 * 137.508) % 360, 3);
  });
  it("通用岩石尺寸恒不低于最小可见下限", () => {
    for (let i = 0; i < 50; i++) {
      const p = beltRockParams(i, 43, 53);
      expect(p.size).toBeGreaterThanOrEqual(MIN_VISIBLE_RADIUS);
      expect(p.radius).toBeGreaterThanOrEqual(43);
      expect(p.radius).toBeLessThanOrEqual(53);
    }
  });
  it("mulberry32 同种子同序列（DEMO 数值日内稳定）", () => {
    const a = mulberry32(123);
    const b = mulberry32(123);
    expect(a()).toBe(b());
    expect(a()).toBe(b());
    expect(mulberry32(124)()).not.toBe(mulberry32(123)());
  });
  it("placeExtraChain：未知链按 tier 落位、半径可见", () => {
    const belt = placeExtraChain({
      id: "newchain", name: "New", ticker: "NEW", brandColor: "#123456",
      logoSvgUrl: "https://example.com/logo.svg", tier: "belt", parentChainId: null, isNew: false,
    });
    expect(belt.role).toBe("asteroid");
    expect(belt.radius).toBeGreaterThanOrEqual(MIN_VISIBLE_RADIUS);
    expect(belt.logoUrl).toBe("https://example.com/logo.svg");
  });
});

describe("真实太空逻辑（2026-12-03 太阳系优化）", () => {
  it("卫星轨道抬高：任意相位都不与 ETH 相交，且卫星之间也不相交", () => {
    const byId = new Map(SOLAR_CHAINS.map((c) => [c.id, c]));
    const eth = byId.get("eth")!;
    const moons = (["arbitrum", "optimism", "base"] as ChainId20[]).map((id) => byId.get(id)!);
    for (const m of moons) {
      expect(m.orbit.a, `${m.id} 轨道半径`).toBeGreaterThan(2.0);
      // 最近距离 = 轨道半径 - ETH 半径 - 卫星半径，须 > 0。
      expect(m.orbit.a - eth.radius - m.radius, `${m.id} 与 ETH 间隙`).toBeGreaterThan(0);
    }
    const sorted = moons.map((m) => m.orbit.a).sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      // 相邻卫星轨道间距须大于两颗卫星半径之和（0.5 + 0.5）。
      expect(sorted[i] - sorted[i - 1]).toBeGreaterThan(1.0);
    }
  });
  it("卫星周期按真实月球比：约 4.3–4.7 秒且互不相等（永不锁步）", () => {
    const periods = ["arbitrum", "optimism", "base"].map((id) => getSolarChain(id)!.orbit.periodSec);
    for (const p of periods) {
      expect(p).toBeGreaterThanOrEqual(4.3);
      expect(p).toBeLessThanOrEqual(4.7);
    }
    expect(new Set(periods).size).toBe(3);
    expect(periods).toEqual([4.3, 4.5, 4.7]);
  });
  it("太阳自转约 4.2 秒（真实 25.4 天按地球年 60 秒折算）", () => {
    expect(getSolarChain("btc")!.rotationSec).toBeCloseTo(4.2, 1);
  });
  it("八大行星偏心率为真实值；带/柯伊伯/卫星 e 保持现有值", () => {
    const expected: Record<string, number> = {
      solana: 0.205, bsc: 0.007, eth: 0.017, tron: 0.093,
      xrp: 0.049, avalanche: 0.057, sui: 0.046, ton: 0.011,
    };
    for (const [id, e] of Object.entries(expected)) {
      expect(getSolarChain(id as ChainId20)!.orbit.e, id).toBe(e);
    }
    for (const id of ["polygon", "aptos", "near", "cosmos", "polkadot", "litecoin", "dogecoin", "cardano", "stellar"]) {
      expect(getSolarChain(id)!.orbit.e, id).toBe(0.12);
    }
    for (const id of ["arbitrum", "optimism", "base"]) {
      expect(getSolarChain(id)!.orbit.e, id).toBe(0.02);
    }
  });
  it("真开普勒椭圆：近日点 a(1-e)、远日点 a(1+e)、侧点 a(1-e²)；e=0 为圆", () => {
    expect(keplerRadius(10, 0.205, 0)).toBeCloseTo(10 * (1 - 0.205), 10);
    expect(keplerRadius(10, 0.205, Math.PI)).toBeCloseTo(10 * (1 + 0.205), 10);
    expect(keplerRadius(10, 0.205, Math.PI / 2)).toBeCloseTo(10 * (1 - 0.205 * 0.205), 10);
    expect(keplerRadius(10, 0, 1.23)).toBeCloseTo(10, 10);
  });
  it("岩带新范围：内岩带 24–28（带内链 a 24.5–26.5），柯伊伯岩 57–68（柯伊伯链 a 57–63）", () => {
    for (let i = 0; i < 50; i++) {
      const inner = beltRockParams(i, 24, 28);
      expect(inner.radius).toBeGreaterThanOrEqual(24);
      expect(inner.radius).toBeLessThanOrEqual(28);
      const outer = beltRockParams(i, 57, 68);
      expect(outer.radius).toBeGreaterThanOrEqual(57);
      expect(outer.radius).toBeLessThanOrEqual(68);
    }
    const stage = read("components/home/solar-system/SolarSystemStage.tsx");
    expect(stage).toContain("makeBelt(320, 24, 28");
    expect(stage).toContain("makeBelt(160, 57, 68");
    expect(stage).toContain("keplerRadius(");
  });
  it("逐球纹理：21 链按真实天体特征映射（程序化，不用 API 贴图）", () => {
    const lib = read("lib/solar-system.ts");
    for (const [id, kind] of [
      ["solana", "mercury"], ["bsc", "venus"], ["eth", "earth"], ["tron", "mars"],
      ["xrp", "jupiter"], ["avalanche", "saturn"], ["sui", "uranus"], ["ton", "neptune"],
    ] as Array<[string, string]>) {
      expect(lib, `${id} → ${kind}`).toContain(`${id}: "${kind}"`);
      expect(getSolarChain(id)!.texture).toBe(kind);
    }
    for (const id of ["arbitrum", "optimism", "base"]) expect(getSolarChain(id)!.texture).toBe("lunar");
    for (const id of ["polygon", "aptos", "near", "cosmos", "polkadot"]) expect(getSolarChain(id)!.texture).toBe("rubble");
    for (const id of ["litecoin", "dogecoin", "cardano", "stellar"]) expect(getSolarChain(id)!.texture).toBe("kuiperIce");
  });
});

describe("格式化", () => {
  it("formatCompact / formatUsd / formatPct", () => {
    expect(formatCompact(1234567890)).toBe("1.23B");
    expect(formatCompact(1500)).toBe("1.5K");
    expect(formatUsd(559.7)).toBe("$559.70");
    expect(formatUsd(null)).toBe("—");
    expect(formatPct(1.234)).toBe("+1.23%");
    expect(formatPct(-0.5)).toBe("-0.50%");
    expect(formatPct(null)).toBe("—");
  });

  // KPI 截断修复（2026-12-03）：看板列宽固定 300px、2 列卡片内容宽约
  // 106px，19px 粗体下完整千分位整数会被截断；KPI 数值须用紧缩格式，
  // 且成品串足够短（不含 $ ≤ 8 字符，含 $ ≤ 9 字符）。
  it("KPI 紧缩值在生产量级下足够短，不会被 2 列卡片截断", () => {
    const values = [
      formatCompact(4828113428), // TRANSACTIONS 实测量级
      formatCompact(3718258079), // 24H VOLUME 实测量级（不含 $）
      formatCompact(298245), // ACTIVE USERS 实测量级
      formatCompact(89234112), // TOTAL BLOCKS 量级
      `${formatCompact(429.7)} TPS`, // HASH RATE 实测量级
    ];
    expect(values).toEqual(["4.83B", "3.72B", "298.2K", "89.23M", "430 TPS"]);
    for (const v of values) expect(v.length).toBeLessThanOrEqual(8);
    expect(`$${formatCompact(3718258079)}`.length).toBeLessThanOrEqual(9);
  });
});

describe("客户端取数回退（无服务端时用静态注册表，不抛错）", () => {
  it("fetchChainList 在 API 不可达时返回 21 条 active", async () => {
    const list = await fetchChainList();
    expect(list).toHaveLength(21);
    expect(list.every((c) => c.status === "active")).toBe(true);
  });
});

describe("源码断言：舞台、看板、挂载、词典、迁移", () => {
  it("舞台含星云/星海/流星/光波/扫描，且有可见性暂停与 reduced-motion", () => {
    const src = read("components/home/solar-system/SolarSystemStage.tsx");
    for (const needle of [
      "nebulaTexture", "METEOR_INTERVAL_MS", "visibilitychange", "prefers-reduced-motion",
      "easeOutQuint", "BLOOM_DURATION_MS", "worldToLocal",
    ]) {
      expect(src, needle).toContain(needle);
    }
    // 设计标准：禁用弹性/弹跳缓动（只用平滑物理感）。
    expect(src).not.toContain("easeOutBounce");
    expect(src).not.toContain("easeOutElastic");
    expect(src).not.toContain("spring");
  });
  // 2026-12-09 DEMO 隐藏（CTO 方案 A）：看板只留真实节——Network Statistics +
  // Live 倒计时 + 区块列表；DEMO KPI 卡、双图表、大额交易节已整节删除。
  it("看板只留真实节：Network Statistics + Live 倒计时 + 区块列表，DEMO 节已隐藏", () => {
    const src = read("components/home/solar-system/ChainDashboard.tsx");
    for (const needle of ["Network Statistics", "nextUpdateIn", "blocks", "document.hidden", "visibleKpi"]) {
      expect(src, needle).toContain(needle);
    }
    // 价格仍可能无价，价格旁 DEMO 徽标保留；其余 DEMO 节一律不在源码中。
    expect(src).toContain('t("demo", "DEMO")');
    for (const gone of ["largeTxs", "AreaChart", "BarsChart", "activityDemo", "volumeDemo", "hasDemoKpi"]) {
      expect(src, gone).not.toContain(gone);
    }
    expect(src).toContain("filter((k) => !k.demo)");
  });
  // KPI 副标题 + Blocks 行截断修复（2026-12-05，部署 #12 实拍小毛刺）：
  // 副标题去 truncate 允许换行（390px "Total transactions" 折 2 行完整可读；
  // 桌面 300px 面板副标题列宽约 57px，最多 3 行）；Blocks 行验证人地址
  // 42 字符原样输出会溢出列宽被面板硬裁，改 shortHash 缩略 + title 见全文。
  it("KPI 副标题可换行不截断、Blocks 行验证人地址缩略 + title", () => {
    const src = read("components/home/solar-system/ChainDashboard.tsx");
    const subLine = src
      .split("\n")
      .find((l) => l.includes("kpiSub(k)") && l.includes("text-[11px]"));
    expect(subLine, "副标题行").toBeTruthy();
    expect(subLine).not.toContain("truncate");
    expect(subLine).toContain("break-words");
    expect(subLine).toContain("title={kpiSub(k)}");
    expect(src).toContain("shortHash(b.validator)");
    expect(src).toContain("title={b.validator}");
    expect(src).toContain("title={b.hash ?? undefined}");
    // 十语言副标题均 ≤ 30 字符：390px 副标题列宽约 86px（11px 字 2 行可容
    // 30 字符）、桌面 300px 面板约 57px（3 行可容 30 字符），不超即不截断。
    for (const loc of ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"]) {
      const dict = JSON.parse(read(`locales/${loc}.json`)) as Record<string, Record<string, string>>;
      for (const [k, v] of Object.entries(dict.solarSystem ?? {})) {
        if (k.startsWith("kpiSub")) expect(v.length, `${loc}.${k}`).toBeLessThanOrEqual(30);
      }
    }
  });
  it("主页挂载：site-config 默认顺序含 chains（prices 之后）", () => {
    const cfg = read("lib/site-config.ts");
    expect(cfg).toContain('"search", "partners", "prices", "chains", "rewards", "official", "announcements", "articles", "games"');
    const page = read("app/[locale]/(home)/page.tsx");
    expect(page).toContain("SolarSystemSection");
    expect(page).toContain("chains,");
  });
  it("后台排布编辑 home 可用模块含 chains", () => {
    expect(read("app/api/admin/layouts/[page]/route.ts")).toContain('{ id: "chains"');
  });
  it("migration-082 把已发布 home 排布插入 chains（幂等）", () => {
    const sql = read("database/migration-082-add-home-chains-module-20261203.sql");
    expect(sql).toContain('["search","partners","prices","chains","rewards","official","community"]');
    expect(sql).toContain("AND modules = '[\"search\",\"partners\",\"prices\",\"rewards\",\"official\",\"community\"]'");
    const rb = read("database/migration-082-add-home-chains-module-20261203-ROLLBACK.sql");
    expect(rb).toContain('["search","partners","prices","rewards","official","community"]');
  });
  it("十语言 solarSystem 组 key 完全一致（22 个，2026-12-09 删 11 个 DEMO 孤儿键）", () => {
    for (const loc of ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"]) {
      const dict = JSON.parse(read(`locales/${loc}.json`)) as Record<string, Record<string, string>>;
      expect(Object.keys(dict.solarSystem ?? {}).sort()).toEqual([...EXPECTED_SOLAR_KEYS].sort());
    }
  });
});
