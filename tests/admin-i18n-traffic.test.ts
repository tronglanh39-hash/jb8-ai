/**
 * 后台双语词典 wave ⑤ 第 3 批 K 组（traffic：app/admin/traffic/page.tsx）。
 * 语言名保留母语写法（LOCALE_LABELS 不入词典）；PV/UV/会话数全部来自
 * traffic_events 真实聚合，无数据即为 0；types.ts 枚举值与 D1 不动库。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N } from "@/lib/admin-i18n";

describe("后台双语词典 wave ⑤ 第 3 批 K 组（traffic：app/admin/traffic/page.tsx）", () => {
  const SEC = {
    key: "traffic",
    strings: [
      "title", "intro", "introLoading", "loadFailed", "exportCsv",
      "fromLabel", "toLabel", "queryBtn", "trendTitle", "chartTypeAria",
      "chartBars", "chartLine", "dailyDetailTitle", "dailyDetailDesc",
      "topPagesTitle", "topPagesDesc", "eventsTitle", "eventsDesc",
      "noEventsTitle", "noEventsDesc", "noData", "noDataRange", "noDataViews",
      "sourceTitle", "sourceDesc", "deviceTitle", "deviceDesc",
      "browserTitle", "browserDesc", "countryTitle", "countryDesc",
      "localeTitle", "localeDesc", "directVisit", "unknown", "unrecognized",
      "methodTitle", "exportNote",
    ],
    records: [
      "rangeLabels", "deviceLabels", "eventTypeLabels", "kpiLabels",
      "kpiSources", "eventSources", "seriesLabels",
    ],
    arrays: ["methodItems", "tableHeadersDaily", "tableHeadersTop", "tableHeadersEvents"],
    functions: [
      "rangePvSource", "pageHeadSource", "trendSource", "eventKpiLabel", "trendSummary",
    ],
  } as const;

  it("traffic 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
    for (const locale of ["zh", "en"] as const) {
      // 经 unknown 中转：分区含函数值，直接 as Record 会触发 TS2352（wave ② 块同款报错）。
      const s = ADMIN_I18N[locale][SEC.key] as unknown as Record<string, unknown>;
      expect(s, `${locale}.${SEC.key}`).toBeTruthy();
      for (const k of SEC.strings) {
        expect(typeof s[k], `${locale}.${SEC.key}.${k}`).toBe("string");
        expect((s[k] as string).length, `${locale}.${SEC.key}.${k}`).toBeGreaterThan(0);
      }
      for (const k of SEC.records) {
        const rec = s[k] as Record<string, string>;
        expect(typeof rec, `${locale}.${SEC.key}.${k}`).toBe("object");
        for (const [rk, rv] of Object.entries(rec)) {
          expect(typeof rv, `${locale}.${SEC.key}.${k}.${rk}`).toBe("string");
          expect(rv.length, `${locale}.${SEC.key}.${k}.${rk}`).toBeGreaterThan(0);
        }
      }
      for (const k of SEC.arrays) {
        const arr = s[k] as string[];
        expect(Array.isArray(arr), `${locale}.${SEC.key}.${k}`).toBe(true);
        expect(arr.length, `${locale}.${SEC.key}.${k}`).toBeGreaterThan(0);
        for (const v of arr) expect(v.length).toBeGreaterThan(0);
      }
      for (const k of SEC.functions) {
        expect(typeof s[k], `${locale}.${SEC.key}.${k}`).toBe("function");
      }
    }
  });

  it("中英文 Record 键集合一致", () => {
    const zh = ADMIN_I18N.zh.traffic as unknown as Record<string, Record<string, string>>;
    const en = ADMIN_I18N.en.traffic as unknown as Record<string, Record<string, string>>;
    for (const k of SEC.records) {
      expect(Object.keys(en[k]).sort(), `en.${SEC.key}.${k}`).toEqual(Object.keys(zh[k]).sort());
    }
    expect(ADMIN_I18N.zh.traffic.methodItems).toHaveLength(7);
    expect(ADMIN_I18N.en.traffic.methodItems).toHaveLength(7);
    expect(ADMIN_I18N.zh.traffic.tableHeadersDaily).toHaveLength(4);
    expect(ADMIN_I18N.zh.traffic.tableHeadersTop).toHaveLength(3);
    expect(ADMIN_I18N.zh.traffic.tableHeadersEvents).toHaveLength(4);
  });

  it("英文字符串与中文不同（seriesLabels 的 PV/UV 两值中英相同，不列入断言）", () => {
    for (const k of SEC.strings) {
      const zh = (ADMIN_I18N.zh[SEC.key] as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en[SEC.key] as unknown as Record<string, string>)[k];
      expect(en, `${SEC.key}.${k}`).not.toBe(zh);
    }
    for (const k of SEC.records) {
      const zh = (ADMIN_I18N.zh[SEC.key] as unknown as Record<string, Record<string, string>>)[k];
      const en = (ADMIN_I18N.en[SEC.key] as unknown as Record<string, Record<string, string>>)[k];
      for (const rk of Object.keys(zh)) {
        if (k === "seriesLabels" && (rk === "pv" || rk === "uv")) continue;
        expect(en[rk], `${SEC.key}.${k}.${rk}`).not.toBe(zh[rk]);
      }
    }
  });

  it("中文文案与页面原值一致（抽查关键条目）", () => {
    const zh = ADMIN_I18N.zh.traffic;
    expect(zh.title).toBe("流量统计");
    expect(zh.intro).toBe(
      "页面浏览（PV）、访客（UV）与会话数：全部来自真实上报事件，无数据即为 0，不编造。",
    );
    expect(zh.introLoading).toBe(
      "页面浏览（PV）、访客（UV）与会话数：全部来自真实上报事件，无数据即为 0。",
    );
    expect(zh.loadFailed).toBe("流量统计加载失败");
    expect(zh.kpiLabels.todayPv).toBe("今日 PV");
    expect(zh.kpiLabels.rangeSessions).toBe("区间会话数");
    expect(zh.kpiSources.todayPv).toBe("traffic_events · 今日（UTC 日期）");
    expect(zh.eventTypeLabels.reward_expand).toBe("优惠展开");
    expect(zh.eventTypeLabels.outbound_click).toBe("外链点击");
    expect(zh.rangeLabels["7d"]).toBe("近 7 天");
    expect(zh.rangeLabels.custom).toBe("自定义");
    expect(zh.deviceLabels.desktop).toBe("桌面");
    expect(zh.deviceLabels.tablet).toBe("平板");
    expect(zh.noData).toBe("暂无数据");
    expect(zh.noDataRange).toBe("当前日期范围内没有记录。");
    expect(zh.noDataViews).toBe("当前日期范围内没有浏览记录。");
    expect(zh.methodItems[0]).toBe("PV：同一会话同一页一天只计一次（session + 日期 + path 去重）。");
    expect(zh.methodItems[6]).toBe("不存原始 IP / UA，不写 Cookie，不做指纹。");
    expect(zh.tableHeadersDaily).toEqual(["日期", "PV", "UV", "会话数"]);
    expect(zh.tableHeadersEvents).toEqual(["时间（UTC）", "类型", "页面", "明细"]);
    expect(zh.rangePvSource("2026-12-01", "2026-12-02")).toBe("traffic_events · 2026-12-01 至 2026-12-02");
    expect(zh.pageHeadSource("2026-12-01", "2026-12-02")).toBe(
      "D1 traffic_events · 2026-12-01 至 2026-12-02 · /api/admin/traffic",
    );
    expect(zh.trendSource("2026-12-01", "2026-12-02")).toBe(
      "来源：traffic_events 按日聚合 · 2026-12-01 至 2026-12-02 · 无数据的天补 0",
    );
    expect(zh.eventKpiLabel("搜索")).toBe("搜索事件");
    expect(zh.trendSummary(100, 20)).toBe("合计 100 PV · 峰值 20");
  });

  it("英文插值函数与关键条目输出正确", () => {
    const en = ADMIN_I18N.en.traffic;
    expect(en.title).toBe("Traffic");
    expect(en.intro).toContain("never fabricated");
    expect(en.kpiLabels.todayPv).toBe("Today's PV");
    expect(en.kpiLabels.rangeSessions).toBe("Sessions in range");
    expect(en.eventTypeLabels.reward_expand).toBe("Reward expand");
    expect(en.rangeLabels["7d"]).toBe("Last 7 days");
    expect(en.deviceLabels.desktop).toBe("Desktop");
    expect(en.noData).toBe("No data yet");
    expect(en.methodItems).toHaveLength(7);
    expect(en.methodItems[0]).toContain("once per day");
    expect(en.tableHeadersDaily).toEqual(["Date", "PV", "UV", "Sessions"]);
    expect(en.rangePvSource("2026-12-01", "2026-12-02")).toBe("traffic_events · 2026-12-01 to 2026-12-02");
    expect(en.pageHeadSource("2026-12-01", "2026-12-02")).toContain("/api/admin/traffic");
    expect(en.trendSource("2026-12-01", "2026-12-02")).toContain("filled with 0");
    expect(en.eventKpiLabel("Search")).toBe("Search events");
    expect(en.trendSummary(100, 20)).toBe("Total 100 PV · peak 20");
  });
});
