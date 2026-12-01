/**
 * 六维评测文案（服务端页组装后传入组件；客户端组件不直接读字典）。
 * pick 由调用页传入（t(dict, path, fallback)）；缺 key 时英文兜底，方法论原文一字不改。
 * 新数据政策（用户 2026-12-01 12:04，主会话 12:08 核实）：页面不列参考来源——
 * 文案中不含来源类 key；逐项解析只展示证据句。
 */

export interface EvaluationLabels {
  title: string;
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

/** 方法论声明（用户 2026-11-30 18:16 原话，D7：一字不改，各语种均展示原文）。 */
export const METHODOLOGY_VERBATIM =
  "JB8.ai 六维测评系统基于公开可获取的数据、第三方评测资料及用户反馈，采用统一的评估框架、指标定义与权重体系，通过大数据整合与交叉验证得出。所有品牌均执行统一的评分标准与权重体系，广告合作不影响评分结果。";

export function buildEvaluationLabels(
  pick: (path: string, fallback: string) => string,
): EvaluationLabels {
  const p = (key: string, fallback: string) => pick(`evaluation.${key}`, fallback);
  return {
    title: p("title", "6D Evaluation"),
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
