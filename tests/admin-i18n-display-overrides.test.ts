/**
 * 后台双语词典 wave ⑤ F 批（displayOverrides：app/admin/display-overrides/page.tsx）。
 * 注：tests/admin-i18n.test.ts 由其他 lane 持有，本 lane 测 displayOverrides 分区用独立文件。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N } from "@/lib/admin-i18n";

describe("后台双语词典 wave ⑤ F 批（displayOverrides：app/admin/display-overrides/page.tsx）", () => {
  const SEC = {
    key: "displayOverrides",
    strings: [
      "title", "intro", "source", "loadingTitle", "loadFailed", "filterObject",
      "filterField", "all", "searchPlaceholder", "lockedDesc", "colObject",
      "colField", "colManual", "colAuto", "colReason", "colUpdatedBy",
      "colUpdatedAt", "colActions", "revertBtn", "emptyTitle", "emptyDesc",
      "revertDescBefore", "revertDescMid", "revertDescAfter", "reasonLabel",
      "reasonPlaceholder", "confirmRevert", "cancel",
    ],
    functions: ["lockedTitle", "revertTitle", "revertedMsg"],
  } as const;

  it("displayOverrides 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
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
    }
  });

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const k of SEC.strings) {
      const zh = (ADMIN_I18N.zh[SEC.key] as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en[SEC.key] as unknown as Record<string, string>)[k];
      expect(en, `${SEC.key}.${k}`).not.toBe(zh);
    }
  });

  it("字段与对象类型枚举映射键齐全（UI 层映射，D1 口径不动）", () => {
    for (const locale of ["zh", "en"] as const) {
      const s = ADMIN_I18N[locale].displayOverrides;
      expect(Object.keys(s.fieldLabels).sort()).toEqual(
        ["clicks", "comments", "favorites", "hotness", "likes", "shares", "views"],
      );
      expect(Object.keys(s.entityTypeLabels).sort()).toEqual(["community_post", "platform"]);
      for (const v of Object.values(s.fieldLabels)) expect(v.length).toBeGreaterThan(0);
      for (const v of Object.values(s.entityTypeLabels)) expect(v.length).toBeGreaterThan(0);
    }
    expect(ADMIN_I18N.zh.displayOverrides.fieldLabels.views).toBe("浏览量");
    expect(ADMIN_I18N.en.displayOverrides.fieldLabels.views).toBe("Views");
    expect(ADMIN_I18N.zh.displayOverrides.entityTypeLabels.community_post).toBe("趣社区帖子");
    expect(ADMIN_I18N.en.displayOverrides.entityTypeLabels.community_post).toBe("Community post");
  });

  it("中文文案与页面原值一致（抽查关键条目）", () => {
    const zh = ADMIN_I18N.zh.displayOverrides;
    expect(zh.title).toBe("数据调整");
    expect(zh.intro).toBe(
      "展示数据手动编辑：帖子浏览/点赞/收藏/分享/评论、平台展示浏览/热度/点击数。手动值锁定后不再被自动统计覆盖，改回自动即恢复。每次修改须填原因并记审计；平台点击数是卡片展示用数字（手动值或种子默认值），真实点击与点击榜单、广告与 Affiliate 的点击/转化/结算数据不在此列，不可手动改。",
    );
    expect(zh.source).toBe("D1 · display_overrides（migration-005，clicks 字段见 migration-041）");
    expect(zh.loadFailed).toBe("加载失败");
    expect(zh.lockedDesc).toBe(
      "列表只显示当前被手动锁定的字段；改回自动后该行即从列表消失，自动值恢复显示。审计日志在“权限日志”模块中按 display_override.set / .revert 查询。",
    );
    expect(zh.emptyTitle).toBe("暂无手动锁定");
    expect(zh.emptyDesc).toBe(
      "当前没有任何字段被手动锁定，全部展示数据均为自动统计。在趣社区帖子列表或平台管理列表点“数据”即可新增手动值。",
    );
    expect(zh.lockedTitle(3)).toBe("手动锁定中（共 3 条）");
    expect(zh.revertTitle("My Post", "浏览量")).toBe("改回自动：My Post · 浏览量");
    expect(zh.revertedMsg("My Post", "浏览量", 1234)).toBe(
      "「My Post」的浏览量已改回自动统计（当前自动值 1234），已记审计。",
    );
    expect(zh.revertDescBefore).toBe("当前手动值 ");
    expect(zh.revertDescMid).toBe("，改回自动后显示自动值 ");
    expect(zh.revertDescAfter).toBe("。改动记入审计日志。");
  });

  it("英文插值函数输出正确", () => {
    const en = ADMIN_I18N.en.displayOverrides;
    expect(en.title).toBe("Display Overrides");
    expect(en.lockedTitle(3)).toBe("Manually locked (3)");
    expect(en.revertTitle("My Post", "Views")).toBe("Revert to auto: My Post · Views");
    expect(en.revertedMsg("My Post", "Views", 1234)).toBe(
      "“My Post” Views has been reverted to auto stats (current auto value 1234). Audit logged.",
    );
    expect(en.intro).toContain("Every change needs a reason and is written to the audit log.");
    expect(en.revertDescBefore).toBe("Current manual value ");
    expect(en.revertDescMid).toBe(", reverting to auto will show the auto value ");
    expect(en.revertDescAfter).toBe(". This change is written to the audit log.");
  });
});
