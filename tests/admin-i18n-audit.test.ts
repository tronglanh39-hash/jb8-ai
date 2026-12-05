/**
 * 后台双语词典 wave ⑤ 第 3 批 N 组（audit：app/admin/audit/page.tsx）。
 * 注：tests/admin-i18n.test.ts 由其他 lane 持有，本 lane 测 audit 分区用独立文件。
 * 对象类型枚举值与 D1 口径不动，entityLabels 只做 UI 层映射；矩阵数据（角色 × 模块 × 读/写）
 * 口径不动，moduleLabels / readWrite / readOnly 只做 UI 层映射；lib/role-permissions.ts 不动。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N } from "@/lib/admin-i18n";
import { PERMISSION_LABELS, ROLE_MATRIX_MODULES } from "@/lib/role-permissions";

describe("后台双语词典 wave ⑤ 第 3 批 N 组（audit：app/admin/audit/page.tsx）", () => {
  const SEC = {
    key: "audit",
    strings: [
      "title", "intro", "matrixTitle", "matrixSourceDb", "matrixSourceCode",
      "editRoles", "colRole", "colScope", "searchLabel", "entityLabel",
      "allEntities", "logsTitlePlain", "colTime", "colActor", "colAction",
      "colEntity", "colDetail", "viewBeforeAfter", "beforePrefix", "afterPrefix",
      "emptyTitle", "emptyDesc", "loadFailed", "readWrite", "readOnly",
      "noPermission", "listSeparator",
    ],
    mappings: ["entityLabels", "moduleLabels"],
    functions: ["matrixDesc", "logsTitle", "matrixRowPart", "roleCell"],
    entityKeys: [
      "platforms", "platform_categories", "platform_reviews",
      "platform_review_replies", "platform_review_reports",
      "platform_rating_adjustments", "fun_sites", "fun_site_reports",
      "articles", "ad_slots", "ad_creatives", "ad_campaigns", "popup_ad",
      "communities", "community_post", "community_report", "community_settings",
      "user_ban", "ip_ban", "user_points", "user_levels", "level_config",
      "points_config", "site_texts", "nav_items", "page_layouts",
      "leaderboard_config", "leaderboard_overrides", "platform_clicks",
      "affiliate_events", "translation_job", "browser_chains", "admin_users",
      "users", "system_settings",
    ],
  } as const;

  it("audit 分区中英文键齐全、字符串条目非空、函数型条目为函数、映射键数正确", () => {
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
      const entityLabels = s.entityLabels as Record<string, string>;
      expect(Object.keys(entityLabels).sort()).toEqual([...SEC.entityKeys].sort());
      for (const k of SEC.entityKeys) {
        expect(entityLabels[k].length, `${locale}.entityLabels.${k}`).toBeGreaterThan(0);
      }
      const moduleLabels = s.moduleLabels as Record<string, string>;
      expect(Object.keys(moduleLabels).sort()).toEqual([...ROLE_MATRIX_MODULES].sort());
      for (const mod of ROLE_MATRIX_MODULES) {
        expect(moduleLabels[mod].length, `${locale}.moduleLabels.${mod}`).toBeGreaterThan(0);
      }
    }
  });

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const k of SEC.strings) {
      const zh = (ADMIN_I18N.zh[SEC.key] as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en[SEC.key] as unknown as Record<string, string>)[k];
      expect(en, `${SEC.key}.${k}`).not.toBe(zh);
    }
    // 映射：英文标签与中文不同；唯独 moduleLabels.affiliate 中英文同为 "Affiliate"。
    for (const k of SEC.entityKeys) {
      expect(ADMIN_I18N.en.audit.entityLabels[k], `entityLabels.${k}`).not.toBe(
        ADMIN_I18N.zh.audit.entityLabels[k],
      );
    }
    for (const mod of ROLE_MATRIX_MODULES) {
      if (mod === "affiliate") {
        expect(ADMIN_I18N.en.audit.moduleLabels[mod]).toBe("Affiliate");
        expect(ADMIN_I18N.zh.audit.moduleLabels[mod]).toBe("Affiliate");
        continue;
      }
      expect(ADMIN_I18N.en.audit.moduleLabels[mod], `moduleLabels.${mod}`).not.toBe(
        ADMIN_I18N.zh.audit.moduleLabels[mod],
      );
    }
  });

  it("中文文案与页面原值一致（抽查关键条目）", () => {
    const zh = ADMIN_I18N.zh.audit;
    expect(zh.title).toBe("权限日志");
    expect(zh.intro).toBe(
      "查看角色权限与敏感操作审计日志。审计日志只记录真实发生的管理操作，不伪造记录；不可由普通管理员删除。",
    );
    expect(zh.matrixTitle).toBe("角色权限矩阵");
    expect(zh.matrixSourceDb).toBe("数据库（迁移 068）");
    expect(zh.matrixSourceCode).toBe("代码默认值");
    expect(zh.editRoles).toBe("去编辑角色权限 →");
    expect(zh.searchLabel).toBe("搜索（动作/操作人/对象）");
    expect(zh.entityLabel).toBe("对象类型");
    expect(zh.allEntities).toBe("全部");
    expect(zh.logsTitlePlain).toBe("审计日志");
    expect(zh.emptyTitle).toBe("暂无审计日志记录");
    expect(zh.emptyDesc).toBe("当前筛选下没有审计日志记录。");
    expect(zh.loadFailed).toBe("加载失败");
    expect(zh.viewBeforeAfter).toBe("查看前后值");
    expect(zh.beforePrefix).toBe("前：");
    expect(zh.afterPrefix).toBe("后：");
    expect(zh.matrixDesc("数据库（迁移 068）")).toBe(
      "与服务端鉴权（lib/auth.ts）同一份数据；数据来源：数据库（迁移 068）。在“角色权限”页编辑，保存后立即生效。",
    );
    expect(zh.matrixDesc("代码默认值")).toBe(
      "与服务端鉴权（lib/auth.ts）同一份数据；数据来源：代码默认值。在“角色权限”页编辑，保存后立即生效。",
    );
    expect(zh.logsTitle(0)).toBe("审计日志（共 0 条）");
    expect(zh.logsTitle(42)).toBe("审计日志（共 42 条）");
    expect(zh.matrixRowPart("总览", "读/写")).toBe("总览（读/写）");
    expect(zh.matrixRowPart("审计日志", "只读")).toBe("审计日志（只读）");
    expect(zh.roleCell("超级管理员", "super_admin")).toBe("超级管理员（super_admin）");
    expect(zh.entityLabels.platforms).toBe("平台");
    expect(zh.entityLabels.platform_review_replies).toBe("评价官方回复");
    expect(zh.entityLabels.leaderboard_overrides).toBe("榜单干预");
    expect(zh.entityLabels.affiliate_events).toBe("Affiliate 事件");
    expect(zh.entityLabels.system_settings).toBe("系统设置");
    // 中文模块标签与 lib/role-permissions.ts 的 PERMISSION_LABELS 逐字一致
    //（含 audit 键无标签时回退原键），保证矩阵行 zh 输出与原 describeMatrixRow 相同。
    for (const mod of ROLE_MATRIX_MODULES) {
      expect(zh.moduleLabels[mod], `moduleLabels.${mod}`).toBe(PERMISSION_LABELS[mod] ?? mod);
    }
    expect(zh.moduleLabels.audit).toBe("audit");
    expect(zh.noPermission).toBe("无权限");
    expect(zh.listSeparator).toBe("、");
  });

  it("英文插值函数与映射输出正确", () => {
    const en = ADMIN_I18N.en.audit;
    expect(en.title).toBe("Audit Log");
    expect(en.intro).toContain("records only admin actions that actually happened");
    expect(en.matrixDesc("Database (migration 068)")).toBe(
      "Same data as the server-side auth (lib/auth.ts); source: Database (migration 068). Edit it on the “Role Permissions” page — changes take effect immediately.",
    );
    expect(en.matrixDesc("Code defaults")).toContain("source: Code defaults");
    expect(en.logsTitle(42)).toBe("Audit Log (42 total)");
    expect(en.matrixRowPart("Dashboard", "Read/Write")).toBe("Dashboard (Read/Write)");
    expect(en.matrixRowPart("Audit Log", "Read-only")).toBe("Audit Log (Read-only)");
    expect(en.roleCell("Super Admin", "super_admin")).toBe("Super Admin (super_admin)");
    expect(en.entityLabels.platforms).toBe("Platforms");
    expect(en.entityLabels.platform_review_replies).toBe("Review Replies");
    expect(en.entityLabels.leaderboard_overrides).toBe("Leaderboard Overrides");
    expect(en.entityLabels.affiliate_events).toBe("Affiliate Events");
    expect(en.entityLabels.system_settings).toBe("System Settings");
    expect(en.moduleLabels.dashboard).toBe("Dashboard");
    expect(en.moduleLabels.audit).toBe("Audit Log");
    expect(en.noPermission).toBe("No permissions");
    expect(en.listSeparator).toBe(", ");
  });
});
