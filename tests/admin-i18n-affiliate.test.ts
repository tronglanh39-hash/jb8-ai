/**
 * 后台双语词典 wave ⑤ J 批（affiliate：app/admin/affiliate/page.tsx）。
 * 注：tests/admin-i18n.test.ts 由他 lane 持有时，本 lane 测 affiliate 分区用独立文件。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N, getAdminDict } from "@/lib/admin-i18n";

describe("后台双语词典 wave ⑤ J 批（affiliate：app/admin/affiliate/page.tsx）", () => {
  const SEC = {
    key: "affiliate",
    strings: [
      "title", "intro", "loadFailed", "all", "filterEventType", "filterStatus",
      "reasonLabel", "reasonPlaceholder", "cancel", "byPlatformTitle",
      "byStatusTitle", "byStatusDesc", "eventsTitleLoading", "funnelTitle",
      "funnelDesc", "donutTitle", "donutDesc", "donutCenter",
      "emptyAffiliateTitle", "emptyAffiliateDesc", "emptyEventsTitle",
      "emptyEventsDesc", "terminal", "exportCsv", "footnote", "warnTitle", "warnBody",
    ],
    functions: ["markedDone", "pendingTitle", "pendingMeta", "eventsTitle"],
    records: ["eventTypeLabels", "statusLabels", "actionLabels"],
    arrays: ["byPlatformHeaders", "byStatusHeaders", "eventHeaders"],
  } as const;

  it("affiliate 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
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

  it("英文字符串与中文不同（不是中文复制；title 本就是英文名 Affiliate，两语相同除外）", () => {
    for (const k of SEC.strings) {
      if (k === "title") continue;
      const zh = (ADMIN_I18N.zh[SEC.key] as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en[SEC.key] as unknown as Record<string, string>)[k];
      expect(en, `${SEC.key}.${k}`).not.toBe(zh);
    }
  });

  it("映射记录与数组中英文键/长度一一对应", () => {
    for (const k of SEC.records) {
      const zh = Object.keys(ADMIN_I18N.zh.affiliate[k]).sort();
      const en = Object.keys(ADMIN_I18N.en.affiliate[k]).sort();
      expect(en, `${SEC.key}.${k}`).toEqual(zh);
    }
    for (const k of SEC.arrays) {
      expect(ADMIN_I18N.en.affiliate[k].length, `${SEC.key}.${k}`).toBe(ADMIN_I18N.zh.affiliate[k].length);
    }
    expect(ADMIN_I18N.zh.affiliate.byPlatformHeaders).toHaveLength(3);
    expect(ADMIN_I18N.zh.affiliate.byStatusHeaders).toHaveLength(3);
    expect(ADMIN_I18N.zh.affiliate.eventHeaders).toHaveLength(8);
  });

  it("中文文案与页面原值一致（抽查关键条目）", () => {
    const zh = ADMIN_I18N.zh.affiliate;
    expect(zh.title).toBe("Affiliate");
    expect(zh.intro).toBe(
      "推广事件只读列表：点击经 /api/affiliate/click 跳转并生成 click_id；转化仅合作方回传时记录，点击量 ≠ 转化，绝不伪造佣金收入。",
    );
    expect(zh.loadFailed).toBe("加载失败");
    expect(zh.eventTypeLabels).toEqual({ click: "点击", register: "注册", conversion: "转化" });
    expect(zh.statusLabels).toEqual({ pending: "待确认", confirmed: "已确认", settled: "已结算", rejected: "已拒绝" });
    expect(zh.actionLabels).toEqual({ confirmed: "确认", settled: "结算", rejected: "拒绝" });
    expect(zh.byPlatformHeaders).toEqual(["平台", "事件类型", "数量"]);
    expect(zh.byStatusHeaders).toEqual(["状态", "事件数", "金额合计"]);
    expect(zh.eventHeaders).toEqual(["时间", "平台", "类型", "Click ID", "来源", "金额", "状态", "操作"]);
    expect(zh.byStatusDesc).toBe(
      "服务端全量聚合（与当前类型筛选同口径，不限分页）；只有合作方真实回传的转化才产生佣金；pending 为待确认，confirmed 为已确认待结算，settled 为已结算。",
    );
    expect(zh.reasonLabel).toBe("原因（必填，至少 2 个字符，将记入审计日志）");
    expect(zh.reasonPlaceholder).toBe("如：合作方报表确认已到账");
    expect(zh.warnTitle).toBe("转化仅合作方回传时记录");
    expect(zh.warnBody).toBe(
      "点击量 ≠ 转化。真实注册 / 充值 / 佣金只有在合作方回传或提供报表时才记入；未回传前转化一律显示为“—”，绝不伪造佣金收入。推广链接在“平台管理”中按平台编辑。",
    );
    expect(zh.markedDone("ck_1", "binance", "点击", "确认")).toBe(
      "ck_1（binance 点击）已标记为「确认」，原因已记入审计日志。",
    );
    expect(zh.pendingTitle("结算", "ck_1")).toBe("结算事件：ck_1");
    expect(zh.pendingMeta("binance", "转化", "10.50", "USDT", "已结算")).toBe(
      "binance · 转化 · 10.50 USDT · 当前状态 已结算",
    );
    expect(zh.pendingMeta("binance", "点击", "", "", "待确认")).toBe("binance · 点击 · 当前状态 待确认");
    expect(zh.eventsTitle(42)).toBe("事件记录（共 42 条）");
    expect(zh.eventsTitleLoading).toBe("事件记录");
  });

  it("英文插值函数与映射输出正确", () => {
    const en = ADMIN_I18N.en.affiliate;
    expect(en.title).toBe("Affiliate");
    expect(en.eventTypeLabels).toEqual({ click: "Click", register: "Registration", conversion: "Conversion" });
    expect(en.statusLabels).toEqual({
      pending: "Pending confirmation",
      confirmed: "Confirmed",
      settled: "Settled",
      rejected: "Rejected",
    });
    expect(en.actionLabels).toEqual({ confirmed: "Confirm", settled: "Settle", rejected: "Reject" });
    expect(en.byPlatformHeaders).toEqual(["Platform", "Event type", "Count"]);
    expect(en.byStatusHeaders).toEqual(["Status", "Events", "Total amount"]);
    expect(en.eventHeaders).toEqual(["Time", "Platform", "Type", "Click ID", "Source", "Amount", "Status", "Actions"]);
    expect(en.markedDone("ck_1", "binance", "Click", "Confirm")).toBe(
      "ck_1 (binance Click) marked as “Confirm”; the reason has been recorded in the audit log.",
    );
    expect(en.pendingTitle("Settle", "ck_1")).toBe("Settle event: ck_1");
    expect(en.pendingMeta("binance", "Conversion", "10.50", "USDT", "Settled")).toBe(
      "binance · Conversion · 10.50 USDT · Current status: Settled",
    );
    expect(en.pendingMeta("binance", "Click", "", "", "Pending confirmation")).toBe(
      "binance · Click · Current status: Pending confirmation",
    );
    expect(en.eventsTitle(42)).toBe("Event records (42 total)");
    expect(en.eventsTitleLoading).toBe("Event records");
  });

  it("页面走词典 affiliate 分区（getAdminDict 接线）", () => {
    expect(getAdminDict("en").affiliate.title).toBe("Affiliate");
    expect(getAdminDict("zh").affiliate.title).toBe("Affiliate");
    expect(getAdminDict(null).affiliate.title).toBe("Affiliate");
    expect(getAdminDict("en").affiliate.funnelTitle).toBe("Conversion funnel");
    expect(getAdminDict("zh").affiliate.funnelTitle).toBe("转化漏斗");
  });
});
