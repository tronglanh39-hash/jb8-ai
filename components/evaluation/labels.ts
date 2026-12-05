/**
 * 六维评测文案（服务端页组装后传入组件；客户端组件不直接读字典）。
 * pick 由调用页传入（t(dict, path, fallback)）；缺 key 时英文兜底，方法论原文一字不改。
 * 新数据政策（用户 2026-12-01 12:04，主会话 12:08 核实）：页面不列参考来源——
 * 文案中不含来源类 key；逐项解析只展示证据句。
 */
import type { FundRisk, LicenseStatus } from "@/lib/evaluation";

export interface EvaluationLabels {
  title: string;
  /** 文章标题模板（占位符 {name}/{composite}/{grade}/{strong}/{weak}）。 */
  articleTitle: string;
  /** 维度名本地化映射：维度 key → 词典译名（P1 定义，P2 雷达/breakdown/排序下拉复用）。 */
  dimNames: Record<string, string>;
  rankingTab: string;
  appsTab: string;
  badgeLabel: string;
  sortComposite: string;
  searchPlaceholder: string;
  searchButton: string;
  onlyGradeA: string;
  onlyLowRisk: string;
  fundRiskLabel: string;
  fundRiskAll: string;
  sortLabel: string;
  sortFundRef: string;
  compare: string;
  compareTitle: string;
  compareClear: string;
  remove: string;
  prevPage: string;
  nextPage: string;
  pageOf: string;
  rank: string;
  fundRef: string;
  fundRisk: string;
  /** 资金风险值本地化映射：中文枚举值 → 词典译名（P4，只走词典，不进翻译表）。 */
  fundRiskValues: Record<FundRisk, string>;
  /** 牌照真实性值本地化映射：中文枚举值 → 词典译名（仿 fundRisk，只走词典，不进翻译表）。 */
  licenseStatusValues: Record<LicenseStatus, string>;
  /** 评级区间标签本地化映射：中文标签 → 词典译名（仅 "60以下" 含中文，其余为数字区间）。 */
  gradeScaleLabels: Record<string, string>;
  expertReview: string;
  userRating: string;
  validReviews: string;
  reviewDate: string;
  operator: string;
  visitOfficial: string;
  radarTitle: string;
  dimensionsTitle: string;
  weight: string;
  score: string;
  evidence: string;
  licenseTitle: string;
  licenseStatus: string;
  fundRefTitle: string;
  fundRefNote: string;
  fundRefPor: string;
  fundRefIsolation: string;
  fundRefInsurance: string;
  fundRefScale: string;
  fundRefWithdrawal: string;
  marketShare: string;
  deposits: string;
  rewardsTitle: string;
  countriesTitle: string;
  supportedTitle: string;
  noSupportedList: string;
  notRestrictedNote: string;
  expand: string;
  collapse: string;
  searchCountries: string;
  videoTitle: string;
  openYouTube: string;
  shareTelegram: string;
  shareX: string;
  copyLink: string;
  copied: string;
  discuss: string;
  writeReview: string;
  methodTitle: string;
  methodology: string;
  weightsTable: string;
  gradeScale: string;
  disclaimer: string;
  /** 重新展开（绽放动效重播）。 */
  replay: string;
  /** 查看完整评测（展开条按钮）。 */
  viewFullReview: string;
  /** 数据来源（展开条）。 */
  dataSource: string;
  /** 数据来源三类（方法论口径，走词典，不写死）。 */
  sourcePublic: string;
  sourceThirdParty: string;
  sourceUserFeedback: string;
  /** 更新时间（展开条逐维）。 */
  updatedAt: string;
  /** 当前维度（右侧说明卡标题）。 */
  currentDimension: string;
  /** 综合评分（右侧大数字标题）。 */
  compositeScore: string;
  prevBrand: string;
  nextBrand: string;
  top10Title: string;
  viewFull: string;
  continentAsia: string;
  continentEurope: string;
  continentNorthAmerica: string;
  continentSouthAmerica: string;
  continentAfrica: string;
  continentOceania: string;
}

/** 方法论声明（用户 2026-12-03 给的短版原文，一字不改；各语种词典另有译文）。 */
export const METHODOLOGY_VERBATIM =
  "JB8.ai 六维测评系统基于公开可获取的数据、第三方评测资料及用户反馈，采用统一的评估框架、指标定义与权重体系，通过交叉验证形成评分。广告合作不改变评分。";

/** 维度 key → 词典 key（P1 定义 evaluation.dim* 命名空间，P2 复用同一套）。 */
export const DIM_DICT_KEYS: Record<string, string> = {
  kyc: "dimKyc",
  license: "dimLicense",
  ui: "dimUi",
  service: "dimService",
  games: "dimGames",
  rewards: "dimRewards",
  funds: "dimFunds",
  depth: "dimDepth",
  fees: "dimFees",
  product: "dimProduct",
  support: "dimSupport",
  audit: "dimAudit",
  liquidity: "dimLiquidity",
  experience: "dimExperience",
  coverage: "dimCoverage",
  community: "dimCommunity",
};

