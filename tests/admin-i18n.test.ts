/**
 * 后台双语词典（2026-12-02，框架 + 菜单先行）：中英文菜单覆盖全部一级菜单
 * slug；非法语言回退中文；角色过滤口径（analyst 仅见总览类入口）。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_MENU, hasPermission } from "@/lib/admin";
import { ADMIN_I18N, getAdminDict, getAdminSharedDict } from "@/lib/admin-i18n";
import { toneFor } from "@/app/admin/ui";

const V38_SLUGS = [
  "content",
  "community",
  "notifications",
  "reviews",
  "display-overrides",
  "leaderboard",
  "popup",
  "platform-rewards",
  "tags",
];

describe("后台双语词典", () => {
  it("中英文菜单覆盖全部一级菜单 slug（ADMIN_MENU + V38）", () => {
    const slugs = [...ADMIN_MENU.map((m) => m.slug), ...V38_SLUGS];
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const locale of ["zh", "en"] as const) {
      for (const slug of slugs) {
        const t = ADMIN_I18N[locale].menu[slug];
        expect(t, `${locale}.${slug}`).toBeTruthy();
        expect(t.label.length).toBeGreaterThan(0);
        expect(t.description.length).toBeGreaterThan(0);
      }
    }
  });

  it("中英文菜单标签不同（英文不是中文复制）", () => {
    for (const slug of ["overview", "platforms", "ads", "settings"]) {
      expect(ADMIN_I18N.en.menu[slug].label).not.toBe(ADMIN_I18N.zh.menu[slug].label);
    }
  });

  it("getAdminDict 非法值回退中文", () => {
    expect(getAdminDict("xx").shell.logout).toBe("退出登录");
    expect(getAdminDict(null).shell.logout).toBe("退出登录");
    expect(getAdminDict("en").shell.logout).toBe("Sign out");
    expect(getAdminDict("zh").shell.logout).toBe("退出登录");
  });

  it("角色过滤口径：analyst 仅见总览类与无权限键菜单", () => {
    const visible = ADMIN_MENU.filter((m) => {
      if (!m.perm) return true;
      const perms = Array.isArray(m.perm) ? m.perm : [m.perm];
      return perms.some((p) => hasPermission("analyst", p));
    }).map((m) => m.slug);
    // evaluation 无 perm：读接口用裸 guard()（全体可读，写操作服务端仍按 platforms/write 门禁），故全体可见。
    expect(visible).toEqual(["overview", "users", "traffic", "risk-addresses", "evaluation", "roles"]);
  });

  it("角色过滤口径：editor 见趣站/文章/翻译/SEO 类菜单，不见广告与平台管理", () => {
    const visible = ADMIN_MENU.filter((m) => {
      if (!m.perm) return true;
      const perms = Array.isArray(m.perm) ? m.perm : [m.perm];
      return perms.some((p) => hasPermission("editor", p));
    }).map((m) => m.slug);
    expect(visible).toContain("sites");
    expect(visible).toContain("articles");
    expect(visible).toContain("seo");
    expect(visible).not.toContain("ads");
    expect(visible).not.toContain("platforms");
    expect(visible).not.toContain("settings");
  });
});

describe("后台双语词典 shared 区（wave ①：ui / client / charts 共享件）", () => {
  const STRING_KEYS = [
    "dataSource",
    "noData",
    "noRecordsFiltered",
    "loading",
    "loadFailed",
    "reload",
    "confirmDelete",
    "cancel",
    "stagingReadOnly",
    "operationFailed",
    "toggleSwitch",
    "searchPlaceholder",
    "clearSearch",
    "prevPage",
    "nextPage",
    "unsavedTitle",
    "unsavedDesc",
    "discardChanges",
    "lineChart",
    "donutChart",
    "total",
  ] as const;

  it("中英文 shared 键齐全、字符串条目非空", () => {
    for (const locale of ["zh", "en"] as const) {
      const s = ADMIN_I18N[locale].shared;
      for (const k of STRING_KEYS) {
        expect(typeof s[k], `${locale}.shared.${k}`).toBe("string");
        expect(s[k].length, `${locale}.shared.${k}`).toBeGreaterThan(0);
      }
      for (const k of ["requestFailed", "toggleOn", "toggleOff", "pageInfo"] as const) {
        expect(typeof s[k], `${locale}.shared.${k}`).toBe("function");
      }
    }
  });

  it("英文 shared 字符串与中文不同（不是中文复制）", () => {
    for (const k of STRING_KEYS) {
      expect(ADMIN_I18N.en.shared[k], `shared.${k}`).not.toBe(ADMIN_I18N.zh.shared[k]);
    }
  });

  it("函数型条目插值正确", () => {
    expect(ADMIN_I18N.zh.shared.requestFailed(404)).toBe("请求失败（HTTP 404）");
    expect(ADMIN_I18N.en.shared.requestFailed(404)).toBe("Request failed (HTTP 404)");
    expect(ADMIN_I18N.zh.shared.pageInfo(2, 5, 100)).toBe("第 2 / 5 页，共 100 条");
    expect(ADMIN_I18N.en.shared.pageInfo(2, 5, 100)).toBe("Page 2 of 5, 100 items");
    expect(ADMIN_I18N.zh.shared.toggleOn("启用")).toBe("启用：开");
    expect(ADMIN_I18N.en.shared.toggleOn("Enabled")).toBe("Enabled: On");
    expect(ADMIN_I18N.zh.shared.toggleOff("启用")).toBe("启用：关");
    expect(ADMIN_I18N.en.shared.toggleOff("Enabled")).toBe("Enabled: Off");
  });

  it("getAdminSharedDict 服务端（无 document）回退中文", () => {
    expect(getAdminSharedDict().shared.noData).toBe("暂无数据");
    expect(getAdminSharedDict().shared.cancel).toBe("取消");
  });

  it("ui / charts 共用同一条 noData（中文原值、英文译文各一）", () => {
    expect(ADMIN_I18N.zh.shared.noData).toBe("暂无数据");
    expect(ADMIN_I18N.en.shared.noData).toBe("No data");
  });
});

describe("后台双语词典 wave ②（6 个小页：setup / rolesPage / riskAddresses / articleNew / articleReview / articleKeywords）", () => {
  const SECTIONS = [
    {
      key: "setup",
      strings: ["loading", "closedTitle", "closedDesc", "goLogin", "title", "intro", "email", "displayName", "password", "confirmPassword", "passwordMismatch", "createFailed", "created", "submit"],
      functions: [] as const,
      records: [] as const,
    },
    {
      key: "rolesPage",
      strings: ["title", "intro", "module", "read", "write", "save", "reset", "saving", "saved", "sourceDb", "sourceCode", "locked", "loadFail", "empty", "unsavedChanges"],
      functions: ["readonly"] as const,
      records: ["roleLabels", "moduleLabels"] as const,
    },
    {
      key: "riskAddresses",
      strings: ["title", "intro", "address", "chain", "entity", "kind", "label", "source", "firstListed", "note", "sourceUrl", "actions", "edit", "del", "add", "save", "cancel", "saving", "saved", "notMigrated", "sourceDb", "loadFail", "empty"],
      functions: ["confirmDelete", "readonly"] as const,
      records: ["kindLabels"] as const,
    },
    {
      key: "articleNew",
      strings: ["title", "intro", "contentTitle", "saving", "saveDraft", "backToList"],
      functions: [] as const,
      records: [] as const,
    },
    {
      key: "articleReview",
      strings: ["loading", "loadFailed", "notFound", "intro", "approve", "reject", "backToEdit", "notInReview", "reviewSection", "commentLabel", "commentPlaceholder", "rejected", "reviewer", "verdict", "comment", "time", "verdictApproved", "verdictRejected"],
      functions: ["title", "approved", "recordsTitle"] as const,
      records: [] as const,
    },
    {
      key: "articleKeywords",
      strings: ["title", "intro", "loadFailed", "created", "updated", "statusUpdated", "deleted", "addTitle", "listTitleEmpty", "keyword", "language", "category", "volumeNote", "difficultyNote", "notePlaceholder", "addBtn", "saveEdit", "cancel", "filterLanguage", "allLanguages", "volume", "difficulty", "status", "actions", "edit", "del", "changeStatus"],
      functions: ["confirmDelete", "editTitle", "listTitle"] as const,
      records: ["statusLabels"] as const,
    },
  ] as const;

  it("6 个分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
    for (const sec of SECTIONS) {
      for (const locale of ["zh", "en"] as const) {
        const s = ADMIN_I18N[locale][sec.key] as Record<string, unknown>;
        expect(s, `${locale}.${sec.key}`).toBeTruthy();
        for (const k of sec.strings) {
          expect(typeof s[k], `${locale}.${sec.key}.${k}`).toBe("string");
          expect((s[k] as string).length, `${locale}.${sec.key}.${k}`).toBeGreaterThan(0);
        }
        for (const k of sec.functions) {
          expect(typeof s[k], `${locale}.${sec.key}.${k}`).toBe("function");
        }
        for (const k of sec.records) {
          expect(typeof s[k], `${locale}.${sec.key}.${k}`).toBe("object");
          expect(Object.keys(s[k] as Record<string, string>).length, `${locale}.${sec.key}.${k}`).toBeGreaterThan(0);
          for (const [rk, rv] of Object.entries(s[k] as Record<string, string>)) {
            expect(rv.length, `${locale}.${sec.key}.${k}.${rk}`).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const sec of SECTIONS) {
      for (const k of sec.strings) {
        const zh = (ADMIN_I18N.zh[sec.key] as Record<string, string>)[k];
        const en = (ADMIN_I18N.en[sec.key] as Record<string, string>)[k];
        expect(en, `${sec.key}.${k}`).not.toBe(zh);
      }
    }
  });

  it("映射记录中英文键一一对应", () => {
    for (const sec of SECTIONS) {
      for (const k of sec.records) {
        const zh = Object.keys((ADMIN_I18N.zh[sec.key] as unknown as Record<string, Record<string, string>>)[k]).sort();
        const en = Object.keys((ADMIN_I18N.en[sec.key] as unknown as Record<string, Record<string, string>>)[k]).sort();
        expect(en, `${sec.key}.${k}`).toEqual(zh);
      }
    }
  });

  it("函数型条目插值正确", () => {
    const zh = ADMIN_I18N.zh;
    const en = ADMIN_I18N.en;
    expect(zh.rolesPage.readonly("operator")).toBe("仅超级管理员可编辑矩阵；你当前是operator，只能查看。");
    expect(en.rolesPage.readonly("operator")).toBe("Only Super Admin can edit the matrix. You are operator (read-only).");
    expect(zh.riskAddresses.confirmDelete("0xabc")).toBe("确定删除 0xabc 吗？删除后该地址不再展示实体归属横幅。");
    expect(en.riskAddresses.confirmDelete("0xabc")).toBe("Delete 0xabc? The entity attribution banner will no longer show for this address.");
    expect(zh.riskAddresses.readonly("editor")).toBe("仅超级管理员可编辑；你当前是editor，只能查看。");
    expect(en.riskAddresses.readonly("editor")).toBe("Only Super Admin can edit. You are editor (read-only).");
    expect(zh.articleReview.title("hello-world")).toBe("审核文章：hello-world");
    expect(en.articleReview.title("hello-world")).toBe("Review article: hello-world");
    expect(zh.articleReview.approved("published")).toBe("审核通过，文章状态变为：published。");
    expect(en.articleReview.approved("published")).toBe("Approved. Article status is now: published.");
    expect(zh.articleReview.recordsTitle(3)).toBe("审核记录（共 3 条）");
    expect(en.articleReview.recordsTitle(3)).toBe("Review history (3)");
    expect(zh.articleKeywords.confirmDelete("btc")).toBe("删除关键词「btc」？");
    expect(en.articleKeywords.confirmDelete("btc")).toBe("Delete keyword “btc”?");
    expect(zh.articleKeywords.editTitle("btc")).toBe("编辑关键词：btc");
    expect(en.articleKeywords.editTitle("btc")).toBe("Edit keyword: btc");
    expect(zh.articleKeywords.listTitle(42)).toBe("关键词（共 42 条）");
    expect(en.articleKeywords.listTitle(42)).toBe("Keywords (42)");
  });

  it("风险地址种类中文标签与 lib 常量同值", () => {
    expect(ADMIN_I18N.zh.riskAddresses.kindLabels).toEqual({
      hot_wallet: "热钱包",
      hacker: "攻击者地址",
      operator: "运营方地址",
      treasury: "财库地址",
    });
  });
});

describe("后台双语词典 wave ④ SEO（8 页：seo 分区）", () => {
  const SECTIONS = [
    {
      key: "main",
      strings: ["title", "intro", "glossaryRequired", "statusFilterLabel", "targetFilterLabel", "all", "statsStatusTitle", "statsStatusSource", "statsLocaleTitle", "statsLocaleSource", "donutCenter", "colObject", "colField", "colLocales", "colSourceText", "colTranslatedText", "colStatus", "colTime", "colActions", "retry", "retrying", "retryRequestFailed", "noJobs", "jobsDesc", "glossaryDesc", "newTerm", "noteLabel", "notePlaceholder", "termPlaceholder", "protectedLabel", "saveEdit", "addTerm", "cancel", "colTerm", "colProtected", "colNote", "edit", "del", "noGlossary", "yes", "no", "modulesTitle", "modulesDesc", "enter", "langsTitle", "langsDesc", "fallbackNote"],
      functions: ["jobsTitle", "glossaryTitle", "editTerm", "glossaryUpdated", "glossaryAdded", "confirmDeleteGlossary", "glossaryDeleted", "retrySuccess", "retryFailed"] as const,
      records: ["jobStatusLabels", "moduleTitles", "moduleDescs"] as const,
    },
    {
      key: "keywords",
      strings: ["title", "intro", "generateTargets", "generating", "exportCsv", "created", "updated", "statusUpdated", "deleted", "exported", "addTitle", "keywordLabel", "languageLabel", "categoryLabel", "volumeLabel", "difficultyLabel", "notePlaceholder", "addBtn", "saveEdit", "cancel", "filterLanguage", "all", "pendingValue", "listDesc", "loading", "emptyTitle", "emptyDescFiltered", "emptyDescGeneral", "colKeyword", "colLanguage", "colCategory", "colVolume", "colDifficulty", "colStatus", "colMatrix", "colActions", "expand", "collapse", "edit", "del", "changeStatus", "matrixTitle", "matrixDesc", "generateForKeyword", "noMatrix", "colEngine", "colCountry", "colMatrixLanguage", "colDevice", "colDepth", "colFrequency", "colNote", "deviceNoDimension", "noteNotConnected", "noteNoDevice", "koNote", "jaNote"],
      functions: ["confirmDelete", "confirmGenerateOne", "confirmGenerateAll", "targetsGenerated", "editTitle", "listTitle", "pendingLabel", "pendingBankNote", "matrixSummary"] as const,
      records: ["statusLabels", "matrixNotes"] as const,
    },
    {
      key: "rankings",
      strings: ["title", "intro", "source", "trigger", "triggering", "exportRankings", "noEngineStats", "avgRank", "top10Share", "rankingsTitle", "rankingsDesc", "engineFilter", "languageFilter", "keywordFilter", "keywordPlaceholder", "allEngines", "allLanguages", "colKeyword", "colEngine", "colLocaleCountry", "colDevice", "colLastPosition", "colLastChecked", "emptyRankings", "emptyRankingsDesc", "goKeywords", "movementsTitle", "movementsDesc", "colTime", "colThreshold", "colDirection", "colFromTo", "directionEnter", "directionExit", "emptyMovements", "emptyMovementsDesc", "costsTitle", "costsDesc", "exportCosts", "totalCallsPrefix", "totalCallsSuffix", "totalCost", "colProvider", "colDate", "colCalls", "colCost", "emptyCosts", "emptyCostsDesc"],
      functions: ["confirmTrigger", "triggerDone", "statLine"] as const,
      records: [] as const,
    },
    {
      key: "engines",
      strings: ["title", "intro", "selectProviderFirst", "testFailed", "loading", "enginesTitle", "enginesDesc", "noEngines", "noEnginesDesc", "phase2Suffix", "mainProvider", "switchLabel", "selectPlaceholder", "switchBtn", "testBtn", "testing", "providersTitle", "providersDesc", "noProviders", "noProvidersDesc", "colProvider", "colKind", "colStatus", "colUsage", "colCost", "colLastError", "colActions", "enableBtn", "disableBtn", "faultTitle", "faultDesc", "retryConnection", "footnote", "noErrorDetail"],
      functions: ["confirmSwitch", "switched", "confirmEnableProvider", "confirmDisableProvider", "providerEnabled", "providerDisabled", "confirmTest", "testResult", "consecutiveFailures", "faultLine"] as const,
      records: ["statusLabels"] as const,
    },
    {
      key: "competitors",
      strings: ["title", "intro", "source", "domainRequired", "addTitle", "addDesc", "domainLabel", "domainPlaceholder", "labelLabel", "notesLabel", "notesPlaceholder", "addBtn", "listTitle", "listDesc", "statusFilter", "allStatuses", "statusActive", "statusInactive", "searchLabel", "searchPlaceholder", "colDomain", "colLabel", "colAppearances", "colAvgPosition", "colArticles", "colFirstSeen", "colStatus", "colActions", "detailBtn", "emptyTitle", "emptyDesc", "closeDetail", "editNotesLabel", "excludeReasonPlaceholder", "notesPlaceholderEdit", "saveLabel", "colArticleTitle", "colUrl", "colWordCount", "colFirstKeyword", "colFetchedAt", "emptyDetailTitle", "emptyDetailDesc", "statusEnabled", "statusDisabled", "excludeReasonRequired", "labelAll"],
      functions: ["domainAdded", "labelUpdated", "detailTitle", "detailDesc"] as const,
      records: ["labelLabels"] as const,
    },
    {
      key: "competitorArticles",
      strings: ["title", "intro", "source", "refreshBtn", "refreshed", "refreshFailed", "listTitle", "listDesc", "domainIdLabel", "domainIdPlaceholder", "keywordLabel", "keywordPlaceholder", "topicLabel", "topicPlaceholder", "colTitle", "colDomain", "colWordCount", "colFirstKeyword", "colFetchedAt", "colActions", "detailBtn", "emptyTitle", "emptyDesc", "closeDetail", "headingsTitle", "noHeadings", "topicsTitle", "descTitle", "imagesTitle", "noImages", "compareTitle", "noPeers", "comparePrefix"],
      functions: ["detailTitle", "metaLine", "internalLinks", "externalLinks", "peerWords", "compareNote"] as const,
      records: [] as const,
    },
    {
      key: "opportunities",
      strings: ["title", "intro", "gapFilter", "statusFilter", "all", "dropReasonRequired", "listDesc", "loading", "emptyTitle", "emptyDesc", "colGap", "colTitle", "colScore", "colStatus", "colSource", "colActions", "collapse", "detailBtn", "detailTitle", "outlineTitle", "sourcesTitle", "adoptBtn", "dropReasonLabel", "dropReasonPlaceholder", "dropBtn"],
      functions: ["confirmAdopt", "adopted", "confirmDrop", "dropped", "listTitle", "detailDesc", "detailMeta"] as const,
      records: ["gapLabels", "statusLabels"] as const,
    },
    {
      key: "originality",
      strings: ["title", "intro", "source", "thresholdNote", "phase2Note", "selectRecordFirst", "reviewApproved", "reviewRejected", "queueTitle", "queueDesc", "languageLabel", "runCheck", "running", "viewResults", "emptyQueue", "emptyQueueDesc", "resultDesc", "emptyReport", "emptyReportDesc", "overallRisk", "colCheck", "colScore", "colRisk", "colMatches", "colThreshold", "comparePrefix", "thresholdDefault", "reviewTitle", "reviewDesc", "recordLabel", "verdictLabel", "verdictApproved", "verdictRejected", "commentLabel", "requiredSuffix", "commentPlaceholder", "submitReview", "historyTitle", "historyDesc", "colLanguage", "colCheckedAt", "colOverallRisk", "colPassed", "passedYes", "passedNo", "colArticle", "colCategory", "colUpdated", "colActions"],
      functions: ["checkDone", "resultTitle", "queueTotal", "checkedAt", "recordOption"] as const,
      records: ["checkTypeLabels", "riskLabels"] as const,
    },
  ] as const;

  /** 中英同值是合法的（域名占位与 URL 表头无中文可译），不等断言排除这两项。 */
  const SAME_OK = new Set(["competitors.domainPlaceholder", "competitors.colUrl"]);

  it("8 个子分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
    for (const sec of SECTIONS) {
      for (const locale of ["zh", "en"] as const) {
        const s = ADMIN_I18N[locale].seo[sec.key] as Record<string, unknown>;
        expect(s, `${locale}.seo.${sec.key}`).toBeTruthy();
        for (const k of sec.strings) {
          expect(typeof s[k], `${locale}.seo.${sec.key}.${k}`).toBe("string");
          expect((s[k] as string).length, `${locale}.seo.${sec.key}.${k}`).toBeGreaterThan(0);
        }
        for (const k of sec.functions) {
          expect(typeof s[k], `${locale}.seo.${sec.key}.${k}`).toBe("function");
        }
        for (const k of sec.records) {
          expect(typeof s[k], `${locale}.seo.${sec.key}.${k}`).toBe("object");
          expect(Object.keys(s[k] as Record<string, string>).length, `${locale}.seo.${sec.key}.${k}`).toBeGreaterThan(0);
          for (const [rk, rv] of Object.entries(s[k] as Record<string, string>)) {
            expect(rv.length, `${locale}.seo.${sec.key}.${k}.${rk}`).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it("英文字符串与中文不同（不是中文复制；同值项除外）", () => {
    for (const sec of SECTIONS) {
      for (const k of sec.strings) {
        if (SAME_OK.has(`${sec.key}.${k}`)) continue;
        const zh = (ADMIN_I18N.zh.seo[sec.key] as unknown as Record<string, string>)[k];
        const en = (ADMIN_I18N.en.seo[sec.key] as unknown as Record<string, string>)[k];
        expect(en, `seo.${sec.key}.${k}`).not.toBe(zh);
      }
    }
  });

  it("映射记录中英文键一一对应、值不同", () => {
    for (const sec of SECTIONS) {
      for (const k of sec.records) {
        const zh = (ADMIN_I18N.zh.seo[sec.key] as unknown as Record<string, Record<string, string>>)[k];
        const en = (ADMIN_I18N.en.seo[sec.key] as unknown as Record<string, Record<string, string>>)[k];
        expect(Object.keys(en).sort(), `seo.${sec.key}.${k}`).toEqual(Object.keys(zh).sort());
        for (const rk of Object.keys(zh)) {
          expect(en[rk], `seo.${sec.key}.${k}.${rk}`).not.toBe(zh[rk]);
        }
      }
    }
  });

  it("函数型条目插值正确", () => {
    const zh = ADMIN_I18N.zh.seo;
    const en = ADMIN_I18N.en.seo;
    expect(zh.main.jobsTitle(3)).toBe("翻译任务（共 3 条）");
    expect(en.main.jobsTitle(3)).toBe("Translation jobs (3)");
    expect(zh.main.glossaryTitle(5)).toBe("术语表（受保护术语，翻译时不得改动，共 5 条）");
    expect(en.main.glossaryTitle(5)).toBe("Glossary (protected terms, never changed in translation, 5 total)");
    expect(zh.main.editTerm("BTC")).toBe("编辑术语：BTC（术语名不可改）");
    expect(en.main.editTerm("BTC")).toBe("Edit term: BTC (name cannot be changed)");
    expect(zh.main.confirmDeleteGlossary("BTC")).toBe("确定删除术语「BTC」吗？删除后翻译时不再保护该词（改动记审计）。");
    expect(en.main.confirmDeleteGlossary("BTC")).toBe("Delete term “BTC”? It will no longer be protected in translation (audit-logged).");
    expect(zh.main.retrySuccess("done")).toBe("翻译任务已重试成功（状态：done）。");
    expect(en.main.retrySuccess("done")).toBe("Translation job retried successfully (status: done).");
    expect(zh.main.retryFailed(404)).toBe("重试失败（HTTP 404）");
    expect(en.main.retryFailed(404)).toBe("Retry failed (HTTP 404)");
    expect(zh.keywords.confirmDelete("btc")).toBe("删除关键词「btc」？删除后其监控目标行不再生成，已有目标行须另行处理。");
    expect(en.keywords.confirmDelete("btc")).toBe("Delete keyword “btc”? Its monitoring target rows will no longer be generated; existing rows need separate handling.");
    expect(zh.keywords.targetsGenerated(2, 1)).toBe("目标行已生成：新建 2 行，跳过 1 行（已存在）。");
    expect(en.keywords.targetsGenerated(2, 1)).toBe("Target rows generated: 2 created, 1 skipped (already exist).");
    expect(zh.keywords.pendingBankNote("fr")).toBe("fr 词库待补齐：现状库无该语言词，待按词库规则补齐（每语言组 6 主题 × 5 词）后生成目标行。");
    expect(en.keywords.pendingBankNote("fr")).toBe("fr keyword bank pending: no words in this language yet; target rows will be generated after the bank is filled per the bank rules (6 topics × 5 words per language group).");
    expect(zh.keywords.matrixSummary("btc", "en", 4, ["google", "bing", "yahoo", "duckduckgo"], "global")).toBe("关键词「btc」（en）共 4 个组合：google、bing、yahoo、duckduckgo，国家 global，设备 desktop，深度 TOP10，频率 weekly。");
    expect(en.keywords.matrixSummary("btc", "en", 4, ["google", "bing", "yahoo", "duckduckgo"], "global")).toBe("Keyword “btc” (en): 4 combinations — google, bing, yahoo, duckduckgo, country global, device desktop, depth TOP10, frequency weekly.");
    expect(zh.rankings.triggerDone(3, 1, 4)).toBe("快照触发完成：成功 3 个，未接入跳过 1 个，共 4 个目标。");
    expect(en.rankings.triggerDone(3, 1, 4)).toBe("Snapshot triggered: 3 succeeded, 1 skipped (not connected), 4 targets in total.");
    expect(zh.rankings.statLine(10, 8, 5)).toBe("目标 10 · 已排 8 · TOP10 5");
    expect(en.rankings.statLine(10, 8, 5)).toBe("Targets 10 · Ranked 8 · TOP10 5");
    expect(zh.engines.testResult("Google", "已接入", "")).toBe("Google 连通性：已接入。预估费用：$0。");
    expect(en.engines.testResult("Google", "Connected", "")).toBe("Google connectivity: Connected. Estimated cost: $0.");
    expect(zh.engines.testResult("Google", "故障", "timeout")).toBe("Google 连通性：故障（timeout）。预估费用：$0。");
    expect(en.engines.testResult("Google", "Fault", "timeout")).toBe("Google connectivity: Fault (timeout). Estimated cost: $0.");
    expect(zh.engines.faultLine("SerpApi", "故障", "timeout", 3)).toBe("SerpApi（故障）：timeout，连续失败 3 次");
    expect(en.engines.faultLine("SerpApi", "Fault", "timeout", 3)).toBe("SerpApi (Fault): timeout; failed 3 times in a row");
    expect(zh.engines.consecutiveFailures(3)).toBe("（连续失败 3 次）");
    expect(en.engines.consecutiveFailures(3)).toBe("(3 consecutive failures)");
    expect(zh.competitors.detailDesc("2026-01-01", 12, 5)).toBe("首次出现 2026-01-01 · 出现 12 次 · 文章 5 篇");
    expect(en.competitors.detailDesc("2026-01-01", 12, 5)).toBe("First seen 2026-01-01 · 12 appearances · 5 articles");
    expect(zh.competitorArticles.metaLine("1200", "btc", "2026-01-01")).toBe("字数 1200 · 首次关键词 btc · 抓取时间 2026-01-01");
    expect(en.competitorArticles.metaLine("1200", "btc", "2026-01-01")).toBe("Words 1200 · First keyword btc · Fetched 2026-01-01");
    expect(zh.competitorArticles.peerWords(300)).toBe("（300 字）");
    expect(en.competitorArticles.peerWords(300)).toBe("(300 words)");
    expect(zh.opportunities.adopted("BTC 测评", "t123")).toBe("已采纳「BTC 测评」，选题 ID：t123（已记审计）。");
    expect(en.opportunities.adopted("BTC 测评", "t123")).toBe("Adopted “BTC 测评”, topic ID: t123 (audit-logged).");
    expect(zh.opportunities.detailMeta("快照", "待处理", "")).toBe("来源：快照 · 状态：待处理");
    expect(en.opportunities.detailMeta("snapshot", "Pending", "")).toBe("Source: snapshot · Status: Pending");
    expect(zh.opportunities.detailMeta("快照", "已采纳", "t1")).toBe("来源：快照 · 状态：已采纳 · 选题：t1");
    expect(en.opportunities.detailMeta("snapshot", "Adopted", "t1")).toBe("Source: snapshot · Status: Adopted · Topic: t1");
    expect(zh.originality.checkDone("btc-review", "en")).toBe("检测完成：btc-review（en）");
    expect(en.originality.checkDone("btc-review", "en")).toBe("Check complete: btc-review (en)");
    expect(zh.originality.queueTotal(7)).toBe("队列共 7 篇待审文章");
    expect(en.originality.queueTotal(7)).toBe("7 articles awaiting review in the queue");
    expect(zh.originality.recordOption("竞品文字相似度", "低风险")).toBe("竞品文字相似度（低风险）");
    expect(en.originality.recordOption("Competitor text similarity", "Low risk")).toBe("Competitor text similarity (Low risk)");
  });

  it("中文状态值标签与 lib 常量同值（关键词/引擎/机会/原创）", () => {
    expect(ADMIN_I18N.zh.seo.keywords.statusLabels).toEqual({ active: "启用", paused: "暂停", archived: "归档" });
    expect(ADMIN_I18N.zh.seo.engines.statusLabels).toEqual({
      connected: "已接入",
      not_connected: "未接入",
      retired: "已退役",
      not_applicable: "不适用",
      degraded: "不稳定",
      failed: "故障",
      pending_phase2: "二期待接入",
    });
    expect(ADMIN_I18N.zh.seo.opportunities.gapLabels).toEqual({
      unanswered_question: "未回答问题",
      missing_data: "缺少的数据",
      missing_regional_guide: "缺少的地区指南",
      incomplete_review: "不完整的品牌测评",
    });
    expect(ADMIN_I18N.zh.seo.opportunities.statusLabels).toEqual({ new: "待处理", adopted: "已采纳", dropped: "已丢弃" });
    expect(ADMIN_I18N.zh.seo.originality.riskLabels).toEqual({ low: "低风险", medium: "中风险", high: "高风险", block: "拦截" });
  });

  it("新增英文状态值与中文同色（toneFor）", () => {
    expect(toneFor("Pending")).toBe("amber");
    expect(toneFor("Completed")).toBe("green");
    expect(toneFor("Failed")).toBe("red");
    expect(toneFor("Proofread")).toBe("green");
    expect(toneFor("Connected")).toBe("green");
    expect(toneFor("Not connected")).toBe("zinc");
    expect(toneFor("Retired")).toBe("zinc");
    expect(toneFor("Not applicable")).toBe("zinc");
    expect(toneFor("Unstable")).toBe("amber");
    expect(toneFor("Fault")).toBe("red");
    expect(toneFor("Pending phase 2")).toBe("amber");
    expect(toneFor("Adopted")).toBe("green");
    expect(toneFor("Dropped")).toBe("red");
  });
});


describe("后台双语词典 wave ③ A 批（content：app/admin/content/page.tsx）", () => {
  const SEC = {
    key: "content",
    strings: [
      "title", "intro", "tabTexts", "tabNav", "tabLayouts", "tabBrand", "loadFailed",
      "textsListTitle", "colPage", "colKey", "colLanguage", "colContent", "colStatus",
      "colUpdatedBy", "colActions", "filterPage", "filterLanguage", "filterStatus",
      "allPages", "allLanguages", "all", "draft", "published", "searchPlaceholder",
      "addText", "exportCsv", "importCsv", "keyLabel", "keyPlaceholder", "keyHint",
      "saveAs", "saveAsDraftOpt", "saveAsPublishedOpt", "contentLabel", "saveDraft",
      "saveAndPublish", "save", "cancel", "keyCopyNote", "textsSectionDesc", "edit",
      "history", "del", "textsEmptyTitle", "textsEmptyDesc", "historyDesc",
      "histColTime", "histColActor", "histColAction", "histColBefore", "histColAfter",
      "rollbackToBefore", "closeHistory", "historyEmptyTitle", "historyEmptyDesc",
      "firstCreated", "errKeyRequired", "errNoRollback", "errImportEmpty", "okPublished",
      "okDraftSaved", "okDraftSavedShort", "okKeyCopyDowngraded", "okDeleted",
      "okRolledBack", "navListTitle", "addNav", "coreNavHint", "navNameLabel",
      "linkLabel", "linkPlaceholder", "linkHint", "devicesLabel", "devicesAll",
      "devicesPc", "devicesH5", "authLabel", "authAll", "authGuest", "authAuthed",
      "showOnSite", "saveNavEdit", "addNavSubmit", "navSectionDesc", "navColName",
      "colLink", "colOrder", "colVisible", "colDevices", "colAuth", "visible",
      "hidden", "authAllCell", "guestCell", "authedCell", "hide", "show",
      "navEmptyTitle", "navEmptyDesc", "footerNavTitle", "footerNavDesc",
      "confirmDeleteNavDesc", "errNavNameRequired", "okNavUpdated", "okNavAdded",
      "okNavMoved", "okNavDeleted", "layoutsListTitle", "layoutColModule",
      "layoutColOrder", "layoutColActions", "layoutsEmptyTitle", "layoutsEmptyDesc",
      "modulesTitle", "modulesDesc", "unknownAlertDesc", "dragHandleLabel",
      "dragHandleTitle", "unknownBadge", "hideOneClick", "allHidden", "hiddenModules",
      "publishBtn", "discardDraft", "rollbackPrev", "threeSteps", "previewTitle",
      "previewDevicePc", "previewDeviceH5", "previewEmpty", "previewNote",
      "confirmDiscardDraft", "confirmRollbackLayout", "okLayoutDiscarded",
      "okLayoutRolledBack", "scopeTitle", "scopeDesc", "scopeCarouselLabel",
      "scopeFeaturedLabel", "scopeFeaturedNote", "saveScope", "unsavedChanges",
      "saved", "okScopeSaved", "brandListTitle", "brandColSetting", "brandColValue",
      "brandTitle", "brandUploadNote", "logoUrlLabel", "logoUrlHint", "logoDarkLabel",
      "logoDarkHint", "logoIconLabel", "logoIconHint", "faviconLabel", "faviconHint",
      "urlFormatError", "logoPreviewAlt", "logoDarkPreviewAlt", "logoIconPreviewAlt",
      "faviconPreviewAlt", "logoPreviewNote", "brandPreviewNote", "animToggle",
      "animSpeedLabel", "animSpeedHint", "primaryColorLabel", "primaryColorHint",
      "buttonStyleLabel", "buttonRounded", "buttonPill", "buttonSquare",
      "radiusLabel", "fontLabel", "fontSystem", "fontSans", "fontSerif", "langTitle",
      "langDesc", "defaultLangLabel", "autoAdaptLabel", "fallbackLangLabel",
      "enabledLangLabel", "communityLangNote", "clearLangMemoryNote", "saveBrand",
      "unsavedBrand", "errAnimSpeed", "errPrimaryColor", "okBrandSaved",
    ],
    functions: [
      "editTitle", "textsSectionTitle", "historyTitle", "confirmDeleteText",
      "confirmRollback", "okImported", "navSectionTitle", "confirmDeleteNavTitle",
      "okNavToggled", "layoutMeta", "unknownAlertTitle", "previewHeader",
      "previewModule", "okLayoutDraft", "okLayoutPublished", "scopeCarouselSummary",
      "errUrlFormat",
    ],
    records: ["pageLabels", "urlLabels"],
  } as const;

  it("content 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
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

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const k of SEC.strings) {
      const zh = (ADMIN_I18N.zh[SEC.key] as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en[SEC.key] as unknown as Record<string, string>)[k];
      expect(en, `${SEC.key}.${k}`).not.toBe(zh);
    }
  });

  it("映射记录中英文键一一对应", () => {
    // 直接取分区属性，不经 Record 断言（同上，避 TS2352）。
    for (const k of SEC.records) {
      const zh = Object.keys(ADMIN_I18N.zh.content[k]).sort();
      const en = Object.keys(ADMIN_I18N.en.content[k]).sort();
      expect(en, `${SEC.key}.${k}`).toEqual(zh);
    }
  });

  it("文案键页面中文标签与页面原值一致", () => {
    expect(ADMIN_I18N.zh.content.pageLabels).toEqual({
      home: "首页",
      apps: "Web3 App",
      community: "趣社区",
      explorer: "浏览器",
      auth: "登录/注册",
      account: "用户中心",
      footer: "页脚",
      common: "通用",
      brand: "品牌页",
      legal: "法律页",
      popup: "弹窗广告",
      search: "站内搜索",
    });
    expect(ADMIN_I18N.en.content.pageLabels.apps).toBe("Web3 App");
    expect(ADMIN_I18N.en.content.pageLabels.community).toBe("Fun Community");
  });

  it("函数型条目插值正确", () => {
    const zh = ADMIN_I18N.zh.content;
    const en = ADMIN_I18N.en.content;
    expect(zh.editTitle("home", "hero_title", "zh-CN")).toBe("编辑文案：home:hero_title（zh-CN）");
    expect(en.editTitle("home", "hero_title", "zh-CN")).toBe("Edit copy: home:hero_title (zh-CN)");
    expect(zh.textsSectionTitle(42)).toBe("文案（共 42 条）");
    expect(en.textsSectionTitle(42)).toBe("Copy (42)");
    expect(zh.historyTitle("home:hero_title")).toBe("版本历史：home:hero_title");
    expect(en.historyTitle("home:hero_title")).toBe("Version history: home:hero_title");
    expect(zh.confirmDeleteText("home", "hero_title", "en")).toBe("确定删除文案 home:hero_title（en）吗？删除后前台回退到默认文案。");
    expect(en.confirmDeleteText("home", "hero_title", "en")).toBe("Delete copy home:hero_title (en)? The site will fall back to the default copy.");
    expect(zh.confirmRollback("abc")).toBe("回滚到该版本的值吗？将保存为草稿，需再点发布才生效。\nabc");
    expect(en.confirmRollback("abc")).toBe("Roll back to this version's value? It will be saved as a draft — publish it again to take effect.\nabc");
    expect(zh.okImported(3)).toBe("已导入 3 条文案。");
    expect(en.okImported(3)).toBe("Imported 3 copy entries.");
    expect(zh.navSectionTitle(5)).toBe("导航项（共 5 项）");
    expect(en.navSectionTitle(5)).toBe("Nav items (5)");
    expect(zh.confirmDeleteNavTitle("首页")).toBe("删除导航项「首页」？");
    expect(en.confirmDeleteNavTitle("首页")).toBe("Delete nav item “首页”?");
    expect(zh.okNavToggled("首页", false)).toBe("导航项「首页」已隐藏。");
    expect(en.okNavToggled("首页", true)).toBe("Nav item “首页” is now visible.");
    expect(zh.layoutMeta("2026-12-02 10:00:00", true, true)).toBe("已发布版本更新于 2026-12-02 10:00:00 · 有未发布草稿 · 有未保存的改动");
    expect(en.layoutMeta("2026-12-02 10:00:00", true, true)).toBe("Published version updated 2026-12-02 10:00:00 · unpublished draft exists · unsaved changes");
    expect(zh.unknownAlertTitle(2, "a、b")).toBe("发现 2 个未知模块（已下线，前台不渲染）：a、b");
    expect(en.unknownAlertTitle(2, "a、b")).toBe("Found 2 unknown modules (retired, not rendered on the site): a、b");
    expect(zh.previewHeader("home", "桌面 1440")).toBe("JB8.ai · home 页面预览（桌面 1440）");
    expect(en.previewHeader("home", "Desktop 1440")).toBe("JB8.ai · home page preview (Desktop 1440)");
    expect(zh.previewModule(1)).toBe("模块 1");
    expect(en.previewModule(1)).toBe("Module 1");
    expect(zh.okLayoutDraft("")).toBe("草稿已保存（未发布，前台不受影响）。");
    expect(en.okLayoutDraft("")).toBe("Draft saved (not published — the site is unaffected).");
    expect(zh.okLayoutPublished("")).toBe("排布已发布，前台即时生效。");
    expect(en.okLayoutPublished("")).toBe("Layout published — live on the site now.");
    expect(zh.scopeCarouselSummary([])).toBe("当前轮播不展示任何平台（轮播区隐藏）。");
    expect(en.scopeCarouselSummary([])).toBe("The carousel currently shows no platforms (the carousel is hidden).");
    expect(zh.scopeCarouselSummary(["cex", "dex"])).toBe("当前轮播包含 cex、dex。");
    expect(en.scopeCarouselSummary(["cex", "dex"])).toBe("The carousel currently includes cex, dex.");
    expect(zh.errUrlFormat("Logo 地址")).toBe("Logo 地址须为 http(s) URL 或以 / 开头的站内路径。");
    expect(en.errUrlFormat("Logo URL")).toBe("Logo URL must be an http(s) URL or a site path starting with /.");
  });
});

describe("后台双语词典 wave ③ A 批（platforms 页）", () => {
  const STRINGS = [
    "title", "intro", "addPlatform", "stagingNotice", "catSectionTitle", "catSectionDesc",
    "colCategory", "colSort", "colCount", "colEnabled", "colActions", "enabled",
    "disabled", "renameTranslate", "noCategoriesTitle", "noCategoriesDesc", "newCatSlug", "nameLabel",
    "descLabel", "sortLabel", "addCategoryBtn", "catEditDesc", "enableFrontend", "saveCategory",
    "subSectionTitle", "subSectionDesc", "subMigrationMissing", "colSub", "colSites", "colMissing",
    "noSubsTitle", "noSubsDesc", "newSubSlug", "englishName", "englishNameHint", "tenLangNamesNote",
    "subNamePlaceholder", "addSubBtn", "subEditDesc", "saveSub", "searchLabel", "searchPlaceholder",
    "allCategories", "statusLabel", "allStatus", "listedStatus", "delistedStatus", "onlyDeleted",
    "exportCsv", "importCsv", "editPlatform", "newPlatform", "slugHint", "brandName",
    "categoryLabel", "subAssignTitle", "noSubsInFormTitle", "noSubsInFormDesc", "subAssignHint", "officialUrl",
    "officialUrlHint", "affiliateUrl", "affiliateUrlHint", "backupUrl", "brandColor", "brandColorHint",
    "brandColorVerified", "brandColorVerifiedNote", "brandColorUnverified", "sortLabelLong", "taglineLabel", "logoPathLabel",
    "logoPathPlaceholder", "logoPathHint", "logoKindLabel", "logoSourceLabel", "logoSourcePlaceholder", "logoSourceHint",
    "logoPreview", "darkBg", "lightBg", "logoAltDark", "logoAltLight", "uploading",
    "uploadLogo", "clearLogo", "logoSaveNote", "prevAddress", "rollbackLogo", "featured",
    "activeCheck", "adultCheck", "save", "cancel", "close", "batchSelectedPrefix",
    "batchSelectedSuffix", "batchEnable", "batchDisable", "batchArchive", "clearSelection", "allPlatformsTitleEmpty",
    "listDesc", "colPlatform", "colRating", "colCounts", "newPng", "deletedPill",
    "delistedPill", "viewRating", "restore", "edit", "translateBtn", "detailSectionsBtn",
    "rewardsFaq", "dataBtn", "tagsBtn", "del", "noPlatformsTitle", "noPlatformsDesc",
    "viewsLabel", "hotnessLabel", "clicksLabel", "manualPill", "ratingDesc", "currentScore",
    "noRating", "ratingLockedManual", "ratingSimulated", "ratingAuto", "autoScore", "noReviews",
    "manualAdjust", "noManualAdjust", "adjustTo", "adjustReason", "adjustReasonPlaceholder", "saveManualRating",
    "revertToAuto", "notSet", "starEmptyNote", "modifyReason", "defaultReasonPlaceholder", "countsReasonPlaceholder",
    "saveDefaultRating", "historyTitle", "historyActive", "historyRevoked", "countsDesc", "viewsLabelLong",
    "hotnessLabelLong", "clicksLabelLong", "saveCounts", "tagsDesc", "noTagsTitle", "noTagsDesc",
    "disabledTagTitle", "saveTags", "trDesc", "trIncompleteTitle", "statusDraft", "statusReviewed",
    "statusPublished", "dsDesc", "dsSectionLabel", "dsExpires", "dsExpiresHint", "templateTitle",
    "noDsRowsTitle", "noDsRowsDesc", "confirmDeleteLabel", "loadFailed", "stagingUploadDisabled", "onlyImages",
    "logoUploaded", "uploadFailedRetry", "logoRolledBack", "dsBodyRequired", "dsDeleted", "stagingSaveDisabled",
    "logoUrlErr", "logoOfficialSourceRequired", "logoUserSourceRequired", "platformUpdated", "platformCreated", "platformDeleted",
    "categoryDeleted", "subDeleted", "platformRestored", "batchSelectFirst", "ratingRangeErr", "ratingReasonErr",
    "defaultRatingRangeErr", "defaultCountErr", "starsAllRequired", "starsRangeErr", "starsSumErr", "defaultReasonErr",
    "revertedToAuto", "csvEmpty", "categoryAdded", "catNameRequired", "subAdded", "subNameRequired",
    "urlErrText", "countsReasonRequired", "tagConfirmClose", "formConfirmCancel", "logoStatusNotListed", "deleteCategoryDesc",
    "deleteSubDesc", "batchDisableWord", "batchArchiveWord",
  ] as const;
  const FUNCTIONS = [
    "catEditTitle", "deleteCategoryTitle", "deleteSubTitle", "subEditTitle", "missingLocales", "allPlatformsTitle",
    "selectAria", "ratingTitle", "countsTitle", "tagsTitle", "trTitle", "dsTitle",
    "nameLocaleLabel", "descLocaleLabel", "subNameLocaleLabel", "dsTitleLabel", "dsBodyLabel", "trName",
    "trTagline", "trDescription", "trOfficial", "trAffiliate", "trBackup", "saveTr",
    "saveDs", "dsRowsTitle", "defaultRatingLabel", "defaultCountLabel", "defaultStarsLabel", "starDerived",
    "starSumNow", "example", "points", "countItems", "validReviews", "trSaved",
    "countsUpdated", "tagsUpdated", "catUpdated", "subUpdated", "exportedCsv", "importDone",
    "batchDone", "batchConfirm", "ratingSaved", "defaultSavedWithStars", "defaultSavedSimple", "revertRatingConfirm",
    "rollbackConfirm", "dsSaved", "dsDeleteConfirm", "deletePlatformTitle", "deletePlatformDesc", "uploadFailed",
    "logoStatusReady", "logoStatusTextChip", "logoStatusQuality", "logoStatusRestricted", "taggedCount",
  ] as const;
  const RECORDS = ["logoKindLabels", "logoPreviewKind", "dsSectionLabels"] as const;

  it("platforms 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
    for (const locale of ["zh", "en"] as const) {
      const s = ADMIN_I18N[locale].platforms as unknown as Record<string, unknown>;
      for (const k of STRINGS) {
        expect(typeof s[k], `${locale}.platforms.${k}`).toBe("string");
        expect((s[k] as string).length, `${locale}.platforms.${k}`).toBeGreaterThan(0);
      }
      for (const k of FUNCTIONS) {
        expect(typeof s[k], `${locale}.platforms.${k}`).toBe("function");
      }
      for (const k of RECORDS) {
        expect(typeof s[k], `${locale}.platforms.${k}`).toBe("object");
        expect(Object.keys(s[k] as Record<string, string>).length, `${locale}.platforms.${k}`).toBeGreaterThan(0);
        for (const [rk, rv] of Object.entries(s[k] as Record<string, string>)) {
          expect(rv.length, `${locale}.platforms.${k}.${rk}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const k of STRINGS) {
      const zh = (ADMIN_I18N.zh.platforms as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en.platforms as unknown as Record<string, string>)[k];
      expect(en, `platforms.${k}`).not.toBe(zh);
    }
  });

  it("映射记录中英文键一一对应", () => {
    for (const k of RECORDS) {
      const zh = Object.keys((ADMIN_I18N.zh.platforms as unknown as Record<string, Record<string, string>>)[k]).sort();
      const en = Object.keys((ADMIN_I18N.en.platforms as unknown as Record<string, Record<string, string>>)[k]).sort();
      expect(en, `platforms.${k}`).toEqual(zh);
    }
  });

  it("函数型条目插值正确", () => {
    const zh = ADMIN_I18N.zh.platforms;
    const en = ADMIN_I18N.en.platforms;
    expect(zh.catEditTitle("cex")).toBe("分类：cex");
    expect(en.catEditTitle("cex")).toBe("Category: cex");
    expect(zh.deletePlatformTitle("Binance")).toBe("删除平台「Binance」？");
    expect(en.deletePlatformTitle("Binance")).toBe("Delete platform “Binance”?");
    expect(zh.deletePlatformDesc(3, 10)).toBe("将软删除，可恢复。\n关联：Affiliate 事件 3 条，翻译 10 条。");
    expect(en.deletePlatformDesc(3, 10)).toBe("This soft-deletes the platform; it can be restored.\nLinked: 3 Affiliate events, 10 translations.");
    expect(zh.allPlatformsTitle(43)).toBe("全部平台（共 43 家）");
    expect(en.allPlatformsTitle(43)).toBe("All platforms (43)");
    expect(zh.points("4.5")).toBe("4.5 分");
    expect(en.points("4.5")).toBe("4.5 pts");
    expect(zh.countItems(35)).toBe("35 条");
    expect(en.countItems(35)).toBe("35");
    expect(zh.validReviews(7, 35)).toBe("有效评价 7 条（前台显示 35 条）");
    expect(en.validReviews(7, 35)).toBe("7 valid reviews (35 shown on site)");
    expect(zh.example("new-cat")).toBe("如 new-cat");
    expect(en.example("new-cat")).toBe("e.g. new-cat");
    expect(zh.trSaved("Binance", "en", true)).toBe("「Binance」en 翻译已保存（已发布，前台该语言即刻生效）。");
    expect(en.trSaved("Binance", "en", true)).toBe("Translation saved for “Binance” (en) (published — live on the site for this language).");
    expect(zh.trSaved("Binance", "en", false)).toBe("「Binance」en 翻译已保存（草稿，前台不显示）。");
    expect(zh.batchDone(8, 2)).toBe("批量操作完成：成功 8 条，失败 2 条。");
    expect(en.batchDone(8, 2)).toBe("Batch operation done: 8 succeeded, 2 failed.");
    expect(zh.uploadFailed(500)).toBe("上传失败（HTTP 500）");
    expect(en.uploadFailed(500)).toBe("Upload failed (HTTP 500)");
    expect(zh.logoStatusReady("binance", "")).toBe("新 PNG 已启用：前台显示 /platforms/binance.png（D1 logo_path 未改动，仍为旧地址）");
    expect(en.logoStatusReady("binance", "")).toBe("New PNG enabled: the site shows /platforms/binance.png (D1 logo_path unchanged, still the old URL)");
    expect(zh.logoStatusReady("binance", "备注")).toBe("新 PNG 已启用：前台显示 /platforms/binance.png（D1 logo_path 未改动，仍为旧地址）；备注");
    expect(zh.starSumNow(30)).toBe("星数总和当前为 30 条，必须为 35 条才能保存（35 人模拟评分）。");
    expect(en.starSumNow(30)).toBe("Star total is now 30; it must be 35 to save (35-person simulated ratings).");
    expect(zh.dsRowsTitle(4)).toBe("已有行（共 4 条）");
    expect(en.dsRowsTitle(4)).toBe("Existing rows (4)");
    expect(zh.taggedCount(3)).toBe("已打 3 个标签；保存后记审计（platform.tags.update），前台详情页缓存即刻失效。");
    expect(en.taggedCount(3)).toBe("3 tags assigned; saving writes to the audit log (platform.tags.update) and invalidates the detail-page cache immediately.");
    expect(zh.defaultStarsLabel(5, "30 条")).toBe("默认 5 星条数（当前 30 条；五档同时填、总和须为 35 条才生效）");
    expect(en.defaultStarsLabel(5, "30")).toBe("Default 5-star count (currently 30; fill all five tiers, total must be 35 to take effect)");
  });

  it("详情三区名与 Logo 来源映射与中文原值一致", () => {
    expect(ADMIN_I18N.zh.platforms.dsSectionLabels).toEqual({
      eligibility: "参与条件",
      guide: "操作指引",
      risk: "风险披露",
    });
    expect(ADMIN_I18N.en.platforms.dsSectionLabels).toEqual({
      eligibility: "Eligibility",
      guide: "Guide",
      risk: "Risk disclosure",
    });
  });
});

describe("后台双语词典 wave ④ evaluation（六维评测：page + 10 个 _components）", () => {
  const SECTIONS = [
    {
      key: "page",
      strings: ["title", "intro", "source", "loading", "gradeDist", "gradeDistSrc", "compositeDist", "compositeDistSrc", "publishStatus", "publishStatusSrc", "brandsCenter", "brandListDesc", "allGrades", "notListed", "editBrandDesc", "brandSaved", "weightsDesc", "importTitle", "importDesc", "updatesTitle", "updatesDesc", "accountsTitle", "accountsDesc", "translationsTitle", "translationsDesc", "auditTitle", "auditDesc"],
      functions: ["gradeTier", "brandList", "editBrand", "weightsTitle"] as const,
      records: [] as const,
      arrays: ["tableHeaders"] as const,
    },
    {
      key: "brand",
      strings: ["unpublished", "lockedBadge", "notListedBadge", "brandPage", "scoresTitle", "scoresIncomplete", "scoreLabel", "evidence", "source", "licenseFundsTitle", "operator", "yearFounded", "licenseText", "licenseAuth", "licenseNote", "fundRisk", "marketShare", "marketShareNote", "deposits", "reviewDate", "notFilled", "brandIntro", "fundRefTitle", "fundRefTotal", "fundRefNote", "rewardsVideoTitle", "rewardsNote", "videoUrl", "countriesTitle", "restrictedCountLabel", "restrictedNote", "restrictedCountries", "restrictedCountriesDesc", "supportedNote", "supportedCountries", "supportedCountriesDesc", "regionsTitle", "saveBrand", "saveBrandDirty", "saveNote"],
      functions: ["savedLocked", "saved", "publishedMsg", "confirmUnpublish", "publishedVersion", "publishedAt", "weightLabel", "fundRefField"] as const,
      records: ["fundRefLabels"] as const,
      arrays: [] as const,
    },
    {
      key: "updates",
      strings: ["savedAudit", "confirmDelete", "deleted", "publishedNext", "unpublishedHidden", "pinnedMsg", "unpinnedMsg", "allTypes", "newUpdate", "newUpdateForm", "verified", "unverified", "manual", "manualPrefix", "titleLabel", "urlLabel", "summaryLabel", "mediaUrlLabel", "publishedAtLabel", "sortOrderLabel", "pinLabel", "verifiedLabel", "kindLabel", "pinnedPill", "unpinBtn", "pinBtn", "importTitle", "importDesc", "chooseBatch", "statBatch", "statItems", "statPublishable", "statDrafts", "statSkipped"],
      functions: ["createdDraft", "importDone", "editUpdate", "editMeta", "batchPrefix"] as const,
      records: [] as const,
      arrays: ["tableHeaders"] as const,
    },
    {
      key: "accounts",
      strings: ["warningsSep", "deleted", "newAccount", "newAccountForm", "editNote", "handleLabel", "urlLabel", "displayNameLabel", "verifiedOfficial", "autoPublish", "yes", "no", "on", "off", "importTitle", "importDesc", "chooseAccounts", "statAccounts", "statInserted", "statUpdated", "statDupInDoc"],
      functions: ["created", "saved", "warningsNote", "confirmDelete", "importDone", "editAccount", "warningsItem"] as const,
      records: [] as const,
      arrays: ["tableHeaders"] as const,
    },
    {
      key: "translations",
      strings: ["allEntities", "allLocales", "entityLabel", "localeLabel", "keyPlaceholder", "newTranslation", "entityKeyLabel", "entityKeyPlaceholderBrand", "entityKeyPlaceholderSnapshot", "fieldLabel", "dimKeyLabel", "dimKeyPlaceholder", "translationLabel", "translationPlaceholder", "saveNote", "errEntityKey", "errDimKey", "errText", "created", "saved"],
      functions: ["editTranslation"] as const,
      records: ["fieldLabels"] as const,
      arrays: ["tableHeaders"] as const,
    },
    {
      key: "import",
      strings: ["chooseJson", "noFile", "statBrands", "statPublishable", "statDrafts", "statRestricted", "statSupported", "statReviewDate"],
      functions: ["importDone"] as const,
      records: [] as const,
      arrays: [] as const,
    },
    {
      key: "weights",
      strings: ["saveWeights", "weightsNote"],
      functions: ["saved", "total"] as const,
      records: [] as const,
      arrays: [] as const,
    },
    {
      key: "countries",
      strings: ["errIsoFormat", "errNameRequired", "empty", "isoPlaceholder", "isoAria", "namePlaceholder", "nameAria", "add"],
      functions: ["errIsoUnknown", "errIsoDup", "removeAria", "countTitle"] as const,
      records: [] as const,
      arrays: [] as const,
    },
    {
      key: "audit",
      strings: [],
      functions: [] as const,
      records: [] as const,
      arrays: ["tableHeaders"] as const,
    },
  ] as const;

  const TOP_STRINGS = ["draft", "published", "archived", "reviewed", "active", "paused", "editing", "edit", "del", "publish", "unpublish", "save", "cancel", "unscored", "allStatuses", "allModules", "allChannels", "validateDryRun", "confirmImport", "noFileChosen", "validated", "moduleLabel", "channelLabel", "statusLabel", "brandSlugLabel", "slugPlaceholder", "brandSlugPlaceholder"] as const;
  const TOP_FUNCTIONS = ["dimLabel"] as const;
  const TOP_RECORDS = ["fundRiskLabels", "licenseStatusLabels", "channelLabels", "kindLabels", "moduleLabels", "statusLabels", "entityTypeLabels", "actionLabels"] as const;

  it("9 个子分区中英文键齐全、字符串条目非空、函数型条目为函数、数组非空", () => {
    for (const sec of SECTIONS) {
      for (const locale of ["zh", "en"] as const) {
        const s = ADMIN_I18N[locale].evaluation[sec.key] as Record<string, unknown>;
        expect(s, `${locale}.evaluation.${sec.key}`).toBeTruthy();
        for (const k of sec.strings) {
          expect(typeof s[k], `${locale}.evaluation.${sec.key}.${k}`).toBe("string");
          expect((s[k] as string).length, `${locale}.evaluation.${sec.key}.${k}`).toBeGreaterThan(0);
        }
        for (const k of sec.functions) {
          expect(typeof s[k], `${locale}.evaluation.${sec.key}.${k}`).toBe("function");
        }
        for (const k of sec.records) {
          expect(typeof s[k], `${locale}.evaluation.${sec.key}.${k}`).toBe("object");
          expect(Object.keys(s[k] as Record<string, string>).length, `${locale}.evaluation.${sec.key}.${k}`).toBeGreaterThan(0);
          for (const [rk, rv] of Object.entries(s[k] as Record<string, string>)) {
            expect(rv.length, `${locale}.evaluation.${sec.key}.${k}.${rk}`).toBeGreaterThan(0);
          }
        }
        for (const k of sec.arrays) {
          expect(Array.isArray(s[k]), `${locale}.evaluation.${sec.key}.${k}`).toBe(true);
          expect((s[k] as string[]).length, `${locale}.evaluation.${sec.key}.${k}`).toBeGreaterThan(0);
          for (const v of s[k] as string[]) {
            expect(v.length, `${locale}.evaluation.${sec.key}.${k}`).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it("顶层共享条目中英文齐全、字符串非空、函数型为函数、映射记录非空", () => {
    for (const locale of ["zh", "en"] as const) {
      const s = ADMIN_I18N[locale].evaluation as Record<string, unknown>;
      for (const k of TOP_STRINGS) {
        expect(typeof s[k], `${locale}.evaluation.${k}`).toBe("string");
        expect((s[k] as string).length, `${locale}.evaluation.${k}`).toBeGreaterThan(0);
      }
      for (const k of TOP_FUNCTIONS) {
        expect(typeof s[k], `${locale}.evaluation.${k}`).toBe("function");
      }
      for (const k of TOP_RECORDS) {
        expect(typeof s[k], `${locale}.evaluation.${k}`).toBe("object");
        expect(Object.keys(s[k] as Record<string, string>).length, `${locale}.evaluation.${k}`).toBeGreaterThan(0);
        for (const [rk, rv] of Object.entries(s[k] as Record<string, string>)) {
          expect(rv.length, `${locale}.evaluation.${k}.${rk}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const k of TOP_STRINGS) {
      const zh = (ADMIN_I18N.zh.evaluation as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en.evaluation as unknown as Record<string, string>)[k];
      expect(en, `evaluation.${k}`).not.toBe(zh);
    }
    for (const sec of SECTIONS) {
      for (const k of sec.strings) {
        const zh = (ADMIN_I18N.zh.evaluation[sec.key] as unknown as Record<string, string>)[k];
        const en = (ADMIN_I18N.en.evaluation[sec.key] as unknown as Record<string, string>)[k];
        expect(en, `evaluation.${sec.key}.${k}`).not.toBe(zh);
      }
    }
  });

  /** 渠道品牌名（X / Telegram / YouTube / Discord / Medium / Reddit）与模块名（D1 数据，已是英文）中英同值是合法的。 */
  const SAME_OK = new Set(["channelLabels.x", "channelLabels.telegram", "channelLabels.youtube", "channelLabels.discord", "channelLabels.medium", "channelLabels.reddit", "moduleLabels.betting", "moduleLabels.cex", "moduleLabels.dex"]);

  it("映射记录中英文键一一对应、值不同（品牌名/模块名同值项除外）", () => {
    const check = (zh: Record<string, string>, en: Record<string, string>, path: string) => {
      expect(Object.keys(en).sort(), path).toEqual(Object.keys(zh).sort());
      for (const rk of Object.keys(zh)) {
        if (SAME_OK.has(`${path}.${rk}`)) continue;
        expect(en[rk], `${path}.${rk}`).not.toBe(zh[rk]);
      }
    };
    for (const k of TOP_RECORDS) {
      const zh = (ADMIN_I18N.zh.evaluation as unknown as Record<string, Record<string, string>>)[k];
      const en = (ADMIN_I18N.en.evaluation as unknown as Record<string, Record<string, string>>)[k];
      check(zh, en, k);
    }
    for (const sec of SECTIONS) {
      for (const k of sec.records) {
        const zh = (ADMIN_I18N.zh.evaluation[sec.key] as unknown as Record<string, Record<string, string>>)[k];
        const en = (ADMIN_I18N.en.evaluation[sec.key] as unknown as Record<string, Record<string, string>>)[k];
        check(zh, en, `${sec.key}.${k}`);
      }
    }
  });

  it("函数型条目插值正确", () => {
    const zh = ADMIN_I18N.zh.evaluation;
    const en = ADMIN_I18N.en.evaluation;
    expect(zh.dimLabel("合规与牌照", "compliance")).toBe("合规与牌照（compliance）");
    expect(en.dimLabel("Compliance & licensing", "compliance")).toBe("Compliance & licensing (compliance)");
    expect(zh.page.gradeTier("A")).toBe("A 档");
    expect(en.page.gradeTier("A")).toBe("Grade A");
    expect(zh.page.brandList(43)).toBe("品牌列表（43）");
    expect(en.page.brandList(43)).toBe("Brand list (43)");
    expect(zh.page.editBrand("binance")).toBe("编辑品牌：binance");
    expect(en.page.editBrand("binance")).toBe("Edit brand: binance");
    expect(zh.page.weightsTitle("Binance")).toBe("Binance 权重管理");
    expect(en.page.weightsTitle("Binance")).toBe("Binance weights");
    expect(zh.brand.saved("85.5", "A")).toBe("已保存。综合分 85.5，评级 A。");
    expect(en.brand.saved("85.5", "A")).toBe("Saved. Composite 85.5, grade A.");
    expect(zh.brand.weightLabel(20)).toBe("权重 20%");
    expect(en.brand.weightLabel(20)).toBe("Weight 20%");
    expect(zh.updates.createdDraft(12)).toBe("动态已新建（草稿，id=12）。");
    expect(en.updates.createdDraft(12)).toBe("Update created (draft, id=12).");
    expect(zh.accounts.created(5)).toBe("账号已新建（id=5）。");
    expect(en.accounts.created(5)).toBe("Account created (id=5).");
    expect(zh.import.importDone(10, 8, 2, 3, 4)).toBe("导入完成：10 个品牌（可发布 8 / 草稿 2），3 受限 + 4 支持国家行。全部为草稿，需逐家审核后发布。");
    expect(en.import.importDone(10, 8, 2, 3, 4)).toBe("Import complete: 10 brands (publishable 8 / drafts 2), 3 restricted + 4 supported country rows. All are drafts and need per-brand review before publishing.");
    expect(zh.weights.total(100, true)).toBe("合计：100%（可保存）");
    expect(zh.weights.total(90, false)).toBe("合计：90%（须为 100）");
    expect(en.weights.total(100, true)).toBe("Total: 100% (can save)");
    expect(en.weights.total(90, false)).toBe("Total: 90% (must be 100)");
    expect(zh.countries.errIsoUnknown("XX")).toBe("ISO 未知（不在 161 大洲映射中）：XX");
    expect(en.countries.errIsoUnknown("XX")).toBe("Unknown ISO (not in the 161-continent map): XX");
    expect(zh.countries.countTitle("受限国家", 3)).toBe("受限国家（3）");
    expect(en.countries.countTitle("Restricted countries", 3)).toBe("Restricted countries (3)");
  });

  it("D1 枚举值中文标签与库值同值（资金风险/牌照状态），模块名中英均为 D1 英文值", () => {
    expect(ADMIN_I18N.zh.evaluation.fundRiskLabels).toEqual({
      "中低": "中低",
      "中": "中",
      "中高": "中高",
      "高": "高",
      "极高": "极高",
    });
    expect(ADMIN_I18N.zh.evaluation.licenseStatusLabels).toEqual({
      "可核验": "可核验",
      "部分可核验": "部分可核验",
      "存疑": "存疑",
      "待核验": "待核验",
      "未查到": "未查到",
    });
    expect(ADMIN_I18N.en.evaluation.fundRiskLabels).toEqual({
      "中低": "Low-Medium",
      "中": "Medium",
      "中高": "Medium-High",
      "高": "High",
      "极高": "Very high",
    });
    expect(ADMIN_I18N.en.evaluation.licenseStatusLabels).toEqual({
      "可核验": "Verifiable",
      "部分可核验": "Partially verifiable",
      "存疑": "Questionable",
      "待核验": "Pending verification",
      "未查到": "Not found",
    });
    expect(ADMIN_I18N.zh.evaluation.moduleLabels).toEqual({ betting: "We3 Betting", cex: "CEX", dex: "Chain DEX" });
    expect(ADMIN_I18N.en.evaluation.moduleLabels).toEqual({ betting: "We3 Betting", cex: "CEX", dex: "Chain DEX" });
  });
});

describe("StatusPill 配色 toneFor（中英双语）", () => {
  it("中文状态值配色不变", () => {
    expect(toneFor("已启用")).toBe("green");
    expect(toneFor("已发布")).toBe("green");
    expect(toneFor("待审核")).toBe("amber");
    expect(toneFor("草稿")).toBe("amber");
    expect(toneFor("已驳回")).toBe("red");
    expect(toneFor("失败")).toBe("red");
    expect(toneFor("已暂停")).toBe("zinc");
    expect(toneFor("置顶")).toBe("gold");
    expect(toneFor("精选")).toBe("gold");
  });

  it("英文状态值配到同一颜色", () => {
    expect(toneFor("Enabled")).toBe("green");
    expect(toneFor("Published")).toBe("green");
    expect(toneFor("Approved")).toBe("green");
    expect(toneFor("Success")).toBe("green");
    expect(toneFor("Pending review")).toBe("amber");
    expect(toneFor("Draft")).toBe("amber");
    expect(toneFor("In progress")).toBe("amber");
    expect(toneFor("Rejected")).toBe("red");
    expect(toneFor("Failed")).toBe("red");
    expect(toneFor("Disabled")).toBe("red");
    expect(toneFor("Paused")).toBe("zinc");
    expect(toneFor("Not configured")).toBe("zinc");
    expect(toneFor("Pinned")).toBe("gold");
    expect(toneFor("Featured")).toBe("gold");
  });

  it("词界防误触：Inactive / Unpublished 不进 green，Pending publish 进 amber", () => {
    expect(toneFor("Inactive")).not.toBe("green");
    expect(toneFor("Unpublished")).not.toBe("green");
    expect(toneFor("Pending publish")).toBe("amber");
    expect(toneFor("Published")).toBe("green");
  });

  it("未知状态回退 ice", () => {
    expect(toneFor("Something else")).toBe("ice");
    expect(toneFor("未知状态")).toBe("ice");
  });

  it("否定前缀先判锌灰：未启用 / Not enabled 不误判绿色", () => {
    expect(toneFor("未启用")).toBe("zinc");
    expect(toneFor("广告主未启用")).toBe("zinc");
    expect(toneFor("Not enabled")).toBe("zinc");
    expect(toneFor("Not configured")).toBe("zinc");
    expect(toneFor("启用")).toBe("green");
    expect(toneFor("Enabled")).toBe("green");
    expect(toneFor("Configured")).toBe("green");
    expect(toneFor("Unconfigured")).toBe("zinc");
  });

  it("调用方实际传入的中文状态值全覆盖（wave ① 收尾补齐）", () => {
    expect(toneFor("已配置")).toBe("green");
    expect(toneFor("已处理")).toBe("green");
    expect(toneFor("已核实")).toBe("green");
    expect(toneFor("已完成")).toBe("green");
    expect(toneFor("已校对")).toBe("green");
    expect(toneFor("已接入")).toBe("green");
    expect(toneFor("已采纳")).toBe("green");
    expect(toneFor("生效中")).toBe("green");
    expect(toneFor("已解封")).toBe("green");
    expect(toneFor("待处理")).toBe("amber");
    expect(toneFor("未处理")).toBe("amber");
    expect(toneFor("待核实")).toBe("amber");
    expect(toneFor("已排期")).toBe("amber");
    expect(toneFor("不稳定")).toBe("amber");
    expect(toneFor("已撤回")).toBe("red");
    expect(toneFor("已退回")).toBe("red");
    expect(toneFor("已丢弃")).toBe("red");
    expect(toneFor("封禁中")).toBe("red");
    expect(toneFor("故障")).toBe("red");
    expect(toneFor("未接入")).toBe("zinc");
    expect(toneFor("未送审")).toBe("zinc");
    expect(toneFor("已退役")).toBe("zinc");
    expect(toneFor("不适用")).toBe("zinc");
    expect(toneFor("暂停")).toBe("zinc");
  });

  it("新增英文状态值与中文同色", () => {
    expect(toneFor("Verified")).toBe("green");
    expect(toneFor("Completed")).toBe("green");
    expect(toneFor("Proofread")).toBe("green");
    expect(toneFor("Adopted")).toBe("green");
    expect(toneFor("In effect")).toBe("green");
    expect(toneFor("Unbanned")).toBe("green");
    expect(toneFor("Scheduled")).toBe("amber");
    expect(toneFor("Degraded")).toBe("amber");
    expect(toneFor("Unstable")).toBe("amber");
    expect(toneFor("Unprocessed")).toBe("amber");
    expect(toneFor("Withdrawn")).toBe("red");
    expect(toneFor("Returned")).toBe("red");
    expect(toneFor("Dropped")).toBe("red");
    expect(toneFor("Banned")).toBe("red");
    expect(toneFor("Revoked")).toBe("red");
    expect(toneFor("Fault")).toBe("red");
    expect(toneFor("Not connected")).toBe("zinc");
    expect(toneFor("Not submitted")).toBe("zinc");
    expect(toneFor("Retired")).toBe("zinc");
    expect(toneFor("Not applicable")).toBe("zinc");
  });
});

describe("后台双语词典 wave ③ B 批（rewards：app/admin/platforms/rewards/page.tsx）", () => {
  const SEC = {
    key: "rewards",
    strings: [
      "title", "intro", "platformLabel", "warnTitle", "completeNote",
      "rewardSectionDesc", "exchangeTitle", "exchangeDesc", "rewardEmptyTitle",
      "rewardEmptyDesc", "titleLabel", "titlePlaceholder", "ctaLabel",
      "ctaPlaceholder", "badgeLabel", "badgePlaceholder", "statusLabel",
      "sourceUrlLabel", "sourceUrlHint", "verifiedAtLabel", "verifiedAtHint",
      "expiresAtLabel", "expiresAtHint", "verifiedByLabel", "verifiedByPlaceholder",
      "verifiedByHint", "bodyLabel", "bodyPlaceholderExchange",
      "bodyPlaceholderDefault", "termsLabel", "termsPlaceholder",
      "disclaimerLabel", "disclaimerHint", "saveReward", "deleteReward",
      "faqSectionDesc", "colSort", "colQuestion", "colAnswer", "colStatus",
      "colActions", "draftLabel", "publishedLabel", "edit", "del",
      "faqEmptyTitle", "faqEmptyDesc", "faqEditTitle", "faqAddTitle",
      "questionLabel", "sortLabel", "answerLabel", "saveFaq", "cancelEdit",
      "annSectionDesc", "annNotice", "annEmptyTitle", "annEmptyDesc",
      "annEditTitle", "annAddTitle", "annBodyLabel", "saveAnn", "loadFailed",
      "rewardDeleted", "faqUpdated", "faqAdded", "faqDeleted", "annUpdated",
      "annAdded", "annDeleted",
    ],
    /** 中英文同值条目：数据来源（三表名）与来源 URL 占位，不参与“英文不同”校验。 */
    sameStrings: ["source", "sourceUrlPlaceholder"],
    functions: [
      "rewardSectionTitle", "faqSectionTitle", "annSectionTitle", "savedReward",
      "confirmDeleteReward", "confirmDeleteFaq", "confirmDeleteAnn",
    ],
    records: ["rewardStatusLabels", "rewardStatusOptionLabels"],
  } as const;

  it("rewards 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
    for (const locale of ["zh", "en"] as const) {
      // 经 unknown 中转：分区含函数值，直接 as Record 会触发 TS2352（wave ② 块同款报错）。
      const s = ADMIN_I18N[locale][SEC.key] as unknown as Record<string, unknown>;
      expect(s, `${locale}.${SEC.key}`).toBeTruthy();
      for (const k of [...SEC.strings, ...SEC.sameStrings]) {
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

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const k of SEC.strings) {
      const zh = (ADMIN_I18N.zh[SEC.key] as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en[SEC.key] as unknown as Record<string, string>)[k];
      expect(en, `${SEC.key}.${k}`).not.toBe(zh);
    }
  });

  it("映射记录中英文键一一对应", () => {
    // 直接取分区属性，不经 Record 断言（同上，避 TS2352）。
    for (const k of SEC.records) {
      const zh = Object.keys(ADMIN_I18N.zh.rewards[k]).sort();
      const en = Object.keys(ADMIN_I18N.en.rewards[k]).sort();
      expect(en, `${SEC.key}.${k}`).toEqual(zh);
    }
  });

  it("中英文同值条目（数据来源与 URL 占位）", () => {
    expect(ADMIN_I18N.zh.rewards.source).toBe("D1 · platform_rewards / platform_faqs / platform_announcements");
    expect(ADMIN_I18N.en.rewards.source).toBe(ADMIN_I18N.zh.rewards.source);
    expect(ADMIN_I18N.zh.rewards.sourceUrlPlaceholder).toBe("https://…");
    expect(ADMIN_I18N.en.rewards.sourceUrlPlaceholder).toBe(ADMIN_I18N.zh.rewards.sourceUrlPlaceholder);
  });

  it("函数型条目插值正确", () => {
    const zh = ADMIN_I18N.zh.rewards;
    const en = ADMIN_I18N.en.rewards;
    expect(zh.rewardSectionTitle("Binance", "zh-CN")).toBe("奖励卡 · Binance · zh-CN");
    expect(en.rewardSectionTitle("Binance", "zh-CN")).toBe("Reward card · Binance · zh-CN");
    expect(zh.faqSectionTitle("en")).toBe("FAQ · en");
    expect(en.faqSectionTitle("en")).toBe("FAQ · en");
    expect(zh.annSectionTitle("zh-CN")).toBe("平台公告 · zh-CN");
    expect(en.annSectionTitle("zh-CN")).toBe("Platform announcements · zh-CN");
    expect(zh.savedReward("zh-CN", "已核实")).toBe("奖励信息已保存（zh-CN，已核实；免责小字已写入数据库，可随时再改）。");
    expect(en.savedReward("en", "Verified")).toBe("Reward saved (en, Verified; the disclaimer is stored in the database and can be changed anytime).");
    expect(zh.confirmDeleteReward("en")).toBe("确定删除 en 的奖励信息吗？该操作记审计日志。");
    expect(en.confirmDeleteReward("en")).toBe("Delete the reward in en? This is audit-logged.");
    expect(zh.confirmDeleteFaq("如何领取？")).toBe("确定删除 FAQ「如何领取？」吗？");
    expect(en.confirmDeleteFaq("How to claim?")).toBe("Delete FAQ “How to claim?”?");
    expect(zh.confirmDeleteAnn("维护通知")).toBe("确定删除公告「维护通知」吗？");
    expect(en.confirmDeleteAnn("Maintenance notice")).toBe("Delete announcement “Maintenance notice”?");
    expect(zh.rewardStatusLabels).toEqual({ draft: "草稿", published: "已核实", pending_verification: "待核实", ended: "已结束", no_activity: "无公开活动" });
    expect(en.rewardStatusLabels).toEqual({ draft: "Draft", published: "Verified", pending_verification: "Pending verification", ended: "Ended", no_activity: "No public activity" });
  });
});

describe("后台双语词典 wave ③ B 批（users：app/admin/users/page.tsx）", () => {
  const SEC = {
    key: "users",
    strings: [
      "pageTitle", "pageIntro", "tabAdmin", "tabUser", "tabBans", "tabDeletion",
      "addAdminBtn", "formEmail", "formDisplayName", "formInitPassword", "formRole",
      "createBtn", "cancelBtn", "resetNewPassword", "resetConfirmPassword", "resetNote",
      "confirmResetBtn", "sectionAdmins", "colName", "colStatus", "colLastLogin",
      "colActions", "statusEnabled", "statusDisabled", "mfaBound", "mfaUnbound",
      "resetPasswordBtn", "revokeMfaBtn", "revokeSessionsBtn", "deleteBtn",
      "emptyAdminsTitle", "emptyAdminsDesc", "loadFailed", "okAdminCreated",
      "okAdminDeleted", "okFrontUserUpdated", "errPasswordWeak", "errPasswordMismatch",
      "trendTitle", "trendSource", "newUsersLabel", "providerTitle", "providerSource",
      "donutCenterUsers", "statusTitle", "statusSource", "userStatusNormal",
      "colUser", "colLoginMethod", "colRegisteredAt", "emptyUsersTitle", "emptyUsersDesc",
      "loginConfigTitle", "loginConfigDesc", "colConfigStatus", "colDesc",
      "configured", "notConfigured", "emailEnabled", "googleConfiguredDesc",
      "googleNotConfiguredDesc", "telegramConfiguredDesc", "telegramNotConfiguredDesc",
      "emailDesc", "loginHistoryTitle", "loginHistoryDesc", "colTime", "colAccount",
      "colIpHash", "emptyLoginTitle", "emptyLoginDesc", "sectionDeletionsDesc",
      "colAppliedAt", "colDelReason", "colReason", "colProcessed", "accountStatusPrefix",
      "resolveReasonPrefix", "resolveNoteLabel", "resolveNotePlaceholder", "approveBtn",
      "rejectBtn", "emptyDeletionTitle", "emptyDeletionDesc", "processBtn",
      "bansUserTitle", "bansUserDesc", "bansIpTitle", "bansIpDesc", "colUserId",
      "colExpires", "colOperator", "permanent", "banActive", "banRevoked",
      "emptyUserBansTitle", "emptyUserBansDesc", "emptyIpBansTitle", "emptyIpBansDesc",
      "footerNote",
    ],
    /** 中英文同值条目：专有名词 / 缩写（MFA、Google OAuth、IP），不参与“英文不同”校验。 */
    sameStrings: ["colMfa", "googleOAuth", "colIp"],
    functions: [
      "sectionAdminsCount", "sectionUsersCount", "sectionDeletionsCount",
      "bansUserCount", "bansIpCount", "resetTitle", "resolveTitle", "confirmSetRole",
      "okSetRole", "okSetStatus", "okPasswordReset", "okMfaRevoked", "okSessionsRevoked",
      "okDeletionApproved", "okDeletionRejected", "confirmEnableAdmin",
      "confirmDisableAdmin", "confirmRevokeMfa", "confirmRevokeSessions",
      "confirmDeleteAdmin", "confirmDisableFrontUser", "confirmEnableFrontUser",
      "confirmApproveDeletion",
    ],
    records: ["providerLabels", "delStatusLabels"],
  } as const;

  it("users 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
    for (const locale of ["zh", "en"] as const) {
      // 经 unknown 中转：分区含函数值，直接 as Record 会触发 TS2352（wave ② 块同款报错）。
      const s = ADMIN_I18N[locale][SEC.key] as unknown as Record<string, unknown>;
      expect(s, `${locale}.${SEC.key}`).toBeTruthy();
      for (const k of [...SEC.strings, ...SEC.sameStrings]) {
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

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const k of SEC.strings) {
      const zh = (ADMIN_I18N.zh[SEC.key] as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en[SEC.key] as unknown as Record<string, string>)[k];
      expect(en, `${SEC.key}.${k}`).not.toBe(zh);
    }
  });

  it("映射记录中英文键一一对应", () => {
    // 直接取分区属性，不经 Record 断言（同上，避 TS2352）。
    for (const k of SEC.records) {
      const zh = Object.keys(ADMIN_I18N.zh.users[k]).sort();
      const en = Object.keys(ADMIN_I18N.en.users[k]).sort();
      expect(en, `${SEC.key}.${k}`).toEqual(zh);
    }
  });

  it("中英文同值条目（专有名词 / 缩写）", () => {
    expect(ADMIN_I18N.zh.users.colMfa).toBe("MFA");
    expect(ADMIN_I18N.en.users.colMfa).toBe("MFA");
    expect(ADMIN_I18N.zh.users.googleOAuth).toBe("Google OAuth");
    expect(ADMIN_I18N.en.users.googleOAuth).toBe("Google OAuth");
    expect(ADMIN_I18N.zh.users.colIp).toBe("IP");
    expect(ADMIN_I18N.en.users.colIp).toBe("IP");
  });

  it("函数型条目插值正确", () => {
    const zh = ADMIN_I18N.zh.users;
    const en = ADMIN_I18N.en.users;
    expect(zh.sectionAdminsCount(3)).toBe("管理员（共 3 人）");
    expect(en.sectionAdminsCount(3)).toBe("Admins (3)");
    expect(zh.resetTitle("a@b.com")).toBe("重置密码：a@b.com");
    expect(en.resetTitle("a@b.com")).toBe("Reset password: a@b.com");
    expect(zh.confirmSetRole("a@b.com", "管理员")).toBe("确定把 a@b.com 的角色改为 管理员 吗？改角色立即生效，该操作记审计日志。");
    expect(en.confirmSetRole("a@b.com", "Admin")).toBe("Change a@b.com's role to Admin? The change takes effect immediately and is audit-logged.");
    expect(zh.okSetRole("a@b.com", "管理员")).toBe("a@b.com 角色已改为 管理员。");
    expect(en.okSetRole("a@b.com", "Admin")).toBe("a@b.com's role has been changed to Admin.");
    expect(zh.providerLabels).toEqual({ google: "Google", telegram: "Telegram", email: "邮箱" });
    expect(en.providerLabels).toEqual({ google: "Google", telegram: "Telegram", email: "Email" });
    expect(zh.delStatusLabels).toEqual({ pending: "待处理", approved: "已通过", rejected: "已驳回" });
    expect(en.delStatusLabels).toEqual({ pending: "Pending", approved: "Approved", rejected: "Rejected" });
  });
});

describe("后台双语词典 wave ③ B 批（communities：app/admin/communities/page.tsx）", () => {
  const SEC = {
    key: "communities",
    strings: [
      "title", "intro", "introShort", "loadFailed", "configured", "notConfigured",
      "enabled", "disabled", "placeholderLink", "unsaved", "circlePreview",
      "noteConfigured", "noteNotConfigured", "officialUrlLabel", "urlPlaceholder",
      "urlFormatShort", "noteLabel", "notePlaceholder", "testLinkBtn", "testing",
      "openNewTab", "uploadIcon", "restoreDefaultIcon", "iconHint", "save", "cancel",
      "saving", "emptyTitle", "emptyDesc", "previewTitle", "previewDesc", "previewPc",
      "previewH5", "previewEmptyTitle", "previewEmptyDesc", "logTitle", "logDesc",
      "viewAuditLog", "logEmptyTitle", "logEmptyDesc", "footerNote", "testNoUrl",
      "testOk", "testFailed", "iconMustBeImage", "iconTooLarge", "iconReadFailed",
      "cancelAllLog",
    ],
    sameStrings: [] as const,
    functions: [
      "urlFormatErr", "enableNeedsUrl", "saved", "savedLog", "savedAll", "savedAllLog",
      "moved", "movedLog", "testLogOk", "testLogFail", "iconLoaded", "iconPreviewAlt",
      "sortLabel", "moveUpAria", "moveDownAria", "cancelChanges", "saveAllChanges",
    ],
    records: [] as const,
  } as const;

  it("communities 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
    for (const locale of ["zh", "en"] as const) {
      // 经 unknown 中转：分区含函数值，直接 as Record 会触发 TS2352（wave ② 块同款报错）。
      const s = ADMIN_I18N[locale][SEC.key] as unknown as Record<string, unknown>;
      expect(s, `${locale}.${SEC.key}`).toBeTruthy();
      for (const k of [...SEC.strings, ...SEC.sameStrings]) {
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

  it("函数型条目插值正确", () => {
    const zh = ADMIN_I18N.zh.communities;
    const en = ADMIN_I18N.en.communities;
    expect(zh.urlFormatErr("Telegram")).toBe("Telegram 链接格式不正确：须为 http(s) 开头的完整 URL，留空表示未配置。");
    expect(en.urlFormatErr("Telegram")).toBe("Telegram: invalid link format — must be a full URL starting with http(s); leave empty if not configured.");
    expect(zh.saved("Telegram")).toBe("Telegram 已保存。保存后刷新首页即可同步（首页每次请求实时读取 D1，无需重新部署）。");
    expect(en.saved("Telegram")).toBe("Telegram saved. Refresh the homepage to sync (the homepage reads D1 on every request; no redeploy needed).");
    expect(zh.savedAll(5)).toBe("已保存 5 个社区入口。");
    expect(en.savedAll(5)).toBe("Saved 5 community entries.");
    expect(zh.sortLabel("3")).toBe("排序 3");
    expect(en.sortLabel("3")).toBe("Sort 3");
    expect(zh.moveUpAria("Telegram")).toBe("Telegram 上移");
    expect(en.moveUpAria("Telegram")).toBe("Move Telegram up");
    expect(zh.savedLog("Telegram", "https://t.me/x", true, "1")).toBe("保存 Telegram：链接 https://t.me/x，启用，排序 1");
    expect(en.savedLog("Telegram", "https://t.me/x", true, "1")).toBe("Saved Telegram: link https://t.me/x, Enabled, sort 1");
    expect(zh.savedLog("X", "", false, "2")).toBe("保存 X：链接 未配置，停用，排序 2");
    expect(en.savedLog("X", "", false, "2")).toBe("Saved X: link Not configured, Disabled, sort 2");
  });
});
describe("后台双语词典 wave ③ B 批（community：app/admin/community/page.tsx）", () => {
  const SEC = {
    key: "community",
    strings: [
      "title", "intro", "source", "tabPosts", "tabReports", "tabBans", "tabPoints", "tabLevels",
      "tabUsers", "tabCategories", "requestFailedGeneric", "allCategories", "all", "allLanguages",
      "allLevels", "searchPostsPlaceholder", "searchUsersPlaceholder", "searchLedgerPlaceholder",
      "confirm", "confirmDelete", "cancel", "close", "save", "edit", "data", "del", "unban",
      "banBtn", "official", "pinnedHome", "pinHome", "unpinHome", "setOfficial", "unsetOfficial",
      "manual", "configured", "notConfigured", "permanent", "banActive", "banRevoked", "normal",
      "disabled", "usersBanned", "reviewModeLabel", "reviewModePre", "reviewModePost",
      "reviewModeUnset", "reviewModeNote", "moderateDeleteLabel", "pointsBehaviorLabel",
      "pointsValueLabel", "colReasonAction", "colPerksShort", "postsListTitle", "postsDesc",
      "colTitle", "colCategory", "colLanguage", "colAuthor", "colStatus", "colCounts", "colActions",
      "colTime", "colTarget", "colReason", "colReporter", "colExpires", "colOperator", "colUser",
      "colChange", "colSource", "colLevel", "colPoints", "colPostsComments", "colRegistered",
      "colName", "colThreshold", "colBadge", "colPerks", "colChineseName", "colEnglishName",
      "colRussianName", "colSort", "colPostCount", "officialOnlyLabel", "postsEmptyTitle",
      "postsEmptyDesc", "blockedWordsTitle", "blockedWordsLabel", "blockedWordsPlaceholder",
      "saveBlockedWords", "blockedWordsNote", "cseTitle", "cseIdLabel", "cseNote", "saveCseId",
      "bannerTitle", "bannerDesc", "bannerGoCampaigns", "bannerGoCreatives",
      "bannerShowDetailLabel", "saveBannerSettings", "bannerLegacyNote", "bannerEmptyTitle",
      "bannerEmptyDesc", "editPostDesc", "editTitleLabel", "editBodyLabel", "editReasonLabel",
      "editReasonPlaceholder", "saveEdit", "countsDesc", "countsViewsLabel", "countsLikesLabel",
      "countsFavoritesLabel", "countsSharesLabel", "countsCommentsLabel", "countsReasonLabel",
      "countsReasonPlaceholder", "saveCounts", "officialDesc", "pinDesc", "countsReasonAlert",
      "editTitleAlert", "editBodyAlert", "editReasonAlert", "settingsSaved", "reportsListTitle",
      "reportsDesc", "reportsEmptyTitle", "reportsEmptyDesc", "reportUpheldConfirm",
      "reportDismissConfirm", "reportHideConfirm", "reportUpheldBtn", "reportDismissBtn",
      "reportHandled", "banTypeLabel", "banTypeUser", "banTypeIp", "banUserIdLabel", "banIpLabel",
      "banUserIdPlaceholder", "banIpPlaceholder", "banReasonLabel", "banReasonPlaceholder",
      "banDaysLabel", "banDay1", "banDay7", "banDay30", "banScopeLabel", "banScopeWrite",
      "banScopeAll", "banSubmit", "banNote", "userBans", "ipBans", "banUnbannedOk", "unbanConfirm",
      "banUserOk", "banIpOk", "bansEmptyTitle", "userBansEmptyDesc", "ipBansEmptyDesc",
      "pointsRulesTitle", "pointsRulesSectionTitle", "pointsIssuedTotal", "pointsDeductedTotal",
      "pointsCheckinToday", "pointsStreakDist", "pointsNoData", "pointsStreakChartDesc",
      "pointsCompareTitle", "pointsCompareDesc", "pointsIssuedLabel", "pointsDeductedLabel",
      "pointsCheckinLabel", "pointsStreakBonusLabel", "pointsStreakCapLabel", "pointsPostLabel",
      "pointsCommentLabel", "pointsLikedLabel", "pointsFavoritedLabel", "pointsRecommendedLabel",
      "pointsReportPenaltyLabel", "pointsViolationPenaltyLabel", "pointsDailyCapLabel",
      "pointsPostIntervalLabel", "pointsCommentIntervalLabel", "pointsMakeupCostLabel",
      "pointsMakeupMaxLabel", "pointsAllowMakeupLabel", "pointsSaveRules", "pointsRulesSaved",
      "pointsAntiAbuseNote", "pointsAdjustDeltaLabel", "pointsAdjustReasonLabel",
      "pointsAdjustSubmit", "exportCsv", "ledgerDesc", "ledgerEmptyTitle", "ledgerEmptyDesc",
      "levelsTitle", "levelsSectionTitle", "levelsDesc", "levelsBadgePlaceholder",
      "levelsEmptyTitle", "levelsEmptyDesc", "levelAdjustToLabel", "levelReasonLabel",
      "levelAdjustSubmit", "levelUnlockAuto", "levelUnlockedOk", "levelDemoteNote", "usersDesc",
      "usersDetailBtn", "userBannedOk", "usersEmptyTitle", "usersEmptyDesc",
      "userDetailLedgerTitle", "userDetailCheckinsTitle", "userDetailPostsTitle",
      "userDetailCommentsTitle", "userDetailLedgerEmptyTitle", "userDetailLedgerEmptyDesc",
      "userDetailCheckinsEmptyTitle", "userDetailCheckinsEmptyDesc", "userDetailBansEmptyTitle",
      "userDetailBansEmptyDesc", "userDetailPostsEmptyTitle", "userDetailPostsEmptyDesc",
      "userDetailCommentsEmptyTitle", "userDetailCommentsEmptyDesc", "categoriesListTitle",
      "newCategory", "categoriesNote", "newCategoryTitle", "slugLabel", "slugPlaceholder",
      "slugEditHint", "slugCreateHint", "sortHint", "nameZhPlaceholder", "nameEnPlaceholder",
      "nameRuPlaceholder", "nameRuHint", "showOnSiteLabel", "showLabel", "categoriesDesc",
      "categoriesEmptyTitle", "categoriesEmptyDesc", "homeCategoryNote", "categoryEnabled",
      "categoryHidden",
    ],
    /** 中英文同值条目：表头 slug 与权益 JSON 示例，不参与“英文不同”校验。 */
    sameStrings: ["colSlug", "levelsPerksPlaceholder"],
    functions: [
      "requestFailed", "postsTitle", "reportsTitle", "usersTitle", "categoriesTitle", "ledgerTitle",
      "banSectionTitle", "editPostTitle", "countsTitle", "userDetailTitle", "userDetailDesc",
      "checkinSummary", "streakSummary", "daysLabel", "favoritesShares", "pointsAvailable",
      "viewsCount", "banUntil", "ipHashLabel", "moderateReasonPrompt", "postModerated",
      "postEdited", "countsUpdated", "switchModeConfirm", "reviewModeSwitched", "levelPerksError",
      "levelSaved", "levelAdjusted", "pointsAdjusted", "reportResolvedOk", "banConfirm",
      "categoryCreated", "categorySaved", "categoryToggled", "categoryDeleted",
      "deleteCategoryTitle", "deleteCategoryDesc", "banUserPrompt", "banUserConfirm",
      "editCategoryTitle", "hiddenCategory",
    ],
    records: ["postStatusLabels", "reportStatusLabels", "reportTargetLabels", "moderateActionLabels", "countsFieldLabels", "userStatusLabels"],
  } as const;

  it("community 分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
    for (const locale of ["zh", "en"] as const) {
      // 经 unknown 中转：分区含函数值，直接 as Record 会触发 TS2352（wave ② 块同款报错）。
      const s = ADMIN_I18N[locale][SEC.key] as unknown as Record<string, unknown>;
      expect(s, `${locale}.${SEC.key}`).toBeTruthy();
      for (const k of [...SEC.strings, ...SEC.sameStrings]) {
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

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const k of SEC.strings) {
      const zh = (ADMIN_I18N.zh[SEC.key] as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en[SEC.key] as unknown as Record<string, string>)[k];
      expect(en, `${SEC.key}.${k}`).not.toBe(zh);
    }
  });

  it("映射记录中英文键一一对应", () => {
    // 直接取分区属性，不经 Record 断言（同上，避 TS2352）。
    for (const k of SEC.records) {
      const zh = Object.keys(ADMIN_I18N.zh.community[k]).sort();
      const en = Object.keys(ADMIN_I18N.en.community[k]).sort();
      expect(en, `${SEC.key}.${k}`).toEqual(zh);
    }
  });

  it("中英文同值条目（表头 slug 与权益 JSON 示例）", () => {
    expect(ADMIN_I18N.zh.community.colSlug).toBe("slug");
    expect(ADMIN_I18N.en.community.colSlug).toBe(ADMIN_I18N.zh.community.colSlug);
    expect(ADMIN_I18N.zh.community.levelsPerksPlaceholder).toBe('{"dailyPostLimit": 10}');
    expect(ADMIN_I18N.en.community.levelsPerksPlaceholder).toBe(ADMIN_I18N.zh.community.levelsPerksPlaceholder);
  });

  it("函数型条目插值正确、映射记录值正确", () => {
    const zh = ADMIN_I18N.zh.community;
    const en = ADMIN_I18N.en.community;
    expect(zh.requestFailed(404)).toBe("请求失败（HTTP 404）");
    expect(en.requestFailed(404)).toBe("Request failed (HTTP 404)");
    expect(zh.postsTitle(12)).toBe("帖子（共 12 条）");
    expect(en.postsTitle(12)).toBe("Posts (12 total)");
    expect(zh.reportsTitle(3)).toBe("举报（共 3 条）");
    expect(en.reportsTitle(3)).toBe("Reports (3 total)");
    expect(zh.usersTitle(100)).toBe("社区用户（共 100 人）");
    expect(en.usersTitle(100)).toBe("Community users (100 total)");
    expect(zh.categoriesTitle(7)).toBe("分类（共 7 个）");
    expect(en.categoriesTitle(7)).toBe("Categories (7 total)");
    expect(zh.ledgerTitle(5)).toBe("积分明细（共 5 条）");
    expect(en.ledgerTitle(5)).toBe("Points ledger (5 total)");
    expect(zh.banSectionTitle("用户封禁", 2)).toBe("用户封禁（2 条）");
    expect(en.banSectionTitle("User bans", 2)).toBe("User bans (2)");
    expect(zh.editPostTitle("测试帖")).toBe("编辑帖子：「测试帖」");
    expect(en.editPostTitle("Test post")).toBe("Edit post: “Test post”");
    expect(zh.countsTitle("测试帖")).toBe("展示数据调整：「测试帖」");
    expect(en.countsTitle("Test post")).toBe("Adjust display data: “Test post”");
    expect(zh.userDetailTitle("阿土")).toBe("用户详情：阿土");
    expect(en.userDetailTitle("Alice")).toBe("User details: Alice");
    expect(zh.userDetailDesc(5, "黄金会员", "2026-01-02 03:04:05")).toBe("等级 V5（黄金会员）· 注册于 2026-01-02 03:04:05");
    expect(en.userDetailDesc(5, "Gold", "2026-01-02 03:04:05")).toBe("Level V5 (Gold) · Registered 2026-01-02 03:04:05");
    expect(zh.checkinSummary(10, 3)).toBe("共签到 10 天，当前连续 3 天。");
    expect(en.checkinSummary(10, 3)).toBe("Checked in 10 days in total, current streak 3 days.");
    expect(zh.streakSummary(4, 20)).toBe("4 档 · 共 20 人");
    expect(en.streakSummary(4, 20)).toBe("4 tiers · 20 people total");
    expect(zh.daysLabel(1)).toBe("1 天");
    expect(zh.daysLabel(5)).toBe("5 天");
    expect(en.daysLabel(1)).toBe("1 day");
    expect(en.daysLabel(5)).toBe("5 days");
    expect(zh.favoritesShares(3, 2)).toBe("收藏 3 · 分享 2");
    expect(en.favoritesShares(3, 2)).toBe("3 favorites · 2 shares");
    expect(zh.pointsAvailable(100, 40)).toBe("100（可用 40）");
    expect(en.pointsAvailable(100, 40)).toBe("100 (40 available)");
    expect(zh.viewsCount(7)).toBe("7 浏览");
    expect(en.viewsCount(7)).toBe("7 views");
    expect(zh.banUntil("2026-12-09")).toBe("至 2026-12-09");
    expect(en.banUntil("2026-12-09")).toBe("Until 2026-12-09");
    expect(zh.ipHashLabel("abcdef123456")).toBe("IP（哈希 abcdef123456…）");
    expect(en.ipHashLabel("abcdef123456")).toBe("IP (hash abcdef123456…)");
    expect(zh.moderateReasonPrompt("驳回")).toBe("驳回原因（将通知作者，必填）：");
    expect(en.moderateReasonPrompt("Reject")).toBe("Reject reason (the author will be notified, required):");
    expect(zh.postModerated("测试帖", "通过")).toBe("帖子「测试帖」已处理（通过）。");
    expect(en.postModerated("Test post", "Approve")).toBe("Post “Test post” handled (Approve).");
    expect(zh.postEdited("测试帖")).toBe("帖子「测试帖」已编辑（已记审计并通知作者）。");
    expect(en.postEdited("Test post")).toBe("Post “Test post” edited (audit-logged, author notified).");
    expect(zh.countsUpdated("测试帖", ["浏览量", "点赞数"])).toBe("帖子「测试帖」展示数据已更新（浏览量、点赞数），手动锁定，前台即刻显示，已记审计。");
    expect(en.countsUpdated("Test post", ["Views", "Likes"])).toBe("Display data for post “Test post” updated (Views, Likes), manually locked, live on the site now, audit-logged.");
    expect(zh.switchModeConfirm("先审后发")).toBe("确定把审核模式切换为「先审后发」吗？切换即时生效并记审计；切换不影响已发帖子。V5 及以上用户发帖仍免审。");
    expect(en.switchModeConfirm("Review first")).toBe("Switch the review mode to “Review first”? It takes effect immediately and is audit-logged; existing posts are unaffected. V5+ users still post without review.");
    expect(zh.reviewModeSwitched("先审后发")).toBe("审核模式已切换为先审后发。");
    expect(en.reviewModeSwitched("Review first")).toBe("Review mode switched to Review first.");
    expect(zh.levelPerksError(3)).toBe("等级 V3 的权益 JSON 格式不正确（须为 JSON 对象，如 {\"dailyPostLimit\": 10}），未保存。");
    expect(en.levelPerksError(3)).toBe("Level V3 perks JSON is invalid (must be a JSON object, e.g. {\"dailyPostLimit\": 10}); not saved.");
    expect(zh.levelSaved(3)).toBe("等级 V3 已保存。");
    expect(en.levelSaved(3)).toBe("Level V3 saved.");
    expect(zh.levelAdjusted(5)).toBe("用户等级已手动调整为 V5（手动锁定，已记审计并通知用户）。");
    expect(en.levelAdjusted(5)).toBe("User level manually set to V5 (manually locked, audit-logged, user notified).");
    expect(zh.pointsAdjusted(10)).toBe("已加 10 积分（已记审计并通知用户）。");
    expect(zh.pointsAdjusted(-5)).toBe("已扣 5 积分（已记审计并通知用户）。");
    expect(en.pointsAdjusted(10)).toBe("Added 10 points (audit-logged, user notified).");
    expect(en.pointsAdjusted(-5)).toBe("Deducted 5 points (audit-logged, user notified).");
    expect(zh.reportResolvedOk(true)).toBe("举报已处理（成立，作者按规则扣分）。");
    expect(zh.reportResolvedOk(false)).toBe("举报已驳回。");
    expect(en.reportResolvedOk(true)).toBe("Report upheld (author loses points per the rules).");
    expect(en.reportResolvedOk(false)).toBe("Report dismissed.");
    expect(zh.banConfirm("user", "u123", "多次发广告")).toBe("确定封禁用户 u123 吗？封禁后该用户登录会话将被吊销。原因：多次发广告。该操作记审计并通知用户。");
    expect(zh.banConfirm("ip", "203.0.113.10", "多次发广告")).toBe("确定封禁IP 203.0.113.10 吗？IP 封禁默认只封写操作，不封只读访问。原因：多次发广告。该操作记审计并通知用户。");
    expect(en.banConfirm("user", "u123", "spam")).toBe("Ban user u123? The user's login sessions will be revoked. Reason: spam. This is audit-logged and the user is notified.");
    expect(en.banConfirm("ip", "203.0.113.10", "spam")).toBe("Ban IP 203.0.113.10? IP bans block writes only by default, not read access. Reason: spam. This is audit-logged and the user is notified.");
    expect(zh.categoryCreated("events", "活动专区", "Events", "События")).toBe("已新建分类 events（活动专区 / Events / События），前台导航与发帖表单即时生效。");
    expect(en.categoryCreated("events", "活动专区", "Events", "События")).toBe("Category events created (活动专区 / Events / События); site nav and the post form take effect immediately.");
    expect(zh.categorySaved("events", "活动专区", "Events", "События")).toBe("分类 events 已保存（活动专区 / Events / События），前台即时生效。");
    expect(en.categorySaved("events", "活动专区", "Events", "События")).toBe("Category events saved (活动专区 / Events / События); live on the site immediately.");
    expect(zh.categoryToggled("events", true)).toBe("分类 events 已启用，前台导航恢复显示。");
    expect(zh.categoryToggled("events", false)).toBe("分类 events 已隐藏，前台导航不再显示，已有帖子不受影响。");
    expect(en.categoryToggled("events", true)).toBe("Category events enabled; it shows in the site nav again.");
    expect(en.categoryToggled("events", false)).toBe("Category events hidden; it no longer shows in the site nav, existing posts are unaffected.");
    expect(zh.categoryDeleted("events")).toBe("已删除分类 events。");
    expect(en.categoryDeleted("events")).toBe("Category events deleted.");
    expect(zh.deleteCategoryTitle("events")).toBe("删除分类 events？");
    expect(en.deleteCategoryTitle("events")).toBe("Delete category events?");
    expect(zh.deleteCategoryDesc("活动专区", "Events", 0)).toBe("将删除分类“活动专区 / Events”。帖子本身不会被删除，删除后不可恢复。");
    expect(zh.deleteCategoryDesc("活动专区", "Events", 3)).toBe("将删除分类“活动专区 / Events”。该分类下还有 3 条帖子，服务端会拒绝删除（请先隐藏分类）；帖子本身不会被删除，删除后不可恢复。");
    expect(en.deleteCategoryDesc("活动专区", "Events", 0)).toBe("Category “活动专区 / Events” will be deleted. The posts themselves will not be deleted; deletion cannot be undone.");
    expect(en.deleteCategoryDesc("活动专区", "Events", 3)).toBe("Category “活动专区 / Events” will be deleted. It still has 3 posts, so the server will refuse deletion (hide the category first); The posts themselves will not be deleted; deletion cannot be undone.");
    expect(zh.banUserPrompt("阿土")).toBe("封禁用户 阿土 的原因（必填，记审计并通知用户）：");
    expect(en.banUserPrompt("Alice")).toBe("Reason for banning user Alice (required, audit-logged, user notified):");
    expect(zh.banUserConfirm("阿土", "多次发广告")).toBe("确定封禁用户 阿土 吗？封禁后该用户登录会话将被吊销。原因：多次发广告。该操作记审计并通知用户。");
    expect(en.banUserConfirm("Alice", "spam")).toBe("Ban user Alice? Their login sessions will be revoked. Reason: spam. This is audit-logged and the user is notified.");
    expect(zh.editCategoryTitle("events")).toBe("编辑分类 events");
    expect(en.editCategoryTitle("events")).toBe("Edit category events");
    expect(zh.hiddenCategory("日常生活")).toBe("日常生活（已隐藏）");
    expect(en.hiddenCategory("日常生活")).toBe("日常生活 (hidden)");
    expect(zh.postStatusLabels).toEqual({ pending: "待审核", published: "已发布", rejected: "已驳回", hidden: "已隐藏" });
    expect(en.postStatusLabels).toEqual({ pending: "Pending review", published: "Published", rejected: "Rejected", hidden: "Hidden" });
    expect(zh.reportStatusLabels).toEqual({ open: "未处理", resolved: "已处理", dismissed: "已驳回" });
    expect(en.reportStatusLabels).toEqual({ open: "Open", resolved: "Resolved", dismissed: "Dismissed" });
    expect(zh.reportTargetLabels).toEqual({ post: "帖子", comment: "评论" });
    expect(en.reportTargetLabels).toEqual({ post: "Post", comment: "Comment" });
    expect(zh.moderateActionLabels).toEqual({ approve: "通过", reject: "驳回", hide: "隐藏", restore: "恢复发布", delete: "删除" });
    expect(en.moderateActionLabels).toEqual({ approve: "Approve", reject: "Reject", hide: "Hide", restore: "Restore", delete: "Delete" });
    expect(zh.countsFieldLabels).toEqual({ views: "浏览量", likes: "点赞数", favorites: "收藏数", shares: "分享数", comments: "评论数" });
    expect(en.countsFieldLabels).toEqual({ views: "Views", likes: "Likes", favorites: "Favorites", shares: "Shares", comments: "Comments" });
    expect(zh.userStatusLabels).toEqual({ active: "正常", disabled: "禁用" });
    expect(en.userStatusLabels).toEqual({ active: "Active", disabled: "Disabled" });
  });
});

describe("后台双语词典 wave ⑤ C（3 个小页：articleCategories / articleTopics / articleStats）", () => {
  const SECTIONS = [
    {
      key: "articleCategories",
      strings: ["title", "intro", "loadFailed", "enRequired", "slugInvalid", "unsavedClose", "addChannel", "newChannel", "formDesc", "close", "slugLabel", "slugPlaceholder", "sortLabel", "sortPlaceholder", "enPlaceholder", "otherPlaceholder", "enableLabel", "publicLabel", "save", "cancel", "listTitle", "listDesc", "emptyTitle", "emptyDesc", "colChannel", "colZhName", "colEnName", "colSort", "colEnabled", "colPublic", "colUsage", "colActions", "enabled", "disabled", "publicOn", "publicOff", "unused", "edit", "del", "confirmDesc", "confirmLabel"],
      functions: ["editTitle", "usedArticles", "confirmTitle", "saved", "deleted"] as const,
      records: [] as const,
    },
    {
      key: "articleTopics",
      strings: ["title", "intro", "loadFailed", "created", "updated", "statusUpdated", "deleted", "newTitle", "titleLabel", "targetPlatformLabel", "targetPlatformPlaceholder", "keywordsLabel", "assigneeLabel", "dueLabel", "angleLabel", "intentLabel", "sourcesLabel", "createBtn", "categoryLabel", "saveEdit", "cancel", "statusFilter", "allStatuses", "listTitleEmpty", "colTitle", "colTargetPlatform", "colStatus", "colAssignee", "colDue", "colActions", "edit", "changeStatus", "del"],
      functions: ["confirmDelete", "editTitle", "listTitle"] as const,
      records: ["statusLabels"] as const,
    },
    {
      key: "articleStats",
      strings: ["title", "intro", "loadFailed", "statSaved", "dueSection", "duePrefix", "dueUnit", "dueNote", "publishDueBtn", "categoryShare", "categoryShareSource", "viewsClicks", "performanceTitleEmpty", "performanceDesc", "colCategory", "colStatus", "colPublish", "colViews", "colClicks", "colReminder", "colActions", "expired", "stale", "viewStats", "chartViews", "chartClicks", "dailySource", "colDate", "colNote", "dateLabel", "viewsLabel", "clicksLabel", "noteLabel", "notePlaceholder", "saveStatBtn", "otherCategory", "centerLabel"],
      functions: ["publishDueDone", "dueSlugs", "viewsClicksSource", "performanceTitle", "scheduled", "dailyStatsTitle"] as const,
      records: [] as const,
    },
  ] as const;

  it("3 个分区中英文键齐全、字符串条目非空、函数型条目为函数", () => {
    for (const sec of SECTIONS) {
      for (const locale of ["zh", "en"] as const) {
        const s = ADMIN_I18N[locale][sec.key] as Record<string, unknown>;
        expect(s, `${locale}.${sec.key}`).toBeTruthy();
        for (const k of sec.strings) {
          expect(typeof s[k], `${locale}.${sec.key}.${k}`).toBe("string");
          expect((s[k] as string).length, `${locale}.${sec.key}.${k}`).toBeGreaterThan(0);
        }
        for (const k of sec.functions) {
          expect(typeof s[k], `${locale}.${sec.key}.${k}`).toBe("function");
        }
        for (const k of sec.records) {
          expect(typeof s[k], `${locale}.${sec.key}.${k}`).toBe("object");
          expect(Object.keys(s[k] as Record<string, string>).length, `${locale}.${sec.key}.${k}`).toBeGreaterThan(0);
          for (const [rk, rv] of Object.entries(s[k] as Record<string, string>)) {
            expect(rv.length, `${locale}.${sec.key}.${k}.${rk}`).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const sec of SECTIONS) {
      for (const k of sec.strings) {
        const zh = (ADMIN_I18N.zh[sec.key] as unknown as Record<string, string>)[k];
        const en = (ADMIN_I18N.en[sec.key] as unknown as Record<string, string>)[k];
        expect(en, `${sec.key}.${k}`).not.toBe(zh);
      }
    }
  });

  it("映射记录中英文键一一对应", () => {
    for (const sec of SECTIONS) {
      for (const k of sec.records) {
        const zh = Object.keys((ADMIN_I18N.zh[sec.key] as unknown as Record<string, Record<string, string>>)[k]).sort();
        const en = Object.keys((ADMIN_I18N.en[sec.key] as unknown as Record<string, Record<string, string>>)[k]).sort();
        expect(en, `${sec.key}.${k}`).toEqual(zh);
      }
    }
  });

  it("函数型条目插值正确", () => {
    const zh = ADMIN_I18N.zh;
    const en = ADMIN_I18N.en;
    expect(zh.articleCategories.editTitle("crypto-casino")).toBe("编辑频道：crypto-casino");
    expect(en.articleCategories.editTitle("crypto-casino")).toBe("Edit channel: crypto-casino");
    expect(zh.articleCategories.usedArticles(3)).toBe("3 篇文章");
    expect(en.articleCategories.usedArticles(3)).toBe("3 articles");
    expect(zh.articleCategories.confirmTitle("news")).toBe("删除频道「news」？");
    expect(en.articleCategories.confirmTitle("news")).toBe("Delete channel “news”?");
    expect(zh.articleCategories.saved("news")).toBe("频道「news」已保存（改动已记审计；前台分类 chips 与眉标即时生效）。");
    expect(en.articleCategories.saved("news")).toBe("Channel “news” saved (change audit-logged; frontend category chips and badges update immediately).");
    expect(zh.articleCategories.deleted("news")).toBe("频道「news」已删除（已记审计）。");
    expect(en.articleCategories.deleted("news")).toBe("Channel “news” deleted (audit-logged).");
    expect(zh.articleTopics.confirmDelete("BTC 2026")).toBe("删除选题「BTC 2026」？");
    expect(en.articleTopics.confirmDelete("BTC 2026")).toBe("Delete topic “BTC 2026”?");
    expect(zh.articleTopics.editTitle("BTC 2026")).toBe("编辑选题：BTC 2026");
    expect(en.articleTopics.editTitle("BTC 2026")).toBe("Edit topic: BTC 2026");
    expect(zh.articleTopics.listTitle(5)).toBe("选题（共 5 条）");
    expect(en.articleTopics.listTitle(5)).toBe("Topics (5)");
    expect(zh.articleStats.publishDueDone(2, [])).toBe("定时发布检查完成：发布 2 篇，跳过 0 篇。");
    expect(en.articleStats.publishDueDone(2, [])).toBe("Scheduled publish check done: published 2, skipped 0.");
    expect(zh.articleStats.publishDueDone(1, [{ slug: "a", reason: "未到时间" }])).toBe("定时发布检查完成：发布 1 篇，跳过 1 篇（a：未到时间）。");
    expect(en.articleStats.publishDueDone(1, [{ slug: "a", reason: "not yet due" }])).toBe("Scheduled publish check done: published 1, skipped 1 (a: not yet due).");
    expect(zh.articleStats.dueSlugs([])).toBe("。");
    expect(en.articleStats.dueSlugs([])).toBe(".");
    expect(zh.articleStats.dueSlugs(["a", "b"])).toBe("（a、b）");
    expect(en.articleStats.dueSlugs(["a", "b"])).toBe(" (a, b)");
    expect(zh.articleStats.viewsClicksSource(123)).toBe("来源：cms_articles · 累计浏览 123 次 · 选中单篇文章后下方显示按日趋势");
    expect(en.articleStats.viewsClicksSource(123)).toBe("Source: cms_articles · 123 total views · select an article to see its daily trend below");
    expect(zh.articleStats.performanceTitle(10, 123)).toBe("文章表现（共 10 篇，累计浏览 123 次）");
    expect(en.articleStats.performanceTitle(10, 123)).toBe("Article performance (10 articles, 123 total views)");
    expect(zh.articleStats.scheduled("2026-12-03")).toBe("排期 2026-12-03");
    expect(en.articleStats.scheduled("2026-12-03")).toBe("Scheduled 2026-12-03");
    expect(zh.articleStats.dailyStatsTitle("hello")).toBe("单日统计：hello");
    expect(en.articleStats.dailyStatsTitle("hello")).toBe("Daily stats: hello");
  });

  it("选题状态中文标签与页面原值同值", () => {
    expect(ADMIN_I18N.zh.articleTopics.statusLabels).toEqual({
      idea: "想法",
      researching: "调研中",
      drafting: "撰写中",
      review: "审核中",
      published: "已发布",
      dropped: "已放弃",
    });
    expect(ADMIN_I18N.en.articleTopics.statusLabels).toEqual({
      idea: "Idea",
      researching: "Researching",
      drafting: "Drafting",
      review: "In review",
      published: "Published",
      dropped: "Dropped",
    });
  });
});
