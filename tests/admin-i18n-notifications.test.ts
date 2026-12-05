/**
 * 后台双语词典 wave ⑤ 第 2 批 G 组（notifications：app/admin/notifications/page.tsx）。
 * 注：tests/admin-i18n.test.ts 由其他 lane 持有，本 lane 测 notifications 分区用独立文件。
 * 通知标题/正文本身来自 D1 数据，不属 UI 迁移；类型枚举值与 D1 口径不动，typeName 只做 UI 层映射。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N } from "@/lib/admin-i18n";

describe("后台双语词典 wave ⑤ 第 2 批 G 组（notifications：app/admin/notifications/page.tsx）", () => {
  const SEC = {
    key: "notifications",
    strings: [
      "title", "intro", "broadcastTitle", "broadcastDesc", "broadcastConfirm",
      "manualTitle", "manualDesc", "scopeLabel", "scopeUser", "scopeBroadcast",
      "recipientLabel", "recipientPlaceholder", "broadcastRecipientPlaceholder",
      "broadcastRecipientHint", "recipientAriaBroadcast", "titleZhLabel",
      "titleEnLabel", "bodyZhLabel", "bodyEnLabel", "titleZhPlaceholder",
      "titleEnPlaceholder", "bodyZhPlaceholder", "bodyEnPlaceholder",
      "otherLangsTitle", "linkLabel", "linkPlaceholder", "reasonLabel",
      "reasonPlaceholder", "sending", "sendBroadcast", "sendNotification",
      "titleRequired", "bodyRequired", "reasonTooShort", "searchLabel",
      "typeLabel", "allTypes", "unreadOnly", "recordsTitlePlain", "recordsDesc",
      "colTime", "colUser", "colTitleBody", "colLocale", "colStatus", "read",
      "unread", "localeUnknown", "emptyTitle", "emptyDesc", "loadFailed",
    ],
    functions: [
      "otherTitleLabel", "otherBodyLabel", "recordsTitle", "sent", "typeName",
    ],
    // 英文占位文本身已是英文（titleEnPlaceholder / bodyEnPlaceholder），中英文值相同，不列入“英≠中”断言。
    sameInBothLocales: ["titleEnPlaceholder", "bodyEnPlaceholder"],
  } as const;

  it("notifications 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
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

  it("英文字符串与中文不同（不是中文复制；英文占位文本身已是英文的两键除外）", () => {
    for (const k of SEC.strings) {
      if ((SEC.sameInBothLocales as readonly string[]).includes(k)) continue;
      const zh = (ADMIN_I18N.zh[SEC.key] as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en[SEC.key] as unknown as Record<string, string>)[k];
      expect(en, `${SEC.key}.${k}`).not.toBe(zh);
    }
  });

  it("中文文案与页面原值一致（抽查关键条目，含校验文案与广播二次确认）", () => {
    const zh = ADMIN_I18N.zh.notifications;
    expect(zh.title).toBe("站内通知");
    expect(zh.intro).toBe(
      "用户收到的站内通知记录。封禁、积分/等级调整、帖子审核、举报处理等管理动作都会写一条通知，用户在前台铃铛里查看；这里可按用户、类型核查送达情况，也可手动发送通知。",
    );
    expect(zh.broadcastTitle).toBe("发送全站广播");
    expect(zh.broadcastDesc).toBe("这条通知将发给全部活跃用户，发送后不可撤回。确定发送吗？");
    expect(zh.broadcastConfirm).toBe("确认发送广播");
    expect(zh.manualDesc).toContain("中文 + 英文必填");
    expect(zh.titleRequired).toBe("标题（中文或英文）至少填写一种。");
    expect(zh.bodyRequired).toBe("正文（中文或英文）至少填写一种。");
    expect(zh.reasonTooShort).toBe("发送原因至少填写 2 个字（记审计）。");
    expect(zh.otherLangsTitle).toBe("其他 7 种语言标题/正文（可选：zh-TW / ja / ko / th / es / fr / ar）");
    expect(zh.emptyDesc).toBe(
      "当前筛选下没有通知记录；管理动作（封禁、积分调整、审核等）产生通知后会显示在这里。",
    );
    expect(zh.otherTitleLabel("ja")).toBe("标题（ja）");
    expect(zh.otherBodyLabel("ru")).toBe("正文（ru）");
    expect(zh.recordsTitle(12)).toBe("通知记录（共 12 条）");
    expect(zh.sent(3, 5, 0)).toBe("已发送 3/5 条（已记审计）。");
    expect(zh.sent(3, 5, 2)).toBe("已发送 3/5 条，其中 2 条因该语言无翻译回退英文并标注（已记审计）。");
    expect(zh.typeName("ban")).toBe("封禁");
    expect(zh.typeName("level_up")).toBe("升级");
    expect(zh.typeName("system")).toBe("系统");
    expect(zh.typeName("unknown_type")).toBe("unknown_type");
  });

  it("英文插值函数输出正确", () => {
    const en = ADMIN_I18N.en.notifications;
    expect(en.intro).toContain("read from the bell icon");
    expect(en.broadcastDesc).toContain("cannot be recalled");
    expect(en.manualDesc).toContain("Chinese + English are required");
    expect(en.otherTitleLabel("ja")).toBe("Title (ja)");
    expect(en.otherBodyLabel("ru")).toBe("Body (ru)");
    expect(en.recordsTitle(12)).toBe("Notification Records (12 total)");
    expect(en.sent(3, 5, 0)).toBe("Sent 3/5 (audit-logged).");
    expect(en.sent(3, 5, 2)).toBe("Sent 3/5, of which 2 fell back to English (no translation for that language) (audit-logged).");
    expect(en.typeName("ban")).toBe("Ban");
    expect(en.typeName("level_up")).toBe("Level up");
    expect(en.typeName("system")).toBe("System");
    expect(en.typeName("unknown_type")).toBe("unknown_type");
  });
});