/** 资金风险值 → 词典 key（P4，CTO 2026-12-02：资金风险只走词典，不进翻译表）。 */
export const FUND_RISK_DICT_KEYS: Record<FundRisk, string> = {
  "中低": "fundRiskLow",
  "中": "fundRiskMedium",
  "中高": "fundRiskMediumHigh",
  "高": "fundRiskHigh",
  "极高": "fundRiskVeryHigh",
};

/** 资金风险英文值（词典缺 key 时的 fallback；与 en.json 一致）。 */
export const FUND_RISK_EN_VALUES: Record<FundRisk, string> = {
  "中低": "Low",
  "中": "Medium",
  "中高": "Medium-High",
  "高": "High",
  "极高": "Very High",
};

/** 牌照真实性值 → 词典 key（仿 fundRisk，只走词典，不进翻译表）。 */
export const LICENSE_STATUS_DICT_KEYS: Record<LicenseStatus, string> = {
  "可核验": "licenseStatusVerifiable",
  "部分可核验": "licenseStatusPartiallyVerifiable",
  "存疑": "licenseStatusQuestionable",
  "待核验": "licenseStatusPending",
  "未查到": "licenseStatusNotFound",
};

/** 牌照真实性英文值（词典缺 key 时的 fallback；与 en.json 一致）。 */
export const LICENSE_STATUS_EN_VALUES: Record<LicenseStatus, string> = {
  "可核验": "Verifiable",
  "部分可核验": "Partially verifiable",
  "存疑": "Questionable",
  "待核验": "Pending verification",
  "未查到": "Not found",
};

/** 评级区间标签 → 词典 key（仅 "60以下" 含中文，其余档 label 已是数字区间，无需映射）。 */
export const GRADE_SCALE_LABEL_DICT_KEYS: Record<string, string> = {
  "60以下": "gradeBelow60",
};

/** 评级区间标签英文值（词典缺 key 时的 fallback；与 en.json 一致）。 */
export const GRADE_SCALE_EN_VALUES: Record<string, string> = {
  "60以下": "Below 60",
};

/** 维度英文名（词典缺 key 时的 fallback；与 en.json 一致）。 */
export const DIM_EN_NAMES: Record<string, string> = {
  kyc: "KYC & Risk Control",
  license: "Compliance & Licensing",
  ui: "UI Experience",
  service: "Customer Service",
  games: "Games",
  rewards: "Rewards & Withdrawals",
  funds: "Fund Safety",
  depth: "Trading Depth & Liquidity",
  fees: "Fees",
  product: "Product & Experience",
  support: "Customer Service & Reputation",
  audit: "Contract Security & Audits",
  liquidity: "Liquidity Depth",
  experience: "Trading Experience",
  coverage: "Chain & Asset Coverage",
  community: "Community & Reputation",
};

