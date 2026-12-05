/**
 * JB8.ai — 后台管理端双语词典（2026-12-02，框架 + 菜单先行；shared 区 2026-12-02 wave ①）。
 *
 * 范围：后台外壳（AdminShell）+ 一级菜单 + 共享件文案（shared 区：ui.tsx /
 * client.tsx / charts.tsx 三件）+ wave ② 6 个小页分区（setup / rolesPage /
 * riskAddresses / articleNew / articleReview / articleKeywords）+ wave ③ A 批 settings / content / platforms 分区 + wave ③ B 批 users / rewards / community 分区 + wave ④
 * SEO 八页分区（seo）与六维评测分区（evaluation：page + 10 个 _components）+ wave ⑤ E 批重大事件分区（platformEvents）+ wave ⑤ A 批总览分区（overview）+ wave ⑤ B 批文章表单分区（articleForm：ArticleForm + [id] 编辑页）+ wave ⑤ C 批文章分类/选题/统计分区（articleCategories / articleTopics / articleStats）+ wave ⑤ J 批推广事件分区（affiliate）+ wave ⑤ 第 2 批 H 组评价审核分区（reviews）+ wave ⑤ 第 2 批 I 组趣站分区（sites）+ wave ⑤ 第 2 批 F 组数据调整分区（displayOverrides）+ wave ⑤ 第 3 批 N 组权限日志分区（audit）+ wave ⑤ 第 3 批 L 组点击榜单分区（leaderboard）+ 榜单审核分区（leaderboardReview）+ 图片上传标签分区（imageUploader）。其余页面
 * 内文案仍为中文，后续 lane 按页迁移。
 * 本模块为纯数据 + 轻量 cookie 读写，不依赖 next/headers
 * 与 D1，可在客户端与测试中直接引用。
 * 语言偏好存 cookie `jb8-admin-locale`（zh/en，默认 zh），一年有效。
 *
 * 后续 lane 照抄模式（每页一个分区，不要往 shared 里塞页面文案）：
 * ① AdminDict 加分区类型（如 `seo: {...}`，函数型条目用于插值）；
 * ② 加 XXX_ZH / XXX_EN 两个常量（与 shared 同构，键必须一一对应）；
 * ③ ADMIN_I18N.zh / .en 各接一行（如 `seo: SEO_ZH`）；
 * ④ 页面渲染体内取一次：`const t = getAdminDict(resolveAdminLocale()).seo;`
 *    （共享件用 `getAdminSharedDict().shared`；SSR 无 document 时回退中文；
 *    AdminShell 切语言写 cookie 后整树重渲染，页面随之取到新语言）。
 * 定版规则：语言名保留母语写法；数据内容（标题/数值/链接）不动只译 UI；
 * types.ts 枚举值与 D1 不动库，只在 UI 层做枚举→文案映射。
 */

export type AdminLocale = "zh" | "en";

export const ADMIN_LOCALE_COOKIE = "jb8-admin-locale";

export interface AdminMenuText {
  label: string;
  description: string;
}

export interface AdminDict {
  menu: Record<string, AdminMenuText>;
  shell: {
    adminTitle: string;
    adminSubtitle: string;
    searchPlaceholder: string;
    noMatch: (q: string) => string;
    navLabel: string;
    navLabelMobile: string;
    openNav: string;
    closeNav: string;
    collapseNav: string;
    expandNav: string;
    notifications: string;
    adminMenu: string;
    backToSite: string;
    viewAuditLog: string;
    logout: string;
    role: string;
    footer: string;
    checking: string;
    language: string;
    pendingFunSitesPrefix: string;
    pendingFunSitesSuffix: string;
    pendingFunSitesSource: string;
    noAuditRecords: string;
    noticeLoadFailed: string;
    loadingNotice: string;
  };
  roles: Record<string, string>;
  /**
   * 共享件文案（wave ①）：app/admin/ui.tsx、client.tsx、charts.tsx 三件的
   * 全部 UI 文案。后续 lane 的页面文案各自加分区，不要往 shared 里塞页面
   * 专属文案；函数型条目用于带插值的文案（状态码、页码、开关标签）。
   */
  shared: {
    /** ui.tsx：PageHead 数据来源前缀。 */
    dataSource: string;
    /** ui.tsx / charts.tsx：空态与无数据（两处共用同一条）。 */
    noData: string;
    /** ui.tsx：Table 空态默认说明。 */
    noRecordsFiltered: string;
    /** ui.tsx：SkeletonTable aria-label。 */
    loading: string;
    /** ui.tsx：ErrorState 标题与重试按钮。 */
    loadFailed: string;
    reload: string;
    /** ui.tsx：ConfirmDialog 默认按钮。 */
    confirmDelete: string;
    cancel: string;
    /** client.tsx：api() staging 只读拦截报错。 */
    stagingReadOnly: string;
    /** client.tsx：api() 请求失败报错（插值 HTTP 状态码）。 */
    requestFailed: (status: number) => string;
    /** client.tsx：useErr 默认报错。 */
    operationFailed: string;
    /** client.tsx：Toggle 无 label 时的 aria-label。 */
    toggleSwitch: string;
    /** client.tsx：Toggle 开/关后缀（插值开关 label，含冒号）。 */
    toggleOn: (label: string) => string;
    toggleOff: (label: string) => string;
    /** client.tsx：SearchInput 默认占位与清除按钮 aria-label。 */
    searchPlaceholder: string;
    clearSearch: string;
    /** client.tsx：Pager 上一页 / 下一页。 */
    prevPage: string;
    nextPage: string;
    /** client.tsx：Pager 页码信息（插值 页 / 总页 / 总条数）。 */
    pageInfo: (page: number, pages: number, total: number) => string;
    /** client.tsx：useDirtyGuard 未保存改动确认弹窗。 */
    unsavedTitle: string;
    unsavedDesc: string;
    discardChanges: string;
    /** charts.tsx：LineChart / DonutChart 的 svg aria-label。 */
    lineChart: string;
    donutChart: string;
    /** charts.tsx：DonutChart 中央合计默认标签。 */
    total: string;
  };
  /** 首次建号页（wave ②）：app/admin/setup/page.tsx。 */
  setup: {
    loading: string;
    closedTitle: string;
    closedDesc: string;
    goLogin: string;
    title: string;
    intro: string;
    email: string;
    displayName: string;
    password: string;
    confirmPassword: string;
    passwordMismatch: string;
    createFailed: string;
    created: string;
    submit: string;
  };
  /** 角色权限矩阵页（wave ②）：app/admin/roles/page.tsx。 */
  rolesPage: {
    title: string;
    intro: string;
    module: string;
    read: string;
    write: string;
    save: string;
    reset: string;
    saving: string;
    saved: string;
    sourceDb: string;
    sourceCode: string;
    locked: string;
    readonly: (role: string) => string;
    loadFail: string;
    empty: string;
    unsavedChanges: string;
    /** 角色键 → 显示名（英文侧为固定译名；中文侧为接口缺省时的回退）。 */
    roleLabels: Record<string, string>;
    /** 模块键 → 显示名（同上）。 */
    moduleLabels: Record<string, string>;
  };
  /** 风险地址页（wave ②）：app/admin/risk-addresses/page.tsx。 */
  riskAddresses: {
    title: string;
    intro: string;
    address: string;
    chain: string;
    entity: string;
    kind: string;
    label: string;
    source: string;
    firstListed: string;
    note: string;
    sourceUrl: string;
    actions: string;
    edit: string;
    del: string;
    add: string;
    save: string;
    cancel: string;
    saving: string;
    saved: string;
    confirmDelete: (address: string) => string;
    notMigrated: string;
    sourceDb: string;
    readonly: (role: string) => string;
    loadFail: string;
    empty: string;
    /** 种类键 → 显示名（与 lib/explorer-risk-addresses 的中文标签同值）。 */
    kindLabels: Record<string, string>;
  };
  /** 新建文章页（wave ②）：app/admin/articles/new/page.tsx（不含 ArticleForm）。 */
  articleNew: {
    title: string;
    intro: string;
    contentTitle: string;
    saving: string;
    saveDraft: string;
    backToList: string;
  };
  /** 文章审核页（wave ②）：app/admin/articles/[id]/review/page.tsx。 */
  articleReview: {
    loading: string;
    loadFailed: string;
    notFound: string;
    title: (slug: string) => string;
    intro: string;
    approve: string;
    reject: string;
    backToEdit: string;
    notInReview: string;
    reviewSection: string;
    commentLabel: string;
    commentPlaceholder: string;
    approved: (status: string) => string;
    rejected: string;
    recordsTitle: (count: number) => string;
    reviewer: string;
    verdict: string;
    comment: string;
    time: string;
    verdictApproved: string;
    verdictRejected: string;
  };
  /** 文章新建/编辑共用表单（wave ⑤ B 批）：app/admin/articles/ArticleForm.tsx + app/admin/articles/[id]/page.tsx（新建页 new/page.tsx 已由 wave ② 迁完，不动）。 */
  articleForm: {
    faqHint: string;
    slugPlaceholder: string;
    slugHint: string;
    category: string;
    author: string;
    editor: string;
    editorHint: string;
    platformCardSlug: string;
    platformCardSlugPlaceholder: string;
    relatedArticles: string;
    relatedPlaceholder: string;
    featuredImage: string;
    featuredImagePlaceholder: string;
    featuredImageHint: string;
    uploadTitle: string;
    imageAlt: string;
    imageAltHint: string;
    scheduledAt: string;
    scheduledPlaceholder: string;
    scheduledHint: string;
    expiresAt: string;
    expiresPlaceholder: string;
    brandLinksTitle: string;
    updateLog: string;
    updateLogPlaceholder: string;
    affiliateDisclosure: string;
    affiliatePlaceholder: string;
    riskDisclosure: string;
    riskPlaceholder: string;
    locale: string;
    status: string;
    /** 翻译状态值 → 显示名（draft / reviewed / published）。 */
    statusLabels: Record<string, string>;
    statusHint: string;
    seoTitle: string;
    seoTitleHint: string;
    requiredHint: string;
    subtitle: string;
    subtitleHint: string;
    sponsorImages: string;
    sponsorImagesPlaceholder: string;
    metaDescription: string;
    metaDescriptionHint: string;
    bodyMarkdown: string;
    keywords: string;
    longtail: string;
    searchIntent: string;
    internalLinks: string;
    externalSources: string;
    localeSwitchNote: string;
    saveTranslationFailed: string;
    createdMsg: string;
    loadFailed: string;
    docsImageError: string;
    translationSaveFailed: (err: string) => string;
    savedMsg: string;
    editTitle: string;
    loadingIntro: string;
    introShort: string;
    notFound: string;
    title: (slug: string) => string;
    intro: string;
    createdTranslationFailed: (err: string) => string;
    saving: string;
    save: string;
    backToList: string;
    goReview: string;
    contentTitle: string;
  };
  /** 关键词库页（wave ②）：app/admin/articles/keywords/page.tsx。 */
  articleKeywords: {
    title: string;
    intro: string;
    loadFailed: string;
    created: string;
    updated: string;
    statusUpdated: string;
    deleted: string;
    confirmDelete: (keyword: string) => string;
    addTitle: string;
    editTitle: (keyword: string) => string;
    listTitle: (total: number) => string;
    listTitleEmpty: string;
    keyword: string;
    language: string;
    category: string;
    volumeNote: string;
    difficultyNote: string;
    notePlaceholder: string;
    addBtn: string;
    saveEdit: string;
    cancel: string;
    filterLanguage: string;
    allLanguages: string;
    volume: string;
    difficulty: string;
    status: string;
    actions: string;
    edit: string;
    del: string;
    changeStatus: string;
    /** 状态值 → 显示名（active / paused / archived）。 */
    statusLabels: Record<string, string>;
  };
  /** 文章分类页（wave ⑤ C）：app/admin/articles/categories/page.tsx。 */
  articleCategories: {
    title: string;
    intro: string;
    loadFailed: string;
    enRequired: string;
    slugInvalid: string;
    unsavedClose: string;
    addChannel: string;
    newChannel: string;
    editTitle: (slug: string) => string;
    formDesc: string;
    close: string;
    slugLabel: string;
    slugPlaceholder: string;
    sortLabel: string;
    sortPlaceholder: string;
    enPlaceholder: string;
    otherPlaceholder: string;
    enableLabel: string;
    publicLabel: string;
    save: string;
    cancel: string;
    listTitle: string;
    listDesc: string;
    emptyTitle: string;
    emptyDesc: string;
    colChannel: string;
    colZhName: string;
    colEnName: string;
    colSort: string;
    colEnabled: string;
    colPublic: string;
    colUsage: string;
    colActions: string;
    enabled: string;
    disabled: string;
    publicOn: string;
    publicOff: string;
    usedArticles: (count: number) => string;
    unused: string;
    edit: string;
    del: string;
    confirmTitle: (slug: string) => string;
    confirmDesc: string;
    confirmLabel: string;
    saved: (slug: string) => string;
    deleted: (slug: string) => string;
  };
  /** 选题库页（wave ⑤ C）：app/admin/articles/topics/page.tsx。 */
  articleTopics: {
    title: string;
    intro: string;
    loadFailed: string;
    created: string;
    updated: string;
    statusUpdated: string;
    deleted: string;
    confirmDelete: (title: string) => string;
    newTitle: string;
    titleLabel: string;
    targetPlatformLabel: string;
    targetPlatformPlaceholder: string;
    keywordsLabel: string;
    assigneeLabel: string;
    dueLabel: string;
    angleLabel: string;
    intentLabel: string;
    sourcesLabel: string;
    createBtn: string;
    editTitle: (title: string) => string;
    categoryLabel: string;
    saveEdit: string;
    cancel: string;
    statusFilter: string;
    allStatuses: string;
    listTitle: (total: number) => string;
    listTitleEmpty: string;
    colTitle: string;
    colTargetPlatform: string;
    colStatus: string;
    colAssignee: string;
    colDue: string;
    colActions: string;
    edit: string;
    changeStatus: string;
    del: string;
    /** 状态值 → 显示名（idea / researching / drafting / review / published / dropped）。 */
    statusLabels: Record<string, string>;
  };
  /** 发布记录与统计页（wave ⑤ C）：app/admin/articles/stats/page.tsx。 */
  articleStats: {
    title: string;
    intro: string;
    loadFailed: string;
    statSaved: string;
    publishDueDone: (published: number, skipped: Array<{ slug: string; reason: string }>) => string;
    dueSection: string;
    duePrefix: string;
    dueUnit: string;
    dueSlugs: (slugs: string[]) => string;
    dueNote: string;
    publishDueBtn: string;
    categoryShare: string;
    categoryShareSource: string;
    viewsClicks: string;
    viewsClicksSource: (totalViews: number) => string;
    performanceTitle: (count: number, totalViews: number) => string;
    performanceTitleEmpty: string;
    performanceDesc: string;
    colCategory: string;
    colStatus: string;
    colPublish: string;
    colViews: string;
    colClicks: string;
    colReminder: string;
    colActions: string;
    scheduled: (date: string) => string;
    expired: string;
    stale: string;
    viewStats: string;
    dailyStatsTitle: (slug: string) => string;
    chartViews: string;
    chartClicks: string;
    dailySource: string;
    colDate: string;
    colNote: string;
    dateLabel: string;
    viewsLabel: string;
    clicksLabel: string;
    noteLabel: string;
    notePlaceholder: string;
    saveStatBtn: string;
    otherCategory: string;
    centerLabel: string;
  };
  /** 趣站资讯页（wave ⑤ 第 2 批 I 组）：app/admin/sites/page.tsx。 */
  sites: {
    title: string;
    intro: string;
    tabFun: string;
    tabReports: string;
    searchLabel: string;
    searchPlaceholder: string;
    statusFilter: string;
    allStatuses: string;
    onlyDeleted: string;
    addFunSite: string;
    addDisabledTitle: string;
    editFunSite: string;
    newFunSite: string;
    fieldTitle: string;
    fieldUrl: string;
    urlError: string;
    urlHint: string;
    fieldCategory: string;
    categoryHint: string;
    fieldCoverColor: string;
    coverColorHint: string;
    coverColorAria: string;
    fieldSort: string;
    fieldSummary: string;
    featured: string;
    save: string;
    cancel: string;
    reviewNoteLabel: string;
    reviewNotePlaceholder: string;
    listTitle: (total: number) => string;
    listTitleEmpty: string;
    listDesc: string;
    sunsetNotice: string;
    colTitle: string;
    colCategory: string;
    colStatus: string;
    colViews: string;
    colLikes: string;
    colSource: string;
    colActions: string;
    restore: string;
    edit: string;
    delete: string;
    emptyFunTitle: string;
    emptyFunDesc: string;
    reportListTitle: (total: number) => string;
    reportListTitleEmpty: string;
    reportListDesc: string;
    colSite: string;
    colReason: string;
    colReporter: string;
    colTime: string;
    emptyReportTitle: string;
    emptyReportDesc: string;
    confirmReview: string;
    confirmReport: string;
    confirmDelete: string;
    loadFailed: string;
    updated: string;
    created: string;
    reviewNoteRequired: string;
    deleted: string;
    restored: string;
    reportUpdated: string;
    approveDesc: string;
    deleteDesc: string;
    /** 审核状态枚举值 → 显示名（pending / approved / rejected / changes_requested）。 */
    statusLabels: Record<string, string>;
    /** 审核动作枚举值 → 显示名（approve / changes_requested / reject）。 */
    reviewActionLabels: Record<string, string>;
    /** 举报处理状态枚举值 → 显示名（reviewing / resolved / dismissed）。 */
    reportStatusLabels: Record<string, string>;
    confirmReviewTitle: (actionLabel: string, title: string) => string;
    reviewNoteDesc: (note: string) => string;
    reviewSubmitted: (actionLabel: string) => string;
    confirmReportTitle: (statusLabel: string) => string;
    reportDesc: (site: string, reason: string) => string;
    confirmDeleteTitle: (title: string) => string;
  };
  /** 推广事件页（wave ⑤ J）：app/admin/affiliate/page.tsx。 */
  affiliate: {
    title: string;
    intro: string;
    loadFailed: string;
    all: string;
    filterEventType: string;
    filterStatus: string;
    /** 事件类型枚举值 → 显示名（click / register / conversion）。 */
    eventTypeLabels: Record<string, string>;
    /** 事件状态枚举值 → 显示名（pending / confirmed / settled / rejected）。 */
    statusLabels: Record<string, string>;
    /** 审核动作 → 显示名（confirmed / settled / rejected）。 */
    actionLabels: Record<string, string>;
    markedDone: (clickId: string, platform: string, eventType: string, action: string) => string;
    pendingTitle: (action: string, clickId: string) => string;
    pendingMeta: (platform: string, eventType: string, amount: string, currency: string, status: string) => string;
    reasonLabel: string;
    reasonPlaceholder: string;
    cancel: string;
    byPlatformTitle: string;
    byStatusTitle: string;
    byStatusDesc: string;
    eventsTitle: (total: number) => string;
    eventsTitleLoading: string;
    funnelTitle: string;
    funnelDesc: string;
    donutTitle: string;
    donutDesc: string;
    donutCenter: string;
    byPlatformHeaders: string[];
    byStatusHeaders: string[];
    eventHeaders: string[];
    emptyAffiliateTitle: string;
    emptyAffiliateDesc: string;
    emptyEventsTitle: string;
    emptyEventsDesc: string;
    terminal: string;
    exportCsv: string;
    footnote: string;
    warnTitle: string;
    warnBody: string;
  };
  /** 评价审核页（wave ⑤ 第 2 批 H 组）：app/admin/reviews/page.tsx。 */
  reviews: {
    title: string;
    intro: string;
    tabReviews: string;
    tabReports: string;
    filterStatus: string;
    all: string;
    platformSlugLabel: string;
    platformSlugPlaceholder: string;
    searchPlaceholder: string;
    counts: (pending: number, approved: number, rejected: number, openReports: number) => string;
    reviewsTitle: (total: number) => string;
    reviewsTitleLoading: string;
    reviewsDesc: string;
    colPlatform: string;
    colRating: string;
    colBody: string;
    colAuthor: string;
    colStatus: string;
    colRepliesReports: string;
    colTime: string;
    colActions: string;
    /** 评分数字 + 单位（如 5分 / 5 pts）。 */
    ratingText: (rating: number) => string;
    repliesText: (count: number) => string;
    openReportsText: (count: number) => string;
    approveBtn: string;
    rejectBtn: string;
    takeDownBtn: string;
    restoreBtn: string;
    replyBtn: string;
    cancelReplyBtn: string;
    editReplyBtn: string;
    deleteReplyBtn: string;
    emptyReviewsTitle: string;
    emptyReviewsDesc: string;
    emptyReportsTitle: string;
    emptyReportsDesc: string;
    replyTitle: string;
    replyLabel: string;
    replyPlaceholder: string;
    publishReplyBtn: string;
    cancelBtn: string;
    editReplyTitle: string;
    editReplyNote: string;
    editReplyPlaceholder: string;
    saveEditBtn: string;
    deleteReplyTitle: string;
    deleteReplyDesc: string;
    confirmDeleteBtn: string;
    /** 驳回原因 prompt（body 截前 60 字，原文不动）。 */
    rejectReasonPrompt: (body: string) => string;
    approvedMsg: string;
    rejectedMsg: string;
    replyPublishedMsg: string;
    replyEditedMsg: string;
    replyDeletedMsg: string;
    loadFailed: string;
    /** 评价状态枚举值 → 显示名（pending / approved / rejected）。 */
    statusLabels: Record<string, string>;
    /** 举报状态枚举值 → 显示名（open / reviewing / resolved / dismissed）。 */
    reportStatusLabels: Record<string, string>;
    reportsTitle: (total: number) => string;
    reportsTitleLoading: string;
    reportsDesc: string;
    colReportedReview: string;
    colReportReason: string;
    colReporter: string;
    colReportStatus: string;
    reviewDeleted: string;
    /** 举报行副行里的“评价+状态”（评价已通过 / Review: Approved）。 */
    reviewStatusText: (statusLabel: string) => string;
    resolveConfirm: string;
    resolveHideBtn: string;
    resolveKeepBtn: string;
    dismissReportBtn: string;
    reportHandled: string;
    reportDismissedMsg: string;
    reportResolvedHideMsg: string;
    reportResolvedKeepMsg: string;
  };
  /** 点击榜单页（wave ⑤ 第 3 批 L 组）：app/admin/leaderboard/page.tsx。 */
  leaderboard: {
    title: string;
    loadingIntro: string;
    loadingSectionTitle: string;
    loadErrIntro: string;
    intro: string;
    configTitle: string;
    showBoardLabel: string;
    limitLabel: string;
    rangeLabel: string;
    sortLabel: string;
    positionLabel: string;
    discardBtn: string;
    discardMsg: string;
    resetRangeLabel: string;
    resetBtn: string;
    dirtyHint: string;
    emptyTitle: string;
    emptyDesc: string;
    slugLabel: string;
    actionLabel: string;
    reasonLabel: string;
    reasonPlaceholder: string;
    addBtn: string;
    overridesDesc: string;
    removeBtn: string;
    emptyOverridesTitle: string;
    emptyOverridesDesc: string;
    savedMsg: string;
    removedMsg: string;
    loadFailed: string;
    saveConfigBtn: (dirty: boolean) => string;
    resetScopeLabel: (scope: string) => string;
    confirmReset: (scopeLabel: string) => string;
    resetDone: (scopeLabel: string, deleted: number) => string;
    overrideAdded: (slug: string, actionLabel: string) => string;
    removeConfirm: (slug: string, actionLabel: string) => string;
    currentBoardTitle: (rangeLabel: string) => string;
    clicksText: (n: number) => string;
    countItems: (n: number) => string;
    overridesTitle: (n: number) => string;
    /** 时间范围枚举值 → 显示名（today / week / month）。 */
    rangeLabels: Record<string, string>;
    /** 重置范围枚举值 → 显示名（today / week / month / all）。 */
    resetScopeLabels: Record<string, string>;
    /** 排序规则枚举值 → 显示名（clicks / growth）。 */
    sortLabels: Record<string, string>;
    /** 榜单位置枚举值 → 显示名（right / bottom / hidden）。 */
    positionLabels: Record<string, string>;
    /** 干预动作枚举值 → 显示名（pin / hide / exclude）。 */
    actionLabels: Record<string, string>;
    /** 干预动作枚举值 → 表单选项文案（pin / hide / exclude）。 */
    actionOptionLabels: Record<string, string>;
    loadingHeaders: string[];
    overrideHeaders: string[];
  };
  /** 榜单审核页（wave ⑤ 第 3 批 L 组）：app/admin/leaderboard/review/page.tsx + loading.tsx + review-client.tsx。 */
  leaderboardReview: {
    title: string;
    noPermIntro: string;
    pageTitle: string;
    intro: string;
    migrationTitle: string;
    migrationBody: string;
    whitelistTitle: string;
    whitelistDesc: string;
    whitelistEmptyTitle: string;
    whitelistEmptyDesc: string;
    addCategoryLabel: string;
    addWhitelistBtn: string;
    removeWhitelistBtn: string;
    submitTitle: string;
    submitDesc: string;
    slugLabel: string;
    highlightConPlaceholder: string;
    highlightPlaceholder: string;
    submitBtn: string;
    queueDesc: string;
    queueShortTitle: string;
    queueEmptyTitle: string;
    queueEmptyDesc: string;
    approveBtn: string;
    rejectBtn: string;
    rejectReasonPlaceholder: string;
    approvedNote: string;
    notApprovedNote: string;
    auditTitle: string;
    auditDesc: string;
    auditEmptyTitle: string;
    auditEmptyDesc: string;
    removeTitle: string;
    removeConfirmLabel: string;
    loadingAria: string;
    noPermission: (error: string) => string;
    whitelistAdded: (category: string) => string;
    whitelistRemoved: (category: string) => string;
    reviewSubmitted: (slug: string) => string;
    reviewApproved: (slug: string) => string;
    reviewRejected: (slug: string) => string;
    /** 审核状态枚举值 → 显示名（approved / rejected / pending / 其他）。 */
    statusLabel: (status: string | null) => string;
    highlightLabel: (n: number) => string;
    queueTitle: (n: number) => string;
    highlightsText: (total: number, pros: number, cons: number) => string;
    removeWhitelistDesc: (category: string) => string;
    /** server action 失败提示（⑤-L 小 lane）：调用处映射 lib 错误原文，不改 lib；见 review-notices.ts。 */
    errors: {
      dbNotConnected: string;
      notLoggedIn: string;
      noModulePermission: string;
      missingTable: string;
      highlightsMustBeFour: string;
      highlightsCount: (count: number) => string;
      highlightIncomplete: string;
      highlightKind: string;
      highlightEmpty: string;
      highlightTooLong: string;
      highlightsMixed: string;
      slugRequired: string;
      platformTableMissing: string;
      decisionInvalid: string;
      rejectReasonRequired: string;
      needValidHighlights: string;
      categoryOutOfRange: (range: string) => string;
      readWhitelistFailed: (raw: string) => string;
      readPlatformFailed: (raw: string) => string;
      readReviewFailed: (raw: string) => string;
      categoryNotWhitelisted: (category: string) => string;
      platformNotFound: (slug: string) => string;
      noReviewRecord: (slug: string) => string;
    };
    /** 要点类型枚举值 → 显示名（pro / con）。 */
    highlightKindLabels: Record<string, string>;
    whitelistHeaders: string[];
    queueHeaders: string[];
    auditHeaders: string[];
  };
  /** 文章列表页（wave ⑤ D）：app/admin/articles/page.tsx。 */
  articles: {
    title: string;
    intro: string;
    newArticle: string;
    topics: string;
    keywords: string;
    stats: string;
    checkPublishDue: string;
    filterCategory: string;
    allCategories: string;
    filterStatus: string;
    allStatuses: string;
    filterLanguage: string;
    allLanguages: string;
    filterAuthor: string;
    authorPlaceholder: string;
    searchLabel: string;
    searchPlaceholder: string;
    deleteStatus: string;
    onlyActive: string;
    onlyDeleted: string;
    /** 法律页说明（两处 <code> 之间分三段，代码段本身不进词典）。 */
    legalNoteA: string;
    legalNoteB: string;
    legalNoteC: string;
    listTitle: (total: number) => string;
    listTitleLoading: string;
    listDesc: string;
    colCategory: string;
    colStatus: string;
    colAuthor: string;
    colSchedule: string;
    colViews: string;
    colActions: string;
    publishedOn: (date: string) => string;
    scheduledOn: (date: string) => string;
    edit: string;
    review: string;
    submitReview: string;
    viewFrontend: string;
    expiredReview: string;
    restore: string;
    del: string;
    loadFailed: string;
    submitted: string;
    publishDueDone: (published: number, skipped: number) => string;
    confirmDelete: (slug: string) => string;
    deleted: (slug: string) => string;
    restored: (slug: string) => string;
    migrationHint: string;
    /** 状态值 → 显示名（draft / in_review / scheduled / published / withdrawn / rejected）。 */
    statusLabels: Record<string, string>;
  };
  /** 平台管理页（wave ③ A 批）：app/admin/platforms/page.tsx。 */
  platforms: {
    title: string;
    intro: string;
    addPlatform: string;
    stagingNotice: string;
    catSectionTitle: string;
    catSectionDesc: string;
    colCategory: string;
    colSort: string;
    colCount: string;
    colEnabled: string;
    colActions: string;
    enabled: string;
    disabled: string;
    renameTranslate: string;
    noCategoriesTitle: string;
    noCategoriesDesc: string;
    newCatSlug: string;
    nameLabel: string;
    descLabel: string;
    sortLabel: string;
    addCategoryBtn: string;
    catEditDesc: string;
    enableFrontend: string;
    saveCategory: string;
    subSectionTitle: string;
    subSectionDesc: string;
    subMigrationMissing: string;
    colSub: string;
    colSites: string;
    colMissing: string;
    noSubsTitle: string;
    noSubsDesc: string;
    newSubSlug: string;
    englishName: string;
    englishNameHint: string;
    tenLangNamesNote: string;
    subNamePlaceholder: string;
    addSubBtn: string;
    subEditDesc: string;
    saveSub: string;
    searchLabel: string;
    searchPlaceholder: string;
    allCategories: string;
    statusLabel: string;
    allStatus: string;
    listedStatus: string;
    delistedStatus: string;
    onlyDeleted: string;
    exportCsv: string;
    importCsv: string;
    editPlatform: string;
    newPlatform: string;
    slugHint: string;
    brandName: string;
    categoryLabel: string;
    subAssignTitle: string;
    noSubsInFormTitle: string;
    noSubsInFormDesc: string;
    subAssignHint: string;
    officialUrl: string;
    officialUrlHint: string;
    affiliateUrl: string;
    affiliateUrlHint: string;
    backupUrl: string;
    brandColor: string;
    brandColorHint: string;
    brandColorVerified: string;
    brandColorVerifiedNote: string;
    brandColorUnverified: string;
    sortLabelLong: string;
    taglineLabel: string;
    logoPathLabel: string;
    logoPathPlaceholder: string;
    logoPathHint: string;
    logoKindLabel: string;
    logoSourceLabel: string;
    logoSourcePlaceholder: string;
    logoSourceHint: string;
    logoPreview: string;
    darkBg: string;
    lightBg: string;
    logoAltDark: string;
    logoAltLight: string;
    uploading: string;
    uploadLogo: string;
    clearLogo: string;
    logoSaveNote: string;
    prevAddress: string;
    rollbackLogo: string;
    featured: string;
    activeCheck: string;
    adultCheck: string;
    save: string;
    cancel: string;
    close: string;
    batchSelectedPrefix: string;
    batchSelectedSuffix: string;
    batchEnable: string;
    batchDisable: string;
    batchArchive: string;
    clearSelection: string;
    allPlatformsTitleEmpty: string;
    listDesc: string;
    colPlatform: string;
    colRating: string;
    colCounts: string;
    newPng: string;
    deletedPill: string;
    delistedPill: string;
    viewRating: string;
    restore: string;
    edit: string;
    translateBtn: string;
    detailSectionsBtn: string;
    rewardsFaq: string;
    dataBtn: string;
    tagsBtn: string;
    del: string;
    noPlatformsTitle: string;
    noPlatformsDesc: string;
    viewsLabel: string;
    hotnessLabel: string;
    clicksLabel: string;
    manualPill: string;
    ratingDesc: string;
    currentScore: string;
    noRating: string;
    ratingLockedManual: string;
    ratingSimulated: string;
    ratingAuto: string;
    autoScore: string;
    noReviews: string;
    manualAdjust: string;
    noManualAdjust: string;
    adjustTo: string;
    adjustReason: string;
    adjustReasonPlaceholder: string;
    saveManualRating: string;
    revertToAuto: string;
    notSet: string;
    starEmptyNote: string;
    modifyReason: string;
    defaultReasonPlaceholder: string;
    countsReasonPlaceholder: string;
    saveDefaultRating: string;
    historyTitle: string;
    historyActive: string;
    historyRevoked: string;
    countsDesc: string;
    viewsLabelLong: string;
    hotnessLabelLong: string;
    clicksLabelLong: string;
    saveCounts: string;
    tagsDesc: string;
    noTagsTitle: string;
    noTagsDesc: string;
    disabledTagTitle: string;
    saveTags: string;
    trDesc: string;
    trIncompleteTitle: string;
    statusDraft: string;
    statusReviewed: string;
    statusPublished: string;
    dsDesc: string;
    dsSectionLabel: string;
    dsExpires: string;
    dsExpiresHint: string;
    templateTitle: string;
    noDsRowsTitle: string;
    noDsRowsDesc: string;
    confirmDeleteLabel: string;
    loadFailed: string;
    stagingUploadDisabled: string;
    onlyImages: string;
    logoUploaded: string;
    uploadFailedRetry: string;
    logoRolledBack: string;
    dsBodyRequired: string;
    dsDeleted: string;
    stagingSaveDisabled: string;
    logoUrlErr: string;
    logoOfficialSourceRequired: string;
    logoUserSourceRequired: string;
    platformUpdated: string;
    platformCreated: string;
    platformDeleted: string;
    categoryDeleted: string;
    subDeleted: string;
    platformRestored: string;
    batchSelectFirst: string;
    ratingRangeErr: string;
    ratingReasonErr: string;
    defaultRatingRangeErr: string;
    defaultCountErr: string;
    starsAllRequired: string;
    starsRangeErr: string;
    starsSumErr: string;
    defaultReasonErr: string;
    revertedToAuto: string;
    csvEmpty: string;
    categoryAdded: string;
    catNameRequired: string;
    subAdded: string;
    subNameRequired: string;
    urlErrText: string;
    countsReasonRequired: string;
    tagConfirmClose: string;
    formConfirmCancel: string;
    logoStatusNotListed: string;
    /** Logo 来源选项（jb8 / official / user）。 */
    logoKindLabels: Record<string, string>;
    /** Logo 预览标题后缀（jb8 / official / user）。 */
    logoPreviewKind: Record<string, string>;
    /** 详情三区名（eligibility / guide / risk）。 */
    dsSectionLabels: Record<string, string>;
    catEditTitle: (slug: string) => string;
    deleteCategoryTitle: (name: string) => string;
    deleteCategoryDesc: string;
    deleteSubTitle: (name: string) => string;
    deleteSubDesc: string;
    subEditTitle: (slug: string) => string;
    missingLocales: (list: string) => string;
    allPlatformsTitle: (total: number) => string;
    selectAria: (name: string) => string;
    ratingTitle: (name: string) => string;
    countsTitle: (name: string) => string;
    tagsTitle: (name: string) => string;
    trTitle: (name: string) => string;
    dsTitle: (name: string) => string;
    nameLocaleLabel: (locale: string) => string;
    descLocaleLabel: (locale: string) => string;
    subNameLocaleLabel: (locale: string) => string;
    dsTitleLabel: (locale: string) => string;
    dsBodyLabel: (locale: string) => string;
    trName: (locale: string) => string;
    trTagline: (locale: string) => string;
    trDescription: (locale: string) => string;
    trOfficial: (locale: string) => string;
    trAffiliate: (locale: string) => string;
    trBackup: (locale: string) => string;
    saveTr: (locale: string) => string;
    saveDs: (locale: string, section: string) => string;
    dsRowsTitle: (count: number) => string;
    defaultRatingLabel: (current: string) => string;
    defaultCountLabel: (current: string) => string;
    defaultStarsLabel: (star: number, current: string) => string;
    starDerived: (s5: number, s4: number, s3: number, s2: number, s1: number, derived: string, total: number) => string;
    starSumNow: (total: number) => string;
    example: (v: string) => string;
    points: (v: string) => string;
    countItems: (n: number) => string;
    validReviews: (a: number, b: number) => string;
    trSaved: (name: string, locale: string, published: boolean) => string;
    countsUpdated: (name: string, fields: string) => string;
    tagsUpdated: (name: string) => string;
    catUpdated: (name: string) => string;
    subUpdated: (name: string) => string;
    exportedCsv: (count: number) => string;
    importDone: (ok: number, fail: number) => string;
    batchDone: (succeeded: number, failed: number) => string;
    batchConfirm: (action: string, count: number) => string;
    batchDisableWord: string;
    batchArchiveWord: string;
    ratingSaved: (name: string, v: string) => string;
    defaultSavedWithStars: (name: string, derived: string, total: number, s5: number, s4: number, s3: number, s2: number, s1: number) => string;
    defaultSavedSimple: (name: string, v: string, c: number) => string;
    revertRatingConfirm: (name: string) => string;
    rollbackConfirm: (prev: string) => string;
    dsSaved: (name: string, locale: string, section: string, published: boolean) => string;
    dsDeleteConfirm: (name: string, locale: string, section: string) => string;
    deletePlatformTitle: (name: string) => string;
    deletePlatformDesc: (affiliateEvents: number, translations: number) => string;
    uploadFailed: (status: number) => string;
    logoStatusReady: (slug: string, note: string) => string;
    logoStatusTextChip: (note: string) => string;
    logoStatusQuality: (note: string) => string;
    logoStatusRestricted: (note: string) => string;
    taggedCount: (n: number) => string;
  };
  /** 广告系统页（wave ③ A 批）：app/admin/ads/page.tsx。*/
  ads: {
    title: string;
    intro: string;
    loadFailed: string;
    tabSlots: string;
    tabAdvertisers: string;
    tabCreatives: string;
    tabCampaigns: string;
    tabReport: string;
    tabSchedule: string;
    popupTitle: string;
    popupDesc: string;
    leaderboardTitle: string;
    leaderboardDesc: string;
    enterLink: string;
    save: string;
    cancel: string;
    edit: string;
    del: string;
    confirmDelete: string;
    confirmFallback: string;
    noData: string;
    addSlot: string;
    editSlot: string;
    slotCodeLabel: string;
    slotCodeHint: string;
    nameLabel: string;
    placementLabel: string;
    placementHint: string;
    sizesLabel: string;
    deviceLabel: string;
    deviceAll: string;
    deviceDesktop: string;
    deviceMobile: string;
    enabledLabel: string;
    slotsTitle: (total: number) => string;
    slotsTitleEmpty: string;
    slotsDesc: string;
    slotsEmptyTitle: string;
    slotsEmptyDesc: string;
    slotSaved: string;
    slotDeleted: string;
    deleteSlotTitle: (code: string, name: string) => string;
    deleteSlotDesc: string;
    slotEnabled: string;
    slotDisabled: string;
    /** 设备键 → 显示名（all / desktop / mobile）。 */
    deviceLabels: Record<string, string>;
    addAdvertiser: string;
    editAdvertiser: string;
    advSearchPlaceholder: string;
    advNameLabel: string;
    advNameHintNew: string;
    advNameHintEdit: string;
    advStatusLabel: string;
    advStatusHint: string;
    advContactLabel: string;
    advEmailLabel: string;
    advImLabel: string;
    advNotesLabel: string;
    /** 广告主状态值 → 显示名（active / draft / suspended）。 */
    advStatusLabels: Record<string, string>;
    advTitle: (total: number) => string;
    advTitleEmpty: string;
    advDesc: string;
    advEmptyTitle: string;
    advEmptyDesc: string;
    advNameRequired: string;
    advSavedNew: string;
    advSavedEdit: string;
    advDeleted: string;
    advResumed: string;
    advRenameDesc: (name: string, count: number) => string;
    advSuspendDesc: (count: number) => string;
    advRenameTitle: (orig: string, name: string) => string;
    advSuspendTitle: (orig: string) => string;
    advResumeTitle: (name: string) => string;
    advResumeDesc: string;
    advResumeLabel: string;
    advSuspendLabel: string;
    advResumeBtn: string;
    advSuspendBtn: string;
    advDeleteTitle: (name: string) => string;
    advDeleteDescHasCreatives: (count: number) => string;
    advDeleteDescEmpty: string;
    advConfirmSave: string;
    advRenamedCreatives: (count: number) => string;
    advSuspendedCreatives: (count: number) => string;
    advSuspendedMsg: (count: number) => string;
    advReportBtn: string;
    advViewCreatives: string;
    advCreativeCount: (total: number, approved: number) => string;
    advNoLinkOption: string;
    advSuspendedSuffix: string;
    advDraftSuffix: string;
    advReportTitle: (name: string) => string;
    advReportDesc: string;
    advReportClose: string;
    advReportEmptyTitle: string;
    advReportEmptyDesc: string;
    addCreative: string;
    editCreative: string;
    crSearchPlaceholder: string;
    crFilterNote: (q: string) => string;
    crSlotLabel: string;
    crAdvertiserLabel: string;
    crAdvertiserHint: string;
    crAdvertiserNameLabel: string;
    crAdvertiserNameHint: string;
    crTitleLabel: string;
    crTargetUrlLabel: string;
    crTargetUrlError: string;
    crImageUrlLabel: string;
    crImageUrlError: string;
    crUploadTitle: string;
    crLanguageLabel: string;
    crReviewLabel: string;
    crBodyLabel: string;
    /** 素材审核状态值 → 显示名（draft / approved / rejected）。 */
    crReviewLabels: Record<string, string>;
    crPreviewTitle: string;
    crPreviewAlt: string;
    crTitle: (total: number) => string;
    crTitleEmpty: string;
    crEmptyTitle: string;
    crEmptyDesc: string;
    crSavedEdit: string;
    crSavedNew: string;
    crDeleted: string;
    crDeleteTitle: (title: string) => string;
    crDeleteDesc: string;
    crAdvertiserSuspended: string;
    crAdvertiserNotEnabled: string;
    addCampaign: string;
    editCampaign: string;
    campNameLabel: string;
    campSlotLabel: string;
    campCreativeLabel: string;
    campStatusLabel: string;
    /** 活动状态值 → 显示名（draft / active / paused / ended / archived）。 */
    campStatusLabels: Record<string, string>;
    campStartsLabel: string;
    campStartsHint: string;
    campEndsLabel: string;
    campEndsHint: string;
    campPriorityLabel: string;
    campWeightLabel: string;
    campDeviceLabel: string;
    campLocaleLabel: string;
    campCountryLabel: string;
    campFreqCapLabel: string;
    campFreqCapHint: string;
    campMaxImpLabel: string;
    campMaxImpHint: string;
    campMaxClkLabel: string;
    campMaxClkHint: string;
    campPreviewTitle: string;
    campPreviewSponsored: string;
    campActiveNote: string;
    campTitle: (total: number) => string;
    campTitleEmpty: string;
    campDesc: string;
    campEmptyTitle: string;
    campEmptyDesc: string;
    campSaved: string;
    campDeleted: string;
    campCapsError: string;
    campDeleteTitle: (name: string) => string;
    campDeleteDesc: string;
    campUnlimited: string;
    campUnset: string;
    campCapLine: (freq: string, imp: string, clk: string) => string;
    campFreqPerDay: (n: number) => string;
    campScheduleUnlimited: string;
    reportTotalImp: string;
    reportTotalClicks: string;
    reportTotalCtr: string;
    reportCtrSource: string;
    reportCtrTitle: string;
    reportCtrDesc: string;
    reportAdvImpTitle: string;
    reportAdvImpDesc: string;
    reportBySlotTitle: string;
    reportBySlotDesc: string;
    reportBySlotEmptyTitle: string;
    reportBySlotEmptyDesc: string;
    reportByAdvTitle: string;
    reportByAdvDesc: string;
    reportByAdvEmptyTitle: string;
    reportByAdvEmptyDesc: string;
    reportByCampTitle: string;
    reportByCampDesc: string;
    reportByCampEmptyTitle: string;
    reportByCampEmptyDesc: string;
    scheduleTitle: (label: string) => string;
    scheduleDesc: string;
    schedulePrevMonth: string;
    scheduleThisMonth: string;
    scheduleNextMonth: string;
    scheduleWeekdays: string[];
    scheduleListTitle: string;
    scheduleEmptyTitle: string;
    scheduleEmptyDesc: string;
    scheduleStartsUnlimited: string;
    scheduleEndsUnlimited: string;
    /** 排期日历月份标签（m 为 0 起始月份）。 */
    calLabel: (y: number, m: number) => string;
    hCode: string;
    hName: string;
    hPlacement: string;
    hSizes: string;
    hDevice: string;
    hCampaignCount: string;
    hStatus: string;
    hActions: string;
    hAdvertiser: string;
    hContact: string;
    hEmail: string;
    hCreatives: string;
    hCampaigns: string;
    hImpressions: string;
    hClicks: string;
    hTitle: string;
    hSlot: string;
    hLanguage: string;
    hVersion: string;
    hSchedule: string;
    hCaps: string;
    hCtr: string;
    hUniqueUsers: string;
    hActivity: string;
  };
  /** 系统设置页（wave ③ A 批）：app/admin/settings/page.tsx。 */
  settings: {
    title: string;
    intro: string;
    brandCardTitle: string;
    brandCardDesc: string;
    auditCardTitle: string;
    auditCardDesc: string;
    backupTitle: string;
    backupDesc: string;
    exportSql: string;
    exportJson: string;
    exportSettingsJson: string;
    backupsLoadFailed: (err: string) => string;
    noBackupsTitle: string;
    noBackupsDesc: string;
    backupRecordLine: (date: string, format: string, tables: number, rows: number, kb: string) => string;
    loadFailed: string;
    exportFailed: (status: number) => string;
    mfaTitle: string;
    mfaDescSuperAdmin: string;
    mfaDescOther: string;
    mfaRequiredAlert: string;
    mfaUnavailable: string;
    mfaStatusPrefix: string;
    mfaEnabled: (at: string | null, remaining: number) => string;
    mfaDisabled: string;
    mfaStartBtn: string;
    mfaStartHint: string;
    mfaStep1: string;
    mfaQrAlt: string;
    mfaManualBefore: string;
    mfaManualAfter: (account: string) => string;
    mfaStep2: string;
    mfaCodeLabel: string;
    mfaVerifyBtn: string;
    cancel: string;
    mfaQrExpiry: string;
    recoveryTitle: string;
    copyRecoveryCodes: string;
    okRecoveryCopied: string;
    regenTitle: string;
    regenCodeLabel: string;
    regenBtn: string;
    disableTitleSuperAdmin: string;
    disableNoteSuperAdmin: string;
    disableTitle: string;
    disableCodeLabel: string;
    disableCodePlaceholder: string;
    disableBtn: string;
    revokeSessionsBtn: string;
    revokeSessionsNote: string;
    confirmDisableMfa: string;
    confirmRevokeSessions: string;
    okMfaSetupStarted: string;
    okMfaEnabled: string;
    okMfaRegen: string;
    okMfaDisabled: string;
    marketTitle: string;
    marketDesc: string;
    marketDefaultLabel: string;
    marketExpandedLabel: string;
    marketExamplePrefix: string;
    marketExampleDefaultSuffix: string;
    marketExampleExpandedSuffix: string;
    marketRefreshLabel: string;
    saveMarketBtn: string;
    dirtySuffix: string;
    dirtyNote: string;
    marketErrDefaultLines: (lines: number[]) => string;
    marketErrExpandedLines: (lines: number[]) => string;
    marketErrDefaultEmpty: string;
    marketErrRefresh: string;
    okMarketSaved: string;
    searchTitle: string;
    searchDesc: string;
    searchPlatformsLabel: string;
    searchCommunityLabel: string;
    searchLimitPlatformsLabel: string;
    searchLimitCommunityLabel: string;
    saveSearchBtn: string;
    weightsTitle: string;
    weightsDesc: string;
    /** 搜索权重字段键 → 显示名（与 lib/search.ts SEARCH_WEIGHT_SETTING_KEYS 的 label 同义）。 */
    weightLabels: Record<string, string>;
    weightField: (label: string, min: number, max: number, def: number) => string;
    searchErrLimitPlatforms: string;
    searchErrLimitCommunity: string;
    searchErrNoScope: string;
    searchErrWeight: (label: string, min: number, max: number, def: number) => string;
    okSearchSaved: string;
    explorerTitle: string;
    explorerDesc: string;
    explorerMaxLabel: string;
    explorerScanLabel: string;
    saveExplorerBtn: string;
    explorerErrMax: string;
    explorerErrScan: string;
    okExplorerSaved: string;
    uploadTitle: string;
    uploadDesc: string;
    uploadMaxLabel: string;
    uploadHourLabel: string;
    uploadDayLabel: string;
    saveUploadBtn: string;
    uploadErrMax: string;
    uploadErrHour: string;
    uploadErrDay: string;
    uploadErrNoMime: string;
    okUploadSaved: string;
    storageUsagePrefix: string;
    storageUsage: (count: number, kb: string) => string;
    storageUsagePurposes: (items: string[]) => string;
    storageUsagePurposeItem: (purpose: string, count: number, kb: string) => string;
    storageUnavailable: string;
    floatingTitle: string;
    floatingDesc: string;
    floatingNote: string;
    floatingDismissLabel: string;
    floatingDismissHint: string;
    floatingFreqLabel: string;
    floatingFreqHint: string;
    saveAllConfigBtn: string;
    saveAllChangesBtn: string;
    discardChanges: string;
    configTitle: string;
    configHeaderKey: string;
    configHeaderValue: string;
    configHeaderUpdated: string;
    addKeyLabel: string;
    addValueLabel: string;
    addBtn: string;
    okSettingSaved: (key: string) => string;
    okSettingsExported: (count: number) => string;
    okSettingsSaved: string;
    okBackupExported: (format: string) => string;
    secretsNote: string;
  };
  /** 内容编辑页（wave ③ A 批）：app/admin/content/page.tsx（四 tab：全站文案 / 导航编辑 / 排布编辑 / 品牌主题）。 */
  content: {
    title: string;
    intro: string;
    tabTexts: string;
    tabNav: string;
    tabLayouts: string;
    tabBrand: string;
    loadFailed: string;
    /** 文案键所在页面 → 显示名（与前台页面名对应；apps 固定 "Web3 App"）。 */
    pageLabels: Record<string, string>;
    textsListTitle: string;
    colPage: string;
    colKey: string;
    colLanguage: string;
    colContent: string;
    colStatus: string;
    colUpdatedBy: string;
    colActions: string;
    filterPage: string;
    filterLanguage: string;
    filterStatus: string;
    allPages: string;
    allLanguages: string;
    all: string;
    draft: string;
    published: string;
    searchPlaceholder: string;
    addText: string;
    exportCsv: string;
    importCsv: string;
    keyLabel: string;
    keyPlaceholder: string;
    keyHint: string;
    saveAs: string;
    saveAsDraftOpt: string;
    saveAsPublishedOpt: string;
    contentLabel: string;
    saveDraft: string;
    saveAndPublish: string;
    save: string;
    cancel: string;
    editTitle: (page: string, key: string, locale: string) => string;
    keyCopyNote: string;
    textsSectionTitle: (total: number) => string;
    textsSectionDesc: string;
    edit: string;
    history: string;
    del: string;
    textsEmptyTitle: string;
    textsEmptyDesc: string;
    historyTitle: (key: string) => string;
    historyDesc: string;
    histColTime: string;
    histColActor: string;
    histColAction: string;
    histColBefore: string;
    histColAfter: string;
    rollbackToBefore: string;
    closeHistory: string;
    historyEmptyTitle: string;
    historyEmptyDesc: string;
    firstCreated: string;
    errKeyRequired: string;
    errNoRollback: string;
    confirmDeleteText: (page: string, key: string, locale: string) => string;
    confirmRollback: (value: string) => string;
    errImportEmpty: string;
    okPublished: string;
    okDraftSaved: string;
    okDraftSavedShort: string;
    okKeyCopyDowngraded: string;
    okDeleted: string;
    okRolledBack: string;
    okImported: (count: number) => string;
    navListTitle: string;
    addNav: string;
    coreNavHint: string;
    navNameLabel: string;
    linkLabel: string;
    linkPlaceholder: string;
    linkHint: string;
    devicesLabel: string;
    devicesAll: string;
    devicesPc: string;
    devicesH5: string;
    authLabel: string;
    authAll: string;
    authGuest: string;
    authAuthed: string;
    showOnSite: string;
    saveNavEdit: string;
    addNavSubmit: string;
    navSectionTitle: (count: number) => string;
    navSectionDesc: string;
    navColName: string;
    colLink: string;
    colOrder: string;
    colVisible: string;
    colDevices: string;
    colAuth: string;
    visible: string;
    hidden: string;
    authAllCell: string;
    guestCell: string;
    authedCell: string;
    hide: string;
    show: string;
    navEmptyTitle: string;
    navEmptyDesc: string;
    footerNavTitle: string;
    footerNavDesc: string;
    confirmDeleteNavTitle: (label: string) => string;
    confirmDeleteNavDesc: string;
    errNavNameRequired: string;
    okNavUpdated: string;
    okNavAdded: string;
    okNavMoved: string;
    okNavToggled: (label: string, visible: boolean) => string;
    okNavDeleted: string;
    layoutsListTitle: string;
    layoutColModule: string;
    layoutColOrder: string;
    layoutColActions: string;
    layoutsEmptyTitle: string;
    layoutsEmptyDesc: string;
    layoutMeta: (time: string, hasDraft: boolean, dirty: boolean) => string;
    modulesTitle: string;
    modulesDesc: string;
    unknownAlertTitle: (count: number, ids: string) => string;
    unknownAlertDesc: string;
    dragHandleLabel: string;
    dragHandleTitle: string;
    unknownBadge: string;
    hideOneClick: string;
    allHidden: string;
    hiddenModules: string;
    publishBtn: string;
    discardDraft: string;
    rollbackPrev: string;
    threeSteps: string;
    previewTitle: string;
    previewHeader: (page: string, device: string) => string;
    previewDevicePc: string;
    previewDeviceH5: string;
    previewModule: (index: number) => string;
    previewEmpty: string;
    previewNote: string;
    confirmDiscardDraft: string;
    confirmRollbackLayout: string;
    okLayoutDraft: (warning: string) => string;
    okLayoutPublished: (warning: string) => string;
    okLayoutDiscarded: string;
    okLayoutRolledBack: string;
    scopeTitle: string;
    scopeDesc: string;
    scopeCarouselLabel: string;
    scopeFeaturedLabel: string;
    scopeCarouselSummary: (list: string[]) => string;
    scopeFeaturedNote: string;
    saveScope: string;
    unsavedChanges: string;
    saved: string;
    okScopeSaved: string;
    brandListTitle: string;
    brandColSetting: string;
    brandColValue: string;
    brandTitle: string;
    brandUploadNote: string;
    logoUrlLabel: string;
    logoUrlHint: string;
    logoDarkLabel: string;
    logoDarkHint: string;
    logoIconLabel: string;
    logoIconHint: string;
    faviconLabel: string;
    faviconHint: string;
    urlFormatError: string;
    logoPreviewAlt: string;
    logoDarkPreviewAlt: string;
    logoIconPreviewAlt: string;
    faviconPreviewAlt: string;
    logoPreviewNote: string;
    brandPreviewNote: string;
    animToggle: string;
    animSpeedLabel: string;
    animSpeedHint: string;
    primaryColorLabel: string;
    primaryColorHint: string;
    buttonStyleLabel: string;
    buttonRounded: string;
    buttonPill: string;
    buttonSquare: string;
    radiusLabel: string;
    fontLabel: string;
    fontSystem: string;
    fontSans: string;
    fontSerif: string;
    langTitle: string;
    langDesc: string;
    defaultLangLabel: string;
    autoAdaptLabel: string;
    fallbackLangLabel: string;
    enabledLangLabel: string;
    communityLangNote: string;
    clearLangMemoryNote: string;
    saveBrand: string;
    unsavedBrand: string;
    errAnimSpeed: string;
    errPrimaryColor: string;
    errUrlFormat: (label: string) => string;
    /** Logo 地址校验报错用的短标签（与上方 Field 长标签对应）。 */
    urlLabels: Record<string, string>;
    okBrandSaved: string;
  };
  /** 社区生态页（wave ③ B 批）：app/admin/communities/page.tsx。 */
  communities: {
    title: string;
    intro: string;
    introShort: string;
    loadFailed: string;
    configured: string;
    notConfigured: string;
    enabled: string;
    disabled: string;
    placeholderLink: string;
    unsaved: string;
    circlePreview: string;
    noteConfigured: string;
    noteNotConfigured: string;
    officialUrlLabel: string;
    urlPlaceholder: string;
    urlFormatShort: string;
    noteLabel: string;
    notePlaceholder: string;
    testLinkBtn: string;
    testing: string;
    openNewTab: string;
    uploadIcon: string;
    restoreDefaultIcon: string;
    iconHint: string;
    save: string;
    cancel: string;
    saving: string;
    emptyTitle: string;
    emptyDesc: string;
    previewTitle: string;
    previewDesc: string;
    previewPc: string;
    previewH5: string;
    previewEmptyTitle: string;
    previewEmptyDesc: string;
    logTitle: string;
    logDesc: string;
    viewAuditLog: string;
    logEmptyTitle: string;
    logEmptyDesc: string;
    footerNote: string;
    testNoUrl: string;
    testOk: string;
    testFailed: string;
    iconMustBeImage: string;
    iconTooLarge: string;
    iconReadFailed: string;
    cancelAllLog: string;
    urlFormatErr: (name: string) => string;
    enableNeedsUrl: (name: string) => string;
    saved: (name: string) => string;
    savedLog: (name: string, url: string, enabled: boolean, sort: string) => string;
    savedAll: (count: number) => string;
    savedAllLog: (count: number) => string;
    moved: (name: string, up: boolean) => string;
    movedLog: (name: string, up: boolean, other: string) => string;
    testLogOk: (name: string) => string;
    testLogFail: (name: string) => string;
    iconLoaded: (name: string) => string;
    iconPreviewAlt: (name: string) => string;
    sortLabel: (sort: string) => string;
    moveUpAria: (name: string) => string;
    moveDownAria: (name: string) => string;
    cancelChanges: (count: number) => string;
    saveAllChanges: (count: number) => string;
  };
  /** SEO 八页（wave ④）：app/admin/seo/**（一个 seo 分区，8 个子对象，每页一个）。 */
  seo: {
    /** SEO 管理主页（app/admin/seo/page.tsx）。 */
    main: {
      title: string;
      intro: string;
      glossaryRequired: string;
      statusFilterLabel: string;
      targetFilterLabel: string;
      all: string;
      statsStatusTitle: string;
      statsStatusSource: string;
      statsLocaleTitle: string;
      statsLocaleSource: string;
      donutCenter: string;
      colObject: string;
      colField: string;
      colLocales: string;
      colSourceText: string;
      colTranslatedText: string;
      colStatus: string;
      colTime: string;
      colActions: string;
      retry: string;
      retrying: string;
      retryRequestFailed: string;
      noJobs: string;
      jobsDesc: string;
      glossaryDesc: string;
      newTerm: string;
      noteLabel: string;
      notePlaceholder: string;
      termPlaceholder: string;
      protectedLabel: string;
      saveEdit: string;
      addTerm: string;
      cancel: string;
      colTerm: string;
      colProtected: string;
      colNote: string;
      edit: string;
      del: string;
      noGlossary: string;
      yes: string;
      no: string;
      modulesTitle: string;
      modulesDesc: string;
      enter: string;
      langsTitle: string;
      langsDesc: string;
      fallbackNote: string;
      jobsTitle: (total: number) => string;
      glossaryTitle: (count: number) => string;
      editTerm: (term: string) => string;
      glossaryUpdated: (term: string) => string;
      glossaryAdded: (term: string) => string;
      confirmDeleteGlossary: (term: string) => string;
      glossaryDeleted: (term: string) => string;
      retrySuccess: (status: string) => string;
      retryFailed: (status: number) => string;
      /** 任务状态值 → 显示名（pending / done / failed / reviewed）。 */
      jobStatusLabels: Record<string, string>;
      /** 七模块入口标题（键为模块 slug）。 */
      moduleTitles: Record<string, string>;
      /** 七模块入口说明（键为模块 slug）。 */
      moduleDescs: Record<string, string>;
    };
    /** 关键词库（app/admin/seo/keywords/page.tsx）。 */
    keywords: {
      title: string;
      intro: string;
      generateTargets: string;
      generating: string;
      exportCsv: string;
      created: string;
      updated: string;
      statusUpdated: string;
      deleted: string;
      exported: string;
      addTitle: string;
      keywordLabel: string;
      languageLabel: string;
      categoryLabel: string;
      volumeLabel: string;
      difficultyLabel: string;
      notePlaceholder: string;
      addBtn: string;
      saveEdit: string;
      cancel: string;
      filterLanguage: string;
      all: string;
      pendingValue: string;
      listDesc: string;
      loading: string;
      emptyTitle: string;
      emptyDescFiltered: string;
      emptyDescGeneral: string;
      colKeyword: string;
      colLanguage: string;
      colCategory: string;
      colVolume: string;
      colDifficulty: string;
      colStatus: string;
      colMatrix: string;
      colActions: string;
      expand: string;
      collapse: string;
      edit: string;
      del: string;
      changeStatus: string;
      matrixTitle: string;
      matrixDesc: string;
      generateForKeyword: string;
      noMatrix: string;
      colEngine: string;
      colCountry: string;
      colMatrixLanguage: string;
      colDevice: string;
      colDepth: string;
      colFrequency: string;
      colNote: string;
      deviceNoDimension: string;
      noteNotConnected: string;
      noteNoDevice: string;
      koNote: string;
      jaNote: string;
      confirmDelete: (keyword: string) => string;
      confirmGenerateOne: () => string;
      confirmGenerateAll: () => string;
      targetsGenerated: (created: number, skipped: number) => string;
      editTitle: (keyword: string) => string;
      listTitle: (total: number) => string;
      pendingLabel: (locale: string) => string;
      pendingBankNote: (locale: string) => string;
      matrixSummary: (keyword: string, locale: string, count: number, engines: string[], country: string) => string;
      /** 关键词状态值 → 显示名（active / paused / archived）。 */
      statusLabels: Record<string, string>;
      /** 语言 × 引擎矩阵备注（键为语言代码，仅 ko / ja / ru 有备注）。 */
      matrixNotes: Record<string, string>;
    };
    /** 排名报表（app/admin/seo/rankings/page.tsx）。 */
    rankings: {
      title: string;
      intro: string;
      source: string;
      trigger: string;
      triggering: string;
      exportRankings: string;
      noEngineStats: string;
      avgRank: string;
      top10Share: string;
      rankingsTitle: string;
      rankingsDesc: string;
      engineFilter: string;
      languageFilter: string;
      keywordFilter: string;
      keywordPlaceholder: string;
      allEngines: string;
      allLanguages: string;
      colKeyword: string;
      colEngine: string;
      colLocaleCountry: string;
      colDevice: string;
      colLastPosition: string;
      colLastChecked: string;
      emptyRankings: string;
      emptyRankingsDesc: string;
      goKeywords: string;
      movementsTitle: string;
      movementsDesc: string;
      colTime: string;
      colThreshold: string;
      colDirection: string;
      colFromTo: string;
      directionEnter: string;
      directionExit: string;
      emptyMovements: string;
      emptyMovementsDesc: string;
      costsTitle: string;
      costsDesc: string;
      exportCosts: string;
      totalCallsPrefix: string;
      totalCallsSuffix: string;
      totalCost: string;
      colProvider: string;
      colDate: string;
      colCalls: string;
      colCost: string;
      emptyCosts: string;
      emptyCostsDesc: string;
      confirmTrigger: () => string;
      triggerDone: (ok: number, skipped: number, total: number) => string;
      statLine: (targets: number, ranked: number, top10: number) => string;
    };
    /** 搜索引擎监控（app/admin/seo/engines/page.tsx）。 */
    engines: {
      title: string;
      intro: string;
      selectProviderFirst: string;
      testFailed: string;
      loading: string;
      enginesTitle: string;
      enginesDesc: string;
      noEngines: string;
      noEnginesDesc: string;
      phase2Suffix: string;
      mainProvider: string;
      switchLabel: string;
      selectPlaceholder: string;
      switchBtn: string;
      testBtn: string;
      testing: string;
      providersTitle: string;
      providersDesc: string;
      noProviders: string;
      noProvidersDesc: string;
      colProvider: string;
      colKind: string;
      colStatus: string;
      colUsage: string;
      colCost: string;
      colLastError: string;
      colActions: string;
      enableBtn: string;
      disableBtn: string;
      faultTitle: string;
      faultDesc: string;
      retryConnection: string;
      retryNoEngine: string;
      footnote: string;
      noErrorDetail: string;
      confirmSwitch: (engine: string, provider: string) => string;
      switched: (engine: string, provider: string) => string;
      confirmEnableProvider: (name: string) => string;
      confirmDisableProvider: (name: string) => string;
      providerEnabled: (name: string) => string;
      providerDisabled: (name: string) => string;
      confirmTest: (engine: string) => string;
      testResult: (engine: string, status: string, error: string) => string;
      consecutiveFailures: (n: number) => string;
      faultLine: (name: string, status: string, error: string, fails: number) => string;
      /** 引擎/服务商状态值 → 显示名（connected / not_connected / retired / not_applicable / degraded / failed / pending_phase2）。 */
      statusLabels: Record<string, string>;
    };
    /** 竞品域名库（app/admin/seo/competitors/page.tsx）。 */
    competitors: {
      title: string;
      intro: string;
      source: string;
      domainRequired: string;
      addTitle: string;
      addDesc: string;
      domainLabel: string;
      domainPlaceholder: string;
      labelLabel: string;
      notesLabel: string;
      notesPlaceholder: string;
      addBtn: string;
      listTitle: string;
      listDesc: string;
      statusFilter: string;
      allStatuses: string;
      statusActive: string;
      statusInactive: string;
      searchLabel: string;
      searchPlaceholder: string;
      colDomain: string;
      colLabel: string;
      colAppearances: string;
      colAvgPosition: string;
      colArticles: string;
      colFirstSeen: string;
      colStatus: string;
      colActions: string;
      detailBtn: string;
      emptyTitle: string;
      emptyDesc: string;
      closeDetail: string;
      editNotesLabel: string;
      excludeReasonPlaceholder: string;
      notesPlaceholderEdit: string;
      saveLabel: string;
      colArticleTitle: string;
      colUrl: string;
      colWordCount: string;
      colFirstKeyword: string;
      colFetchedAt: string;
      emptyDetailTitle: string;
      emptyDetailDesc: string;
      statusEnabled: string;
      statusDisabled: string;
      excludeReasonRequired: string;
      labelAll: string;
      domainAdded: (domain: string) => string;
      labelUpdated: (domain: string) => string;
      detailTitle: (domain: string) => string;
      detailDesc: (firstSeen: string, appearances: number, articles: number) => string;
      /** 标注值 → 显示名（competitor / official / content_farm / excluded）。 */
      labelLabels: Record<string, string>;
    };
    /** 竞品文章分析（app/admin/seo/competitor-articles/page.tsx）。 */
    competitorArticles: {
      title: string;
      intro: string;
      source: string;
      refreshBtn: string;
      refreshed: string;
      refreshFailed: string;
      refreshNotConnected: string;
      listTitle: string;
      listDesc: string;
      domainIdLabel: string;
      domainIdPlaceholder: string;
      domainFilterLabel: string;
      allDomains: string;
      keywordLabel: string;
      keywordPlaceholder: string;
      topicLabel: string;
      topicPlaceholder: string;
      colTitle: string;
      colDomain: string;
      colWordCount: string;
      colFirstKeyword: string;
      colFetchedAt: string;
      colActions: string;
      detailBtn: string;
      emptyTitle: string;
      emptyDesc: string;
      closeDetail: string;
      headingsTitle: string;
      noHeadings: string;
      topicsTitle: string;
      descTitle: string;
      imagesTitle: string;
      noImages: string;
      compareTitle: string;
      noPeers: string;
      comparePrefix: string;
      detailTitle: (title: string) => string;
      metaLine: (wordCount: string, keyword: string, fetchedAt: string) => string;
      internalLinks: (n: number) => string;
      externalLinks: (n: number) => string;
      peerWords: (n: number) => string;
      compareNote: (topics: string) => string;
    };
    /** 内容机会推荐（app/admin/seo/opportunities/page.tsx）。 */
    opportunities: {
      title: string;
      intro: string;
      gapFilter: string;
      statusFilter: string;
      all: string;
      dropReasonRequired: string;
      listDesc: string;
      loading: string;
      emptyTitle: string;
      emptyDesc: string;
      colGap: string;
      colTitle: string;
      colScore: string;
      colStatus: string;
      colSource: string;
      colActions: string;
      collapse: string;
      detailBtn: string;
      detailTitle: string;
      outlineTitle: string;
      sourcesTitle: string;
      adoptBtn: string;
      dropReasonLabel: string;
      dropReasonPlaceholder: string;
      dropBtn: string;
      confirmAdopt: (title: string) => string;
      adopted: (title: string, topicId: string) => string;
      confirmDrop: (title: string, reason: string) => string;
      dropped: (title: string) => string;
      listTitle: (total: number) => string;
      detailDesc: (gap: string, score: number) => string;
      detailMeta: (source: string, status: string, topic: string) => string;
      /** 缺口类型值 → 显示名（unanswered_question / missing_data / missing_regional_guide / incomplete_review）。 */
      gapLabels: Record<string, string>;
      /** 机会状态值 → 显示名（new / adopted / dropped）。 */
      statusLabels: Record<string, string>;
    };
    /** 原创检测（app/admin/seo/originality/page.tsx）。 */
    originality: {
      title: string;
      intro: string;
      source: string;
      thresholdNote: string;
      phase2Note: string;
      selectRecordFirst: string;
      reviewApproved: string;
      reviewRejected: string;
      queueTitle: string;
      queueDesc: string;
      languageLabel: string;
      runCheck: string;
      running: string;
      viewResults: string;
      emptyQueue: string;
      emptyQueueDesc: string;
      resultDesc: string;
      emptyReport: string;
      emptyReportDesc: string;
      overallRisk: string;
      colCheck: string;
      colScore: string;
      colRisk: string;
      colMatches: string;
      colThreshold: string;
      comparePrefix: string;
      thresholdDefault: string;
      reviewTitle: string;
      reviewDesc: string;
      recordLabel: string;
      verdictLabel: string;
      verdictApproved: string;
      verdictRejected: string;
      commentLabel: string;
      requiredSuffix: string;
      commentPlaceholder: string;
      submitReview: string;
      confirmReview: (verdict: string) => string;
      historyTitle: string;
      historyDesc: string;
      colLanguage: string;
      colCheckedAt: string;
      colOverallRisk: string;
      colPassed: string;
      passedYes: string;
      passedNo: string;
      colArticle: string;
      colCategory: string;
      colUpdated: string;
      colActions: string;
      checkDone: (slug: string, locale: string) => string;
      resultTitle: (slug: string) => string;
      queueTotal: (n: number) => string;
      checkedAt: (time: string) => string;
      recordOption: (checkType: string, risk: string) => string;
      /** 检测类型值 → 显示名（competitor_text / self_duplication / structure / source / image）。 */
      checkTypeLabels: Record<string, string>;
      /** 风险等级值 → 显示名（low / medium / high / block）。 */
      riskLabels: Record<string, string>;
    };
  };
  /** 用户与登录页（wave ③ B 批）：app/admin/users/page.tsx。角色名展示复用顶层 roles 区。 */
  users: {
    pageTitle: string;
    pageIntro: string;
    tabAdmin: string;
    tabUser: string;
    tabBans: string;
    tabDeletion: string;
    addAdminBtn: string;
    formEmail: string;
    formDisplayName: string;
    formInitPassword: string;
    formRole: string;
    createBtn: string;
    cancelBtn: string;
    resetNewPassword: string;
    resetConfirmPassword: string;
    resetNote: string;
    confirmResetBtn: string;
    sectionAdmins: string;
    colName: string;
    colStatus: string;
    colMfa: string;
    colLastLogin: string;
    colActions: string;
    statusEnabled: string;
    statusDisabled: string;
    mfaBound: string;
    mfaUnbound: string;
    resetPasswordBtn: string;
    revokeMfaBtn: string;
    revokeSessionsBtn: string;
    deleteBtn: string;
    emptyAdminsTitle: string;
    emptyAdminsDesc: string;
    loadFailed: string;
    okAdminCreated: string;
    okAdminDeleted: string;
    okFrontUserUpdated: string;
    errPasswordWeak: string;
    errPasswordMismatch: string;
    trendTitle: string;
    trendSource: string;
    newUsersLabel: string;
    providerTitle: string;
    providerSource: string;
    donutCenterUsers: string;
    statusTitle: string;
    statusSource: string;
    userStatusNormal: string;
    colUser: string;
    colLoginMethod: string;
    colRegisteredAt: string;
    emptyUsersTitle: string;
    emptyUsersDesc: string;
    loginConfigTitle: string;
    loginConfigDesc: string;
    colConfigStatus: string;
    colDesc: string;
    googleOAuth: string;
    telegramLogin: string;
    emailPassword: string;
    configured: string;
    notConfigured: string;
    emailEnabled: string;
    googleConfiguredDesc: string;
    googleNotConfiguredDesc: string;
    telegramConfiguredDesc: string;
    telegramNotConfiguredDesc: string;
    emailDesc: string;
    loginHistoryTitle: string;
    loginHistoryDesc: string;
    colTime: string;
    colAccount: string;
    colIp: string;
    emptyLoginTitle: string;
    emptyLoginDesc: string;
    sectionDeletionsDesc: string;
    colAppliedAt: string;
    colDelReason: string;
    colReason: string;
    colProcessed: string;
    accountStatusPrefix: string;
    resolveReasonPrefix: string;
    resolveNoteLabel: string;
    resolveNotePlaceholder: string;
    approveBtn: string;
    rejectBtn: string;
    emptyDeletionTitle: string;
    emptyDeletionDesc: string;
    processBtn: string;
    bansUserTitle: string;
    bansUserDesc: string;
    bansIpTitle: string;
    bansIpDesc: string;
    colUserId: string;
    colExpires: string;
    colOperator: string;
    colIpHash: string;
    permanent: string;
    banActive: string;
    banRevoked: string;
    emptyUserBansTitle: string;
    emptyUserBansDesc: string;
    emptyIpBansTitle: string;
    emptyIpBansDesc: string;
    footerNote: string;
    sectionAdminsCount: (n: number) => string;
    sectionUsersCount: (n: number) => string;
    sectionDeletionsCount: (n: number) => string;
    bansUserCount: (n: number) => string;
    bansIpCount: (n: number) => string;
    resetTitle: (email: string) => string;
    resolveTitle: (email: string) => string;
    confirmSetRole: (email: string, roleLabel: string) => string;
    okSetRole: (email: string, roleLabel: string) => string;
    okSetStatus: (email: string, enabled: boolean) => string;
    okPasswordReset: (email: string) => string;
    okMfaRevoked: (email: string) => string;
    okSessionsRevoked: (email: string, count: number) => string;
    okDeletionApproved: (email: string) => string;
    okDeletionRejected: (email: string) => string;
    confirmEnableAdmin: (email: string) => string;
    confirmDisableAdmin: (email: string) => string;
    confirmRevokeMfa: (email: string) => string;
    confirmRevokeSessions: (email: string) => string;
    confirmDeleteAdmin: (email: string) => string;
    confirmDisableFrontUser: (name: string) => string;
    confirmEnableFrontUser: (name: string) => string;
    confirmApproveDeletion: (email: string) => string;
    /** 注册渠道值 → 显示名（google / telegram / email）。 */
    providerLabels: Record<string, string>;
    /** 注销申请状态值 → 显示名（pending / approved / rejected）。 */
    delStatusLabels: Record<string, string>;
  };
  /** 奖励与平台内容页（wave ③ B 批）：app/admin/platforms/rewards/page.tsx。 */
  rewards: {
    title: string;
    intro: string;
    /** 数据来源（D1 三表名，中英文同值）。 */
    source: string;
    platformLabel: string;
    warnTitle: string;
    completeNote: string;
    rewardSectionDesc: string;
    exchangeTitle: string;
    exchangeDesc: string;
    rewardEmptyTitle: string;
    rewardEmptyDesc: string;
    titleLabel: string;
    titlePlaceholder: string;
    ctaLabel: string;
    ctaPlaceholder: string;
    badgeLabel: string;
    badgePlaceholder: string;
    statusLabel: string;
    sourceUrlLabel: string;
    /** 来源 URL 占位（中英文同值 "https://…"）。 */
    sourceUrlPlaceholder: string;
    sourceUrlHint: string;
    verifiedAtLabel: string;
    verifiedAtHint: string;
    expiresAtLabel: string;
    expiresAtHint: string;
    verifiedByLabel: string;
    verifiedByPlaceholder: string;
    verifiedByHint: string;
    bodyLabel: string;
    bodyPlaceholderExchange: string;
    bodyPlaceholderDefault: string;
    termsLabel: string;
    termsPlaceholder: string;
    disclaimerLabel: string;
    disclaimerHint: string;
    saveReward: string;
    deleteReward: string;
    faqSectionDesc: string;
    colSort: string;
    colQuestion: string;
    colAnswer: string;
    colStatus: string;
    colActions: string;
    draftLabel: string;
    publishedLabel: string;
    edit: string;
    del: string;
    faqEmptyTitle: string;
    faqEmptyDesc: string;
    faqEditTitle: string;
    faqAddTitle: string;
    questionLabel: string;
    sortLabel: string;
    answerLabel: string;
    saveFaq: string;
    cancelEdit: string;
    annSectionDesc: string;
    annNotice: string;
    annEmptyTitle: string;
    annEmptyDesc: string;
    annEditTitle: string;
    annAddTitle: string;
    annBodyLabel: string;
    saveAnn: string;
    loadFailed: string;
    rewardDeleted: string;
    faqUpdated: string;
    faqAdded: string;
    faqDeleted: string;
    annUpdated: string;
    annAdded: string;
    annDeleted: string;
    rewardSectionTitle: (name: string, locale: string) => string;
    faqSectionTitle: (locale: string) => string;
    annSectionTitle: (locale: string) => string;
    savedReward: (locale: string, status: string) => string;
    confirmDeleteReward: (locale: string) => string;
    confirmDeleteFaq: (question: string) => string;
    confirmDeleteAnn: (title: string) => string;
    /** 奖励状态值 → 显示名（draft / published / pending_verification / ended / no_activity）。 */
    rewardStatusLabels: Record<string, string>;
    /** 奖励状态下拉选项文案（同上五值，含前台展示说明）。 */
    rewardStatusOptionLabels: Record<string, string>;
  };
  /** 趣社区管理页（wave ③ B 批）：app/admin/community/page.tsx（7 个 tab）。 */
  community: {
    title: string;
    intro: string;
    /** 数据来源（D1 四表名，中英文同值表名部分，仅括号内说明不同语言）。 */
    source: string;
    tabPosts: string;
    tabReports: string;
    tabBans: string;
    tabPoints: string;
    tabLevels: string;
    tabUsers: string;
    tabCategories: string;
    /** 跨组接口失败兜底报错。 */
    requestFailedGeneric: string;
    allCategories: string;
    all: string;
    allLanguages: string;
    allLevels: string;
    searchPostsPlaceholder: string;
    searchUsersPlaceholder: string;
    searchLedgerPlaceholder: string;
    confirm: string;
    confirmDelete: string;
    cancel: string;
    close: string;
    save: string;
    edit: string;
    data: string;
    del: string;
    unban: string;
    banBtn: string;
    official: string;
    pinnedHome: string;
    pinHome: string;
    unpinHome: string;
    setOfficial: string;
    unsetOfficial: string;
    manual: string;
    configured: string;
    notConfigured: string;
    permanent: string;
    banActive: string;
    banRevoked: string;
    normal: string;
    disabled: string;
    usersBanned: string;
    reviewModeLabel: string;
    reviewModePre: string;
    reviewModePost: string;
    reviewModeUnset: string;
    reviewModeNote: string;
    moderateDeleteLabel: string;
    pointsBehaviorLabel: string;
    pointsValueLabel: string;
    colReasonAction: string;
    colPerksShort: string;
    postsListTitle: string;
    postsDesc: string;
    colTitle: string;
    colCategory: string;
    colLanguage: string;
    colAuthor: string;
    colStatus: string;
    colCounts: string;
    colActions: string;
    colTime: string;
    colTarget: string;
    colReason: string;
    colReporter: string;
    colExpires: string;
    colOperator: string;
    colUser: string;
    colChange: string;
    colSource: string;
    colLevel: string;
    colPoints: string;
    colPostsComments: string;
    colRegistered: string;
    colName: string;
    colThreshold: string;
    colBadge: string;
    colPerks: string;
    /** 表头 slug（中英文同值）。 */
    colSlug: string;
    colChineseName: string;
    colEnglishName: string;
    colRussianName: string;
    colSort: string;
    colPostCount: string;
    officialOnlyLabel: string;
    postsEmptyTitle: string;
    postsEmptyDesc: string;
    blockedWordsTitle: string;
    blockedWordsLabel: string;
    blockedWordsPlaceholder: string;
    saveBlockedWords: string;
    blockedWordsNote: string;
    cseTitle: string;
    cseIdLabel: string;
    cseNote: string;
    saveCseId: string;
    bannerTitle: string;
    bannerDesc: string;
    bannerGoCampaigns: string;
    bannerGoCreatives: string;
    bannerShowDetailLabel: string;
    saveBannerSettings: string;
    bannerLegacyNote: string;
    bannerEmptyTitle: string;
    bannerEmptyDesc: string;
    editPostDesc: string;
    editTitleLabel: string;
    editBodyLabel: string;
    editReasonLabel: string;
    editReasonPlaceholder: string;
    saveEdit: string;
    countsDesc: string;
    countsViewsLabel: string;
    countsLikesLabel: string;
    countsFavoritesLabel: string;
    countsSharesLabel: string;
    countsCommentsLabel: string;
    countsReasonLabel: string;
    countsReasonPlaceholder: string;
    saveCounts: string;
    officialDesc: string;
    pinDesc: string;
    countsReasonAlert: string;
    editTitleAlert: string;
    editBodyAlert: string;
    editReasonAlert: string;
    settingsSaved: string;
    reportsListTitle: string;
    reportsDesc: string;
    reportsEmptyTitle: string;
    reportsEmptyDesc: string;
    reportUpheldConfirm: string;
    reportDismissConfirm: string;
    reportHideConfirm: string;
    reportUpheldBtn: string;
    reportDismissBtn: string;
    reportHandled: string;
    banTypeLabel: string;
    banTypeUser: string;
    banTypeIp: string;
    banUserIdLabel: string;
    banIpLabel: string;
    banUserIdPlaceholder: string;
    banIpPlaceholder: string;
    banReasonLabel: string;
    banReasonPlaceholder: string;
    banDaysLabel: string;
    banDay1: string;
    banDay7: string;
    banDay30: string;
    banScopeLabel: string;
    banScopeWrite: string;
    banScopeAll: string;
    banSubmit: string;
    banNote: string;
    userBans: string;
    ipBans: string;
    banUnbannedOk: string;
    unbanConfirm: string;
    banUserOk: string;
    banIpOk: string;
    bansEmptyTitle: string;
    userBansEmptyDesc: string;
    ipBansEmptyDesc: string;
    pointsRulesTitle: string;
    pointsRulesSectionTitle: string;
    pointsIssuedTotal: string;
    pointsDeductedTotal: string;
    pointsCheckinToday: string;
    pointsStreakDist: string;
    pointsNoData: string;
    pointsStreakChartDesc: string;
    pointsCompareTitle: string;
    pointsCompareDesc: string;
    pointsIssuedLabel: string;
    pointsDeductedLabel: string;
    pointsCheckinLabel: string;
    pointsStreakBonusLabel: string;
    pointsStreakCapLabel: string;
    pointsPostLabel: string;
    pointsCommentLabel: string;
    pointsLikedLabel: string;
    pointsFavoritedLabel: string;
    pointsRecommendedLabel: string;
    pointsReportPenaltyLabel: string;
    pointsViolationPenaltyLabel: string;
    pointsDailyCapLabel: string;
    pointsPostIntervalLabel: string;
    pointsCommentIntervalLabel: string;
    pointsMakeupCostLabel: string;
    pointsMakeupMaxLabel: string;
    pointsAllowMakeupLabel: string;
    pointsSaveRules: string;
    pointsRulesSaved: string;
    pointsAntiAbuseNote: string;
    pointsAdjustDeltaLabel: string;
    pointsAdjustReasonLabel: string;
    pointsAdjustSubmit: string;
    exportCsv: string;
    ledgerDesc: string;
    ledgerEmptyTitle: string;
    ledgerEmptyDesc: string;
    levelsTitle: string;
    levelsSectionTitle: string;
    levelsDesc: string;
    levelsBadgePlaceholder: string;
    /** 权益 JSON 示例（中英文同值）。 */
    levelsPerksPlaceholder: string;
    levelsEmptyTitle: string;
    levelsEmptyDesc: string;
    levelAdjustToLabel: string;
    levelReasonLabel: string;
    levelAdjustSubmit: string;
    levelUnlockAuto: string;
    levelUnlockedOk: string;
    levelDemoteNote: string;
    usersDesc: string;
    usersDetailBtn: string;
    userBannedOk: string;
    usersEmptyTitle: string;
    usersEmptyDesc: string;
    userDetailLedgerTitle: string;
    userDetailCheckinsTitle: string;
    userDetailPostsTitle: string;
    userDetailCommentsTitle: string;
    userDetailLedgerEmptyTitle: string;
    userDetailLedgerEmptyDesc: string;
    userDetailCheckinsEmptyTitle: string;
    userDetailCheckinsEmptyDesc: string;
    userDetailBansEmptyTitle: string;
    userDetailBansEmptyDesc: string;
    userDetailPostsEmptyTitle: string;
    userDetailPostsEmptyDesc: string;
    userDetailCommentsEmptyTitle: string;
    userDetailCommentsEmptyDesc: string;
    categoriesListTitle: string;
    newCategory: string;
    categoriesNote: string;
    newCategoryTitle: string;
    slugLabel: string;
    slugPlaceholder: string;
    slugEditHint: string;
    slugCreateHint: string;
    sortHint: string;
    nameZhPlaceholder: string;
    nameEnPlaceholder: string;
    nameRuPlaceholder: string;
    nameRuHint: string;
    showOnSiteLabel: string;
    showLabel: string;
    categoriesDesc: string;
    categoriesEmptyTitle: string;
    categoriesEmptyDesc: string;
    homeCategoryNote: string;
    categoryEnabled: string;
    categoryHidden: string;
    requestFailed: (status: number) => string;
    postsTitle: (total: number) => string;
    reportsTitle: (total: number) => string;
    usersTitle: (total: number) => string;
    categoriesTitle: (count: number) => string;
    ledgerTitle: (total: number) => string;
    banSectionTitle: (label: string, count: number) => string;
    editPostTitle: (title: string) => string;
    countsTitle: (title: string) => string;
    userDetailTitle: (name: string) => string;
    userDetailDesc: (level: number, name: string, date: string) => string;
    checkinSummary: (days: number, streak: number) => string;
    streakSummary: (tiers: number, people: number) => string;
    daysLabel: (n: number) => string;
    favoritesShares: (favorites: number, shares: number) => string;
    pointsAvailable: (total: number, available: number) => string;
    viewsCount: (n: number) => string;
    banUntil: (date: string) => string;
    ipHashLabel: (hash: string) => string;
    moderateReasonPrompt: (actionLabel: string) => string;
    postModerated: (title: string, label: string) => string;
    postEdited: (title: string) => string;
    countsUpdated: (title: string, fields: string[]) => string;
    switchModeConfirm: (modeLabel: string) => string;
    reviewModeSwitched: (modeLabel: string) => string;
    levelPerksError: (level: number) => string;
    levelSaved: (level: number) => string;
    levelAdjusted: (level: number) => string;
    pointsAdjusted: (amount: number) => string;
    reportResolvedOk: (upheld: boolean) => string;
    banConfirm: (kind: "user" | "ip", target: string, reason: string) => string;
    categoryCreated: (slug: string, nameZh: string, nameEn: string, nameRu: string) => string;
    categorySaved: (slug: string, nameZh: string, nameEn: string, nameRu: string) => string;
    categoryToggled: (slug: string, active: boolean) => string;
    categoryDeleted: (id: string) => string;
    deleteCategoryTitle: (slug: string) => string;
    deleteCategoryDesc: (nameZh: string, nameEn: string, postsCount: number) => string;
    banUserPrompt: (name: string) => string;
    banUserConfirm: (name: string, reason: string) => string;
    editCategoryTitle: (slug: string) => string;
    hiddenCategory: (name: string) => string;
    /** 帖子状态值 → 显示名（pending / published / rejected / hidden）。 */
    postStatusLabels: Record<string, string>;
    /** 举报状态值 → 显示名（open / resolved / dismissed）。 */
    reportStatusLabels: Record<string, string>;
    /** 举报对象类型 → 显示名（post / comment）。 */
    reportTargetLabels: Record<string, string>;
    /** 审核操作值 → 显示名（approve / reject / hide / restore / delete）。 */
    moderateActionLabels: Record<string, string>;
    /** 展示数据字段键 → 显示名（views / likes / favorites / shares / comments）。 */
    countsFieldLabels: Record<string, string>;
    /** 社区用户状态值 → 显示名（active / disabled）。 */
    userStatusLabels: Record<string, string>;
  };
/* ===== evaluation section (wave ④) — interface addition ===== */
  /** 六维评测页（wave ④）：app/admin/evaluation/page.tsx + _components 10 件。 */
  evaluation: {
    draft: string;
    published: string;
    archived: string;
    reviewed: string;
    active: string;
    paused: string;
    editing: string;
    edit: string;
    del: string;
    publish: string;
    unpublish: string;
    save: string;
    cancel: string;
    unscored: string;
    allStatuses: string;
    allModules: string;
    allChannels: string;
    validateDryRun: string;
    confirmImport: string;
    noFileChosen: string;
    validated: string;
    moduleLabel: string;
    channelLabel: string;
    statusLabel: string;
    brandSlugLabel: string;
    slugPlaceholder: string;
    brandSlugPlaceholder: string;
    dimLabel: (name: string, key: string) => string;
    /** 枚举值 → 显示名（值本身是 D1 数据，不动；只映射显示名）。 */
    fundRiskLabels: Record<string, string>;
    licenseStatusLabels: Record<string, string>;
    channelLabels: Record<string, string>;
    kindLabels: Record<string, string>;
    moduleLabels: Record<string, string>;
    statusLabels: Record<string, string>;
    entityTypeLabels: Record<string, string>;
    actionLabels: Record<string, string>;
    page: {
      title: string;
      intro: string;
      source: string;
      loading: string;
      gradeTier: (g: string) => string;
      gradeDist: string;
      gradeDistSrc: string;
      compositeDist: string;
      compositeDistSrc: string;
      publishStatus: string;
      publishStatusSrc: string;
      brandsCenter: string;
      brandList: (n: number) => string;
      brandListDesc: string;
      allGrades: string;
      tableHeaders: string[];
      notListed: string;
      editBrand: (slug: string) => string;
      editBrandDesc: string;
      brandSaved: string;
      weightsTitle: (name: string) => string;
      weightsDesc: string;
      importTitle: string;
      importDesc: string;
      updatesTitle: string;
      updatesDesc: string;
      accountsTitle: string;
      accountsDesc: string;
      translationsTitle: string;
      translationsDesc: string;
      auditTitle: string;
      auditDesc: string;
    };
    brand: {
      fundRefLabels: Record<string, string>;
      savedLocked: (composite: string, grade: string) => string;
      saved: (composite: string, grade: string) => string;
      publishedMsg: (version: number, composite: number, grade: string) => string;
      confirmUnpublish: (slug: string) => string;
      unpublished: string;
      publishedVersion: (v: number) => string;
      publishedAt: (d: string) => string;
      lockedBadge: string;
      notListedBadge: string;
      brandPage: string;
      scoresTitle: string;
      scoresIncomplete: string;
      weightLabel: (w: number) => string;
      scoreLabel: string;
      evidence: string;
      source: string;
      licenseFundsTitle: string;
      operator: string;
      yearFounded: string;
      licenseText: string;
      licenseAuth: string;
      licenseNote: string;
      fundRisk: string;
      marketShare: string;
      marketShareNote: string;
      deposits: string;
      reviewDate: string;
      notFilled: string;
      brandIntro: string;
      fundRefTitle: string;
      fundRefTotal: string;
      fundRefField: (label: string, weight: number) => string;
      fundRefNote: string;
      rewardsVideoTitle: string;
      rewardsNote: string;
      videoUrl: string;
      countriesTitle: string;
      restrictedCountLabel: string;
      restrictedNote: string;
      restrictedCountries: string;
      restrictedCountriesDesc: string;
      supportedNote: string;
      supportedCountries: string;
      supportedCountriesDesc: string;
      regionsTitle: string;
      saveBrand: string;
      saveBrandDirty: string;
      saveNote: string;
    };
    updates: {
      createdDraft: (id: number) => string;
      savedAudit: string;
      confirmDelete: string;
      deleted: string;
      publishedNext: string;
      unpublishedHidden: string;
      pinnedMsg: string;
      unpinnedMsg: string;
      importDone: (items: number, publishable: number, drafts: number, skipped: number) => string;
      allTypes: string;
      newUpdate: string;
      newUpdateForm: string;
      editUpdate: (id: number, slug: string) => string;
      editMeta: (slug: string, module: string, verified: string, batch: string) => string;
      verified: string;
      unverified: string;
      manual: string;
      batchPrefix: (batch: string) => string;
      manualPrefix: string;
      titleLabel: string;
      urlLabel: string;
      summaryLabel: string;
      mediaUrlLabel: string;
      publishedAtLabel: string;
      sortOrderLabel: string;
      pinLabel: string;
      verifiedLabel: string;
      kindLabel: string;
      tableHeaders: string[];
      pinnedPill: string;
      unpinBtn: string;
      pinBtn: string;
      importTitle: string;
      importDesc: string;
      chooseBatch: string;
      statBatch: string;
      statItems: string;
      statPublishable: string;
      statDrafts: string;
      statSkipped: string;
    };
    accounts: {
      created: (id: number) => string;
      saved: (changed: number) => string;
      warningsNote: (list: string) => string;
      warningsSep: string;
      confirmDelete: (slug: string, channel: string, handle: string) => string;
      deleted: string;
      importDone: (accounts: number, inserted: number, updated: number) => string;
      newAccount: string;
      newAccountForm: string;
      editAccount: (id: number, slug: string, module: string) => string;
      editNote: string;
      handleLabel: string;
      urlLabel: string;
      displayNameLabel: string;
      verifiedOfficial: string;
      autoPublish: string;
      tableHeaders: string[];
      yes: string;
      no: string;
      on: string;
      off: string;
      importTitle: string;
      importDesc: string;
      chooseAccounts: string;
      statAccounts: string;
      statInserted: string;
      statUpdated: string;
      statDupInDoc: string;
      warningsItem: (w: string) => string;
    };
    translations: {
      allEntities: string;
      allLocales: string;
      entityLabel: string;
      localeLabel: string;
      keyPlaceholder: string;
      newTranslation: string;
      tableHeaders: string[];
      editTranslation: (entityType: string, entityKey: string, field: string, locale: string) => string;
      entityKeyLabel: string;
      entityKeyPlaceholderBrand: string;
      entityKeyPlaceholderSnapshot: string;
      fieldLabel: string;
      dimKeyLabel: string;
      dimKeyPlaceholder: string;
      translationLabel: string;
      translationPlaceholder: string;
      saveNote: string;
      errEntityKey: string;
      errDimKey: string;
      errText: string;
      created: string;
      saved: string;
      fieldLabels: Record<string, string>;
    };
    import: {
      importDone: (brands: number, publishable: number, drafts: number, restrictedRows: number, supportedRows: number) => string;
      chooseJson: string;
      noFile: string;
      statBrands: string;
      statPublishable: string;
      statDrafts: string;
      statRestricted: string;
      statSupported: string;
      statReviewDate: string;
    };
    weights: {
      saved: (n: number) => string;
      total: (sum: number, ok: boolean) => string;
      saveWeights: string;
      weightsNote: string;
    };
    countries: {
      errIsoFormat: string;
      errIsoUnknown: (code: string) => string;
      errIsoDup: (code: string) => string;
      errNameRequired: string;
      empty: string;
      isoPlaceholder: string;
      isoAria: string;
      namePlaceholder: string;
      nameAria: string;
      add: string;
      removeAria: (iso: string) => string;
      countTitle: (title: string, count: number) => string;
    };
    audit: {
      tableHeaders: string[];
    };
  };
  /** 重大事件页（wave ⑤-E）：app/admin/platform-events/page.tsx。 */
  platformEvents: {
    title: string;
    intro: string;
    brand: string;
    type: string;
    source: string;
    publishedAt: string;
    status: string;
    pinned: string;
    actions: string;
    edit: string;
    publish: string;
    unpublish: string;
    pin: string;
    unpin: string;
    del: string;
    add: string;
    save: string;
    cancel: string;
    saving: string;
    saved: string;
    confirmDelete: (t: string) => string;
    notMigrated: string;
    sourceDb: string;
    readonly: (role: string) => string;
    loadFail: string;
    retry: string;
    empty: string;
    allStatus: string;
    allTypes: string;
    draft: string;
    published: string;
    archived: string;
    pinnedLabel: string;
    brandPlaceholder: string;
    slugLabel: string;
    titleLabel: string;
    summaryLabel: string;
    eventTypeLabel: string;
    sourceNameLabel: string;
    sourceUrlLabel: string;
    publishedAtLabel: string;
    sortOrderLabel: string;
    pinLabel: string;
    createdBy: (by: string | null, at: string) => string;
    newNote: string;
    newFormTitle: string;
    editFormTitle: (id: number, slug: string) => string;
    editNote: (slug: string, status: string, by: string | null) => string;
    savedNew: (id: number) => string;
    savedEdit: string;
    publishedMsg: string;
    unpublishedMsg: string;
    pinnedMsg: string;
    unpinnedMsg: string;
    deletedMsg: string;
    typeLabel: (t: string) => string;
  };
  /** 总览页（wave ⑤ A）：app/admin/page.tsx。 */
  overview: {
    title: string;
    intro: string;
    introLoading: string;
    loadFailed: string;
    rangeAria: string;
    chartTypeAria: string;
    pendingPill: string;
    enterLink: string;
    trendSource: string;
    chartBars: string;
    chartLine: string;
    chainTitle: string;
    chainCenter: string;
    chainEmptyTitle: string;
    chainEmptyDesc: string;
    todoTitle: string;
    todoFunTitle: string;
    todoFunSource: string;
    todoCommunityTitle: string;
    todoCommunitySource: string;
    reviewBtn: string;
    handleBtn: string;
    alertNote: string;
    alertChainsLink: string;
    alertMid: string;
    alertAuditLink: string;
    alertSuffix: string;
    auditTitle: string;
    auditSource: string;
    auditViewAll: string;
    auditEmptyTitle: string;
    auditEmptyDesc: string;
    noData: string;
    /** 时间范围切换（today / 7d / 30d）。 */
    rangeLabels: Record<string, string>;
    /** 趋势指标切换（clicks / posts / users / adImpressions / affiliateClicks）。 */
    metricLabels: Record<string, string>;
    /** KPI 卡片标题（pv / uv / platforms / funPending / adImpressions / adClicks / affiliateToday / activeUsers / communityPending / reportsOpen / popup / chainQueries7d / affiliateTotal / adImpressionsClicks / ctr / usersNew7d / postsTotal / alerts）。 */
    cardLabels: Record<string, string>;
    /** KPI 卡片数据来源（与 cardLabels 同键）。 */
    cardSources: Record<string, string>;
    /** 趋势图标题（插值 范围标签）。 */
    trendTitle: (rangeLabel: string) => string;
    /** 趋势说明（插值 起始日 / 结束日，均为数据）。 */
    trendNote: (from: string, to: string) => string;
    /** 趋势合计与峰值（插值 合计 / 峰值）。 */
    trendSummary: (total: number, peak: number) => string;
    /** 链查询来源（插值 查询总数）。 */
    chainSource: (n: number) => string;
    /** 单链查询次数（插值 次数）。 */
    chainPerCount: (n: number) => string;
    /** 审计表头。 */
    auditHeaders: string[];
    /** 快捷操作标题（与页面 href 数组同序）。 */
    quickActionLabels: string[];
    /** 快捷操作说明（与 quickActionLabels 同序）。 */
    quickActionDescs: string[];
  };
  /** 站内通知页（wave ⑤ 第 2 批 G 组）：app/admin/notifications/page.tsx。通知标题/正文来自 D1 数据，不属 UI 迁移，只迁 UI 文案；类型枚举值与 D1 口径不动，typeName 只做 UI 层映射。 */
  notifications: {
    title: string;
    intro: string;
    broadcastTitle: string;
    broadcastDesc: string;
    broadcastConfirm: string;
    manualTitle: string;
    manualDesc: string;
    scopeLabel: string;
    scopeUser: string;
    scopeBroadcast: string;
    recipientLabel: string;
    recipientPlaceholder: string;
    broadcastRecipientPlaceholder: string;
    broadcastRecipientHint: string;
    recipientAriaBroadcast: string;
    titleZhLabel: string;
    titleEnLabel: string;
    bodyZhLabel: string;
    bodyEnLabel: string;
    titleZhPlaceholder: string;
    titleEnPlaceholder: string;
    bodyZhPlaceholder: string;
    bodyEnPlaceholder: string;
    otherLangsTitle: string;
    linkLabel: string;
    linkPlaceholder: string;
    reasonLabel: string;
    reasonPlaceholder: string;
    sending: string;
    sendBroadcast: string;
    sendNotification: string;
    titleRequired: string;
    bodyRequired: string;
    reasonTooShort: string;
    searchLabel: string;
    typeLabel: string;
    allTypes: string;
    unreadOnly: string;
    recordsTitlePlain: string;
    recordsDesc: string;
    colTime: string;
    colUser: string;
    colTitleBody: string;
    colLocale: string;
    colStatus: string;
    read: string;
    unread: string;
    localeUnknown: string;
    emptyTitle: string;
    emptyDesc: string;
    loadFailed: string;
    otherTitleLabel: (locale: string) => string;
    otherBodyLabel: (locale: string) => string;
    recordsTitle: (total: number) => string;
    sent: (sent: number, total: number, fallback: number) => string;
    typeName: (t: string) => string;
  };
  /** 数据调整页（wave ⑤ 第 2 批 F 组）：app/admin/display-overrides/page.tsx。 */
  displayOverrides: {
    title: string;
    intro: string;
    source: string;
    loadingTitle: string;
    loadFailed: string;
    filterObject: string;
    filterField: string;
    all: string;
    searchPlaceholder: string;
    lockedDesc: string;
    colObject: string;
    colField: string;
    colManual: string;
    colAuto: string;
    colReason: string;
    colUpdatedBy: string;
    colUpdatedAt: string;
    colActions: string;
    revertBtn: string;
    emptyTitle: string;
    emptyDesc: string;
    revertDescBefore: string;
    revertDescMid: string;
    revertDescAfter: string;
    reasonLabel: string;
    reasonPlaceholder: string;
    confirmRevert: string;
    cancel: string;
    /** 字段键 → 显示名（views / likes / favorites / shares / comments / hotness / clicks；UI 层映射，D1 口径不动）。 */
    fieldLabels: Record<string, string>;
    /** 对象类型键 → 显示名（community_post / platform；UI 层映射）。 */
    entityTypeLabels: Record<string, string>;
    /** 手动锁定列表标题（插值 总条数）。 */
    lockedTitle: (total: number) => string;
    /** 改回自动弹窗标题（插值 对象名 / 字段名）。 */
    revertTitle: (label: string, field: string) => string;
    /** 改回自动成功提示（插值 对象名 / 字段名 / 当前自动值）。 */
    revertedMsg: (label: string, field: string, autoValue: number) => string;
  };
  /** 登录页（wave ⑤ 第 3 批 M 组）：app/admin/login/page.tsx。只迁 UI 文案，不动登录/MFA/Turnstile 逻辑。 */
  login: {
    title: string;
    intro: string;
    emailLabel: string;
    passwordLabel: string;
    turnstileHint: string;
    humanVerificationRequired: string;
    loginFailed: string;
    loginBusy: string;
    loginSubmit: string;
    setupNeededPrefix: string;
    setupLink: string;
    setupNeededSuffix: string;
    backToSite: string;
    mfaTitle: string;
    mfaAccount: string;
    mfaDescMain: string;
    mfaDescRecovery: string;
    mfaDescCode: string;
    mfaCodeLabel: string;
    mfaRecoveryLabel: string;
    mfaVerifyFailed: string;
    mfaVerifying: string;
    mfaVerifySubmit: string;
    mfaUseCode: string;
    mfaUseRecovery: string;
    mfaBackToLogin: string;
    mfaTokenNote: string;
  };
  /** 权限日志页（wave ⑤ 第 3 批 N 组）：app/admin/audit/page.tsx。 */
  audit: {
    title: string;
    intro: string;
    matrixTitle: string;
    /** 数据来源为「数据库（迁移 068）」或「代码默认值」时，矩阵说明插值用的来源文案。 */
    matrixSourceDb: string;
    matrixSourceCode: string;
    editRoles: string;
    colRole: string;
    colScope: string;
    searchLabel: string;
    entityLabel: string;
    allEntities: string;
    logsTitlePlain: string;
    colTime: string;
    colActor: string;
    colAction: string;
    colEntity: string;
    colDetail: string;
    viewBeforeAfter: string;
    beforePrefix: string;
    afterPrefix: string;
    emptyTitle: string;
    emptyDesc: string;
    loadFailed: string;
    readWrite: string;
    readOnly: string;
    noPermission: string;
    listSeparator: string;
    /** 对象类型键 → 显示名（36 个审计对象类型；UI 层映射，D1 枚举值不动）。 */
    entityLabels: Record<string, string>;
    /** 权限矩阵模块键 → 显示名（12 个模块；UI 层映射，矩阵数据口径不动）。 */
    moduleLabels: Record<string, string>;
    /** 矩阵说明（插值 数据来源文案）。 */
    matrixDesc: (source: string) => string;
    /** 日志区标题（插值 总条数）。 */
    logsTitle: (total: number) => string;
    /** 矩阵一行里单个模块的展示（插值 模块显示名 / 读写文案）。 */
    matrixRowPart: (label: string, access: string) => string;
    /** 角色单元格（插值 角色显示名 / 角色键）。 */
    roleCell: (label: string, key: string) => string;
  };
  /** 区块链 API 页（wave ⑤ 第 3 批 O 组）：app/admin/chains/page.tsx。 */
  chains: {
    title: string;
    intro: string;
    loadFailed: string;
    dirtyNotice: string;
    discardBtn: string;
    discardedMsg: string;
    sectionTitle: string;
    sectionTitleWithCount: (total: number) => string;
    sectionDesc: string;
    sectionDescLoaded: string;
    logsTitle: string;
    mainHeaders: string[];
    logHeaders: string[];
    addBtn: string;
    allConfigured: string;
    unconfiguredMsg: (count: number, list: string) => string;
    addChainLabel: string;
    selectChainPlaceholder: string;
    chainNameLabel: string;
    chainNamePlaceholder: string;
    statusLabel: string;
    /** 链状态枚举值 → 显示名（active / degraded / disabled；UI 层映射，D1 口径不动）。 */
    statusLabels: Record<string, string>;
    timeoutLabel: string;
    cacheLabel: string;
    apiKeyLabel: string;
    apiKeyPlaceholder: string;
    apiKeyHint: string;
    apiKeyTitle: string;
    dataSourceLabel: string;
    dataSourcePlaceholder: string;
    dataSourceHint: string;
    rateLimitLabel: string;
    rateLimitPlaceholder: string;
    rateLimitPlaceholderRow: string;
    rateLimitHint: string;
    rpcLabel: string;
    createBtn: string;
    cancelBtn: string;
    disableConfirm: (chain: string) => string;
    savedMsg: (chain: string) => string;
    createdMsg: (chain: string) => string;
    selectChainError: string;
    fillNameError: string;
    notConfiguredNote: string;
    noData: string;
    errorsText: (rate: string, errors: number) => string;
    dataSourcePlaceholderRow: string;
    dataSourceTitle: string;
    rateLimitWord: string;
    rateLimitUnit: string;
    rateLimitTitle: string;
    bothDefault: string;
    dataSourceConfigured: string;
    dataSourceDefault: string;
    rateLimitConfigured: string;
    rateLimitDefault: string;
    tokenRestricted: string;
    saveBtn: string;
    saveDirtySuffix: string;
    emptyLogsTitle: string;
    emptyLogsDesc: string;
    footnote: string;
  };
  /** 流量统计页（wave ⑤ 第 3 批 K 组）：app/admin/traffic/page.tsx。 */
  traffic: {
    title: string;
    intro: string;
    introLoading: string;
    loadFailed: string;
    exportCsv: string;
    fromLabel: string;
    toLabel: string;
    queryBtn: string;
    trendTitle: string;
    chartTypeAria: string;
    chartBars: string;
    chartLine: string;
    dailyDetailTitle: string;
    dailyDetailDesc: string;
    topPagesTitle: string;
    topPagesDesc: string;
    eventsTitle: string;
    eventsDesc: string;
    noEventsTitle: string;
    noEventsDesc: string;
    noData: string;
    noDataRange: string;
    noDataViews: string;
    sourceTitle: string;
    sourceDesc: string;
    deviceTitle: string;
    deviceDesc: string;
    browserTitle: string;
    browserDesc: string;
    countryTitle: string;
    countryDesc: string;
    localeTitle: string;
    localeDesc: string;
    directVisit: string;
    unknown: string;
    unrecognized: string;
    methodTitle: string;
    exportNote: string;
    methodItems: string[];
    rangeLabels: Record<string, string>;
    deviceLabels: Record<string, string>;
    eventTypeLabels: Record<string, string>;
    kpiLabels: Record<string, string>;
    kpiSources: Record<string, string>;
    eventSources: Record<string, string>;
    seriesLabels: Record<string, string>;
    tableHeadersDaily: string[];
    tableHeadersTop: string[];
    tableHeadersEvents: string[];
    rangePvSource: (from: string, to: string) => string;
    pageHeadSource: (from: string, to: string) => string;
    trendSource: (from: string, to: string) => string;
    eventKpiLabel: (label: string) => string;
    trendSummary: (total: number, peak: number) => string;
  };
  /** 图片上传标签（ImageUploader 小 lane）：app/admin/ads/page.tsx + app/admin/articles/ArticleForm.tsx。 */
  imageUploader: {
    uploadLocal: string;
    uploading: string;
    uploadFailed: string;
    uploadRetry: string;
    uploadTooLarge: string;
    uploadInvalidType: string;
    uploadRemove: string;
    uploadLimit: string;
    imageLoadFailed: string;
  };
  /** 地球仪页（接线 lane）：app/admin/globe/page.tsx。 */
  globe: {
    title: string;
    intro: string;
    loadFailed: string;
    savedMsg: string;
    saveFailed: string;
    capNote: (total: number) => string;
    layersTitle: string;
    membersTitle: string;
    countriesTitle: string;
    meteorTitle: string;
    layerHeaders: string[];
    memberHeaders: string[];
    countryHeaders: string[];
    addMemberBtn: string;
    addLayerBtn: string;
    addCountryBtn: string;
    saveBtn: string;
    deleteBtn: string;
    deleteConfirm: (label: string) => string;
    layerIdLabel: string;
    layerSlugLabel: string;
    layerLabelLabel: string;
    radiusLabel: string;
    tiltLabel: string;
    speedLabel: string;
    colorLabel: string;
    opacityLabel: string;
    tubeLabel: string;
    sortLabel: string;
    activeLabel: string;
    memberSlugLabel: string;
    memberSlugPlaceholder: string;
    countryIsoLabel: string;
    countryNameZhLabel: string;
    offlineLabel: string;
    offlineHint: string;
    onlineLabel: string;
    casinoCadenceLabel: string;
    asianCadenceLabel: string;
    asianSlugLabel: string;
    meteorHint: string;
    noMembers: string;
    noCountries: string;
  };
}

const MENU_ZH: Record<string, AdminMenuText> = {
  overview: { label: "总览", description: "流量、用户、点击、广告、收入概览" },
  users: { label: "用户与登录", description: "用户状态、Google / Telegram 配置、账号安全" },
  platforms: { label: "平台管理", description: "CEX、DEX、Casino 分类、Logo、链接、排序、上下线" },
  "platform-events": { label: "重大事件", description: "平台动向左列重大事件：人工编辑、发布/下架/置顶、有审计" },
  communities: { label: "社区生态", description: "八个社交入口、账号链接、图标、排序、启用状态" },
  sites: { label: "趣站资讯", description: "分类、内容、投稿审核、评论举报" },
  articles: { label: "文章 CMS", description: "文章、翻译、审核、定时发布、撤回、删除恢复" },
  "article-categories": { label: "文章分类", description: "资讯频道：十语言名称、启用/停用、排序" },
  ads: { label: "广告系统", description: "广告位、广告主、素材、活动、排期、定向、统计、账单" },
  traffic: { label: "流量统计", description: "页面浏览、访客、来源、设备、浏览器分布" },
  affiliate: { label: "Affiliate", description: "推广链接、渠道、点击追踪、回传记录" },
  chains: { label: "区块链 API", description: "21 条链数据源、密钥配置、额度、状态、错误日志" },
  globe: { label: "地球仪", description: "地球仪轨道层、成员、国家档案与流星配置" },
  "risk-addresses": { label: "风险地址", description: "浏览器已知风险地址（实体归属），后台可配、有审计" },
  seo: { label: "SEO 管理", description: "翻译、标题、描述、hreflang、sitemap" },
  evaluation: { label: "六维评测", description: "六维评分、品牌、权重、动态与导入" },
  audit: { label: "权限日志", description: "角色权限、管理员、敏感操作审计日志" },
  roles: { label: "角色权限", description: "角色×模块×读/写权限矩阵，后台可配、保存后立即生效" },
  settings: { label: "系统设置", description: "备份、监控、通知、环境配置" },
  content: { label: "内容编辑", description: "全站文案、导航、排布、品牌主题" },
  community: { label: "趣社区管理", description: "帖子审核、分类、举报、封禁、积分等级" },
  notifications: { label: "站内通知", description: "用户通知记录查询（只读）" },
  reviews: { label: "评价审核", description: "平台评价审核、官方回复、举报处理" },
  "display-overrides": { label: "数据调整", description: "帖子/平台展示数据手动改值与改回自动" },
  leaderboard: { label: "点击榜单", description: "榜单显示、数量、置顶/隐藏/排除" },
  popup: { label: "弹窗广告", description: "一条弹窗广告，中央/右下角二选一" },
  "platform-rewards": { label: "奖励与平台内容", description: "奖励卡、FAQ、平台公告（按平台、按语言）" },
  tags: { label: "标签管理", description: "平台标签：九语言名称、打标与筛选" },
};

const MENU_EN: Record<string, AdminMenuText> = {
  overview: { label: "Overview", description: "Traffic, users, clicks, ads, revenue overview" },
  users: { label: "Users & Login", description: "User status, Google / Telegram config, account security" },
  platforms: { label: "Platforms", description: "CEX, DEX, Casino categories, logos, links, ordering, listing" },
  "platform-events": { label: "Major Events", description: "Platform updates, left column: edit, publish / unpublish / pin, audited" },
  communities: { label: "Communities", description: "Social entries, account links, icons, ordering, enabled state" },
  sites: { label: "Fun Sites", description: "Categories, content, submission review, comment reports" },
  articles: { label: "Articles CMS", description: "Articles, translations, review, scheduled publish, retract, restore" },
  "article-categories": { label: "Article Categories", description: "News channels: names in 10 languages, enable/disable, ordering" },
  ads: { label: "Ads", description: "Placements, advertisers, creatives, campaigns, scheduling, targeting, stats, billing" },
  traffic: { label: "Traffic", description: "Page views, visitors, sources, devices, browser distribution" },
  affiliate: { label: "Affiliate", description: "Referral links, channels, click tracking, postback records" },
  chains: { label: "Blockchain APIs", description: "21 chains data sources, keys, quotas, status, error logs" },
  globe: { label: "Globe", description: "Globe orbit layers, members, country profiles and meteor config" },
  "risk-addresses": { label: "Risk Addresses", description: "Explorer-known risk addresses (entity attribution), configurable, audited" },
  seo: { label: "SEO", description: "Translations, titles, descriptions, hreflang, sitemap" },
  evaluation: { label: "Six-Dimension Evaluation", description: "Six-dimension scores, brands, weights, updates and import" },
  audit: { label: "Audit Log", description: "Role permissions, admins, sensitive-operation audit log" },
  roles: { label: "Roles & Permissions", description: "Role × module × read/write matrix, editable, effective immediately" },
  settings: { label: "Settings", description: "Backup, monitoring, notifications, environment config" },
  content: { label: "Content", description: "Site copy, navigation, layout, brand theme" },
  community: { label: "Community", description: "Post review, categories, reports, bans, points & levels" },
  notifications: { label: "Notifications", description: "User notification records (read-only)" },
  reviews: { label: "Reviews", description: "Platform review moderation, official replies, report handling" },
  "display-overrides": { label: "Display Overrides", description: "Manual display-value overrides for posts / platforms, revert to auto" },
  leaderboard: { label: "Leaderboard", description: "Leaderboard display, counts, pin / hide / exclude" },
  popup: { label: "Popup Ads", description: "One popup ad, center or bottom-right" },
  "platform-rewards": { label: "Rewards & Content", description: "Reward cards, FAQ, platform notices (by platform, by language)" },
  tags: { label: "Tags", description: "Platform tags: names in 9 languages, tagging & filtering" },
};

const SHARED_ZH: AdminDict["shared"] = {
  dataSource: "数据来源：",
  noData: "暂无数据",
  noRecordsFiltered: "当前筛选条件下没有记录。",
  loading: "正在加载",
  loadFailed: "加载失败",
  reload: "重新加载",
  confirmDelete: "确认删除",
  cancel: "取消",
  stagingReadOnly: "测试环境只读：写操作已禁用，不会写入生产数据。",
  requestFailed: (status: number) => `请求失败（HTTP ${status}）`,
  operationFailed: "操作失败",
  toggleSwitch: "启用开关",
  toggleOn: (label: string) => `${label}：开`,
  toggleOff: (label: string) => `${label}：关`,
  searchPlaceholder: "搜索…",
  clearSearch: "清除搜索",
  prevPage: "上一页",
  nextPage: "下一页",
  pageInfo: (page: number, pages: number, total: number) => `第 ${page} / ${pages} 页，共 ${total} 条`,
  unsavedTitle: "有未保存的改动",
  unsavedDesc: "离开将丢弃未保存的改动，是否继续？",
  discardChanges: "放弃改动",
  lineChart: "折线图",
  donutChart: "环形图",
  total: "合计",
};

const SHARED_EN: AdminDict["shared"] = {
  dataSource: "Source: ",
  noData: "No data",
  noRecordsFiltered: "No records match the current filters.",
  loading: "Loading",
  loadFailed: "Failed to load",
  reload: "Reload",
  confirmDelete: "Confirm delete",
  cancel: "Cancel",
  stagingReadOnly: "Staging is read-only: writes are disabled and nothing is written to production.",
  requestFailed: (status: number) => `Request failed (HTTP ${status})`,
  operationFailed: "Operation failed",
  toggleSwitch: "Enable toggle",
  toggleOn: (label: string) => `${label}: On`,
  toggleOff: (label: string) => `${label}: Off`,
  searchPlaceholder: "Search…",
  clearSearch: "Clear search",
  prevPage: "Previous",
  nextPage: "Next",
  pageInfo: (page: number, pages: number, total: number) => `Page ${page} of ${pages}, ${total} items`,
  unsavedTitle: "Unsaved changes",
  unsavedDesc: "Leaving will discard your unsaved changes. Continue?",
  discardChanges: "Discard changes",
  lineChart: "Line chart",
  donutChart: "Donut chart",
  total: "Total",
};

/* wave ②：6 个小页分区（setup / rolesPage / riskAddresses / articleNew / articleReview / articleKeywords）。wave ③ A 批：settings 分区见 SETTINGS_ZH / SETTINGS_EN。 */

const SETUP_ZH: AdminDict["setup"] = {
  loading: "正在加载",
  closedTitle: "首次建号已关闭",
  closedDesc: "已有管理员账号，首次建号入口已关闭。如需新增管理员，请由超级管理员在“用户与登录”中创建。",
  goLogin: "前往登录 →",
  title: "首次建号：创建超级管理员",
  intro: "仅在没有任何管理员账号时可用。密码至少 8 位，须同时包含字母与数字；不设默认密码。",
  email: "邮箱",
  displayName: "显示名称",
  password: "密码",
  confirmPassword: "确认密码",
  passwordMismatch: "两次输入的密码不一致",
  createFailed: "创建失败",
  created: "超级管理员已创建，请使用该账号登录。",
  submit: "创建超级管理员",
};

const SETUP_EN: AdminDict["setup"] = {
  loading: "Loading",
  closedTitle: "First-time setup is closed",
  closedDesc: "An admin account already exists, so first-time setup is closed. To add another admin, ask a Super Admin to create one under “Users & Login”.",
  goLogin: "Go to sign-in →",
  title: "First-time setup: create a Super Admin",
  intro: "Only available when no admin account exists yet. Password must be at least 8 characters and contain both letters and numbers; there is no default password.",
  email: "Email",
  displayName: "Display name",
  password: "Password",
  confirmPassword: "Confirm password",
  passwordMismatch: "The two passwords do not match",
  createFailed: "Failed to create",
  created: "Super Admin created. Please sign in with this account.",
  submit: "Create Super Admin",
};

const ROLES_PAGE_ZH: AdminDict["rolesPage"] = {
  title: "角色权限",
  intro: "不同角色在后台各模块上能做什么。保存后立即生效，改动记审计日志。",
  module: "模块",
  read: "读",
  write: "写",
  save: "保存",
  reset: "恢复",
  saving: "保存中…",
  saved: "已保存，立即生效。",
  sourceDb: "数据来源：数据库（迁移 068）",
  sourceCode: "数据来源：代码默认值（迁移 068 尚未应用；首次保存将写入数据库）",
  locked: "超级管理员默认拥有全部权限，不可修改。",
  readonly: (role: string) => `仅超级管理员可编辑矩阵；你当前是${role}，只能查看。`,
  loadFail: "加载失败",
  empty: "暂无权限矩阵数据",
  unsavedChanges: "有未保存的改动",
  roleLabels: {
    super_admin: "超级管理员",
    operator: "运营",
    ad_operator: "广告运营",
    editor: "编辑",
    analyst: "分析员",
  },
  moduleLabels: {
    dashboard: "总览",
    platforms: "平台管理",
    fun_sites: "趣站资讯",
    communities: "社区生态",
    articles: "文章 CMS",
    translations: "翻译",
    ads: "广告系统",
    affiliate: "Affiliate",
    seo: "SEO 管理",
    chains: "区块链 API",
    settings: "系统设置",
    audit: "权限日志",
  },
};

const ROLES_PAGE_EN: AdminDict["rolesPage"] = {
  title: "Role Permissions",
  intro: "What each role can do in each admin module. Changes take effect immediately and are written to the audit log.",
  module: "Module",
  read: "Read",
  write: "Write",
  save: "Save",
  reset: "Reset",
  saving: "Saving…",
  saved: "Saved — effective immediately.",
  sourceDb: "Source: database (migration 068)",
  sourceCode: "Source: code defaults (migration 068 not applied yet; the first save writes to the database)",
  locked: "Super Admin always has full access and cannot be changed.",
  readonly: (role: string) => `Only Super Admin can edit the matrix. You are ${role} (read-only).`,
  loadFail: "Failed to load",
  empty: "No permission matrix data",
  unsavedChanges: "Unsaved changes",
  roleLabels: {
    super_admin: "Super Admin",
    operator: "Operator",
    ad_operator: "Ad Operator",
    editor: "Editor",
    analyst: "Analyst",
  },
  moduleLabels: {
    dashboard: "Dashboard",
    platforms: "Platforms",
    fun_sites: "Fun Sites",
    communities: "Communities",
    articles: "Articles (CMS)",
    translations: "Translations",
    ads: "Ads",
    affiliate: "Affiliate",
    seo: "SEO",
    chains: "Blockchain API",
    settings: "Settings",
    audit: "Audit Log",
  },
};

const RISK_ADDRESSES_ZH: AdminDict["riskAddresses"] = {
  title: "风险地址",
  intro: "浏览器已知风险地址（实体归属层）。地址命中名单时，地址结果页展示实体归属横幅。改动记审计日志。",
  address: "地址",
  chain: "链",
  entity: "实体",
  kind: "种类",
  label: "标签",
  source: "来源",
  firstListed: "首次收录",
  note: "备注",
  sourceUrl: "来源链接",
  actions: "操作",
  edit: "编辑",
  del: "删除",
  add: "新增地址",
  save: "保存",
  cancel: "取消",
  saving: "保存中…",
  saved: "已保存，立即生效。",
  confirmDelete: (a: string) => `确定删除 ${a} 吗？删除后该地址不再展示实体归属横幅。`,
  notMigrated: "数据来源：迁移 070 尚未应用，列表为空；请先应用迁移后再管理。",
  sourceDb: "数据来源：数据库（迁移 070）",
  readonly: (role: string) => `仅超级管理员可编辑；你当前是${role}，只能查看。`,
  loadFail: "加载失败",
  empty: "暂无风险地址",
  kindLabels: {
    hot_wallet: "热钱包",
    hacker: "攻击者地址",
    operator: "运营方地址",
    treasury: "财库地址",
  },
};

const RISK_ADDRESSES_EN: AdminDict["riskAddresses"] = {
  title: "Risk Addresses",
  intro: "Known risk addresses for the explorer (entity attribution layer). A listed address shows an entity attribution banner on its result page. Changes are written to the audit log.",
  address: "Address",
  chain: "Chain",
  entity: "Entity",
  kind: "Kind",
  label: "Label",
  source: "Source",
  firstListed: "First listed",
  note: "Note",
  sourceUrl: "Source URL",
  actions: "Actions",
  edit: "Edit",
  del: "Delete",
  add: "Add address",
  save: "Save",
  cancel: "Cancel",
  saving: "Saving…",
  saved: "Saved — effective immediately.",
  confirmDelete: (a: string) => `Delete ${a}? The entity attribution banner will no longer show for this address.`,
  notMigrated: "Migration 070 is not applied yet, so the list is empty. Apply the migration first.",
  sourceDb: "Source: database (migration 070)",
  readonly: (role: string) => `Only Super Admin can edit. You are ${role} (read-only).`,
  loadFail: "Failed to load",
  empty: "No risk addresses yet",
  kindLabels: {
    hot_wallet: "Hot wallet",
    hacker: "Attacker address",
    operator: "Operator address",
    treasury: "Treasury address",
  },
};

const ARTICLE_NEW_ZH: AdminDict["articleNew"] = {
  title: "新建文章",
  intro: "先建草稿，再走审核流程：草稿 → 待审 → 已排期/已发布。发布前至少一个语言版本须为已发布。",
  contentTitle: "文章内容",
  saving: "保存中…",
  saveDraft: "保存为草稿",
  backToList: "返回列表",
};

const ARTICLE_NEW_EN: AdminDict["articleNew"] = {
  title: "New article",
  intro: "Create a draft first, then follow the review flow: Draft → In review → Scheduled / Published. At least one language version must be published before publishing.",
  contentTitle: "Article content",
  saving: "Saving…",
  saveDraft: "Save as draft",
  backToList: "Back to list",
};

const ARTICLE_REVIEW_ZH: AdminDict["articleReview"] = {
  loading: "正在加载",
  loadFailed: "加载失败",
  notFound: "文章不存在。",
  title: (slug: string) => `审核文章：${slug}`,
  intro: "只有待审（in_review）的文章可以审核。通过：有未来排期则进已排期，否则直接发布（须至少一个语言版本已发布）；退回须填写理由。",
  approve: "通过",
  reject: "退回",
  backToEdit: "返回编辑页",
  notInReview: "当前状态不是待审，须先在列表页把草稿提交审核。",
  reviewSection: "审核操作",
  commentLabel: "审核意见（退回时必填）",
  commentPlaceholder: "通过可留空；退回请写明原因",
  approved: (status: string) => `审核通过，文章状态变为：${status}。`,
  rejected: "已退回，文章回到草稿前状态（rejected）。",
  recordsTitle: (count: number) => `审核记录（共 ${count} 条）`,
  reviewer: "审核人",
  verdict: "结论",
  comment: "意见",
  time: "时间",
  verdictApproved: "通过",
  verdictRejected: "退回",
};

const ARTICLE_REVIEW_EN: AdminDict["articleReview"] = {
  loading: "Loading",
  loadFailed: "Failed to load",
  notFound: "Article not found.",
  title: (slug: string) => `Review article: ${slug}`,
  intro: "Only articles in review (in_review) can be reviewed. Approve: a future schedule moves it to Scheduled, otherwise it publishes directly (at least one language version must be published); rejecting requires a reason.",
  approve: "Approve",
  reject: "Reject",
  backToEdit: "Back to edit",
  notInReview: "This article is not in review. Submit the draft for review from the list first.",
  reviewSection: "Review",
  commentLabel: "Review comment (required when rejecting)",
  commentPlaceholder: "Optional when approving; explain the reason when rejecting",
  approved: (status: string) => `Approved. Article status is now: ${status}.`,
  rejected: "Rejected. The article returns to its pre-draft state (rejected).",
  recordsTitle: (count: number) => `Review history (${count})`,
  reviewer: "Reviewer",
  verdict: "Verdict",
  comment: "Comment",
  time: "Time",
  verdictApproved: "Approved",
  verdictRejected: "Rejected",
};

const ARTICLE_FORM_ZH: AdminDict["articleForm"] = {
  faqHint: "每条 FAQ 用“问题换行答案”写，多条之间用单独一行 --- 分隔。",
  slugPlaceholder: "如 bc-game-casino-review-2026",
  slugHint: "小写字母、数字、连字符，全站唯一",
  category: "分类",
  author: "作者",
  editor: "编辑",
  editorHint: "编辑署名（与作者并列展示）",
  platformCardSlug: "收录平台 slug",
  platformCardSlugPlaceholder: "如 bc-game（详情页展示平台卡片）",
  relatedArticles: "相关文章 slug",
  relatedPlaceholder: "逗号分隔，如 bc-game-casino-review-2026",
  featuredImage: "头图 URL",
  featuredImagePlaceholder: "https://… 或 /platforms/….svg",
  featuredImageHint: "站内路径须为公开可访问地址；/docs/drafts/assets/ 下的稿件图不对公开，填了会在此页与前台破图，请用下方 R2 上传",
  uploadTitle: "头图本地上传（R2）",
  imageAlt: "图片 ALT",
  imageAltHint: "有头图时必填",
  scheduledAt: "排期发布时间",
  scheduledPlaceholder: "ISO 时间，如 2026-12-01T10:00:00Z",
  scheduledHint: "审核通过后按此时间排期；留空则通过即发布",
  expiresAt: "失效日",
  expiresPlaceholder: "ISO 时间，过期后列表标红提醒复核",
  brandLinksTitle: "品牌官网链接（专题五家；后台可编辑，后续换推广链接走同一入口）",
  updateLog: "内容更新记录（每行：YYYY-MM-DD|说明）",
  updateLogPlaceholder: "2026-11-28|首版发布",
  affiliateDisclosure: "Affiliate 披露",
  affiliatePlaceholder: "本页包含联盟佣金链接……",
  riskDisclosure: "风险披露",
  riskPlaceholder: "加密货币交易/博彩存在资金损失风险……",
  locale: "翻译语言",
  status: "翻译状态",
  statusLabels: { draft: "草稿", reviewed: "已校对", published: "已发布" },
  statusHint: "发布文章前至少一个语言版本须为已发布",
  seoTitle: "SEO 标题",
  seoTitleHint: "必填，不超过 70 字",
  requiredHint: "必填",
  subtitle: "副标题",
  subtitleHint: "不超过 200 字，按语言本地化",
  sponsorImages: "赞助图片（每行：品牌|图片地址|图注|来源地址|版权状态 official/licensed/cc0/pending，最多 5 项；图注按语言本地化）",
  sponsorImagesPlaceholder: "m88|https://…/m88.jpg|M88 品牌赞助|https://m88.com/|official",
  metaDescription: "Meta 描述",
  metaDescriptionHint: "必填，不超过 160 字",
  bodyMarkdown: "正文（Markdown，支持 #/##/###、列表、粗体、链接）",
  keywords: "关键词（逗号分隔，1–10 个）",
  longtail: "长尾词（逗号分隔，不超过 10 个）",
  searchIntent: "搜索意图",
  internalLinks: "内链（每行：文案|站内路径）",
  externalSources: "外链来源（每行：标题|https://…）",
  localeSwitchNote: "编辑页切换语言将丢弃当前语言未保存的修改，切换时会先弹出确认；新建页切换语言只切换当前填写语言，不会丢弃内容。",
  saveTranslationFailed: "保存翻译失败",
  createdMsg: "文章已创建为草稿。",
  loadFailed: "加载失败",
  docsImageError: "头图地址 /docs/… 不对外提供（仓库内稿件目录）：请用下方“头图本地上传（R2）”重新上传，或改用 https://… / /articles/… 等公开地址。",
  translationSaveFailed: (err: string) => `文章已保存，翻译保存失败：${err}`,
  savedMsg: "已保存。",
  editTitle: "编辑文章",
  loadingIntro: "正在加载…",
  introShort: "文章字段与当前语言翻译版本一起保存。",
  notFound: "文章不存在。",
  title: (slug: string) => `编辑文章：${slug}`,
  intro: "文章字段与当前语言翻译版本一起保存；切换语言将丢弃当前语言未保存的修改，切换时会先弹出确认。",
  createdTranslationFailed: (err: string) => `文章已创建为草稿，但翻译保存失败：${err}。请在编辑页重试。`,
  saving: "保存中…",
  save: "保存",
  backToList: "返回列表",
  goReview: "去审核页",
  contentTitle: "文章内容",
};

const ARTICLE_FORM_EN: AdminDict["articleForm"] = {
  faqHint: "Write each FAQ as “question newline answer”; separate multiple entries with a line containing only ---.",
  slugPlaceholder: "e.g. bc-game-casino-review-2026",
  slugHint: "Lowercase letters, digits and hyphens; unique across the site",
  category: "Category",
  author: "Author",
  editor: "Editor",
  editorHint: "Editor byline (shown alongside the author)",
  platformCardSlug: "Listed platform slug",
  platformCardSlugPlaceholder: "e.g. bc-game (shows a platform card on the detail page)",
  relatedArticles: "Related article slugs",
  relatedPlaceholder: "Comma-separated, e.g. bc-game-casino-review-2026",
  featuredImage: "Featured image URL",
  featuredImagePlaceholder: "https://… or /platforms/….svg",
  featuredImageHint: "Site paths must be publicly accessible; draft images under /docs/drafts/assets/ are not public and will break here and on the frontend — use the R2 uploader below",
  uploadTitle: "Featured image upload (R2)",
  imageAlt: "Image ALT",
  imageAltHint: "Required when a featured image is set",
  scheduledAt: "Scheduled publish time",
  scheduledPlaceholder: "ISO time, e.g. 2026-12-01T10:00:00Z",
  scheduledHint: "Published at this time after approval; leave empty to publish on approval",
  expiresAt: "Expiry date",
  expiresPlaceholder: "ISO time; the list flags expired items in red for review",
  brandLinksTitle: "Brand official links (five featured brands; editable here — future affiliate link swaps use the same entry)",
  updateLog: "Content update log (one per line: YYYY-MM-DD|note)",
  updateLogPlaceholder: "2026-11-28|First release",
  affiliateDisclosure: "Affiliate disclosure",
  affiliatePlaceholder: "This page contains affiliate commission links…",
  riskDisclosure: "Risk disclosure",
  riskPlaceholder: "Crypto trading / gambling involves risk of loss of funds…",
  locale: "Translation language",
  status: "Translation status",
  statusLabels: { draft: "Draft", reviewed: "Reviewed", published: "Published" },
  statusHint: "At least one language version must be published before publishing the article",
  seoTitle: "SEO title",
  seoTitleHint: "Required, max 70 characters",
  requiredHint: "Required",
  subtitle: "Subtitle",
  subtitleHint: "Max 200 characters, localized per language",
  sponsorImages: "Sponsor images (one per line: brand|image URL|caption|source URL|license status official/licensed/cc0/pending, max 5; captions are localized per language)",
  sponsorImagesPlaceholder: "m88|https://…/m88.jpg|M88 brand sponsorship|https://m88.com/|official",
  metaDescription: "Meta description",
  metaDescriptionHint: "Required, max 160 characters",
  bodyMarkdown: "Body (Markdown; supports #/##/###, lists, bold, links)",
  keywords: "Keywords (comma-separated, 1–10)",
  longtail: "Long-tail keywords (comma-separated, max 10)",
  searchIntent: "Search intent",
  internalLinks: "Internal links (one per line: text|site path)",
  externalSources: "External sources (one per line: title|https://…)",
  localeSwitchNote: "Switching languages on the edit page discards unsaved changes in the current language; a confirmation appears first. On the new page, switching languages only switches the language being filled in and does not discard content.",
  saveTranslationFailed: "Failed to save translation",
  createdMsg: "Article created as a draft.",
  loadFailed: "Failed to load",
  docsImageError: "Featured image paths under /docs/… are not public (in-repo draft directory): re-upload with “Featured image upload (R2)” below, or use an https://… / /articles/… public URL instead.",
  translationSaveFailed: (err: string) => `Article saved, but the translation failed to save: ${err}`,
  savedMsg: "Saved.",
  editTitle: "Edit article",
  loadingIntro: "Loading…",
  introShort: "Article fields and the current language version are saved together.",
  notFound: "Article not found.",
  title: (slug: string) => `Edit article: ${slug}`,
  intro: "Article fields and the current language version are saved together; switching languages discards unsaved changes in the current language, with a confirmation first.",
  createdTranslationFailed: (err: string) => `Article created as a draft, but the translation failed to save: ${err}. Please retry on the edit page.`,
  saving: "Saving…",
  save: "Save",
  backToList: "Back to list",
  goReview: "Go to review",
  contentTitle: "Article content",
};


const ARTICLE_KEYWORDS_ZH: AdminDict["articleKeywords"] = {
  title: "关键词库",
  intro: "文章 SEO 关键词：按语言与分类管理。搜索量与难度只记定性备注（如高/中/低），不编造具体数字。",
  loadFailed: "加载失败",
  created: "关键词已创建。",
  updated: "关键词已更新。",
  statusUpdated: "关键词状态已更新。",
  deleted: "关键词已删除。",
  confirmDelete: (keyword: string) => `删除关键词「${keyword}」？`,
  addTitle: "新增关键词",
  editTitle: (keyword: string) => `编辑关键词：${keyword}`,
  listTitle: (total: number) => `关键词（共 ${total} 条）`,
  listTitleEmpty: "关键词",
  keyword: "关键词",
  language: "语言",
  category: "分类",
  volumeNote: "搜索量备注",
  difficultyNote: "难度备注",
  notePlaceholder: "如：高 / 中 / 低",
  addBtn: "新增关键词",
  saveEdit: "保存修改",
  cancel: "取消",
  filterLanguage: "语言筛选",
  allLanguages: "全部语言",
  volume: "搜索量",
  difficulty: "难度",
  status: "状态",
  actions: "操作",
  edit: "编辑",
  del: "删除",
  changeStatus: "改状态",
  statusLabels: {
    active: "启用",
    paused: "暂停",
    archived: "归档",
  },
};

const ARTICLE_KEYWORDS_EN: AdminDict["articleKeywords"] = {
  title: "Keyword library",
  intro: "Article SEO keywords, managed by language and category. Search volume and difficulty are qualitative notes only (e.g. high / medium / low) — never invented numbers.",
  loadFailed: "Failed to load",
  created: "Keyword created.",
  updated: "Keyword updated.",
  statusUpdated: "Keyword status updated.",
  deleted: "Keyword deleted.",
  confirmDelete: (keyword: string) => `Delete keyword “${keyword}”?`,
  addTitle: "Add keyword",
  editTitle: (keyword: string) => `Edit keyword: ${keyword}`,
  listTitle: (total: number) => `Keywords (${total})`,
  listTitleEmpty: "Keywords",
  keyword: "Keyword",
  language: "Language",
  category: "Category",
  volumeNote: "Search volume note",
  difficultyNote: "Difficulty note",
  notePlaceholder: "e.g. high / medium / low",
  addBtn: "Add keyword",
  saveEdit: "Save changes",
  cancel: "Cancel",
  filterLanguage: "Filter by language",
  allLanguages: "All languages",
  volume: "Search volume",
  difficulty: "Difficulty",
  status: "Status",
  actions: "Actions",
  edit: "Edit",
  del: "Delete",
  changeStatus: "Change status",
  statusLabels: {
    active: "Active",
    paused: "Paused",
    archived: "Archived",
  },
};

/* ===== articleCategories / articleTopics / articleStats sections (wave ⑤-C) — ZH constants ===== */
const ARTICLE_CATEGORIES_ZH: AdminDict["articleCategories"] = {
  title: "文章分类",
  intro: "资讯频道：十语言名称、排序、启用/停用、公开/不公开；前台 /articles 分类 chips、文章眉标与首页资讯精选眉标只读本表，改动即时生效、无需改代码。改动记审计。",
  loadFailed: "加载失败",
  enRequired: "英文名称（en）必填，它是前台回退语言。",
  slugInvalid: "slug 须为小写字母、数字或连字符（如 crypto-casino）。",
  unsavedClose: "频道表单有未保存的修改，确定关闭并放弃吗？",
  addChannel: "+ 新增频道",
  newChannel: "新增频道",
  editTitle: (slug: string) => `编辑频道：${slug}`,
  formDesc: "英文名（en）必填——它是前台回退语言；其它语言留空时前台显示英文名并标注“翻译待补”。slug 创建后不可改（文章 category 与 URL 参数都用它）。停用（is_active=0）的频道前台不显示；不公开（is_public=0）的频道只在后台可见（如 legal 法律页）。",
  close: "关闭",
  slugLabel: "slug（小写字母、数字、连字符）",
  slugPlaceholder: "如 crypto-casino",
  sortLabel: "排序（数字越小越靠前）",
  sortPlaceholder: "如 15",
  enPlaceholder: "必填",
  otherPlaceholder: "留空 = 前台显示英文",
  enableLabel: "启用（停用后前台不再显示该频道）",
  publicLabel: "公开（不公开的频道只在后台可见）",
  save: "保存",
  cancel: "取消",
  listTitle: "全部频道",
  listDesc: "使用数为该频道的文章数；有文章在用的频道不可删除，须先把文章改到别的频道。",
  emptyTitle: "暂无频道",
  emptyDesc: "还没有任何频道，可点右上角新增。",
  colChannel: "频道",
  colZhName: "中文名",
  colEnName: "英文名",
  colSort: "排序",
  colEnabled: "启用",
  colPublic: "公开",
  colUsage: "使用",
  colActions: "操作",
  enabled: "启用",
  disabled: "停用",
  publicOn: "公开",
  publicOff: "不公开",
  usedArticles: (count: number) => `${count} 篇文章`,
  unused: "未使用",
  edit: "编辑",
  del: "删除",
  confirmTitle: (slug: string) => `删除频道「${slug}」？`,
  confirmDesc: "删除后不可恢复；该频道的全部语言名称一并删除。",
  confirmLabel: "确认删除",
  saved: (slug: string) => `频道「${slug}」已保存（改动已记审计；前台分类 chips 与眉标即时生效）。`,
  deleted: (slug: string) => `频道「${slug}」已删除（已记审计）。`,
};

const ARTICLE_TOPICS_ZH: AdminDict["articleTopics"] = {
  title: "选题库",
  intro: "AI 内容运营选题：想法 → 调研 → 撰写 → 审核 → 发布。选题与文章创建分开管理，成稿后在文章页新建并关联分类。",
  loadFailed: "加载失败",
  created: "选题已创建。",
  updated: "选题已更新。",
  statusUpdated: "选题状态已更新。",
  deleted: "选题已删除。",
  confirmDelete: (title: string) => `删除选题「${title}」？`,
  newTitle: "新建选题",
  titleLabel: "标题",
  targetPlatformLabel: "目标平台",
  targetPlatformPlaceholder: "如 bc-game",
  keywordsLabel: "关键词（逗号分隔）",
  assigneeLabel: "负责人",
  dueLabel: "截止日期",
  angleLabel: "角度",
  intentLabel: "搜索意图",
  sourcesLabel: "参考来源（每行一个 URL）",
  createBtn: "创建选题",
  editTitle: (title: string) => `编辑选题：${title}`,
  categoryLabel: "分类",
  saveEdit: "保存修改",
  cancel: "取消",
  statusFilter: "状态筛选",
  allStatuses: "全部状态",
  listTitle: (total: number) => `选题（共 ${total} 条）`,
  listTitleEmpty: "选题",
  colTitle: "标题",
  colTargetPlatform: "目标平台",
  colStatus: "状态",
  colAssignee: "负责人",
  colDue: "截止",
  colActions: "操作",
  edit: "编辑",
  changeStatus: "改状态",
  del: "删除",
  statusLabels: {
    idea: "想法",
    researching: "调研中",
    drafting: "撰写中",
    review: "审核中",
    published: "已发布",
    dropped: "已放弃",
  },
};

const ARTICLE_STATS_ZH: AdminDict["articleStats"] = {
  title: "发布记录与统计",
  intro: "定时发布检查、已发布文章表现（浏览/点击按日统计）与失效提醒。浏览计数由前台详情页自动累加；管理员可手动补录单日统计。",
  loadFailed: "加载失败",
  statSaved: "统计已写入。",
  publishDueDone: (published: number, skipped: Array<{ slug: string; reason: string }>) =>
    `定时发布检查完成：发布 ${published} 篇，跳过 ${skipped.length} 篇${skipped.length > 0 ? `（${skipped.map((s) => `${s.slug}：${s.reason}`).join("；")}）` : ""}。`,
  dueSection: "定时发布",
  duePrefix: "当前到期未发布的排期：",
  dueUnit: " 篇",
  dueSlugs: (slugs: string[]) => (slugs.length > 0 ? `（${slugs.join("、")}）` : "。"),
  dueNote: "定时发布目前是手动触发接口（本地验证逻辑）；生产 cron 接入见 docs/CMS_GAP_ASSESSMENT.md §4。",
  publishDueBtn: "检查并发布到期排期",
  categoryShare: "分类占比",
  categoryShareSource: "来源：cms_articles · 按分类统计篇数",
  viewsClicks: "浏览 / 点击总览",
  viewsClicksSource: (totalViews: number) => `来源：cms_articles · 累计浏览 ${totalViews} 次 · 选中单篇文章后下方显示按日趋势`,
  performanceTitle: (count: number, totalViews: number) => `文章表现（共 ${count} 篇，累计浏览 ${totalViews} 次）`,
  performanceTitleEmpty: "文章表现",
  performanceDesc: "已过失效日或超 90 天未核验的已发布文章标红提醒复核。",
  colCategory: "分类",
  colStatus: "状态",
  colPublish: "发布",
  colViews: "浏览",
  colClicks: "点击",
  colReminder: "提醒",
  colActions: "操作",
  scheduled: (date: string) => `排期 ${date}`,
  expired: "已过失效日",
  stale: "超 90 天未核验",
  viewStats: "查看统计",
  dailyStatsTitle: (slug: string) => `单日统计：${slug}`,
  chartViews: "浏览",
  chartClicks: "点击",
  dailySource: "来源：cms_article_stats · 按日浏览/点击（管理员可手动补录单日统计）",
  colDate: "日期",
  colNote: "备注",
  dateLabel: "日期（留空=今天）",
  viewsLabel: "浏览",
  clicksLabel: "点击",
  noteLabel: "备注",
  notePlaceholder: "如：来源备注",
  saveStatBtn: "写入当日统计",
  otherCategory: "其他",
  centerLabel: "文章",
};

/* ===== sites section (wave ⑤ 第 2 批 I 组) — ZH constant ===== */
const SITES_ZH: AdminDict["sites"] = {
  title: "趣站资讯",
  intro: "管理趣站分类、内容、投稿审核与评论举报。投稿必须经后台审核通过后才展示；资讯不编造新闻。文章管理已移至“文章 CMS”。",
  tabFun: "趣分享",
  tabReports: "举报处理",
  searchLabel: "搜索（标题 / slug）",
  searchPlaceholder: "搜索趣站标题或 slug…",
  statusFilter: "审核状态",
  allStatuses: "全部",
  onlyDeleted: "仅看已删除",
  addFunSite: "+ 新增趣站",
  addDisabledTitle: "趣分享前台入口已下线，新增的趣站不会在前台展示；本页仅作历史数据管理",
  editFunSite: "编辑趣站",
  newFunSite: "新增趣站",
  fieldTitle: "标题",
  fieldUrl: "链接",
  urlError: "须为 http(s) 开头的完整 URL。",
  urlHint: "提交前会做重复网址与恶意链接检测。",
  fieldCategory: "分类",
  categoryHint: "从已有趣站分类中选择，避免填错分类名产生孤儿分组；无独立分类维护表，选项取自已加载的趣站数据（新分类须先由已有趣站带出）。",
  fieldCoverColor: "封面色",
  coverColorHint: "填 #RRGGBB，或用右侧取色器选择。",
  coverColorAria: "封面色取色器",
  fieldSort: "排序",
  fieldSummary: "简介",
  featured: "精选",
  save: "保存",
  cancel: "取消",
  reviewNoteLabel: "审核意见（驳回 / 要求修改时必填，写在点审核按钮前）",
  reviewNotePlaceholder: "审核意见…",
  listTitle: (total: number) => `趣站内容（共 ${total} 条）`,
  listTitleEmpty: "趣站内容",
  listDesc: "浏览 / 点赞为真实统计；接入真实统计前前台不展示 0 值。",
  sunsetNotice: "注意：趣分享前台入口已下线（/sites 路由已删除，提交接口返回 410），本页仅作历史数据管理；新增的趣站不会在前台展示。产品去留由用户定夺。",
  colTitle: "标题",
  colCategory: "分类",
  colStatus: "审核状态",
  colViews: "浏览",
  colLikes: "点赞",
  colSource: "来源",
  colActions: "操作",
  restore: "恢复",
  edit: "编辑",
  delete: "删除",
  emptyFunTitle: "暂无趣站",
  emptyFunDesc: "当前筛选条件下没有趣站记录。",
  reportListTitle: (total: number) => `举报列表（共 ${total} 条）`,
  reportListTitleEmpty: "举报列表",
  reportListDesc: "举报处理：处理中 / 已解决 / 驳回举报。",
  colSite: "趣站",
  colReason: "举报原因",
  colReporter: "举报人",
  colTime: "时间",
  emptyReportTitle: "暂无举报",
  emptyReportDesc: "还没有收到举报。",
  confirmReview: "确认审核",
  confirmReport: "确认处理",
  confirmDelete: "确认删除",
  loadFailed: "加载失败",
  updated: "趣站已更新。",
  created: "趣站已新增（默认待审核，审核通过后才公开）。",
  reviewNoteRequired: "驳回或要求修改时须填写审核意见",
  deleted: "趣站已删除（软删除，可恢复）。",
  restored: "趣站已恢复。",
  reportUpdated: "举报处理状态已更新。",
  approveDesc: "通过后该趣站状态变为已通过（仅历史数据管理；趣分享前台入口已下线，不会在前台展示）。",
  deleteDesc: "将软删除，可恢复。",
  statusLabels: { pending: "待审核", approved: "已通过", rejected: "已驳回", changes_requested: "要求修改" },
  reviewActionLabels: { approve: "通过", changes_requested: "要求修改", reject: "驳回" },
  reportStatusLabels: { reviewing: "处理中", resolved: "已解决", dismissed: "驳回举报" },
  confirmReviewTitle: (actionLabel: string, title: string) => `确认${actionLabel}趣站「${title}」？`,
  reviewNoteDesc: (note: string) => `审核意见：${note}`,
  reviewSubmitted: (actionLabel: string) => `审核已提交（${actionLabel}）。`,
  confirmReportTitle: (statusLabel: string) => `确认将举报处理为「${statusLabel}」？`,
  reportDesc: (site: string, reason: string) => `趣站「${site}」：${reason}`,
  confirmDeleteTitle: (title: string) => `删除趣站「${title}」？`,
};

/* ===== affiliate section (wave ⑤-J) — ZH constant ===== */
const AFFILIATE_ZH: AdminDict["affiliate"] = {
  title: "Affiliate",
  intro: "推广事件只读列表：点击经 /api/affiliate/click 跳转并生成 click_id；转化仅合作方回传时记录，点击量 ≠ 转化，绝不伪造佣金收入。",
  loadFailed: "加载失败",
  all: "全部",
  filterEventType: "事件类型",
  filterStatus: "状态",
  eventTypeLabels: { click: "点击", register: "注册", conversion: "转化" },
  statusLabels: { pending: "待确认", confirmed: "已确认", settled: "已结算", rejected: "已拒绝" },
  actionLabels: { confirmed: "确认", settled: "结算", rejected: "拒绝" },
  markedDone: (clickId: string, platform: string, eventType: string, action: string) =>
    `${clickId}（${platform} ${eventType}）已标记为「${action}」，原因已记入审计日志。`,
  pendingTitle: (action: string, clickId: string) => `${action}事件：${clickId}`,
  pendingMeta: (platform: string, eventType: string, amount: string, currency: string, status: string) =>
    `${platform} · ${eventType}${amount ? ` · ${amount} ${currency}` : ""} · 当前状态 ${status}`,
  reasonLabel: "原因（必填，至少 2 个字符，将记入审计日志）",
  reasonPlaceholder: "如：合作方报表确认已到账",
  cancel: "取消",
  byPlatformTitle: "分平台统计（真实事件聚合）",
  byStatusTitle: "结算汇总（按事件状态）",
  byStatusDesc: "服务端全量聚合（与当前类型筛选同口径，不限分页）；只有合作方真实回传的转化才产生佣金；pending 为待确认，confirmed 为已确认待结算，settled 为已结算。",
  eventsTitle: (total: number) => `事件记录（共 ${total} 条）`,
  eventsTitleLoading: "事件记录",
  funnelTitle: "转化漏斗",
  funnelDesc: "来源：affiliate_events 真实事件 · 点击 → 注册 → 转化；转化仅合作方回传时记录",
  donutTitle: "结算状态分布",
  donutDesc: "来源：affiliate_events 按状态汇总 · 金额只在下方结算汇总表里出现",
  donutCenter: "事件",
  byPlatformHeaders: ["平台", "事件类型", "数量"],
  byStatusHeaders: ["状态", "事件数", "金额合计"],
  eventHeaders: ["时间", "平台", "类型", "Click ID", "来源", "金额", "状态", "操作"],
  emptyAffiliateTitle: "暂无 Affiliate 事件",
  emptyAffiliateDesc: "当前筛选下没有 Affiliate 事件记录。",
  emptyEventsTitle: "暂无事件记录",
  emptyEventsDesc: "当前筛选下没有事件记录。",
  terminal: "终态",
  exportCsv: "导出当前页 CSV",
  footnote: "人工调整佣金/结算必须记录原因与审计人；链接有效性检查、停用、替换见平台管理的 Affiliate 链接。",
  warnTitle: "转化仅合作方回传时记录",
  warnBody: "点击量 ≠ 转化。真实注册 / 充值 / 佣金只有在合作方回传或提供报表时才记入；未回传前转化一律显示为“—”，绝不伪造佣金收入。推广链接在“平台管理”中按平台编辑。",
};

const REVIEWS_ZH: AdminDict["reviews"] = {
  title: "评价审核",
  intro: "用户提交的平台评价先审后发：只有审核通过的评价才在前台展示、计入综合评分。驳回须填原因；管理员回复以官方身份展示；举报成立可下架评价。",
  tabReviews: "评价列表",
  tabReports: "举报处理",
  filterStatus: "状态",
  all: "全部",
  platformSlugLabel: "平台 slug（留空全部）",
  platformSlugPlaceholder: "如 binance",
  searchPlaceholder: "搜索评价内容或作者…",
  counts: (pending: number, approved: number, rejected: number, openReports: number) =>
    `待审核 ${pending} 条 · 已通过 ${approved} 条 · 已驳回 ${rejected} 条 · 未处理举报 ${openReports} 条`,
  reviewsTitle: (total: number) => `评价（共 ${total} 条）`,
  reviewsTitleLoading: "评价列表",
  reviewsDesc: "通过的评价前台展示并计入该平台综合评分；驳回的评价不展示、不计分。",
  colPlatform: "平台",
  colRating: "评分",
  colBody: "内容",
  colAuthor: "作者",
  colStatus: "状态",
  colRepliesReports: "回复/举报",
  colTime: "时间",
  colActions: "操作",
  ratingText: (rating: number) => `${rating}分`,
  repliesText: (count: number) => `回复 ${count} 条`,
  openReportsText: (count: number) => `· ${count} 条未处理举报`,
  approveBtn: "通过",
  rejectBtn: "驳回",
  takeDownBtn: "下架（驳回）",
  restoreBtn: "恢复通过",
  replyBtn: "官方回复",
  cancelReplyBtn: "取消回复",
  editReplyBtn: "编辑回复",
  deleteReplyBtn: "删除回复",
  emptyReviewsTitle: "暂无评价",
  emptyReviewsDesc: "当前筛选下没有评价；用户提交后先进入待审核。",
  emptyReportsTitle: "暂无举报",
  emptyReportsDesc: "当前筛选下没有评价举报记录。",
  replyTitle: "官方回复（以 JB8.ai 官方身份展示）",
  replyLabel: "回复内容",
  replyPlaceholder: "感谢你的评价……",
  publishReplyBtn: "发布回复",
  cancelBtn: "取消",
  editReplyTitle: "编辑官方回复（修改该评价最新一条官方回复）",
  editReplyNote: "列表不返回回复原文，请重新输入完整修改后的内容；保存后前台即刻展示。",
  editReplyPlaceholder: "输入修改后的完整回复内容……",
  saveEditBtn: "保存修改",
  deleteReplyTitle: "删除该评价的官方回复？",
  deleteReplyDesc: "将删除最新一条官方回复，删除后不可恢复；如该评价有多条回复，其余回复保留。",
  confirmDeleteBtn: "确认删除",
  rejectReasonPrompt: (body: string) => `驳回评价的原因（必填，将记入审计）：\n「${body.slice(0, 60)}」`,
  approvedMsg: "评价已通过，前台即刻展示并计入评分。",
  rejectedMsg: "评价已驳回。",
  replyPublishedMsg: "官方回复已发布，随评价在前台展示。",
  replyEditedMsg: "官方回复已修改，前台即刻展示。",
  replyDeletedMsg: "官方回复已删除（最新一条），前台不再展示。",
  loadFailed: "加载失败",
  statusLabels: { pending: "待审核", approved: "已通过", rejected: "已驳回" },
  reportStatusLabels: { open: "未处理", reviewing: "处理中", resolved: "已处理", dismissed: "已驳回" },
  reportsTitle: (total: number) => `评价举报（共 ${total} 条）`,
  reportsTitleLoading: "举报列表",
  reportsDesc: "举报本身不下架评价、不改评分；处理成立时可选择同时下架评价。",
  colReportedReview: "被举报评价",
  colReportReason: "举报原因",
  colReporter: "举报人",
  colReportStatus: "状态",
  reviewDeleted: "（评价已删除）",
  reviewStatusText: (statusLabel: string) => `评价${statusLabel}`,
  resolveConfirm: "举报成立并下架该评价吗？评价将改为已驳回，不再展示、不计入评分。",
  resolveHideBtn: "成立并下架评价",
  resolveKeepBtn: "成立（保留评价）",
  dismissReportBtn: "驳回举报",
  reportHandled: "已处理",
  reportDismissedMsg: "举报已驳回。",
  reportResolvedHideMsg: "举报成立，评价已下架。",
  reportResolvedKeepMsg: "举报成立（评价保留）。",
};

const ARTICLES_ZH: AdminDict["articles"] = {
  title: "文章 CMS",
  intro: "全站唯一文章库（含并入的旧站内公告与法律页）：草稿 → 审核 → 定时发布 → 发布 → 撤回。删除为软删除，可在“仅看已删除”中恢复。",
  newArticle: "新建文章",
  topics: "选题库",
  keywords: "关键词库",
  stats: "发布记录与统计",
  checkPublishDue: "检查并发布到期排期",
  filterCategory: "分类",
  allCategories: "全部分类",
  filterStatus: "状态",
  allStatuses: "全部状态",
  filterLanguage: "语言（有该语言翻译行）",
  allLanguages: "全部语言",
  filterAuthor: "作者",
  authorPlaceholder: "作者名",
  searchLabel: "搜索 slug / 作者",
  searchPlaceholder: "slug 或作者",
  deleteStatus: "删除状态",
  onlyActive: "仅看在用",
  onlyDeleted: "仅看已删除",
  legalNoteA: "法律页数据驱动（F2 N13）：新建分类为",
  legalNoteB: "的文章并发布翻译，即新增法律页（前台",
  legalNoteC: "，页脚自动收录），无需改代码；内置 7 页（about / terms / privacy / risk / cookies / affiliate-disclosure / disclaimer）的已发布译文会覆盖内置九语言全文，未发布语言继续显示内置全文。",
  listTitle: (total: number) => `文章（共 ${total} 篇）`,
  listTitleLoading: "文章",
  listDesc: "状态流转：草稿 → 待审 → 已排期/已发布 → 已撤回；退回后回草稿重走。",
  colCategory: "分类",
  colStatus: "状态",
  colAuthor: "作者",
  colSchedule: "排期 / 发布",
  colViews: "浏览",
  colActions: "操作",
  publishedOn: (date: string) => `发布 ${date}`,
  scheduledOn: (date: string) => `排期 ${date}`,
  edit: "编辑",
  review: "审核",
  submitReview: "提交审核",
  viewFrontend: "前台 ↗",
  expiredReview: "已过期待复核",
  restore: "恢复",
  del: "删除",
  loadFailed: "加载失败",
  submitted: "已提交审核。",
  publishDueDone: (published: number, skipped: number) => `定时发布检查完成：发布 ${published} 篇，跳过 ${skipped} 篇。`,
  confirmDelete: (slug: string) => `确定删除文章「${slug}」吗？删除后可在“仅看已删除”中恢复。`,
  deleted: (slug: string) => `已删除文章「${slug}」。`,
  restored: (slug: string) => `已恢复文章「${slug}」。`,
  migrationHint: "若提示表不存在，说明迁移 database/cms/migration-001-articles.sql 尚未应用到当前库（见 docs/CMS_GAP_ASSESSMENT.md §4）。",
  statusLabels: {
    draft: "草稿",
    in_review: "待审",
    scheduled: "已排期",
    published: "已发布",
    withdrawn: "已撤回",
    rejected: "已退回",
  },
};

/* ===== articleCategories / articleTopics / articleStats sections (wave ⑤-C) — EN constants ===== */
const ARTICLE_CATEGORIES_EN: AdminDict["articleCategories"] = {
  title: "Article categories",
  intro: "News channels: names in ten languages, sort order, enable/disable, public/non-public. The /articles category chips, article badges and homepage featured badges read this table only; changes take effect immediately with no code change. Changes are audit-logged.",
  loadFailed: "Failed to load",
  enRequired: "English name (en) is required — it is the frontend fallback language.",
  slugInvalid: "Slug must be lowercase letters, numbers or hyphens (e.g. crypto-casino).",
  unsavedClose: "The channel form has unsaved changes. Close and discard them?",
  addChannel: "+ Add channel",
  newChannel: "New channel",
  editTitle: (slug: string) => `Edit channel: ${slug}`,
  formDesc: "English name (en) is required — it is the frontend fallback language. Other languages left empty fall back to the English name, marked “translation pending”. The slug cannot be changed after creation (article category and URL params both use it). Disabled channels (is_active=0) are hidden from the frontend; non-public channels (is_public=0) are visible only in admin (e.g. the legal page).",
  close: "Close",
  slugLabel: "Slug (lowercase letters, numbers, hyphens)",
  slugPlaceholder: "e.g. crypto-casino",
  sortLabel: "Sort order (smaller numbers first)",
  sortPlaceholder: "e.g. 15",
  enPlaceholder: "Required",
  otherPlaceholder: "Leave empty = frontend shows English",
  enableLabel: "Enabled (a disabled channel is hidden from the frontend)",
  publicLabel: "Public (non-public channels are only visible in admin)",
  save: "Save",
  cancel: "Cancel",
  listTitle: "All channels",
  listDesc: "Usage is the number of articles in the channel. A channel with articles cannot be deleted — move its articles to another channel first.",
  emptyTitle: "No channels yet",
  emptyDesc: "No channels yet. Click Add channel at the top right.",
  colChannel: "Channel",
  colZhName: "Chinese name",
  colEnName: "English name",
  colSort: "Sort",
  colEnabled: "Enabled",
  colPublic: "Public",
  colUsage: "Usage",
  colActions: "Actions",
  enabled: "Enabled",
  disabled: "Disabled",
  publicOn: "Public",
  publicOff: "Not public",
  usedArticles: (count: number) => `${count} articles`,
  unused: "Unused",
  edit: "Edit",
  del: "Delete",
  confirmTitle: (slug: string) => `Delete channel “${slug}”?`,
  confirmDesc: "This cannot be undone. All language names of this channel will be deleted.",
  confirmLabel: "Delete",
  saved: (slug: string) => `Channel “${slug}” saved (change audit-logged; frontend category chips and badges update immediately).`,
  deleted: (slug: string) => `Channel “${slug}” deleted (audit-logged).`,
};

const ARTICLE_TOPICS_EN: AdminDict["articleTopics"] = {
  title: "Topic library",
  intro: "AI content topics: idea → research → drafting → review → published. Topics are managed separately from article creation; once a draft is ready, create it on the articles page and link a category.",
  loadFailed: "Failed to load",
  created: "Topic created.",
  updated: "Topic updated.",
  statusUpdated: "Topic status updated.",
  deleted: "Topic deleted.",
  confirmDelete: (title: string) => `Delete topic “${title}”?`,
  newTitle: "New topic",
  titleLabel: "Title",
  targetPlatformLabel: "Target platform",
  targetPlatformPlaceholder: "e.g. bc-game",
  keywordsLabel: "Keywords (comma-separated)",
  assigneeLabel: "Assignee",
  dueLabel: "Due date",
  angleLabel: "Angle",
  intentLabel: "Search intent",
  sourcesLabel: "Sources (one URL per line)",
  createBtn: "Create topic",
  editTitle: (title: string) => `Edit topic: ${title}`,
  categoryLabel: "Category",
  saveEdit: "Save changes",
  cancel: "Cancel",
  statusFilter: "Filter by status",
  allStatuses: "All statuses",
  listTitle: (total: number) => `Topics (${total})`,
  listTitleEmpty: "Topics",
  colTitle: "Title",
  colTargetPlatform: "Target platform",
  colStatus: "Status",
  colAssignee: "Assignee",
  colDue: "Due",
  colActions: "Actions",
  edit: "Edit",
  changeStatus: "Change status",
  del: "Delete",
  statusLabels: {
    idea: "Idea",
    researching: "Researching",
    drafting: "Drafting",
    review: "In review",
    published: "Published",
    dropped: "Dropped",
  },
};

const ARTICLE_STATS_EN: AdminDict["articleStats"] = {
  title: "Publishing log & stats",
  intro: "Scheduled-publish checks, published-article performance (daily views/clicks) and expiry reminders. View counts accumulate automatically from the frontend detail page; admins can manually add a day's stats.",
  loadFailed: "Failed to load",
  statSaved: "Stats saved.",
  publishDueDone: (published: number, skipped: Array<{ slug: string; reason: string }>) =>
    `Scheduled publish check done: published ${published}, skipped ${skipped.length}${skipped.length > 0 ? ` (${skipped.map((s) => `${s.slug}: ${s.reason}`).join("; ")})` : ""}.`,
  dueSection: "Scheduled publishing",
  duePrefix: "Scheduled items currently due: ",
  dueUnit: " items",
  dueSlugs: (slugs: string[]) => (slugs.length > 0 ? ` (${slugs.join(", ")})` : "."),
  dueNote: "Scheduled publishing is currently a manually triggered endpoint (local verification logic); production cron wiring: see docs/CMS_GAP_ASSESSMENT.md §4.",
  publishDueBtn: "Check & publish due items",
  categoryShare: "Share by category",
  categoryShareSource: "Source: cms_articles · articles per category",
  viewsClicks: "Views / clicks overview",
  viewsClicksSource: (totalViews: number) => `Source: cms_articles · ${totalViews} total views · select an article to see its daily trend below`,
  performanceTitle: (count: number, totalViews: number) => `Article performance (${count} articles, ${totalViews} total views)`,
  performanceTitleEmpty: "Article performance",
  performanceDesc: "Published articles past their expiry date or unverified for 90+ days are flagged in red for review.",
  colCategory: "Category",
  colStatus: "Status",
  colPublish: "Published",
  colViews: "Views",
  colClicks: "Clicks",
  colReminder: "Reminder",
  colActions: "Actions",
  scheduled: (date: string) => `Scheduled ${date}`,
  expired: "Expired",
  stale: "Unverified 90+ days",
  viewStats: "View stats",
  dailyStatsTitle: (slug: string) => `Daily stats: ${slug}`,
  chartViews: "Views",
  chartClicks: "Clicks",
  dailySource: "Source: cms_article_stats · daily views/clicks (admins can manually add a day's stats)",
  colDate: "Date",
  colNote: "Note",
  dateLabel: "Date (leave empty = today)",
  viewsLabel: "Views",
  clicksLabel: "Clicks",
  noteLabel: "Note",
  notePlaceholder: "e.g. source note",
  saveStatBtn: "Save today's stats",
  otherCategory: "Other",
  centerLabel: "Articles",
};

/* ===== sites section (wave ⑤ 第 2 批 I 组) — EN constant ===== */
const SITES_EN: AdminDict["sites"] = {
  title: "Fun Sites",
  intro: "Manage fun site categories, content, submission review, and comment reports. Submissions only appear after admin approval; news is never fabricated. Article management has moved to the Article CMS.",
  tabFun: "Fun Shares",
  tabReports: "Reports",
  searchLabel: "Search (title / slug)",
  searchPlaceholder: "Search fun site titles or slugs…",
  statusFilter: "Review status",
  allStatuses: "All",
  onlyDeleted: "Deleted only",
  addFunSite: "+ Add fun site",
  addDisabledTitle: "The Fun Shares frontend entry is retired; new fun sites won't be shown publicly. This page is for historical data management only.",
  editFunSite: "Edit fun site",
  newFunSite: "New fun site",
  fieldTitle: "Title",
  fieldUrl: "Link",
  urlError: "Must be a full URL starting with http(s).",
  urlHint: "Duplicate URLs and malicious links are checked before submission.",
  fieldCategory: "Category",
  categoryHint: "Pick from existing fun site categories to avoid orphan groups from typos. There is no standalone category table; options come from the loaded fun sites (a new category must first appear on an existing fun site).",
  fieldCoverColor: "Cover color",
  coverColorHint: "Enter #RRGGBB, or pick with the color picker on the right.",
  coverColorAria: "Cover color picker",
  fieldSort: "Sort order",
  fieldSummary: "Summary",
  featured: "Featured",
  save: "Save",
  cancel: "Cancel",
  reviewNoteLabel: "Review note (required when rejecting or requesting changes; write it before clicking a review action)",
  reviewNotePlaceholder: "Review note…",
  listTitle: (total: number) => `Fun sites (${total} total)`,
  listTitleEmpty: "Fun sites",
  listDesc: "Views / likes are real stats; the frontend hides 0 values until real stats are connected.",
  sunsetNotice: "Note: the Fun Shares frontend entry is retired (the /sites route is removed and the submission endpoint returns 410). This page is for historical data management only; new fun sites won't be shown publicly. Whether to keep the product is the user's call.",
  colTitle: "Title",
  colCategory: "Category",
  colStatus: "Review status",
  colViews: "Views",
  colLikes: "Likes",
  colSource: "Source",
  colActions: "Actions",
  restore: "Restore",
  edit: "Edit",
  delete: "Delete",
  emptyFunTitle: "No fun sites yet",
  emptyFunDesc: "No fun site records match the current filters.",
  reportListTitle: (total: number) => `Reports (${total} total)`,
  reportListTitleEmpty: "Reports",
  reportListDesc: "Report handling: In progress / Resolved / Report dismissed.",
  colSite: "Fun site",
  colReason: "Report reason",
  colReporter: "Reporter",
  colTime: "Time",
  emptyReportTitle: "No reports yet",
  emptyReportDesc: "No reports received yet.",
  confirmReview: "Confirm review",
  confirmReport: "Confirm handling",
  confirmDelete: "Confirm deletion",
  loadFailed: "Failed to load",
  updated: "Fun site updated.",
  created: "Fun site added (pending review by default; shown publicly only after approval).",
  reviewNoteRequired: "A review note is required when rejecting or requesting changes.",
  deleted: "Fun site deleted (soft delete; can be restored).",
  restored: "Fun site restored.",
  reportUpdated: "Report status updated.",
  approveDesc: "After approval, the fun site's status becomes Approved (historical data management only; the Fun Shares frontend entry is retired and it won't be shown publicly).",
  deleteDesc: "This is a soft delete; it can be restored.",
  statusLabels: { pending: "Pending review", approved: "Approved", rejected: "Rejected", changes_requested: "Changes requested" },
  reviewActionLabels: { approve: "Approve", changes_requested: "Request changes", reject: "Reject" },
  reportStatusLabels: { reviewing: "In progress", resolved: "Resolved", dismissed: "Dismiss report" },
  confirmReviewTitle: (actionLabel: string, title: string) => `Confirm ${actionLabel} fun site “${title}”?`,
  reviewNoteDesc: (note: string) => `Review note: ${note}`,
  reviewSubmitted: (actionLabel: string) => `Review submitted (${actionLabel}).`,
  confirmReportTitle: (statusLabel: string) => `Confirm handling this report as “${statusLabel}”?`,
  reportDesc: (site: string, reason: string) => `Fun site “${site}”: ${reason}`,
  confirmDeleteTitle: (title: string) => `Delete fun site “${title}”?`,
};

/* ===== affiliate section (wave ⑤-J) — EN constant ===== */
const AFFILIATE_EN: AdminDict["affiliate"] = {
  title: "Affiliate",
  intro: "Read-only affiliate event list: clicks go through /api/affiliate/click and generate a click_id; conversions are only recorded when a partner reports them back — clicks ≠ conversions, and commission revenue is never fabricated.",
  loadFailed: "Failed to load",
  all: "All",
  filterEventType: "Event type",
  filterStatus: "Status",
  eventTypeLabels: { click: "Click", register: "Registration", conversion: "Conversion" },
  statusLabels: { pending: "Pending confirmation", confirmed: "Confirmed", settled: "Settled", rejected: "Rejected" },
  actionLabels: { confirmed: "Confirm", settled: "Settle", rejected: "Reject" },
  markedDone: (clickId: string, platform: string, eventType: string, action: string) =>
    `${clickId} (${platform} ${eventType}) marked as “${action}”; the reason has been recorded in the audit log.`,
  pendingTitle: (action: string, clickId: string) => `${action} event: ${clickId}`,
  pendingMeta: (platform: string, eventType: string, amount: string, currency: string, status: string) =>
    `${platform} · ${eventType}${amount ? ` · ${amount} ${currency}` : ""} · Current status: ${status}`,
  reasonLabel: "Reason (required, at least 2 characters; recorded in the audit log)",
  reasonPlaceholder: "e.g. partner report confirms payment received",
  cancel: "Cancel",
  byPlatformTitle: "Stats by platform (real event aggregation)",
  byStatusTitle: "Settlement summary (by event status)",
  byStatusDesc: "Server-side full aggregation (same scope as the current type filter, not limited to the page); only conversions actually reported back by partners generate commission; pending = awaiting confirmation, confirmed = confirmed and awaiting settlement, settled = settled.",
  eventsTitle: (total: number) => `Event records (${total} total)`,
  eventsTitleLoading: "Event records",
  funnelTitle: "Conversion funnel",
  funnelDesc: "Source: affiliate_events real events · Click → Registration → Conversion; conversions are only recorded when a partner reports them back",
  donutTitle: "Settlement status distribution",
  donutDesc: "Source: affiliate_events aggregated by status · amounts appear only in the settlement summary table below",
  donutCenter: "Events",
  byPlatformHeaders: ["Platform", "Event type", "Count"],
  byStatusHeaders: ["Status", "Events", "Total amount"],
  eventHeaders: ["Time", "Platform", "Type", "Click ID", "Source", "Amount", "Status", "Actions"],
  emptyAffiliateTitle: "No affiliate events yet",
  emptyAffiliateDesc: "No affiliate event records match the current filters.",
  emptyEventsTitle: "No event records yet",
  emptyEventsDesc: "No event records match the current filters.",
  terminal: "Final state",
  exportCsv: "Export current page as CSV",
  footnote: "Any manual commission/settlement adjustment must record a reason and the auditor; link validity checks, disabling and replacement are managed under Affiliate links in Platform management.",
  warnTitle: "Conversions are only recorded when a partner reports them back",
  warnBody: "Clicks ≠ conversions. Real registrations, deposits and commission are only recorded when a partner reports them back or provides a report; before that, conversions always show as “—” — commission revenue is never fabricated. Affiliate links are edited per platform in Platform management.",
};

const REVIEWS_EN: AdminDict["reviews"] = {
  title: "Review moderation",
  intro: "User-submitted platform reviews are published only after approval: only approved reviews show on the site and count toward the composite score. Rejections require a reason; admin replies are shown as official; upheld reports can take a review down.",
  tabReviews: "Review list",
  tabReports: "Report handling",
  filterStatus: "Status",
  all: "All",
  platformSlugLabel: "Platform slug (blank = all)",
  platformSlugPlaceholder: "e.g. binance",
  searchPlaceholder: "Search review content or author…",
  counts: (pending: number, approved: number, rejected: number, openReports: number) =>
    `${pending} pending · ${approved} approved · ${rejected} rejected · ${openReports} open reports`,
  reviewsTitle: (total: number) => `Reviews (${total} total)`,
  reviewsTitleLoading: "Review list",
  reviewsDesc: "Approved reviews show on the site and count toward the platform's composite score; rejected reviews are hidden and unscored.",
  colPlatform: "Platform",
  colRating: "Rating",
  colBody: "Content",
  colAuthor: "Author",
  colStatus: "Status",
  colRepliesReports: "Replies / Reports",
  colTime: "Time",
  colActions: "Actions",
  ratingText: (rating: number) => `${rating} pts`,
  repliesText: (count: number) => `${count} replies`,
  openReportsText: (count: number) => `· ${count} open reports`,
  approveBtn: "Approve",
  rejectBtn: "Reject",
  takeDownBtn: "Take down (reject)",
  restoreBtn: "Restore & approve",
  replyBtn: "Official reply",
  cancelReplyBtn: "Cancel reply",
  editReplyBtn: "Edit reply",
  deleteReplyBtn: "Delete reply",
  emptyReviewsTitle: "No reviews yet",
  emptyReviewsDesc: "No reviews match the current filters; user submissions enter pending review first.",
  emptyReportsTitle: "No reports yet",
  emptyReportsDesc: "No review reports match the current filters.",
  replyTitle: "Official reply (shown as JB8.ai official)",
  replyLabel: "Reply content",
  replyPlaceholder: "Thanks for your review…",
  publishReplyBtn: "Publish reply",
  cancelBtn: "Cancel",
  editReplyTitle: "Edit official reply (edits the latest official reply on this review)",
  editReplyNote: "The list does not return the reply text, so please re-enter the full updated content; it shows on the site immediately after saving.",
  editReplyPlaceholder: "Enter the full updated reply…",
  saveEditBtn: "Save changes",
  deleteReplyTitle: "Delete the official reply on this review?",
  deleteReplyDesc: "This deletes the latest official reply and cannot be undone; if the review has more replies, the rest are kept.",
  confirmDeleteBtn: "Confirm delete",
  rejectReasonPrompt: (body: string) => `Reason for rejecting this review (required, audit-logged):\n"${body.slice(0, 60)}"`,
  approvedMsg: "Review approved — now shown on the site and counted in the score.",
  rejectedMsg: "Review rejected.",
  replyPublishedMsg: "Official reply published — shown with the review on the site.",
  replyEditedMsg: "Official reply updated — now shown on the site.",
  replyDeletedMsg: "Official reply deleted (latest one) — no longer shown on the site.",
  loadFailed: "Failed to load",
  statusLabels: { pending: "Pending", approved: "Approved", rejected: "Rejected" },
  reportStatusLabels: { open: "Open", reviewing: "In review", resolved: "Resolved", dismissed: "Dismissed" },
  reportsTitle: (total: number) => `Review reports (${total} total)`,
  reportsTitleLoading: "Report list",
  reportsDesc: "A report alone never takes a review down or changes its score; when a report is upheld you can choose to take the review down as well.",
  colReportedReview: "Reported review",
  colReportReason: "Report reason",
  colReporter: "Reporter",
  colReportStatus: "Status",
  reviewDeleted: "(review deleted)",
  reviewStatusText: (statusLabel: string) => `Review: ${statusLabel}`,
  resolveConfirm: "Uphold this report and take the review down? The review will become rejected — no longer shown, no longer scored.",
  resolveHideBtn: "Uphold & take down review",
  resolveKeepBtn: "Uphold (keep review)",
  dismissReportBtn: "Dismiss report",
  reportHandled: "Handled",
  reportDismissedMsg: "Report dismissed.",
  reportResolvedHideMsg: "Report upheld — review taken down.",
  reportResolvedKeepMsg: "Report upheld (review kept).",
};

const ARTICLES_EN: AdminDict["articles"] = {
  title: "Articles CMS",
  intro: "The single article library for the whole site (including merged legacy announcements and legal pages): Draft → Review → Scheduled publish → Published → Withdrawn. Deletion is soft-delete; restore under “Deleted only”.",
  newArticle: "New article",
  topics: "Topic bank",
  keywords: "Keyword library",
  stats: "Publish log & stats",
  checkPublishDue: "Check & publish due scheduled items",
  filterCategory: "Category",
  allCategories: "All categories",
  filterStatus: "Status",
  allStatuses: "All statuses",
  filterLanguage: "Language (has a translation row)",
  allLanguages: "All languages",
  filterAuthor: "Author",
  authorPlaceholder: "Author name",
  searchLabel: "Search slug / author",
  searchPlaceholder: "slug or author",
  deleteStatus: "Deletion status",
  onlyActive: "Active only",
  onlyDeleted: "Deleted only",
  legalNoteA: "Legal pages are data-driven (F2 N13): create an article in the",
  legalNoteB: "category and publish its translations to add a legal page (front end",
  legalNoteC: ", auto-listed in the footer) — no code changes needed. Published translations of the 7 built-in pages (about / terms / privacy / risk / cookies / affiliate-disclosure / disclaimer) override the built-in nine-language full text; unpublished languages keep showing the built-in full text.",
  listTitle: (total: number) => `Articles (${total})`,
  listTitleLoading: "Articles",
  listDesc: "Status flow: Draft → In review → Scheduled / Published → Withdrawn; a rejected article returns to draft and goes through the flow again.",
  colCategory: "Category",
  colStatus: "Status",
  colAuthor: "Author",
  colSchedule: "Scheduled / Published",
  colViews: "Views",
  colActions: "Actions",
  publishedOn: (date: string) => `Published ${date}`,
  scheduledOn: (date: string) => `Scheduled ${date}`,
  edit: "Edit",
  review: "Review",
  submitReview: "Submit for review",
  viewFrontend: "Front end ↗",
  expiredReview: "Expired — needs review",
  restore: "Restore",
  del: "Delete",
  loadFailed: "Failed to load",
  submitted: "Submitted for review.",
  publishDueDone: (published: number, skipped: number) => `Scheduled publish check complete: published ${published}, skipped ${skipped}.`,
  confirmDelete: (slug: string) => `Delete article “${slug}”? You can restore it under “Deleted only”.`,
  deleted: (slug: string) => `Article “${slug}” deleted.`,
  restored: (slug: string) => `Article “${slug}” restored.`,
  migrationHint: "If it says a table does not exist, migration database/cms/migration-001-articles.sql has not been applied to the current database yet (see docs/CMS_GAP_ASSESSMENT.md §4).",
  statusLabels: {
    draft: "Draft",
    in_review: "In review",
    scheduled: "Scheduled",
    published: "Published",
    withdrawn: "Withdrawn",
    rejected: "Rejected",
  },
};

const SETTINGS_ZH: AdminDict["settings"] = {
  title: "系统设置",
  intro: "站点与环境配置（system_settings）。保存后即时生效并记审计日志；密钥只放服务端环境变量，绝不在此填写。",
  brandCardTitle: "品牌主题与语言 →",
  brandCardDesc: "Logo、动效、品牌主色、语言自适应在内容编辑页配置",
  auditCardTitle: "权限日志 →",
  auditCardDesc: "角色权限矩阵、管理员、操作审计",
  backupTitle: "备份与监控",
  backupDesc: "全库备份导出（F3 N14）：一键下载 D1 全库 SQL 或 JSON，恢复方法见 docs/BACKUP_RECOVERY.md。没有全自动定时备份——定时导出需另行接入 Cloudflare Cron Trigger + R2（未立项），不要把手动导出当成自动备份。恢复演练尚未执行，演练前不要把备份当作已验证。",
  exportSql: "导出全库备份 SQL ↓（仅超级管理员）",
  exportJson: "导出全库备份 JSON ↓（仅超级管理员）",
  exportSettingsJson: "导出系统设置 JSON ↓",
  backupsLoadFailed: (err: string) => `备份记录加载失败：${err}（请重试导出或检查接口）。`,
  noBackupsTitle: "暂无备份导出记录",
  noBackupsDesc: "应用 migration-029 后首次导出即产生记录。",
  backupRecordLine: (date: string, format: string, tables: number, rows: number, kb: string) =>
    `${date} · ${format} · ${tables} 表 / ${rows} 行 / ${kb} KB`,
  loadFailed: "加载失败",
  exportFailed: (status: number) => `导出失败（HTTP ${status}）`,
  mfaTitle: "账号安全（MFA 两步验证）",
  mfaDescSuperAdmin: "超级管理员必须启用 MFA：未绑定时登录后会被要求先来这里绑定；已绑定的超级管理员不可解绑。其他角色自愿启用，默认关闭。TOTP 密钥经服务端密钥 AES-GCM 加密后存库，恢复码只存哈希、明文只显示一次。",
  mfaDescOther: "自愿启用，默认关闭；未绑定的账号登录流程不变。TOTP 密钥经服务端密钥 AES-GCM 加密后存库，恢复码只存哈希、明文只显示一次。",
  mfaRequiredAlert: "当前账号为超级管理员，尚未启用 MFA，必须先绑定才能使用后台其他功能。请用 Authenticator App 扫码并输入 6 位验证码完成绑定。",
  mfaUnavailable: "MFA 状态暂不可读（可能尚未应用 migration-043）：请先应用迁移再绑定；未绑定前登录不受影响。",
  mfaStatusPrefix: "当前状态：",
  mfaEnabled: (at: string | null, remaining: number) =>
    at ? `已启用（${at}），剩余恢复码 ${remaining} 个` : `已启用，剩余恢复码 ${remaining} 个`,
  mfaDisabled: "未启用",
  mfaStartBtn: "开始绑定 MFA",
  mfaStartHint: "绑定后登录需密码 + Authenticator App 6 位验证码；请先确认服务端已配置 MFA_ENCRYPTION_KEY，否则会返回 503 配置缺失提示。",
  mfaStep1: "1. 用 Authenticator App（Google / Microsoft Authenticator 等）扫码",
  mfaQrAlt: "MFA 绑定二维码",
  mfaManualBefore: "无法扫码时手动添加：密钥 ",
  mfaManualAfter: (account: string) => `（账号 ${account}，发行方 JB8.ai）`,
  mfaStep2: "2. 输入 App 中的 6 位验证码完成绑定",
  mfaCodeLabel: "6 位验证码",
  mfaVerifyBtn: "验证并启用 MFA",
  cancel: "取消",
  mfaQrExpiry: "绑定二维码 10 分钟内有效；验证通过才算绑定成功。",
  recoveryTitle: "恢复码（只显示一次，请立即复制保存到安全位置；每个恢复码只能用一次）",
  copyRecoveryCodes: "复制全部恢复码",
  okRecoveryCopied: "恢复码已复制到剪贴板，请保存到安全位置后关闭本提示。",
  regenTitle: "重新生成恢复码（旧码立即作废）",
  regenCodeLabel: "当前 6 位验证码（确认身份）",
  regenBtn: "重新生成恢复码",
  disableTitleSuperAdmin: "解绑 MFA",
  disableNoteSuperAdmin: "超级管理员必须启用 MFA，不可解绑。如需解绑，须由另一名超级管理员在“用户与登录”页撤销该账号的 MFA。",
  disableTitle: "解绑 MFA（恢复仅密码登录）",
  disableCodeLabel: "当前 6 位验证码或恢复码",
  disableCodePlaceholder: "123456 或 XXXXX-XXXXX",
  disableBtn: "解绑 MFA",
  revokeSessionsBtn: "撤销自己账号的全部会话",
  revokeSessionsNote: "撤销后所有设备（含当前会话）须重新登录；超级管理员可在“用户与登录”页撤销任一账号的全部会话或 MFA。",
  confirmDisableMfa: "确定解绑 MFA 吗？解绑后该账号恢复仅密码登录。",
  confirmRevokeSessions: "确定撤销自己账号的全部登录会话吗？撤销后须重新登录（含当前会话）。",
  okMfaSetupStarted: "已生成绑定二维码：请用 Authenticator App 扫码，输入 6 位验证码完成绑定。",
  okMfaEnabled: "MFA 已启用：请立即保存下方的 10 个恢复码（只显示一次），丢失手机时凭恢复码登录。",
  okMfaRegen: "恢复码已重新生成，旧码全部作废：请立即保存下方的新恢复码（只显示一次）。",
  okMfaDisabled: "MFA 已解绑，账号恢复仅密码登录。",
  marketTitle: "市场行情（首页币价）",
  marketDesc: "首页币价币种清单与刷新间隔。币种 id 须为 CoinGecko id（如 bitcoin、the-open-network）；未知 id 的币种只会显示“暂无报价”，不会编造价格。清单留空时使用内置默认清单（默认 6 币：BTC / ETH / SOL / TRX / BNB / TON；展开 20 币，见 lib/market.ts）。保存后下一请求即生效。",
  marketDefaultLabel: "默认清单（首页默认显示，每行 id,symbol,name）",
  marketExpandedLabel: "展开清单（点“展开”后显示，每行 id,symbol,name）",
  marketExamplePrefix: "示例：",
  marketExampleDefaultSuffix: "…（留空使用默认清单）",
  marketExampleExpandedSuffix: "…（留空使用默认展开清单）",
  marketRefreshLabel: "刷新间隔（秒，10–300）",
  saveMarketBtn: "保存市场行情配置",
  dirtySuffix: "（有改动）",
  dirtyNote: "有未保存的改动（离开页面前会提醒）。",
  marketErrDefaultLines: (lines: number[]) => `默认清单第 ${lines.join("、")} 行格式错误（每行 id,symbol,name，如 bitcoin,BTC,Bitcoin）。`,
  marketErrExpandedLines: (lines: number[]) => `展开清单第 ${lines.join("、")} 行格式错误（每行 id,symbol,name，如 bitcoin,BTC,Bitcoin）。`,
  marketErrDefaultEmpty: "默认清单为空：至少填一个币种，或留空使用默认清单。",
  marketErrRefresh: "刷新间隔须为 10–300 秒。",
  okMarketSaved: "市场行情配置已保存：首页币价与 /api/market 下一请求即按新清单渲染（已记审计日志）。",
  searchTitle: "站内搜索（搜索范围、结果上限与匹配权重）",
  searchDesc: "站内搜索页（/[locale]/search）搜哪些内容、每组最多返回多少条，以及各匹配项的排序权重（数值越大越优先；匹配规则：精确 > 前缀 > 子串 > 别名 > 子序列 > 容错，权重默认值见各字段括号）。保存后下一请求即生效；非法值拒绝保存并回默认。",
  searchPlatformsLabel: "搜平台（Web3 App）",
  searchCommunityLabel: "搜趣社区帖子",
  searchLimitPlatformsLabel: "平台结果上限（1–50）",
  searchLimitCommunityLabel: "帖子结果上限（1–50）",
  saveSearchBtn: "保存搜索配置",
  weightsTitle: "搜索权重（F3 N12）",
  weightsDesc: "匹配项权重 0–1000、整串加分 0–10000；数值越大该匹配越靠前。留空或非法值保存时拒绝（不静默回默认）；删除某键可恢复默认值（见括号）。",
  weightLabels: {
    exact: "名称/slug 精确",
    alias: "别名精确",
    prefix: "名称/slug 前缀",
    aliasPrefix: "别名前缀",
    substring: "名称/slug 子串",
    aliasSubstring: "别名子串",
    subsequence: "子序列",
    fuzzy: "容错",
    category: "分类",
    text: "简介/描述",
    bonusExactQuery: "整串精确加分",
    bonusPrefixQuery: "整串前缀加分",
    bonusSubstringQuery: "整串子串加分",
  },
  weightField: (label: string, min: number, max: number, def: number) => `${label}（${min}–${max}，默认 ${def}）`,
  searchErrLimitPlatforms: "平台结果上限须为 1–50 的整数。",
  searchErrLimitCommunity: "帖子结果上限须为 1–50 的整数。",
  searchErrNoScope: "至少保留一个搜索范围（平台或帖子），否则站内搜索将无任何结果。",
  searchErrWeight: (label: string, min: number, max: number, def: number) => `搜索权重「${label}」须为 ${min}–${max} 的整数（当前默认值 ${def}）。`,
  okSearchSaved: "站内搜索配置已保存：站内搜索页下一请求即按新范围、上限与权重渲染（已记审计日志）。",
  explorerTitle: "区块链浏览器（交易分页与筛选扫描）",
  explorerDesc: "地址交易列表每页 10 笔。分页上限：结果页与导出接口最多可翻到第几页（默认 10 页，即最新 100 笔；旧上限为 3 页）。筛选扫描页数：带筛选（发送方/接收方/金额/状态/日期）或币种筛选时，服务端一次扫描的页数（默认 10 页，即最新 100 笔），筛选在扫描到的窗口内全量生效，超出窗口的更早历史不在筛选范围内、结果页如实标注。EVM / TON / NEAR / SUI / Aptos / Cosmos / Stellar / Polkadot 适配器暂只返回单页，其扫描窗口为最新 10 笔，范围说明以实际扫描量为准。保存后下一请求即生效。",
  explorerMaxLabel: "交易分页上限（页，1–50）",
  explorerScanLabel: "筛选扫描页数（页，1–50）",
  saveExplorerBtn: "保存浏览器配置",
  explorerErrMax: "交易分页上限须为 1–50 的整数。",
  explorerErrScan: "筛选扫描页数须为 1–50 的整数。",
  okExplorerSaved: "区块链浏览器配置已保存：浏览器结果页与导出接口下一请求即按新上限渲染（已记审计日志）。",
  uploadTitle: "图片上传（R2 对象存储）",
  uploadDesc: "帖子、文章封面与广告素材的本地直传配置：文件存 R2 桶 jb8-ai-uploads（绑定 UPLOADS），元数据存 D1 uploads 表（migration-042）。桶须先在 Cloudflare Dashboard 启用 R2 后创建，未建桶时上传接口报 503；单文件上限与类型以后台此处为准，服务端按文件头魔数校验、不只看扩展名。上传限流按用户计数（每小时/每日），不存原始 IP。保存后下一请求即生效。",
  uploadMaxLabel: "单文件上限（MB，1–20）",
  uploadHourLabel: "每小时上限（次，1–1000）",
  uploadDayLabel: "每日上限（次，1–10000）",
  saveUploadBtn: "保存上传配置",
  uploadErrMax: "单文件上限须为 1–20MB 的整数。",
  uploadErrHour: "每小时上限须为 1–1000 的整数。",
  uploadErrDay: "每日上限须为 1–10000 的整数。",
  uploadErrNoMime: "至少允许一种图片类型。",
  okUploadSaved: "图片上传配置已保存：发帖/文章/广告上传下一请求即按新上限与类型校验（已记审计日志）。",
  storageUsagePrefix: "存储用量：",
  storageUsage: (count: number, kb: string) => `共 ${count} 个文件、${kb} KB`,
  storageUsagePurposes: (items: string[]) => `（${items.join("、")}）`,
  storageUsagePurposeItem: (purpose: string, count: number, kb: string) => `${purpose} ${count} 个/${kb} KB`,
  storageUnavailable: "暂不可用（请先应用 migration-042，或检查 /api/admin/uploads/stats）。",
  floatingTitle: "底部浮条（关闭记忆与每日上限）",
  floatingDesc: "关闭浮条后多少天内不再出现、同一用户每天最多看到浮条几次；留空按默认值（关闭记忆 7 天、每天 3 次），非法值同样回落默认值，不报错。",
  floatingNote: "注意：下方按钮保存的是本页全部未保存的配置（通用配置项与市场、搜索、浏览器、上传各分区），不只保存浮条两项；各分区也可点各自的保存按钮单独保存。",
  floatingDismissLabel: "关闭记忆天数（1–30，默认 7）",
  floatingDismissHint: "关闭浮条后多少天内不再出现；留空/非法值按 7 天",
  floatingFreqLabel: "每日每用户上限（≥1，默认 3）",
  floatingFreqHint: "同一用户每天最多看到浮条的次数；留空按 3 次",
  saveAllConfigBtn: "保存全部配置",
  saveAllChangesBtn: "保存全部修改",
  discardChanges: "放弃更改",
  configTitle: "配置项",
  configHeaderKey: "配置项",
  configHeaderValue: "当前值",
  configHeaderUpdated: "更新时间",
  addKeyLabel: "新增配置键（小写字母/数字/下划线）",
  addValueLabel: "值",
  addBtn: "新增配置项",
  okSettingSaved: (key: string) => `配置项 ${key} 已保存。`,
  okSettingsExported: (count: number) => `已导出当前 ${count} 项系统设置 JSON（仅配置项快照，不是 D1 全库备份）。`,
  okSettingsSaved: "系统设置已保存（已记审计日志）。",
  okBackupExported: (format: string) =>
    `全库备份（${format}）已开始下载：请妥善保管文件，含管理员账号哈希等敏感字段，不得外传；恢复方法见 docs/BACKUP_RECOVERY.md。`,
  secretsNote: "密钥只放服务端环境变量：SUPABASE_SERVICE_ROLE_KEY、各类 API Key 与 OAuth Secret 绝不写入前端代码或提交到仓库，见 .env.example。",
};

const SETTINGS_EN: AdminDict["settings"] = {
  title: "Settings",
  intro: "Site and environment settings (system_settings). Changes take effect immediately and are written to the audit log; secrets stay in server-side environment variables — never enter them here.",
  brandCardTitle: "Brand theme & language →",
  brandCardDesc: "Logo, animations, brand color and language adaptation are configured on the content editing page",
  auditCardTitle: "Audit Log →",
  auditCardDesc: "Role permission matrix, admins, operation audit",
  backupTitle: "Backup & Monitoring",
  backupDesc: "Full-database backup export (F3 N14): download the whole D1 database as SQL or JSON in one click; see docs/BACKUP_RECOVERY.md for restore steps. There is no automatic scheduled backup — scheduled export needs a Cloudflare Cron Trigger + R2 (not planned); do not treat manual export as automatic backup. No restore drill has been run yet — do not treat a backup as verified until a drill is done.",
  exportSql: "Export full backup (SQL) ↓ (Super Admin only)",
  exportJson: "Export full backup (JSON) ↓ (Super Admin only)",
  exportSettingsJson: "Export settings JSON ↓",
  backupsLoadFailed: (err: string) => `Failed to load backup records: ${err} (retry the export or check the API).`,
  noBackupsTitle: "No backup export records yet",
  noBackupsDesc: "The first export after applying migration-029 creates a record.",
  backupRecordLine: (date: string, format: string, tables: number, rows: number, kb: string) =>
    `${date} · ${format} · ${tables} tables / ${rows} rows / ${kb} KB`,
  loadFailed: "Failed to load",
  exportFailed: (status: number) => `Export failed (HTTP ${status})`,
  mfaTitle: "Account security (MFA two-factor authentication)",
  mfaDescSuperAdmin: "Super Admins must enable MFA: if not bound, you will be asked to bind it here after signing in; a bound Super Admin cannot unbind it. Other roles enable it voluntarily — off by default. TOTP secrets are encrypted with the server key (AES-GCM) before storage; recovery codes are stored as hashes only, shown in plain text once.",
  mfaDescOther: "Voluntary, off by default; sign-in is unchanged until you bind it. TOTP secrets are encrypted with the server key (AES-GCM) before storage; recovery codes are stored as hashes only, shown in plain text once.",
  mfaRequiredAlert: "This account is a Super Admin and MFA is not enabled yet. You must bind it before using other admin features. Scan the code with an Authenticator App and enter the 6-digit code to finish binding.",
  mfaUnavailable: "MFA status is currently unreadable (migration-043 may not be applied yet): apply the migration before binding; sign-in is unaffected until then.",
  mfaStatusPrefix: "Current status: ",
  mfaEnabled: (at: string | null, remaining: number) =>
    at ? `Enabled (${at}), ${remaining} recovery codes remaining` : `Enabled, ${remaining} recovery codes remaining`,
  mfaDisabled: "Not enabled",
  mfaStartBtn: "Start MFA setup",
  mfaStartHint: "After binding, sign-in requires your password plus a 6-digit code from your Authenticator App. First confirm the server has MFA_ENCRYPTION_KEY configured, otherwise you will get a 503 configuration error.",
  mfaStep1: "1. Scan with an Authenticator App (Google / Microsoft Authenticator, etc.)",
  mfaQrAlt: "MFA setup QR code",
  mfaManualBefore: "If you cannot scan, add it manually — secret ",
  mfaManualAfter: (account: string) => `(account ${account}, issuer JB8.ai)`,
  mfaStep2: "2. Enter the 6-digit code from the app to finish binding",
  mfaCodeLabel: "6-digit code",
  mfaVerifyBtn: "Verify and enable MFA",
  cancel: "Cancel",
  mfaQrExpiry: "The setup QR code is valid for 10 minutes; binding only counts once verification succeeds.",
  recoveryTitle: "Recovery codes (shown only once — copy and save them somewhere safe now; each code can be used only once)",
  copyRecoveryCodes: "Copy all recovery codes",
  okRecoveryCopied: "Recovery codes copied to the clipboard. Save them somewhere safe, then dismiss this notice.",
  regenTitle: "Regenerate recovery codes (old codes are void immediately)",
  regenCodeLabel: "Current 6-digit code (to confirm identity)",
  regenBtn: "Regenerate recovery codes",
  disableTitleSuperAdmin: "Unbind MFA",
  disableNoteSuperAdmin: "Super Admins must keep MFA enabled and cannot unbind it. To unbind, another Super Admin must revoke this account's MFA on the “Users & Login” page.",
  disableTitle: "Unbind MFA (back to password-only sign-in)",
  disableCodeLabel: "Current 6-digit code or a recovery code",
  disableCodePlaceholder: "123456 or XXXXX-XXXXX",
  disableBtn: "Unbind MFA",
  revokeSessionsBtn: "Revoke all sessions for my account",
  revokeSessionsNote: "After revoking, all devices (including this session) must sign in again. A Super Admin can revoke any account's sessions or MFA on the “Users & Login” page.",
  confirmDisableMfa: "Unbind MFA? This account will go back to password-only sign-in.",
  confirmRevokeSessions: "Revoke all login sessions for your account? You will have to sign in again (including this session).",
  okMfaSetupStarted: "Setup QR code generated: scan it with your Authenticator App and enter the 6-digit code to finish binding.",
  okMfaEnabled: "MFA enabled: save the 10 recovery codes below right now (shown only once). Use a recovery code to sign in if you lose your phone.",
  okMfaRegen: "Recovery codes regenerated — the old codes are all void. Save the new codes below right now (shown only once).",
  okMfaDisabled: "MFA unbound. This account is back to password-only sign-in.",
  marketTitle: "Market prices (homepage coin list)",
  marketDesc: "Homepage coin list and refresh interval. A coin id must be a CoinGecko id (e.g. bitcoin, the-open-network); an unknown id only shows “暂无报价” — no price is ever invented. Leave a list empty to use the built-in default (6 coins by default: BTC / ETH / SOL / TRX / BNB / TON; 20 coins when expanded, see lib/market.ts). Changes take effect on the next request after saving.",
  marketDefaultLabel: "Default list (shown on the homepage; one id,symbol,name per line)",
  marketExpandedLabel: "Expanded list (shown after clicking “Expand”; one id,symbol,name per line)",
  marketExamplePrefix: "Example:",
  marketExampleDefaultSuffix: "… (leave empty to use the default list)",
  marketExampleExpandedSuffix: "… (leave empty to use the default expanded list)",
  marketRefreshLabel: "Refresh interval (seconds, 10–300)",
  saveMarketBtn: "Save market settings",
  dirtySuffix: " (unsaved changes)",
  dirtyNote: "You have unsaved changes (you will be warned before leaving the page).",
  marketErrDefaultLines: (lines: number[]) => `Default list line ${lines.join(", ")} has a format error (one id,symbol,name per line, e.g. bitcoin,BTC,Bitcoin).`,
  marketErrExpandedLines: (lines: number[]) => `Expanded list line ${lines.join(", ")} has a format error (one id,symbol,name per line, e.g. bitcoin,BTC,Bitcoin).`,
  marketErrDefaultEmpty: "Default list is empty: enter at least one coin, or leave it blank to use the default list.",
  marketErrRefresh: "Refresh interval must be 10–300 seconds.",
  okMarketSaved: "Market settings saved: the homepage coin list and /api/market will use the new list from the next request (audit-logged).",
  searchTitle: "Site search (scope, result limits & match weights)",
  searchDesc: "Which content the site search page (/[locale]/search) covers, how many results each group returns at most, and the ranking weight of each match type (higher ranks first; match order: exact > prefix > substring > alias > subsequence > fuzzy, with each field's default in parentheses). Changes take effect on the next request after saving; invalid values are rejected on save (no silent fallback to defaults).",
  searchPlatformsLabel: "Search platforms (Web3 App)",
  searchCommunityLabel: "Search community posts",
  searchLimitPlatformsLabel: "Platform result limit (1–50)",
  searchLimitCommunityLabel: "Post result limit (1–50)",
  saveSearchBtn: "Save search settings",
  weightsTitle: "Search weights (F3 N12)",
  weightsDesc: "Match weights 0–1000, whole-query bonus 0–10000; a higher value ranks that match higher. Empty or invalid values are rejected on save (no silent fallback to defaults); deleting a key restores its default (in parentheses).",
  weightLabels: {
    exact: "Name/slug exact",
    alias: "Alias exact",
    prefix: "Name/slug prefix",
    aliasPrefix: "Alias prefix",
    substring: "Name/slug substring",
    aliasSubstring: "Alias substring",
    subsequence: "Subsequence",
    fuzzy: "Fuzzy",
    category: "Category",
    text: "Intro/description",
    bonusExactQuery: "Whole-query exact bonus",
    bonusPrefixQuery: "Whole-query prefix bonus",
    bonusSubstringQuery: "Whole-query substring bonus",
  },
  weightField: (label: string, min: number, max: number, def: number) => `${label} (${min}–${max}, default ${def})`,
  searchErrLimitPlatforms: "Platform result limit must be an integer from 1–50.",
  searchErrLimitCommunity: "Post result limit must be an integer from 1–50.",
  searchErrNoScope: "Keep at least one search scope (platforms or posts), otherwise site search will return nothing.",
  searchErrWeight: (label: string, min: number, max: number, def: number) => `Search weight “${label}” must be an integer from ${min}–${max} (current default ${def}).`,
  okSearchSaved: "Search settings saved: the search page will use the new scope, limits and weights from the next request (audit-logged).",
  explorerTitle: "Blockchain explorer (transaction paging & filtered scan)",
  explorerDesc: "Address transaction lists show 10 entries per page. Max pages: how far the result page and export API can page (default 10 pages, i.e. the latest 100 entries; the old limit was 3 pages). Filter scan pages: when filters (sender / receiver / amount / status / date) or a currency filter are applied, how many pages the server scans in one pass (default 10 pages, i.e. the latest 100 entries); filters apply fully within the scanned window, and earlier history outside the window is out of scope — the result page says so. EVM / TON / NEAR / SUI / Aptos / Cosmos / Stellar / Polkadot adapters currently return a single page only, so their scan window is the latest 10 entries; the stated range follows the actual scanned amount. Changes take effect on the next request after saving.",
  explorerMaxLabel: "Max transaction pages (pages, 1–50)",
  explorerScanLabel: "Filter scan pages (pages, 1–50)",
  saveExplorerBtn: "Save explorer settings",
  explorerErrMax: "Max transaction pages must be an integer from 1–50.",
  explorerErrScan: "Filter scan pages must be an integer from 1–50.",
  okExplorerSaved: "Explorer settings saved: result pages and the export API will use the new limits from the next request (audit-logged).",
  uploadTitle: "Image uploads (R2 object storage)",
  uploadDesc: "Direct-upload settings for posts, article covers and ad creatives: files go to the R2 bucket jb8-ai-uploads (binding UPLOADS), metadata to the D1 uploads table (migration-042). The bucket must first be created in the Cloudflare Dashboard after enabling R2; the upload API returns 503 until the bucket exists. Max file size and allowed types follow this page; the server validates by file-header magic bytes, not just the extension. Rate limits count per user (per hour / per day) and never store raw IPs. Changes take effect on the next request after saving.",
  uploadMaxLabel: "Max file size (MB, 1–20)",
  uploadHourLabel: "Hourly limit (uploads, 1–1000)",
  uploadDayLabel: "Daily limit (uploads, 1–10000)",
  saveUploadBtn: "Save upload settings",
  uploadErrMax: "Max file size must be an integer from 1–20 MB.",
  uploadErrHour: "Hourly limit must be an integer from 1–1000.",
  uploadErrDay: "Daily limit must be an integer from 1–10000.",
  uploadErrNoMime: "Allow at least one image type.",
  okUploadSaved: "Upload settings saved: post / article / ad uploads will be validated against the new limits and types from the next request (audit-logged).",
  storageUsagePrefix: "Storage usage: ",
  storageUsage: (count: number, kb: string) => `${count} files, ${kb} KB total`,
  storageUsagePurposes: (items: string[]) => ` (${items.join(", ")})`,
  storageUsagePurposeItem: (purpose: string, count: number, kb: string) => `${purpose} ${count} files / ${kb} KB`,
  storageUnavailable: "Unavailable (apply migration-042 first, or check /api/admin/uploads/stats).",
  floatingTitle: "Bottom floating bar (dismiss memory & daily cap)",
  floatingDesc: "How many days a dismissed floating bar stays hidden, and how many times the same user sees it per day; empty values use the defaults (dismiss memory 7 days, 3 times per day), and invalid values fall back to the defaults without an error.",
  floatingNote: "Note: the button below saves ALL unsaved settings on this page (generic items plus the market, search, explorer and upload sections) — not just these two floating-bar values. Each section can also be saved on its own with its own save button.",
  floatingDismissLabel: "Dismiss memory (days, 1–30, default 7)",
  floatingDismissHint: "How many days a dismissed bar stays hidden; empty / invalid values use 7 days",
  floatingFreqLabel: "Daily cap per user (≥1, default 3)",
  floatingFreqHint: "How many times the same user sees the bar per day; empty values use 3",
  saveAllConfigBtn: "Save all settings",
  saveAllChangesBtn: "Save all changes",
  discardChanges: "Discard changes",
  configTitle: "Settings items",
  configHeaderKey: "Setting",
  configHeaderValue: "Current value",
  configHeaderUpdated: "Updated at",
  addKeyLabel: "New setting key (lowercase letters / digits / underscore)",
  addValueLabel: "Value",
  addBtn: "Add setting",
  okSettingSaved: (key: string) => `Setting ${key} saved.`,
  okSettingsExported: (count: number) => `Exported the current ${count} system settings as JSON (a snapshot of settings only, not a full D1 backup).`,
  okSettingsSaved: "System settings saved (audit-logged).",
  okBackupExported: (format: string) =>
    `Full-database backup (${format}) download started: keep the file safe — it contains sensitive fields such as admin account hashes and must never be shared; see docs/BACKUP_RECOVERY.md for restore steps.`,
  secretsNote: "Secrets stay in server-side environment variables only: SUPABASE_SERVICE_ROLE_KEY, API keys and OAuth secrets must never be written into frontend code or committed to the repo, see .env.example.",
};

/* wave ③ A 批：内容编辑页分区（app/admin/content/page.tsx）。 */

const CONTENT_ZH: AdminDict["content"] = {
  title: "内容编辑",
  intro: "全站文字、导航、排布、品牌主题都在这里改：改完发布前台即生效，无需重新部署；未发布的改动只存在草稿里；每次改动都记审计日志。",
  tabTexts: "全站文案",
  tabNav: "导航编辑",
  tabLayouts: "排布编辑",
  tabBrand: "品牌主题",
  loadFailed: "加载失败",
  pageLabels: {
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
  },
  textsListTitle: "文案列表",
  colPage: "页面",
  colKey: "键",
  colLanguage: "语言",
  colContent: "内容",
  colStatus: "状态",
  colUpdatedBy: "更新人",
  colActions: "操作",
  filterPage: "页面",
  filterLanguage: "语言",
  filterStatus: "状态",
  allPages: "全部页面",
  allLanguages: "全部语言",
  all: "全部",
  draft: "草稿",
  published: "已发布",
  searchPlaceholder: "搜索文案键或内容…",
  addText: "+ 新增文案",
  exportCsv: "导出 CSV",
  importCsv: "导入 CSV",
  keyLabel: "文案键（从已有键选或自填）",
  keyPlaceholder: "如 hero_title",
  keyHint: "只允许小写字母、数字、下划线",
  saveAs: "保存为",
  saveAsDraftOpt: "草稿（不生效）",
  saveAsPublishedOpt: "直接发布",
  contentLabel: "文案内容",
  saveDraft: "保存草稿",
  saveAndPublish: "保存并发布",
  save: "保存",
  cancel: "取消",
  editTitle: (page: string, key: string, locale: string) => `编辑文案：${page}:${key}（${locale}）`,
  keyCopyNote: "关键文案（页脚法律/风险提示）发布须超级管理员确认，普通管理员保存为草稿。",
  textsSectionTitle: (total: number) => `文案（共 ${total} 条）`,
  textsSectionDesc: "只列出数据库里已有的文案；未设置的键前台走默认文案，不显示假内容。",
  edit: "编辑",
  history: "历史",
  del: "删除",
  textsEmptyTitle: "暂无文案",
  textsEmptyDesc: "当前筛选下没有已保存的文案。点“新增文案”按语言逐条添加，或导入 CSV。",
  historyTitle: (key: string) => `版本历史：${key}`,
  historyDesc: "来自审计日志（改前/改后值）；回滚会保存为草稿，需再发布。",
  histColTime: "时间",
  histColActor: "操作人",
  histColAction: "动作",
  histColBefore: "改前值",
  histColAfter: "改后值",
  rollbackToBefore: "回滚到改前值",
  closeHistory: "关闭历史",
  historyEmptyTitle: "暂无历史",
  historyEmptyDesc: "该文案还没有审计记录。",
  firstCreated: "（首次创建）",
  errKeyRequired: "请填写文案键（或从已有键中选择）。",
  errNoRollback: "该条历史没有可回滚的改前值（可能是首次创建）。",
  confirmDeleteText: (page: string, key: string, locale: string) => `确定删除文案 ${page}:${key}（${locale}）吗？删除后前台回退到默认文案。`,
  confirmRollback: (value: string) => `回滚到该版本的值吗？将保存为草稿，需再点发布才生效。\n${value.slice(0, 120)}`,
  errImportEmpty: "CSV 里没有可导入的行（需要 page,key,locale,value 列）。",
  okPublished: "文案已发布，前台即时生效。",
  okDraftSaved: "文案草稿已保存（未发布，前台不受影响）。",
  okDraftSavedShort: "文案草稿已保存。",
  okKeyCopyDowngraded: "关键文案（法律/风险提示）发布须超级管理员确认，已保存为草稿。",
  okDeleted: "文案已删除。",
  okRolledBack: "已回滚为草稿，请检查后发布。",
  okImported: (count: number) => `已导入 ${count} 条文案。`,
  navListTitle: "导航项",
  addNav: "+ 新增导航项",
  coreNavHint: "首页 / 趣社区 / Web3 App 为核心导航项，可改名、改链接、隐藏、排序，不可删除。",
  navNameLabel: "名称（九种语言，至少填简体中文或英文）",
  linkLabel: "链接",
  linkPlaceholder: "/apps 或 https://…",
  linkHint: "站内以 / 开头，或完整 http(s) URL",
  devicesLabel: "按设备显示",
  devicesAll: "PC 与 H5",
  devicesPc: "仅 PC",
  devicesH5: "仅 H5",
  authLabel: "按登录状态显示",
  authAll: "全部访客",
  authGuest: "仅未登录",
  authAuthed: "仅已登录",
  showOnSite: "前台显示",
  saveNavEdit: "保存修改",
  addNavSubmit: "新增导航项",
  navSectionTitle: (count: number) => `导航项（共 ${count} 项）`,
  navSectionDesc: "顺序即前台顶部导航顺序；单行导航，当前项底线高亮。",
  navColName: "名称（中 / 英）",
  colLink: "链接",
  colOrder: "顺序",
  colVisible: "显示",
  colDevices: "设备",
  colAuth: "登录状态",
  visible: "显示",
  hidden: "隐藏",
  authAllCell: "全部",
  guestCell: "未登录",
  authedCell: "已登录",
  hide: "隐藏",
  show: "显示",
  navEmptyTitle: "暂无导航项",
  navEmptyDesc: "导航为空时前台无导航可显示，请新增导航项。",
  footerNavTitle: "页脚导航",
  footerNavDesc: "页脚链接分组、版权与政策文案在「全站文案 → footer」中编辑（footer.copyright、footer.risk_notice）；页脚链接分组随导航项改动同步，前台页脚只显示已配置的链接。",
  confirmDeleteNavTitle: (label: string) => `删除导航项「${label}」？`,
  confirmDeleteNavDesc: "删除后前台导航立即少一项，该操作记审计日志。",
  errNavNameRequired: "导航名称至少填写简体中文或英文。",
  okNavUpdated: "导航项已更新。",
  okNavAdded: "导航项已新增。",
  okNavMoved: "导航顺序已更新。",
  okNavToggled: (label: string, visible: boolean) => `导航项「${label}」已${visible ? "显示" : "隐藏"}。`,
  okNavDeleted: "导航项已删除。",
  layoutsListTitle: "排布编辑",
  layoutColModule: "模块",
  layoutColOrder: "顺序",
  layoutColActions: "操作",
  layoutsEmptyTitle: "暂无数据",
  layoutsEmptyDesc: "该页面没有排布记录。",
  layoutMeta: (time: string, hasDraft: boolean, dirty: boolean) => `已发布版本更新于 ${time} · ${hasDraft ? "有未发布草稿" : "无未发布草稿"}${dirty ? " · 有未保存的改动" : ""}`,
  modulesTitle: "模块顺序（可拖动排序，也可用上移/下移；隐藏不会删除配置）",
  modulesDesc: "顺序即前台自上而下的模块顺序；隐藏的模块不删除配置，可随时恢复显示。",
  unknownAlertTitle: (count: number, ids: string) => `发现 ${count} 个未知模块（已下线，前台不渲染）：${ids}`,
  unknownAlertDesc: "点下方对应行的“一键隐藏”可立即从草稿里去掉；直接点“保存草稿 / 发布”时服务端也会自动剔除并提示，不会再报错。",
  dragHandleLabel: "拖动排序",
  dragHandleTitle: "拖动调整顺序",
  unknownBadge: "未知模块（已下线）",
  hideOneClick: "一键隐藏",
  allHidden: "全部模块已隐藏：前台该页面将只显示空状态。",
  hiddenModules: "已隐藏模块（点恢复）：",
  publishBtn: "发布",
  discardDraft: "丢弃草稿",
  rollbackPrev: "回滚到上一版本",
  threeSteps: "三步走：保存草稿 → 预览确认 → 发布；发布前可随时回滚到上一个已发布版本。",
  previewTitle: "实时预览",
  previewHeader: (page: string, device: string) => `JB8.ai · ${page} 页面预览（${device}）`,
  previewDevicePc: "桌面 1440",
  previewDeviceH5: "手机 360",
  previewModule: (index: number) => `模块 ${index}`,
  previewEmpty: "暂无模块（空状态）",
  previewNote: "预览只展示模块顺序与显示/隐藏；模块内部样式以前台实际渲染为准。",
  confirmDiscardDraft: "确定丢弃未发布的草稿吗？将恢复到已发布版本。",
  confirmRollbackLayout: "确定回滚到上一个已发布版本吗？当前已发布排布将被替换，该操作记审计。",
  okLayoutDraft: (warning: string) => `草稿已保存（未发布，前台不受影响）。${warning}`,
  okLayoutPublished: (warning: string) => `排布已发布，前台即时生效。${warning}`,
  okLayoutDiscarded: "草稿已丢弃。",
  okLayoutRolledBack: "已回滚到上一个已发布版本。",
  scopeTitle: "首页轮播与奖励精选范围",
  scopeDesc: "默认只含 CEX / Chain DEX / Crypto Casino（43 家）；Fun Web 默认不进轮播与奖励精选。改完保存即前台生效，无需重新部署。轮播副标题为文案 home.partnersSub（{count} 模板，按实际在营轮播平台数动态填充，现为 43 家），改范围后副标题数字自动跟随；如需改副标题文案请到「全站文案 → home」编辑。",
  scopeCarouselLabel: "Partners 轮播包含的分类",
  scopeFeaturedLabel: "奖励精选包含的分类",
  scopeCarouselSummary: (list: string[]) => (list.length === 0 ? "当前轮播不展示任何平台（轮播区隐藏）。" : `当前轮播包含 ${list.join("、")}。`),
  scopeFeaturedNote: "Fun Web 各站详情页自己的奖励不受此开关影响；无有效奖励时精选区整区隐藏。",
  saveScope: "保存轮播与奖励范围",
  unsavedChanges: "有未保存的改动。",
  saved: "已保存。",
  okScopeSaved: "首页轮播与奖励精选范围已保存，前台即时生效（已记审计）。",
  brandListTitle: "品牌主题",
  brandColSetting: "配置",
  brandColValue: "值",
  brandTitle: "品牌与 Logo",
  brandUploadNote: "暂不支持直接上传：直传需开通 R2 对象存储。请先把文件放到 public/brand/ 或外部图床，再填写 http(s) 地址或站内路径；保存时会校验地址格式。",
  logoUrlLabel: "Logo 地址（留空用默认 Logo）",
  logoUrlHint: "Logo 文件请放 public/brand/ 后填相对路径，或填 https 外链；动效为星轨环绕，见 components/Logo.tsx",
  logoDarkLabel: "品牌页深色横版 Logo 地址（浅底用；留空用 /brand/logo-dark.svg）",
  logoDarkHint: "品牌页第二张图；文件放 public/brand/ 后填相对路径，或填 https 外链",
  logoIconLabel: "品牌页独立图标地址（留空用 /brand/logo-icon.svg）",
  logoIconHint: "品牌页第三张图",
  faviconLabel: "Favicon 地址（留空用 /brand/favicon.svg）",
  faviconHint: "品牌页第四张图，同时也是浏览器标签页图标；本站无 public/favicon.ico，默认即用此值",
  urlFormatError: "须为 http(s) URL 或以 / 开头的站内路径。",
  logoPreviewAlt: "Logo 预览",
  logoDarkPreviewAlt: "深色 Logo 预览",
  logoIconPreviewAlt: "图标预览",
  faviconPreviewAlt: "Favicon 预览",
  logoPreviewNote: "Logo 预览（加载失败时不显示图片，请检查地址）",
  brandPreviewNote: "品牌资产预览（加载失败时不显示图片，请检查地址）",
  animToggle: "Logo 动效",
  animSpeedLabel: "动效速度（秒/圈，4–30）",
  animSpeedHint: "默认 10 秒一圈；尊重 prefers-reduced-motion，减弱动效时静止",
  primaryColorLabel: "品牌主色",
  primaryColorHint: "#RRGGBB；前台品牌紫默认为 #7C5CFF，冰蓝 #7CC4FF，金色点缀 #E8B64C",
  buttonStyleLabel: "按钮样式",
  buttonRounded: "圆角按钮",
  buttonPill: "胶囊按钮",
  buttonSquare: "直角按钮",
  radiusLabel: "圆角大小（px）",
  fontLabel: "字体",
  fontSystem: "系统字体",
  fontSans: "无衬线",
  fontSerif: "衬线",
  langTitle: "语言自适应（V3.8 第 4 节）",
  langDesc: "语言只按浏览器语言判定，不用 IP；用户手动切换后永久优先。以下四项现已生效（G2 统一）：自动适配关时根路径直接去默认语言；浏览器语言被停用时去回退语言；切换器只展示启用的语言；旧的独立键 default_locale / fallback_locale 已停用，不再读取。",
  defaultLangLabel: "默认语言（无任何依据时）",
  autoAdaptLabel: "自动适配开关",
  fallbackLangLabel: "回退语言",
  enabledLangLabel: "启用的语言（九种）",
  communityLangNote: "趣社区只做 zh-CN 与 en，其他语言进入自动回退到 en 并提示一次。",
  clearLangMemoryNote: "清除用户语言记忆（恢复自动判断）：用户手动切换记录在 Cookie（jb8-locale）与账号偏好里；全局清除会改动用户数据，需总协调人确认后由服务端执行，本页不提供一键清除，避免误删用户偏好。",
  saveBrand: "保存品牌与语言设置",
  unsavedBrand: "有未保存的改动（离开页面前会提醒）。",
  errAnimSpeed: "Logo 动效速度须为 4–30 秒/圈。",
  errPrimaryColor: "品牌主色须为 #RRGGBB。",
  errUrlFormat: (label: string) => `${label}须为 http(s) URL 或以 / 开头的站内路径。`,
  urlLabels: {
    logo: "Logo 地址",
    dark: "深色 Logo 地址",
    icon: "独立图标地址",
    favicon: "Favicon 地址",
  },
  okBrandSaved: "品牌主题与语言设置已保存，全站统一生效（已记审计）。",
};

const CONTENT_EN: AdminDict["content"] = {
  title: "Content",
  intro: "All site copy, navigation, layout, and brand theme are edited here. Published changes take effect on the site immediately — no redeploy needed. Unpublished changes live only in drafts, and every change is written to the audit log.",
  tabTexts: "Site Copy",
  tabNav: "Navigation",
  tabLayouts: "Layout",
  tabBrand: "Brand Theme",
  loadFailed: "Failed to load",
  pageLabels: {
    home: "Home",
    apps: "Web3 App",
    community: "Fun Community",
    explorer: "Explorer",
    auth: "Sign-in / Sign-up",
    account: "Account",
    footer: "Footer",
    common: "Common",
    brand: "Brand",
    legal: "Legal",
    popup: "Popup ads",
    search: "Site search",
  },
  textsListTitle: "Copy list",
  colPage: "Page",
  colKey: "Key",
  colLanguage: "Language",
  colContent: "Content",
  colStatus: "Status",
  colUpdatedBy: "Updated by",
  colActions: "Actions",
  filterPage: "Page",
  filterLanguage: "Language",
  filterStatus: "Status",
  allPages: "All pages",
  allLanguages: "All languages",
  all: "All",
  draft: "Draft",
  published: "Published",
  searchPlaceholder: "Search copy keys or content…",
  addText: "+ Add copy",
  exportCsv: "Export CSV",
  importCsv: "Import CSV",
  keyLabel: "Copy key (pick an existing key or type a new one)",
  keyPlaceholder: "e.g. hero_title",
  keyHint: "Lowercase letters, numbers, and underscores only",
  saveAs: "Save as",
  saveAsDraftOpt: "Draft (not live)",
  saveAsPublishedOpt: "Publish directly",
  contentLabel: "Copy content",
  saveDraft: "Save draft",
  saveAndPublish: "Save & publish",
  save: "Save",
  cancel: "Cancel",
  editTitle: (page: string, key: string, locale: string) => `Edit copy: ${page}:${key} (${locale})`,
  keyCopyNote: "Key copy (footer legal / risk notices) needs a Super Admin to publish; other admins save as draft.",
  textsSectionTitle: (total: number) => `Copy (${total})`,
  textsSectionDesc: "Only copy already in the database is listed; keys not set here fall back to the default copy on the site — no placeholder content is shown.",
  edit: "Edit",
  history: "History",
  del: "Delete",
  textsEmptyTitle: "No copy yet",
  textsEmptyDesc: "No saved copy matches the current filters. Click “Add copy” to add entries per language, or import a CSV.",
  historyTitle: (key: string) => `Version history: ${key}`,
  historyDesc: "From the audit log (before / after values). A rollback saves as a draft — publish it again to take effect.",
  histColTime: "Time",
  histColActor: "Actor",
  histColAction: "Action",
  histColBefore: "Before",
  histColAfter: "After",
  rollbackToBefore: "Roll back to before value",
  closeHistory: "Close history",
  historyEmptyTitle: "No history yet",
  historyEmptyDesc: "This copy has no audit records yet.",
  firstCreated: "(first created)",
  errKeyRequired: "Enter a copy key (or pick an existing one).",
  errNoRollback: "This history entry has no earlier value to roll back to (it may be the first creation).",
  confirmDeleteText: (page: string, key: string, locale: string) => `Delete copy ${page}:${key} (${locale})? The site will fall back to the default copy.`,
  confirmRollback: (value: string) => `Roll back to this version's value? It will be saved as a draft — publish it again to take effect.\n${value.slice(0, 120)}`,
  errImportEmpty: "The CSV has no importable rows (needs page, key, locale, value columns).",
  okPublished: "Copy published — live on the site now.",
  okDraftSaved: "Copy draft saved (not published — the site is unaffected).",
  okDraftSavedShort: "Copy draft saved.",
  okKeyCopyDowngraded: "Key copy (legal / risk notices) needs a Super Admin to publish, so it was saved as a draft.",
  okDeleted: "Copy deleted.",
  okRolledBack: "Rolled back as a draft — check it, then publish.",
  okImported: (count: number) => `Imported ${count} copy entries.`,
  navListTitle: "Nav items",
  addNav: "+ Add nav item",
  coreNavHint: "Home / Fun Community / Web3 App are core nav items: they can be renamed, relinked, hidden, or reordered, but not deleted.",
  navNameLabel: "Name (9 languages — fill in at least Simplified Chinese or English)",
  linkLabel: "Link",
  linkPlaceholder: "/apps or https://…",
  linkHint: "Start site links with /, or use a full http(s) URL",
  devicesLabel: "Show on device",
  devicesAll: "PC & H5",
  devicesPc: "PC only",
  devicesH5: "H5 only",
  authLabel: "Show by login state",
  authAll: "All visitors",
  authGuest: "Guests only",
  authAuthed: "Signed-in users only",
  showOnSite: "Show on site",
  saveNavEdit: "Save changes",
  addNavSubmit: "Add nav item",
  navSectionTitle: (count: number) => `Nav items (${count})`,
  navSectionDesc: "Order is the order of the top nav on the site; single row, current item underlined.",
  navColName: "Name (ZH / EN)",
  colLink: "Link",
  colOrder: "Order",
  colVisible: "Visible",
  colDevices: "Device",
  colAuth: "Login state",
  visible: "Visible",
  hidden: "Hidden",
  authAllCell: "All",
  guestCell: "Guest",
  authedCell: "Signed in",
  hide: "Hide",
  show: "Show",
  navEmptyTitle: "No nav items yet",
  navEmptyDesc: "With no nav items, the site has no navigation to show. Add a nav item.",
  footerNavTitle: "Footer nav",
  footerNavDesc: "Footer link groups, copyright, and policy copy are edited under Site Copy → footer (footer.copyright, footer.risk_notice). Footer link groups follow nav item changes; the site footer only shows configured links.",
  confirmDeleteNavTitle: (label: string) => `Delete nav item “${label}”?`,
  confirmDeleteNavDesc: "The site nav loses one item immediately. This is written to the audit log.",
  errNavNameRequired: "Enter a nav name in at least Simplified Chinese or English.",
  okNavUpdated: "Nav item updated.",
  okNavAdded: "Nav item added.",
  okNavMoved: "Nav order updated.",
  okNavToggled: (label: string, visible: boolean) => `Nav item “${label}” is now ${visible ? "visible" : "hidden"}.`,
  okNavDeleted: "Nav item deleted.",
  layoutsListTitle: "Layout",
  layoutColModule: "Module",
  layoutColOrder: "Order",
  layoutColActions: "Actions",
  layoutsEmptyTitle: "No data yet",
  layoutsEmptyDesc: "This page has no layout record.",
  layoutMeta: (time: string, hasDraft: boolean, dirty: boolean) => `Published version updated ${time} · ${hasDraft ? "unpublished draft exists" : "no unpublished draft"}${dirty ? " · unsaved changes" : ""}`,
  modulesTitle: "Module order (drag to reorder, or use move up / down; hiding does not delete the config)",
  modulesDesc: "Order is the top-to-bottom module order on the site; a hidden module keeps its config and can be restored anytime.",
  unknownAlertTitle: (count: number, ids: string) => `Found ${count} unknown modules (retired, not rendered on the site): ${ids}`,
  unknownAlertDesc: "Use “Hide in one click” on the row below to remove it from the draft now; saving a draft or publishing also removes it server-side with a note, and no longer errors.",
  dragHandleLabel: "Drag to reorder",
  dragHandleTitle: "Drag to change order",
  unknownBadge: "Unknown module (retired)",
  hideOneClick: "Hide in one click",
  allHidden: "All modules hidden: the site will show only the empty state for this page.",
  hiddenModules: "Hidden modules (click to restore):",
  publishBtn: "Publish",
  discardDraft: "Discard draft",
  rollbackPrev: "Roll back to previous version",
  threeSteps: "Three steps: save a draft → check the preview → publish. You can roll back to the previous published version anytime before publishing.",
  previewTitle: "Live preview",
  previewHeader: (page: string, device: string) => `JB8.ai · ${page} page preview (${device})`,
  previewDevicePc: "Desktop 1440",
  previewDeviceH5: "Mobile 360",
  previewModule: (index: number) => `Module ${index}`,
  previewEmpty: "No modules (empty state)",
  previewNote: "The preview shows only module order and show / hide state; module internals render as they do on the site.",
  confirmDiscardDraft: "Discard the unpublished draft? The published version will be restored.",
  confirmRollbackLayout: "Roll back to the previous published version? The current published layout will be replaced. This is written to the audit log.",
  okLayoutDraft: (warning: string) => `Draft saved (not published — the site is unaffected).${warning}`,
  okLayoutPublished: (warning: string) => `Layout published — live on the site now.${warning}`,
  okLayoutDiscarded: "Draft discarded.",
  okLayoutRolledBack: "Rolled back to the previous published version.",
  scopeTitle: "Home carousel & featured rewards scope",
  scopeDesc: "By default only CEX / Chain DEX / Crypto Casino (43 sites); Fun Web is not included in the carousel or featured rewards. Changes take effect on the site as soon as you save — no redeploy needed. The carousel subtitle is the copy key home.partnersSub (a {count} template, filled with the live count of carousel platforms, currently 43); after changing the scope the number follows automatically. To change the subtitle copy, edit it under Site Copy → home.",
  scopeCarouselLabel: "Categories in the Partners carousel",
  scopeFeaturedLabel: "Categories in featured rewards",
  scopeCarouselSummary: (list: string[]) => (list.length === 0 ? "The carousel currently shows no platforms (the carousel is hidden)." : `The carousel currently includes ${list.join(", ")}.`),
  scopeFeaturedNote: "This switch does not affect each Fun Web site's own rewards on its detail page; when there is no valid reward, the whole featured section is hidden.",
  saveScope: "Save carousel & rewards scope",
  unsavedChanges: "Unsaved changes.",
  saved: "Saved.",
  okScopeSaved: "Home carousel & featured rewards scope saved — live on the site now (audit-logged).",
  brandListTitle: "Brand theme",
  brandColSetting: "Setting",
  brandColValue: "Value",
  brandTitle: "Brand & logo",
  brandUploadNote: "Direct upload is not supported yet: it needs R2 object storage. Put the file under public/brand/ or on an external image host first, then enter an http(s) URL or a site path; the format is checked on save.",
  logoUrlLabel: "Logo URL (blank = default logo)",
  logoUrlHint: "Put the logo under public/brand/ and enter a relative path, or use an https link; the animation is an orbiting star ring, see components/Logo.tsx",
  logoDarkLabel: "Brand page dark horizontal logo URL (for light backgrounds; blank = /brand/logo-dark.svg)",
  logoDarkHint: "Second image on the brand page; put the file under public/brand/ and enter a relative path, or use an https link",
  logoIconLabel: "Brand page standalone icon URL (blank = /brand/logo-icon.svg)",
  logoIconHint: "Third image on the brand page",
  faviconLabel: "Favicon URL (blank = /brand/favicon.svg)",
  faviconHint: "Fourth image on the brand page, also the browser tab icon; this site has no public/favicon.ico, so this value is the default",
  urlFormatError: "Must be an http(s) URL or a site path starting with /.",
  logoPreviewAlt: "Logo preview",
  logoDarkPreviewAlt: "Dark logo preview",
  logoIconPreviewAlt: "Icon preview",
  faviconPreviewAlt: "Favicon preview",
  logoPreviewNote: "Logo preview (if it fails to load, no image is shown — check the URL)",
  brandPreviewNote: "Brand asset preview (if an image fails to load it is hidden — check the URL)",
  animToggle: "Logo animation",
  animSpeedLabel: "Animation speed (seconds per loop, 4–30)",
  animSpeedHint: "Default: 10 seconds per loop; honors prefers-reduced-motion and stays still when reduced motion is requested",
  primaryColorLabel: "Brand primary color",
  primaryColorHint: "#RRGGBB; the site's brand purple defaults to #7C5CFF, ice blue #7CC4FF, gold accent #E8B64C",
  buttonStyleLabel: "Button style",
  buttonRounded: "Rounded buttons",
  buttonPill: "Pill buttons",
  buttonSquare: "Square buttons",
  radiusLabel: "Corner radius (px)",
  fontLabel: "Font",
  fontSystem: "System font",
  fontSans: "Sans-serif",
  fontSerif: "Serif",
  langTitle: "Language auto-adapt (V3.8 §4)",
  langDesc: "Language is decided only by the browser language, never by IP; once a user switches manually, that choice wins permanently. These four items are already in effect (unified in G2): with auto-adapt off, the root path goes straight to the default language; a disabled browser language falls back to the fallback language; the switcher only shows enabled languages; the old standalone keys default_locale / fallback_locale are retired and no longer read.",
  defaultLangLabel: "Default language (when nothing else applies)",
  autoAdaptLabel: "Auto-adapt switch",
  fallbackLangLabel: "Fallback language",
  enabledLangLabel: "Enabled languages (9)",
  communityLangNote: "Fun Community only ships zh-CN and en; other languages fall back to en automatically, with a one-time notice.",
  clearLangMemoryNote: "Clearing saved language choices (restore auto-detect): a user's manual switch is stored in the jb8-locale cookie and account preferences. A global clear changes user data, so it needs coordinator approval and must run server-side; this page offers no one-click clear, to avoid deleting user preferences by mistake.",
  saveBrand: "Save brand & language settings",
  unsavedBrand: "Unsaved changes (you'll be warned before leaving).",
  errAnimSpeed: "Logo animation speed must be 4–30 seconds per loop.",
  errPrimaryColor: "Brand primary color must be #RRGGBB.",
  errUrlFormat: (label: string) => `${label} must be an http(s) URL or a site path starting with /.`,
  urlLabels: {
    logo: "Logo URL",
    dark: "Dark logo URL",
    icon: "Standalone icon URL",
    favicon: "Favicon URL",
  },
  okBrandSaved: "Brand theme & language settings saved — effective site-wide (audit-logged).",
};


/* wave ③ B 批 communities：社区生态页（app/admin/communities/page.tsx）。 */

const COMMUNITIES_ZH: AdminDict["communities"] = {
  title: "社区生态",
  intro: "管理社区入口的账号链接、图标、排序、启用与备注。当前启用五家：Telegram（真实链接）、YouTube / X / WhatsApp / Threads（官方首页占位链接，待替换为官方账号链接）；TikTok 保持禁用。启用前须先配置官方社区链接；未配置链接时前台不展示为已开通。",
  introShort: "管理社区入口的账号链接、图标、排序、启用与备注。当前启用五家：Telegram（真实链接）、YouTube / X / WhatsApp / Threads（官方首页占位链接，待替换为官方账号链接）；TikTok 保持禁用。",
  loadFailed: "加载失败",
  configured: "已配置",
  notConfigured: "未配置",
  enabled: "启用",
  disabled: "停用",
  placeholderLink: "占位链接",
  unsaved: "未保存",
  circlePreview: "圆形预览",
  noteConfigured: "已配置官方链接，前台按排序展示。",
  noteNotConfigured: "未配置链接：前台不展示为已开通。",
  officialUrlLabel: "官方链接",
  urlPlaceholder: "https://（留空 = 未配置）",
  urlFormatShort: "链接格式不正确：须为 http(s) 开头的完整 URL。",
  noteLabel: "备注（后台可见；占位链接须注明“占位”、待替换）",
  notePlaceholder: "例如：占位链接：平台官方首页，待替换为 JB8.ai 官方账号链接",
  testLinkBtn: "测试链接",
  testing: "测试中…",
  openNewTab: "在新标签页打开 ↗",
  uploadIcon: "上传 / 替换图标",
  restoreDefaultIcon: "恢复默认图标",
  iconHint: "图标建议 SVG/PNG 方形，≤ 500 KB；自定义图标以 data URL 存入数据库。",
  save: "保存",
  cancel: "取消",
  saving: "保存中…",
  emptyTitle: "暂无社区入口",
  emptyDesc: "D1 communities 表中没有记录，请检查数据库种子数据。",
  previewTitle: "前台预览（PC / H5）",
  previewDesc: "预览基于当前编辑内容（未保存也会显示），只显示有有效链接且已启用的入口；未配置的社区不出现。",
  previewPc: "PC 端（换行展示）",
  previewH5: "H5 端（375px 横向滑动）",
  previewEmptyTitle: "暂无已开通的社区入口",
  previewEmptyDesc: "配置官方链接并启用后，这里会显示前台预览。",
  logTitle: "操作记录（本次会话）",
  logDesc: "社区入口的保存 / 移动 / 链接测试记录；完整审计日志见权限日志模块。",
  viewAuditLog: "查看全部审计日志 →",
  logEmptyTitle: "暂无操作记录",
  logEmptyDesc: "本次会话暂无操作记录。",
  footerNote: "官方社区链接由管理员填入，未配置前保持“未配置”，不得硬编码未经核实的地址。YouTube / X / WhatsApp / Threads 当前为官方首页占位链接（2026-11-28 用户授权占位），须由用户后期替换为 JB8.ai 官方账号链接；占位期间不得在前台宣称为官方账号。保存后首页立即同步：首页每次请求实时读取 D1，刷新首页即可看到变化，无需重新部署。",
  testNoUrl: "未配置链接，无法测试。",
  testOk: "已收到响应，链接可达（跨域下仅做可达性探测）。",
  testFailed: "请求失败：链接可能无法访问，请在新标签页中打开确认。",
  iconMustBeImage: "图标须为图片文件（建议 SVG/PNG，方形）。",
  iconTooLarge: "图标文件过大（须 ≤ 500 KB），请压缩后重试。",
  iconReadFailed: "读取图标文件失败，请重试。",
  cancelAllLog: "取消全部未保存的更改",
  urlFormatErr: (name: string) => `${name} 链接格式不正确：须为 http(s) 开头的完整 URL，留空表示未配置。`,
  enableNeedsUrl: (name: string) => `${name} 启用前须先配置官方社区链接。`,
  saved: (name: string) => `${name} 已保存。保存后刷新首页即可同步（首页每次请求实时读取 D1，无需重新部署）。`,
  savedLog: (name: string, url: string, enabled: boolean, sort: string) =>
    `保存 ${name}：链接 ${url || "未配置"}，${enabled ? "启用" : "停用"}，排序 ${sort}`,
  savedAll: (count: number) => `已保存 ${count} 个社区入口。`,
  savedAllLog: (count: number) => `批量保存 ${count} 个社区入口`,
  moved: (name: string, up: boolean) => `${name} 已${up ? "上移" : "下移"}，排序已保存。`,
  movedLog: (name: string, up: boolean, other: string) =>
    `移动 ${name} ${up ? "上移" : "下移"}（与 ${other} 交换排序）`,
  testLogOk: (name: string) => `测试链接 ${name}：可达`,
  testLogFail: (name: string) => `测试链接 ${name}：本次探测未通`,
  iconLoaded: (name: string) => `${name} 图标已读入，点击“保存”后生效。`,
  iconPreviewAlt: (name: string) => `${name} 图标预览`,
  sortLabel: (sort: string) => `排序 ${sort}`,
  moveUpAria: (name: string) => `${name} 上移`,
  moveDownAria: (name: string) => `${name} 下移`,
  cancelChanges: (count: number) => `取消更改（${count}）`,
  saveAllChanges: (count: number) => `保存全部更改（${count}）`,
};

const COMMUNITIES_EN: AdminDict["communities"] = {
  title: "Community",
  intro: "Manage community entries: account links, icons, sort order, enabled state, and notes. Five are currently enabled: Telegram (real link), YouTube / X / WhatsApp / Threads (official-homepage placeholder links, to be replaced with official account links); TikTok stays disabled. Configure the official community link before enabling; an entry without a link is not shown on the site as live.",
  introShort: "Manage community entries: account links, icons, sort order, enabled state, and notes. Five are currently enabled: Telegram (real link), YouTube / X / WhatsApp / Threads (official-homepage placeholder links, to be replaced with official account links); TikTok stays disabled.",
  loadFailed: "Failed to load",
  configured: "Configured",
  notConfigured: "Not configured",
  enabled: "Enabled",
  disabled: "Disabled",
  placeholderLink: "Placeholder link",
  unsaved: "Unsaved",
  circlePreview: "Round preview",
  noteConfigured: "Official link configured; shown on the site in sort order.",
  noteNotConfigured: "No link configured: not shown on the site as live.",
  officialUrlLabel: "Official link",
  urlPlaceholder: "https:// (leave empty = not configured)",
  urlFormatShort: "Invalid link format: must be a full URL starting with http(s).",
  noteLabel: "Note (admin-only; placeholder links must be marked \u201cplaceholder\u201d and pending replacement)",
  notePlaceholder: "e.g. Placeholder link: official homepage, to be replaced with the JB8.ai official account link",
  testLinkBtn: "Test link",
  testing: "Testing\u2026",
  openNewTab: "Open in new tab \u2197",
  uploadIcon: "Upload / replace icon",
  restoreDefaultIcon: "Restore default icon",
  iconHint: "Icons should be square SVG/PNG, \u2264 500 KB; custom icons are stored in the database as data URLs.",
  save: "Save",
  cancel: "Cancel",
  saving: "Saving\u2026",
  emptyTitle: "No community entries",
  emptyDesc: "No records in the D1 communities table; check the database seed data.",
  previewTitle: "Site preview (PC / H5)",
  previewDesc: "Preview reflects your current edits (including unsaved ones) and only shows entries with a valid link that are enabled; unconfigured communities are hidden.",
  previewPc: "PC (wraps to multiple lines)",
  previewH5: "H5 (375px horizontal scroll)",
  previewEmptyTitle: "No live community entries",
  previewEmptyDesc: "Configure an official link and enable the entry, and the site preview will appear here.",
  logTitle: "Activity log (this session)",
  logDesc: "Save / move / link-test records for community entries; see the audit log module for the full audit trail.",
  viewAuditLog: "View full audit log \u2192",
  logEmptyTitle: "No activity yet",
  logEmptyDesc: "No activity in this session yet.",
  footerNote: "Official community links are entered by an admin; until configured they stay \u201cNot configured\u201d \u2014 never hard-code an unverified address. YouTube / X / WhatsApp / Threads currently use official-homepage placeholder links (placeholder use authorized by the user on 2026-11-28) and must later be replaced with JB8.ai official account links; while placeholders are in use, they must not be presented on the site as official accounts. Saving syncs to the homepage immediately: the homepage reads D1 on every request, so refresh the homepage to see the change \u2014 no redeploy needed.",
  testNoUrl: "No link configured; nothing to test.",
  testOk: "Got a response; the link is reachable (cross-origin reachability probe only).",
  testFailed: "Request failed: the link may be unreachable \u2014 please open it in a new tab to confirm.",
  iconMustBeImage: "Icon must be an image file (square SVG/PNG recommended).",
  iconTooLarge: "Icon file is too large (must be \u2264 500 KB); compress it and retry.",
  iconReadFailed: "Failed to read the icon file; please retry.",
  cancelAllLog: "Discarded all unsaved changes",
  urlFormatErr: (name: string) => `${name}: invalid link format \u2014 must be a full URL starting with http(s); leave empty if not configured.`,
  enableNeedsUrl: (name: string) => `Configure the official community link for ${name} before enabling it.`,
  saved: (name: string) => `${name} saved. Refresh the homepage to sync (the homepage reads D1 on every request; no redeploy needed).`,
  savedLog: (name: string, url: string, enabled: boolean, sort: string) =>
    `Saved ${name}: link ${url || "Not configured"}, ${enabled ? "Enabled" : "Disabled"}, sort ${sort}`,
  savedAll: (count: number) => `Saved ${count} community entries.`,
  savedAllLog: (count: number) => `Batch-saved ${count} community entries`,
  moved: (name: string, up: boolean) => `${name} moved ${up ? "up" : "down"}; sort order saved.`,
  movedLog: (name: string, up: boolean, other: string) =>
    `Moved ${name} ${up ? "up" : "down"} (swapped sort order with ${other})`,
  testLogOk: (name: string) => `Tested link ${name}: reachable`,
  testLogFail: (name: string) => `Tested link ${name}: probe did not reach it`,
  iconLoaded: (name: string) => `${name} icon loaded; takes effect after you click \u201cSave\u201d.`,
  iconPreviewAlt: (name: string) => `${name} icon preview`,
  sortLabel: (sort: string) => `Sort ${sort}`,
  moveUpAria: (name: string) => `Move ${name} up`,
  moveDownAria: (name: string) => `Move ${name} down`,
  cancelChanges: (count: number) => `Discard changes (${count})`,
  saveAllChanges: (count: number) => `Save all changes (${count})`,
};

/* wave ④ SEO：8 页分区（app/admin/seo/**）。 */

const SEO_ZH: AdminDict["seo"] = {
  main: {
    title: "SEO 管理",
    intro: "10 种语言（zh-CN / zh-TW / en / ko / ja / ar / th / es / fr / ru，阿拉伯语需完整 RTL 支持）的翻译任务与术语表。多语言覆盖导航、按钮、平台详情、广告文案、趣站、资讯、SEO 元数据；支持语言兜底和人工校对。",
    glossaryRequired: "术语为必填。",
    statusFilterLabel: "任务状态",
    targetFilterLabel: "目标语言",
    all: "全部",
    statsStatusTitle: "翻译任务状态分布",
    statsStatusSource: "来源：translation_jobs · 全量任务按状态分组",
    statsLocaleTitle: "各语言任务量",
    statsLocaleSource: "来源：translation_jobs · 全量任务按目标语言分组",
    donutCenter: "任务",
    colObject: "对象",
    colField: "字段",
    colLocales: "源语言 → 目标语言",
    colSourceText: "源文",
    colTranslatedText: "译文",
    colStatus: "状态",
    colTime: "时间",
    colActions: "操作",
    retry: "重试",
    retrying: "重试中…",
    retryRequestFailed: "重试请求失败",
    noJobs: "暂无翻译任务。",
    jobsDesc: "失败任务可点“重试”重新调翻译服务；已人工校对（reviewed）的译文绝不被自动翻译覆盖。",
    glossaryDesc: "可增删改，改动记审计。术语本身是主键，不可改名（改名请删旧建新）；取消“受保护”后翻译时该词不再强制保留原文。",
    newTerm: "新术语",
    noteLabel: "说明",
    notePlaceholder: "如：专有名词，翻译时不得改动",
    termPlaceholder: "如 BTC",
    protectedLabel: "受保护",
    saveEdit: "保存修改",
    addTerm: "新增术语",
    cancel: "取消",
    colTerm: "术语",
    colProtected: "受保护",
    colNote: "说明",
    edit: "编辑",
    del: "删除",
    noGlossary: "暂无术语。",
    yes: "是",
    no: "否",
    modulesTitle: "SEO 情报七模块",
    modulesDesc: "竞品情报（免费部分）七个独立模块入口。",
    enter: "进入 →",
    langsTitle: "十语言与 SEO（hreflang / sitemap）",
    langsDesc: "语言体现在路径里（/zh-CN、/en 等），分享链接带语言路径；搜索引擎按 hreflang 抓取各语言版本；阿拉伯语完整 RTL。",
    fallbackNote: "翻译状态：有人工翻译的显示人工翻译，没有的走自动翻译 + 回退（平台内容只回退英文并标注“机器翻译”，绝不悄悄回退中文；回退规则见 lib/rewards.ts 与 lib/completeness.ts）。逐语言编辑与回退在「内容编辑 → 全站文案」中按语言逐条改；元信息（标题/描述）随各语言文案发布同步。",
    jobsTitle: (total: number) => `翻译任务（共 ${total} 条）`,
    glossaryTitle: (count: number) => `术语表（受保护术语，翻译时不得改动，共 ${count} 条）`,
    editTerm: (term: string) => `编辑术语：${term}（术语名不可改）`,
    glossaryUpdated: (term: string) => `术语「${term}」已更新（已记审计）。`,
    glossaryAdded: (term: string) => `术语「${term}」已新增（已记审计）。`,
    confirmDeleteGlossary: (term: string) => `确定删除术语「${term}」吗？删除后翻译时不再保护该词（改动记审计）。`,
    glossaryDeleted: (term: string) => `术语「${term}」已删除（已记审计）。`,
    retrySuccess: (status: string) => `翻译任务已重试成功（状态：${status}）。`,
    retryFailed: (status: number) => `重试失败（HTTP ${status}）`,
    jobStatusLabels: {
      pending: "待处理",
      done: "已完成",
      failed: "失败",
      reviewed: "已校对",
    },
    moduleTitles: {
      engines: "搜索引擎监控",
      keywords: "关键词库",
      competitors: "竞品域名库",
      "competitor-articles": "竞品文章分析",
      originality: "原创检测",
      opportunities: "内容机会推荐",
      rankings: "排名报表",
    },
    moduleDescs: {
      engines: "七家引擎数据源状态、成本与健康度",
      keywords: "关键词与语言 × 引擎目标矩阵",
      competitors: "竞品域名画像与标注",
      "competitor-articles": "竞品文章结构与覆盖对比",
      originality: "发布前原创关与人工复核",
      opportunities: "竞品缺口选题与大纲",
      rankings: "排名总表、位移与成本报表",
    },
  },
  keywords: {
    title: "关键词库",
    intro: "关键词库（复用 cms_article_keywords，与文章关键词管理同源）；每词按语言 × 引擎矩阵展开监控目标。搜索量/难度未回填前显示“待实测”，不编数字。",
    generateTargets: "生成目标行",
    generating: "生成中…",
    exportCsv: "导出 CSV",
    created: "关键词已创建。",
    updated: "关键词已更新。",
    statusUpdated: "关键词状态已更新。",
    deleted: "关键词已删除。",
    exported: "关键词已导出 CSV。",
    addTitle: "新增关键词",
    keywordLabel: "关键词",
    languageLabel: "语言",
    categoryLabel: "分类",
    volumeLabel: "搜索量备注",
    difficultyLabel: "难度备注",
    notePlaceholder: "如：高 / 中 / 低",
    addBtn: "新增关键词",
    saveEdit: "保存修改",
    cancel: "取消",
    filterLanguage: "语言",
    all: "全部",
    pendingValue: "待实测",
    listDesc: "搜索量/难度只记定性备注；量未回填时显示“待实测”。",
    loading: "加载中…",
    emptyTitle: "暂无关键词",
    emptyDescFiltered: "该语言暂无关键词（词库待补齐）。",
    emptyDescGeneral: "关键词库为空。",
    colKeyword: "关键词",
    colLanguage: "语言",
    colCategory: "分类",
    colVolume: "搜索量",
    colDifficulty: "难度",
    colStatus: "状态",
    colMatrix: "目标矩阵",
    colActions: "操作",
    expand: "展开目标",
    collapse: "收起",
    edit: "编辑",
    del: "删除",
    changeStatus: "改状态",
    matrixTitle: "目标矩阵展开",
    matrixDesc: "该词按所属语言的引擎矩阵生成的监控目标组合（引擎 × 国家 × 语言 × 设备，桌面端先行）。",
    generateForKeyword: "为该词生成目标行",
    noMatrix: "该语言暂无矩阵定义。",
    colEngine: "引擎",
    colCountry: "国家",
    colMatrixLanguage: "语言",
    colDevice: "设备",
    colDepth: "深度",
    colFrequency: "频率",
    colNote: "备注",
    deviceNoDimension: "desktop（无设备维度）",
    noteNotConnected: "未接入",
    noteNoDevice: "无设备维度",
    koNote: "ko Naver 行：无设备维度（device 仍记 desktop，报表标注不支持，不伪造设备分排名）。",
    jaNote: "ja yahoo_jp 行：未接入（目标行生成但 enabled=0；ja 先用 Google + Bing 覆盖）。",
    confirmDelete: (keyword: string) => `删除关键词「${keyword}」？删除后其监控目标行不再生成，已有目标行须另行处理。`,
    confirmGenerateOne: () => "为关键词生成监控目标行吗？已存在的目标行会跳过（不重复生成），该操作记审计日志。",
    confirmGenerateAll: () => "为全部启用（active）关键词生成监控目标行吗？已存在的目标行会跳过（不重复生成），该操作记审计日志。",
    targetsGenerated: (created: number, skipped: number) => `目标行已生成：新建 ${created} 行，跳过 ${skipped} 行（已存在）。`,
    editTitle: (keyword: string) => `编辑关键词：${keyword}`,
    listTitle: (total: number) => `关键词（共 ${total} 条）`,
    pendingLabel: (locale: string) => `${locale}（词库待补齐）`,
    pendingBankNote: (locale: string) => `${locale} 词库待补齐：现状库无该语言词，待按词库规则补齐（每语言组 6 主题 × 5 词）后生成目标行。`,
    matrixSummary: (keyword: string, locale: string, count: number, engines: string[], country: string) =>
      `关键词「${keyword}」（${locale}）共 ${count} 个组合：${engines.join("、")}，国家 ${country}，设备 desktop，深度 TOP10，频率 weekly。`,
    statusLabels: {
      active: "启用",
      paused: "暂停",
      archived: "归档",
    },
    matrixNotes: {
      ko: "Naver 行无设备维度",
      ja: "yahoo_jp 行未接入（enabled=0）",
      ru: "一期只接 Google、Bing；Yandex 不接",
    },
  },
  rankings: {
    title: "排名报表",
    intro: "关键词 × 引擎的最新排名、TOP 50/20/10/3 位移事件与服务商成本。无数据处显示“—”，不编造排名。",
    source: "快照（seo_snapshots）与服务商用量（seo_provider_usage）",
    trigger: "手动触发快照",
    triggering: "触发中…",
    exportRankings: "导出排名 CSV",
    noEngineStats: "暂无分引擎统计（还没有目标行或快照）。",
    avgRank: "平均排名",
    top10Share: "TOP10 占比",
    rankingsTitle: "排名总表",
    rankingsDesc: "当前排名为最近一次快照的 JB8.ai 位置；未进 TOP depth 显示“—”。",
    engineFilter: "引擎",
    languageFilter: "语言",
    keywordFilter: "关键词",
    keywordPlaceholder: "按关键词筛选…",
    allEngines: "全部引擎",
    allLanguages: "全部语言",
    colKeyword: "关键词",
    colEngine: "引擎",
    colLocaleCountry: "语言 / 国家",
    colDevice: "设备",
    colLastPosition: "最近排名",
    colLastChecked: "最近快照",
    emptyRankings: "暂无排名数据",
    emptyRankingsDesc: "还没有目标行或快照；先在关键词库生成目标行，再手动触发快照。",
    goKeywords: "去关键词库生成目标行",
    movementsTitle: "位移时间线",
    movementsDesc: "与上次快照对比，进入 / 跌出 TOP 50 / 20 / 10 / 3 的事件。",
    colTime: "时间",
    colThreshold: "档位",
    colDirection: "方向",
    colFromTo: "从 → 到",
    directionEnter: "进入",
    directionExit: "跌出",
    emptyMovements: "暂无位移事件",
    emptyMovementsDesc: "需要同一目标至少两次快照才能对比；或最近两次快照排名档位无变化。",
    costsTitle: "成本报表",
    costsDesc: "按服务商 / 日期汇总的调用量与费用（日汇总 2 位小数）。",
    exportCosts: "导出成本 CSV",
    totalCallsPrefix: "总调用",
    totalCallsSuffix: "次",
    totalCost: "总费用",
    colProvider: "服务商",
    colDate: "日期",
    colCalls: "调用量",
    colCost: "费用",
    emptyCosts: "暂无成本记录",
    emptyCostsDesc: "还没有产生过快照调用。",
    confirmTrigger: () => "手动触发全部已启用目标的快照？将按各目标的服务商计费（免费额度内为 $0）。",
    triggerDone: (ok: number, skipped: number, total: number) => `快照触发完成：成功 ${ok} 个，未接入跳过 ${skipped} 个，共 ${total} 个目标。`,
    statLine: (targets: number, ranked: number, top10: number) => `目标 ${targets} · 已排 ${ranked} · TOP10 ${top10}`,
  },
  engines: {
    title: "搜索引擎监控",
    intro: "七家搜索引擎的数据源状态、成本与健康度。未接入明确展示，不伪造；手动点查为探针任务，不计入快照。",
    selectProviderFirst: "请先选择要切换到的服务商。",
    testFailed: "连通性测试失败",
    loading: "加载中…",
    enginesTitle: "引擎（7 家）",
    enginesDesc: "官方状态、主服务商、切换与连通性测试。切换只改配置行，下一次快照即生效。",
    noEngines: "暂无引擎",
    noEnginesDesc: "seo_engines 种子行未就绪，请先执行迁移 061。",
    phase2Suffix: " · 二期",
    mainProvider: "主服务商：",
    switchLabel: "切换服务商",
    selectPlaceholder: "请选择",
    switchBtn: "切换",
    testBtn: "连通性测试",
    testing: "测试中…",
    providersTitle: "服务商",
    providersDesc: "用量为当月汇总（seo_provider_usage 日汇总）；免费额度内费用为 $0。连续失败 3 次自动停用并标红。",
    noProviders: "暂无服务商",
    noProvidersDesc: "seo_providers 种子行未就绪，请先执行迁移 061。",
    colProvider: "服务商",
    colKind: "类型",
    colStatus: "状态",
    colUsage: "本月调用 / 免费额度",
    colCost: "本月费用",
    colLastError: "最近失败",
    colActions: "操作",
    enableBtn: "启用",
    disableBtn: "停用",
    faultTitle: "故障区",
    faultDesc: "失败或不稳定的服务商，已标红；点“重试连接”重新跑连通性测试。",
    retryConnection: "重试连接",
    retryNoEngine: "该服务商未被任何引擎使用，无法探针",
    footnote: "说明：DataForSEO / SerpApi 为付费源，一期不接，切换时直接拒绝；Yahoo! JAPAN / Yandex 本期状态为未接入 / 二期待接入。",
    noErrorDetail: "连续失败",
    confirmSwitch: (engine: string, provider: string) => `确定把 ${engine} 的服务商切换为 ${provider} 吗？切换后下一次快照即生效（改动记审计）。`,
    switched: (engine: string, provider: string) => `${engine} 已切换服务商至 ${provider}（已记审计）。`,
    confirmEnableProvider: (name: string) => `确定启用服务商 ${name} 吗？启用后该服务商的全部监控目标行同步启用（改动记审计）。`,
    confirmDisableProvider: (name: string) => `确定停用服务商 ${name} 吗？停用后该服务商的全部监控目标行同步停用（改动记审计）。`,
    providerEnabled: (name: string) => `服务商 ${name} 已启用（已记审计）。`,
    providerDisabled: (name: string) => `服务商 ${name} 已停用（已记审计）。`,
    confirmTest: (engine: string) => `对 ${engine} 跑一次连通性测试（探针关键词 test，不计入快照）？预估费用：$0（免费额度内）。`,
    testResult: (engine: string, status: string, error: string) => `${engine} 连通性：${status}${error ? `（${error}）` : ""}。预估费用：$0。`,
    consecutiveFailures: (n: number) => `（连续失败 ${n} 次）`,
    faultLine: (name: string, status: string, error: string, fails: number) => `${name}（${status}）：${error}，连续失败 ${fails} 次`,
    statusLabels: {
      connected: "已接入",
      not_connected: "未接入",
      retired: "已退役",
      not_applicable: "不适用",
      degraded: "不稳定",
      failed: "故障",
      pending_phase2: "二期待接入",
    },
  },
  competitors: {
    title: "竞品域名库",
    intro: "从快照 TOP50 自动提取的竞品域名 + 手动添加；标注后排除的域名不再进入分析与机会计算。",
    source: "快照明细（seo_snapshot_items）与域名库（seo_competitor_domains）",
    domainRequired: "域名为必填。",
    addTitle: "手动添加域名",
    addDesc: "裸域名格式，如 example.com；重复域名返回 409。",
    domainLabel: "域名",
    domainPlaceholder: "example.com",
    labelLabel: "标注",
    notesLabel: "备注",
    notesPlaceholder: "来源 / 备注…",
    addBtn: "添加域名",
    listTitle: "域名列表",
    listDesc: "出现次数为快照中出现的总次数；平均排名为空时显示“—”。",
    statusFilter: "状态",
    allStatuses: "全部状态",
    statusActive: "启用中",
    statusInactive: "已停用",
    searchLabel: "搜索域名",
    searchPlaceholder: "按域名搜索…",
    colDomain: "域名",
    colLabel: "标注",
    colAppearances: "出现次数",
    colAvgPosition: "平均排名",
    colArticles: "文章数",
    colFirstSeen: "首次出现",
    colStatus: "状态",
    colActions: "操作",
    detailBtn: "详情",
    emptyTitle: "暂无竞品域名",
    emptyDesc: "快照触发后 TOP50 中的非 JB8 域名会自动入库；也可手动添加。",
    closeDetail: "关闭详情",
    editNotesLabel: "备注 / 排除理由",
    excludeReasonPlaceholder: "排除理由（必填）",
    notesPlaceholderEdit: "备注…",
    saveLabel: "保存标注",
    colArticleTitle: "文章标题",
    colUrl: "URL",
    colWordCount: "字数",
    colFirstKeyword: "首次关键词",
    colFetchedAt: "抓取时间",
    emptyDetailTitle: "该域名暂无入库文章",
    emptyDetailDesc: "文章库为空时只显示域名画像。",
    statusEnabled: "启用",
    statusDisabled: "停用",
    excludeReasonRequired: "标注为排除时须填写理由。",
    labelAll: "全部标注",
    domainAdded: (domain: string) => `域名「${domain}」已添加。`,
    labelUpdated: (domain: string) => `域名「${domain}」标注已更新（已记审计）。`,
    detailTitle: (domain: string) => `域名详情：${domain}`,
    detailDesc: (firstSeen: string, appearances: number, articles: number) => `首次出现 ${firstSeen} · 出现 ${appearances} 次 · 文章 ${articles} 篇`,
    labelLabels: {
      competitor: "直接竞品",
      official: "官方",
      content_farm: "内容农场",
      excluded: "已排除",
    },
  },
  competitorArticles: {
    title: "竞品文章分析",
    intro: "竞品文章的结构化拆解（标题 / 描述 / H1–H3 结构 / 主题 / 图片清单 / 内外链），只参考结构与事实，不复制文字、不存整页正文。",
    source: "竞品文章库（seo_competitor_articles）",
    refreshBtn: "重新拉取结构",
    refreshed: "已重新拉取结构。",
    refreshFailed: "刷新失败",
    refreshNotConnected: "未接入：无服务商凭证，仅可查看已入库的结构化字段",
    listTitle: "文章列表",
    listDesc: "按域名 / 关键词 / 主题筛选。",
    domainIdLabel: "域名 ID",
    domainIdPlaceholder: "按域名 ID 筛选…",
    domainFilterLabel: "域名",
    allDomains: "全部域名",
    keywordLabel: "关键词",
    keywordPlaceholder: "按首次关键词筛选…",
    topicLabel: "主题",
    topicPlaceholder: "按主题筛选…",
    colTitle: "标题",
    colDomain: "域名",
    colWordCount: "字数",
    colFirstKeyword: "首次关键词",
    colFetchedAt: "抓取时间",
    colActions: "操作",
    detailBtn: "详情",
    emptyTitle: "暂无竞品文章",
    emptyDesc: "文章由快照 TOP 结果与人工入库沉淀；当前筛选下没有记录。",
    closeDetail: "关闭详情",
    headingsTitle: "H1–H3 结构树",
    noHeadings: "暂无标题结构。",
    topicsTitle: "主题标签",
    descTitle: "描述",
    imagesTitle: "图片清单（URL + alt，不存图本身）",
    noImages: "暂无图片。",
    compareTitle: "覆盖对比（同关键词的其他竞品文章）",
    noPeers: "同关键词下暂无其他竞品文章可对比。",
    comparePrefix: "对照：",
    detailTitle: (title: string) => `文章详情：${title}`,
    metaLine: (wordCount: string, keyword: string, fetchedAt: string) => `字数 ${wordCount} · 首次关键词 ${keyword} · 抓取时间 ${fetchedAt}`,
    internalLinks: (n: number) => `内链（${n}）`,
    externalLinks: (n: number) => `外链（${n}）`,
    peerWords: (n: number) => `（${n} 字）`,
    compareNote: (topics: string) => `对比口径：本篇文章的主题标签为 ${topics}；上表为同一首次关键词下的其他竞品文章，供判断覆盖缺口时参考。`,
  },
  opportunities: {
    title: "内容机会推荐",
    intro: "把竞品缺口变成可执行的选题与大纲。先行版两类缺口：未回答问题、不完整的品牌测评；采纳后进选题库，丢弃须填理由。",
    gapFilter: "缺口类型",
    statusFilter: "状态",
    all: "全部",
    dropReasonRequired: "丢弃须填写理由。",
    listDesc: "每行显示缺口类型、建议选题标题、机会评分与来源。",
    loading: "加载中…",
    emptyTitle: "暂无机会",
    emptyDesc: "尚未跑出缺口分析结果；先跑快照与竞品入库，再跑缺口分析。",
    colGap: "缺口类型",
    colTitle: "建议选题",
    colScore: "评分",
    colStatus: "状态",
    colSource: "来源",
    colActions: "操作",
    collapse: "收起",
    detailBtn: "详情",
    detailTitle: "机会详情",
    outlineTitle: "原创大纲（H2 结构）",
    sourcesTitle: "来源清单",
    adoptBtn: "采纳（生成选题）",
    dropReasonLabel: "丢弃理由（必填）",
    dropReasonPlaceholder: "如：与现有选题重复 / 缺口已不存在",
    dropBtn: "丢弃",
    confirmAdopt: (title: string) => `确定采纳机会「${title}」吗？将生成选题库行（status='idea'），进入原有选题流程。`,
    adopted: (title: string, topicId: string) => `已采纳「${title}」，选题 ID：${topicId}（已记审计）。`,
    confirmDrop: (title: string, reason: string) => `确定丢弃机会「${title}」吗？理由：${reason}`,
    dropped: (title: string) => `已丢弃「${title}」（已记审计）。`,
    listTitle: (total: number) => `机会列表（共 ${total} 条，按评分排序）`,
    detailDesc: (gap: string, score: number) => `缺口证据与大纲预览（${gap}，评分 ${score}）。`,
    detailMeta: (source: string, status: string, topic: string) => `来源：${source} · 状态：${status}${topic ? ` · 选题：${topic}` : ""}`,
    gapLabels: {
      unanswered_question: "未回答问题",
      missing_data: "缺少的数据",
      missing_regional_guide: "缺少的地区指南",
      incomplete_review: "不完整的品牌测评",
    },
    statusLabels: {
      new: "待处理",
      adopted: "已采纳",
      dropped: "已丢弃",
    },
  },
  originality: {
    title: "原创检测",
    intro: "发布前的最后一道原创关：竞品文字相似度与自有重复度自动检测，中风险须人工复核，高风险/拦截不得放行。",
    source: "seo_originality_checks（migration-061）",
    thresholdNote: "。阈值均为初值待校准（v1-initial），以实测语料校准后定终值。",
    phase2Note: "。第 3–5 项（结构相似度 / 来源核验 / 图片版权检查）为二期实现，一期人工清单先行。",
    selectRecordFirst: "请先选择一条检测记录",
    reviewApproved: "复核通过已记录",
    reviewRejected: "驳回已记录，文章需修改后重新检测",
    queueTitle: "检测队列",
    queueDesc: "待审（in_review）文章按语言逐篇检测；先选语言，再对单篇运行检测。",
    languageLabel: "检测语言",
    runCheck: "运行检测",
    running: "检测中…",
    viewResults: "查看结果",
    emptyQueue: "暂无待审文章",
    emptyQueueDesc: "当前没有 in_review 状态的文章进入检测队列。",
    resultDesc: "五项检测各自的分数、风险等级与命中对照（截断显示）；总体风险取五项最高者。",
    emptyReport: "暂无检测记录",
    emptyReportDesc: "该文章尚未运行过原创检测，请先在队列中运行检测。",
    overallRisk: "总体风险",
    colCheck: "检测项",
    colScore: "分数",
    colRisk: "风险",
    colMatches: "命中对照（截断）",
    colThreshold: "阈值",
    comparePrefix: "对照：",
    thresholdDefault: "初值待校准",
    reviewTitle: "人工复核",
    reviewDesc: "中风险须人工复核通过后才能发布；高风险/拦截只能驳回，不得人工放行；驳回须填写理由。",
    recordLabel: "检测记录",
    verdictLabel: "复核结论",
    verdictApproved: "通过",
    verdictRejected: "驳回",
    commentLabel: "复核意见",
    requiredSuffix: "（必填）",
    commentPlaceholder: "填写复核理由；驳回时必填",
    submitReview: "提交复核",
    confirmReview: (verdict: string) => `确定提交复核结论「${verdict}」吗？提交后不可撤销或修改。`,
    historyTitle: "检测历史",
    historyDesc: "按文章聚合历次检测（分数变化、检测时间）。",
    colLanguage: "语言",
    colCheckedAt: "检测时间",
    colOverallRisk: "总体风险",
    colPassed: "通过",
    passedYes: "通过",
    passedNo: "未通过",
    colArticle: "文章",
    colCategory: "分类",
    colUpdated: "更新时间",
    colActions: "操作",
    checkDone: (slug: string, locale: string) => `检测完成：${slug}（${locale}）`,
    resultTitle: (slug: string) => `检测结果：${slug}`,
    queueTotal: (n: number) => `队列共 ${n} 篇待审文章`,
    checkedAt: (time: string) => `检测于 ${time}`,
    recordOption: (checkType: string, risk: string) => `${checkType}（${risk}）`,
    checkTypeLabels: {
      competitor_text: "竞品文字相似度",
      self_duplication: "自有文章重复度",
      structure: "结构相似度（二期）",
      source: "来源核验（二期）",
      image: "图片版权检查（二期）",
    },
    riskLabels: {
      low: "低风险",
      medium: "中风险",
      high: "高风险",
      block: "拦截",
    },
  },
};


const SEO_EN: AdminDict["seo"] = {
  main: {
    title: "SEO",
    intro: "Translation jobs and glossary for 10 languages (zh-CN / zh-TW / en / ko / ja / ar / th / es / fr / ru; Arabic needs full RTL support). Covers navigation, buttons, platform details, ad copy, fun sites, news and SEO metadata; supports language fallback and human proofreading.",
    glossaryRequired: "A term is required.",
    statusFilterLabel: "Job status",
    targetFilterLabel: "Target language",
    all: "All",
    statsStatusTitle: "Translation jobs by status",
    statsStatusSource: "Source: translation_jobs · all jobs grouped by status",
    statsLocaleTitle: "Translation jobs by language",
    statsLocaleSource: "Source: translation_jobs · all jobs grouped by target language",
    donutCenter: "Jobs",
    colObject: "Object",
    colField: "Field",
    colLocales: "Source → Target",
    colSourceText: "Source text",
    colTranslatedText: "Translation",
    colStatus: "Status",
    colTime: "Time",
    colActions: "Actions",
    retry: "Retry",
    retrying: "Retrying…",
    retryRequestFailed: "Retry request failed",
    noJobs: "No translation jobs yet.",
    jobsDesc: "Failed jobs can be retried to call the translation service again; human-proofread (reviewed) translations are never overwritten by auto-translation.",
    glossaryDesc: "Add, edit or delete; changes are audit-logged. A term is the primary key and cannot be renamed (delete and re-add to rename); once “Protected” is off, the term is no longer forced to stay untranslated.",
    newTerm: "New term",
    noteLabel: "Note",
    notePlaceholder: "e.g. a proper noun — never change in translation",
    termPlaceholder: "e.g. BTC",
    protectedLabel: "Protected",
    saveEdit: "Save changes",
    addTerm: "Add term",
    cancel: "Cancel",
    colTerm: "Term",
    colProtected: "Protected",
    colNote: "Note",
    edit: "Edit",
    del: "Delete",
    noGlossary: "No terms yet.",
    yes: "Yes",
    no: "No",
    modulesTitle: "SEO intelligence: seven modules",
    modulesDesc: "Seven standalone modules for competitor intelligence (free tier).",
    enter: "Go to →",
    langsTitle: "Ten languages & SEO (hreflang / sitemap)",
    langsDesc: "Languages appear in the path (/zh-CN, /en, …) and shared links carry the language path; search engines crawl each language version via hreflang; Arabic gets full RTL.",
    fallbackNote: "Translation status: human translations show where available, otherwise auto-translation with fallback (platform content only falls back to English and is marked “machine translation” — never silently back to Chinese; fallback rules: lib/rewards.ts and lib/completeness.ts). Per-language editing and fallback are done under “Content → Site copy”; meta info (title / description) ships with each language's copy.",
    jobsTitle: (total: number) => `Translation jobs (${total})`,
    glossaryTitle: (count: number) => `Glossary (protected terms, never changed in translation, ${count} total)`,
    editTerm: (term: string) => `Edit term: ${term} (name cannot be changed)`,
    glossaryUpdated: (term: string) => `Term “${term}” updated (audit-logged).`,
    glossaryAdded: (term: string) => `Term “${term}” added (audit-logged).`,
    confirmDeleteGlossary: (term: string) => `Delete term “${term}”? It will no longer be protected in translation (audit-logged).`,
    glossaryDeleted: (term: string) => `Term “${term}” deleted (audit-logged).`,
    retrySuccess: (status: string) => `Translation job retried successfully (status: ${status}).`,
    retryFailed: (status: number) => `Retry failed (HTTP ${status})`,
    jobStatusLabels: {
      pending: "Pending",
      done: "Completed",
      failed: "Failed",
      reviewed: "Proofread",
    },
    moduleTitles: {
      engines: "Search engine monitoring",
      keywords: "Keyword library",
      competitors: "Competitor domains",
      "competitor-articles": "Competitor article analysis",
      originality: "Originality check",
      opportunities: "Content opportunities",
      rankings: "Ranking reports",
    },
    moduleDescs: {
      engines: "Status, cost and health of seven engine data sources",
      keywords: "Keywords and the language × engine target matrix",
      competitors: "Competitor domain profiles and labels",
      "competitor-articles": "Competitor article structure and coverage comparison",
      originality: "Pre-publish originality gate and human review",
      opportunities: "Gap-based topics and outlines from competitors",
      rankings: "Full ranking table, movements and cost reports",
    },
  },
  keywords: {
    title: "Keyword library",
    intro: "Keyword library (reuses cms_article_keywords, same source as article keyword management); each keyword expands into monitoring targets via the language × engine matrix. Search volume / difficulty show “Pending” until filled in — never invented numbers.",
    generateTargets: "Generate target rows",
    generating: "Generating…",
    exportCsv: "Export CSV",
    created: "Keyword created.",
    updated: "Keyword updated.",
    statusUpdated: "Keyword status updated.",
    deleted: "Keyword deleted.",
    exported: "Keywords exported to CSV.",
    addTitle: "Add keyword",
    keywordLabel: "Keyword",
    languageLabel: "Language",
    categoryLabel: "Category",
    volumeLabel: "Search volume note",
    difficultyLabel: "Difficulty note",
    notePlaceholder: "e.g. high / medium / low",
    addBtn: "Add keyword",
    saveEdit: "Save changes",
    cancel: "Cancel",
    filterLanguage: "Language",
    all: "All",
    pendingValue: "Pending",
    listDesc: "Search volume / difficulty are qualitative notes only; unfilled values show “Pending”.",
    loading: "Loading…",
    emptyTitle: "No keywords yet",
    emptyDescFiltered: "No keywords in this language yet (keyword bank pending).",
    emptyDescGeneral: "The keyword library is empty.",
    colKeyword: "Keyword",
    colLanguage: "Language",
    colCategory: "Category",
    colVolume: "Search volume",
    colDifficulty: "Difficulty",
    colStatus: "Status",
    colMatrix: "Target matrix",
    colActions: "Actions",
    expand: "Expand targets",
    collapse: "Collapse",
    edit: "Edit",
    del: "Delete",
    changeStatus: "Change status",
    matrixTitle: "Target matrix",
    matrixDesc: "The monitoring-target combinations (engine × country × language × device, desktop first) this keyword generates under its language matrix.",
    generateForKeyword: "Generate target rows for this keyword",
    noMatrix: "No matrix defined for this language.",
    colEngine: "Engine",
    colCountry: "Country",
    colMatrixLanguage: "Language",
    colDevice: "Device",
    colDepth: "Depth",
    colFrequency: "Frequency",
    colNote: "Note",
    deviceNoDimension: "desktop (no device dimension)",
    noteNotConnected: "Not connected",
    noteNoDevice: "No device dimension",
    koNote: "ko Naver rows: no device dimension (device stays desktop; reports mark it unsupported — no invented per-device rankings).",
    jaNote: "ja yahoo_jp rows: not connected (target rows are generated with enabled=0; ja is covered by Google + Bing for now).",
    confirmDelete: (keyword: string) => `Delete keyword “${keyword}”? Its monitoring target rows will no longer be generated; existing rows need separate handling.`,
    confirmGenerateOne: () => "Generate monitoring target rows for this keyword? Existing rows will be skipped (no duplicates); this is audit-logged.",
    confirmGenerateAll: () => "Generate monitoring target rows for all enabled (active) keywords? Existing rows will be skipped (no duplicates); this is audit-logged.",
    targetsGenerated: (created: number, skipped: number) => `Target rows generated: ${created} created, ${skipped} skipped (already exist).`,
    editTitle: (keyword: string) => `Edit keyword: ${keyword}`,
    listTitle: (total: number) => `Keywords (${total})`,
    pendingLabel: (locale: string) => `${locale} (keyword bank pending)`,
    pendingBankNote: (locale: string) => `${locale} keyword bank pending: no words in this language yet; target rows will be generated after the bank is filled per the bank rules (6 topics × 5 words per language group).`,
    matrixSummary: (keyword: string, locale: string, count: number, engines: string[], country: string) =>
      `Keyword “${keyword}” (${locale}): ${count} combinations — ${engines.join(", ")}, country ${country}, device desktop, depth TOP10, frequency weekly.`,
    statusLabels: {
      active: "Active",
      paused: "Paused",
      archived: "Archived",
    },
    matrixNotes: {
      ko: "Naver rows have no device dimension",
      ja: "yahoo_jp rows not connected (enabled=0)",
      ru: "Phase 1 connects Google and Bing only; Yandex is not connected",
    },
  },
  rankings: {
    title: "Ranking report",
    intro: "Latest rankings by keyword × engine, TOP 50/20/10/3 movement events and provider costs. Empty cells show “—” — rankings are never invented.",
    source: "Snapshots (seo_snapshots) & provider usage (seo_provider_usage)",
    trigger: "Trigger snapshot manually",
    triggering: "Triggering…",
    exportRankings: "Export rankings CSV",
    noEngineStats: "No per-engine stats yet (no target rows or snapshots).",
    avgRank: "Average ranking",
    top10Share: "TOP10 share",
    rankingsTitle: "Full ranking table",
    rankingsDesc: "Current ranking is JB8.ai's position from the latest snapshot; positions outside the TOP depth show “—”.",
    engineFilter: "Engine",
    languageFilter: "Language",
    keywordFilter: "Keyword",
    keywordPlaceholder: "Filter by keyword…",
    allEngines: "All engines",
    allLanguages: "All languages",
    colKeyword: "Keyword",
    colEngine: "Engine",
    colLocaleCountry: "Language / Country",
    colDevice: "Device",
    colLastPosition: "Latest ranking",
    colLastChecked: "Latest snapshot",
    emptyRankings: "No ranking data yet",
    emptyRankingsDesc: "No target rows or snapshots yet; generate target rows in the keyword library first, then trigger a snapshot manually.",
    goKeywords: "Generate target rows in the keyword library",
    movementsTitle: "Movement timeline",
    movementsDesc: "Events where a target entered or dropped out of TOP 50 / 20 / 10 / 3 vs. the previous snapshot.",
    colTime: "Time",
    colThreshold: "Tier",
    colDirection: "Direction",
    colFromTo: "From → To",
    directionEnter: "Entered",
    directionExit: "Dropped out",
    emptyMovements: "No movement events yet",
    emptyMovementsDesc: "Comparing needs at least two snapshots for the same target; or the tier did not change between the last two snapshots.",
    costsTitle: "Cost report",
    costsDesc: "Calls and costs summed by provider / date (daily sums, 2 decimals).",
    exportCosts: "Export costs CSV",
    totalCallsPrefix: "Total calls",
    totalCallsSuffix: "calls",
    totalCost: "Total cost",
    colProvider: "Provider",
    colDate: "Date",
    colCalls: "Calls",
    colCost: "Cost",
    emptyCosts: "No cost records yet",
    emptyCostsDesc: "No snapshot calls have been made yet.",
    confirmTrigger: () => "Trigger a snapshot for all enabled targets? Each target is billed by its provider ($0 within the free quota).",
    triggerDone: (ok: number, skipped: number, total: number) => `Snapshot triggered: ${ok} succeeded, ${skipped} skipped (not connected), ${total} targets in total.`,
    statLine: (targets: number, ranked: number, top10: number) => `Targets ${targets} · Ranked ${ranked} · TOP10 ${top10}`,
  },
  engines: {
    title: "Search engine monitoring",
    intro: "Data-source status, cost and health for seven search engines. Not-connected engines are shown as such — never faked; manual checks are probe jobs and do not count as snapshots.",
    selectProviderFirst: "Select a provider to switch to first.",
    testFailed: "Connectivity test failed",
    loading: "Loading…",
    enginesTitle: "Engines (7)",
    enginesDesc: "Official status, main provider, switching and connectivity tests. Switching only changes the config row and takes effect on the next snapshot.",
    noEngines: "No engines yet",
    noEnginesDesc: "seo_engines seed rows are not ready; run migration 061 first.",
    phase2Suffix: " · Phase 2",
    mainProvider: "Main provider: ",
    switchLabel: "Switch provider",
    selectPlaceholder: "Select",
    switchBtn: "Switch",
    testBtn: "Connectivity test",
    testing: "Testing…",
    providersTitle: "Providers",
    providersDesc: "Usage is this month's total (seo_provider_usage daily sums); cost is $0 within the free quota. 3 consecutive failures auto-disable the provider and mark it red.",
    noProviders: "No providers yet",
    noProvidersDesc: "seo_providers seed rows are not ready; run migration 061 first.",
    colProvider: "Provider",
    colKind: "Type",
    colStatus: "Status",
    colUsage: "Calls this month / free quota",
    colCost: "Cost this month",
    colLastError: "Latest failure",
    colActions: "Actions",
    enableBtn: "Enable",
    disableBtn: "Disable",
    faultTitle: "Faults",
    faultDesc: "Failed or unstable providers, marked red; “Retry connection” re-runs the connectivity test.",
    retryConnection: "Retry connection",
    retryNoEngine: "No engine uses this provider; cannot probe",
    footnote: "Note: DataForSEO / SerpApi are paid sources and are not connected in phase 1 — switching to them is rejected outright; Yahoo! JAPAN / Yandex are Not connected / Pending phase 2 in this phase.",
    noErrorDetail: "Repeated failures",
    confirmSwitch: (engine: string, provider: string) => `Switch ${engine}'s provider to ${provider}? It takes effect on the next snapshot (audit-logged).`,
    switched: (engine: string, provider: string) => `${engine} switched to provider ${provider} (audit-logged).`,
    confirmEnableProvider: (name: string) => `Enable provider ${name}? All of its monitoring target rows will be enabled too (audit-logged).`,
    confirmDisableProvider: (name: string) => `Disable provider ${name}? All of its monitoring target rows will be disabled too (audit-logged).`,
    providerEnabled: (name: string) => `Provider ${name} enabled (audit-logged).`,
    providerDisabled: (name: string) => `Provider ${name} disabled (audit-logged).`,
    confirmTest: (engine: string) => `Run a connectivity test on ${engine} (probe keyword test, not counted as a snapshot)? Estimated cost: $0 (within free quota).`,
    testResult: (engine: string, status: string, error: string) => `${engine} connectivity: ${status}${error ? ` (${error})` : ""}. Estimated cost: $0.`,
    consecutiveFailures: (n: number) => `(${n} consecutive failures)`,
    faultLine: (name: string, status: string, error: string, fails: number) => `${name} (${status}): ${error}; failed ${fails} times in a row`,
    statusLabels: {
      connected: "Connected",
      not_connected: "Not connected",
      retired: "Retired",
      not_applicable: "Not applicable",
      degraded: "Unstable",
      failed: "Fault",
      pending_phase2: "Pending phase 2",
    },
  },
  competitors: {
    title: "Competitor domains",
    intro: "Competitor domains auto-extracted from snapshot TOP50, plus manual adds; domains labelled excluded no longer enter analysis or opportunity calculations.",
    source: "Snapshot items (seo_snapshot_items) & domain library (seo_competitor_domains)",
    domainRequired: "A domain is required.",
    addTitle: "Add a domain manually",
    addDesc: "Bare domain format, e.g. example.com; a duplicate domain returns 409.",
    domainLabel: "Domain",
    domainPlaceholder: "example.com",
    labelLabel: "Label",
    notesLabel: "Notes",
    notesPlaceholder: "Source / notes…",
    addBtn: "Add domain",
    listTitle: "Domain list",
    listDesc: "Appearances count all snapshot appearances; an empty average ranking shows “—”.",
    statusFilter: "Status",
    allStatuses: "All statuses",
    statusActive: "Enabled",
    statusInactive: "Disabled",
    searchLabel: "Search domains",
    searchPlaceholder: "Search by domain…",
    colDomain: "Domain",
    colLabel: "Label",
    colAppearances: "Appearances",
    colAvgPosition: "Average ranking",
    colArticles: "Articles",
    colFirstSeen: "First seen",
    colStatus: "Status",
    colActions: "Actions",
    detailBtn: "Details",
    emptyTitle: "No competitor domains yet",
    emptyDesc: "Non-JB8 domains in snapshot TOP50 are added automatically after a snapshot runs; you can also add them manually.",
    closeDetail: "Close details",
    editNotesLabel: "Notes / exclusion reason",
    excludeReasonPlaceholder: "Exclusion reason (required)",
    notesPlaceholderEdit: "Notes…",
    saveLabel: "Save label",
    colArticleTitle: "Article title",
    colUrl: "URL",
    colWordCount: "Word count",
    colFirstKeyword: "First-seen keyword",
    colFetchedAt: "Fetched at",
    emptyDetailTitle: "No articles stored for this domain yet",
    emptyDetailDesc: "With an empty article library only the domain profile is shown.",
    statusEnabled: "Enabled",
    statusDisabled: "Disabled",
    excludeReasonRequired: "An exclusion label requires a reason.",
    labelAll: "All labels",
    domainAdded: (domain: string) => `Domain “${domain}” added.`,
    labelUpdated: (domain: string) => `Domain “${domain}” label updated (audit-logged).`,
    detailTitle: (domain: string) => `Domain: ${domain}`,
    detailDesc: (firstSeen: string, appearances: number, articles: number) => `First seen ${firstSeen} · ${appearances} appearances · ${articles} articles`,
    labelLabels: {
      competitor: "Direct competitor",
      official: "Official",
      content_farm: "Content farm",
      excluded: "Excluded",
    },
  },
  competitorArticles: {
    title: "Competitor article analysis",
    intro: "Structured breakdowns of competitor articles (title / description / H1–H3 structure / topics / image list / internal & external links), referencing structure and facts only — no copied text, no full-page body stored.",
    source: "Competitor article library (seo_competitor_articles)",
    refreshBtn: "Re-fetch structure",
    refreshed: "Structure re-fetched.",
    refreshFailed: "Refresh failed",
    refreshNotConnected: "Not connected: no provider credentials — only stored structured fields are viewable",
    listTitle: "Article list",
    listDesc: "Filter by domain / keyword / topic.",
    domainIdLabel: "Domain ID",
    domainIdPlaceholder: "Filter by domain ID…",
    domainFilterLabel: "Domain",
    allDomains: "All domains",
    keywordLabel: "Keyword",
    keywordPlaceholder: "Filter by first-seen keyword…",
    topicLabel: "Topic",
    topicPlaceholder: "Filter by topic…",
    colTitle: "Title",
    colDomain: "Domain",
    colWordCount: "Word count",
    colFirstKeyword: "First-seen keyword",
    colFetchedAt: "Fetched at",
    colActions: "Actions",
    detailBtn: "Details",
    emptyTitle: "No competitor articles yet",
    emptyDesc: "Articles accumulate from snapshot TOP results and manual entries; nothing matches the current filters.",
    closeDetail: "Close details",
    headingsTitle: "H1–H3 structure",
    noHeadings: "No heading structure yet.",
    topicsTitle: "Topic tags",
    descTitle: "Description",
    imagesTitle: "Image list (URL + alt, images not stored)",
    noImages: "No images yet.",
    compareTitle: "Coverage comparison (other competitor articles, same keyword)",
    noPeers: "No other competitor articles under this keyword to compare.",
    comparePrefix: "Match: ",
    detailTitle: (title: string) => `Article: ${title}`,
    metaLine: (wordCount: string, keyword: string, fetchedAt: string) => `Words ${wordCount} · First keyword ${keyword} · Fetched ${fetchedAt}`,
    internalLinks: (n: number) => `Internal links (${n})`,
    externalLinks: (n: number) => `External links (${n})`,
    peerWords: (n: number) => `(${n} words)`,
    compareNote: (topics: string) => `Comparison basis: this article's topic tags are ${topics}; the list above shows other competitor articles under the same first-seen keyword, for judging coverage gaps.`,
  },
  opportunities: {
    title: "Content opportunities",
    intro: "Turn competitor gaps into actionable topics and outlines. This version covers two gap types: unanswered questions and incomplete brand reviews; adopted items enter the topic library, dropping one requires a reason.",
    gapFilter: "Gap type",
    statusFilter: "Status",
    all: "All",
    dropReasonRequired: "Dropping requires a reason.",
    listDesc: "Each row shows the gap type, suggested topic title, opportunity score and source.",
    loading: "Loading…",
    emptyTitle: "No opportunities yet",
    emptyDesc: "No gap analysis has run yet; run snapshots and competitor intake first, then gap analysis.",
    colGap: "Gap type",
    colTitle: "Suggested topic",
    colScore: "Score",
    colStatus: "Status",
    colSource: "Source",
    colActions: "Actions",
    collapse: "Collapse",
    detailBtn: "Details",
    detailTitle: "Opportunity details",
    outlineTitle: "Original outline (H2 structure)",
    sourcesTitle: "Source list",
    adoptBtn: "Adopt (create topic)",
    dropReasonLabel: "Drop reason (required)",
    dropReasonPlaceholder: "e.g. duplicates an existing topic / gap no longer exists",
    dropBtn: "Drop",
    confirmAdopt: (title: string) => `Adopt opportunity “${title}”? A topic-library row (status='idea') will be created and enter the existing topic flow.`,
    adopted: (title: string, topicId: string) => `Adopted “${title}”, topic ID: ${topicId} (audit-logged).`,
    confirmDrop: (title: string, reason: string) => `Drop opportunity “${title}”? Reason: ${reason}`,
    dropped: (title: string) => `Dropped “${title}” (audit-logged).`,
    listTitle: (total: number) => `Opportunities (${total}, by score)`,
    detailDesc: (gap: string, score: number) => `Gap evidence and outline preview (${gap}, score ${score}).`,
    detailMeta: (source: string, status: string, topic: string) => `Source: ${source} · Status: ${status}${topic ? ` · Topic: ${topic}` : ""}`,
    gapLabels: {
      unanswered_question: "Unanswered question",
      missing_data: "Missing data",
      missing_regional_guide: "Missing regional guide",
      incomplete_review: "Incomplete brand review",
    },
    statusLabels: {
      new: "Pending",
      adopted: "Adopted",
      dropped: "Dropped",
    },
  },
  originality: {
    title: "Originality check",
    intro: "The final originality gate before publishing: automatic competitor-text similarity and self-duplication checks; medium risk needs human review, high risk / blocked must not be released.",
    source: "seo_originality_checks (migration-061)",
    thresholdNote: ". Thresholds are initial values pending calibration (v1-initial); final values will be set after calibration against real samples.",
    phase2Note: ". Items 3–5 (structure similarity / source verification / image copyright check) are phase-2 work; phase 1 uses a manual checklist.",
    selectRecordFirst: "Select a check record first",
    reviewApproved: "Review approved and recorded",
    reviewRejected: "Rejected and recorded; the article must be revised and re-checked",
    queueTitle: "Check queue",
    queueDesc: "In-review (in_review) articles are checked per language; pick a language, then run a check on one article.",
    languageLabel: "Check language",
    runCheck: "Run check",
    running: "Checking…",
    viewResults: "View results",
    emptyQueue: "No articles awaiting review",
    emptyQueueDesc: "No in_review articles are in the check queue right now.",
    resultDesc: "Each of the five checks shows its score, risk level and (truncated) matches; overall risk is the highest of the five.",
    emptyReport: "No check records yet",
    emptyReportDesc: "This article has not been originality-checked yet; run a check from the queue first.",
    overallRisk: "Overall risk",
    colCheck: "Check",
    colScore: "Score",
    colRisk: "Risk",
    colMatches: "Matches (truncated)",
    colThreshold: "Threshold",
    comparePrefix: "Match: ",
    thresholdDefault: "Initial value pending calibration",
    reviewTitle: "Human review",
    reviewDesc: "Medium risk must pass human review before publishing; high risk / blocked can only be rejected, never manually released; rejecting requires a reason.",
    recordLabel: "Check record",
    verdictLabel: "Review verdict",
    verdictApproved: "Approve",
    verdictRejected: "Reject",
    commentLabel: "Review comment",
    requiredSuffix: " (required)",
    commentPlaceholder: "Enter the review reason; required when rejecting",
    submitReview: "Submit review",
    confirmReview: (verdict: string) => `Submit the review verdict "${verdict}"? It cannot be undone or modified after submission.`,
    historyTitle: "Check history",
    historyDesc: "Past checks grouped by article (score changes, check times).",
    colLanguage: "Language",
    colCheckedAt: "Checked at",
    colOverallRisk: "Overall risk",
    colPassed: "Passed",
    passedYes: "Passed",
    passedNo: "Not passed",
    colArticle: "Article",
    colCategory: "Category",
    colUpdated: "Updated at",
    colActions: "Actions",
    checkDone: (slug: string, locale: string) => `Check complete: ${slug} (${locale})`,
    resultTitle: (slug: string) => `Check results: ${slug}`,
    queueTotal: (n: number) => `${n} articles awaiting review in the queue`,
    checkedAt: (time: string) => `Checked at ${time}`,
    recordOption: (checkType: string, risk: string) => `${checkType} (${risk})`,
    checkTypeLabels: {
      competitor_text: "Competitor text similarity",
      self_duplication: "Self-duplication",
      structure: "Structure similarity (phase 2)",
      source: "Source verification (phase 2)",
      image: "Image copyright check (phase 2)",
    },
    riskLabels: {
      low: "Low risk",
      medium: "Medium risk",
      high: "High risk",
      block: "Blocked",
    },
  },
};
const ADMIN_MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/* wave ③ A 批：ads 分区（app/admin/ads/page.tsx）。 */

const ADS_ZH: AdminDict["ads"] = {
  title: "广告系统",
  intro: "广告位、广告主、素材、活动、排期与数据报表分层管理。广告必须标记 Sponsored / 广告；统计只用 ad_events 真实记录，不伪造 CTR 与收入。",
  loadFailed: "加载失败",
  tabSlots: "广告位",
  tabAdvertisers: "广告主",
  tabCreatives: "素材",
  tabCampaigns: "活动",
  tabReport: "数据报表",
  tabSchedule: "排期日历",
  popupTitle: "弹窗广告（1 条，2 个位置）",
  popupDesc: "主页中央 / 右下角二选一，默认 5 秒、每天 1 次",
  leaderboardTitle: "点击榜单配置",
  leaderboardDesc: "显示数量、时间范围、手动置顶/隐藏/排除",
  enterLink: "进入 →",
  save: "保存",
  cancel: "取消",
  edit: "编辑",
  del: "删除",
  confirmDelete: "确认删除",
  confirmFallback: "确认",
  noData: "暂无数据",
  addSlot: "新增广告位",
  editSlot: "编辑广告位",
  slotCodeLabel: "Code（如 F）",
  slotCodeHint: "广告位唯一编码，前台按 code 绑定展示位置。",
  nameLabel: "名称",
  placementLabel: "页面位置",
  placementHint: "如：首页列表下方、详情页右侧。",
  sizesLabel: "尺寸（逗号分隔，如 300x250, 728x90）",
  deviceLabel: "设备",
  deviceAll: "全部",
  deviceDesktop: "桌面",
  deviceMobile: "移动",
  enabledLabel: "启用",
  slotsTitle: (total: number) => `广告位（共 ${total} 个）`,
  slotsTitleEmpty: "广告位",
  slotsDesc: "无真实广告时广告位在前台保持隐藏，不展示示例广告。",
  slotsEmptyTitle: "暂无广告位",
  slotsEmptyDesc: "还没有创建广告位。无真实广告时前台广告位保持隐藏。",
  slotSaved: "广告位已保存。",
  slotDeleted: "广告位已删除。",
  deleteSlotTitle: (code: string, name: string) => `删除广告位 ${code}「${name}」？`,
  deleteSlotDesc: "被活动或素材引用时将拒绝删除并提示关联。",
  slotEnabled: "启用",
  slotDisabled: "停用",
  deviceLabels: { all: "全部", desktop: "桌面", mobile: "移动" },
  addAdvertiser: "新增广告主",
  editAdvertiser: "编辑广告主",
  advSearchPlaceholder: "按名称、联系人或邮箱搜索广告主…",
  advNameLabel: "广告主名称",
  advNameHintNew: "名称唯一（不区分大小写），将作为素材的展示名。",
  advNameHintEdit: "改名一次生效：名下全部素材的广告主名称同步更新，保存时二次确认。",
  advStatusLabel: "状态",
  advStatusHint: "改为“已停用”后名下已审核素材立即停止投放（素材与活动状态不动，恢复即恢复投放），保存时二次确认。",
  advContactLabel: "联系人",
  advEmailLabel: "联系邮箱",
  advImLabel: "联系 IM（如 Telegram / 微信）",
  advNotesLabel: "备注（结算信息、合作条款等）",
  advStatusLabels: { active: "投放中", draft: "未启用", suspended: "已停用" },
  advTitle: (total: number) => `广告主（共 ${total} 个）`,
  advTitleEmpty: "广告主",
  advDesc: "广告主独立建表（advertisers）；改名一次生效，停用即停投名下素材；曝光/点击按广告主归属统计。",
  advEmptyTitle: "暂无广告主",
  advEmptyDesc: "还没有创建广告主。新建广告主后，在“素材”页关联广告主即可投放。",
  advNameRequired: "广告主名称为必填。",
  advSavedNew: "广告主已新增。",
  advSavedEdit: "广告主已更新。",
  advDeleted: "广告主已删除。",
  advResumed: "广告主已恢复投放。",
  advRenameDesc: (name: string, count: number) => `改名后名下全部素材的广告主名称将同步改为「${name}」，一次生效（共 ${count} 个素材）。`,
  advSuspendDesc: (count: number) => `停用后名下 ${count} 个已审核素材将立即停止投放（素材与活动状态不动，恢复为“投放中”即恢复投放）。`,
  advRenameTitle: (orig: string, name: string) => `将广告主「${orig}」改名为「${name}」？`,
  advSuspendTitle: (orig: string) => `停用广告主「${orig}」？`,
  advResumeTitle: (name: string) => `恢复广告主「${name}」的投放？`,
  advResumeDesc: "恢复后名下已审核素材重新参与投放。",
  advResumeLabel: "确认恢复",
  advSuspendLabel: "确认停用",
  advResumeBtn: "恢复投放",
  advSuspendBtn: "停用",
  advDeleteTitle: (name: string) => `删除广告主「${name}」？`,
  advDeleteDescHasCreatives: (count: number) => `名下仍有 ${count} 个素材，服务端将拒绝删除，须先转移或删除这些素材。`,
  advDeleteDescEmpty: "该广告主名下暂无素材，删除后不可恢复。",
  advConfirmSave: "确认保存",
  advRenamedCreatives: (count: number) => `已同步改名 ${count} 个素材。`,
  advSuspendedCreatives: (count: number) => `${count} 个已审核素材已停止投放。`,
  advSuspendedMsg: (count: number) => `广告主已停用，${count} 个已审核素材已停止投放。`,
  advReportBtn: "报表",
  advViewCreatives: "查看素材 →",
  advCreativeCount: (total: number, approved: number) => `${total}（已审 ${approved}）`,
  advNoLinkOption: "不关联（仅填名称）",
  advSuspendedSuffix: "（已停用）",
  advDraftSuffix: "（未启用）",
  advReportTitle: (name: string) => `广告主报表 · ${name}`,
  advReportDesc: "按广告主归属的真实 ad_events 记录汇总；CTR = 有效点击 ÷ 有效曝光，无曝光时为“暂无数据”。",
  advReportClose: "关闭报表",
  advReportEmptyTitle: "暂无数据",
  advReportEmptyDesc: "该广告主名下还没有曝光或点击事件记录。",
  addCreative: "新增素材",
  editCreative: "编辑素材",
  crSearchPlaceholder: "按标题或广告主搜索素材…",
  crFilterNote: (q: string) => `正在按「${q}」筛选；清空搜索框恢复全部。`,
  crSlotLabel: "广告位",
  crAdvertiserLabel: "关联广告主",
  crAdvertiserHint: "选广告主后展示名自动取其标准名；选“不关联”时只填下方名称（旧口径，投放不受广告主停用影响）。",
  crAdvertiserNameLabel: "广告主名称",
  crAdvertiserNameHint: "未关联广告主时按此名称展示；与已建广告主同名时自动关联。",
  crTitleLabel: "标题",
  crTargetUrlLabel: "目标链接",
  crTargetUrlError: "须为 http(s) 开头的完整 URL。",
  crImageUrlLabel: "图片链接",
  crImageUrlError: "须为 http(s) 开头的完整 URL 或本站上传图片。",
  crUploadTitle: "素材本地上传（R2）",
  crLanguageLabel: "语言",
  crReviewLabel: "审核状态",
  crBodyLabel: "文案",
  crReviewLabels: { draft: "草稿", approved: "已通过", rejected: "已驳回" },
  crPreviewTitle: "图片预览",
  crPreviewAlt: "素材图片预览",
  crTitle: (total: number) => `素材（共 ${total} 个）`,
  crTitleEmpty: "素材",
  crEmptyTitle: "暂无素材",
  crEmptyDesc: "还没有创建素材。素材默认草稿，审核通过后才可投放。",
  crSavedEdit: "素材已更新（版本号 +1）。",
  crSavedNew: "素材已新增（默认草稿，审核通过后才可投放）。",
  crDeleted: "素材已删除。",
  crDeleteTitle: (title: string) => `删除素材「${title}」？`,
  crDeleteDesc: "被活动引用时将拒绝删除并提示关联。",
  crAdvertiserSuspended: "广告主已停用",
  crAdvertiserNotEnabled: "广告主未启用",
  addCampaign: "新增活动",
  editCampaign: "编辑活动",
  campNameLabel: "活动名称",
  campSlotLabel: "广告位",
  campCreativeLabel: "素材（须与广告位一致）",
  campStatusLabel: "状态",
  campStatusLabels: { draft: "草稿", active: "投放中", paused: "已暂停", ended: "已结束", archived: "已归档" },
  campStartsLabel: "开始时间",
  campStartsHint: "排期开始时间，留空表示不限制开始。",
  campEndsLabel: "结束时间",
  campEndsHint: "排期结束时间，留空表示不限制结束。",
  campPriorityLabel: "优先级",
  campWeightLabel: "权重",
  campDeviceLabel: "设备",
  campLocaleLabel: "语言定向（留空不限）",
  campCountryLabel: "地区定向（留空不限）",
  campFreqCapLabel: "每日频次上限",
  campFreqCapHint: "该活动每天最多曝光次数；留空 = 未设置（默认不限频），数值由运营定，不编默认值。",
  campMaxImpLabel: "曝光上限",
  campMaxImpHint: "累计曝光达上限后自动停投；留空 = 不限。",
  campMaxClkLabel: "点击上限",
  campMaxClkHint: "累计点击达上限后自动停投；留空 = 不限。",
  campPreviewTitle: "广告预览（前台 Sponsored 样式）",
  campPreviewSponsored: "Sponsored · 赞助广告",
  campActiveNote: "设为“投放中”时素材须已审核通过，否则服务端会拒绝。",
  campTitle: (total: number) => `广告活动（共 ${total} 个，曝光/点击为真实记录）`,
  campTitleEmpty: "广告活动",
  campDesc: "CTR = 有效点击 ÷ 有效曝光 × 100%；曝光为 0 时显示“暂无数据”，不推算。",
  campEmptyTitle: "暂无活动",
  campEmptyDesc: "还没有创建广告活动。",
  campSaved: "活动已保存。",
  campDeleted: "活动已删除。",
  campCapsError: "频次 / 曝光 / 点击上限须为非负整数，留空表示未设置。",
  campDeleteTitle: (name: string) => `删除活动「${name}」？`,
  campDeleteDesc: "历史曝光/点击统计保留在 ad_events 中。",
  campUnlimited: "不限",
  campUnset: "未设置",
  campCapLine: (freq: string, imp: string, clk: string) => `频次 ${freq} / 曝光 ${imp} / 点击 ${clk}`,
  campFreqPerDay: (n: number) => `${n}/天`,
  campScheduleUnlimited: "不限",
  reportTotalImp: "总曝光（真实事件）",
  reportTotalClicks: "总点击（真实事件）",
  reportTotalCtr: "整体 CTR",
  reportCtrSource: "点击 ÷ 曝光 · 曝光为 0 时暂无数据",
  reportCtrTitle: "各广告位 CTR 对比",
  reportCtrDesc: "来源：ad_events 真实记录 · 曝光为 0 的广告位不进图",
  reportAdvImpTitle: "各广告主曝光对比（Top 10）",
  reportAdvImpDesc: "来源：ad_events 真实记录 · 按广告主归属汇总",
  reportBySlotTitle: "按广告位汇总",
  reportBySlotDesc: "曝光、点击均来自 ad_events 真实记录；无事件时为 0，CTR 无分母时写“暂无数据”。",
  reportBySlotEmptyTitle: "暂无数据",
  reportBySlotEmptyDesc: "还没有广告活动或事件记录，无法生成报表。",
  reportByAdvTitle: "按广告主汇总",
  reportByAdvDesc: "曝光、点击按广告主归属汇总（活动所用素材的广告主；无 advertiser_id 的旧素材按名称匹配归属）；点“报表”看该广告主的活动明细。",
  reportByAdvEmptyTitle: "暂无数据",
  reportByAdvEmptyDesc: "还没有广告主。",
  reportByCampTitle: "按活动明细",
  reportByCampDesc: "与“活动”页同一真实统计口径。",
  reportByCampEmptyTitle: "暂无数据",
  reportByCampEmptyDesc: "还没有广告活动。",
  scheduleTitle: (label: string) => `排期日历 · ${label}`,
  scheduleDesc: "按活动的开始 / 结束时间标注覆盖日期；未设排期时间的活动不出现在日历中，见下方列表。",
  schedulePrevMonth: "← 上月",
  scheduleThisMonth: "本月",
  scheduleNextMonth: "下月 →",
  scheduleWeekdays: ["一", "二", "三", "四", "五", "六", "日"],
  scheduleListTitle: "活动排期列表",
  scheduleEmptyTitle: "暂无活动",
  scheduleEmptyDesc: "还没有创建广告活动，排期日历暂无可标注的活动。",
  scheduleStartsUnlimited: "开始不限",
  scheduleEndsUnlimited: "结束不限",
  calLabel: (y: number, m: number) => `${y} 年 ${m + 1} 月`,
  hCode: "Code",
  hName: "名称",
  hPlacement: "页面位置",
  hSizes: "尺寸",
  hDevice: "设备",
  hCampaignCount: "活动数",
  hStatus: "状态",
  hActions: "操作",
  hAdvertiser: "广告主",
  hContact: "联系人",
  hEmail: "联系邮箱",
  hCreatives: "素材",
  hCampaigns: "活动",
  hImpressions: "曝光",
  hClicks: "点击",
  hTitle: "标题",
  hSlot: "广告位",
  hLanguage: "语言",
  hVersion: "版本",
  hSchedule: "排期",
  hCaps: "上限（频次/曝光/点击）",
  hCtr: "CTR",
  hUniqueUsers: "独立用户",
  hActivity: "活动",
};

const ADS_EN: AdminDict["ads"] = {
  title: "Ads",
  intro: "Placements, advertisers, creatives, campaigns, scheduling and reporting, managed in layers. Every ad must be labelled Sponsored; stats use only real ad_events records — never fabricate CTR or revenue.",
  loadFailed: "Failed to load",
  tabSlots: "Placements",
  tabAdvertisers: "Advertisers",
  tabCreatives: "Creatives",
  tabCampaigns: "Campaigns",
  tabReport: "Report",
  tabSchedule: "Schedule",
  popupTitle: "Popup ad (1 ad, 2 positions)",
  popupDesc: "Homepage center or bottom-right — pick one; default 5 seconds, once a day",
  leaderboardTitle: "Leaderboard settings",
  leaderboardDesc: "Display count, time range, manual pin / hide / exclude",
  enterLink: "Open →",
  save: "Save",
  cancel: "Cancel",
  edit: "Edit",
  del: "Delete",
  confirmDelete: "Confirm delete",
  confirmFallback: "Confirm",
  noData: "No data",
  addSlot: "Add placement",
  editSlot: "Edit placement",
  slotCodeLabel: "Code (e.g. F)",
  slotCodeHint: "Unique placement code; the frontend binds display positions by code.",
  nameLabel: "Name",
  placementLabel: "Page position",
  placementHint: "e.g. below the homepage list, right side of the detail page.",
  sizesLabel: "Sizes (comma-separated, e.g. 300x250, 728x90)",
  deviceLabel: "Device",
  deviceAll: "All",
  deviceDesktop: "Desktop",
  deviceMobile: "Mobile",
  enabledLabel: "Enabled",
  slotsTitle: (total: number) => `Placements (${total})`,
  slotsTitleEmpty: "Placements",
  slotsDesc: "With no real ads, placements stay hidden on the frontend — no sample ads are shown.",
  slotsEmptyTitle: "No placements yet",
  slotsEmptyDesc: "No placements created yet. With no real ads, frontend placements stay hidden.",
  slotSaved: "Placement saved.",
  slotDeleted: "Placement deleted.",
  deleteSlotTitle: (code: string, name: string) => `Delete placement ${code} “${name}”?`,
  deleteSlotDesc: "If referenced by a campaign or creative, deletion is refused with the association shown.",
  slotEnabled: "Enabled",
  slotDisabled: "Disabled",
  deviceLabels: { all: "All", desktop: "Desktop", mobile: "Mobile" },
  addAdvertiser: "Add advertiser",
  editAdvertiser: "Edit advertiser",
  advSearchPlaceholder: "Search advertisers by name, contact or email…",
  advNameLabel: "Advertiser name",
  advNameHintNew: "Unique (case-insensitive); used as the display name on creatives.",
  advNameHintEdit: "Renaming takes effect at once: the advertiser name on all its creatives is updated together; you will confirm on save.",
  advStatusLabel: "Status",
  advStatusHint: "Switching to “Suspended” immediately stops delivery of approved creatives (creative and campaign status unchanged; restoring resumes delivery); you will confirm on save.",
  advContactLabel: "Contact",
  advEmailLabel: "Contact email",
  advImLabel: "Contact IM (e.g. Telegram / WeChat)",
  advNotesLabel: "Notes (billing info, terms, etc.)",
  advStatusLabels: { active: "Running", draft: "Not enabled", suspended: "Suspended" },
  advTitle: (total: number) => `Advertisers (${total})`,
  advTitleEmpty: "Advertisers",
  advDesc: "Advertisers live in their own table (advertisers); renaming takes effect at once, suspending stops delivery of their creatives; impressions / clicks are attributed by advertiser.",
  advEmptyTitle: "No advertisers yet",
  advEmptyDesc: "No advertisers created yet. After creating one, link it on the “Creatives” tab to start delivery.",
  advNameRequired: "Advertiser name is required.",
  advSavedNew: "Advertiser added.",
  advSavedEdit: "Advertiser updated.",
  advDeleted: "Advertiser deleted.",
  advResumed: "Advertiser resumed.",
  advRenameDesc: (name: string, count: number) => `Renaming will update the advertiser name on all ${count} creatives to “${name}” at once.`,
  advSuspendDesc: (count: number) => `Suspending will immediately stop delivery of ${count} approved creatives (creative and campaign status unchanged; restoring to “Running” resumes delivery).`,
  advRenameTitle: (orig: string, name: string) => `Rename advertiser “${orig}” to “${name}”?`,
  advSuspendTitle: (orig: string) => `Suspend advertiser “${orig}”?`,
  advResumeTitle: (name: string) => `Resume delivery for advertiser “${name}”?`,
  advResumeDesc: "Approved creatives will join delivery again after resuming.",
  advResumeLabel: "Confirm resume",
  advSuspendLabel: "Confirm suspend",
  advResumeBtn: "Resume",
  advSuspendBtn: "Suspend",
  advDeleteTitle: (name: string) => `Delete advertiser “${name}”?`,
  advDeleteDescHasCreatives: (count: number) => `It still has ${count} creatives; the server will refuse deletion — move or delete those creatives first.`,
  advDeleteDescEmpty: "This advertiser has no creatives yet; deletion cannot be undone.",
  advConfirmSave: "Confirm save",
  advRenamedCreatives: (count: number) => `Renamed ${count} creatives.`,
  advSuspendedCreatives: (count: number) => `${count} approved creatives stopped.`,
  advSuspendedMsg: (count: number) => `Advertiser suspended; ${count} approved creatives stopped.`,
  advReportBtn: "Report",
  advViewCreatives: "View creatives →",
  advCreativeCount: (total: number, approved: number) => `${total} (${approved} approved)`,
  advNoLinkOption: "Not linked (name only)",
  advSuspendedSuffix: " (Suspended)",
  advDraftSuffix: " (Not enabled)",
  advReportTitle: (name: string) => `Advertiser report · ${name}`,
  advReportDesc: "Real ad_events records attributed to this advertiser; CTR = valid clicks ÷ valid impressions, “No data” when there are no impressions.",
  advReportClose: "Close report",
  advReportEmptyTitle: "No data",
  advReportEmptyDesc: "This advertiser has no impression or click events yet.",
  addCreative: "Add creative",
  editCreative: "Edit creative",
  crSearchPlaceholder: "Search creatives by title or advertiser…",
  crFilterNote: (q: string) => `Filtering by “${q}”; clear the search box to show all.`,
  crSlotLabel: "Placement",
  crAdvertiserLabel: "Linked advertiser",
  crAdvertiserHint: "The display name takes the advertiser's standard name; pick “Not linked” to fill in a name below only (legacy; delivery is not affected by advertiser suspension).",
  crAdvertiserNameLabel: "Advertiser name",
  crAdvertiserNameHint: "Shown under this name when no advertiser is linked; auto-links when it matches an existing advertiser.",
  crTitleLabel: "Title",
  crTargetUrlLabel: "Target URL",
  crTargetUrlError: "Must be a full URL starting with http(s).",
  crImageUrlLabel: "Image URL",
  crImageUrlError: "Must be a full URL starting with http(s), or an image uploaded on this site.",
  crUploadTitle: "Local upload (R2)",
  crLanguageLabel: "Language",
  crReviewLabel: "Review status",
  crBodyLabel: "Copy",
  crReviewLabels: { draft: "Draft", approved: "Approved", rejected: "Rejected" },
  crPreviewTitle: "Image preview",
  crPreviewAlt: "Creative image preview",
  crTitle: (total: number) => `Creatives (${total})`,
  crTitleEmpty: "Creatives",
  crEmptyTitle: "No creatives yet",
  crEmptyDesc: "No creatives created yet. Creatives start as drafts and can only run after approval.",
  crSavedEdit: "Creative updated (version +1).",
  crSavedNew: "Creative added (draft by default; only runs after approval).",
  crDeleted: "Creative deleted.",
  crDeleteTitle: (title: string) => `Delete creative “${title}”?`,
  crDeleteDesc: "If referenced by a campaign, deletion is refused with the association shown.",
  crAdvertiserSuspended: "Advertiser suspended",
  crAdvertiserNotEnabled: "Advertiser not enabled",
  addCampaign: "Add campaign",
  editCampaign: "Edit campaign",
  campNameLabel: "Campaign name",
  campSlotLabel: "Placement",
  campCreativeLabel: "Creative (must match the placement)",
  campStatusLabel: "Status",
  campStatusLabels: { draft: "Draft", active: "Running", paused: "Paused", ended: "Ended", archived: "Archived" },
  campStartsLabel: "Start time",
  campStartsHint: "Scheduling start; leave empty for no start limit.",
  campEndsLabel: "End time",
  campEndsHint: "Scheduling end; leave empty for no end limit.",
  campPriorityLabel: "Priority",
  campWeightLabel: "Weight",
  campDeviceLabel: "Device",
  campLocaleLabel: "Language targeting (empty = all)",
  campCountryLabel: "Region targeting (empty = all)",
  campFreqCapLabel: "Daily frequency cap",
  campFreqCapHint: "Max impressions per day for this campaign; empty = unset (no cap by default); the number is set by ops, never invented.",
  campMaxImpLabel: "Impression cap",
  campMaxImpHint: "Delivery stops automatically at the cap; empty = unlimited.",
  campMaxClkLabel: "Click cap",
  campMaxClkHint: "Delivery stops automatically at the cap; empty = unlimited.",
  campPreviewTitle: "Ad preview (frontend Sponsored style)",
  campPreviewSponsored: "Sponsored",
  campActiveNote: "Setting “Running” requires an approved creative, otherwise the server refuses.",
  campTitle: (total: number) => `Campaigns (${total}; impressions / clicks are real records)`,
  campTitleEmpty: "Campaigns",
  campDesc: "CTR = valid clicks ÷ valid impressions × 100%; with 0 impressions it shows “No data” — never estimated.",
  campEmptyTitle: "No campaigns yet",
  campEmptyDesc: "No ad campaigns created yet.",
  campSaved: "Campaign saved.",
  campDeleted: "Campaign deleted.",
  campCapsError: "Frequency / impression / click caps must be non-negative integers; leave empty for unset.",
  campDeleteTitle: (name: string) => `Delete campaign “${name}”?`,
  campDeleteDesc: "Historical impression / click stats stay in ad_events.",
  campUnlimited: "Unlimited",
  campUnset: "Not set",
  campCapLine: (freq: string, imp: string, clk: string) => `Freq ${freq} / Impr ${imp} / Clicks ${clk}`,
  campFreqPerDay: (n: number) => `${n}/day`,
  campScheduleUnlimited: "Unlimited",
  reportTotalImp: "Total impressions (real events)",
  reportTotalClicks: "Total clicks (real events)",
  reportTotalCtr: "Overall CTR",
  reportCtrSource: "Clicks ÷ impressions · “No data” when impressions are 0",
  reportCtrTitle: "CTR by placement",
  reportCtrDesc: "Source: real ad_events records · placements with 0 impressions are excluded",
  reportAdvImpTitle: "Impressions by advertiser (Top 10)",
  reportAdvImpDesc: "Source: real ad_events records · summed by advertiser attribution",
  reportBySlotTitle: "By placement",
  reportBySlotDesc: "Impressions and clicks come from real ad_events records; 0 when there are no events, “No data” for CTR with no denominator.",
  reportBySlotEmptyTitle: "No data",
  reportBySlotEmptyDesc: "No campaigns or events yet, so no report can be generated.",
  reportByAdvTitle: "By advertiser",
  reportByAdvDesc: "Impressions and clicks summed by advertiser attribution (the advertiser of the creative a campaign uses; legacy creatives without advertiser_id match by name); click “Report” for that advertiser's campaign detail.",
  reportByAdvEmptyTitle: "No data",
  reportByAdvEmptyDesc: "No advertisers yet.",
  reportByCampTitle: "Campaign detail",
  reportByCampDesc: "Same real-stats basis as the “Campaigns” tab.",
  reportByCampEmptyTitle: "No data",
  reportByCampEmptyDesc: "No ad campaigns yet.",
  scheduleTitle: (label: string) => `Schedule calendar · ${label}`,
  scheduleDesc: "Days are marked by each campaign's start / end times; campaigns without schedule times don't appear on the calendar — see the list below.",
  schedulePrevMonth: "← Previous month",
  scheduleThisMonth: "This month",
  scheduleNextMonth: "Next month →",
  scheduleWeekdays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  scheduleListTitle: "Campaign schedule list",
  scheduleEmptyTitle: "No campaigns",
  scheduleEmptyDesc: "No ad campaigns created yet, so there is nothing to mark on the calendar.",
  scheduleStartsUnlimited: "No start limit",
  scheduleEndsUnlimited: "No end limit",
  calLabel: (y: number, m: number) => `${ADMIN_MONTHS_EN[m]} ${y}`,
  hCode: "Code",
  hName: "Name",
  hPlacement: "Page position",
  hSizes: "Sizes",
  hDevice: "Device",
  hCampaignCount: "Campaigns",
  hStatus: "Status",
  hActions: "Actions",
  hAdvertiser: "Advertiser",
  hContact: "Contact",
  hEmail: "Contact email",
  hCreatives: "Creatives",
  hCampaigns: "Campaigns",
  hImpressions: "Impressions",
  hClicks: "Clicks",
  hTitle: "Title",
  hSlot: "Placement",
  hLanguage: "Language",
  hVersion: "Version",
  hSchedule: "Schedule",
  hCaps: "Caps (freq / impr / clicks)",
  hCtr: "CTR",
  hUniqueUsers: "Unique users",
  hActivity: "Campaign",
};

const PLATFORMS_ZH: AdminDict["platforms"] = {
  title: "平台管理",
  intro: "管理平台的分类、Logo、官方链接、推广链接、排序与上下线；Fun Web（fun-web 分类）行与其它平台共用本页编辑，详情三区与 Logo 回滚见行内入口；Fun Web 子类目（成人视频 / 影视 / VPN / 体育直播）见下方专区；打标签见行内「标签」入口（标签本身在「标签管理」页维护）。编辑保存后前台同步。",
  addPlatform: "+ 新增平台",
  stagingNotice: "测试环境只读预览：保存 / 上传 / 删除 / 批量操作均已禁用，不会写入生产 D1；仅可查看各品牌新 Logo 的深浅背景预览与清单状态。",
  catSectionTitle: "平台分类",
  catSectionDesc: "分类名与描述以后台 D1 为准（前台总览页、分类页、详情页、品牌页、搜索页即刻同步）；分类内排序唯一；分类下有平台时不可删除。",
  colCategory: "分类",
  colSort: "排序",
  colCount: "平台数",
  colEnabled: "启用",
  colActions: "操作",
  enabled: "启用",
  disabled: "停用",
  renameTranslate: "改名 / 翻译",
  noCategoriesTitle: "暂无分类",
  noCategoriesDesc: "还没有平台分类。",
  newCatSlug: "新分类 slug",
  nameLabel: "名称",
  descLabel: "描述",
  sortLabel: "排序",
  addCategoryBtn: "新增分类",
  catEditDesc: "改名（十语言名）、描述、排序、显隐；各语言留空 = 删除该语言翻译，前台缺译语言回退词典/英文。名称至少填一种语言；只填一种语言时存纯文本，多语言时存 JSON 对象。保存后前台即刻同步，已记审计。",
  enableFrontend: "启用（前台显示）",
  saveCategory: "保存分类",
  subSectionTitle: "Fun Web 子类目",
  subSectionDesc: "成人视频 / 影视 / VPN / 体育直播：改名、排序、显隐；有站点的子类目不可删（先在平台编辑里移走归属，或先隐藏）。缺译语言前台回退英文名，缺译栏会列出。",
  subMigrationMissing: "子类目表尚未建立：请先应用 database/migration-019-funweb-subcategories.sql，再刷新本页。",
  colSub: "子类目",
  colSites: "站点数",
  colMissing: "缺译",
  noSubsTitle: "暂无子类目",
  noSubsDesc: "还没有 Fun Web 子类目（应用 migration-019 后应有成人视频 / 影视 / VPN / 体育直播四项）。",
  newSubSlug: "新子类目 slug",
  englishName: "英文标准名",
  englishNameHint: "十语言缺译时前台回退该名",
  tenLangNamesNote: "十语言名称（F3 C1：新建时填写，各语言留空 = 前台回退英文标准名；保存后也可在“改名 / 翻译”里补填）。",
  subNamePlaceholder: "与英文标准名相同可留空",
  addSubBtn: "新增子类目",
  subEditDesc: "改名（英文标准名）、排序、显隐；各语言名留空 = 删除该语言翻译，前台回退英文。保存后前台 Fun Web 列表即刻同步，已记审计。",
  saveSub: "保存子类目",
  searchLabel: "搜索（名称 / slug）",
  searchPlaceholder: "搜索平台名称或 slug…",
  allCategories: "全部分类",
  statusLabel: "状态",
  allStatus: "全部",
  listedStatus: "已上架",
  delistedStatus: "已下线",
  onlyDeleted: "仅看已删除",
  exportCsv: "导出 CSV",
  importCsv: "导入 CSV",
  editPlatform: "编辑平台",
  newPlatform: "新增平台",
  slugHint: "唯一标识，如 binance；创建后请勿随意更改。",
  brandName: "品牌名",
  categoryLabel: "分类",
  subAssignTitle: "所属子类目",
  noSubsInFormTitle: "暂无子类目",
  noSubsInFormDesc: "请先在上方“Fun Web 子类目”新增（或先应用 migration-019）。",
  subAssignHint: "可多选；保存平台时一并保存归属（已记审计）。",
  officialUrl: "官方链接",
  officialUrlHint: "官网未核实可留空，不编造链接。",
  affiliateUrl: "推广链接",
  affiliateUrlHint: "Affiliate 推广链接，与官方链接分开配置。",
  backupUrl: "备用链接",
  brandColor: "品牌色",
  brandColorHint: "十六进制颜色，如 #7C5CFF。",
  brandColorVerified: "品牌色已核实",
  brandColorVerifiedNote: "已从官方 Logo 资产核实该品牌主色。",
  brandColorUnverified: "未核实：当前为暂用值，上线前须从官方 Logo 资产提取真实值并更新品牌色后勾选。",
  sortLabelLong: "排序（留空自动排到末尾；冲突时自动顺移）",
  taglineLabel: "一句话介绍",
  logoPathLabel: "Logo 地址（URL 或站内路径）",
  logoPathPlaceholder: "/platforms/xxx.svg 或 https://…",
  logoPathHint: "官方资源填官方 URL；二次设计填 /platforms/xxx.svg 站内路径。也可以点下方「上传 Logo」直接上传文件（走 /api/uploads，上传后自动填入本栏，仍须点「保存」才写入 D1）。",
  logoKindLabel: "Logo 来源",
  logoSourceLabel: "Logo 来源说明",
  logoSourcePlaceholder: "官方：Brand Kit 页面或资源出处；二次设计：设计说明；用户提供：用户上传文件说明",
  logoSourceHint: "须按实际来源如实记录；不可把二次设计标成官方，不可把用户提供的图标成官方或二次设计。官方 / 用户提供 Logo 必填。",
  logoPreview: "Logo 预览",
  darkBg: "深色底",
  lightBg: "浅色底",
  logoAltDark: "平台 Logo 预览（深色底）",
  logoAltLight: "平台 Logo 预览（浅色底）",
  uploading: "上传中…",
  uploadLogo: "上传 Logo（PNG / SVG / WebP）",
  clearLogo: "清除 Logo 地址",
  logoSaveNote: "上传后须点「保存」才写入 D1；删除 = 清空地址后保存（旧地址保留在 logo_path_prev，可回滚）。",
  prevAddress: "上一地址：",
  rollbackLogo: "回滚到上一地址",
  featured: "精选",
  activeCheck: "上架",
  adultCheck: "成人内容（18+，前台显示 18+ 徽章与成人合规区）",
  save: "保存",
  cancel: "取消",
  close: "关闭",
  batchSelectedPrefix: "已选",
  batchSelectedSuffix: "个平台",
  batchEnable: "批量启用",
  batchDisable: "批量停用",
  batchArchive: "批量下线归档",
  clearSelection: "清除选择",
  allPlatformsTitleEmpty: "全部平台",
  listDesc: "勾选行首复选框可批量操作；删除为软删除，可恢复。",
  colPlatform: "平台",
  colRating: "总体评分",
  colCounts: "展示数据",
  newPng: "新 PNG",
  deletedPill: "已删除",
  delistedPill: "下线",
  viewRating: "查看 / 调分",
  restore: "恢复",
  edit: "编辑",
  translateBtn: "翻译",
  detailSectionsBtn: "详情三区",
  rewardsFaq: "奖励 / FAQ",
  dataBtn: "数据",
  tagsBtn: "标签",
  del: "删除",
  noPlatformsTitle: "暂无平台",
  noPlatformsDesc: "当前筛选条件下没有平台记录，可调整筛选或新增平台。",
  viewsLabel: "浏览",
  hotnessLabel: "热度",
  clicksLabel: "点击",
  manualPill: "手动",
  ratingDesc: "V3.8 第 2 节：前台只显示一个分数和星级，绝不显示任何“编辑评分”标识；手动调整只在后台审计日志与下方历史里可见。",
  currentScore: "当前生效分数",
  noRating: "暂无评分",
  ratingLockedManual: "手动锁定（管理员调整）",
  ratingSimulated: "模拟默认分（真实评价不足 5 条时显示）",
  ratingAuto: "自动计算（有效用户评价平均）",
  autoScore: "自动计算分（有效评价）",
  noReviews: "暂无评价",
  manualAdjust: "手动调整",
  noManualAdjust: "无手动调整",
  adjustTo: "调整为（0–5 分，保留一位小数）",
  adjustReason: "调整原因（必填，记审计）",
  adjustReasonPlaceholder: "如：合作方最新评测上调",
  saveManualRating: "保存手动评分",
  revertToAuto: "改回自动计算",
  notSet: "未设置",
  starEmptyNote: "留空五档星数时，保存默认评分与条数并清除已存星数分布（分布改按评分拆分）。",
  modifyReason: "修改原因（必填，记审计）",
  defaultReasonPlaceholder: "如：新平台默认展示五星",
  countsReasonPlaceholder: "如：新品上线展示需要",
  saveDefaultRating: "保存默认评分",
  historyTitle: "调整历史",
  historyActive: "生效中",
  historyRevoked: "已撤销",
  countsDesc: "浏览量、热度与展示点击数为展示用数字：手动值锁定后前台即刻显示，不再被自动统计覆盖；改回自动请到“数据调整”页。每次修改须填原因并记审计。浏览量、热度与展示点击数自动值均为按平台种子生成的固定默认值（300–1200），三值盐值各不相同。展示点击数不是真实点击，不影响点击榜单与排序。",
  viewsLabelLong: "浏览量（未手动改时为种子默认值 300–1200）",
  hotnessLabelLong: "热度（未手动改时为种子默认值 300–1200）",
  clicksLabelLong: "展示点击数（未手动改时为种子默认值 300–1200；不是真实点击）",
  saveCounts: "保存展示数据",
  tagsDesc: "勾选该平台的业务标签（多选）；保存后前台卡片与详情页即刻显示，分类页可按标签筛选。停用的标签不可勾选；标签本身（改名/新增/删除）在「标签管理」页维护。",
  noTagsTitle: "暂无标签",
  noTagsDesc: "请先到「标签管理」页新增（标签表未建时请先应用 migration-016）。",
  disabledTagTitle: "已停用，不可打标",
  saveTags: "保存标签",
  trDesc: "按语言编辑简介与官方/推广/备用链接；链接留空 = 沿用平台主链接。状态为“已发布”该语言才在前台生效；缺语言时下方会明确列出警告，前台缺失语言只回退英文并标注机器翻译，绝不显示中文。",
  trIncompleteTitle: "⚠ 多语言未齐全：",
  statusDraft: "草稿",
  statusReviewed: "已校对",
  statusPublished: "已发布",
  dsDesc: "参与条件 / 操作指引 / 风险披露（migration-012）。标题留空 = 沿用类别模板标题；正文必填；状态“草稿”前台不显示。到期日（F3 C5）：留空 = 不过期，到期后前台不再展示该区（后台仍可见、可编辑）。删除行后前台回退到类别模板/平台覆盖内容，不留空区。Fun Web 平台同样在此编辑。",
  dsSectionLabel: "分区",
  dsExpires: "到期日（YYYY-MM-DD）",
  dsExpiresHint: "留空 = 不过期；到期后前台不再展示该区内容（后台仍可见、可编辑）。",
  templateTitle: "（模板标题）",
  noDsRowsTitle: "暂无三区行",
  noDsRowsDesc: "该平台暂无后台写入的三区行，前台按类别模板/平台覆盖显示。",
  confirmDeleteLabel: "确认删除",
  loadFailed: "加载失败",
  stagingUploadDisabled: "测试环境只读：上传已禁用，不会写入生产数据。",
  onlyImages: "只接受图片文件（PNG / SVG / WebP / JPEG）。",
  logoUploaded: "Logo 已上传并填入地址栏；官方 / 用户提供 Logo 请同时填写来源说明，再点保存。",
  uploadFailedRetry: "上传失败，请重试。",
  logoRolledBack: "Logo 已回滚到上一地址（已记审计，前台详情页缓存已失效）。",
  dsBodyRequired: "详情区正文为必填。",
  dsDeleted: "详情区已删除，前台已回退到模板/覆盖内容。",
  stagingSaveDisabled: "测试环境只读：保存已禁用，不会写入生产数据。",
  logoUrlErr: "Logo 地址须为 http(s) URL 或以 / 开头的站内路径。",
  logoOfficialSourceRequired: "官方 Logo 须填写来源（如 Brand Kit 页面或资源出处），不可留空。",
  logoUserSourceRequired: "用户提供的 Logo 须填写来源（如用户上传文件说明），不可留空。",
  platformUpdated: "平台已更新，前台读取 /api/content 或 D1 后同步。",
  platformCreated: "平台已新增。",
  platformDeleted: "平台已删除（软删除，可恢复）。",
  categoryDeleted: "分类已删除。",
  subDeleted: "Fun Web 子类目已删除。",
  platformRestored: "平台已恢复。",
  batchSelectFirst: "请先勾选要批量操作的平台",
  ratingRangeErr: "评分须为 0–5 分，保留一位小数。",
  ratingReasonErr: "调整评分必须填写调整原因（至少 2 个字符）。",
  defaultRatingRangeErr: "默认评分须为 0–5 分，保留一位小数。",
  defaultCountErr: "默认评价数须为 0–100 的整数。",
  starsAllRequired: "默认星数须同时填写 5 星、4 星、3 星、2 星与 1 星条数。",
  starsRangeErr: "默认星数条数须为 0–100 的整数。",
  starsSumErr: "默认星数之和必须为 35 条（35 人模拟评分）。",
  defaultReasonErr: "修改默认评分必须填写原因（至少 2 个字符）。",
  revertedToAuto: "已改回自动计算（由有效用户评价平均分决定）。",
  csvEmpty: "CSV 里没有可导入的行（需要 slug、name、official_url 列）。",
  categoryAdded: "分类已新增。",
  catNameRequired: "分类名称至少填一种语言。",
  subAdded: "Fun Web 子类目已新增。",
  subNameRequired: "英文标准名为必填。",
  urlErrText: "须为 http(s) 开头的完整 URL。",
  countsReasonRequired: "手动修改展示数据必须填写原因（至少 2 个字符），原因会记入审计日志。",
  tagConfirmClose: "标签有未保存的修改，确定关闭并放弃吗？",
  formConfirmCancel: "平台表单有未保存的修改，确定取消并放弃吗？",
  logoStatusNotListed: "不在本轮 Logo 清单内：前台显示原 logo_path。",
  logoKindLabels: {
    jb8: "二次设计（JB8.ai）",
    official: "官方（Brand Kit / 官网资源）",
    user: "用户提供（用户上传的品牌标志）",
  },
  logoPreviewKind: {
    jb8: "（二次设计）",
    official: "（官方）",
    user: "（用户提供）",
  },
  dsSectionLabels: {
    eligibility: "参与条件",
    guide: "操作指引",
    risk: "风险披露",
  },
  catEditTitle: (slug: string) => `分类：${slug}`,
  deleteCategoryTitle: (name: string) => `删除分类「${name}」？`,
  deleteCategoryDesc: "分类下有平台时将拒绝删除。",
  deleteSubTitle: (name: string) => `删除子类目「${name}」？`,
  deleteSubDesc: "有站点的子类目将拒绝删除，请先移走归属。",
  subEditTitle: (slug: string) => `子类目：${slug}`,
  missingLocales: (list: string) => `缺译语言：${list}（前台回退英文名）。`,
  allPlatformsTitle: (total: number) => `全部平台（共 ${total} 家）`,
  selectAria: (name: string) => `选择 ${name}`,
  ratingTitle: (name: string) => `总体评分：${name}`,
  countsTitle: (name: string) => `展示数据：${name}`,
  tagsTitle: (name: string) => `标签：${name}`,
  trTitle: (name: string) => `多语言翻译：${name}`,
  dsTitle: (name: string) => `详情三区：${name}`,
  nameLocaleLabel: (locale: string) => `名称（${locale}，留空回退词典/英文）`,
  descLocaleLabel: (locale: string) => `描述（${locale}，留空回退词典/英文）`,
  subNameLocaleLabel: (locale: string) => `名称（${locale}，留空回退英文）`,
  dsTitleLabel: (locale: string) => `标题（${locale}，留空用模板标题）`,
  dsBodyLabel: (locale: string) => `正文（${locale}）`,
  trName: (locale: string) => `名称（${locale}）`,
  trTagline: (locale: string) => `一句话介绍（${locale}）`,
  trDescription: (locale: string) => `描述（${locale}）`,
  trOfficial: (locale: string) => `官方链接（${locale}，留空用主链接）`,
  trAffiliate: (locale: string) => `推广链接（${locale}，留空用主链接）`,
  trBackup: (locale: string) => `备用链接（${locale}，留空用主链接）`,
  saveTr: (locale: string) => `保存${locale}翻译`,
  saveDs: (locale: string, section: string) => `保存${locale}「${section}」`,
  dsRowsTitle: (count: number) => `已有行（共 ${count} 条）`,
  defaultRatingLabel: (current: string) => `默认评分（当前 ${current}；真实评价不足 5 条时前台显示该分，默认 5.0）`,
  defaultCountLabel: (current: string) => `默认评价数（当前 ${current}；真实评价不足 5 条时前台显示该数，模拟默认 35 条）`,
  defaultStarsLabel: (star: number, current: string) => `默认 ${star} 星条数（当前 ${current}；五档同时填、总和须为 35 条才生效）`,
  starDerived: (s5: number, s4: number, s3: number, s2: number, s1: number, derived: string, total: number) => `星数推导：${s5} 条 5 星 + ${s4} 条 4 星 + ${s3} 条 3 星 + ${s2} 条 2 星 + ${s1} 条 1 星 → 默认展示 ${derived} / ${total} 条（保存后评分与条数按此推导写入，分布直接取显式星数）。`,
  starSumNow: (total: number) => `星数总和当前为 ${total} 条，必须为 35 条才能保存（35 人模拟评分）。`,
  example: (v: string) => `如 ${v}`,
  points: (v: string) => `${v} 分`,
  countItems: (n: number) => `${n} 条`,
  validReviews: (a: number, b: number) => `有效评价 ${a} 条（前台显示 ${b} 条）`,
  trSaved: (name: string, locale: string, published: boolean) => `「${name}」${locale} 翻译已保存（${published ? "已发布，前台该语言即刻生效" : "草稿，前台不显示"}）。`,
  countsUpdated: (name: string, fields: string) => `「${name}」展示数据已更新（${fields}），手动锁定，前台即刻显示，已记审计。`,
  tagsUpdated: (name: string) => `「${name}」标签已更新（已记审计，前台详情页缓存已失效）。`,
  catUpdated: (name: string) => `分类「${name}」已更新，前台分类名与描述即刻同步。`,
  subUpdated: (name: string) => `子类目「${name}」已更新，前台 Fun Web 列表即刻同步。`,
  exportedCsv: (count: number) => `已导出当前页 ${count} 条平台记录为 CSV。`,
  importDone: (ok: number, fail: number) => `批量导入完成：成功 ${ok} 条，失败 ${fail} 条。`,
  batchDone: (succeeded: number, failed: number) => `批量操作完成：成功 ${succeeded} 条，失败 ${failed} 条。`,
  batchConfirm: (action: string, count: number) => `确定批量${action}已选的 ${count} 个平台吗？该操作记审计日志。`,
  batchDisableWord: "停用",
  batchArchiveWord: "下线归档",
  ratingSaved: (name: string, v: string) => `「${name}」总体评分已调整为 ${v}（手动锁定，已记审计；前台只显示分数，不显示任何标识）。`,
  defaultSavedWithStars: (name: string, derived: string, total: number, s5: number, s4: number, s3: number, s2: number, s1: number) => `「${name}」默认展示已改为 ${derived} / ${total} 条（${s5} 条 5 星 + ${s4} 条 4 星 + ${s3} 条 3 星 + ${s2} 条 2 星 + ${s1} 条 1 星，已记审计；真实评价不足 5 条时前台即刻显示，有 ≥5 条真实评价后自动计算接管）。`,
  defaultSavedSimple: (name: string, v: string, c: number) => `「${name}」默认展示已改为 ${v} / ${c} 条（已清除显式星数、改回按分拆分布，已记审计；真实评价不足 5 条时前台即刻显示，有 ≥5 条真实评价后自动计算接管）。`,
  revertRatingConfirm: (name: string) => `确定把「${name}」的总体评分改回自动计算吗？手动调整记录保留在审计日志与调整历史里。`,
  rollbackConfirm: (prev: string) => `确定把 Logo 回滚到上一地址吗？\n${prev}`,
  dsSaved: (name: string, locale: string, section: string, published: boolean) => `「${name}」${locale}「${section}」已保存（${published ? "已发布，前台详情页即刻生效" : "草稿，前台不显示"}）。`,
  dsDeleteConfirm: (name: string, locale: string, section: string) => `确定删除「${name}」${locale}「${section}」吗？删除后前台回退到类别模板/平台覆盖内容。`,
  deletePlatformTitle: (name: string) => `删除平台「${name}」？`,
  deletePlatformDesc: (affiliateEvents: number, translations: number) => `将软删除，可恢复。\n关联：Affiliate 事件 ${affiliateEvents} 条，翻译 ${translations} 条。`,
  uploadFailed: (status: number) => `上传失败（HTTP ${status}）`,
  logoStatusReady: (slug: string, note: string) => `新 PNG 已启用：前台显示 /platforms/${slug}.png（D1 logo_path 未改动，仍为旧地址）${note ? `；${note}` : ""}`,
  logoStatusTextChip: (note: string) => `纯文字 chip：前台显示品牌色底 + 系统字体品牌名（无 Logo 文件，不渲染图片）${note ? `；${note}` : ""}`,
  logoStatusQuality: (note: string) => `质量不足：前台仍显示旧 Logo，不拿新图顶替${note ? `；${note}` : ""}`,
  logoStatusRestricted: (note: string) => `受限：前台仍显示现有 JB8 二次设计，不上线官方素材${note ? `；${note}` : ""}`,
  taggedCount: (n: number) => `已打 ${n} 个标签；保存后记审计（platform.tags.update），前台详情页缓存即刻失效。`,
};

const PLATFORMS_EN: AdminDict["platforms"] = {
  title: "Platforms",
  intro: "Manage platform categories, logos, official and affiliate links, ordering and listing. Fun Web (fun-web) rows are edited on this page like other platforms; detail sections and logo rollback are inline; Fun Web subcategories (adult video / streaming / VPN / sports streaming) are in the section below; tagging is inline via “Tags” (tags themselves are maintained on the “Tags” page). The site syncs after saving.",
  addPlatform: "+ Add platform",
  stagingNotice: "Staging read-only preview: save / upload / delete / batch operations are disabled and nothing is written to production D1; you can only preview each brand's new logo on dark and light backgrounds and check the list status.",
  catSectionTitle: "Platform categories",
  catSectionDesc: "Category names and descriptions come from admin D1 (overview, category, detail, brand and search pages sync immediately); ordering is unique within a category; a category with platforms cannot be deleted.",
  colCategory: "Category",
  colSort: "Order",
  colCount: "Platforms",
  colEnabled: "Enabled",
  colActions: "Actions",
  enabled: "Enabled",
  disabled: "Disabled",
  renameTranslate: "Rename / Translate",
  noCategoriesTitle: "No categories",
  noCategoriesDesc: "No platform categories yet.",
  newCatSlug: "New category slug",
  nameLabel: "Name",
  descLabel: "Description",
  sortLabel: "Order",
  addCategoryBtn: "Add category",
  catEditDesc: "Rename (names in 10 languages), description, ordering, visibility; leaving a language blank deletes that translation, and the site falls back to the dictionary / English for missing languages. At least one language is required; a single language is stored as plain text, multiple languages as a JSON object. The site syncs immediately after saving; audit-logged.",
  enableFrontend: "Enabled (shown on site)",
  saveCategory: "Save category",
  subSectionTitle: "Fun Web subcategories",
  subSectionDesc: "Adult video / streaming / VPN / sports streaming: rename, order, show/hide. A subcategory with sites cannot be deleted (move the assignments in platform editing first, or hide it). Missing languages fall back to the English name on the site and are listed in the missing column.",
  subMigrationMissing: "The subcategory table does not exist yet: apply database/migration-019-funweb-subcategories.sql first, then refresh this page.",
  colSub: "Subcategory",
  colSites: "Sites",
  colMissing: "Missing",
  noSubsTitle: "No subcategories",
  noSubsDesc: "No Fun Web subcategories yet (after applying migration-019 there should be four: adult video / streaming / VPN / sports streaming).",
  newSubSlug: "New subcategory slug",
  englishName: "English standard name",
  englishNameHint: "The site falls back to this name when a language is missing",
  tenLangNamesNote: "Names in 10 languages (F3 C1: fill in when creating; leave a language blank to fall back to the English standard name; you can also fill them in later under “Rename / Translate”).",
  subNamePlaceholder: "Leave blank to use the English standard name",
  addSubBtn: "Add subcategory",
  subEditDesc: "Rename (English standard name), ordering, visibility; leaving a language name blank deletes that translation and the site falls back to English. The Fun Web list syncs immediately after saving; audit-logged.",
  saveSub: "Save subcategory",
  searchLabel: "Search (name / slug)",
  searchPlaceholder: "Search platform name or slug…",
  allCategories: "All categories",
  statusLabel: "Status",
  allStatus: "All",
  listedStatus: "Listed",
  delistedStatus: "Delisted",
  onlyDeleted: "Deleted only",
  exportCsv: "Export CSV",
  importCsv: "Import CSV",
  editPlatform: "Edit platform",
  newPlatform: "New platform",
  slugHint: "Unique identifier, e.g. binance; do not change it casually after creation.",
  brandName: "Brand name",
  categoryLabel: "Category",
  subAssignTitle: "Subcategories",
  noSubsInFormTitle: "No subcategories",
  noSubsInFormDesc: "Add one in “Fun Web subcategories” above first (or apply migration-019 first).",
  subAssignHint: "Multi-select; assignments are saved together with the platform (audit-logged).",
  officialUrl: "Official URL",
  officialUrlHint: "Leave blank if the official site is unverified; never invent a link.",
  affiliateUrl: "Affiliate URL",
  affiliateUrlHint: "Affiliate link, configured separately from the official URL.",
  backupUrl: "Backup URL",
  brandColor: "Brand color",
  brandColorHint: "Hex color, e.g. #7C5CFF.",
  brandColorVerified: "Brand color verified",
  brandColorVerifiedNote: "Verified against the official logo assets.",
  brandColorUnverified: "Unverified: this is a placeholder value. Extract the real value from the official logo assets and update the brand color before launch, then check this box.",
  sortLabelLong: "Order (blank = end of list; conflicts auto-shift)",
  taglineLabel: "Tagline",
  logoPathLabel: "Logo URL (URL or site path)",
  logoPathPlaceholder: "/platforms/xxx.svg or https://…",
  logoPathHint: "Official assets use the official URL; JB8.ai redesigns use a /platforms/xxx.svg site path. You can also click “Upload logo” below to upload a file directly (via /api/uploads; it fills this field automatically, but you still need to click “Save” to write to D1).",
  logoKindLabel: "Logo source",
  logoSourceLabel: "Logo source note",
  logoSourcePlaceholder: "Official: Brand Kit page or asset source; redesign: design note; user-provided: note about the uploaded file",
  logoSourceHint: "Record the actual source honestly; never label a redesign as official, and never label a user-provided logo as official or a redesign. Required for official / user-provided logos.",
  logoPreview: "Logo preview",
  darkBg: "Dark background",
  lightBg: "Light background",
  logoAltDark: "Platform logo preview (dark background)",
  logoAltLight: "Platform logo preview (light background)",
  uploading: "Uploading…",
  uploadLogo: "Upload logo (PNG / SVG / WebP)",
  clearLogo: "Clear logo URL",
  logoSaveNote: "Click “Save” after uploading to write to D1; deleting means clearing the URL and saving (the old URL stays in logo_path_prev and can be rolled back).",
  prevAddress: "Previous URL: ",
  rollbackLogo: "Roll back to previous URL",
  featured: "Featured",
  activeCheck: "Listed",
  adultCheck: "Adult content (18+; the site shows the 18+ badge and the adult compliance section)",
  save: "Save",
  cancel: "Cancel",
  close: "Close",
  batchSelectedPrefix: "Selected",
  batchSelectedSuffix: "platforms",
  batchEnable: "Batch enable",
  batchDisable: "Batch disable",
  batchArchive: "Batch archive (delist)",
  clearSelection: "Clear selection",
  allPlatformsTitleEmpty: "All platforms",
  listDesc: "Tick the checkbox at the start of a row for batch operations; deletion is a soft delete and can be restored.",
  colPlatform: "Platform",
  colRating: "Overall rating",
  colCounts: "Display data",
  newPng: "New PNG",
  deletedPill: "Deleted",
  delistedPill: "Delisted",
  viewRating: "View / adjust score",
  restore: "Restore",
  edit: "Edit",
  translateBtn: "Translate",
  detailSectionsBtn: "Detail sections",
  rewardsFaq: "Rewards / FAQ",
  dataBtn: "Data",
  tagsBtn: "Tags",
  del: "Delete",
  noPlatformsTitle: "No platforms",
  noPlatformsDesc: "No platform records match the current filters; adjust the filters or add a platform.",
  viewsLabel: "Views",
  hotnessLabel: "Hotness",
  clicksLabel: "Clicks",
  manualPill: "Manual",
  ratingDesc: "V3.8 §2: the site shows only one score and star rating, never any “edit rating” marker; manual adjustments are visible only in the admin audit log and the history below.",
  currentScore: "Current score",
  noRating: "No rating",
  ratingLockedManual: "Manually locked (admin adjustment)",
  ratingSimulated: "Simulated default (shown when fewer than 5 real reviews)",
  ratingAuto: "Auto-calculated (average of valid user reviews)",
  autoScore: "Auto-calculated score (valid reviews)",
  noReviews: "No reviews",
  manualAdjust: "Manual adjustment",
  noManualAdjust: "No manual adjustment",
  adjustTo: "Adjust to (0–5, one decimal place)",
  adjustReason: "Reason (required, audit-logged)",
  adjustReasonPlaceholder: "e.g. partner's latest review raised the score",
  saveManualRating: "Save manual rating",
  revertToAuto: "Revert to auto-calculation",
  notSet: "Not set",
  starEmptyNote: "Leaving the five star tiers blank saves the default rating and count and clears the stored star distribution (the distribution is then split by score).",
  modifyReason: "Reason (required, audit-logged)",
  defaultReasonPlaceholder: "e.g. new platform default 5-star display",
  countsReasonPlaceholder: "e.g. launch display needs",
  saveDefaultRating: "Save default rating",
  historyTitle: "Adjustment history",
  historyActive: "In effect",
  historyRevoked: "Revoked",
  countsDesc: "Views, hotness and display clicks are display numbers: a manually set value is locked and shown on the site immediately, no longer overwritten by automatic stats; to revert to automatic, use the “Display Overrides” page. Every change needs a reason and is audit-logged. The automatic values for views, hotness and display clicks are fixed defaults generated from the platform seed (300–1200), each with a different salt. Display clicks are not real clicks and do not affect the leaderboard or ordering.",
  viewsLabelLong: "Views (seed default 300–1200 unless manually changed)",
  hotnessLabelLong: "Hotness (seed default 300–1200 unless manually changed)",
  clicksLabelLong: "Display clicks (seed default 300–1200 unless manually changed; not real clicks)",
  saveCounts: "Save display data",
  tagsDesc: "Tick this platform's business tags (multi-select); cards and detail pages show them immediately after saving, and category pages can filter by tag. Disabled tags cannot be ticked; tags themselves (rename / add / delete) are maintained on the “Tags” page.",
  noTagsTitle: "No tags",
  noTagsDesc: "Add tags on the “Tags” page first (if the tag table does not exist yet, apply migration-016 first).",
  disabledTagTitle: "Disabled; cannot be tagged",
  saveTags: "Save tags",
  trDesc: "Edit the tagline and official / affiliate / backup links per language; leaving a link blank keeps the platform's main link. A language only takes effect on the site when its status is “Published”; missing languages are listed as warnings below, and the site falls back to English (marked as machine translation) for missing languages, never showing Chinese.",
  trIncompleteTitle: "⚠ Incomplete translations:",
  statusDraft: "Draft",
  statusReviewed: "Proofread",
  statusPublished: "Published",
  dsDesc: "Eligibility / guide / risk disclosure (migration-012). Leaving the title blank keeps the category template title; body is required; “Draft” is not shown on the site. Expiry (F3 C5): blank = never expires; after expiry the section is no longer shown on the site (still visible and editable in admin). Deleting a row falls back to the category template / platform override, leaving no empty section. Fun Web platforms are edited here too.",
  dsSectionLabel: "Section",
  dsExpires: "Expiry date (YYYY-MM-DD)",
  dsExpiresHint: "Blank = never expires; after expiry the section is no longer shown on the site (still visible and editable in admin).",
  templateTitle: "(template title)",
  noDsRowsTitle: "No detail-section rows",
  noDsRowsDesc: "This platform has no admin-written detail-section rows; the site shows the category template / platform override.",
  confirmDeleteLabel: "Confirm delete",
  loadFailed: "Failed to load",
  stagingUploadDisabled: "Staging is read-only: uploads are disabled and nothing is written to production.",
  onlyImages: "Only image files are accepted (PNG / SVG / WebP / JPEG).",
  logoUploaded: "Logo uploaded and filled into the URL field. For official / user-provided logos, also fill in the source note, then save.",
  uploadFailedRetry: "Upload failed, please retry.",
  logoRolledBack: "Logo rolled back to the previous URL (audit-logged; the detail-page cache is invalidated).",
  dsBodyRequired: "Detail-section body is required.",
  dsDeleted: "Detail section deleted; the site falls back to the template / override content.",
  stagingSaveDisabled: "Staging is read-only: saving is disabled and nothing is written to production.",
  logoUrlErr: "Logo URL must be an http(s) URL or a site path starting with /.",
  logoOfficialSourceRequired: "Official logos require a source (e.g. Brand Kit page or asset source); it cannot be empty.",
  logoUserSourceRequired: "User-provided logos require a source (e.g. note about the uploaded file); it cannot be empty.",
  platformUpdated: "Platform updated; the site syncs after reading /api/content or D1.",
  platformCreated: "Platform created.",
  platformDeleted: "Platform deleted (soft delete; can be restored).",
  categoryDeleted: "Category deleted.",
  subDeleted: "Fun Web subcategory deleted.",
  platformRestored: "Platform restored.",
  batchSelectFirst: "Select the platforms to batch-operate first",
  ratingRangeErr: "Rating must be 0–5, one decimal place.",
  ratingReasonErr: "Adjusting the rating requires a reason (at least 2 characters).",
  defaultRatingRangeErr: "Default rating must be 0–5, one decimal place.",
  defaultCountErr: "Default review count must be an integer from 0 to 100.",
  starsAllRequired: "Default star counts require all five tiers: 5, 4, 3, 2 and 1 stars.",
  starsRangeErr: "Default star counts must be integers from 0 to 100.",
  starsSumErr: "Default star counts must total 35 (35-person simulated ratings).",
  defaultReasonErr: "Changing the default rating requires a reason (at least 2 characters).",
  revertedToAuto: "Reverted to auto-calculation (average of valid user reviews).",
  csvEmpty: "The CSV has no importable rows (slug, name and official_url columns are required).",
  categoryAdded: "Category added.",
  catNameRequired: "Category name needs at least one language.",
  subAdded: "Fun Web subcategory added.",
  subNameRequired: "English standard name is required.",
  urlErrText: "Must be a full URL starting with http(s).",
  countsReasonRequired: "Manually changing display data requires a reason (at least 2 characters); the reason is written to the audit log.",
  tagConfirmClose: "Tags have unsaved changes. Close and discard them?",
  formConfirmCancel: "The platform form has unsaved changes. Cancel and discard them?",
  logoStatusNotListed: "Not in this logo round: the site shows the original logo_path.",
  logoKindLabels: {
    jb8: "JB8.ai redesign",
    official: "Official (Brand Kit / official assets)",
    user: "User-provided (user-uploaded brand mark)",
  },
  logoPreviewKind: {
    jb8: " (JB8.ai redesign)",
    official: " (Official)",
    user: " (User-provided)",
  },
  dsSectionLabels: {
    eligibility: "Eligibility",
    guide: "Guide",
    risk: "Risk disclosure",
  },
  catEditTitle: (slug: string) => `Category: ${slug}`,
  deleteCategoryTitle: (name: string) => `Delete category “${name}”?`,
  deleteCategoryDesc: "Deletion is refused while the category still has platforms.",
  deleteSubTitle: (name: string) => `Delete subcategory “${name}”?`,
  deleteSubDesc: "Deletion is refused while the subcategory still has sites; move the assignments first.",
  subEditTitle: (slug: string) => `Subcategory: ${slug}`,
  missingLocales: (list: string) => `Missing translations: ${list} (site falls back to English names).`,
  allPlatformsTitle: (total: number) => `All platforms (${total})`,
  selectAria: (name: string) => `Select ${name}`,
  ratingTitle: (name: string) => `Overall rating: ${name}`,
  countsTitle: (name: string) => `Display data: ${name}`,
  tagsTitle: (name: string) => `Tags: ${name}`,
  trTitle: (name: string) => `Translations: ${name}`,
  dsTitle: (name: string) => `Detail sections: ${name}`,
  nameLocaleLabel: (locale: string) => `Name (${locale}; blank falls back to dictionary / English)`,
  descLocaleLabel: (locale: string) => `Description (${locale}; blank falls back to dictionary / English)`,
  subNameLocaleLabel: (locale: string) => `Name (${locale}; blank falls back to English)`,
  dsTitleLabel: (locale: string) => `Title (${locale}; blank uses the template title)`,
  dsBodyLabel: (locale: string) => `Body (${locale})`,
  trName: (locale: string) => `Name (${locale})`,
  trTagline: (locale: string) => `Tagline (${locale})`,
  trDescription: (locale: string) => `Description (${locale})`,
  trOfficial: (locale: string) => `Official URL (${locale}; blank uses the main link)`,
  trAffiliate: (locale: string) => `Affiliate URL (${locale}; blank uses the main link)`,
  trBackup: (locale: string) => `Backup URL (${locale}; blank uses the main link)`,
  saveTr: (locale: string) => `Save ${locale} translation`,
  saveDs: (locale: string, section: string) => `Save ${locale} “${section}”`,
  dsRowsTitle: (count: number) => `Existing rows (${count})`,
  defaultRatingLabel: (current: string) => `Default rating (currently ${current}; shown when fewer than 5 real reviews, default 5.0)`,
  defaultCountLabel: (current: string) => `Default review count (currently ${current}; shown when fewer than 5 real reviews, simulated default 35)`,
  defaultStarsLabel: (star: number, current: string) => `Default ${star}-star count (currently ${current}; fill all five tiers, total must be 35 to take effect)`,
  starDerived: (s5: number, s4: number, s3: number, s2: number, s1: number, derived: string, total: number) => `Derived from stars: ${s5}×5★ + ${s4}×4★ + ${s3}×3★ + ${s2}×2★ + ${s1}×1★ → default display ${derived} / ${total} (rating and count are written from this derivation; the distribution uses the explicit star counts).`,
  starSumNow: (total: number) => `Star total is now ${total}; it must be 35 to save (35-person simulated ratings).`,
  example: (v: string) => `e.g. ${v}`,
  points: (v: string) => `${v} pts`,
  countItems: (n: number) => `${n}`,
  validReviews: (a: number, b: number) => `${a} valid reviews (${b} shown on site)`,
  trSaved: (name: string, locale: string, published: boolean) => `Translation saved for “${name}” (${locale}) (${published ? "published — live on the site for this language" : "draft — not shown on the site"}).`,
  countsUpdated: (name: string, fields: string) => `Display data updated for “${name}” (${fields}); manually locked, live on the site immediately, audit-logged.`,
  tagsUpdated: (name: string) => `Tags updated for “${name}” (audit-logged; the detail-page cache is invalidated).`,
  catUpdated: (name: string) => `Category “${name}” updated; category names and descriptions sync to the site immediately.`,
  subUpdated: (name: string) => `Subcategory “${name}” updated; the Fun Web list syncs immediately.`,
  exportedCsv: (count: number) => `Exported ${count} platform records from this page as CSV.`,
  importDone: (ok: number, fail: number) => `Bulk import done: ${ok} succeeded, ${fail} failed.`,
  batchDone: (succeeded: number, failed: number) => `Batch operation done: ${succeeded} succeeded, ${failed} failed.`,
  batchConfirm: (action: string, count: number) => `Batch-${action} ${count} selected platforms? This is written to the audit log.`,
  batchDisableWord: "disable",
  batchArchiveWord: "archive (delist)",
  ratingSaved: (name: string, v: string) => `Overall rating for “${name}” set to ${v} (manually locked, audit-logged; the site shows only the score, no marker).`,
  defaultSavedWithStars: (name: string, derived: string, total: number, s5: number, s4: number, s3: number, s2: number, s1: number) => `Default display for “${name}” is now ${derived} / ${total} (${s5}×5★ + ${s4}×4★ + ${s3}×3★ + ${s2}×2★ + ${s1}×1★, audit-logged; shown immediately when fewer than 5 real reviews, auto-calculation takes over at ≥5 real reviews).`,
  defaultSavedSimple: (name: string, v: string, c: number) => `Default display for “${name}” is now ${v} / ${c} (explicit star counts cleared, distribution split by score again, audit-logged; shown immediately when fewer than 5 real reviews, auto-calculation takes over at ≥5 real reviews).`,
  revertRatingConfirm: (name: string) => `Revert “${name}” overall rating to auto-calculation? Manual adjustment records stay in the audit log and history.`,
  rollbackConfirm: (prev: string) => `Roll back the logo to the previous URL?\n${prev}`,
  dsSaved: (name: string, locale: string, section: string, published: boolean) => `Detail section saved for “${name}” (${locale}, “${section}”) (${published ? "published — live on the detail page immediately" : "draft — not shown on the site"}).`,
  dsDeleteConfirm: (name: string, locale: string, section: string) => `Delete the “${section}” section for “${name}” (${locale})? The site falls back to the category template / platform override.`,
  deletePlatformTitle: (name: string) => `Delete platform “${name}”?`,
  deletePlatformDesc: (affiliateEvents: number, translations: number) => `This soft-deletes the platform; it can be restored.\nLinked: ${affiliateEvents} Affiliate events, ${translations} translations.`,
  uploadFailed: (status: number) => `Upload failed (HTTP ${status})`,
  logoStatusReady: (slug: string, note: string) => `New PNG enabled: the site shows /platforms/${slug}.png (D1 logo_path unchanged, still the old URL)${note ? `; ${note}` : ""}`,
  logoStatusTextChip: (note: string) => `Text-only chip: the site shows the brand color with the brand name in system font (no logo file, no image rendered)${note ? `; ${note}` : ""}`,
  logoStatusQuality: (note: string) => `Quality insufficient: the site keeps the old logo; the new image is not used${note ? `; ${note}` : ""}`,
  logoStatusRestricted: (note: string) => `Restricted: the site keeps the existing JB8.ai redesign; official assets are not published${note ? `; ${note}` : ""}`,
  taggedCount: (n: number) => `${n} tags assigned; saving writes to the audit log (platform.tags.update) and invalidates the detail-page cache immediately.`,
};

/* wave ③ B 批：users 分区（app/admin/users/page.tsx）。角色名展示复用顶层 roles 区，不另造。 */
const USERS_ZH: AdminDict["users"] = {
  pageTitle: "用户与登录",
  pageIntro: "管理员账号由超级管理员管理；前台注册用户（Google / Telegram 登录）只读查看与启停。登录按钮只放在独立登录 / 注册页面，不放首页主视觉。",
  tabAdmin: "管理员账号",
  tabUser: "注册用户",
  tabBans: "封禁记录",
  tabDeletion: "注销申请",
  addAdminBtn: "+ 新增管理员",
  formEmail: "邮箱",
  formDisplayName: "显示名称",
  formInitPassword: "初始密码（≥8 位，含字母数字）",
  formRole: "角色",
  createBtn: "创建",
  cancelBtn: "取消",
  resetNewPassword: "新密码（≥8 位，含字母数字）",
  resetConfirmPassword: "再次输入新密码",
  resetNote: "密码以掩码输入，不在弹窗里明文显示；提交后记审计日志。请通过安全渠道把新密码告知对方，不要在聊天记录里明文发送。",
  confirmResetBtn: "确认重置",
  sectionAdmins: "管理员",
  colName: "名称",
  colStatus: "状态",
  colMfa: "MFA",
  colLastLogin: "最后登录",
  colActions: "操作",
  statusEnabled: "启用",
  statusDisabled: "禁用",
  mfaBound: "已绑定",
  mfaUnbound: "未绑定",
  resetPasswordBtn: "重置密码",
  revokeMfaBtn: "撤销 MFA",
  revokeSessionsBtn: "撤销全部会话",
  deleteBtn: "删除",
  emptyAdminsTitle: "暂无管理员",
  emptyAdminsDesc: "当前账号无权查看（仅超级管理员），或尚未创建管理员账号。",
  loadFailed: "加载失败",
  okAdminCreated: "管理员账号已创建。",
  okAdminDeleted: "管理员已删除。",
  okFrontUserUpdated: "用户状态已更新。",
  errPasswordWeak: "新密码至少 8 位且须同时包含字母与数字。",
  errPasswordMismatch: "两次输入的新密码不一致。",
  trendTitle: "近 30 天注册趋势",
  trendSource: "来源：users · 按 created_at 按日统计新增",
  newUsersLabel: "新增用户",
  providerTitle: "注册渠道分布",
  providerSource: "来源：users · 按 provider 分组",
  donutCenterUsers: "用户",
  statusTitle: "账号状态分布",
  statusSource: "来源：users · 按 status 分组",
  userStatusNormal: "正常",
  colUser: "用户",
  colLoginMethod: "登录方式",
  colRegisteredAt: "注册时间",
  emptyUsersTitle: "暂无注册用户",
  emptyUsersDesc: "还没有前台注册用户。",
  loginConfigTitle: "登录配置状态",
  loginConfigDesc: "实时读服务端环境变量（只判断是否配置，不展示密钥值）；密钥由用户在服务端环境变量里配置。",
  colConfigStatus: "配置状态",
  colDesc: "说明",
  googleOAuth: "Google OAuth",
  telegramLogin: "Telegram 登录",
  emailPassword: "邮箱密码",
  configured: "已配置",
  notConfigured: "未配置",
  emailEnabled: "已开通",
  googleConfiguredDesc: "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET 已配置，前台 Google 登录可用。",
  googleNotConfiguredDesc: "须配置 GOOGLE_CLIENT_ID 与 GOOGLE_CLIENT_SECRET；未配置前入口明确标注“未配置”，不得模拟成功。",
  telegramConfiguredDesc: "TELEGRAM_BOT_TOKEN / TELEGRAM_BOT_ID 已配置，前台 Telegram 登录可用。",
  telegramNotConfiguredDesc: "须配置 TELEGRAM_BOT_TOKEN 与 TELEGRAM_BOT_ID；未配置前入口明确标注“未配置”。",
  emailDesc: "邮箱注册登录已上线（PBKDF2 哈希存储）。",
  loginHistoryTitle: "管理员登录历史（最近 10 条）",
  loginHistoryDesc: "来源：audit_logs · action=admin.login，含登录 IP。",
  colTime: "时间",
  colAccount: "账号",
  colIp: "IP",
  emptyLoginTitle: "暂无登录记录",
  emptyLoginDesc: "还没有管理员登录记录。",
  sectionDeletionsDesc: "用户在用户中心提交注销申请后进入此处。处理仅超级管理员：通过则账号立即停用（status=disabled，不物理删号，保留审计与内容归属）并吊销全部登录会话；驳回则账号可继续使用。两种处理都会按用户语言发通知并记审计。",
  colAppliedAt: "申请时间",
  colDelReason: "注销原因",
  colReason: "原因",
  colProcessed: "处理",
  accountStatusPrefix: "账号状态：",
  resolveReasonPrefix: "原因：",
  resolveNoteLabel: "处理备注（可选，写入申请与通知）",
  resolveNotePlaceholder: "如：已核对身份，通过注销",
  approveBtn: "通过并停用账号",
  rejectBtn: "驳回申请",
  emptyDeletionTitle: "暂无注销申请",
  emptyDeletionDesc: "当前状态下没有注销申请记录；用户提交后会显示在这里。",
  processBtn: "处理",
  bansUserTitle: "用户封禁",
  bansUserDesc: "封禁用户时立即吊销其全部登录会话；需填原因与期限，到期自动解封或手动解封。",
  bansIpTitle: "IP 封禁",
  bansIpDesc: "IP 只存哈希，不在页面展示完整 IP；默认只封写操作，不封只读访问。",
  colUserId: "用户 ID",
  colExpires: "到期",
  colOperator: "操作人",
  colIpHash: "IP 哈希",
  permanent: "永久",
  banActive: "封禁中",
  banRevoked: "已解封",
  emptyUserBansTitle: "暂无用户封禁",
  emptyUserBansDesc: "还没有用户封禁记录；去趣社区管理页执行封禁。",
  emptyIpBansTitle: "暂无 IP 封禁",
  emptyIpBansDesc: "还没有 IP 封禁记录。",
  footerNote: "密钥只放服务端环境变量，绝不写入前端代码或提交到仓库。",
  sectionAdminsCount: (n: number) => `管理员（共 ${n} 人）`,
  sectionUsersCount: (n: number) => `注册用户（共 ${n} 人）`,
  sectionDeletionsCount: (n: number) => `注销申请（共 ${n} 条）`,
  bansUserCount: (n: number) => `用户封禁（${n} 条）`,
  bansIpCount: (n: number) => `IP 封禁（${n} 条）`,
  resetTitle: (email: string) => `重置密码：${email}`,
  resolveTitle: (email: string) => `处理注销申请：${email}`,
  confirmSetRole: (email: string, roleLabel: string) => `确定把 ${email} 的角色改为 ${roleLabel} 吗？改角色立即生效，该操作记审计日志。`,
  okSetRole: (email: string, roleLabel: string) => `${email} 角色已改为 ${roleLabel}。`,
  okSetStatus: (email: string, enabled: boolean) => `${email} 已${enabled ? "启用" : "禁用"}。`,
  okPasswordReset: (email: string) => `${email} 密码已重置（请通过安全渠道把新密码告知对方，不要在聊天记录里明文发送）。`,
  okMfaRevoked: (email: string) => `${email} 的 MFA 已撤销，恢复仅密码登录；其全部会话已吊销。`,
  okSessionsRevoked: (email: string, count: number) => `${email} 的全部会话已撤销（共 ${count} 个）。`,
  okDeletionApproved: (email: string) => `${email} 的注销申请已通过，账号已停用。`,
  okDeletionRejected: (email: string) => `${email} 的注销申请已驳回，账号可继续使用。`,
  confirmEnableAdmin: (email: string) => `确定启用管理员 ${email} 吗？该操作记审计日志。`,
  confirmDisableAdmin: (email: string) => `确定禁用管理员 ${email} 吗？禁用后该账号无法登录管理端。该操作记审计日志。`,
  confirmRevokeMfa: (email: string) => `确定撤销 ${email} 的 MFA 吗？撤销后该账号恢复仅密码登录，同时吊销其全部会话（对方须重新登录）。该操作记审计日志。`,
  confirmRevokeSessions: (email: string) => `确定撤销 ${email} 的全部登录会话吗？对方须重新登录。该操作记审计日志。`,
  confirmDeleteAdmin: (email: string) => `确定删除管理员 ${email} 吗？该操作不可恢复；最后一名超级管理员不可删除。`,
  confirmDisableFrontUser: (name: string) => `确定禁用注册用户 ${name} 吗？禁用后该用户无法登录前台。该操作记审计日志。`,
  confirmEnableFrontUser: (name: string) => `确定启用注册用户 ${name} 吗？该操作记审计日志。`,
  confirmApproveDeletion: (email: string) => `确定通过 ${email} 的注销申请吗？通过后账号立即停用（status=disabled，不物理删号）并吊销全部登录会话，用户会收到通知。`,
  providerLabels: { google: "Google", telegram: "Telegram", email: "邮箱" },
  delStatusLabels: { pending: "待处理", approved: "已通过", rejected: "已驳回" },
};

const USERS_EN: AdminDict["users"] = {
  pageTitle: "Users & Login",
  pageIntro: "Admin accounts are managed by Super Admins; front-end registered users (Google / Telegram sign-in) are view-only with enable/disable. Sign-in buttons live only on the standalone sign-in / sign-up pages, never in the homepage hero.",
  tabAdmin: "Admin accounts",
  tabUser: "Registered users",
  tabBans: "Ban records",
  tabDeletion: "Deletion requests",
  addAdminBtn: "+ New admin",
  formEmail: "Email",
  formDisplayName: "Display name",
  formInitPassword: "Initial password (≥8 chars, letters + digits)",
  formRole: "Role",
  createBtn: "Create",
  cancelBtn: "Cancel",
  resetNewPassword: "New password (≥8 chars, letters + digits)",
  resetConfirmPassword: "Confirm new password",
  resetNote: "Passwords are entered masked, never shown in plain text in a dialog; the reset is audit-logged. Share the new password through a secure channel, never in plain text in chat.",
  confirmResetBtn: "Confirm reset",
  sectionAdmins: "Admins",
  colName: "Name",
  colStatus: "Status",
  colMfa: "MFA",
  colLastLogin: "Last sign-in",
  colActions: "Actions",
  statusEnabled: "Enabled",
  statusDisabled: "Disabled",
  mfaBound: "Bound",
  mfaUnbound: "Not bound",
  resetPasswordBtn: "Reset password",
  revokeMfaBtn: "Revoke MFA",
  revokeSessionsBtn: "Revoke all sessions",
  deleteBtn: "Delete",
  emptyAdminsTitle: "No admins yet",
  emptyAdminsDesc: "The current account cannot view this (Super Admin only), or no admin accounts have been created yet.",
  loadFailed: "Failed to load",
  okAdminCreated: "Admin account created.",
  okAdminDeleted: "Admin deleted.",
  okFrontUserUpdated: "User status updated.",
  errPasswordWeak: "The new password must be at least 8 characters and contain both letters and digits.",
  errPasswordMismatch: "The two new passwords do not match.",
  trendTitle: "Registrations in the last 30 days",
  trendSource: "Source: users · new sign-ups per day by created_at",
  newUsersLabel: "New users",
  providerTitle: "Sign-up channels",
  providerSource: "Source: users · grouped by provider",
  donutCenterUsers: "Users",
  statusTitle: "Account status",
  statusSource: "Source: users · grouped by status",
  userStatusNormal: "Active",
  colUser: "User",
  colLoginMethod: "Sign-in method",
  colRegisteredAt: "Registered at",
  emptyUsersTitle: "No registered users yet",
  emptyUsersDesc: "There are no front-end registered users yet.",
  loginConfigTitle: "Sign-in configuration",
  loginConfigDesc: "Reads server environment variables live (only whether each is configured, never secret values); secrets are configured by the user in server environment variables.",
  colConfigStatus: "Configuration",
  colDesc: "Details",
  googleOAuth: "Google OAuth",
  telegramLogin: "Telegram login",
  emailPassword: "Email & password",
  configured: "Configured",
  notConfigured: "Not configured",
  emailEnabled: "Enabled",
  googleConfiguredDesc: "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are configured; front-end Google sign-in is available.",
  googleNotConfiguredDesc: "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are required; until configured, the entry is clearly marked “Not configured” and must never fake a success.",
  telegramConfiguredDesc: "TELEGRAM_BOT_TOKEN / TELEGRAM_BOT_ID are configured; front-end Telegram sign-in is available.",
  telegramNotConfiguredDesc: "TELEGRAM_BOT_TOKEN and TELEGRAM_BOT_ID are required; until configured, the entry is clearly marked “Not configured”.",
  emailDesc: "Email sign-up and sign-in are live (PBKDF2-hashed storage).",
  loginHistoryTitle: "Admin sign-in history (latest 10)",
  loginHistoryDesc: "Source: audit_logs · action=admin.login, incl. sign-in IP.",
  colTime: "Time",
  colAccount: "Account",
  colIp: "IP",
  emptyLoginTitle: "No sign-in records yet",
  emptyLoginDesc: "No admin sign-in records yet.",
  sectionDeletionsDesc: "Requests submitted by users in the user center land here. Super Admins only: approving disables the account immediately (status=disabled, no physical deletion, audit and content ownership kept) and revokes all sign-in sessions; rejecting lets the account continue. Both actions notify the user in their language and are audit-logged.",
  colAppliedAt: "Requested at",
  colDelReason: "Reason for deletion",
  colReason: "Reason",
  colProcessed: "Processed",
  accountStatusPrefix: "Account status: ",
  resolveReasonPrefix: "Reason: ",
  resolveNoteLabel: "Handling note (optional, written to the request and the notification)",
  resolveNotePlaceholder: "e.g. Identity verified, deletion approved",
  approveBtn: "Approve & disable account",
  rejectBtn: "Reject request",
  emptyDeletionTitle: "No deletion requests",
  emptyDeletionDesc: "No deletion requests under the current status; new submissions will appear here.",
  processBtn: "Handle",
  bansUserTitle: "User bans",
  bansUserDesc: "Banning a user immediately revokes all of their sign-in sessions; a reason and an expiry are required — bans auto-lift at expiry or can be lifted manually.",
  bansIpTitle: "IP bans",
  bansIpDesc: "IPs are stored as hashes only and never shown in full on this page; by default only write actions are blocked, read access is not.",
  colUserId: "User ID",
  colExpires: "Expires",
  colOperator: "Operator",
  colIpHash: "IP hash",
  permanent: "Permanent",
  banActive: "Banned",
  banRevoked: "Lifted",
  emptyUserBansTitle: "No user bans",
  emptyUserBansDesc: "No user ban records yet; apply bans from the Fun Community admin page.",
  emptyIpBansTitle: "No IP bans",
  emptyIpBansDesc: "No IP ban records yet.",
  footerNote: "Secrets live only in server environment variables — never in front-end code or the repo.",
  sectionAdminsCount: (n: number) => `Admins (${n})`,
  sectionUsersCount: (n: number) => `Registered users (${n})`,
  sectionDeletionsCount: (n: number) => `Deletion requests (${n})`,
  bansUserCount: (n: number) => `User bans (${n})`,
  bansIpCount: (n: number) => `IP bans (${n})`,
  resetTitle: (email: string) => `Reset password: ${email}`,
  resolveTitle: (email: string) => `Handle deletion request: ${email}`,
  confirmSetRole: (email: string, roleLabel: string) => `Change ${email}'s role to ${roleLabel}? The change takes effect immediately and is audit-logged.`,
  okSetRole: (email: string, roleLabel: string) => `${email}'s role has been changed to ${roleLabel}.`,
  okSetStatus: (email: string, enabled: boolean) => `${email} has been ${enabled ? "enabled" : "disabled"}.`,
  okPasswordReset: (email: string) => `${email}'s password has been reset (share the new password through a secure channel, never in plain text in chat).`,
  okMfaRevoked: (email: string) => `${email}'s MFA has been revoked; the account is back to password-only sign-in and all sessions have been revoked.`,
  okSessionsRevoked: (email: string, count: number) => `All sessions for ${email} have been revoked (${count} in total).`,
  okDeletionApproved: (email: string) => `${email}'s deletion request has been approved; the account is now disabled.`,
  okDeletionRejected: (email: string) => `${email}'s deletion request has been rejected; the account can continue to be used.`,
  confirmEnableAdmin: (email: string) => `Enable admin ${email}? This is audit-logged.`,
  confirmDisableAdmin: (email: string) => `Disable admin ${email}? The account will no longer be able to sign in to the admin panel. This is audit-logged.`,
  confirmRevokeMfa: (email: string) => `Revoke ${email}'s MFA? The account will return to password-only sign-in and all of its sessions will be revoked (the user must sign in again). This is audit-logged.`,
  confirmRevokeSessions: (email: string) => `Revoke all sign-in sessions for ${email}? The user must sign in again. This is audit-logged.`,
  confirmDeleteAdmin: (email: string) => `Delete admin ${email}? This cannot be undone; the last Super Admin cannot be deleted.`,
  confirmDisableFrontUser: (name: string) => `Disable registered user ${name}? The user will no longer be able to sign in to the site. This is audit-logged.`,
  confirmEnableFrontUser: (name: string) => `Enable registered user ${name}? This is audit-logged.`,
  confirmApproveDeletion: (email: string) => `Approve ${email}'s deletion request? The account is disabled immediately (status=disabled, no physical deletion) and all sign-in sessions are revoked; the user will be notified.`,
  providerLabels: { google: "Google", telegram: "Telegram", email: "Email" },
  delStatusLabels: { pending: "Pending", approved: "Approved", rejected: "Rejected" },
};

const REWARDS_ZH: AdminDict["rewards"] = {
  title: "奖励与平台内容",
  intro: "按平台、按语言管理奖励卡、FAQ 与平台公告。奖励卡含免责小字（默认文案按语言自动填入，可编辑，存在数据库里，不写死在前端）；前台公告区改版须等用户批准设计稿，本页不改前台。",
  source: "D1 · platform_rewards / platform_faqs / platform_announcements",
  platformLabel: "平台",
  warnTitle: "⚠ 多语言未齐全——发布前请注意（缺失语言前台将回退英文并标注机器翻译，绝不显示中文）：",
  completeNote: "✓ 该平台翻译 / 奖励 / FAQ / 公告十语言已齐全（或暂无须多语言的内容）。",
  rewardSectionDesc: "每平台每语言一张奖励卡；已核实/待核实/已结束/无公开活动四种状态都会被公开接口返回（草稿除外）。待核实/已结束/无公开活动前台不放强促销按钮。免责小字放在奖励卡片底部、领奖按钮下方，字号小于正文。",
  exchangeTitle: "交易所奖励展示口径：只展示面向用户的欢迎奖励",
  exchangeDesc: "标题、正文、徽章、条款里只写新用户注册奖励、首存奖励、手续费折扣等用户向福利；返佣 / 佣金分成计划不在前台展示，请勿写入（推荐人佣金比例请勿写入；Affiliate 推广链接本身仍保留在平台链接中）。Casino 与 Fun Web 不受此限。",
  rewardEmptyTitle: "本语言暂无奖励",
  rewardEmptyDesc: "还没有该语言的奖励信息，填写下方表单并保存即可创建。",
  titleLabel: "标题",
  titlePlaceholder: "如：新用户专享奖励",
  ctaLabel: "按钮文案",
  ctaPlaceholder: "如：立即领取（待核实/已结束/无公开活动请留空）",
  badgeLabel: "徽章",
  badgePlaceholder: "如：限时 / 独家",
  statusLabel: "状态",
  sourceUrlLabel: "来源 URL",
  sourceUrlPlaceholder: "https://…",
  sourceUrlHint: "选填；已填须为 HTTPS 链接。仅作后台内部可追溯，前台奖励卡只显示核验日期，不显示来源链接。",
  verifiedAtLabel: "核验日期",
  verifiedAtHint: "非草稿状态必填；前台按页面语言显示“最后核验时间”。",
  expiresAtLabel: "到期日",
  expiresAtHint: "留空 = 不过期；到期后前台不再展示该奖励（后台仍可见、可编辑）。",
  verifiedByLabel: "核验人",
  verifiedByPlaceholder: "如：rewards-research-20261127",
  verifiedByHint: "非草稿状态必填；记录是谁核验了这条奖励。",
  bodyLabel: "奖励文案",
  bodyPlaceholderExchange: "用户向欢迎奖励，如：新用户注册奖励、首存奖励、手续费折扣、有效期等（不要写返佣 / 佣金分成）。",
  bodyPlaceholderDefault: "奖励内容，如：首存匹配、返现比例、有效期等。",
  termsLabel: "条款",
  termsPlaceholder: "领取条件、 wagering 要求、限制条款等。",
  disclaimerLabel: "免责小字（奖励卡片底部、领奖按钮下方，字号小于正文）",
  disclaimerHint: "留空保存时按当前语言自动填入默认文案；已填内容可随时改，存在数据库里，不写死在前端。",
  saveReward: "保存奖励信息",
  deleteReward: "删除本语言奖励",
  faqSectionDesc: "前台详情页 FAQ 按语言展示；无本语言已发布条目时公开接口整组回退英文并标注。",
  colSort: "排序",
  colQuestion: "问题",
  colAnswer: "答案",
  colStatus: "状态",
  colActions: "操作",
  draftLabel: "草稿",
  publishedLabel: "已发布",
  edit: "编辑",
  del: "删除",
  faqEmptyTitle: "本语言暂无 FAQ",
  faqEmptyDesc: "还没有该语言的 FAQ 条目。",
  faqEditTitle: "编辑 FAQ",
  faqAddTitle: "新增 FAQ",
  questionLabel: "问题",
  sortLabel: "排序",
  answerLabel: "答案",
  saveFaq: "保存 FAQ",
  cancelEdit: "取消编辑",
  annSectionDesc: "按语言管理平台公告；发布时自动写发布时间。",
  annNotice: "注意：平台公告目前前台不渲染，仅作历史数据管理，待产品定夺是否恢复公告流。请勿以“已发布”理解为前台可见。",
  annEmptyTitle: "本语言暂无公告",
  annEmptyDesc: "还没有该语言的平台公告。",
  annEditTitle: "编辑公告",
  annAddTitle: "新增公告",
  annBodyLabel: "正文",
  saveAnn: "保存公告",
  loadFailed: "加载失败",
  rewardDeleted: "奖励信息已删除。",
  faqUpdated: "FAQ 已更新。",
  faqAdded: "FAQ 已新增。",
  faqDeleted: "FAQ 已删除。",
  annUpdated: "公告已更新。",
  annAdded: "公告已新增。",
  annDeleted: "公告已删除。",
  rewardSectionTitle: (name: string, locale: string) => `奖励卡 · ${name} · ${locale}`,
  faqSectionTitle: (locale: string) => `FAQ · ${locale}`,
  annSectionTitle: (locale: string) => `平台公告 · ${locale}`,
  savedReward: (locale: string, status: string) => `奖励信息已保存（${locale}，${status}；免责小字已写入数据库，可随时再改）。`,
  confirmDeleteReward: (locale: string) => `确定删除 ${locale} 的奖励信息吗？该操作记审计日志。`,
  confirmDeleteFaq: (question: string) => `确定删除 FAQ「${question}」吗？`,
  confirmDeleteAnn: (title: string) => `确定删除公告「${title}」吗？`,
  rewardStatusLabels: { draft: "草稿", published: "已核实", pending_verification: "待核实", ended: "已结束", no_activity: "无公开活动" },
  rewardStatusOptionLabels: { draft: "草稿（前台不显示）", published: "已核实", pending_verification: "待核实（前台显示，不放强促销按钮）", ended: "已结束（前台显示，不放强促销按钮）", no_activity: "无公开活动（前台显示，不放强促销按钮）" },
};

const REWARDS_EN: AdminDict["rewards"] = {
  title: "Rewards & Platform Content",
  intro: "Manage reward cards, FAQ, and platform announcements by platform and language. Reward cards include a disclaimer (default copy is auto-filled per language, editable, stored in the database — never hard-coded in the frontend); the frontend announcements section redesign needs user approval of the design draft — this page does not touch the frontend.",
  source: "D1 · platform_rewards / platform_faqs / platform_announcements",
  platformLabel: "Platform",
  warnTitle: "⚠ Languages incomplete — please note before publishing (missing languages fall back to English on the site and are marked machine-translated; Chinese is never shown):",
  completeNote: "✓ This platform's translations / rewards / FAQ / announcements are complete in all ten languages (or there is no content requiring multiple languages).",
  rewardSectionDesc: "One reward card per platform per language; verified / pending verification / ended / no public activity are all returned by the public API (except drafts). Pending verification / ended / no public activity show no strong promo button on the site. The disclaimer sits at the bottom of the reward card, below the claim button, in a smaller font than the body.",
  exchangeTitle: "Exchange reward display policy: only user-facing welcome rewards",
  exchangeDesc: "Title, body, badge, and terms may only describe user-facing benefits such as new-user signup rewards, first-deposit rewards, and fee discounts; rebate / commission-sharing programs are not shown on the site — do not write them here (do not write referrer commission rates; Affiliate links themselves remain in the platform links). Casino and Fun Web are not subject to this rule.",
  rewardEmptyTitle: "No reward in this language yet",
  rewardEmptyDesc: "There is no reward in this language yet — fill in the form below and save to create one.",
  titleLabel: "Title",
  titlePlaceholder: "E.g. New user exclusive reward",
  ctaLabel: "Button text",
  ctaPlaceholder: "E.g. Claim now (leave empty for pending verification / ended / no public activity)",
  badgeLabel: "Badge",
  badgePlaceholder: "E.g. Limited time / Exclusive",
  statusLabel: "Status",
  sourceUrlLabel: "Source URL",
  sourceUrlPlaceholder: "https://…",
  sourceUrlHint: "Optional; if filled, must be an HTTPS link. For internal traceability in the admin only — the reward card on the site shows only the verification date, not the source link.",
  verifiedAtLabel: "Verified date",
  verifiedAtHint: "Required unless draft; the site shows it as “Last verified” in the page language.",
  expiresAtLabel: "Expiry date",
  expiresAtHint: "Leave empty = never expires; after expiry the reward is no longer shown on the site (still visible and editable in the admin).",
  verifiedByLabel: "Verified by",
  verifiedByPlaceholder: "E.g. rewards-research-20261127",
  verifiedByHint: "Required unless draft; records who verified this reward.",
  bodyLabel: "Reward copy",
  bodyPlaceholderExchange: "User-facing welcome rewards, e.g. new-user signup rewards, first-deposit rewards, fee discounts, validity period (do not write rebates / commission sharing).",
  bodyPlaceholderDefault: "Reward details, e.g. first-deposit match, cashback rate, validity period.",
  termsLabel: "Terms",
  termsPlaceholder: "Eligibility, wagering requirements, restrictions, etc.",
  disclaimerLabel: "Disclaimer (bottom of the reward card, below the claim button, smaller than body text)",
  disclaimerHint: "If left empty on save, the default copy for the current language is auto-filled; saved content can be changed anytime — it lives in the database, not hard-coded in the frontend.",
  saveReward: "Save reward",
  deleteReward: "Delete reward in this language",
  faqSectionDesc: "FAQ on the frontend detail page is shown per language; when there is no published entry in the current language, the public API falls back to the whole English set with a label.",
  colSort: "Sort order",
  colQuestion: "Question",
  colAnswer: "Answer",
  colStatus: "Status",
  colActions: "Actions",
  draftLabel: "Draft",
  publishedLabel: "Published",
  edit: "Edit",
  del: "Delete",
  faqEmptyTitle: "No FAQ in this language yet",
  faqEmptyDesc: "There are no FAQ entries in this language yet.",
  faqEditTitle: "Edit FAQ",
  faqAddTitle: "Add FAQ",
  questionLabel: "Question",
  sortLabel: "Sort order",
  answerLabel: "Answer",
  saveFaq: "Save FAQ",
  cancelEdit: "Cancel editing",
  annSectionDesc: "Manage platform announcements per language; the publish time is written automatically on publish.",
  annNotice: "Note: platform announcements are currently not rendered on the site — they are kept as historical data only, until product decides whether to restore the announcement stream. Do not read “Published” as visible on the site.",
  annEmptyTitle: "No announcements in this language yet",
  annEmptyDesc: "There are no platform announcements in this language yet.",
  annEditTitle: "Edit announcement",
  annAddTitle: "Add announcement",
  annBodyLabel: "Body",
  saveAnn: "Save announcement",
  loadFailed: "Failed to load",
  rewardDeleted: "Reward deleted.",
  faqUpdated: "FAQ updated.",
  faqAdded: "FAQ added.",
  faqDeleted: "FAQ deleted.",
  annUpdated: "Announcement updated.",
  annAdded: "Announcement added.",
  annDeleted: "Announcement deleted.",
  rewardSectionTitle: (name: string, locale: string) => `Reward card · ${name} · ${locale}`,
  faqSectionTitle: (locale: string) => `FAQ · ${locale}`,
  annSectionTitle: (locale: string) => `Platform announcements · ${locale}`,
  savedReward: (locale: string, status: string) => `Reward saved (${locale}, ${status}; the disclaimer is stored in the database and can be changed anytime).`,
  confirmDeleteReward: (locale: string) => `Delete the reward in ${locale}? This is audit-logged.`,
  confirmDeleteFaq: (question: string) => `Delete FAQ “${question}”?`,
  confirmDeleteAnn: (title: string) => `Delete announcement “${title}”?`,
  rewardStatusLabels: { draft: "Draft", published: "Verified", pending_verification: "Pending verification", ended: "Ended", no_activity: "No public activity" },
  rewardStatusOptionLabels: { draft: "Draft (not shown on the site)", published: "Verified", pending_verification: "Pending verification (shown on the site, no strong promo button)", ended: "Ended (shown on the site, no strong promo button)", no_activity: "No public activity (shown on the site, no strong promo button)" },
};

const COMMUNITY_ZH: AdminDict["community"] = {
  title: "趣社区管理",
  intro: "帖子审核、举报处理、封禁、积分与等级、分类管理。审核模式默认先发后审，可切换先审后发（V5 及以上用户发帖免审，屏蔽词硬拦截与举报仍生效）。分类改名、排序、显隐保存后前台立即生效。",
  source: "D1 · community_posts / community_reports / user_bans / ip_bans（接口由 C 组提供）",
  tabPosts: "帖子审核",
  tabReports: "举报处理",
  tabBans: "封禁记录",
  tabPoints: "积分管理",
  tabLevels: "等级管理",
  tabUsers: "社区用户",
  tabCategories: "分类管理",
  requestFailedGeneric: "请求失败",
  allCategories: "全部分类",
  all: "全部",
  allLanguages: "全部语言",
  allLevels: "全部等级",
  searchPostsPlaceholder: "搜索帖子标题…",
  searchUsersPlaceholder: "搜索用户昵称/邮箱…",
  searchLedgerPlaceholder: "按用户 ID 筛选积分明细…",
  confirm: "确认",
  confirmDelete: "确认删除",
  cancel: "取消",
  close: "关闭",
  save: "保存",
  edit: "编辑",
  data: "数据",
  del: "删除",
  unban: "解封",
  banBtn: "封禁",
  official: "官方",
  pinnedHome: "首页置顶",
  pinHome: "首页置顶",
  unpinHome: "取消首页置顶",
  setOfficial: "设为官方",
  unsetOfficial: "取消官方",
  manual: "手动",
  configured: "已配置",
  notConfigured: "未配置",
  permanent: "永久",
  banActive: "封禁中",
  banRevoked: "已解封",
  normal: "正常",
  disabled: "禁用",
  usersBanned: "已封禁",
  reviewModeLabel: "审核模式：",
  reviewModePre: "先审后发",
  reviewModePost: "先发后审",
  reviewModeUnset: "未配置",
  reviewModeNote: "默认先发后审；V5 及以上用户发帖免审，屏蔽词硬拦截与举报仍生效。",
  moderateDeleteLabel: "删除（软删除，已通知作者）",
  pointsBehaviorLabel: "行为",
  pointsValueLabel: "分值",
  colReasonAction: "原因/行为",
  colPerksShort: "权益",
  postsListTitle: "帖子列表",
  postsDesc: "官方帖（official=1）在趣社区首页最上方展示；点“设为官方/取消官方”即可切换，无需直连数据库。编辑改标题/正文/语言（记审计并通知作者）；删除为软删除（须填原因，记审计并通知作者）。",
  colTitle: "标题",
  colCategory: "分类",
  colLanguage: "语言",
  colAuthor: "作者",
  colStatus: "状态",
  colCounts: "浏览/点赞/评论",
  colActions: "操作",
  colTime: "时间",
  colTarget: "对象",
  colReason: "原因",
  colReporter: "举报人",
  colExpires: "到期",
  colOperator: "操作人",
  colUser: "用户",
  colChange: "变动",
  colSource: "来源",
  colLevel: "等级",
  colPoints: "积分",
  colPostsComments: "发帖 / 评论",
  colRegistered: "注册时间",
  colName: "名称",
  colThreshold: "积分阈值",
  colBadge: "徽章",
  colPerks: "权益（JSON）",
  colSlug: "slug",
  colChineseName: "中文名",
  colEnglishName: "英文名",
  colRussianName: "俄语名",
  colSort: "排序",
  colPostCount: "帖子数",
  officialOnlyLabel: "仅看官方帖",
  postsEmptyTitle: "暂无帖子",
  postsEmptyDesc: "当前筛选下没有帖子；待审帖子会在切换到先审后发后出现在这里。",
  blockedWordsTitle: "屏蔽词（命中自动进入待审不公开）",
  blockedWordsLabel: "屏蔽词（逗号、顿号或换行分隔，最多 100 个）",
  blockedWordsPlaceholder: "诈骗，传销，色情…",
  saveBlockedWords: "保存屏蔽词",
  blockedWordsNote: "命中屏蔽词的帖子自动进入待审不公开；V5 及以上用户同样受屏蔽词硬拦截。",
  cseTitle: "站内搜索（Google CSE）",
  cseIdLabel: "Google CSE ID：",
  cseNote: "未提供 Google CSE ID 与 Key 前只用站内搜索并标注待配置；Key 由用户自行配置。",
  saveCseId: "保存 CSE ID",
  bannerTitle: "置顶横幅（趣社区列表页顶部）",
  bannerDesc: "横幅内容由广告系统统一管理：在「广告管理 → 广告位 COMMUNITY_BANNER」新建或编辑素材（标题、文案、图片、落地链接）与活动（时间窗、语言、优先级）；无有效投放时横幅直接隐藏，不占位。曝光与点击统计复用广告事件口径（ad_events），可在广告报表里按广告位查看。",
  bannerGoCampaigns: "去广告管理建活动",
  bannerGoCreatives: "去广告管理建素材",
  bannerShowDetailLabel: "帖子详情页也显示横幅",
  saveBannerSettings: "保存展示设置",
  bannerLegacyNote: "旧版社区设置里的横幅标题/文案/图片字段已停用（内容改走广告系统），历史数据保留在库中，不再读取。",
  bannerEmptyTitle: "暂无横幅配置",
  bannerEmptyDesc: "横幅内容由广告系统统一管理，无有效投放时不展示。",
  editPostDesc: "标题/正文/语言均可改；保存后记审计日志并通知作者，原因必填（至少 2 个字符）。",
  editTitleLabel: "标题（2–120 字）",
  editBodyLabel: "正文（1–10000 字）",
  editReasonLabel: "编辑原因（必填，至少 2 个字符）",
  editReasonPlaceholder: "如：修正错别字 / 去除违规内容",
  saveEdit: "保存编辑",
  countsDesc: "只提交改动过的字段；手动值锁定后不再被自动统计覆盖，改回自动请到“数据调整”页。每次修改须填原因并记审计。",
  countsViewsLabel: "浏览量",
  countsLikesLabel: "点赞数",
  countsFavoritesLabel: "收藏数",
  countsSharesLabel: "分享数",
  countsCommentsLabel: "评论数",
  countsReasonLabel: "修改原因（必填，至少 2 个字符）",
  countsReasonPlaceholder: "如：运营活动置顶展示需要",
  saveCounts: "保存展示数据",
  officialDesc: "官方帖在趣社区首页最上方展示；该操作记审计日志。",
  pinDesc: "置顶操作记审计日志。",
  countsReasonAlert: "手动修改展示数据必须填写原因（至少 2 个字符），原因会记入审计日志。",
  editTitleAlert: "标题须为 2–120 字。",
  editBodyAlert: "正文不能为空且不超过 10000 字。",
  editReasonAlert: "编辑帖子必须填写原因（至少 2 个字符），原因会记入审计日志并通知作者。",
  settingsSaved: "趣社区设置已保存。",
  reportsListTitle: "举报列表",
  reportsDesc: "举报成立可扣分/下架（见积分管理）；V5 及以上用户的举报处理同样生效，等级不是免罚牌。",
  reportsEmptyTitle: "暂无举报",
  reportsEmptyDesc: "当前筛选下没有举报记录。",
  reportUpheldConfirm: "确定处理该举报（成立）吗？成立后作者按规则扣分，该操作记审计日志。",
  reportDismissConfirm: "确定驳回该举报吗？驳回后举报状态改为已驳回，该操作记审计日志。",
  reportHideConfirm: "举报成立：是否同时隐藏被举报内容？",
  reportUpheldBtn: "处理（成立）",
  reportDismissBtn: "驳回举报",
  reportHandled: "已处理",
  banTypeLabel: "封禁类型",
  banTypeUser: "封禁用户（主）",
  banTypeIp: "封禁 IP（辅）",
  banUserIdLabel: "用户 ID",
  banIpLabel: "IP 地址（只存哈希，不展示完整 IP）",
  banUserIdPlaceholder: "用户 ID",
  banIpPlaceholder: "如 203.0.113.10",
  banReasonLabel: "封禁原因（必填）",
  banReasonPlaceholder: "如：多次发布垃圾广告",
  banDaysLabel: "期限",
  banDay1: "1 天",
  banDay7: "7 天",
  banDay30: "30 天",
  banScopeLabel: "IP 封禁范围",
  banScopeWrite: "只封写操作（默认，避免误伤）",
  banScopeAll: "全部封禁",
  banSubmit: "执行封禁",
  banNote: "封禁用户时立即吊销其全部登录会话；IP 会变、共用 IP、VPN 可换，故封禁用户为主、IP 为辅；误封有申诉与快速解封通道。",
  userBans: "用户封禁",
  ipBans: "IP 封禁",
  banUnbannedOk: "已解封。",
  unbanConfirm: "确定解封吗？该操作记审计日志。",
  banUserOk: "用户已封禁（登录会话已吊销），已记审计并通知用户。",
  banIpOk: "IP 已封禁（默认只封写操作，不封只读访问）。",
  bansEmptyTitle: "暂无封禁记录",
  userBansEmptyDesc: "还没有用户封禁记录。",
  ipBansEmptyDesc: "还没有 IP 封禁记录。",
  pointsRulesTitle: "积分规则",
  pointsRulesSectionTitle: "积分规则配置（各行为分值、每日上限、防刷）",
  pointsIssuedTotal: "累计发放积分",
  pointsDeductedTotal: "累计扣除积分",
  pointsCheckinToday: "今日签到人数",
  pointsStreakDist: "连续签到分布",
  pointsNoData: "暂无数据",
  pointsStreakChartDesc: "来源：checkins · 今日签到用户的连续天数分布",
  pointsCompareTitle: "积分发放 vs 扣除",
  pointsCompareDesc: "来源：points_ledger · 累计发放与累计扣除对比（扣除为绝对值）",
  pointsIssuedLabel: "累计发放",
  pointsDeductedLabel: "累计扣除",
  pointsCheckinLabel: "每日签到",
  pointsStreakBonusLabel: "连续签到每日奖励",
  pointsStreakCapLabel: "连续签到奖励上限",
  pointsPostLabel: "发帖",
  pointsCommentLabel: "评论",
  pointsLikedLabel: "被点赞",
  pointsFavoritedLabel: "帖子被收藏",
  pointsRecommendedLabel: "被推荐到首页",
  pointsReportPenaltyLabel: "举报成立扣分",
  pointsViolationPenaltyLabel: "违规下架扣分",
  pointsDailyCapLabel: "每日上限",
  pointsPostIntervalLabel: "发帖间隔（秒）",
  pointsCommentIntervalLabel: "评论间隔（秒）",
  pointsMakeupCostLabel: "补签消耗积分",
  pointsMakeupMaxLabel: "补签次数上限",
  pointsAllowMakeupLabel: "允许补签（默认不允许）",
  pointsSaveRules: "保存规则",
  pointsRulesSaved: "积分规则已保存。",
  pointsAntiAbuseNote: "防刷：同一用户短时间内重复操作只计一次；发帖/评论频率限制；刷分查实后扣回积分并可降级。",
  pointsAdjustDeltaLabel: "调整积分（正数加分，负数扣分）",
  pointsAdjustReasonLabel: "原因（必填，记审计并通知用户）",
  pointsAdjustSubmit: "手动调整积分",
  exportCsv: "导出 CSV",
  ledgerDesc: "按用户、行为、时间查询；扣分须填原因。",
  ledgerEmptyTitle: "暂无积分明细",
  ledgerEmptyDesc: "还没有积分发放或扣减记录。",
  levelsTitle: "等级 V1–V10",
  levelsSectionTitle: "等级 V1–V10（阈值、名称、徽章、权益均可改）",
  levelsDesc: "升级唯一依据是累计积分；V5 及以上发帖不用审核（即使先审后发），违规照样下架、扣分、降级。权益以 JSON 对象保存。",
  levelsBadgePlaceholder: "徽章名/图标",
  levelsPerksPlaceholder: '{"dailyPostLimit": 10}',
  levelsEmptyTitle: "暂无等级配置",
  levelsEmptyDesc: "等级配置尚未建立（V1–V10）；接口返回空时不展示假阈值。",
  levelAdjustToLabel: "调整到等级",
  levelReasonLabel: "原因（必填，记审计）",
  levelAdjustSubmit: "手动升降级",
  levelUnlockAuto: "解除锁定恢复自动",
  levelUnlockedOk: "已解除手动锁定，恢复按累计积分自动升级。",
  levelDemoteNote: "降级后失去对应特权（含免审）；降级记录进审计日志并通知用户。",
  usersDesc: "昵称、等级、积分、发帖数、评论数、注册时间、状态；点“详情”看积分明细、发帖/评论记录、封禁记录与签到。",
  usersDetailBtn: "详情",
  userBannedOk: "用户已封禁（登录会话已吊销）。",
  usersEmptyTitle: "暂无注册用户",
  usersEmptyDesc: "还没有前台注册用户。",
  userDetailLedgerTitle: "积分明细（最近 20 条）",
  userDetailCheckinsTitle: "签到（最近 31 天）",
  userDetailPostsTitle: "发帖记录（最近 20 条）",
  userDetailCommentsTitle: "评论记录（最近 20 条）",
  userDetailLedgerEmptyTitle: "暂无积分明细",
  userDetailLedgerEmptyDesc: "该用户还没有积分变动记录。",
  userDetailCheckinsEmptyTitle: "暂无签到记录",
  userDetailCheckinsEmptyDesc: "该用户最近 31 天没有签到。",
  userDetailBansEmptyTitle: "暂无封禁记录",
  userDetailBansEmptyDesc: "该用户没有封禁记录。",
  userDetailPostsEmptyTitle: "暂无发帖记录",
  userDetailPostsEmptyDesc: "该用户还没有发帖。",
  userDetailCommentsEmptyTitle: "暂无评论记录",
  userDetailCommentsEmptyDesc: "该用户还没有评论。",
  categoriesListTitle: "分类列表",
  newCategory: "+ 新建分类",
  categoriesNote: "slug 创建后不可改（帖子存的就是 slug）；home 为聚合分类，不可删除；仍有帖子的分类不可删除，可先隐藏——已有帖子不受影响。",
  newCategoryTitle: "新建分类",
  slugLabel: "slug（标识）",
  slugPlaceholder: "例如 events",
  slugEditHint: "slug 创建后不可改",
  slugCreateHint: "1–30 位小写字母、数字或连字符",
  sortHint: "数字越小越靠前",
  nameZhPlaceholder: "例如 活动专区",
  nameEnPlaceholder: "例如 Events",
  nameRuPlaceholder: "例如 Скидки и акции",
  nameRuHint: "俄语名需母语者复核；留空时 /ru 页回退显示英文名",
  showOnSiteLabel: "前台显示",
  showLabel: "显示",
  categoriesDesc: "前台社区分类导航与发帖表单均按此表渲染；改名、排序、显隐保存后立即生效，无需重新部署。",
  categoriesEmptyTitle: "暂无分类",
  categoriesEmptyDesc: "分类表为空时前台回退到内置默认分类；新建分类后即按后台配置渲染。",
  homeCategoryNote: "聚合分类，不可删除",
  categoryEnabled: "启用",
  categoryHidden: "隐藏",
  requestFailed: (status) => `请求失败（HTTP ${status}）`,
  postsTitle: (total) => `帖子（共 ${total} 条）`,
  reportsTitle: (total) => `举报（共 ${total} 条）`,
  usersTitle: (total) => `社区用户（共 ${total} 人）`,
  categoriesTitle: (count) => `分类（共 ${count} 个）`,
  ledgerTitle: (total) => `积分明细（共 ${total} 条）`,
  banSectionTitle: (label, count) => `${label}（${count} 条）`,
  editPostTitle: (title) => `编辑帖子：「${title}」`,
  countsTitle: (title) => `展示数据调整：「${title}」`,
  userDetailTitle: (name) => `用户详情：${name}`,
  userDetailDesc: (level, name, date) => `等级 V${level}（${name}）· 注册于 ${date}`,
  checkinSummary: (days, streak) => `共签到 ${days} 天，当前连续 ${streak} 天。`,
  streakSummary: (tiers, people) => `${tiers} 档 · 共 ${people} 人`,
  daysLabel: (n) => `${n} 天`,
  favoritesShares: (favorites, shares) => `收藏 ${favorites} · 分享 ${shares}`,
  pointsAvailable: (total, available) => `${total}（可用 ${available}）`,
  viewsCount: (n) => `${n} 浏览`,
  banUntil: (date) => `至 ${date}`,
  ipHashLabel: (hash) => `IP（哈希 ${hash}…）`,
  moderateReasonPrompt: (actionLabel) => `${actionLabel}原因（将通知作者，必填）：`,
  postModerated: (title, label) => `帖子「${title}」已处理（${label}）。`,
  postEdited: (title) => `帖子「${title}」已编辑（已记审计并通知作者）。`,
  countsUpdated: (title, fields) => `帖子「${title}」展示数据已更新（${fields.join("、")}），手动锁定，前台即刻显示，已记审计。`,
  switchModeConfirm: (modeLabel) => `确定把审核模式切换为「${modeLabel}」吗？切换即时生效并记审计；切换不影响已发帖子。V5 及以上用户发帖仍免审。`,
  reviewModeSwitched: (modeLabel) => `审核模式已切换为${modeLabel}。`,
  levelPerksError: (level) => `等级 V${level} 的权益 JSON 格式不正确（须为 JSON 对象，如 {"dailyPostLimit": 10}），未保存。`,
  levelSaved: (level) => `等级 V${level} 已保存。`,
  levelAdjusted: (level) => `用户等级已手动调整为 V${level}（手动锁定，已记审计并通知用户）。`,
  pointsAdjusted: (amount) => `已${amount > 0 ? "加" : "扣"} ${Math.abs(amount)} 积分（已记审计并通知用户）。`,
  reportResolvedOk: (upheld) => `举报已${upheld ? "处理（成立，作者按规则扣分）" : "驳回"}。`,
  banConfirm: (kind, target, reason) => `确定封禁${kind === "user" ? "用户" : "IP"} ${target} 吗？${kind === "user" ? "封禁后该用户登录会话将被吊销。" : "IP 封禁默认只封写操作，不封只读访问。"}原因：${reason}。该操作记审计并通知用户。`,
  categoryCreated: (slug, nameZh, nameEn, nameRu) => `已新建分类 ${slug}（${nameZh} / ${nameEn} / ${nameRu}），前台导航与发帖表单即时生效。`,
  categorySaved: (slug, nameZh, nameEn, nameRu) => `分类 ${slug} 已保存（${nameZh} / ${nameEn} / ${nameRu}），前台即时生效。`,
  categoryToggled: (slug, active) => `分类 ${slug} 已${active ? "启用" : "隐藏"}${active ? "，前台导航恢复显示。" : "，前台导航不再显示，已有帖子不受影响。"}`,
  categoryDeleted: (id) => `已删除分类 ${id}。`,
  deleteCategoryTitle: (slug) => `删除分类 ${slug}？`,
  deleteCategoryDesc: (nameZh, nameEn, postsCount) => `将删除分类“${nameZh} / ${nameEn}”。${postsCount > 0 ? `该分类下还有 ${postsCount} 条帖子，服务端会拒绝删除（请先隐藏分类）；` : ""}帖子本身不会被删除，删除后不可恢复。`,
  banUserPrompt: (name) => `封禁用户 ${name} 的原因（必填，记审计并通知用户）：`,
  banUserConfirm: (name, reason) => `确定封禁用户 ${name} 吗？封禁后该用户登录会话将被吊销。原因：${reason}。该操作记审计并通知用户。`,
  editCategoryTitle: (slug) => `编辑分类 ${slug}`,
  hiddenCategory: (name) => `${name}（已隐藏）`,
  postStatusLabels: { pending: "待审核", published: "已发布", rejected: "已驳回", hidden: "已隐藏" },
  reportStatusLabels: { open: "未处理", resolved: "已处理", dismissed: "已驳回" },
  reportTargetLabels: { post: "帖子", comment: "评论" },
  moderateActionLabels: { approve: "通过", reject: "驳回", hide: "隐藏", restore: "恢复发布", delete: "删除" },
  countsFieldLabels: { views: "浏览量", likes: "点赞数", favorites: "收藏数", shares: "分享数", comments: "评论数" },
  userStatusLabels: { active: "正常", disabled: "禁用" },
};

const COMMUNITY_EN: AdminDict["community"] = {
  title: "Community",
  intro: "Post review, report handling, bans, points & levels, category management. Review defaults to post-first, switchable to review-first (V5+ users post without review; the blocked-word hard block and reports still apply). Renaming, reordering, or hiding a category takes effect on the site immediately.",
  source: "D1 · community_posts / community_reports / user_bans / ip_bans (APIs provided by Group C)",
  tabPosts: "Post review",
  tabReports: "Reports",
  tabBans: "Bans",
  tabPoints: "Points",
  tabLevels: "Levels",
  tabUsers: "Community users",
  tabCategories: "Categories",
  requestFailedGeneric: "Request failed",
  allCategories: "All categories",
  all: "All",
  allLanguages: "All languages",
  allLevels: "All levels",
  searchPostsPlaceholder: "Search post titles…",
  searchUsersPlaceholder: "Search nickname / email…",
  searchLedgerPlaceholder: "Filter ledger by user ID…",
  confirm: "Confirm",
  confirmDelete: "Delete",
  cancel: "Cancel",
  close: "Close",
  save: "Save",
  edit: "Edit",
  data: "Data",
  del: "Delete",
  unban: "Unban",
  banBtn: "Ban",
  official: "Official",
  pinnedHome: "Pinned on home",
  pinHome: "Pin to home",
  unpinHome: "Unpin from home",
  setOfficial: "Set official",
  unsetOfficial: "Unset official",
  manual: "Manual",
  configured: "Configured",
  notConfigured: "Not configured",
  permanent: "Permanent",
  banActive: "Banned",
  banRevoked: "Unbanned",
  normal: "Active",
  disabled: "Disabled",
  usersBanned: "Banned",
  reviewModeLabel: "Review mode:",
  reviewModePre: "Review first",
  reviewModePost: "Post first",
  reviewModeUnset: "Not configured",
  reviewModeNote: "Default is post-first; V5+ users post without review, while the blocked-word hard block and reports still apply.",
  moderateDeleteLabel: "Delete (soft delete, author notified)",
  pointsBehaviorLabel: "Action",
  pointsValueLabel: "Points",
  colReasonAction: "Reason / Action",
  colPerksShort: "Perks",
  postsListTitle: "Post list",
  postsDesc: "Official posts (official=1) show at the top of the Fun Community home; toggle with “Set official / Unset official”, no direct DB access needed. Editing changes the title / body / language (audit-logged, author notified); deletion is a soft delete (reason required, audit-logged, author notified).",
  colTitle: "Title",
  colCategory: "Category",
  colLanguage: "Language",
  colAuthor: "Author",
  colStatus: "Status",
  colCounts: "Views / Likes / Comments",
  colActions: "Actions",
  colTime: "Time",
  colTarget: "Target",
  colReason: "Reason",
  colReporter: "Reporter",
  colExpires: "Expires",
  colOperator: "Operator",
  colUser: "User",
  colChange: "Change",
  colSource: "Source",
  colLevel: "Level",
  colPoints: "Points",
  colPostsComments: "Posts / Comments",
  colRegistered: "Registered",
  colName: "Name",
  colThreshold: "Points threshold",
  colBadge: "Badge",
  colPerks: "Perks (JSON)",
  colSlug: "slug",
  colChineseName: "Chinese name",
  colEnglishName: "English name",
  colRussianName: "Russian name",
  colSort: "Sort order",
  colPostCount: "Posts",
  officialOnlyLabel: "Official posts only",
  postsEmptyTitle: "No posts yet",
  postsEmptyDesc: "No posts match the current filters; pending posts will appear here after switching to review-first.",
  blockedWordsTitle: "Blocked words (hits go to pending, unpublished)",
  blockedWordsLabel: "Blocked words (comma, enumeration comma, or newline separated; max 100)",
  blockedWordsPlaceholder: "Scams, pyramid schemes, pornography…",
  saveBlockedWords: "Save blocked words",
  blockedWordsNote: "Posts hitting a blocked word go to pending unpublished automatically; V5+ users are also hard-blocked by blocked words.",
  cseTitle: "Site search (Google CSE)",
  cseIdLabel: "Google CSE ID:",
  cseNote: "Before a Google CSE ID and key are provided, only site search is used and marked as not configured; the key is configured by the user.",
  saveCseId: "Save CSE ID",
  bannerTitle: "Pinned banner (top of the Fun Community list)",
  bannerDesc: "Banner content is managed by the ad system: create or edit creatives (title, copy, image, landing link) and campaigns (time window, language, priority) under Ads → slot COMMUNITY_BANNER; with no active placement the banner hides entirely and takes no space. Impressions and clicks reuse the ad-event metrics (ad_events) and can be viewed per slot in the ads report.",
  bannerGoCampaigns: "Create a campaign in Ads",
  bannerGoCreatives: "Create a creative in Ads",
  bannerShowDetailLabel: "Also show the banner on post detail pages",
  saveBannerSettings: "Save display settings",
  bannerLegacyNote: "The legacy banner title / copy / image fields in community settings are retired (content now comes from the ad system); historical data stays in the database and is no longer read.",
  bannerEmptyTitle: "No banner configured",
  bannerEmptyDesc: "Banner content is managed by the ad system and is not shown without an active placement.",
  editPostDesc: "Title, body, and language can all be changed; saving writes an audit log and notifies the author, and a reason is required (at least 2 characters).",
  editTitleLabel: "Title (2–120 characters)",
  editBodyLabel: "Body (1–10000 characters)",
  editReasonLabel: "Edit reason (required, at least 2 characters)",
  editReasonPlaceholder: "e.g. fix a typo / remove violating content",
  saveEdit: "Save edit",
  countsDesc: "Only changed fields are submitted; manually set values stay locked and are no longer overwritten by automatic counts — to return to automatic, use the “Display overrides” page. Every change requires a reason and is audit-logged.",
  countsViewsLabel: "Views",
  countsLikesLabel: "Likes",
  countsFavoritesLabel: "Favorites",
  countsSharesLabel: "Shares",
  countsCommentsLabel: "Comments",
  countsReasonLabel: "Change reason (required, at least 2 characters)",
  countsReasonPlaceholder: "e.g. needed for a featured campaign display",
  saveCounts: "Save display data",
  officialDesc: "Official posts show at the top of the Fun Community home; this action is audit-logged.",
  pinDesc: "Pinning is audit-logged.",
  countsReasonAlert: "Manually changing display data requires a reason (at least 2 characters); the reason is written to the audit log.",
  editTitleAlert: "The title must be 2–120 characters.",
  editBodyAlert: "The body must not be empty and must be at most 10000 characters.",
  editReasonAlert: "Editing a post requires a reason (at least 2 characters); the reason is audit-logged and the author is notified.",
  settingsSaved: "Community settings saved.",
  reportsListTitle: "Report list",
  reportsDesc: "An upheld report can deduct points or take content down (see Points); report handling applies to V5+ users too — level is not immunity.",
  reportsEmptyTitle: "No reports yet",
  reportsEmptyDesc: "No report records match the current filters.",
  reportUpheldConfirm: "Confirm handling this report as upheld? The author loses points per the rules, and this action is audit-logged.",
  reportDismissConfirm: "Confirm dismissing this report? Its status will become dismissed, and this action is audit-logged.",
  reportHideConfirm: "Report upheld: also hide the reported content?",
  reportUpheldBtn: "Uphold",
  reportDismissBtn: "Dismiss report",
  reportHandled: "Handled",
  banTypeLabel: "Ban type",
  banTypeUser: "Ban user (primary)",
  banTypeIp: "Ban IP (secondary)",
  banUserIdLabel: "User ID",
  banIpLabel: "IP address (only the hash is stored; the full IP is never shown)",
  banUserIdPlaceholder: "User ID",
  banIpPlaceholder: "e.g. 203.0.113.10",
  banReasonLabel: "Ban reason (required)",
  banReasonPlaceholder: "e.g. repeatedly posting spam ads",
  banDaysLabel: "Duration",
  banDay1: "1 day",
  banDay7: "7 days",
  banDay30: "30 days",
  banScopeLabel: "IP ban scope",
  banScopeWrite: "Writes only (default, avoids collateral damage)",
  banScopeAll: "Ban all",
  banSubmit: "Ban now",
  banNote: "Banning a user immediately revokes all their login sessions; IPs change, are shared, and VPNs can switch them, so user bans are primary and IP bans secondary; mistaken bans have an appeal and fast-unban path.",
  userBans: "User bans",
  ipBans: "IP bans",
  banUnbannedOk: "Unbanned.",
  unbanConfirm: "Confirm unban? This action is audit-logged.",
  banUserOk: "User banned (login sessions revoked), audit-logged and user notified.",
  banIpOk: "IP banned (writes only by default; read access is not blocked).",
  bansEmptyTitle: "No ban records yet",
  userBansEmptyDesc: "No user ban records yet.",
  ipBansEmptyDesc: "No IP ban records yet.",
  pointsRulesTitle: "Points rules",
  pointsRulesSectionTitle: "Points rules (per-action points, daily cap, anti-abuse)",
  pointsIssuedTotal: "Total points issued",
  pointsDeductedTotal: "Total points deducted",
  pointsCheckinToday: "Check-ins today",
  pointsStreakDist: "Check-in streak distribution",
  pointsNoData: "No data yet",
  pointsStreakChartDesc: "Source: checkins · streak distribution of today's check-in users",
  pointsCompareTitle: "Points issued vs deducted",
  pointsCompareDesc: "Source: points_ledger · total issued vs total deducted (deductions as absolute values)",
  pointsIssuedLabel: "Total issued",
  pointsDeductedLabel: "Total deducted",
  pointsCheckinLabel: "Daily check-in",
  pointsStreakBonusLabel: "Daily streak bonus",
  pointsStreakCapLabel: "Streak bonus cap",
  pointsPostLabel: "Post",
  pointsCommentLabel: "Comment",
  pointsLikedLabel: "Being liked",
  pointsFavoritedLabel: "Post favorited",
  pointsRecommendedLabel: "Recommended to home",
  pointsReportPenaltyLabel: "Points deducted for upheld report",
  pointsViolationPenaltyLabel: "Points deducted for violation takedown",
  pointsDailyCapLabel: "Daily cap",
  pointsPostIntervalLabel: "Post interval (seconds)",
  pointsCommentIntervalLabel: "Comment interval (seconds)",
  pointsMakeupCostLabel: "Make-up check-in cost",
  pointsMakeupMaxLabel: "Make-up check-in limit",
  pointsAllowMakeupLabel: "Allow make-up check-ins (off by default)",
  pointsSaveRules: "Save rules",
  pointsRulesSaved: "Points rules saved.",
  pointsAntiAbuseNote: "Anti-abuse: repeat actions by the same user within a short window count once; post / comment rate limits apply; confirmed point farming is clawed back and can demote the level.",
  pointsAdjustDeltaLabel: "Points adjustment (positive adds, negative deducts)",
  pointsAdjustReasonLabel: "Reason (required, audit-logged, user notified)",
  pointsAdjustSubmit: "Adjust points manually",
  exportCsv: "Export CSV",
  ledgerDesc: "Search by user, action, and time; deductions require a reason.",
  ledgerEmptyTitle: "No ledger entries yet",
  ledgerEmptyDesc: "No points have been issued or deducted yet.",
  levelsTitle: "Levels V1–V10",
  levelsSectionTitle: "Levels V1–V10 (threshold, name, badge, and perks are all editable)",
  levelsDesc: "Leveling is based solely on cumulative points; V5+ users post without review (even in review-first mode), while violations still mean takedown, deduction, and demotion. Perks are stored as a JSON object.",
  levelsBadgePlaceholder: "Badge name / icon",
  levelsPerksPlaceholder: '{"dailyPostLimit": 10}',
  levelsEmptyTitle: "No level config yet",
  levelsEmptyDesc: "Level config (V1–V10) has not been set up; no placeholder thresholds are shown when the API returns empty.",
  levelAdjustToLabel: "Adjust to level",
  levelReasonLabel: "Reason (required, audit-logged)",
  levelAdjustSubmit: "Adjust level manually",
  levelUnlockAuto: "Unlock and restore automatic leveling",
  levelUnlockedOk: "Manual lock removed; automatic leveling by cumulative points restored.",
  levelDemoteNote: "Demotion removes the corresponding perks (including review exemption); demotions are audit-logged and the user is notified.",
  usersDesc: "Nickname, level, points, post / comment counts, registration time, and status; click “Details” for the points ledger, post / comment history, ban records, and check-ins.",
  usersDetailBtn: "Details",
  userBannedOk: "User banned (login sessions revoked).",
  usersEmptyTitle: "No registered users yet",
  usersEmptyDesc: "No users have registered on the site yet.",
  userDetailLedgerTitle: "Points ledger (latest 20)",
  userDetailCheckinsTitle: "Check-ins (latest 31 days)",
  userDetailPostsTitle: "Posts (latest 20)",
  userDetailCommentsTitle: "Comments (latest 20)",
  userDetailLedgerEmptyTitle: "No ledger entries yet",
  userDetailLedgerEmptyDesc: "This user has no points changes yet.",
  userDetailCheckinsEmptyTitle: "No check-in records yet",
  userDetailCheckinsEmptyDesc: "This user has not checked in during the last 31 days.",
  userDetailBansEmptyTitle: "No ban records yet",
  userDetailBansEmptyDesc: "This user has no ban records.",
  userDetailPostsEmptyTitle: "No posts yet",
  userDetailPostsEmptyDesc: "This user has not posted yet.",
  userDetailCommentsEmptyTitle: "No comments yet",
  userDetailCommentsEmptyDesc: "This user has not commented yet.",
  categoriesListTitle: "Category list",
  newCategory: "+ New category",
  categoriesNote: "A slug cannot be changed after creation (posts store the slug); home is an aggregate category and cannot be deleted; a category with posts cannot be deleted — hide it instead, existing posts are unaffected.",
  newCategoryTitle: "New category",
  slugLabel: "slug (identifier)",
  slugPlaceholder: "e.g. events",
  slugEditHint: "The slug cannot be changed after creation",
  slugCreateHint: "1–30 lowercase letters, digits, or hyphens",
  sortHint: "Smaller numbers come first",
  nameZhPlaceholder: "e.g. 活动专区",
  nameEnPlaceholder: "e.g. Events",
  nameRuPlaceholder: "e.g. Скидки и акции",
  nameRuHint: "Russian names need a native-speaker check; when empty, /ru pages fall back to the English name",
  showOnSiteLabel: "Show on site",
  showLabel: "Show",
  categoriesDesc: "The site's community category nav and post form render from this table; renames, reordering, and visibility changes take effect immediately, no redeploy needed.",
  categoriesEmptyTitle: "No categories yet",
  categoriesEmptyDesc: "When the category table is empty the site falls back to its built-in defaults; new categories render from this config.",
  homeCategoryNote: "Aggregate category, cannot be deleted",
  categoryEnabled: "Enabled",
  categoryHidden: "Hidden",
  requestFailed: (status) => `Request failed (HTTP ${status})`,
  postsTitle: (total) => `Posts (${total} total)`,
  reportsTitle: (total) => `Reports (${total} total)`,
  usersTitle: (total) => `Community users (${total} total)`,
  categoriesTitle: (count) => `Categories (${count} total)`,
  ledgerTitle: (total) => `Points ledger (${total} total)`,
  banSectionTitle: (label, count) => `${label} (${count})`,
  editPostTitle: (title) => `Edit post: “${title}”`,
  countsTitle: (title) => `Adjust display data: “${title}”`,
  userDetailTitle: (name) => `User details: ${name}`,
  userDetailDesc: (level, name, date) => `Level V${level} (${name}) · Registered ${date}`,
  checkinSummary: (days, streak) => `Checked in ${days} days in total, current streak ${streak} days.`,
  streakSummary: (tiers, people) => `${tiers} tiers · ${people} people total`,
  daysLabel: (n) => `${n} day${n === 1 ? "" : "s"}`,
  favoritesShares: (favorites, shares) => `${favorites} favorites · ${shares} shares`,
  pointsAvailable: (total, available) => `${total} (${available} available)`,
  viewsCount: (n) => `${n} views`,
  banUntil: (date) => `Until ${date}`,
  ipHashLabel: (hash) => `IP (hash ${hash}…)`,
  moderateReasonPrompt: (actionLabel) => `${actionLabel} reason (the author will be notified, required):`,
  postModerated: (title, label) => `Post “${title}” handled (${label}).`,
  postEdited: (title) => `Post “${title}” edited (audit-logged, author notified).`,
  countsUpdated: (title, fields) => `Display data for post “${title}” updated (${fields.join(", ")}), manually locked, live on the site now, audit-logged.`,
  switchModeConfirm: (modeLabel) => `Switch the review mode to “${modeLabel}”? It takes effect immediately and is audit-logged; existing posts are unaffected. V5+ users still post without review.`,
  reviewModeSwitched: (modeLabel) => `Review mode switched to ${modeLabel}.`,
  levelPerksError: (level) => `Level V${level} perks JSON is invalid (must be a JSON object, e.g. {"dailyPostLimit": 10}); not saved.`,
  levelSaved: (level) => `Level V${level} saved.`,
  levelAdjusted: (level) => `User level manually set to V${level} (manually locked, audit-logged, user notified).`,
  pointsAdjusted: (amount) => `${amount > 0 ? "Added" : "Deducted"} ${Math.abs(amount)} points (audit-logged, user notified).`,
  reportResolvedOk: (upheld) => `Report ${upheld ? "upheld (author loses points per the rules)" : "dismissed"}.`,
  banConfirm: (kind, target, reason) => `Ban ${kind === "user" ? "user" : "IP"} ${target}? ${kind === "user" ? "The user's login sessions will be revoked." : "IP bans block writes only by default, not read access."} Reason: ${reason}. This is audit-logged and the user is notified.`,
  categoryCreated: (slug, nameZh, nameEn, nameRu) => `Category ${slug} created (${nameZh} / ${nameEn} / ${nameRu}); site nav and the post form take effect immediately.`,
  categorySaved: (slug, nameZh, nameEn, nameRu) => `Category ${slug} saved (${nameZh} / ${nameEn} / ${nameRu}); live on the site immediately.`,
  categoryToggled: (slug, active) => `Category ${slug} ${active ? "enabled" : "hidden"}${active ? "; it shows in the site nav again." : "; it no longer shows in the site nav, existing posts are unaffected."}`,
  categoryDeleted: (id) => `Category ${id} deleted.`,
  deleteCategoryTitle: (slug) => `Delete category ${slug}?`,
  deleteCategoryDesc: (nameZh, nameEn, postsCount) => `Category “${nameZh} / ${nameEn}” will be deleted.${postsCount > 0 ? ` It still has ${postsCount} posts, so the server will refuse deletion (hide the category first);` : ""} The posts themselves will not be deleted; deletion cannot be undone.`,
  banUserPrompt: (name) => `Reason for banning user ${name} (required, audit-logged, user notified):`,
  banUserConfirm: (name, reason) => `Ban user ${name}? Their login sessions will be revoked. Reason: ${reason}. This is audit-logged and the user is notified.`,
  editCategoryTitle: (slug) => `Edit category ${slug}`,
  hiddenCategory: (name) => `${name} (hidden)`,
  postStatusLabels: { pending: "Pending review", published: "Published", rejected: "Rejected", hidden: "Hidden" },
  reportStatusLabels: { open: "Open", resolved: "Resolved", dismissed: "Dismissed" },
  reportTargetLabels: { post: "Post", comment: "Comment" },
  moderateActionLabels: { approve: "Approve", reject: "Reject", hide: "Hide", restore: "Restore", delete: "Delete" },
  countsFieldLabels: { views: "Views", likes: "Likes", favorites: "Favorites", shares: "Shares", comments: "Comments" },
  userStatusLabels: { active: "Active", disabled: "Disabled" },
};

/* wave ④：六维评测分区（evaluation：page + 10 个 _components）。 */

/* ===== evaluation section (wave ④) — ZH constant ===== */
const EVALUATION_ZH: AdminDict["evaluation"] = {
  draft: "草稿",
  published: "已发布",
  archived: "已归档",
  reviewed: "已审核",
  active: "启用",
  paused: "已暂停",
  editing: "编辑中",
  edit: "编辑",
  del: "删除",
  publish: "发布",
  unpublish: "下架",
  save: "保存",
  cancel: "取消",
  unscored: "待评分",
  allStatuses: "全部状态",
  allModules: "全部模块",
  allChannels: "全部渠道",
  validateDryRun: "校验（dryRun）",
  confirmImport: "确认导入",
  noFileChosen: "未选择文件",
  validated: "校验通过：见下方统计，确认无误后再点“确认导入”。",
  moduleLabel: "模块",
  channelLabel: "渠道",
  statusLabel: "状态",
  brandSlugLabel: "品牌 slug（43 家注册品牌内）",
  slugPlaceholder: "如 stake",
  brandSlugPlaceholder: "品牌 slug（如 stake）",
  dimLabel: (name: string, key: string) => `${name}（${key}）`,
  fundRiskLabels: { "中低": "中低", "中": "中", "中高": "中高", "高": "高", "极高": "极高" },
  licenseStatusLabels: { "可核验": "可核验", "部分可核验": "部分可核验", "存疑": "存疑", "待核验": "待核验", "未查到": "未查到" },
  channelLabels: { x: "X", telegram: "Telegram", youtube: "YouTube", blog: "博客", discord: "Discord", medium: "Medium", reddit: "Reddit", other: "其他" },
  kindLabels: { official: "官方动态", hot: "热帖" },
  moduleLabels: { betting: "We3 Betting", cex: "CEX", dex: "Chain DEX" },
  statusLabels: { draft: "草稿", published: "已发布", archived: "已归档", reviewed: "已审核", active: "启用", paused: "已暂停" },
  entityTypeLabels: { brand: "品牌", fund_risk: "资金风险", history_snapshot: "历史快照" },
  actionLabels: { import: "导入", publish: "发布", unpublish: "下架", score_update: "改分", meta_update: "改资料", weights_update: "改权重", countries_update: "改国家" },
  page: {
    title: "六维评测",
    intro: "Betting / CEX / DEX 三模块品牌评测：六维评分、权重、牌照、资金保障、国家列表、导入与发布管理。综合分与评级由后台自动重算，永不手填；每次写操作都记审计。",
    source: "公开数据、第三方评测资料及用户反馈（统一框架，广告合作不影响评分）",
    loading: "加载中…（若持续为空，可能是迁移 063 未应用到当前库。）",
    gradeTier: (g: string) => `${g} 档`,
    gradeDist: "评级分布",
    gradeDistSrc: "来源：本模块品牌列表 · 与下方列表同筛选口径",
    compositeDist: "综合分分布",
    compositeDistSrc: "来源：本模块品牌列表 · 按综合分段统计",
    publishStatus: "发布状态",
    publishStatusSrc: "来源：本模块品牌列表 · 已发布 / 草稿",
    brandsCenter: "品牌",
    brandList: (n: number) => `品牌列表（${n}）`,
    brandListDesc: "仅 A 档 / 仅低风险等前台筛选由排行榜提供；此处按评级与状态过滤。未上架品牌（无品牌页）显示“待上架”，不可发布。",
    allGrades: "全部评级",
    tableHeaders: ["品牌", "综合分", "评级", "资金风险", "状态", "评测日期", "操作"],
    notListed: "待上架（草稿）",
    editBrand: (slug: string) => `编辑品牌：${slug}`,
    editBrandDesc: "保存后按当前权重重算（草稿）；已发布品牌锁定综合分/评级，须重新发布才生效。",
    brandSaved: "品牌已保存。",
    weightsTitle: (name: string) => `${name} 权重管理`,
    weightsDesc: "六维权重合计必须为 100；保存即重算该模块全部草稿品牌综合分与评级，并写审计。",
    importTitle: "导入数据",
    importDesc: "上传评测 JSON 文档（格式见设计文档 §10）。先校验（dryRun），确认统计无误后再确认导入；导入落库全部为草稿，需逐家审核后发布。",
    updatesTitle: "最新动态",
    updatesDesc: "各平台官方动态 + 网络热帖：审核 / 发布 / 下架 / 置顶 / 排序 / 批量导入与官方账号登记。已核实条目导入即发布，未核实条目一律先入草稿、永不自动发布；类型（官方/热帖）与账号设置不再做门控。动态只做内容流，不参与、不影响任何评分。",
    accountsTitle: "官方账号登记",
    accountsDesc: "43 家品牌的官方账号（渠道、handle、URL、是否官方、自动发布开关（已停用，仅作记录））。v1 先导 349 条，赌场 15 家与补充批次随后同样走批量导入。",
    translationsTitle: "内容译文",
    translationsDesc: "六维评测内容多语言译文（迁移 074 evaluation_translations）：品牌介绍、受限标签/说明、逐项证据、历史快照说明。非中文页按语种取已发布译文，缺译文回退中文原文。资金风险 5 值不走本表，改词典 evaluation.fundRisk*。",
    auditTitle: "审计日志",
    auditDesc: "每次保存、发布、下架、改权重、导入都记一行，最新在前。",
  },
  brand: {
    fundRefLabels: { por: "储备证明 PoR", isolation: "客户资金隔离", insurance: "保险保障", scale: "平台规模", withdrawal: "提款能力" },
    savedLocked: (composite: string, grade: string) => `已保存（草稿值）。该品牌已发布，综合分/评级已锁定为 ${composite}（${grade}），重新发布后才按新分值生效。`,
    saved: (composite: string, grade: string) => `已保存。综合分 ${composite}，评级 ${grade}。`,
    publishedMsg: (version: number, composite: number, grade: string) => `已发布（版本 ${version}）：综合分 ${composite}，评级 ${grade}。前台排行榜与详情页已更新。`,
    confirmUnpublish: (slug: string) => `确定下架 ${slug} 吗？下架后前台排行榜与详情页立即不再显示该品牌评测。`,
    unpublished: "已下架（回到草稿），前台不再显示。",
    publishedVersion: (v: number) => `已发布 · 版本 ${v}`,
    publishedAt: (d: string) => ` · 发布于 ${d}`,
    lockedBadge: "综合分/评级已锁定",
    notListedBadge: "待上架（无品牌页，不可发布）",
    brandPage: "前台品牌页",
    scoresTitle: "六维评分（分数 0–100 整数；证据与来源必填）",
    scoresIncomplete: "六维未填全：保存时只保存下方资料，国家列表除外；填全 6 维（含证据与来源）后保存才会重算综合分。",
    weightLabel: (w: number) => `权重 ${w}%`,
    scoreLabel: "分数",
    evidence: "证据",
    source: "来源",
    licenseFundsTitle: "牌照与资金",
    operator: "运营方",
    yearFounded: "成立年份",
    licenseText: "牌照文字",
    licenseAuth: "牌照真实性",
    licenseNote: "牌照备注",
    fundRisk: "资金风险",
    marketShare: "市场份额",
    marketShareNote: "市场份额备注",
    deposits: "存款规模",
    reviewDate: "评测日期",
    notFilled: "未填",
    brandIntro: "品牌简介",
    fundRefTitle: "资金保障参考分（不计入综合分；未知留空显示“暂无数据”）",
    fundRefTotal: "参考总分（0–100，可空）",
    fundRefField: (label: string, weight: number) => `${label}（权重 ${weight}%）`,
    fundRefNote: "资金保障备注",
    rewardsVideoTitle: "奖励与视频",
    rewardsNote: "奖励说明",
    videoUrl: "视频链接（YouTube 等，可空）",
    countriesTitle: "国家列表",
    restrictedCountLabel: "受限数量标签（按源文件原样保留，不许修正）",
    restrictedNote: "受限说明",
    restrictedCountries: "受限国家",
    restrictedCountriesDesc: "在该品牌受限名单上的国家/地区。",
    supportedNote: "支持说明",
    supportedCountries: "支持国家",
    supportedCountriesDesc: "品牌明确公布支持的市场；多数品牌仅公布受限名单，此处为空是正常的。",
    regionsTitle: "华人常问五地（只读，v1 前台不渲染，数据仍保存）",
    saveBrand: "保存品牌",
    saveBrandDirty: "保存品牌（有改动）",
    saveNote: "综合分与评级由后台按权重自动重算，永不手填；每次保存与发布都写审计。",
  },
  updates: {
    createdDraft: (id: number) => `动态已新建（草稿，id=${id}）。`,
    savedAudit: "动态已保存（改动已记审计）。",
    confirmDelete: "确定删除这条动态吗？删除后前台立即不可见，且不可恢复。",
    deleted: "动态已删除。",
    publishedNext: "动态已发布，前台下一请求即见。",
    unpublishedHidden: "动态已下架回草稿，前台立即不可见。",
    pinnedMsg: "已置顶（公开流首屏最多取前 3 条置顶）。",
    unpinnedMsg: "已取消置顶。",
    importDone: (items: number, publishable: number, drafts: number, skipped: number) => `导入完成：${items} 条（发布 ${publishable} / 草稿 ${drafts} / 跳过重复 ${skipped}）。已发布内容前台下一请求即见。`,
    allTypes: "全部类型",
    newUpdate: "新建动态",
    newUpdateForm: "新建动态（落库为草稿）",
    editUpdate: (id: number, slug: string) => `编辑动态 #${id}（${slug}）`,
    editMeta: (slug: string, module: string, verified: string, batch: string) => `品牌 ${slug} / ${module} / ${verified} / 批次 ${batch}。发布时间为原文时间，改动请留原因（见下方保存说明）。`,
    verified: "已核实",
    unverified: "未核实",
    manual: "手工",
    batchPrefix: (batch: string) => `批次 ${batch} · `,
    manualPrefix: "手工 · ",
    titleLabel: "标题",
    urlLabel: "原文链接",
    summaryLabel: "摘要/摘录（原文摘录，不超过 200 字为宜）",
    mediaUrlLabel: "封面/缩略图 URL（可选）",
    publishedAtLabel: "发布时间（原文时间）",
    sortOrderLabel: "排序值（同时间内越大越靠前）",
    pinLabel: "置顶",
    verifiedLabel: "已核实（未核实永不自动发布）",
    kindLabel: "类型",
    tableHeaders: ["标题", "品牌", "渠道", "类型", "发布时间", "状态", "置顶", "操作"],
    pinnedPill: "置顶",
    unpinBtn: "取消置顶",
    pinBtn: "置顶",
    importTitle: "批量导入动态批次",
    importDesc: "上传 §3.2 格式的批次 JSON（updates-YYYYMMDD-HH.json）。先校验（dryRun），确认统计无误后再确认导入；已核实条目导入即发布，未核实条目入草稿、永不自动发布；重复 URL 跳过不报错。",
    chooseBatch: "选择批次 JSON",
    statBatch: "批次",
    statItems: "条目",
    statPublishable: "可发布",
    statDrafts: "草稿",
    statSkipped: "跳过重复",
  },
  accounts: {
    created: (id: number) => `账号已新建（id=${id}）。`,
    saved: (changed: number) => `账号已保存（改了 ${changed} 个字段）。`,
    warningsNote: (list: string) => `提醒：${list}`,
    warningsSep: "；",
    confirmDelete: (slug: string, channel: string, handle: string) => `确定删除账号 ${slug} / ${channel} / ${handle} 吗？该账号的历史动态保留，只断关联展示。`,
    deleted: "账号已删除（历史动态保留）。",
    importDone: (accounts: number, inserted: number, updated: number) => `导入完成：${accounts} 个账号（新增 ${inserted} / 更新 ${updated}）。`,
    newAccount: "新建账号",
    newAccountForm: "新建官方账号",
    editAccount: (id: number, slug: string, module: string) => `编辑账号 #${id}（${slug} / ${module}）`,
    editNote: "品牌与模块不可改（账号归属不变）；“已核实官方”与“自动发布”仅作记录，不决定动态是否发布——是否导入即发布只看批次里每条的“已核实”标记。",
    handleLabel: "账号标识（如 @Stake）",
    urlLabel: "账号主页 URL",
    displayNameLabel: "显示名（为空时用 handle）",
    verifiedOfficial: "已核实为官方账号",
    autoPublish: "自动发布（已停用，仅作记录）",
    tableHeaders: ["品牌", "渠道", "账号", "官方", "自动发布（停用）", "状态", "操作"],
    yes: "是",
    no: "否",
    on: "开",
    off: "关",
    importTitle: "批量导入官方账号（accounts.json）",
    importDesc: "上传 §3.1 格式的 accounts.json。先校验（dryRun），确认统计无误后再确认导入；重复（品牌，渠道，账号）时更新，不报错、不重复建行。v1 导 349 条那份，v1.1 补充批次随后同样走这里导入。",
    chooseAccounts: "选择 accounts.json",
    statAccounts: "账号",
    statInserted: "新增",
    statUpdated: "更新",
    statDupInDoc: "文档内重复",
    warningsItem: (w: string) => `提醒：${w}`,
  },
  translations: {
    allEntities: "全部实体",
    allLocales: "全部语种",
    entityLabel: "实体",
    localeLabel: "语种",
    keyPlaceholder: "实体 key：品牌 slug / 快照 id",
    newTranslation: "新建译文",
    tableHeaders: ["实体", "key", "模块", "字段", "语种", "状态", "译文", "操作"],
    editTranslation: (entityType: string, entityKey: string, field: string, locale: string) => `编辑译文：${entityType} / ${entityKey} / ${field} / ${locale}`,
    entityKeyLabel: "实体 key",
    entityKeyPlaceholderBrand: "品牌 slug，如 binance",
    entityKeyPlaceholderSnapshot: "快照 id，如 2026-11-30",
    fieldLabel: "字段",
    dimKeyLabel: "维度 key",
    dimKeyPlaceholder: "如 license、funds、audit",
    translationLabel: "译文",
    translationPlaceholder: "译文内容；为空不保存",
    saveNote: "保存后立即生效（前台按语种取已发布译文，缺译文回退中文原文）。资金风险不走本表，改词典 evaluation.fundRisk*。",
    errEntityKey: "entityKey 不能为空",
    errDimKey: "evidence 须填维度 key",
    errText: "译文不能为空",
    created: "译文已新建。",
    saved: "译文已保存。",
    fieldLabels: { intro: "intro（品牌介绍）", restricted_count_label: "restricted_count_label（受限数量标签）", restricted_note: "restricted_note（受限说明）", evidence: "evidence:<维度 key>（逐项证据）", note: "note（快照说明）" },
  },
  import: {
    importDone: (brands: number, publishable: number, drafts: number, restrictedRows: number, supportedRows: number) => `导入完成：${brands} 个品牌（可发布 ${publishable} / 草稿 ${drafts}），${restrictedRows} 受限 + ${supportedRows} 支持国家行。全部为草稿，需逐家审核后发布。`,
    chooseJson: "选择 JSON 文档",
    noFile: "未选择文件（导入文档格式见设计文档 §10）",
    statBrands: "品牌",
    statPublishable: "可发布",
    statDrafts: "草稿",
    statRestricted: "受限国家行",
    statSupported: "支持国家行",
    statReviewDate: "评测日期",
  },
  weights: {
    saved: (n: number) => `权重已保存，合计 100；已重算 ${n} 个草稿品牌。`,
    total: (sum: number, ok: boolean) => (ok ? `合计：${sum}%（可保存）` : `合计：${sum}%（须为 100）`),
    saveWeights: "保存权重",
    weightsNote: "已发布品牌的锁定综合分不受权重改动影响，重新发布后才按新权重生效。",
  },
  countries: {
    errIsoFormat: "ISO 须为两位大写字母。",
    errIsoUnknown: (code: string) => `ISO 未知（不在 161 大洲映射中）：${code}`,
    errIsoDup: (code: string) => `已在列表中：${code}`,
    errNameRequired: "中文名为必填。",
    empty: "空。",
    isoPlaceholder: "ISO（如 US）",
    isoAria: "ISO 代码",
    namePlaceholder: "中文名（如 美国）",
    nameAria: "中文名",
    add: "添加",
    removeAria: (iso: string) => `移除 ${iso}`,
    countTitle: (title: string, count: number) => `${title}（${count}）`,
  },
  audit: {
    tableHeaders: ["时间", "品牌", "模块", "动作", "字段", "操作人"],
  },
};

/* ===== evaluation section (wave ④) — EN constant ===== */
const EVALUATION_EN: AdminDict["evaluation"] = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
  reviewed: "Reviewed",
  active: "Active",
  paused: "Paused",
  editing: "Editing",
  edit: "Edit",
  del: "Delete",
  publish: "Publish",
  unpublish: "Unpublish",
  save: "Save",
  cancel: "Cancel",
  unscored: "Unscored",
  allStatuses: "All statuses",
  allModules: "All modules",
  allChannels: "All channels",
  validateDryRun: "Validate (dryRun)",
  confirmImport: "Confirm import",
  noFileChosen: "No file chosen",
  validated: "Validation passed. See the stats below, then click “Confirm import”.",
  moduleLabel: "Module",
  channelLabel: "Channel",
  statusLabel: "Status",
  brandSlugLabel: "Brand slug (one of the 43 registered brands)",
  slugPlaceholder: "e.g. stake",
  brandSlugPlaceholder: "Brand slug (e.g. stake)",
  dimLabel: (name: string, key: string) => `${name} (${key})`,
  fundRiskLabels: { "中低": "Low-Medium", "中": "Medium", "中高": "Medium-High", "高": "High", "极高": "Very high" },
  licenseStatusLabels: { "可核验": "Verifiable", "部分可核验": "Partially verifiable", "存疑": "Questionable", "待核验": "Pending verification", "未查到": "Not found" },
  channelLabels: { x: "X", telegram: "Telegram", youtube: "YouTube", blog: "Blog", discord: "Discord", medium: "Medium", reddit: "Reddit", other: "Other" },
  kindLabels: { official: "Official", hot: "Hot post" },
  moduleLabels: { betting: "We3 Betting", cex: "CEX", dex: "Chain DEX" },
  statusLabels: { draft: "Draft", published: "Published", archived: "Archived", reviewed: "Reviewed", active: "Active", paused: "Paused" },
  entityTypeLabels: { brand: "Brand", fund_risk: "Fund risk", history_snapshot: "History snapshot" },
  actionLabels: { import: "Import", publish: "Publish", unpublish: "Unpublish", score_update: "Score update", meta_update: "Meta update", weights_update: "Weights update", countries_update: "Countries update" },
  page: {
    title: "6D Evaluation",
    intro: "Brand reviews for the Betting / CEX / DEX modules: 6D scores, weights, licenses, fund safety, country lists, import and publish management. Composite scores and grades are always recomputed by the backend — never entered by hand; every write is audit-logged.",
    source: "Public data, third-party reviews and user feedback (one framework; ad partnerships never affect scores)",
    loading: "Loading… (If this stays empty, migration 063 may not be applied to the current database.)",
    gradeTier: (g: string) => `Grade ${g}`,
    gradeDist: "Grade distribution",
    gradeDistSrc: "Source: this module's brand list · same filters as the list below",
    compositeDist: "Composite distribution",
    compositeDistSrc: "Source: this module's brand list · grouped by composite band",
    publishStatus: "Publish status",
    publishStatusSrc: "Source: this module's brand list · Published / Draft",
    brandsCenter: "Brands",
    brandList: (n: number) => `Brand list (${n})`,
    brandListDesc: "Front-end filters such as Grade A only / low risk only live on the leaderboard; here, filter by grade and status. Brands not listed yet (no brand page) show “Not listed yet” and cannot be published.",
    allGrades: "All grades",
    tableHeaders: ["Brand", "Composite", "Grade", "Fund risk", "Status", "Review date", "Actions"],
    notListed: "Not listed yet (draft)",
    editBrand: (slug: string) => `Edit brand: ${slug}`,
    editBrandDesc: "Saving recomputes from current weights (draft); published brands lock composite/grade until republished.",
    brandSaved: "Brand saved.",
    weightsTitle: (name: string) => `${name} weights`,
    weightsDesc: "The six weights must total 100. Saving recomputes composite and grade for all draft brands in this module and writes an audit entry.",
    importTitle: "Import data",
    importDesc: "Upload an evaluation JSON document (format: design doc §10). Validate first (dryRun), confirm the stats, then confirm the import. Everything imported lands as a draft and needs per-brand review before publishing.",
    updatesTitle: "Latest updates",
    updatesDesc: "Official updates + hot posts from each platform: review / publish / unpublish / pin / order / bulk import and official account registration. Verified items publish on import; unverified items always land as drafts and are never auto-published. Type (official/hot) and account settings no longer gate anything. Updates are a content feed only — they never affect any score.",
    accountsTitle: "Official account registration",
    accountsDesc: "Official accounts for the 43 brands (channel, handle, URL, official or not, auto-publish switch — disabled, recorded only). v1 seeded 349 accounts; the 15 casinos and later batches use the same bulk import.",
    translationsTitle: "Content translations",
    translationsDesc: "Multilingual translations of 6D review content (migration 074 evaluation_translations): brand intros, restricted labels/notes, per-dimension evidence, history snapshot notes. Non-Chinese pages read published translations by locale and fall back to the Chinese original when missing. The 5 fund-risk values are not managed here — use dictionary evaluation.fundRisk*.",
    auditTitle: "Audit log",
    auditDesc: "Every save, publish, unpublish, weight change and import is one row, newest first.",
  },
  brand: {
    fundRefLabels: { por: "Proof of Reserves (PoR)", isolation: "Client fund segregation", insurance: "Insurance", scale: "Platform scale", withdrawal: "Withdrawal capacity" },
    savedLocked: (composite: string, grade: string) => `Saved (draft values). This brand is published; composite/grade are locked at ${composite} (${grade}) and take effect only after republishing.`,
    saved: (composite: string, grade: string) => `Saved. Composite ${composite}, grade ${grade}.`,
    publishedMsg: (version: number, composite: number, grade: string) => `Published (version ${version}): composite ${composite}, grade ${grade}. The leaderboard and detail pages are updated.`,
    confirmUnpublish: (slug: string) => `Unpublish ${slug}? The leaderboard and detail pages will stop showing this brand's review immediately.`,
    unpublished: "Unpublished (back to draft). No longer shown on the site.",
    publishedVersion: (v: number) => `Published · Version ${v}`,
    publishedAt: (d: string) => ` · Published at ${d}`,
    lockedBadge: "Composite / grade locked",
    notListedBadge: "Not listed yet (no brand page, cannot publish)",
    brandPage: "Brand page",
    scoresTitle: "6D scores (integer 0–100; evidence and source required)",
    scoresIncomplete: "6D incomplete: saving only saves the meta below (except country lists); the composite is recomputed only after all 6 dimensions (with evidence and source) are filled.",
    weightLabel: (w: number) => `Weight ${w}%`,
    scoreLabel: "Score",
    evidence: "Evidence",
    source: "Source",
    licenseFundsTitle: "License & funds",
    operator: "Operator",
    yearFounded: "Year founded",
    licenseText: "License text",
    licenseAuth: "License authenticity",
    licenseNote: "License note",
    fundRisk: "Fund risk",
    marketShare: "Market share",
    marketShareNote: "Market share note",
    deposits: "Deposits",
    reviewDate: "Review date",
    notFilled: "Not filled",
    brandIntro: "Brand intro",
    fundRefTitle: "Fund safety reference score (not counted in composite; leave blank when unknown — shows “No data”)",
    fundRefTotal: "Reference total (0–100, optional)",
    fundRefField: (label: string, weight: number) => `${label} (weight ${weight}%)`,
    fundRefNote: "Fund safety note",
    rewardsVideoTitle: "Rewards & video",
    rewardsNote: "Rewards note",
    videoUrl: "Video URL (YouTube etc., optional)",
    countriesTitle: "Country lists",
    restrictedCountLabel: "Restricted count label (keep exactly as in the source file — do not correct)",
    restrictedNote: "Restricted note",
    restrictedCountries: "Restricted countries",
    restrictedCountriesDesc: "Countries/regions on this brand's restricted list.",
    supportedNote: "Supported note",
    supportedCountries: "Supported countries",
    supportedCountriesDesc: "Markets the brand explicitly lists as supported; most brands only publish a restricted list, so empty here is normal.",
    regionsTitle: "Five regions Chinese users often ask about (read-only; not rendered on the v1 site, data is still saved)",
    saveBrand: "Save brand",
    saveBrandDirty: "Save brand (unsaved changes)",
    saveNote: "Composite and grade are recomputed by the backend from weights — never entered by hand; every save and publish is audit-logged.",
  },
  updates: {
    createdDraft: (id: number) => `Update created (draft, id=${id}).`,
    savedAudit: "Update saved (change audit-logged).",
    confirmDelete: "Delete this update? It will disappear from the site immediately and cannot be restored.",
    deleted: "Update deleted.",
    publishedNext: "Update published — visible on the next site request.",
    unpublishedHidden: "Update unpublished (back to draft) — hidden immediately.",
    pinnedMsg: "Pinned (the public feed takes at most the top 3 pinned on the first screen).",
    unpinnedMsg: "Pin removed.",
    importDone: (items: number, publishable: number, drafts: number, skipped: number) => `Import complete: ${items} items (published ${publishable} / drafts ${drafts} / skipped duplicates ${skipped}). Published content is visible on the next site request.`,
    allTypes: "All types",
    newUpdate: "New update",
    newUpdateForm: "New update (lands as a draft)",
    editUpdate: (id: number, slug: string) => `Edit update #${id} (${slug})`,
    editMeta: (slug: string, module: string, verified: string, batch: string) => `Brand ${slug} / ${module} / ${verified} / batch ${batch}. Published time is the original time; leave a reason for changes (see the save note below).`,
    verified: "Verified",
    unverified: "Unverified",
    manual: "Manual",
    batchPrefix: (batch: string) => `Batch ${batch} · `,
    manualPrefix: "Manual · ",
    titleLabel: "Title",
    urlLabel: "Source URL",
    summaryLabel: "Summary / excerpt (quote the original; under 200 characters is best)",
    mediaUrlLabel: "Cover / thumbnail URL (optional)",
    publishedAtLabel: "Published at (original time)",
    sortOrderLabel: "Sort order (same time: larger first)",
    pinLabel: "Pin",
    verifiedLabel: "Verified (unverified never auto-publishes)",
    kindLabel: "Type",
    tableHeaders: ["Title", "Brand", "Channel", "Type", "Published at", "Status", "Pinned", "Actions"],
    pinnedPill: "Pinned",
    unpinBtn: "Unpin",
    pinBtn: "Pin",
    importTitle: "Bulk import update batches",
    importDesc: "Upload a batch JSON in §3.2 format (updates-YYYYMMDD-HH.json). Validate first (dryRun), confirm the stats, then confirm the import. Verified items publish on import; unverified items land as drafts and are never auto-published; duplicate URLs are skipped silently.",
    chooseBatch: "Choose batch JSON",
    statBatch: "Batch",
    statItems: "Items",
    statPublishable: "Publishable",
    statDrafts: "Drafts",
    statSkipped: "Skipped duplicates",
  },
  accounts: {
    created: (id: number) => `Account created (id=${id}).`,
    saved: (changed: number) => `Account saved (${changed} fields changed).`,
    warningsNote: (list: string) => ` Note: ${list}`,
    warningsSep: "; ",
    confirmDelete: (slug: string, channel: string, handle: string) => `Delete account ${slug} / ${channel} / ${handle}? Its past updates are kept; only the link is removed.`,
    deleted: "Account deleted (past updates kept).",
    importDone: (accounts: number, inserted: number, updated: number) => `Import complete: ${accounts} accounts (added ${inserted} / updated ${updated}).`,
    newAccount: "New account",
    newAccountForm: "New official account",
    editAccount: (id: number, slug: string, module: string) => `Edit account #${id} (${slug} / ${module})`,
    editNote: "Brand and module cannot change (account ownership stays); “Verified official” and “Auto-publish” are recorded only and do not decide whether an update publishes — that depends only on each item's “verified” flag in the batch.",
    handleLabel: "Account handle (e.g. @Stake)",
    urlLabel: "Account profile URL",
    displayNameLabel: "Display name (falls back to handle when empty)",
    verifiedOfficial: "Verified as an official account",
    autoPublish: "Auto-publish (disabled, recorded only)",
    tableHeaders: ["Brand", "Channel", "Account", "Official", "Auto-publish (disabled)", "Status", "Actions"],
    yes: "Yes",
    no: "No",
    on: "On",
    off: "Off",
    importTitle: "Bulk import official accounts (accounts.json)",
    importDesc: "Upload an accounts.json in §3.1 format. Validate first (dryRun), confirm the stats, then confirm the import. Duplicates (brand, channel, account) are updated, not duplicated, and do not error. v1 imported 349 accounts this way; v1.1 batches use the same import.",
    chooseAccounts: "Choose accounts.json",
    statAccounts: "Accounts",
    statInserted: "Added",
    statUpdated: "Updated",
    statDupInDoc: "Duplicates in file",
    warningsItem: (w: string) => `Note: ${w}`,
  },
  translations: {
    allEntities: "All entities",
    allLocales: "All locales",
    entityLabel: "Entity",
    localeLabel: "Locale",
    keyPlaceholder: "Entity key: brand slug / snapshot id",
    newTranslation: "New translation",
    tableHeaders: ["Entity", "Key", "Module", "Field", "Locale", "Status", "Translation", "Actions"],
    editTranslation: (entityType: string, entityKey: string, field: string, locale: string) => `Edit translation: ${entityType} / ${entityKey} / ${field} / ${locale}`,
    entityKeyLabel: "Entity key",
    entityKeyPlaceholderBrand: "Brand slug, e.g. binance",
    entityKeyPlaceholderSnapshot: "Snapshot id, e.g. 2026-11-30",
    fieldLabel: "Field",
    dimKeyLabel: "Dimension key",
    dimKeyPlaceholder: "e.g. license, funds, audit",
    translationLabel: "Translation",
    translationPlaceholder: "Translation text; empty text is not saved",
    saveNote: "Takes effect immediately after saving (the site reads published translations by locale and falls back to the Chinese original when missing). Fund risk is not managed here — use dictionary evaluation.fundRisk*.",
    errEntityKey: "entityKey is required",
    errDimKey: "evidence requires a dimension key",
    errText: "Translation text is required",
    created: "Translation created.",
    saved: "Translation saved.",
    fieldLabels: { intro: "intro (Brand intro)", restricted_count_label: "restricted_count_label (Restricted count label)", restricted_note: "restricted_note (Restricted note)", evidence: "evidence:<dimension key> (Per-dimension evidence)", note: "note (Snapshot note)" },
  },
  import: {
    importDone: (brands: number, publishable: number, drafts: number, restrictedRows: number, supportedRows: number) => `Import complete: ${brands} brands (publishable ${publishable} / drafts ${drafts}), ${restrictedRows} restricted + ${supportedRows} supported country rows. All are drafts and need per-brand review before publishing.`,
    chooseJson: "Choose JSON file",
    noFile: "No file chosen (import format: design doc §10)",
    statBrands: "Brands",
    statPublishable: "Publishable",
    statDrafts: "Drafts",
    statRestricted: "Restricted country rows",
    statSupported: "Supported country rows",
    statReviewDate: "Review date",
  },
  weights: {
    saved: (n: number) => `Weights saved (total 100). Recomputed ${n} draft brands.`,
    total: (sum: number, ok: boolean) => (ok ? `Total: ${sum}% (can save)` : `Total: ${sum}% (must be 100)`),
    saveWeights: "Save weights",
    weightsNote: "Published brands' locked composite scores are not affected by weight changes; they take effect only after republishing.",
  },
  countries: {
    errIsoFormat: "ISO must be two uppercase letters.",
    errIsoUnknown: (code: string) => `Unknown ISO (not in the 161-continent map): ${code}`,
    errIsoDup: (code: string) => `Already in the list: ${code}`,
    errNameRequired: "Chinese name is required.",
    empty: "Empty.",
    isoPlaceholder: "ISO (e.g. US)",
    isoAria: "ISO code",
    namePlaceholder: "Chinese name (e.g. 美国)",
    nameAria: "Chinese name",
    add: "Add",
    removeAria: (iso: string) => `Remove ${iso}`,
    countTitle: (title: string, count: number) => `${title} (${count})`,
  },
  audit: {
    tableHeaders: ["Time", "Brand", "Module", "Action", "Field", "Operator"],
  },
};

/* ===== platformEvents section (wave ⑤-E) — ZH constant ===== */
const PLATFORM_EVENTS_ZH: AdminDict["platformEvents"] = {
  title: "重大事件",
  intro: "平台详情页“平台动向”左列：人工编辑的重大事件。无来源链接不发布；发布/下架/置顶后详情页下一请求即见。改动记审计日志。",
  brand: "品牌",
  type: "类型",
  source: "来源",
  publishedAt: "发布时间",
  status: "状态",
  pinned: "置顶",
  actions: "操作",
  edit: "编辑",
  publish: "发布",
  unpublish: "下架",
  pin: "置顶",
  unpin: "取消置顶",
  del: "删除",
  add: "新建事件",
  save: "保存",
  cancel: "取消",
  saving: "保存中…",
  saved: "已保存，立即生效。",
  confirmDelete: (t: string) => `确定删除“${t}”吗？删除后前台立即不可见，且不可恢复。`,
  notMigrated: "数据来源：迁移 071 尚未应用，列表为空；请先应用迁移后再管理。",
  sourceDb: "数据来源：数据库（迁移 071）",
  readonly: (role: string) => `仅有平台管理写权限的管理员可编辑；你当前是${role}，只能查看。`,
  loadFail: "加载失败",
  retry: "重试",
  empty: "暂无重大事件",
  allStatus: "全部状态",
  allTypes: "全部类型",
  draft: "草稿",
  published: "已发布",
  archived: "已归档",
  pinnedLabel: "置顶",
  brandPlaceholder: "品牌 slug（如 binance）",
  slugLabel: "品牌 slug（站上真实平台）",
  titleLabel: "标题",
  summaryLabel: "摘要（一句话，可空）",
  eventTypeLabel: "事件类型",
  sourceNameLabel: "来源名称（如 Binance 官方公告）",
  sourceUrlLabel: "来源链接（必填，http(s)）",
  publishedAtLabel: "事件时间（事件发生时间）",
  sortOrderLabel: "排序值（同时间内越大越靠前）",
  pinLabel: "置顶（同一平台最多 3 条）",
  createdBy: (by: string | null, at: string) => `录入 ${by ?? "—"} · ${at.slice(0, 16).replace("T", " ")}`,
  newNote: "新建落库为草稿；填好来源链接后点“发布”才会在详情页展示。",
  newFormTitle: "新建事件（草稿）",
  editFormTitle: (id: number, slug: string) => `编辑 #${id}（${slug}）`,
  editNote: (slug: string, status: string, by: string | null) =>
    `品牌 ${slug} / 状态 ${status} / 录入 ${by ?? "—"}。来源链接不可清空（已发布行清空会直接拒绝保存）。`,
  savedNew: (id: number) => `事件已新建（草稿，id=${id}）。`,
  savedEdit: "事件已保存（改动已记审计）。",
  publishedMsg: "事件已发布，前台下一请求即见。",
  unpublishedMsg: "事件已下架回草稿，前台立即不可见。",
  pinnedMsg: "已置顶（同一平台公开流首屏最多取前 3 条置顶）。",
  unpinnedMsg: "已取消置顶。",
  deletedMsg: "事件已删除。",
  typeLabel: (t: string) => {
    const m: Record<string, string> = {
      listing: "上线",
      delisting: "下架",
      partnership: "合作",
      product_launch: "产品发布",
      security_incident: "安全事件",
      regulatory: "监管",
      funding: "融资",
      rebrand: "品牌变更",
      maintenance: "维护",
      other: "其他",
    };
    return m[t] ?? t;
  },
};

/* ===== platformEvents section (wave ⑤-E) — EN constant ===== */
const PLATFORM_EVENTS_EN: AdminDict["platformEvents"] = {
  title: "Major Events",
  intro: "Left column of the platform detail “Platform updates” section: manually curated major events. No source link, no publish. Changes take effect on the next request and are written to the audit log.",
  brand: "Brand",
  type: "Type",
  source: "Source",
  publishedAt: "Published at",
  status: "Status",
  pinned: "Pinned",
  actions: "Actions",
  edit: "Edit",
  publish: "Publish",
  unpublish: "Unpublish",
  pin: "Pin",
  unpin: "Unpin",
  del: "Delete",
  add: "New event",
  save: "Save",
  cancel: "Cancel",
  saving: "Saving…",
  saved: "Saved — effective immediately.",
  confirmDelete: (t: string) => `Delete “${t}”? It will disappear from the site immediately and cannot be recovered.`,
  notMigrated: "Migration 071 is not applied yet, so the list is empty. Apply the migration first.",
  sourceDb: "Source: database (migration 071)",
  readonly: (role: string) => `Only admins with platform write access can edit. You are ${role} (read-only).`,
  loadFail: "Failed to load",
  retry: "Retry",
  empty: "No major events yet",
  allStatus: "All statuses",
  allTypes: "All types",
  draft: "Draft",
  published: "Published",
  archived: "Archived",
  pinnedLabel: "Pinned",
  brandPlaceholder: "Brand slug (e.g. binance)",
  slugLabel: "Brand slug (a real platform on the site)",
  titleLabel: "Title",
  summaryLabel: "Summary (one line, optional)",
  eventTypeLabel: "Event type",
  sourceNameLabel: "Source name (e.g. Binance official announcement)",
  sourceUrlLabel: "Source URL (required, http(s))",
  publishedAtLabel: "Event time (when it happened)",
  sortOrderLabel: "Sort order (higher first within the same time)",
  pinLabel: "Pin (max 3 pinned per platform)",
  createdBy: (by: string | null, at: string) => `By ${by ?? "—"} · ${at.slice(0, 16).replace("T", " ")}`,
  newNote: "New events are saved as drafts; publish them after filling in the source link.",
  newFormTitle: "New event (Draft)",
  editFormTitle: (id: number, slug: string) => `Edit #${id} (${slug})`,
  editNote: (slug: string, status: string, by: string | null) =>
    `Brand ${slug} / status ${status} / by ${by ?? "—"}. The source URL cannot be cleared (clearing it on a published row is rejected).`,
  savedNew: (id: number) => `Event created (draft, id=${id}).`,
  savedEdit: "Event saved (change written to the audit log).",
  publishedMsg: "Event published — visible on the next request.",
  unpublishedMsg: "Event unpublished back to draft — hidden immediately.",
  pinnedMsg: "Pinned (at most the first 3 pinned show on the public feed).",
  unpinnedMsg: "Pin removed.",
  deletedMsg: "Event deleted.",
  typeLabel: (t: string) => {
    const m: Record<string, string> = {
      listing: "Listing",
      delisting: "Delisting",
      partnership: "Partnership",
      product_launch: "Product launch",
      security_incident: "Security incident",
      regulatory: "Regulatory",
      funding: "Funding",
      rebrand: "Rebrand",
      maintenance: "Maintenance",
      other: "Other",
    };
    return m[t] ?? t;
  },
};

/* ===== overview section (wave ⑤-A) — ZH constant ===== */
const OVERVIEW_ZH: AdminDict["overview"] = {
  title: "总览",
  intro: "以下全部为 D1 真实计数；没有数据时显示 0，不编造收入与转化。点击 KPI 卡片可下钻到对应模块。",
  introLoading: "运营控制台：以下全部为 D1 真实计数；没有数据时显示 0，不编造收入与转化。",
  loadFailed: "总览加载失败",
  rangeAria: "时间范围",
  chartTypeAria: "图表类型",
  pendingPill: "待处理",
  enterLink: "进入 →",
  trendSource: "来源：platform_clicks / community_posts / users / ad_events / affiliate_events · D1 按天聚合",
  chartBars: "柱状图",
  chartLine: "折线图",
  chainTitle: "近 7 天链查询（按链）",
  chainCenter: "链查询",
  chainEmptyTitle: "暂无数据",
  chainEmptyDesc: "近 7 天没有链查询记录。",
  todoTitle: "待办审核与快捷操作",
  todoFunTitle: "待审趣站投稿",
  todoFunSource: "来源：D1 fun_sites（status=pending）",
  todoCommunityTitle: "待审社区帖 / 未处理举报",
  todoCommunitySource: "来源：community_posts（pending）/ community_reports（open）",
  reviewBtn: "去审核 →",
  handleBtn: "去处理 →",
  alertNote: "异常告警：当前无独立告警数据源；链查询失败与广告异常请查看",
  alertChainsLink: "区块链 API 日志",
  alertMid: "与",
  alertAuditLink: "审计日志",
  alertSuffix: "。本页不展示无来源的告警数字。",
  auditTitle: "最新审计日志（10 条）",
  auditSource: "来源：D1 audit_logs · 按时间倒序",
  auditViewAll: "查看全部审计日志 →",
  auditEmptyTitle: "暂无审计记录",
  auditEmptyDesc: "还没有写操作被记录。",
  noData: "暂无数据",
  rangeLabels: { today: "今日", "7d": "近 7 天", "30d": "近 30 天" },
  metricLabels: { clicks: "平台点击", posts: "社区发帖", users: "新增用户", adImpressions: "广告曝光", affiliateClicks: "Affiliate 点击" },
  cardLabels: {
    pv: "今日 PV",
    uv: "今日 UV",
    platforms: "平台（总数 / 已上架）",
    funPending: "待审趣站",
    adImpressions: "今日广告曝光",
    adClicks: "今日广告点击",
    affiliateToday: "Affiliate 今日点击",
    activeUsers: "活跃注册用户",
    communityPending: "待审社区帖",
    reportsOpen: "未处理举报",
    popup: "弹窗今日曝光 / 点击",
    chainQueries7d: "近 7 天链查询",
    affiliateTotal: "Affiliate 累计点击",
    adImpressionsClicks: "今日广告曝光 / 点击",
    ctr: "今日广告 CTR",
    usersNew7d: "近 7 天新增用户",
    postsTotal: "社区帖子总数",
    alerts: "异常告警（降级链 / 有效封禁）",
  },
  cardSources: {
    pv: "traffic_events · 今日（UTC 日期）",
    uv: "traffic_events · 今日去重视访客",
    platforms: "D1 platforms · 实时",
    funPending: "D1 fun_sites · 待审核",
    adImpressions: "ad_events · 今日（UTC 日期）",
    adClicks: "ad_events · 今日（UTC 日期）",
    affiliateToday: "affiliate_events · 今日",
    activeUsers: "D1 users · status=active",
    communityPending: "community_posts · status=pending",
    reportsOpen: "community_reports · status=open",
    popup: "popup_events · 今日（实际展示才算）",
    chainQueries7d: "browser_query_logs · 近 7 天",
    affiliateTotal: "affiliate_events · 累计",
    adImpressionsClicks: "ad_events · 今日",
    ctr: "有效点击 ÷ 有效曝光 · 曝光为 0 时暂无数据",
    usersNew7d: "users · created_at 近 7 天",
    postsTotal: "community_posts · 未删除",
    alerts: "browser_chains 非 active 数 / user_bans 有效数",
  },
  trendTitle: (rangeLabel: string) => `趋势图（${rangeLabel}，按天）`,
  trendNote: (from: string, to: string) => `趋势序列来自 D1 真实按天聚合（${from} 至 ${to}）；无数据的天补 0，不展示无来源的数字。`,
  trendSummary: (total: number, peak: number) => `合计 ${total} · 峰值 ${peak}`,
  chainSource: (n: number) => `来源：browser_query_logs · 近 7 天 · 共 ${n} 次`,
  chainPerCount: (n: number) => `${n} 次`,
  auditHeaders: ["时间", "操作人", "动作", "对象"],
  quickActionLabels: ["新增平台", "内容编辑", "趣社区审核", "弹窗广告", "点击榜单", "新增广告位", "新增趣站", "新增文章", "社区链接配置", "查看审计日志"],
  quickActionDescs: ["CEX / DEX / Casino", "文案 / 导航 / 排布", "待审帖与举报", "一条广告两个位置", "榜单配置", "广告位管理", "投稿后待审核", "文章 CMS", "八大社区入口", "全部写操作记录"],
};

/* ===== overview section (wave ⑤-A) — EN constant ===== */
const OVERVIEW_EN: AdminDict["overview"] = {
  title: "Overview",
  intro: "All figures below are real counts from D1; when there is no data we show 0 and never fabricate revenue or conversions. Click a KPI card to drill into its module.",
  introLoading: "Operations console: all figures below are real counts from D1; when there is no data we show 0 and never fabricate revenue or conversions.",
  loadFailed: "Failed to load overview",
  rangeAria: "Time range",
  chartTypeAria: "Chart type",
  pendingPill: "Pending",
  enterLink: "Open →",
  trendSource: "Source: platform_clicks / community_posts / users / ad_events / affiliate_events · daily aggregation in D1",
  chartBars: "Bar chart",
  chartLine: "Line chart",
  chainTitle: "Chain queries in the last 7 days (by chain)",
  chainCenter: "Chain queries",
  chainEmptyTitle: "No data yet",
  chainEmptyDesc: "No chain query records in the last 7 days.",
  todoTitle: "Pending review & quick actions",
  todoFunTitle: "Pending fun-site submissions",
  todoFunSource: "Source: D1 fun_sites (status=pending)",
  todoCommunityTitle: "Pending community posts / open reports",
  todoCommunitySource: "Source: community_posts (pending) / community_reports (open)",
  reviewBtn: "Review →",
  handleBtn: "Handle →",
  alertNote: "Alerts: there is no standalone alert data source; for failed chain queries and ad anomalies, check the",
  alertChainsLink: "Blockchain API logs",
  alertMid: "and",
  alertAuditLink: "Audit log",
  alertSuffix: ". This page does not show alert numbers without a source.",
  auditTitle: "Latest audit logs (10)",
  auditSource: "Source: D1 audit_logs · newest first",
  auditViewAll: "View all audit logs →",
  auditEmptyTitle: "No audit records yet",
  auditEmptyDesc: "No write operations have been recorded yet.",
  noData: "No data",
  rangeLabels: { today: "Today", "7d": "Last 7 days", "30d": "Last 30 days" },
  metricLabels: { clicks: "Platform clicks", posts: "Community posts", users: "New users", adImpressions: "Ad impressions", affiliateClicks: "Affiliate clicks" },
  cardLabels: {
    pv: "Today's PV",
    uv: "Today's UV",
    platforms: "Platforms (total / listed)",
    funPending: "Pending fun sites",
    adImpressions: "Today's ad impressions",
    adClicks: "Today's ad clicks",
    affiliateToday: "Affiliate clicks today",
    activeUsers: "Active registered users",
    communityPending: "Pending community posts",
    reportsOpen: "Open reports",
    popup: "Popup impressions / clicks today",
    chainQueries7d: "Chain queries in the last 7 days",
    affiliateTotal: "Total affiliate clicks",
    adImpressionsClicks: "Today's ad impressions / clicks",
    ctr: "Today's ad CTR",
    usersNew7d: "New users in the last 7 days",
    postsTotal: "Total community posts",
    alerts: "Alerts (degraded chains / active bans)",
  },
  cardSources: {
    pv: "traffic_events · today (UTC date)",
    uv: "traffic_events · unique visitors today",
    platforms: "D1 platforms · live",
    funPending: "D1 fun_sites · pending review",
    adImpressions: "ad_events · today (UTC date)",
    adClicks: "ad_events · today (UTC date)",
    affiliateToday: "affiliate_events · today",
    activeUsers: "D1 users · status=active",
    communityPending: "community_posts · status=pending",
    reportsOpen: "community_reports · status=open",
    popup: "popup_events · today (only actual displays count)",
    chainQueries7d: "browser_query_logs · last 7 days",
    affiliateTotal: "affiliate_events · all time",
    adImpressionsClicks: "ad_events · today",
    ctr: "Valid clicks ÷ valid impressions · no data when impressions are 0",
    usersNew7d: "users · created_at, last 7 days",
    postsTotal: "community_posts · not deleted",
    alerts: "Non-active browser_chains / active user_bans",
  },
  trendTitle: (rangeLabel: string) => `Trend (${rangeLabel}, daily)`,
  trendNote: (from: string, to: string) => `Trend series come from real daily aggregation in D1 (${from} to ${to}); days without data are filled with 0, and no unsourced numbers are shown.`,
  trendSummary: (total: number, peak: number) => `Total ${total} · Peak ${peak}`,
  chainSource: (n: number) => `Source: browser_query_logs · last 7 days · ${n} queries in total`,
  chainPerCount: (n: number) => `${n} queries`,
  auditHeaders: ["Time", "Operator", "Action", "Object"],
  quickActionLabels: ["Add platform", "Edit content", "Community review", "Popup ad", "Leaderboard", "Add ad placement", "Add fun site", "Add article", "Community links", "View audit log"],
  quickActionDescs: ["CEX / DEX / Casino", "Copy / navigation / layout", "Pending posts & reports", "One ad, two placements", "Leaderboard settings", "Placement management", "Pending review after submission", "Article CMS", "Eight community entries", "All write-operation records"],
};

/* ===== notifications section (wave ⑤ 第 2 批 G 组) — ZH constant ===== */
const NOTIFICATIONS_ZH: AdminDict["notifications"] = {
  title: "站内通知",
  intro: "用户收到的站内通知记录。封禁、积分/等级调整、帖子审核、举报处理等管理动作都会写一条通知，用户在前台铃铛里查看；这里可按用户、类型核查送达情况，也可手动发送通知。",
  broadcastTitle: "发送全站广播",
  broadcastDesc: "这条通知将发给全部活跃用户，发送后不可撤回。确定发送吗？",
  broadcastConfirm: "确认发送广播",
  manualTitle: "手动发送通知",
  manualDesc: "指定用户（按邮箱）或全站广播；须填原因并记审计。标题/正文按收件人语言生成：中文 + 英文必填，其余 7 种语言可选——某语言缺翻译时，该语言用户收到英文版并标注“[English version — translation for … is not available yet]”。历史通知不受影响。",
  scopeLabel: "发送范围",
  scopeUser: "指定用户",
  scopeBroadcast: "全站广播（全部活跃用户）",
  recipientLabel: "收件用户邮箱",
  recipientPlaceholder: "如 user@example.com",
  broadcastRecipientPlaceholder: "全站广播将发给全部活跃用户",
  broadcastRecipientHint: "广播模式无需指定收件人，将发给全部活跃用户。",
  recipientAriaBroadcast: "收件用户邮箱（广播时不填）",
  titleZhLabel: "标题（中文，必填）",
  titleEnLabel: "标题（英文，必填）",
  bodyZhLabel: "正文（中文，必填）",
  bodyEnLabel: "正文（英文，必填）",
  titleZhPlaceholder: "如：系统维护通知",
  titleEnPlaceholder: "e.g. System maintenance notice",
  bodyZhPlaceholder: "通知正文（中文）",
  bodyEnPlaceholder: "Notification body (English)",
  otherLangsTitle: "其他 7 种语言标题/正文（可选：zh-TW / ja / ko / th / es / fr / ar）",
  linkLabel: "跳转链接（可选）",
  linkPlaceholder: "如 /zh-CN/community",
  reasonLabel: "发送原因（必填，记审计）",
  reasonPlaceholder: "如：全站维护公告",
  sending: "发送中…",
  sendBroadcast: "发送广播",
  sendNotification: "发送通知",
  titleRequired: "标题（中文或英文）至少填写一种。",
  bodyRequired: "正文（中文或英文）至少填写一种。",
  reasonTooShort: "发送原因至少填写 2 个字（记审计）。",
  searchLabel: "搜索（标题/正文/用户邮箱/昵称）",
  typeLabel: "类型",
  allTypes: "全部",
  unreadOnly: "仅看未读",
  recordsTitlePlain: "通知记录",
  recordsDesc: "管理动作产生的通知按收件人语言生成（zh/en 模板，其余语言缺译时回退英文并标注）；历史中文通知保持原样。",
  colTime: "时间",
  colUser: "用户",
  colTitleBody: "标题/正文",
  colLocale: "语言",
  colStatus: "状态",
  read: "已读",
  unread: "未读",
  localeUnknown: "未记录",
  emptyTitle: "暂无通知",
  emptyDesc: "当前筛选下没有通知记录；管理动作（封禁、积分调整、审核等）产生通知后会显示在这里。",
  loadFailed: "加载失败",
  otherTitleLabel: (l: string) => `标题（${l}）`,
  otherBodyLabel: (l: string) => `正文（${l}）`,
  recordsTitle: (total: number) => `通知记录（共 ${total} 条）`,
  sent: (sent: number, total: number, fallback: number) =>
    `已发送 ${sent}/${total} 条${fallback ? `，其中 ${fallback} 条因该语言无翻译回退英文并标注` : ""}（已记审计）。`,
  typeName: (t: string) => {
    const m: Record<string, string> = {
      ban: "封禁",
      unban: "解封",
      points: "积分",
      level: "等级",
      level_up: "升级",
      moderation: "审核",
      recommended: "推荐",
      report: "举报",
      system: "系统",
    };
    return m[t] ?? t;
  },
};

/* ===== notifications section (wave ⑤ 第 2 批 G 组) — EN constant ===== */
const NOTIFICATIONS_EN: AdminDict["notifications"] = {
  title: "In-Site Notifications",
  intro: "Records of in-site notifications sent to users. Admin actions such as bans, points/level changes, post moderation and report handling each write a notification, which users read from the bell icon; here you can check delivery by user or type, or send a notification manually.",
  broadcastTitle: "Send Site-wide Broadcast",
  broadcastDesc: "This notification will go to all active users and cannot be recalled after sending. Send it?",
  broadcastConfirm: "Confirm Broadcast",
  manualTitle: "Send a Notification Manually",
  manualDesc: "Send to a specific user (by email) or broadcast site-wide; a reason is required and written to the audit log. Titles and bodies are generated per recipient language: Chinese + English are required, the other 7 languages are optional — when a language has no translation, users in that language receive the English version marked “[English version — translation for … is not available yet]”. Past notifications are unaffected.",
  scopeLabel: "Send Scope",
  scopeUser: "Specific User",
  scopeBroadcast: "Site-wide Broadcast (All Active Users)",
  recipientLabel: "Recipient Email",
  recipientPlaceholder: "e.g. user@example.com",
  broadcastRecipientPlaceholder: "Broadcast will go to all active users",
  broadcastRecipientHint: "Broadcast mode needs no recipient — it goes to all active users.",
  recipientAriaBroadcast: "Recipient email (not needed for broadcast)",
  titleZhLabel: "Title (Chinese, required)",
  titleEnLabel: "Title (English, required)",
  bodyZhLabel: "Body (Chinese, required)",
  bodyEnLabel: "Body (English, required)",
  titleZhPlaceholder: "e.g. System maintenance notice",
  titleEnPlaceholder: "e.g. System maintenance notice",
  bodyZhPlaceholder: "Notification body (Chinese)",
  bodyEnPlaceholder: "Notification body (English)",
  otherLangsTitle: "Titles / bodies in the other 7 languages (optional: zh-TW / ja / ko / th / es / fr / ar)",
  linkLabel: "Link (optional)",
  linkPlaceholder: "e.g. /en/community",
  reasonLabel: "Reason (required, audit-logged)",
  reasonPlaceholder: "e.g. Site-wide maintenance announcement",
  sending: "Sending…",
  sendBroadcast: "Send Broadcast",
  sendNotification: "Send Notification",
  titleRequired: "Fill in at least one title (Chinese or English).",
  bodyRequired: "Fill in at least one body (Chinese or English).",
  reasonTooShort: "The reason must be at least 2 characters (audit-logged).",
  searchLabel: "Search (title / body / user email / nickname)",
  typeLabel: "Type",
  allTypes: "All",
  unreadOnly: "Unread only",
  recordsTitlePlain: "Notification Records",
  recordsDesc: "Admin actions generate notifications per recipient language (zh/en templates; missing translations fall back to English and are marked); past Chinese notifications stay as they are.",
  colTime: "Time",
  colUser: "User",
  colTitleBody: "Title / Body",
  colLocale: "Language",
  colStatus: "Status",
  read: "Read",
  unread: "Unread",
  localeUnknown: "Not recorded",
  emptyTitle: "No Notifications Yet",
  emptyDesc: "No notification records match the current filters; notifications from admin actions (bans, points changes, moderation, etc.) will appear here.",
  loadFailed: "Failed to load",
  otherTitleLabel: (l: string) => `Title (${l})`,
  otherBodyLabel: (l: string) => `Body (${l})`,
  recordsTitle: (total: number) => `Notification Records (${total} total)`,
  sent: (sent: number, total: number, fallback: number) =>
    `Sent ${sent}/${total}${fallback ? `, of which ${fallback} fell back to English (no translation for that language)` : ""} (audit-logged).`,
  typeName: (t: string) => {
    const m: Record<string, string> = {
      ban: "Ban",
      unban: "Unban",
      points: "Points",
      level: "Level",
      level_up: "Level up",
      moderation: "Moderation",
      recommended: "Recommended",
      report: "Report",
      system: "System",
    };
    return m[t] ?? t;
  },
};

/* ===== displayOverrides section (wave ⑤ 第 2 批 F 组) — ZH constant ===== */
const DISPLAY_OVERRIDES_ZH: AdminDict["displayOverrides"] = {
  title: "数据调整",
  intro: "展示数据手动编辑：帖子浏览/点赞/收藏/分享/评论、平台展示浏览/热度/点击数。手动值锁定后不再被自动统计覆盖，改回自动即恢复。每次修改须填原因并记审计；平台点击数是卡片展示用数字（手动值或种子默认值），真实点击与点击榜单、广告与 Affiliate 的点击/转化/结算数据不在此列，不可手动改。",
  source: "D1 · display_overrides（migration-005，clicks 字段见 migration-041）",
  loadingTitle: "手动展示数据",
  loadFailed: "加载失败",
  filterObject: "对象",
  filterField: "字段",
  all: "全部",
  searchPlaceholder: "搜索对象 id 或原因…",
  lockedDesc: "列表只显示当前被手动锁定的字段；改回自动后该行即从列表消失，自动值恢复显示。审计日志在“权限日志”模块中按 display_override.set / .revert 查询。",
  colObject: "对象",
  colField: "字段",
  colManual: "手动值",
  colAuto: "自动值",
  colReason: "原因",
  colUpdatedBy: "操作人",
  colUpdatedAt: "更新时间",
  colActions: "操作",
  revertBtn: "改回自动",
  emptyTitle: "暂无手动锁定",
  emptyDesc: "当前没有任何字段被手动锁定，全部展示数据均为自动统计。在趣社区帖子列表或平台管理列表点“数据”即可新增手动值。",
  revertDescBefore: "当前手动值 ",
  revertDescMid: "，改回自动后显示自动值 ",
  revertDescAfter: "。改动记入审计日志。",
  reasonLabel: "改回自动的原因（必填，至少 2 个字符）",
  reasonPlaceholder: "如：活动结束，恢复自动值",
  confirmRevert: "确认改回自动",
  cancel: "取消",
  fieldLabels: {
    views: "浏览量",
    likes: "点赞数",
    favorites: "收藏数",
    shares: "分享数",
    comments: "评论数",
    hotness: "热度",
    clicks: "点击数",
  },
  entityTypeLabels: {
    community_post: "趣社区帖子",
    platform: "平台",
  },
  lockedTitle: (total: number) => `手动锁定中（共 ${total} 条）`,
  revertTitle: (label: string, field: string) => `改回自动：${label} · ${field}`,
  revertedMsg: (label: string, field: string, autoValue: number) =>
    `「${label}」的${field}已改回自动统计（当前自动值 ${autoValue}），已记审计。`,
};

/* ===== displayOverrides section (wave ⑤ 第 2 批 F 组) — EN constant ===== */
const DISPLAY_OVERRIDES_EN: AdminDict["displayOverrides"] = {
  title: "Display Overrides",
  intro: "Manually edit display data: post views / likes / favorites / shares / comments, and platform display views / hotness / clicks. A manual value stays locked and is no longer overwritten by automatic stats; reverting to auto restores automatic stats. Every change needs a reason and is written to the audit log. Platform clicks are the card display number (manual value or seed default); real clicks, click leaderboards, ads and Affiliate click / conversion / settlement data are not in scope and cannot be edited here.",
  source: "D1 · display_overrides (migration-005; clicks field: see migration-041)",
  loadingTitle: "Manual display data",
  loadFailed: "Failed to load",
  filterObject: "Object",
  filterField: "Field",
  all: "All",
  searchPlaceholder: "Search object id or reason…",
  lockedDesc: "Only currently locked fields are listed. Reverting a row to auto removes it from this list and restores the automatic value. Find the audit log under “Audit Log” by searching display_override.set / .revert.",
  colObject: "Object",
  colField: "Field",
  colManual: "Manual value",
  colAuto: "Auto value",
  colReason: "Reason",
  colUpdatedBy: "Updated by",
  colUpdatedAt: "Updated at",
  colActions: "Actions",
  revertBtn: "Revert to auto",
  emptyTitle: "No manual locks",
  emptyDesc: "No field is manually locked right now — all display data comes from automatic stats. To add a manual value, click “Data” in the community post list or the platform list.",
  revertDescBefore: "Current manual value ",
  revertDescMid: ", reverting to auto will show the auto value ",
  revertDescAfter: ". This change is written to the audit log.",
  reasonLabel: "Reason for reverting to auto (required, at least 2 characters)",
  reasonPlaceholder: "E.g. campaign ended, restore the auto value",
  confirmRevert: "Confirm revert to auto",
  cancel: "Cancel",
  fieldLabels: {
    views: "Views",
    likes: "Likes",
    favorites: "Favorites",
    shares: "Shares",
    comments: "Comments",
    hotness: "Hotness",
    clicks: "Clicks",
  },
  entityTypeLabels: {
    community_post: "Community post",
    platform: "Platform",
  },
  lockedTitle: (total: number) => `Manually locked (${total})`,
  revertTitle: (label: string, field: string) => `Revert to auto: ${label} · ${field}`,
  revertedMsg: (label: string, field: string, autoValue: number) =>
    `“${label}” ${field} has been reverted to auto stats (current auto value ${autoValue}). Audit logged.`,
};

/* ===== login section (wave ⑤ 第 3 批 M 组) — ZH constant ===== */
const LOGIN_ZH: AdminDict["login"] = {
  title: "管理员登录",
  intro: "仅管理员可进入后台；登录状态保存 7 天。已启用 MFA 的账号登录后还需输入 6 位验证码。",
  emailLabel: "邮箱",
  passwordLabel: "密码",
  turnstileHint: "登录需通过人机验证（Cloudflare Turnstile）。",
  humanVerificationRequired: "请先完成人机验证。",
  loginFailed: "登录失败",
  loginBusy: "登录中…",
  loginSubmit: "登录",
  setupNeededPrefix: "尚未创建管理员账号，请先前往",
  setupLink: "首次建号",
  setupNeededSuffix: "。",
  backToSite: "← 返回前台",
  mfaTitle: "两步验证",
  mfaAccount: "账号",
  mfaDescMain: "已启用 MFA，请输入 Authenticator App 中的 6 位验证码",
  mfaDescRecovery: "，或使用恢复码登录。",
  mfaDescCode: "（或点下方链接改用恢复码）。",
  mfaCodeLabel: "6 位验证码",
  mfaRecoveryLabel: "恢复码（格式 XXXX-XXXXX）",
  mfaVerifyFailed: "验证失败",
  mfaVerifying: "验证中…",
  mfaVerifySubmit: "验证并登录",
  mfaUseCode: "← 改用 6 位验证码",
  mfaUseRecovery: "改用恢复码登录",
  mfaBackToLogin: "返回重新登录",
  mfaTokenNote: "验证 token 15 分钟内有效、仅可使用一次；恢复码使用后立即失效。",
};

/* ===== login section (wave ⑤ 第 3 批 M 组) — EN constant ===== */
const LOGIN_EN: AdminDict["login"] = {
  title: "Admin Login",
  intro: "Admins only. Your session lasts 7 days. Accounts with MFA enabled will also need a 6-digit verification code after login.",
  emailLabel: "Email",
  passwordLabel: "Password",
  turnstileHint: "Login requires human verification (Cloudflare Turnstile).",
  humanVerificationRequired: "Please complete human verification first.",
  loginFailed: "Login failed",
  loginBusy: "Signing in…",
  loginSubmit: "Sign in",
  setupNeededPrefix: "No admin account exists yet. Go to",
  setupLink: "First-time setup",
  setupNeededSuffix: ".",
  backToSite: "← Back to site",
  mfaTitle: "Two-Step Verification",
  mfaAccount: "Account",
  mfaDescMain: "has MFA enabled. Enter the 6-digit code from your Authenticator App",
  mfaDescRecovery: " or sign in with a recovery code.",
  mfaDescCode: " (or use the link below to switch to a recovery code).",
  mfaCodeLabel: "6-digit code",
  mfaRecoveryLabel: "Recovery code (format XXXX-XXXXX)",
  mfaVerifyFailed: "Verification failed",
  mfaVerifying: "Verifying…",
  mfaVerifySubmit: "Verify & Sign In",
  mfaUseCode: "← Use 6-digit code instead",
  mfaUseRecovery: "Sign in with a recovery code",
  mfaBackToLogin: "Back to sign in",
  mfaTokenNote: "The verification token is valid for 15 minutes and can only be used once; a recovery code becomes invalid immediately after use.",
};

/* ===== leaderboard section (wave ⑤ 第 3 批 L 组) — ZH constant ===== */
const LEADERBOARD_ZH: AdminDict["leaderboard"] = {
  title: "点击榜单",
  loadingIntro: "正在加载榜单配置…",
  loadingSectionTitle: "榜单配置",
  loadErrIntro: "Web3 App 右侧点击榜单的后台配置。",
  intro: "Web3 App 总览页与类目页右侧榜单：真实点击事件统计（去重、防机器人），无点击数据时前台显示“暂无数据”，不编造排名。点击榜单行跳到对应平台详情页。",
  configTitle: "榜单配置",
  showBoardLabel: "显示榜单",
  limitLabel: "显示数量",
  rangeLabel: "时间范围默认项",
  sortLabel: "排序规则",
  positionLabel: "榜单位置",
  discardBtn: "放弃更改",
  discardMsg: "未保存的榜单配置与干预表单已放弃。",
  resetRangeLabel: "重置范围",
  resetBtn: "重置统计",
  dirtyHint: "榜单配置有未保存的改动（离开页面前会提醒）。",
  emptyTitle: "暂无数据",
  emptyDesc: "当前时间范围没有真实点击事件，榜单为空，不编造排名。",
  slugLabel: "平台 slug（如 binance）",
  actionLabel: "手动干预",
  reasonLabel: "原因（记审计）",
  reasonPlaceholder: "如：合作方要求置顶",
  addBtn: "添加干预",
  overridesDesc: "全部操作记审计日志。",
  removeBtn: "移除",
  emptyOverridesTitle: "暂无手动干预",
  emptyOverridesDesc: "没有对榜单做手动置顶、隐藏或排除。",
  savedMsg: "榜单配置已保存（已记审计）。",
  removedMsg: "手动干预已移除。",
  loadFailed: "加载失败",
  saveConfigBtn: (dirty: boolean) => (dirty ? "保存配置（有改动）" : "保存配置"),
  resetScopeLabel: (scope: string) =>
    scope === "all" ? "全部" : scope === "today" ? "今日" : scope === "week" ? "本周" : "本月",
  confirmReset: (scopeLabel: string) =>
    `确定重置榜单统计（范围：${scopeLabel}）吗？将删除该范围的全部平台点击记录，榜单随即变为空、重新累计；榜单配置与手动干预不受影响。该操作记审计日志。`,
  resetDone: (scopeLabel: string, deleted: number) =>
    `榜单统计已重置（范围：${scopeLabel}，删除 ${deleted} 条点击记录）。`,
  overrideAdded: (slug: string, actionLabel: string) => `已对 ${slug} 设置${actionLabel}。`,
  removeConfirm: (slug: string, actionLabel: string) => `确定移除对 ${slug} 的${actionLabel}吗？`,
  currentBoardTitle: (rangeLabel: string) => `当前榜单（${rangeLabel}，实时读取 /api/leaderboard）`,
  clicksText: (n: number) => `${n} 次点击`,
  countItems: (n: number) => `${n} 条`,
  overridesTitle: (n: number) => `手动置顶 / 隐藏 / 排除（共 ${n} 条）`,
  rangeLabels: { today: "今日", week: "本周", month: "本月" },
  resetScopeLabels: { today: "仅今日", week: "仅本周", month: "仅本月", all: "全部" },
  sortLabels: { clicks: "点击量", growth: "增长率" },
  positionLabels: { right: "右侧边栏", bottom: "下方", hidden: "隐藏" },
  actionLabels: { pin: "置顶", hide: "隐藏", exclude: "排除统计" },
  actionOptionLabels: { pin: "手动置顶", hide: "手动隐藏", exclude: "排除统计" },
  loadingHeaders: ["配置", "值"],
  overrideHeaders: ["平台", "干预", "原因", "操作"],
};

/* ===== leaderboard section (wave ⑤ 第 3 批 L 组) — EN constant ===== */
const LEADERBOARD_EN: AdminDict["leaderboard"] = {
  title: "Leaderboard",
  loadingIntro: "Loading leaderboard settings…",
  loadingSectionTitle: "Leaderboard settings",
  loadErrIntro: "Leaderboard settings for the right side of Web3 App pages.",
  intro: "Leaderboard on the right of Web3 App overview and category pages: real click events only (deduplicated, bot-filtered). With no click data the frontend shows “No data” and never invents rankings. Clicking a row opens the platform detail page.",
  configTitle: "Leaderboard settings",
  showBoardLabel: "Show leaderboard",
  limitLabel: "Display count",
  rangeLabel: "Default time range",
  sortLabel: "Sort rule",
  positionLabel: "Leaderboard position",
  discardBtn: "Discard changes",
  discardMsg: "Unsaved leaderboard settings and override form discarded.",
  resetRangeLabel: "Reset scope",
  resetBtn: "Reset stats",
  dirtyHint: "Leaderboard settings have unsaved changes (you will be warned before leaving).",
  emptyTitle: "No data",
  emptyDesc: "No real click events in this time range; the leaderboard is empty and never invents rankings.",
  slugLabel: "Platform slug (e.g. binance)",
  actionLabel: "Manual override",
  reasonLabel: "Reason (audit-logged)",
  reasonPlaceholder: "e.g. partner requested a pin",
  addBtn: "Add override",
  overridesDesc: "All actions are audit-logged.",
  removeBtn: "Remove",
  emptyOverridesTitle: "No manual overrides",
  emptyOverridesDesc: "No manual pins, hides or exclusions on the leaderboard.",
  savedMsg: "Leaderboard settings saved (audit-logged).",
  removedMsg: "Manual override removed.",
  loadFailed: "Failed to load",
  saveConfigBtn: (dirty: boolean) => (dirty ? "Save settings (unsaved changes)" : "Save settings"),
  resetScopeLabel: (scope: string) =>
    scope === "all" ? "All" : scope === "today" ? "Today" : scope === "week" ? "This week" : "This month",
  confirmReset: (scopeLabel: string) =>
    `Reset leaderboard stats (scope: ${scopeLabel})? This deletes all platform click records in that scope; the leaderboard becomes empty and starts over. Leaderboard settings and manual overrides are unaffected. This action is audit-logged.`,
  resetDone: (scopeLabel: string, deleted: number) =>
    `Leaderboard stats reset (scope: ${scopeLabel}, ${deleted} click records deleted).`,
  overrideAdded: (slug: string, actionLabel: string) => `Override applied to ${slug}: ${actionLabel}.`,
  removeConfirm: (slug: string, actionLabel: string) => `Remove the override on ${slug} (${actionLabel})?`,
  currentBoardTitle: (rangeLabel: string) => `Current leaderboard (${rangeLabel}, live from /api/leaderboard)`,
  clicksText: (n: number) => `${n} clicks`,
  countItems: (n: number) => `${n} items`,
  overridesTitle: (n: number) => `Manual pins / hides / exclusions (${n})`,
  rangeLabels: { today: "Today", week: "This week", month: "This month" },
  resetScopeLabels: { today: "Today only", week: "This week only", month: "This month only", all: "All" },
  sortLabels: { clicks: "Clicks", growth: "Growth" },
  positionLabels: { right: "Right sidebar", bottom: "Bottom", hidden: "Hidden" },
  actionLabels: { pin: "Pinned", hide: "Hidden", exclude: "Excluded from stats" },
  actionOptionLabels: { pin: "Manual pin", hide: "Manual hide", exclude: "Exclude from stats" },
  loadingHeaders: ["Setting", "Value"],
  overrideHeaders: ["Platform", "Override", "Reason", "Actions"],
};

/* ===== leaderboardReview section (wave ⑤ 第 3 批 L 组) — ZH constant ===== */
const LEADERBOARD_REVIEW_ZH: AdminDict["leaderboardReview"] = {
  title: "榜单审核",
  noPermIntro: "点击榜单白名单与内容安全审核（W-6）。",
  pageTitle: "榜单审核 · Leaderboard Review",
  intro: "点击榜单白名单与内容安全审核（W-6）：只有白名单内的分类可进榜单；新上榜 / 改动须送审，未审核通过不展示。榜单卡每卡 4 条要点，优缺点混列（含缺点直写）。",
  migrationTitle: "迁移 053 未应用 · Migration not applied",
  migrationBody:
    "白名单 / 审核表不存在，白名单与审核门控未启用，榜单暂按旧行为展示（全部放行）。 请按部署流程应用 database/migration-053-leaderboard-whitelist-20261130.sql 后再做审核； 迁移应用后、首轮审核通过之前榜单为空，属预期行为（不编造“已通过”记录）。",
  whitelistTitle: "白名单管理 · Whitelist",
  whitelistDesc: "只有白名单内的分类可进点击榜单。初始为空（不预设放行分类）；移出分类后该分类平台即刻下榜，全部操作记审计。",
  whitelistEmptyTitle: "白名单为空",
  whitelistEmptyDesc: "当前没有分类被放行，点击榜单为空（不编榜单）。请在下方加入需要上榜的分类。",
  addCategoryLabel: "加入分类 Add category",
  addWhitelistBtn: "加入白名单",
  removeWhitelistBtn: "移出白名单 Remove",
  submitTitle: "提交送审 · Submit for review",
  submitDesc: "新上榜 / 改动后重新送审：提交即变为“待审核”，已通过的平台重新送审后也先下榜，直到再次通过。每卡 4 条要点，须混列优点与缺点（至少 1 条缺点直写，不只写优点）。",
  slugLabel: "平台 slug（如 binance）",
  highlightConPlaceholder: "如：暂不支持某地区用户（缺点直写）",
  highlightPlaceholder: "要点文字（≤120 字）",
  submitBtn: "提交送审",
  queueDesc: "近 30 天有真实点击的平台 + 已有审核记录的平台，按点击量倒序。驳回须填原因；通过须已有合规的 4 条要点。",
  queueShortTitle: "审核队列 · Review queue",
  queueEmptyTitle: "队列为空",
  queueEmptyDesc: "近 30 天没有真实点击且没有任何审核记录。榜单如实为空，不编造上榜平台。",
  approveBtn: "通过 Approve",
  rejectBtn: "驳回 Reject",
  rejectReasonPlaceholder: "驳回原因（必填）",
  approvedNote: "已通过；改动请重新送审",
  notApprovedNote: "未送审 / 已驳回；请用上方表单送审",
  auditTitle: "审计记录 · Audit trail",
  auditDesc: "本页全部白名单 / 审核改动均写入 audit_logs（最近 20 条 leaderboard.* 操作）。",
  auditEmptyTitle: "暂无审计记录",
  auditEmptyDesc: "还没有任何白名单 / 审核操作；操作后这里会逐条留痕。",
  removeTitle: "移出白名单",
  removeConfirmLabel: "移出白名单",
  loadingAria: "正在加载",
  noPermission: (error: string) => `无权查看本页：${error}。请先用管理员账号登录后台。`,
  whitelistAdded: (category: string) => `分类 ${category} 已加入白名单（已记审计）。`,
  whitelistRemoved: (category: string) => `分类 ${category} 已移出白名单，该分类平台即刻下榜（已记审计）。`,
  reviewSubmitted: (slug: string) => `${slug} 已提交送审（待审核，暂不上榜；已记审计）。`,
  reviewApproved: (slug: string) => `${slug} 审核通过，已可上榜（已记审计）。`,
  reviewRejected: (slug: string) => `${slug} 已驳回，不上榜（已记审计）。`,
  statusLabel: (status: string | null) =>
    status === "approved" ? "已通过" : status === "rejected" ? "已驳回" : status === "pending" ? "待审核" : "未送审",
  highlightLabel: (n: number) => `要点 ${n}`,
  queueTitle: (n: number) => `审核队列 · Review queue（共 ${n} 个平台）`,
  highlightsText: (total: number, pros: number, cons: number) => `${total} 条（优点 ${pros} / 缺点 ${cons}）`,
  removeWhitelistDesc: (category: string) =>
    `确定将分类 ${category} 移出白名单吗？该分类的全部平台即刻下榜，该操作记审计日志。`,
  errors: {
    dbNotConnected: "数据库未接通",
    notLoggedIn: "未登录",
    noModulePermission: "无权操作该模块",
    missingTable: "白名单/审核表不存在：请先应用 migration-053。",
    highlightsMustBeFour: "榜单卡要点须为 4 条（优点与缺点混列）。",
    highlightsCount: (count: number) => `榜单卡要点须正好 4 条，当前为 ${count} 条。`,
    highlightIncomplete: "每条要点须含种类（优点/缺点）与文字。",
    highlightKind: "每条要点须标注优点（pro）或缺点（con）。",
    highlightEmpty: "要点文字不可为空。",
    highlightTooLong: "单条要点不超过 120 字。",
    highlightsMixed: "4 条要点须混列优缺点：至少 1 条优点与至少 1 条缺点（含缺点直写，不只写优点）。",
    slugRequired: "platform_slug 为必填。",
    platformTableMissing: "平台表不存在，无法送审。",
    decisionInvalid: "decision 须为 approved 或 rejected。",
    rejectReasonRequired: "驳回须填写原因（记审计）。",
    needValidHighlights: "通过前须先提交合规的 4 条要点（含至少 1 条缺点），请先重新送审。",
    categoryOutOfRange: (range: string) => `分类不在白名单可选范围：${range}。`,
    readWhitelistFailed: (raw: string) => `读取白名单失败：${raw}`,
    readPlatformFailed: (raw: string) => `读取平台失败：${raw}`,
    readReviewFailed: (raw: string) => `读取审核记录失败：${raw}`,
    categoryNotWhitelisted: (category: string) => `分类 ${category} 不在白名单中，无需移除。`,
    platformNotFound: (slug: string) => `平台不存在：${slug}。`,
    noReviewRecord: (slug: string) => `该平台没有送审记录：${slug}，请先提交送审（含 4 条要点）。`,
  },
  highlightKindLabels: { pro: "优点 Pro", con: "缺点 Con" },
  whitelistHeaders: ["分类 Category", "操作 Actions"],
  queueHeaders: ["平台 Platform", "分类", "近 30 天点击", "审核状态", "要点", "操作 Actions"],
  auditHeaders: ["时间 Time", "操作人 Actor", "动作 Action", "对象 Entity"],
};

/* ===== leaderboardReview section (wave ⑤ 第 3 批 L 组) — EN constant ===== */
const LEADERBOARD_REVIEW_EN: AdminDict["leaderboardReview"] = {
  title: "Leaderboard Review",
  noPermIntro: "Leaderboard whitelist and content safety review (W-6).",
  pageTitle: "Leaderboard Review",
  intro: "Leaderboard whitelist and content safety review (W-6): only whitelisted categories can enter the leaderboard; new listings and changes must be submitted for review and are not shown until approved. Each leaderboard card has 4 highlights, mixing pros and cons (cons written directly).",
  migrationTitle: "Migration 053 not applied",
  migrationBody:
    "The whitelist / review tables do not exist; the whitelist and review gates are not enabled, and the leaderboard still shows the old behavior (everything allowed). Apply database/migration-053-leaderboard-whitelist-20261130.sql per the deploy process before reviewing; after the migration is applied, the leaderboard is empty until the first review round passes — expected behavior (no invented “approved” records).",
  whitelistTitle: "Whitelist Management",
  whitelistDesc: "Only whitelisted categories can enter the leaderboard. It starts empty (no pre-approved categories); removing a category takes its platforms off the leaderboard immediately. All actions are audit-logged.",
  whitelistEmptyTitle: "Whitelist is empty",
  whitelistEmptyDesc: "No category is currently allowed; the leaderboard is empty (no invented entries). Add a category below to allow it on the leaderboard.",
  addCategoryLabel: "Add category",
  addWhitelistBtn: "Add to whitelist",
  removeWhitelistBtn: "Remove from whitelist",
  submitTitle: "Submit for Review",
  submitDesc: "Submit a new listing or re-submit after a change: submission sets status to “Pending review”; even approved platforms come off the leaderboard after re-submission until approved again. Each card has 4 highlights, mixing pros and cons (at least 1 con written directly, not only pros).",
  slugLabel: "Platform slug (e.g. binance)",
  highlightConPlaceholder: "e.g. not available to users in some regions (write the con directly)",
  highlightPlaceholder: "Highlight text (≤ 120 chars)",
  submitBtn: "Submit for review",
  queueDesc: "Platforms with real clicks in the last 30 days plus platforms with review records, sorted by clicks descending. Rejection requires a reason; approval requires 4 compliant highlights.",
  queueShortTitle: "Review queue",
  queueEmptyTitle: "Queue is empty",
  queueEmptyDesc: "No real clicks in the last 30 days and no review records. The leaderboard is honestly empty; no platforms are invented.",
  approveBtn: "Approve",
  rejectBtn: "Reject",
  rejectReasonPlaceholder: "Rejection reason (required)",
  approvedNote: "Approved; re-submit after changes",
  notApprovedNote: "Not submitted / rejected; submit with the form above",
  auditTitle: "Audit Trail",
  auditDesc: "All whitelist / review changes on this page are written to audit_logs (latest 20 leaderboard.* actions).",
  auditEmptyTitle: "No audit records yet",
  auditEmptyDesc: "No whitelist / review actions yet; actions will appear here one by one.",
  removeTitle: "Remove from whitelist",
  removeConfirmLabel: "Remove from whitelist",
  loadingAria: "Loading",
  noPermission: (error: string) =>
    `You do not have permission to view this page: ${error}. Sign in with an admin account first.`,
  whitelistAdded: (category: string) => `Category ${category} added to the whitelist (audit-logged).`,
  whitelistRemoved: (category: string) =>
    `Category ${category} removed from the whitelist; its platforms are off the leaderboard immediately (audit-logged).`,
  reviewSubmitted: (slug: string) => `${slug} submitted for review (pending; not listed yet; audit-logged).`,
  reviewApproved: (slug: string) => `${slug} approved and can now be listed (audit-logged).`,
  reviewRejected: (slug: string) => `${slug} rejected and will not be listed (audit-logged).`,
  statusLabel: (status: string | null) =>
    status === "approved" ? "Approved" : status === "rejected" ? "Rejected" : status === "pending" ? "Pending review" : "Not submitted",
  highlightLabel: (n: number) => `Highlight ${n}`,
  queueTitle: (n: number) => `Review queue (${n} platforms)`,
  highlightsText: (total: number, pros: number, cons: number) => `${total} (pros ${pros} / cons ${cons})`,
  removeWhitelistDesc: (category: string) =>
    `Remove category ${category} from the whitelist? All its platforms come off the leaderboard immediately. This action is audit-logged.`,
  errors: {
    dbNotConnected: "Database is not connected",
    notLoggedIn: "Not signed in",
    noModulePermission: "No permission for this module",
    missingTable: "Whitelist / review tables do not exist: apply migration-053 first.",
    highlightsMustBeFour: "Card highlights must be 4 items (mixing pros and cons).",
    highlightsCount: (count: number) => `Card highlights must be exactly 4 items; got ${count}.`,
    highlightIncomplete: "Each highlight needs a kind (pro / con) and text.",
    highlightKind: "Each highlight must be marked pro or con.",
    highlightEmpty: "Highlight text cannot be empty.",
    highlightTooLong: "Each highlight is at most 120 characters.",
    highlightsMixed:
      "The 4 highlights must mix pros and cons: at least 1 pro and at least 1 con (cons written directly, not only pros).",
    slugRequired: "platform_slug is required.",
    platformTableMissing: "Platform table does not exist; cannot submit for review.",
    decisionInvalid: "decision must be approved or rejected.",
    rejectReasonRequired: "A rejection reason is required (audit-logged).",
    needValidHighlights:
      "Before approving, submit 4 compliant highlights (including at least 1 con) first, then re-submit.",
    categoryOutOfRange: (range: string) => `Category is not in the whitelist range: ${range}.`,
    readWhitelistFailed: (raw: string) => `Failed to read the whitelist: ${raw}`,
    readPlatformFailed: (raw: string) => `Failed to read the platform: ${raw}`,
    readReviewFailed: (raw: string) => `Failed to read the review record: ${raw}`,
    categoryNotWhitelisted: (category: string) => `Category ${category} is not in the whitelist; nothing to remove.`,
    platformNotFound: (slug: string) => `Platform not found: ${slug}.`,
    noReviewRecord: (slug: string) =>
      `No review record for this platform: ${slug}. Submit it for review first (with 4 highlights).`,
  },
  highlightKindLabels: { pro: "Pro", con: "Con" },
  whitelistHeaders: ["Category", "Actions"],
  queueHeaders: ["Platform", "Category", "Clicks (last 30 days)", "Review status", "Highlights", "Actions"],
  auditHeaders: ["Time", "Actor", "Action", "Entity"],
};

/* ===== audit section (wave ⑤ 第 3 批 N 组) — ZH constant ===== */
const AUDIT_ZH: AdminDict["audit"] = {
  title: "权限日志",
  intro: "查看角色权限与敏感操作审计日志。审计日志只记录真实发生的管理操作，不伪造记录；不可由普通管理员删除。",
  matrixTitle: "角色权限矩阵",
  matrixSourceDb: "数据库（迁移 068）",
  matrixSourceCode: "代码默认值",
  editRoles: "去编辑角色权限 →",
  colRole: "角色",
  colScope: "权限范围",
  searchLabel: "搜索（动作/操作人/对象）",
  entityLabel: "对象类型",
  allEntities: "全部",
  logsTitlePlain: "审计日志",
  colTime: "时间",
  colActor: "操作人",
  colAction: "动作",
  colEntity: "对象",
  colDetail: "详情",
  viewBeforeAfter: "查看前后值",
  beforePrefix: "前：",
  afterPrefix: "后：",
  emptyTitle: "暂无审计日志记录",
  emptyDesc: "当前筛选下没有审计日志记录。",
  loadFailed: "加载失败",
  readWrite: "读/写",
  readOnly: "只读",
  noPermission: "无权限",
  listSeparator: "、",
  entityLabels: {
    platforms: "平台",
    platform_categories: "平台分类",
    platform_reviews: "平台评价",
    platform_review_replies: "评价官方回复",
    platform_review_reports: "评价举报",
    platform_rating_adjustments: "评分手动调整",
    fun_sites: "趣站",
    fun_site_reports: "趣站举报",
    articles: "文章",
    ad_slots: "广告位",
    ad_creatives: "素材",
    ad_campaigns: "广告活动",
    popup_ad: "弹窗广告",
    communities: "社区",
    community_post: "社区帖子",
    community_report: "社区举报",
    community_settings: "社区设置",
    user_ban: "用户封禁",
    ip_ban: "IP 封禁",
    user_points: "积分调整",
    user_levels: "等级调整",
    level_config: "等级配置",
    points_config: "积分规则",
    site_texts: "全站文案",
    nav_items: "导航",
    page_layouts: "排布",
    leaderboard_config: "榜单配置",
    leaderboard_overrides: "榜单干预",
    platform_clicks: "榜单点击",
    affiliate_events: "Affiliate 事件",
    translation_job: "翻译任务",
    browser_chains: "链配置",
    admin_users: "管理员",
    users: "前台用户",
    system_settings: "系统设置",
  },
  moduleLabels: {
    dashboard: "总览",
    platforms: "平台管理",
    fun_sites: "趣站",
    communities: "社区生态",
    articles: "文章 CMS",
    translations: "翻译",
    ads: "广告系统",
    affiliate: "Affiliate",
    seo: "SEO 情报",
    chains: "区块链 API",
    settings: "系统设置",
    audit: "audit",
  },
  matrixDesc: (source: string) =>
    `与服务端鉴权（lib/auth.ts）同一份数据；数据来源：${source}。在“角色权限”页编辑，保存后立即生效。`,
  logsTitle: (total: number) => `审计日志（共 ${total} 条）`,
  matrixRowPart: (label: string, access: string) => `${label}（${access}）`,
  roleCell: (label: string, key: string) => `${label}（${key}）`,
};

/* ===== audit section (wave ⑤ 第 3 批 N 组) — EN constant ===== */
const AUDIT_EN: AdminDict["audit"] = {
  title: "Audit Log",
  intro: "View role permissions and audit logs of sensitive admin actions. The audit log records only admin actions that actually happened — nothing is fabricated; ordinary admins cannot delete it.",
  matrixTitle: "Role Permission Matrix",
  matrixSourceDb: "Database (migration 068)",
  matrixSourceCode: "Code defaults",
  editRoles: "Edit role permissions →",
  colRole: "Role",
  colScope: "Permission Scope",
  searchLabel: "Search (action / actor / object)",
  entityLabel: "Object Type",
  allEntities: "All",
  logsTitlePlain: "Audit Log",
  colTime: "Time",
  colActor: "Actor",
  colAction: "Action",
  colEntity: "Object",
  colDetail: "Details",
  viewBeforeAfter: "View before / after",
  beforePrefix: "Before: ",
  afterPrefix: "After: ",
  emptyTitle: "No audit log records",
  emptyDesc: "No audit log records match the current filters.",
  loadFailed: "Failed to load",
  readWrite: "Read/Write",
  readOnly: "Read-only",
  noPermission: "No permissions",
  listSeparator: ", ",
  entityLabels: {
    platforms: "Platforms",
    platform_categories: "Platform Categories",
    platform_reviews: "Platform Reviews",
    platform_review_replies: "Review Replies",
    platform_review_reports: "Review Reports",
    platform_rating_adjustments: "Rating Adjustments",
    fun_sites: "Fun Sites",
    fun_site_reports: "Fun Site Reports",
    articles: "Articles",
    ad_slots: "Ad Slots",
    ad_creatives: "Ad Creatives",
    ad_campaigns: "Ad Campaigns",
    popup_ad: "Popup Ads",
    communities: "Communities",
    community_post: "Community Posts",
    community_report: "Community Reports",
    community_settings: "Community Settings",
    user_ban: "User Bans",
    ip_ban: "IP Bans",
    user_points: "Points Adjustments",
    user_levels: "Level Adjustments",
    level_config: "Level Config",
    points_config: "Points Rules",
    site_texts: "Site Texts",
    nav_items: "Navigation",
    page_layouts: "Page Layouts",
    leaderboard_config: "Leaderboard Config",
    leaderboard_overrides: "Leaderboard Overrides",
    platform_clicks: "Leaderboard Clicks",
    affiliate_events: "Affiliate Events",
    translation_job: "Translation Jobs",
    browser_chains: "Chain Config",
    admin_users: "Admins",
    users: "Site Users",
    system_settings: "System Settings",
  },
  moduleLabels: {
    dashboard: "Dashboard",
    platforms: "Platforms",
    fun_sites: "Fun Sites",
    communities: "Community",
    articles: "Articles",
    translations: "Translations",
    ads: "Ads",
    affiliate: "Affiliate",
    seo: "SEO",
    chains: "Chains",
    settings: "Settings",
    audit: "Audit Log",
  },
  matrixDesc: (source: string) =>
    `Same data as the server-side auth (lib/auth.ts); source: ${source}. Edit it on the “Role Permissions” page — changes take effect immediately.`,
  logsTitle: (total: number) => `Audit Log (${total} total)`,
  matrixRowPart: (label: string, access: string) => `${label} (${access})`,
  roleCell: (label: string, key: string) => `${label} (${key})`,
};

/* ===== chains section (wave ⑤ 第 3 批 O 组) — ZH constant ===== */
const CHAINS_ZH: AdminDict["chains"] = {
  title: "区块链 API",
  intro: "管理多链数据源、状态与调用日志。已扩展到 21 条链；未接通的链状态为停用且不在前台选择器里显示。API Key 只放服务端环境变量，此处只填 Secret 引用名（如 ETHERSCAN_API_KEY），不得填密钥值；只做用户主动查询。",
  loadFailed: "加载失败",
  dirtyNotice: "有未保存的链配置改动（离开页面前会提醒）。",
  discardBtn: "放弃更改",
  discardedMsg: "未保存的改动已放弃。",
  sectionTitle: "多链数据源 / 状态 / 近 7 天查询",
  sectionTitleWithCount: (total: number) => `多链数据源 / 状态 / 近 7 天查询（共 ${total} 条）`,
  sectionDesc: "健康列（错误率/平均延迟/最近成功）来自 browser_query_logs 真实查询记录；无查询的链显示“暂无数据”，不编造。",
  sectionDescLoaded: "健康列（错误率/平均延迟/最近成功）来自 browser_query_logs 真实查询记录；无查询的链显示“暂无数据”，不编造。数据源与限速可在本页按行改（迁移 067），留空 = 用代码默认（CHAIN_METAS.source / RATE_LIMIT_PER_MIN），保存后下次查询即生效（配置缓存 60 秒）。",
  logsTitle: "最近查询日志（20 条）",
  mainHeaders: ["链", "名称", "状态", "超时(ms)", "缓存(s)", "近7天查询", "错误率", "平均延迟", "最近成功", "数据源/限速", "密钥引用名", "RPC 地址", "操作"],
  logHeaders: ["时间", "链", "查询类型", "状态", "耗时(ms)", "来源"],
  addBtn: "+ 新增链配置",
  allConfigured: "21 条链均已在 D1 配置。",
  unconfiguredMsg: (count: number, list: string) => `尚有 ${count} 条链未在 D1 配置：${list}。`,
  addChainLabel: "链（仅未配置）",
  selectChainPlaceholder: "请选择链",
  chainNameLabel: "链名称",
  chainNamePlaceholder: "如 Ethereum",
  statusLabel: "状态",
  statusLabels: { active: "正常", degraded: "降级", disabled: "停用" },
  timeoutLabel: "超时（ms）",
  cacheLabel: "缓存（秒）",
  apiKeyLabel: "密钥引用名",
  apiKeyPlaceholder: "如 ETHERSCAN_API_KEY",
  apiKeyHint: "只填服务端 Secret 的引用名，绝不填密钥值",
  apiKeyTitle: "只填服务端 Secret 的引用名（大写字母/数字/下划线），绝不填密钥值",
  dataSourceLabel: "数据源（留空用代码默认）",
  dataSourcePlaceholder: "如 Blockstream",
  dataSourceHint: "人类可读短名，最长 120 字符",
  rateLimitLabel: "限速（次/分钟，留空用代码默认）",
  rateLimitPlaceholder: "如 60",
  rateLimitPlaceholderRow: "60",
  rateLimitHint: "填 1–1000 的整数",
  rpcLabel: "RPC 地址（每行一个，至少一个 http(s) 地址）",
  createBtn: "新增链配置",
  cancelBtn: "取消",
  disableConfirm: (chain: string) => `确定停用 ${chain} 链吗？停用后前台浏览器不再提供该链查询（已查数据不受影响）。`,
  savedMsg: (chain: string) => `${chain} 配置已保存。`,
  createdMsg: (chain: string) => `${chain} 链配置已新增。`,
  selectChainError: "请选择要新增的链（仅列出尚未在 D1 配置的链）。",
  fillNameError: "请填写链名称。",
  notConfiguredNote: "未在 D1 配置（用默认）",
  noData: "暂无数据",
  errorsText: (rate: string, errors: number) => `${rate}%（${errors} 次错）`,
  dataSourcePlaceholderRow: "数据源",
  dataSourceTitle: "数据源人类可读名；留空 = 用代码默认",
  rateLimitWord: "限速",
  rateLimitUnit: "/分钟",
  rateLimitTitle: "限速（次/分钟，1–1000）；留空 = 用代码默认",
  bothDefault: "两项均为代码默认",
  dataSourceConfigured: "数据源已配",
  dataSourceDefault: "数据源默认",
  rateLimitConfigured: "限速已配",
  rateLimitDefault: "限速默认",
  tokenRestricted: "代币：受限",
  saveBtn: "保存",
  saveDirtySuffix: "（有改动）",
  emptyLogsTitle: "暂无查询日志",
  emptyLogsDesc: "最近没有链查询记录。",
  footnote: "真实链上数据必须标注数据来源 / 更新时间，不可用模拟数据冒充真实结果。密钥见 .env.example，由用户提供真实 Key 后填入服务端环境变量。",
};

/* ===== chains section (wave ⑤ 第 3 批 O 组) — EN constant ===== */
const CHAINS_EN: AdminDict["chains"] = {
  title: "Blockchain API",
  intro: "Manage multi-chain data sources, status, and call logs. Expanded to 21 chains; chains that are not connected are disabled and hidden from the front-end selector. API keys live only in server-side environment variables — enter only the secret reference name here (e.g. ETHERSCAN_API_KEY), never the key value; only used for user-initiated queries.",
  loadFailed: "Failed to load",
  dirtyNotice: "You have unsaved chain configuration changes (you will be warned before leaving the page).",
  discardBtn: "Discard changes",
  discardedMsg: "Unsaved changes discarded.",
  sectionTitle: "Multi-chain sources / status / last 7 days queries",
  sectionTitleWithCount: (total: number) => `Multi-chain sources / status / last 7 days queries (${total} total)`,
  sectionDesc: "Health columns (error rate / average latency / last success) come from real query records in browser_query_logs; chains with no queries show “No data”, never fabricated.",
  sectionDescLoaded: "Health columns (error rate / average latency / last success) come from real query records in browser_query_logs; chains with no queries show “No data”, never fabricated. Data source and rate limit can be edited per row on this page (migration 067); blank = code default (CHAIN_METAS.source / RATE_LIMIT_PER_MIN), effective on the next query after saving (config cache 60s).",
  logsTitle: "Recent query logs (20)",
  mainHeaders: ["Chain", "Name", "Status", "Timeout (ms)", "Cache (s)", "Queries (7d)", "Error rate", "Avg latency", "Last success", "Source / rate limit", "Key reference name", "RPC URLs", "Actions"],
  logHeaders: ["Time", "Chain", "Query type", "Status", "Latency (ms)", "Source"],
  addBtn: "+ Add chain config",
  allConfigured: "All 21 chains are configured in D1.",
  unconfiguredMsg: (count: number, list: string) => `${count} chain(s) not yet configured in D1: ${list}.`,
  addChainLabel: "Chain (unconfigured only)",
  selectChainPlaceholder: "Select a chain",
  chainNameLabel: "Chain name",
  chainNamePlaceholder: "e.g. Ethereum",
  statusLabel: "Status",
  statusLabels: { active: "Active", degraded: "Degraded", disabled: "Disabled" },
  timeoutLabel: "Timeout (ms)",
  cacheLabel: "Cache (seconds)",
  apiKeyLabel: "Key reference name",
  apiKeyPlaceholder: "e.g. ETHERSCAN_API_KEY",
  apiKeyHint: "Enter only the server-side secret reference name, never the key value",
  apiKeyTitle: "Enter only the server-side secret reference name (uppercase letters / digits / underscores), never the key value",
  dataSourceLabel: "Data source (blank = code default)",
  dataSourcePlaceholder: "e.g. Blockstream",
  dataSourceHint: "Human-readable short name, max 120 characters",
  rateLimitLabel: "Rate limit (per min, blank = code default)",
  rateLimitPlaceholder: "e.g. 60",
  rateLimitPlaceholderRow: "60",
  rateLimitHint: "Enter an integer from 1–1000",
  rpcLabel: "RPC URLs (one per line, at least one http(s) address)",
  createBtn: "Add chain config",
  cancelBtn: "Cancel",
  disableConfirm: (chain: string) =>
    `Disable the ${chain} chain? The front-end browser will no longer offer queries for this chain (already fetched data is unaffected).`,
  savedMsg: (chain: string) => `${chain} config saved.`,
  createdMsg: (chain: string) => `${chain} chain config added.`,
  selectChainError: "Select a chain to add (only chains not yet configured in D1 are listed).",
  fillNameError: "Enter the chain name.",
  notConfiguredNote: "Not configured in D1 (using defaults)",
  noData: "No data",
  errorsText: (rate: string, errors: number) => `${rate}% (${errors} errors)`,
  dataSourcePlaceholderRow: "Data source",
  dataSourceTitle: "Human-readable data source name; blank = code default",
  rateLimitWord: "Rate limit",
  rateLimitUnit: "/min",
  rateLimitTitle: "Rate limit (per minute, 1–1000); blank = code default",
  bothDefault: "Both are code defaults",
  dataSourceConfigured: "Source configured",
  dataSourceDefault: "Source default",
  rateLimitConfigured: "Rate limit configured",
  rateLimitDefault: "Rate limit default",
  tokenRestricted: "Tokens: limited",
  saveBtn: "Save",
  saveDirtySuffix: " (with changes)",
  emptyLogsTitle: "No query logs",
  emptyLogsDesc: "No chain queries recently.",
  footnote: "Real on-chain data must cite its data source and update time — never present simulated data as real results. See .env.example for keys; the user provides the real key, which goes into server-side environment variables.",
};

/* ===== traffic section (wave ⑤ 第 3 批 K 组) — ZH constant ===== */
const TRAFFIC_ZH: AdminDict["traffic"] = {
  title: "流量统计",
  intro: "页面浏览（PV）、访客（UV）与会话数：全部来自真实上报事件，无数据即为 0，不编造。",
  introLoading: "页面浏览（PV）、访客（UV）与会话数：全部来自真实上报事件，无数据即为 0。",
  loadFailed: "流量统计加载失败",
  exportCsv: "导出 CSV",
  fromLabel: "从",
  toLabel: "到",
  queryBtn: "查询",
  trendTitle: "按日趋势（PV）",
  chartTypeAria: "图表类型",
  chartBars: "柱状图",
  chartLine: "折线图",
  dailyDetailTitle: "按日明细",
  dailyDetailDesc: "日期、PV、UV、会话数（UV / 会话数按日去重；区间汇总见上方 KPI）",
  topPagesTitle: "热门页面 Top 榜",
  topPagesDesc: "按 PV 排序，前 20 名",
  eventsTitle: "互动事件",
  eventsDesc: "搜索、筛选、优惠展开、外链点击（P2-4，traffic_events event_type 区分；同一会话同一事件明细一天只计一次）",
  noEventsTitle: "暂无互动事件",
  noEventsDesc: "当前日期范围内没有搜索、筛选、优惠展开或外链点击记录。",
  noData: "暂无数据",
  noDataRange: "当前日期范围内没有记录。",
  noDataViews: "当前日期范围内没有浏览记录。",
  sourceTitle: "来源榜",
  sourceDesc: "referrer host 分布；直接访问（无来源）记为“直接访问”",
  deviceTitle: "设备分布",
  deviceDesc: "UA 解析：桌面 / 手机 / 平板",
  browserTitle: "浏览器分布",
  browserDesc: "UA 解析：Chrome / Safari / Firefox / Edge / 其他",
  countryTitle: "国家分布",
  countryDesc: "cf-ipcountry（大写 2 字母国家码）",
  localeTitle: "语言分布",
  localeDesc: "path 第一段语言（10 语言之一；非语言路径记为“未识别”）",
  directVisit: "直接访问",
  unknown: "未知",
  unrecognized: "未识别",
  methodTitle: "口径说明",
  exportNote: "导出 CSV：按日汇总（date,pv,uv,sessions）+ Top 页面（path,pv,uv），UTF-8 编码，范围与当前筛选一致。",
  methodItems: [
    "PV：同一会话同一页一天只计一次（session + 日期 + path 去重）。",
    "UV：按日加盐的访客哈希去重（SHA-256(ip + UA + 日期)，跨日不可追踪）。",
    "会话数：去重 session_id；session 存于浏览器 sessionStorage，关标签页即丢。",
    "互动事件：搜索、筛选、优惠展开、外链点击按 session + 日期 + 事件明细去重（一天只计一次），不计入 PV。",
    "外链点击只记目标域名，不记路径与查询参数；搜索词截断 100 字符；不存密码、Token、完整 Affiliate 链接参数。",
    "DNT=1 的请求与机器人 UA 不入库；后台 /admin/* 路由不计入统计。",
    "不存原始 IP / UA，不写 Cookie，不做指纹。",
  ],
  rangeLabels: { "7d": "近 7 天", "30d": "近 30 天", "90d": "近 90 天", custom: "自定义" },
  deviceLabels: { desktop: "桌面", mobile: "手机", tablet: "平板" },
  eventTypeLabels: { search: "搜索", filter: "筛选", reward_expand: "优惠展开", outbound_click: "外链点击" },
  kpiLabels: { todayPv: "今日 PV", todayUv: "今日 UV", rangePv: "区间 PV", rangeUv: "区间 UV", rangeSessions: "区间会话数" },
  kpiSources: {
    todayPv: "traffic_events · 今日（UTC 日期）",
    todayUv: "traffic_events · 今日去重视访客",
    rangeUv: "区间内去重视访客（跨日不重复计）",
    rangeSessions: "区间内去重 session_id",
  },
  eventSources: {
    search: "搜索提交（查询词 + 结果数）",
    filter: "分类 / 筛选条件变更",
    reward_expand: "优惠展开（平台 slug + 奖励标识）",
    outbound_click: "外链点击（只记目标域名）",
  },
  seriesLabels: { pv: "PV", uv: "UV", sessions: "会话数" },
  tableHeadersDaily: ["日期", "PV", "UV", "会话数"],
  tableHeadersTop: ["页面", "PV", "UV"],
  tableHeadersEvents: ["时间（UTC）", "类型", "页面", "明细"],
  rangePvSource: (from: string, to: string) => `traffic_events · ${from} 至 ${to}`,
  pageHeadSource: (from: string, to: string) => `D1 traffic_events · ${from} 至 ${to} · /api/admin/traffic`,
  trendSource: (from: string, to: string) => `来源：traffic_events 按日聚合 · ${from} 至 ${to} · 无数据的天补 0`,
  eventKpiLabel: (label: string) => `${label}事件`,
  trendSummary: (total: number, peak: number) => `合计 ${total} PV · 峰值 ${peak}`,
};

/* ===== traffic section (wave ⑤ 第 3 批 K 组) — EN constant ===== */
const TRAFFIC_EN: AdminDict["traffic"] = {
  title: "Traffic",
  intro: "Page views (PV), visitors (UV) and sessions: all from real reported events, 0 when there is no data — never fabricated.",
  introLoading: "Page views (PV), visitors (UV) and sessions: all from real reported events, 0 when there is no data.",
  loadFailed: "Failed to load traffic stats",
  exportCsv: "Export CSV",
  fromLabel: "From",
  toLabel: "To",
  queryBtn: "Search",
  trendTitle: "Daily trend (PV)",
  chartTypeAria: "Chart type",
  chartBars: "Bar chart",
  chartLine: "Line chart",
  dailyDetailTitle: "Daily breakdown",
  dailyDetailDesc: "Date, PV, UV, sessions (UV / sessions deduplicated per day; range totals in the KPIs above)",
  topPagesTitle: "Top pages",
  topPagesDesc: "Sorted by PV, top 20",
  eventsTitle: "Interaction events",
  eventsDesc: "Search, filter, reward expand, outbound clicks (P2-4, distinguished by traffic_events event_type; the same event detail in one session counts once per day)",
  noEventsTitle: "No interaction events yet",
  noEventsDesc: "No search, filter, reward-expand or outbound-click records in the current date range.",
  noData: "No data yet",
  noDataRange: "No records in the current date range.",
  noDataViews: "No page-view records in the current date range.",
  sourceTitle: "Sources",
  sourceDesc: "referrer host distribution; direct visits (no referrer) are counted as “Direct visit”",
  deviceTitle: "Devices",
  deviceDesc: "Parsed from UA: Desktop / Mobile / Tablet",
  browserTitle: "Browsers",
  browserDesc: "Parsed from UA: Chrome / Safari / Firefox / Edge / Other",
  countryTitle: "Countries",
  countryDesc: "cf-ipcountry (uppercase 2-letter country code)",
  localeTitle: "Languages",
  localeDesc: "First path segment (one of the 10 languages; non-language paths are counted as “Unrecognized”)",
  directVisit: "Direct visit",
  unknown: "Unknown",
  unrecognized: "Unrecognized",
  methodTitle: "Methodology",
  exportNote: "CSV export: daily summary (date,pv,uv,sessions) + top pages (path,pv,uv), UTF-8, same range as the current filter.",
  methodItems: [
    "PV: the same page in one session counts once per day (deduplicated by session + date + path).",
    "UV: per-day salted visitor-hash deduplication (SHA-256(ip + UA + date), not trackable across days).",
    "Sessions: deduplicated session_id; the session lives in the browser sessionStorage and is lost when the tab closes.",
    "Interaction events: search, filter, reward expand and outbound clicks are deduplicated by session + date + event detail (once per day) and do not count toward PV.",
    "Outbound clicks record only the target domain, not the path or query parameters; search terms are truncated to 100 characters; no passwords, tokens, or full affiliate link parameters are stored.",
    "Requests with DNT=1 and bot UAs are not stored; /admin/* routes are excluded from stats.",
    "No raw IP / UA is stored, no cookies are written, no fingerprinting.",
  ],
  rangeLabels: { "7d": "Last 7 days", "30d": "Last 30 days", "90d": "Last 90 days", custom: "Custom" },
  deviceLabels: { desktop: "Desktop", mobile: "Mobile", tablet: "Tablet" },
  eventTypeLabels: { search: "Search", filter: "Filter", reward_expand: "Reward expand", outbound_click: "Outbound click" },
  kpiLabels: { todayPv: "Today's PV", todayUv: "Today's UV", rangePv: "PV in range", rangeUv: "UV in range", rangeSessions: "Sessions in range" },
  kpiSources: {
    todayPv: "traffic_events · today (UTC date)",
    todayUv: "traffic_events · unique visitors today",
    rangeUv: "Unique visitors in range (not double-counted across days)",
    rangeSessions: "Deduplicated session_id in range",
  },
  eventSources: {
    search: "Search submits (query + result count)",
    filter: "Category / filter changes",
    reward_expand: "Reward expand (platform slug + reward id)",
    outbound_click: "Outbound clicks (target domain only)",
  },
  seriesLabels: { pv: "PV", uv: "UV", sessions: "Sessions" },
  tableHeadersDaily: ["Date", "PV", "UV", "Sessions"],
  tableHeadersTop: ["Page", "PV", "UV"],
  tableHeadersEvents: ["Time (UTC)", "Type", "Page", "Details"],
  rangePvSource: (from: string, to: string) => `traffic_events · ${from} to ${to}`,
  pageHeadSource: (from: string, to: string) => `D1 traffic_events · ${from} to ${to} · /api/admin/traffic`,
  trendSource: (from: string, to: string) => `Source: daily aggregation of traffic_events · ${from} to ${to} · days without data are filled with 0`,
  eventKpiLabel: (label: string) => `${label} events`,
  trendSummary: (total: number, peak: number) => `Total ${total} PV · peak ${peak}`,
};

/* ===== imageUploader section (ImageUploader 小 lane) — ZH constant ===== */
const IMAGE_UPLOADER_ZH: AdminDict["imageUploader"] = {
  uploadLocal: "本地上传",
  uploading: "正在上传…",
  uploadFailed: "上传失败",
  uploadRetry: "重试",
  uploadTooLarge: "文件超过大小上限",
  uploadInvalidType: "仅支持 JPEG/PNG/WebP/GIF 图片",
  uploadRemove: "移除图片",
  uploadLimit: "最多 {max} 张",
  imageLoadFailed: "无法加载",
};

/* ===== imageUploader section (ImageUploader 小 lane) — EN constant ===== */
const IMAGE_UPLOADER_EN: AdminDict["imageUploader"] = {
  uploadLocal: "Upload from device",
  uploading: "Uploading…",
  uploadFailed: "Upload failed",
  uploadRetry: "Retry",
  uploadTooLarge: "File exceeds the size limit",
  uploadInvalidType: "Only JPEG/PNG/WebP/GIF images are supported",
  uploadRemove: "Remove image",
  uploadLimit: "Up to {max} images",
  imageLoadFailed: "Failed to load",
};
const GLOBE_ZH: AdminDict["globe"] = {
  title: "地球仪",
  intro: "轨道层、成员、国家档案与流星配置。T1+T2+T3 成员总数硬上限 33 家，黑名单 coinex、bk8、gmgn、sportsbet 永远不可入轨；保存后下一请求即在前台生效。",
  loadFailed: "加载失败",
  savedMsg: "已保存。",
  saveFailed: "保存失败",
  capNote: (total: number) => `T1+T2+T3 成员共 ${total} / 33 家`,
  layersTitle: "轨道层",
  membersTitle: "轨道成员",
  countriesTitle: "国家档案",
  meteorTitle: "流星配置",
  layerHeaders: ["轨道", "标识", "名称", "半径", "倾角 X/Z", "速度", "颜色", "透明度", "管径", "排序", "启用", "操作"],
  memberHeaders: ["轨道", "平台 slug", "排序", "操作"],
  countryHeaders: ["国家", "中文名", "线下场馆", "线上监管", "操作"],
  addMemberBtn: "+ 加入轨道",
  addLayerBtn: "+ 新增轨道层",
  addCountryBtn: "+ 新增国家档案",
  saveBtn: "保存",
  deleteBtn: "删除",
  deleteConfirm: (label: string) => `确定删除 ${label} 吗？`,
  layerIdLabel: "轨道 ID",
  layerSlugLabel: "标识",
  layerLabelLabel: "名称",
  radiusLabel: "半径",
  tiltLabel: "倾角 X / Z",
  speedLabel: "速度",
  colorLabel: "颜色",
  opacityLabel: "透明度",
  tubeLabel: "管径",
  sortLabel: "排序",
  activeLabel: "启用",
  memberSlugLabel: "平台 slug",
  memberSlugPlaceholder: "如 stake",
  countryIsoLabel: "国家代码",
  countryNameZhLabel: "中文名",
  offlineLabel: "线下场馆（每行一条）",
  offlineHint: "每行一条场馆名，保存为 JSON 数组。",
  onlineLabel: "线上监管文字",
  casinoCadenceLabel: "赌场组间隔（秒，10–300）",
  asianCadenceLabel: "亚洲组间隔（秒，30–600）",
  asianSlugLabel: "亚洲文章 slug",
  meteorHint: "赌场组默认 30 秒一颗、亚洲组默认 90 秒一颗；亚洲组二点跳站内文章，不计平台点击榜。",
  noMembers: "暂无成员。",
  noCountries: "暂无国家档案。",
};

const GLOBE_EN: AdminDict["globe"] = {
  title: "Globe",
  intro: "Orbit layers, members, country profiles and meteor config. T1+T2+T3 members are capped at 33; blacklist coinex, bk8, gmgn, sportsbet can never join an orbit. Changes apply on the next front-end request after saving.",
  loadFailed: "Failed to load",
  savedMsg: "Saved.",
  saveFailed: "Save failed",
  capNote: (total: number) => `T1+T2+T3 members: ${total} / 33`,
  layersTitle: "Orbit layers",
  membersTitle: "Orbit members",
  countriesTitle: "Country profiles",
  meteorTitle: "Meteor config",
  layerHeaders: ["Layer", "Slug", "Label", "Radius", "Tilt X/Z", "Speed", "Color", "Opacity", "Tube", "Sort", "Active", "Actions"],
  memberHeaders: ["Layer", "Platform slug", "Sort", "Actions"],
  countryHeaders: ["Country", "Chinese name", "Offline venues", "Online regulation", "Actions"],
  addMemberBtn: "+ Add to orbit",
  addLayerBtn: "+ Add orbit layer",
  addCountryBtn: "+ Add country profile",
  saveBtn: "Save",
  deleteBtn: "Delete",
  deleteConfirm: (label: string) => `Delete ${label}?`,
  layerIdLabel: "Layer ID",
  layerSlugLabel: "Slug",
  layerLabelLabel: "Label",
  radiusLabel: "Radius",
  tiltLabel: "Tilt X / Z",
  speedLabel: "Speed",
  colorLabel: "Color",
  opacityLabel: "Opacity",
  tubeLabel: "Tube",
  sortLabel: "Sort",
  activeLabel: "Active",
  memberSlugLabel: "Platform slug",
  memberSlugPlaceholder: "e.g. stake",
  countryIsoLabel: "Country code",
  countryNameZhLabel: "Chinese name",
  offlineLabel: "Offline venues (one per line)",
  offlineHint: "One venue per line; saved as a JSON array.",
  onlineLabel: "Online regulation text",
  casinoCadenceLabel: "Casino cadence (seconds, 10–300)",
  asianCadenceLabel: "Asian cadence (seconds, 30–600)",
  asianSlugLabel: "Asian article slug",
  meteorHint: "Defaults: casino meteor every 30s, Asian meteor every 90s; the Asian meteor links to an in-site article and is not counted in the platform click ranking.",
  noMembers: "No members yet.",
  noCountries: "No country profiles yet.",
};

export const ADMIN_I18N: Record<AdminLocale, AdminDict> = {
  zh: {
    menu: MENU_ZH,
    shell: {
      adminTitle: "JB8.ai 后台",
      adminSubtitle: "全球 Web3 综合门户 · 管理端",
      searchPlaceholder: "全局搜索：输入模块名，如 平台 / 广告 / 社区…",
      noMatch: (q: string) => `没有匹配「${q}」的模块。`,
      navLabel: "后台主导航",
      navLabelMobile: "后台主导航（移动端）",
      openNav: "打开导航菜单",
      closeNav: "关闭导航",
      collapseNav: "收起导航",
      expandNav: "展开导航",
      notifications: "通知",
      adminMenu: "管理员菜单",
      backToSite: "← 返回前台",
      viewAuditLog: "查看审计日志",
      logout: "退出登录",
      role: "角色",
      footer: "JB8.ai 管理后台 · 数据来自 D1，全部写操作记审计日志",
      checking: "正在验证登录状态",
      language: "语言",
      pendingFunSitesPrefix: "待审趣站：",
      pendingFunSitesSuffix: " 条",
      pendingFunSitesSource: "来源：D1 fun_sites（status=pending）",
      noAuditRecords: "暂无审计记录。",
      noticeLoadFailed: "通知加载失败，请稍后再试。",
      loadingNotice: "正在加载通知…",
    },
    roles: {
      super_admin: "超级管理员",
      operator: "运营",
      ad_operator: "广告运营",
      editor: "编辑",
      analyst: "分析员（只读）",
    },
    shared: SHARED_ZH,
    setup: SETUP_ZH,
    rolesPage: ROLES_PAGE_ZH,
    riskAddresses: RISK_ADDRESSES_ZH,
    articleNew: ARTICLE_NEW_ZH,
    articleReview: ARTICLE_REVIEW_ZH,
    articleForm: ARTICLE_FORM_ZH,
    articleKeywords: ARTICLE_KEYWORDS_ZH,
    articleCategories: ARTICLE_CATEGORIES_ZH,
    articleTopics: ARTICLE_TOPICS_ZH,
    articleStats: ARTICLE_STATS_ZH,
    sites: SITES_ZH,
    affiliate: AFFILIATE_ZH,
    reviews: REVIEWS_ZH,
    articles: ARTICLES_ZH,
    platforms: PLATFORMS_ZH,
    ads: ADS_ZH,
    settings: SETTINGS_ZH,
    content: CONTENT_ZH,
    communities: COMMUNITIES_ZH,
    users: USERS_ZH,
    rewards: REWARDS_ZH,
    community: COMMUNITY_ZH,
    seo: SEO_ZH,
    evaluation: EVALUATION_ZH,
    platformEvents: PLATFORM_EVENTS_ZH,
    overview: OVERVIEW_ZH,
    notifications: NOTIFICATIONS_ZH,
    displayOverrides: DISPLAY_OVERRIDES_ZH,
    login: LOGIN_ZH,
    audit: AUDIT_ZH,
    chains: CHAINS_ZH,
    leaderboard: LEADERBOARD_ZH,
    leaderboardReview: LEADERBOARD_REVIEW_ZH,
    traffic: TRAFFIC_ZH,
    imageUploader: IMAGE_UPLOADER_ZH,
    globe: GLOBE_ZH,
  },
  en: {
    menu: MENU_EN,
    shell: {
      adminTitle: "JB8.ai Admin",
      adminSubtitle: "Global Web3 portal · Admin",
      searchPlaceholder: "Search modules, e.g. Platforms / Ads / Community…",
      noMatch: (q: string) => `No module matches “${q}”.`,
      navLabel: "Admin navigation",
      navLabelMobile: "Admin navigation (mobile)",
      openNav: "Open navigation",
      closeNav: "Close navigation",
      collapseNav: "Collapse nav",
      expandNav: "Expand nav",
      notifications: "Notifications",
      adminMenu: "Admin menu",
      backToSite: "← Back to site",
      viewAuditLog: "View audit log",
      logout: "Sign out",
      role: "Role",
      footer: "JB8.ai Admin · Data from D1, all writes are audit-logged",
      checking: "Verifying login status",
      language: "Language",
      pendingFunSitesPrefix: "Pending fun sites: ",
      pendingFunSitesSuffix: "",
      pendingFunSitesSource: "Source: D1 fun_sites (status=pending)",
      noAuditRecords: "No audit records.",
      noticeLoadFailed: "Failed to load notifications, please retry later.",
      loadingNotice: "Loading notifications…",
    },
    roles: {
      super_admin: "Super Admin",
      operator: "Operator",
      ad_operator: "Ad Operator",
      editor: "Editor",
      analyst: "Analyst (read-only)",
    },
    shared: SHARED_EN,
    setup: SETUP_EN,
    rolesPage: ROLES_PAGE_EN,
    riskAddresses: RISK_ADDRESSES_EN,
    articleNew: ARTICLE_NEW_EN,
    articleReview: ARTICLE_REVIEW_EN,
    articleForm: ARTICLE_FORM_EN,
    articleKeywords: ARTICLE_KEYWORDS_EN,
    articleCategories: ARTICLE_CATEGORIES_EN,
    articleTopics: ARTICLE_TOPICS_EN,
    articleStats: ARTICLE_STATS_EN,
    sites: SITES_EN,
    affiliate: AFFILIATE_EN,
    reviews: REVIEWS_EN,
    articles: ARTICLES_EN,
    platforms: PLATFORMS_EN,
    ads: ADS_EN,
    settings: SETTINGS_EN,
    content: CONTENT_EN,
    communities: COMMUNITIES_EN,
    users: USERS_EN,
    rewards: REWARDS_EN,
    community: COMMUNITY_EN,
    seo: SEO_EN,
    evaluation: EVALUATION_EN,
    platformEvents: PLATFORM_EVENTS_EN,
    overview: OVERVIEW_EN,
    notifications: NOTIFICATIONS_EN,
    displayOverrides: DISPLAY_OVERRIDES_EN,
    login: LOGIN_EN,
    audit: AUDIT_EN,
    chains: CHAINS_EN,
    leaderboard: LEADERBOARD_EN,
    leaderboardReview: LEADERBOARD_REVIEW_EN,
    traffic: TRAFFIC_EN,
    imageUploader: IMAGE_UPLOADER_EN,
    globe: GLOBE_EN,
  },
};

/** 取某语言的后台词典；非法值回退中文。 */
export function getAdminDict(locale: string | null | undefined): AdminDict {
  return locale === "en" ? ADMIN_I18N.en : ADMIN_I18N.zh;
}

/**
 * 共享件取词典（ui.tsx / client.tsx / charts.tsx 三件 + 后续 lane 的页面
 * 内共享文案共用）：按 cookie `jb8-admin-locale` 即时解析，接线方式与
 * AdminShell 一致（resolveAdminLocale + getAdminDict），不要自造新机制。
 * 服务端渲染时无 document，回退中文；AdminShell 切换语言写 cookie 后
 * 触发整树重渲染，共享件随之取到新语言。调用方在渲染体内取一次即可：
 * `const t = getAdminSharedDict().shared;`
 */
export function getAdminSharedDict(): AdminDict {
  return getAdminDict(resolveAdminLocale());
}

/** 从 document.cookie 读语言偏好（仅客户端）；读不到默认 zh。 */
export function resolveAdminLocale(): AdminLocale {
  if (typeof document === "undefined") return "zh";
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${ADMIN_LOCALE_COOKIE}=([^;]*)`));
  return m?.[1] === "en" ? "en" : "zh";
}

/** 写语言偏好 cookie（一年有效）+ localStorage 备份。 */
export function setAdminLocale(locale: AdminLocale): void {
  if (typeof document === "undefined") return;
  document.cookie = `${ADMIN_LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; SameSite=Lax`;
  try {
    window.localStorage.setItem(ADMIN_LOCALE_COOKIE, locale);
  } catch {
    // localStorage 不可用时只留 cookie。
  }
}
