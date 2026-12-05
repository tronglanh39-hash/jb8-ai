/**
 * JB8.ai — JB8 游戏后台双语词典（fun-removal 阶段 3）。
 *
 * 独立文件，不碰 lib/admin-i18n.ts（共用文件，整合 lane 再并入）：
 * 后台只中英双语；resolveAdminLocale() 仍从 lib/admin-i18n.ts 取，
 * 本文件只提供 games 分区的 zh/en 文案。
 *
 * 接入状态文案只陈述真实情况：providerApi / wallet / settlement
 * 当前全部未接入（见 lib/games.ts GAME_INTEGRATION_STATUS），
 * 后台展示为“未接入”，不渲染任何“已接入/可用”假状态。
 */

export type AdminGamesLocale = "zh" | "en";

export interface AdminGamesDict {
  title: string;
  intro: string;
  tabGames: string;
  tabDisplay: string;
  tabIntegration: string;
  searchPlaceholder: string;
  statusFilter: string;
  allStatuses: string;
  statusDraft: string;
  statusPublished: string;
  statusArchived: string;
  addGame: string;
  editGame: string;
  newGame: string;
  fieldSlug: string;
  fieldTitle: string;
  fieldSummary: string;
  fieldDescription: string;
  fieldRules: string;
  fieldCategory: string;
  fieldProvider: string;
  fieldPlayUrl: string;
  fieldPlayUrlHint: string;
  fieldLogoPath: string;
  fieldCoverColor: string;
  fieldSort: string;
  fieldFeatured: string;
  fieldStatus: string;
  noCategory: string;
  noProvider: string;
  publish: string;
  unpublish: string;
  archive: string;
  restore: string;
  edit: string;
  delete: string;
  save: string;
  cancel: string;
  colTitle: string;
  colCategory: string;
  colProvider: string;
  colStatus: string;
  colFeatured: string;
  colSort: string;
  colActions: string;
  emptyTitle: string;
  emptyDesc: string;
  confirmDelete: string;
  confirmPublish: string;
  confirmUnpublish: string;
  confirmArchive: string;
  confirmRestore: string;
  confirm: string;
  loadFailed: string;
  updated: string;
  created: string;
  deleted: string;
  slugError: string;
  titleRequired: string;
  urlError: string;
  // 分类
  catTitle: string;
  catIntro: string;
  addCategory: string;
  editCategory: string;
  fieldName: string;
  fieldDescriptionShort: string;
  fieldIcon: string;
  colName: string;
  colSlug: string;
  colActive: string;
  active: string;
  inactive: string;
  emptyCatTitle: string;
  emptyCatDesc: string;
  confirmDeleteCat: string;
  catInUse: string;
  // 供应商
  provTitle: string;
  provIntro: string;
  addProvider: string;
  editProvider: string;
  fieldWebsite: string;
  fieldIntegration: string;
  fieldApiBase: string;
  fieldNotes: string;
  integrationNotConnected: string;
  integrationPending: string;
  integrationConnected: string;
  integrationNote: string;
  colWebsite: string;
  colIntegration: string;
  emptyProvTitle: string;
  emptyProvDesc: string;
  confirmDeleteProv: string;
  provInUse: string;
  // 展示配置
  displayTitle: string;
  displayIntro: string;
  displayKey: string;
  displayValue: string;
  displayAdd: string;
  displaySaved: string;
  displayKeysHint: string;
  // 接入状态
  integrationTitle: string;
  integrationIntro: string;
  integrationProviderApi: string;
  integrationWallet: string;
  integrationSettlement: string;
  integrationStatusValue: string;
}

