/**
 * 后台双语词典 wave ③ B 批（users：app/admin/users/page.tsx）。
 * 注：tests/admin-i18n.test.ts 由 SEO lane 持有，本 lane 测 users 分区用独立文件。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N, getAdminDict } from "@/lib/admin-i18n";

describe("后台双语词典 wave ③ B 批（users：app/admin/users/page.tsx）", () => {
  const SEC = {
    key: "users",
    strings: [
      "pageTitle", "pageIntro", "tabAdmin", "tabUser", "tabBans", "tabDeletion",
      "addAdminBtn", "formEmail", "formDisplayName", "formInitPassword", "formRole",
      "createBtn", "cancelBtn", "resetNewPassword", "resetConfirmPassword", "resetNote",
      "confirmResetBtn", "sectionAdmins", "colName", "colStatus", "colMfa", "colLastLogin",
      "colActions", "statusEnabled", "statusDisabled", "mfaBound", "mfaUnbound",
      "resetPasswordBtn", "revokeMfaBtn", "revokeSessionsBtn", "deleteBtn",
      "emptyAdminsTitle", "emptyAdminsDesc", "loadFailed", "okAdminCreated",
      "okAdminDeleted", "okFrontUserUpdated", "errPasswordWeak", "errPasswordMismatch",
      "trendTitle", "trendSource", "newUsersLabel", "providerTitle", "providerSource",
      "donutCenterUsers", "statusTitle", "statusSource", "userStatusNormal", "colUser",
      "colLoginMethod", "colRegisteredAt", "emptyUsersTitle", "emptyUsersDesc",
      "loginConfigTitle", "loginConfigDesc", "colConfigStatus", "colDesc", "googleOAuth",
      "telegramLogin", "emailPassword", "configured", "notConfigured", "emailEnabled",
      "googleConfiguredDesc", "googleNotConfiguredDesc", "telegramConfiguredDesc",
      "telegramNotConfiguredDesc", "emailDesc", "loginHistoryTitle", "loginHistoryDesc",
      "colTime", "colAccount", "colIp", "emptyLoginTitle", "emptyLoginDesc",
      "sectionDeletionsDesc", "colAppliedAt", "colDelReason", "colReason", "colProcessed",
      "accountStatusPrefix", "resolveReasonPrefix", "resolveNoteLabel",
      "resolveNotePlaceholder", "approveBtn", "rejectBtn", "emptyDeletionTitle",
      "emptyDeletionDesc", "processBtn", "bansUserTitle", "bansUserDesc", "bansIpTitle",
      "bansIpDesc", "colUserId", "colExpires", "colOperator", "colIpHash", "permanent",
      "banActive", "banRevoked", "emptyUserBansTitle", "emptyUserBansDesc",
      "emptyIpBansTitle", "emptyIpBansDesc", "footerNote",
    ],
    functions: [
      "sectionAdminsCount", "sectionUsersCount", "sectionDeletionsCount",
      "bansUserCount", "bansIpCount", "resetTitle", "resolveTitle", "confirmSetRole",
      "okSetRole", "okSetStatus", "okPasswordReset", "okMfaRevoked",
      "okSessionsRevoked", "okDeletionApproved", "okDeletionRejected",
      "confirmEnableAdmin", "confirmDisableAdmin", "confirmRevokeMfa",
      "confirmRevokeSessions", "confirmDeleteAdmin", "confirmDisableFrontUser",
      "confirmEnableFrontUser", "confirmApproveDeletion",
    ],
    records: ["providerLabels", "delStatusLabels"],
  } as const;

  /** 中英同形的缩写/品牌名（MFA、IP、Google OAuth），英文不是翻译、是同一写法。 */
  const IDENTICAL_OK = ["colMfa", "colIp", "googleOAuth"];

  it("users 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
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
    }
  });

  it("英文字符串与中文不同（不是中文复制；缩写/品牌名除外）", () => {
    for (const k of SEC.strings) {
      if ((IDENTICAL_OK as readonly string[]).includes(k)) continue;
      const zh = (ADMIN_I18N.zh[SEC.key] as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en[SEC.key] as unknown as Record<string, string>)[k];
      expect(en, `${SEC.key}.${k}`).not.toBe(zh);
    }
  });

  it("映射记录中英文键一一对应", () => {
    for (const k of SEC.records) {
      const zh = Object.keys(ADMIN_I18N.zh.users[k]).sort();
      const en = Object.keys(ADMIN_I18N.en.users[k]).sort();
      expect(en, `${SEC.key}.${k}`).toEqual(zh);
    }
  });

  it("中文文案与页面原值一致（抽查关键条目）", () => {
    const zh = ADMIN_I18N.zh.users;
    expect(zh.pageTitle).toBe("用户与登录");
    expect(zh.tabAdmin).toBe("管理员账号");
    expect(zh.addAdminBtn).toBe("+ 新增管理员");
    expect(zh.formInitPassword).toBe("初始密码（至少 8 位，含字母数字）");
    expect(zh.emptyAdminsDesc).toBe("当前账号无权查看（仅超级管理员），或尚未创建管理员账号。");
    expect(zh.loginConfigDesc).toBe("实时读服务端环境变量（只判断是否配置，不展示密钥值）；密钥由用户在服务端环境变量里配置。");
    expect(zh.footerNote).toBe("密钥只放服务端环境变量，绝不写入前端代码或提交到仓库。");
    expect(zh.providerLabels).toEqual({ google: "Google", telegram: "Telegram", email: "邮箱" });
    expect(zh.delStatusLabels).toEqual({ pending: "待处理", approved: "已通过", rejected: "已驳回" });
    expect(zh.sectionAdminsCount(3)).toBe("管理员（共 3 人）");
    expect(zh.bansIpCount(0)).toBe("IP 封禁（0 条）");
    expect(zh.resetTitle("a@b.c")).toBe("重置密码：a@b.c");
    expect(zh.okSetStatus("a@b.c", true)).toBe("a@b.c 已启用。");
    expect(zh.okSetStatus("a@b.c", false)).toBe("a@b.c 已禁用。");
    expect(zh.okSessionsRevoked("a@b.c", 5)).toBe("a@b.c 的全部会话已撤销（共 5 个）。");
    expect(zh.confirmSetRole("a@b.c", "运营")).toBe("确定把 a@b.c 的角色改为 运营 吗？改角色立即生效，该操作记审计日志。");
  });

  it("英文插值函数输出正确", () => {
    const en = ADMIN_I18N.en.users;
    expect(en.sectionAdminsCount(3)).toBe("Admins (3)");
    expect(en.sectionUsersCount(12)).toBe("Registered users (12)");
    expect(en.sectionDeletionsCount(2)).toBe("Deletion requests (2)");
    expect(en.okSetStatus("a@b.c", true)).toBe("a@b.c has been enabled.");
    expect(en.okSetStatus("a@b.c", false)).toBe("a@b.c has been disabled.");
    expect(en.okSessionsRevoked("a@b.c", 5)).toBe("All sessions for a@b.c have been revoked (5 in total).");
    expect(en.providerLabels).toEqual({ google: "Google", telegram: "Telegram", email: "Email" });
    expect(en.delStatusLabels).toEqual({ pending: "Pending", approved: "Approved", rejected: "Rejected" });
  });

  it("角色名展示复用顶层 roles 区（不另造角色名翻译）", () => {
    expect(getAdminDict("zh").roles).toEqual({
      super_admin: "超级管理员",
      operator: "运营",
      ad_operator: "广告运营",
      editor: "编辑",
      analyst: "分析员（只读）",
    });
    expect(getAdminDict("en").roles).toEqual({
      super_admin: "Super Admin",
      operator: "Operator",
      ad_operator: "Ad Operator",
      editor: "Editor",
      analyst: "Analyst (read-only)",
    });
    // users 分区内无字符串型角色名键（另造角色名翻译才算违规）。
    // confirmSetRole / okSetRole 是函数型消息模板，角色名作参数传入、
    // 展示时走顶层 roles 区，不算另造翻译，故只拦字符串型条目。
    const users = ADMIN_I18N.zh.users as unknown as Record<string, unknown>;
    const keys = Object.keys(users);
    expect(
      keys.filter(
        (k) => k.toLowerCase().includes("role") && k !== "formRole" && typeof users[k] === "string",
      ),
    ).toEqual([]);
  });
});
