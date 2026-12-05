/**
 * 后台双语词典 wave ⑤ A 批（overview：app/admin/page.tsx）。
 * 注：tests/admin-i18n.test.ts 由他 lane 持有时，本 lane 测 overview 分区用独立文件。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N, getAdminDict } from "@/lib/admin-i18n";

describe("后台双语词典 wave ⑤ A 批（overview：app/admin/page.tsx）", () => {
  const SEC = {
    key: "overview",
    strings: [
      "title", "intro", "introLoading", "loadFailed", "rangeAria", "chartTypeAria",
      "pendingPill", "enterLink", "trendSource", "chartBars", "chartLine",
      "chainTitle", "chainCenter", "chainEmptyTitle", "chainEmptyDesc",
      "todoTitle", "todoFunTitle", "todoFunSource", "todoCommunityTitle", "todoCommunitySource",
      "reviewBtn", "handleBtn", "alertNote", "alertChainsLink", "alertMid",
      "alertAuditLink", "alertSuffix", "auditTitle", "auditSource", "auditViewAll",
      "auditEmptyTitle", "auditEmptyDesc", "noData",
    ],
    functions: [
      "trendTitle", "trendNote", "trendSummary", "chainSource", "chainPerCount",
    ],
    records: ["rangeLabels", "metricLabels", "cardLabels", "cardSources"],
    arrays: ["auditHeaders", "quickActionLabels", "quickActionDescs"],
  } as const;

  it("overview 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
    for (const locale of ["zh", "en"] as const) {
      // 经 unknown 中转：分区含函数值，直接 as Record 会触发 TS2352（wave ② 块同款报错）。
      const s = ADMIN_I18N[locale][SEC.key] as unknown as Record<string, unknown>;
      expect(s, `${locale}.${SEC.key}`).toBeTruthy();
      for (const k of SEC.strings) {
        expect(typeof s[k], `${locale}.${SEC.key}.${k}`).toBe("string");
        expect((s[k] as string).length, `${locale}.${SEC.key}.${k}`).toBeGreaterThan(0);
      }
      for (const k of SEC.functions) {
        expect(typeof s[k], `${locale}.${SEC.key}.${k}`).toBe("function");
      }
      for (const k of SEC.records) {
        expect(typeof s[k], `${locale}.${SEC.key}.${k}`).toBe("object");
        expect(Object.keys(s[k] as Record<string, string>).length, `${locale}.${SEC.key}.${k}`).toBeGreaterThan(0);
        for (const [rk, rv] of Object.entries(s[k] as Record<string, string>)) {
          expect(rv.length, `${locale}.${SEC.key}.${k}.${rk}`).toBeGreaterThan(0);
        }
      }
      for (const k of SEC.arrays) {
        expect(Array.isArray(s[k]), `${locale}.${SEC.key}.${k}`).toBe(true);
        expect((s[k] as string[]).length, `${locale}.${SEC.key}.${k}`).toBeGreaterThan(0);
        for (const v of s[k] as string[]) {
          expect(typeof v, `${locale}.${SEC.key}.${k}`).toBe("string");
          expect(v.length, `${locale}.${SEC.key}.${k}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const k of SEC.strings) {
      const zh = (ADMIN_I18N.zh[SEC.key] as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en[SEC.key] as unknown as Record<string, string>)[k];
      expect(en, `${SEC.key}.${k}`).not.toBe(zh);
    }
  });

  it("映射记录与数组中英文键/长度一一对应", () => {
    for (const k of SEC.records) {
      const zh = Object.keys(ADMIN_I18N.zh.overview[k]).sort();
      const en = Object.keys(ADMIN_I18N.en.overview[k]).sort();
      expect(en, `${SEC.key}.${k}`).toEqual(zh);
    }
    for (const k of SEC.arrays) {
      expect(ADMIN_I18N.en.overview[k].length, `${SEC.key}.${k}`).toBe(ADMIN_I18N.zh.overview[k].length);
    }
    expect(ADMIN_I18N.zh.overview.auditHeaders).toHaveLength(4);
    expect(ADMIN_I18N.zh.overview.quickActionLabels).toHaveLength(10);
    expect(ADMIN_I18N.zh.overview.quickActionDescs).toHaveLength(10);
  });

  it("中文文案与页面原值一致（抽查关键条目）", () => {
    const zh = ADMIN_I18N.zh.overview;
    expect(zh.title).toBe("总览");
    expect(zh.intro).toBe("以下全部为 D1 真实计数；没有数据时显示 0，不编造收入与转化。点击 KPI 卡片可下钻到对应模块。");
    expect(zh.introLoading).toBe("运营控制台：以下全部为 D1 真实计数；没有数据时显示 0，不编造收入与转化。");
    expect(zh.loadFailed).toBe("总览加载失败");
    expect(zh.rangeLabels).toEqual({ today: "今日", "7d": "近 7 天", "30d": "近 30 天" });
    expect(zh.metricLabels).toEqual({ clicks: "平台点击", posts: "社区发帖", users: "新增用户", adImpressions: "广告曝光", affiliateClicks: "Affiliate 点击" });
    expect(zh.cardLabels.pv).toBe("今日 PV");
    expect(zh.cardLabels.alerts).toBe("异常告警（降级链 / 有效封禁）");
    expect(zh.cardSources.ctr).toBe("有效点击 ÷ 有效曝光 · 曝光为 0 时暂无数据");
    expect(zh.auditHeaders).toEqual(["时间", "操作人", "动作", "对象"]);
    expect(zh.quickActionLabels[0]).toBe("新增平台");
    expect(zh.quickActionLabels[9]).toBe("查看审计日志");
    expect(zh.quickActionDescs[0]).toBe("CEX / DEX / Casino");
    expect(zh.trendTitle("近 30 天")).toBe("趋势图（近 30 天，按天）");
    expect(zh.trendNote("2026-11-25", "2026-12-01")).toBe(
      "趋势序列来自 D1 真实按天聚合（2026-11-25 至 2026-12-01）；无数据的天补 0，不展示无来源的数字。",
    );
    expect(zh.trendSummary(120, 30)).toBe("合计 120 · 峰值 30");
    expect(zh.chainSource(42)).toBe("来源：browser_query_logs · 近 7 天 · 共 42 次");
    expect(zh.chainPerCount(7)).toBe("7 次");
  });

  it("英文插值函数输出正确", () => {
    const en = ADMIN_I18N.en.overview;
    expect(en.title).toBe("Overview");
    expect(en.rangeLabels).toEqual({ today: "Today", "7d": "Last 7 days", "30d": "Last 30 days" });
    expect(en.metricLabels.affiliateClicks).toBe("Affiliate clicks");
    expect(en.cardLabels.platforms).toBe("Platforms (total / listed)");
    expect(en.auditHeaders).toEqual(["Time", "Operator", "Action", "Object"]);
    expect(en.quickActionLabels[0]).toBe("Add platform");
    expect(en.trendTitle("Last 30 days")).toBe("Trend (Last 30 days, daily)");
    expect(en.trendNote("2026-11-25", "2026-12-01")).toBe(
      "Trend series come from real daily aggregation in D1 (2026-11-25 to 2026-12-01); days without data are filled with 0, and no unsourced numbers are shown.",
    );
    expect(en.trendSummary(120, 30)).toBe("Total 120 · Peak 30");
    expect(en.chainSource(42)).toBe("Source: browser_query_logs · last 7 days · 42 queries in total");
    expect(en.chainPerCount(7)).toBe("7 queries");
  });

  it("页面走词典 overview 分区（getAdminDict 接线）", () => {
    expect(getAdminDict("en").overview.title).toBe("Overview");
    expect(getAdminDict("zh").overview.title).toBe("总览");
    expect(getAdminDict(null).overview.title).toBe("总览");
  });
});