const ZH: AdminGamesDict = {
  title: "JB8 游戏管理",
  intro: "游戏、分类、供应商、上下架与展示配置。没有真实游戏数据时前台只显示“暂无游戏”，不在此录入任何虚构内容。",
  tabGames: "游戏",
  tabDisplay: "展示配置",
  tabIntegration: "接入状态",
  searchPlaceholder: "搜索游戏标题 / slug…",
  statusFilter: "状态筛选",
  allStatuses: "全部状态",
  statusDraft: "草稿",
  statusPublished: "已发布",
  statusArchived: "已下架",
  addGame: "新增游戏",
  editGame: "编辑游戏",
  newGame: "新增游戏",
  fieldSlug: "slug（唯一标识）",
  fieldTitle: "标题",
  fieldSummary: "简介",
  fieldDescription: "详细介绍",
  fieldRules: "游戏规则",
  fieldCategory: "分类",
  fieldProvider: "供应商",
  fieldPlayUrl: "试玩链接",
  fieldPlayUrlHint: "只填真实试玩地址；留空则前台不显示试玩入口，绝不填占位链接。",
  fieldLogoPath: "Logo 路径",
  fieldCoverColor: "封面色",
  fieldSort: "排序",
  fieldFeatured: "热门推荐",
  fieldStatus: "状态",
  noCategory: "未分类",
  noProvider: "无供应商",
  publish: "发布",
  unpublish: "下架",
  archive: "归档",
  restore: "恢复",
  edit: "编辑",
  delete: "删除",
  save: "保存",
  cancel: "取消",
  colTitle: "标题",
  colCategory: "分类",
  colProvider: "供应商",
  colStatus: "状态",
  colFeatured: "热门",
  colSort: "排序",
  colActions: "操作",
  emptyTitle: "暂无游戏",
  emptyDesc: "还没有录入任何游戏。等用户提供真实游戏内容后再在此新增，当前不要上架空列表。",
  confirmDelete: "确定删除该游戏吗？删除后前台不再展示，可在回收站恢复。",
  confirmPublish: "确定发布该游戏吗？发布后前台大厅可见。",
  confirmUnpublish: "确定下架该游戏吗？下架后前台不再展示。",
  confirmArchive: "确定归档该游戏吗？",
  confirmRestore: "确定恢复该游戏吗？",
  confirm: "确定",
  loadFailed: "加载失败",
  updated: "已更新",
  created: "已创建",
  deleted: "已删除",
  slugError: "slug 须为小写字母、数字或连字符",
  titleRequired: "标题为必填",
  urlError: "链接须为 http(s) URL",
  catTitle: "游戏分类管理",
  catIntro: "游戏大厅的分类。分类本身不含任何游戏条目，只作归类。",
  addCategory: "新增分类",
  editCategory: "编辑分类",
  fieldName: "名称",
  fieldDescriptionShort: "描述",
  fieldIcon: "图标",
  colName: "名称",
  colSlug: "slug",
  colActive: "启用",
  active: "启用",
  inactive: "停用",
  emptyCatTitle: "暂无分类",
  emptyCatDesc: "还没有游戏分类。先建分类，再录入游戏。",
  confirmDeleteCat: "确定删除该分类吗？分类下已有游戏时不可删除。",
  catInUse: "该分类下已有游戏，不可删除",
  provTitle: "游戏供应商管理",
  provIntro: "游戏内容供应商。接入状态只记录真实情况，默认未接入。",
  addProvider: "新增供应商",
  editProvider: "编辑供应商",
  fieldWebsite: "官网链接",
  fieldIntegration: "接入状态",
  fieldApiBase: "API 地址",
  fieldNotes: "备注",
  integrationNotConnected: "未接入",
  integrationPending: "接入中",
  integrationConnected: "已接入",
  integrationNote: "仅当真实完成接入后才可改为“已接入”，不得虚构接入状态。",
  colWebsite: "官网",
  colIntegration: "接入状态",
  emptyProvTitle: "暂无供应商",
  emptyProvDesc: "还没有游戏供应商。供应商信息须为真实内容，不得虚构。",
  confirmDeleteProv: "确定删除该供应商吗？已有游戏引用该供应商时不可删除。",
  provInUse: "已有游戏引用该供应商，不可删除",
  displayTitle: "游戏展示配置",
  displayIntro: "大厅展示位键值配置（走通用 key/value，不另建一套配置系统）。",
  displayKey: "配置键",
  displayValue: "配置值",
  displayAdd: "保存配置",
  displaySaved: "展示配置已保存",
  displayKeysHint: "常用键：hero_game_slug（首页推荐游戏 slug）、hot_limit（热门区数量）、lobby_title（大厅标题覆盖）。值为空表示不启用该项。",
  integrationTitle: "接入状态",
  integrationIntro: "游戏 API、虚拟积分钱包、结算接口均为预留位，当前全部未接入。真实接入后由对接 lane 更新状态，本页不展示任何虚构的“可用”功能。",
  integrationProviderApi: "游戏供应商 API",
  integrationWallet: "虚拟积分钱包",
  integrationSettlement: "结算接口",
  integrationStatusValue: "未接入",
};