export function buildEvaluationLabels(
  pick: (path: string, fallback: string) => string,
): EvaluationLabels {
  const p = (key: string, fallback: string) => pick(`evaluation.${key}`, fallback);
  return {
    title: p("title", "6D Evaluation"),
    articleTitle: p(
      "articleTitle",
      "{name} 6D Evaluation: {composite} points, Grade {grade}, {strong} strongest, {weak} weakest",
    ),
    dimNames: Object.fromEntries(
      Object.entries(DIM_DICT_KEYS).map(([dimKey, dictKey]) => [
        dimKey,
        p(dictKey, DIM_EN_NAMES[dimKey] ?? dimKey),
      ]),
    ),
    rankingTab: p("rankingTab", "6D Evaluation"),
    appsTab: p("appsTab", "Web3 App"),
    badgeLabel: p("badgeLabel", "6D"),
    sortComposite: p("sortComposite", "Composite"),
    searchPlaceholder: p("searchPlaceholder", "Search brands"),
    searchButton: p("searchButton", "Search"),
    onlyGradeA: p("onlyGradeA", "Grade A only"),
    onlyLowRisk: p("onlyLowRisk", "Low risk only"),
    fundRiskLabel: p("fundRiskLabel", "Fund risk"),
    fundRiskAll: p("fundRiskAll", "All risks"),
    sortLabel: p("sortLabel", "Sort by"),
    sortFundRef: p("sortFundRef", "Fund safety"),
    compare: p("compare", "Compare"),
    compareTitle: p("compareTitle", "Comparison"),
    compareClear: p("compareClear", "Clear comparison"),
    remove: p("remove", "Remove"),
    prevPage: p("prevPage", "Previous"),
    nextPage: p("nextPage", "Next"),
    pageOf: p("pageOf", "Page {page} of {pages}"),
    rank: p("rank", "Rank"),
    fundRef: p("fundRef", "Fund safety"),
    fundRisk: p("fundRisk", "Fund risk"),
    fundRiskValues: Object.fromEntries(
      (Object.keys(FUND_RISK_DICT_KEYS) as FundRisk[]).map((risk) => [
        risk,
        p(FUND_RISK_DICT_KEYS[risk], FUND_RISK_EN_VALUES[risk]),
      ]),
    ) as Record<FundRisk, string>,
    licenseStatusValues: Object.fromEntries(
      (Object.keys(LICENSE_STATUS_DICT_KEYS) as LicenseStatus[]).map((status) => [
        status,
        p(LICENSE_STATUS_DICT_KEYS[status], LICENSE_STATUS_EN_VALUES[status]),
      ]),
    ) as Record<LicenseStatus, string>,
    gradeScaleLabels: Object.fromEntries(
      Object.entries(GRADE_SCALE_LABEL_DICT_KEYS).map(([label, dictKey]) => [
        label,
        p(dictKey, GRADE_SCALE_EN_VALUES[label] ?? label),
      ]),
    ),
    expertReview: p("expertReview", "JB8 6D Evaluation (Expert review)"),
    userRating: p("userRating", "User rating"),
    validReviews: p("validReviews", "{count} valid reviews"),
    reviewDate: p("reviewDate", "Review date"),
    operator: p("operator", "Operator"),
    visitOfficial: p("visitOfficial", "Visit official site"),
    radarTitle: p("radarTitle", "6D Radar"),
    dimensionsTitle: p("dimensionsTitle", "Dimension breakdown"),
    weight: p("weight", "Weight"),
    score: p("score", "Score"),
    evidence: p("evidence", "Evidence"),
    licenseTitle: p("licenseTitle", "License & Funds"),
    licenseStatus: p("licenseStatus", "License authenticity"),
    fundRefTitle: p("fundRefTitle", "Fund Safety Reference"),
    fundRefNote: p("fundRefNote", "Reference only, not counted in the composite"),
    fundRefPor: p("fundRefPor", "Proof of Reserves"),
    fundRefIsolation: p("fundRefIsolation", "Fund segregation"),
    fundRefInsurance: p("fundRefInsurance", "Insurance"),
    fundRefScale: p("fundRefScale", "Scale"),
    fundRefWithdrawal: p("fundRefWithdrawal", "Withdrawals"),
    marketShare: p("marketShare", "Market share"),
    deposits: p("deposits", "On-chain deposits"),
    rewardsTitle: p("rewardsTitle", "Rewards"),
    countriesTitle: p("countriesTitle", "Restricted countries"),
    supportedTitle: p("supportedTitle", "Explicitly supported"),
    noSupportedList: p(
      "noSupportedList",
      "No country-by-country support list published; only a restricted list is published",
    ),
    notRestrictedNote: p(
      "notRestrictedNote",
      "Not being on the restricted list does not mean supported, nor does it mean legal locally",
    ),
    expand: p("expand", "Expand"),
    collapse: p("collapse", "Collapse"),
    searchCountries: p("searchCountries", "Search country or ISO code"),
    videoTitle: p("videoTitle", "Video reviews & sharing"),
    openYouTube: p("openYouTube", "Open search results on YouTube"),
    shareTelegram: p("shareTelegram", "Telegram"),
    shareX: p("shareX", "X"),
    copyLink: p("copyLink", "Copy link"),
    copied: p("copied", "Copied"),
    discuss: p("discuss", "Discuss in community"),
    writeReview: p("writeReview", "Write a review"),
    methodTitle: p("methodTitle", "Methodology"),
    methodology: p("methodology", METHODOLOGY_VERBATIM),
    weightsTable: p("weightsTable", "Weights"),
    gradeScale: p("gradeScale", "Grade scale"),
    disclaimer: p(
      "disclaimer",
      "For information only, not betting advice. 18+. Play responsibly; test withdrawals with a small amount first.",
    ),
    replay: p("replay", "Replay bloom"),
    viewFullReview: p("viewFullReview", "View full evaluation"),
    dataSource: p("dataSource", "Data sources"),
    sourcePublic: p("sourcePublic", "Public data"),
    sourceThirdParty: p("sourceThirdParty", "Third-party reviews"),
    sourceUserFeedback: p("sourceUserFeedback", "User feedback"),
    updatedAt: p("updatedAt", "Updated"),
    currentDimension: p("currentDimension", "Current dimension"),
    compositeScore: p("compositeScore", "Composite score"),
    prevBrand: p("prevBrand", "Previous"),
    nextBrand: p("nextBrand", "Next"),
    top10Title: p("top10Title", "6D Ranking"),
    viewFull: p("viewFull", "View full ranking"),
    continentAsia: p("continentAsia", "Asia"),
    continentEurope: p("continentEurope", "Europe"),
    continentNorthAmerica: p("continentNorthAmerica", "North America"),
    continentSouthAmerica: p("continentSouthAmerica", "South America"),
    continentAfrica: p("continentAfrica", "Africa"),
    continentOceania: p("continentOceania", "Oceania"),
  };
}
