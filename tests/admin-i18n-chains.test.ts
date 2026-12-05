/**
 * 后台双语词典 wave ⑤ 第 3 批 O 组（chains：app/admin/chains/page.tsx）。
 * 注：tests/admin-i18n.test.ts 由其他 lane（⑤-L）持有，本 lane 测 chains 分区用独立文件。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N } from "@/lib/admin-i18n";

describe("后台双语词典 wave ⑤ 第 3 批 O 组（chains：app/admin/chains/page.tsx）", () => {
  const SEC = {
    key: "chains",
    strings: [
      "title", "intro", "loadFailed", "dirtyNotice", "discardBtn", "discardedMsg",
      "sectionTitle", "sectionDesc", "sectionDescLoaded", "logsTitle", "addBtn",
      "allConfigured", "addChainLabel", "selectChainPlaceholder", "chainNameLabel",
      "chainNamePlaceholder", "statusLabel", "timeoutLabel", "cacheLabel",
      "apiKeyLabel", "apiKeyPlaceholder", "apiKeyHint", "apiKeyTitle",
      "dataSourceLabel", "dataSourcePlaceholder", "dataSourceHint", "rateLimitLabel",
      "rateLimitPlaceholder", "rateLimitPlaceholderRow", "rateLimitHint", "rpcLabel",
      "createBtn", "cancelBtn", "selectChainError", "fillNameError",
      "notConfiguredNote", "noData", "dataSourcePlaceholderRow", "dataSourceTitle",
      "rateLimitWord", "rateLimitUnit", "rateLimitTitle", "bothDefault",
      "dataSourceConfigured", "dataSourceDefault", "rateLimitConfigured",
      "rateLimitDefault", "tokenRestricted", "saveBtn", "saveDirtySuffix",
      "emptyLogsTitle", "emptyLogsDesc", "footnote",
    ],
    functions: [
      "sectionTitleWithCount", "unconfiguredMsg", "disableConfirm", "savedMsg",
      "createdMsg", "errorsText",
    ],
    arrays: ["mainHeaders", "logHeaders"],
  } as const;

  it("chains 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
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
      for (const k of SEC.arrays) {
        expect(Array.isArray(s[k]), `${locale}.${SEC.key}.${k}`).toBe(true);
        expect((s[k] as unknown[]).length, `${locale}.${SEC.key}.${k}`).toBeGreaterThan(0);
      }
    }
  });

  it("英文字符串与中文不同（不是中文复制；数字占位 60 例外，两语同值）", () => {
    for (const k of SEC.strings) {
      if (k === "rateLimitPlaceholderRow") continue;
      const zh = (ADMIN_I18N.zh[SEC.key] as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en[SEC.key] as unknown as Record<string, string>)[k];
      expect(en, `${SEC.key}.${k}`).not.toBe(zh);
    }
  });

  it("状态枚举映射键齐全（UI 层映射，D1 口径不动）", () => {
    for (const locale of ["zh", "en"] as const) {
      const s = ADMIN_I18N[locale].chains;
      expect(Object.keys(s.statusLabels).sort()).toEqual(["active", "degraded", "disabled"]);
      for (const v of Object.values(s.statusLabels)) expect(v.length).toBeGreaterThan(0);
    }
    expect(ADMIN_I18N.zh.chains.statusLabels).toEqual({ active: "正常", degraded: "降级", disabled: "停用" });
    expect(ADMIN_I18N.en.chains.statusLabels).toEqual({ active: "Active", degraded: "Degraded", disabled: "Disabled" });
  });

  it("表头数组齐全（主表 13 列、日志表 6 列）", () => {
    expect(ADMIN_I18N.zh.chains.mainHeaders).toEqual([
      "链", "名称", "状态", "超时(ms)", "缓存(s)", "近7天查询", "错误率", "平均延迟",
      "最近成功", "数据源/限速", "密钥引用名", "RPC 地址", "操作",
    ]);
    expect(ADMIN_I18N.en.chains.mainHeaders).toEqual([
      "Chain", "Name", "Status", "Timeout (ms)", "Cache (s)", "Queries (7d)",
      "Error rate", "Avg latency", "Last success", "Source / rate limit",
      "Key reference name", "RPC URLs", "Actions",
    ]);
    expect(ADMIN_I18N.zh.chains.logHeaders).toEqual(["时间", "链", "查询类型", "状态", "耗时(ms)", "来源"]);
    expect(ADMIN_I18N.en.chains.logHeaders).toEqual(["Time", "Chain", "Query type", "Status", "Latency (ms)", "Source"]);
  });

  it("中文文案与页面原值一致（抽查关键条目）", () => {
    const zh = ADMIN_I18N.zh.chains;
    expect(zh.title).toBe("区块链 API");
    expect(zh.intro).toBe(
      "管理多链数据源、状态与调用日志。已扩展到 21 条链；未接通的链状态为停用且不在前台选择器里显示。API Key 只放服务端环境变量，此处只填 Secret 引用名（如 ETHERSCAN_API_KEY），不得填密钥值；只做用户主动查询。",
    );
    expect(zh.loadFailed).toBe("加载失败");
    expect(zh.sectionDesc).toBe(
      "健康列（错误率/平均延迟/最近成功）来自 browser_query_logs 真实查询记录；无查询的链显示“暂无数据”，不编造。",
    );
    expect(zh.sectionDescLoaded).toBe(
      "健康列（错误率/平均延迟/最近成功）来自 browser_query_logs 真实查询记录；无查询的链显示“暂无数据”，不编造。数据源与限速可在本页按行改（迁移 067），留空 = 用代码默认（CHAIN_METAS.source / RATE_LIMIT_PER_MIN），保存后下次查询即生效（配置缓存 60 秒）。",
    );
    expect(zh.footnote).toBe(
      "真实链上数据必须标注数据来源 / 更新时间，不可用模拟数据冒充真实结果。密钥见 .env.example，由用户提供真实 Key 后填入服务端环境变量。",
    );
    expect(zh.sectionTitleWithCount(21)).toBe("多链数据源 / 状态 / 近 7 天查询（共 21 条）");
    expect(zh.unconfiguredMsg(2, "ETH、BTC")).toBe("尚有 2 条链未在 D1 配置：ETH、BTC。");
    expect(zh.disableConfirm("ETH")).toBe("确定停用 ETH 链吗？停用后前台浏览器不再提供该链查询（已查数据不受影响）。");
    expect(zh.savedMsg("ETH")).toBe("ETH 配置已保存。");
    expect(zh.createdMsg("ETH")).toBe("ETH 链配置已新增。");
    expect(zh.errorsText("1.5", 3)).toBe("1.5%（3 次错）");
    expect(zh.apiKeyTitle).toBe("只填服务端 Secret 的引用名（大写字母/数字/下划线），绝不填密钥值");
    expect(zh.rateLimitPlaceholderRow).toBe("60");
  });

  it("英文插值函数输出正确", () => {
    const en = ADMIN_I18N.en.chains;
    expect(en.sectionTitleWithCount(21)).toBe("Multi-chain sources / status / last 7 days queries (21 total)");
    expect(en.unconfiguredMsg(2, "ETH, BTC")).toBe("2 chain(s) not yet configured in D1: ETH, BTC.");
    expect(en.disableConfirm("ETH")).toBe(
      "Disable the ETH chain? The front-end browser will no longer offer queries for this chain (already fetched data is unaffected).",
    );
    expect(en.savedMsg("ETH")).toBe("ETH config saved.");
    expect(en.createdMsg("ETH")).toBe("ETH chain config added.");
    expect(en.errorsText("1.5", 3)).toBe("1.5% (3 errors)");
  });
});