const EN: AdminGamesDict = {
  title: "JB8 Games",
  intro: "Games, categories, providers, publishing and display settings. With no real game data the lobby only shows “No games yet” — never enter fictional content here.",
  tabGames: "Games",
  tabDisplay: "Display",
  tabIntegration: "Integrations",
  searchPlaceholder: "Search by game title / slug…",
  statusFilter: "Status filter",
  allStatuses: "All statuses",
  statusDraft: "Draft",
  statusPublished: "Published",
  statusArchived: "Archived",
  addGame: "Add game",
  editGame: "Edit game",
  newGame: "Add game",
  fieldSlug: "slug (unique)",
  fieldTitle: "Title",
  fieldSummary: "Summary",
  fieldDescription: "Description",
  fieldRules: "Rules",
  fieldCategory: "Category",
  fieldProvider: "Provider",
  fieldPlayUrl: "Play URL",
  fieldPlayUrlHint: "Only a real play URL. Leave empty and the lobby shows no play button — never use a placeholder link.",
  fieldLogoPath: "Logo path",
  fieldCoverColor: "Cover color",
  fieldSort: "Sort order",
  fieldFeatured: "Featured",
  fieldStatus: "Status",
  noCategory: "Uncategorized",
  noProvider: "No provider",
  publish: "Publish",
  unpublish: "Unpublish",
  archive: "Archive",
  restore: "Restore",
  edit: "Edit",
  delete: "Delete",
  save: "Save",
  cancel: "Cancel",
  colTitle: "Title",
  colCategory: "Category",
  colProvider: "Provider",
  colStatus: "Status",
  colFeatured: "Featured",
  colSort: "Sort",
  colActions: "Actions",
  emptyTitle: "No games yet",
  emptyDesc: "No games have been added. Add real games here only after the user provides real game content.",
  confirmDelete: "Delete this game? It will no longer show in the lobby and can be restored.",
  confirmPublish: "Publish this game? It will become visible in the lobby.",
  confirmUnpublish: "Unpublish this game? It will no longer show in the lobby.",
  confirmArchive: "Archive this game?",
  confirmRestore: "Restore this game?",
  confirm: "Confirm",
  loadFailed: "Failed to load",
  updated: "Updated",
  created: "Created",
  deleted: "Deleted",
  slugError: "slug must be lowercase letters, digits or hyphens",
  titleRequired: "Title is required",
  urlError: "URL must be an http(s) URL",
  catTitle: "Game categories",
  catIntro: "Categories for the game lobby. Categories hold no games by themselves.",
  addCategory: "Add category",
  editCategory: "Edit category",
  fieldName: "Name",
  fieldDescriptionShort: "Description",
  fieldIcon: "Icon",
  colName: "Name",
  colSlug: "slug",
  colActive: "Active",
  active: "Active",
  inactive: "Inactive",
  emptyCatTitle: "No categories yet",
  emptyCatDesc: "No game categories yet. Create categories before adding games.",
  confirmDeleteCat: "Delete this category? Categories with games cannot be deleted.",
  catInUse: "This category still has games and cannot be deleted",
  provTitle: "Game providers",
  provIntro: "Game content providers. Integration status only records the real state; default is not connected.",
  addProvider: "Add provider",
  editProvider: "Edit provider",
  fieldWebsite: "Website",
  fieldIntegration: "Integration status",
  fieldApiBase: "API base URL",
  fieldNotes: "Notes",
  integrationNotConnected: "Not connected",
  integrationPending: "Connecting",
  integrationConnected: "Connected",
  integrationNote: "Only switch to “Connected” after a real integration is complete. Never fake integration status.",
  colWebsite: "Website",
  colIntegration: "Integration",
  emptyProvTitle: "No providers yet",
  emptyProvDesc: "No game providers yet. Provider info must be real — never invent any.",
  confirmDeleteProv: "Delete this provider? Providers referenced by games cannot be deleted.",
  provInUse: "Games still reference this provider; it cannot be deleted",
  displayTitle: "Display settings",
  displayIntro: "Lobby display slots as generic key/value settings (no separate config system).",
  displayKey: "Key",
  displayValue: "Value",
  displayAdd: "Save setting",
  displaySaved: "Display setting saved",
  displayKeysHint: "Common keys: hero_game_slug (featured game slug), hot_limit (hot section size), lobby_title (lobby title override). An empty value disables the key.",
  integrationTitle: "Integrations",
  integrationIntro: "The game provider API, virtual points wallet and settlement API are reserved slots only — none is connected yet. The integration lane updates the status after a real integration; this page never shows a fictional “available” feature.",
  integrationProviderApi: "Game provider API",
  integrationWallet: "Virtual points wallet",
  integrationSettlement: "Settlement API",
  integrationStatusValue: "Not connected",
};

export function getAdminGamesDict(locale: AdminGamesLocale): AdminGamesDict {
  return locale === "en" ? EN : ZH;
}
