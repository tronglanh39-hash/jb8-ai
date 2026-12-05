/**
 * 后台双语词典 wave ⑤ E 批（platformEvents：app/admin/platform-events/page.tsx）。
 * 注：tests/admin-i18n.test.ts 由其他 lane 持有，本 lane 测 platformEvents 分区用独立文件。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N } from "@/lib/admin-i18n";

describe("后台双语词典 wave ⑤ E 批（platformEvents：app/admin/platform-events/page.tsx）", () => {
  const SEC = {
    key: "platformEvents",
    strings: [
      "title", "intro", "brand", "type", "source", "publishedAt", "status",
      "pinned", "actions", "edit", "publish", "unpublish", "pin", "unpin",
      "del", "add", "save", "cancel", "saving", "saved", "notMigrated",
      "sourceDb", "loadFail", "retry", "empty", "allStatus", "allTypes",
      "draft", "published", "archived", "pinnedLabel", "brandPlaceholder",
      "slugLabel", "titleLabel", "summaryLabel", "eventTypeLabel",
      "sourceNameLabel", "sourceUrlLabel", "publishedAtLabel",
      "sortOrderLabel", "pinLabel", "newNote", "newFormTitle", "savedEdit",
      "publishedMsg", "unpublishedMsg", "pinnedMsg", "unpinnedMsg",
      "deletedMsg",
    ],
    functions: [
      "confirmDelete", "readonly", "createdBy", "editFormTitle", "editNote",
      "savedNew", "typeLabel",
    ],
  } as const;

  it("platformEvents 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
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

  it("中文文案与页面原值一致（抽查关键条目，含“无来源链接不发布”业务规则）", () => {
    const zh = ADMIN_I18N.zh.platformEvents;
    expect(zh.title).toBe("重大事件");
    expect(zh.intro).toBe(
      "平台详情页“平台动向”左列：人工编辑的重大事件。无来源链接不发布；发布/下架/置顶后详情页下一请求即见。改动记审计日志。",
    );
    expect(zh.notMigrated).toBe("数据来源：迁移 071 尚未应用，列表为空；请先应用迁移后再管理。");
    expect(zh.sourceDb).toBe("数据来源：数据库（迁移 071）");
    expect(zh.readonly("编辑")).toBe("仅有平台管理写权限的管理员可编辑；你当前是编辑，只能查看。");
    expect(zh.confirmDelete("上线公告")).toBe(
      "确定删除“上线公告”吗？删除后前台立即不可见，且不可恢复。",
    );
    expect(zh.createdBy("admin", "2026-12-02T10:00:00")).toBe("录入 admin · 2026-12-02 10:00");
    expect(zh.createdBy(null, "2026-12-02T10:00:00")).toBe("录入 — · 2026-12-02 10:00");
    expect(zh.newFormTitle).toBe("新建事件（草稿）");
    expect(zh.editFormTitle(12, "binance")).toBe("编辑 #12（binance）");
    expect(zh.editNote("binance", "published", "admin")).toBe(
      "品牌 binance / 状态 published / 录入 admin。来源链接不可清空（已发布行清空会直接拒绝保存）。",
    );
    expect(zh.savedNew(7)).toBe("事件已新建（草稿，id=7）。");
    expect(zh.typeLabel("listing")).toBe("上线");
    expect(zh.typeLabel("security_incident")).toBe("安全事件");
    expect(zh.typeLabel("unknown_type")).toBe("unknown_type");
  });

  it("英文插值函数输出正确（含“无来源链接不发布”同等含义）", () => {
    const en = ADMIN_I18N.en.platformEvents;
    expect(en.intro).toContain("No source link, no publish.");
    expect(en.readonly("Editor")).toBe(
      "Only admins with platform write access can edit. You are Editor (read-only).",
    );
    expect(en.confirmDelete("Listing")).toBe(
      "Delete “Listing”? It will disappear from the site immediately and cannot be recovered.",
    );
    expect(en.createdBy("admin", "2026-12-02T10:00:00")).toBe("By admin · 2026-12-02 10:00");
    expect(en.newFormTitle).toBe("New event (Draft)");
    expect(en.editFormTitle(12, "binance")).toBe("Edit #12 (binance)");
    expect(en.editNote("binance", "published", "admin")).toBe(
      "Brand binance / status published / by admin. The source URL cannot be cleared (clearing it on a published row is rejected).",
    );
    expect(en.savedNew(7)).toBe("Event created (draft, id=7).");
    expect(en.typeLabel("listing")).toBe("Listing");
    expect(en.typeLabel("security_incident")).toBe("Security incident");
    expect(en.typeLabel("unknown_type")).toBe("unknown_type");
  });
});
