/**
 * JB8.ai — Web3 App / 榜单 / 平台卡片 / 弹窗的字典取词（A 组，V3.8 本地化修复）。
 *
 * 原实现是 `zh ? "中文" : "English"` 二元硬编码：/ko、/ja、/ar 等页面只能拿到
 * 英文，/en 页面则因分类名后缀、榜单、卡片里的写死中文而中英混杂。
 * 改为全部走 `locales/*.json`（`apps` / `leaderboard` / `platformCard` /
 * `popup` / `category` / `categoryDesc` 六组），服务端页取词后以 props
 * 传给客户端组件；缺 key 时用英文兜底（与 `lib/i18n.ts` 的 zh-CN 合并兜底
 * 不同：这里缺 key 绝不再回落中文，避免静默漏翻）。
 * `{count}` / `{name}` / `{q}` / `{range}` 为模板占位符，由 `fmt` 替换。
 */
import type { Dictionary } from "./i18n";

export interface PlatformCardStrings {
  noRating: string;
  noReviews: string;
  reviews: string;
  clicks: string;
  views: string;
  hotness: string;
  viewDetails: string;
  brandAlt: string;
  /** 奖励摘要行前缀（有已发布奖励时显示，无奖励时整行不渲染）。 */
  reward: string;
  /** 更新时间行模板：{date} 为按页面语言格式化的日期。 */
  updated: string;
  /** 18+ 徽章文案（仅成人内容平台卡片显示，以 isAdult 为准）。 */
  adultOnly: string;
  /** 评价不足文案（P0-2：有效评价 < 5 条时卡片/详情页显示，不再显示默认分）。 */
  insufficientReviews: string;
  /** 缺译标签的 title 提示（该标签暂显示英文名）。 */
  tagFallback: string;
}

export interface LeaderboardStrings {
  title: string;
  rangeToday: string;
  rangeWeek: string;
  rangeMonth: string;
  rangeAria: string;
  collapse: string;
  expand: string;
  loading: string;
  noData: string;
  note: string;
  rankUp: string;
  rankDown: string;
  /** 小样本提示（P1 A-3）：某范围点击 < LEADERBOARD_MIN_CLICKS_TO_SHOW 时数字位显示此文案的 aria-label，不显示具体数字。 */
  smallSample: string;
  /** 榜单下方可见的小样本说明（2026-12-02 CTO 决定 B）：最大点击 < LEADERBOARD_SMALL_SAMPLE_MAX 时显示，说明样本小、数字仅供参考。 */
  smallSampleNote: string;
}

export interface PopupStrings {
  close: string;
  learnMore: string;
  dontShowToday: string;
}

/**
 * 俄语复数（2026-11-30 俄语轮）：俄语名词随数字变格（1 / 2–4 / 5+，
 * 如 1 отзыв / 2 отзыва / 5 отзывов），简单 `{count}` 替换无法表达。
 * 模板可用 `{name:one|few|many}` 语法（如 `{count:отзыв|отзыва|отзывов}`），
 * 按 `Intl.PluralRules("ru")` 的 one / few / many 选形；other（小数等）
 * 与非数字一律取 many 形。只有 ru 模板使用该语法，其他语言模板不受影响
 *（无冒号语法时行为与旧实现完全一致）。
 */
const RU_PLURAL_RE = /\{(\w+):([^}|]+)\|([^}|]+)\|([^}]+)\}/g;

function ruPluralForm(count: number, forms: [string, string, string]): string {
  let category = "many";
  try {
    category = new Intl.PluralRules("ru").select(count);
  } catch {
    category = "many";
  }
  if (category === "one") return forms[0];
  if (category === "few") return forms[1];
  return forms[2];
}

function resolvePluralForms(
  template: string,
  vars: Record<string, string | number>,
): string {
  // `{count:отзыв|отзыва|отзывов}` 即带变格的 {count} 槽位：解析为“数字 + 形态”
  //（如 "1 отзыв"、"5 отзывов"），数字本身仍由该占位符输出，不再另行替换。
  return template.replace(RU_PLURAL_RE, (_match, name: string, one: string, few: string, many: string) => {
    const raw = vars[name];
    const n = typeof raw === "number" ? raw : Number(raw);
    if (!Number.isFinite(n)) return many;
    return `${String(raw)} ${ruPluralForm(n, [one, few, many])}`;
  });
}

export function fmt(template: string, vars: Record<string, string | number>): string {
  let out = resolvePluralForms(template, vars);
  for (const [key, value] of Object.entries(vars)) {
    out = out.replaceAll(`{${key}}`, String(value));
  }
  return out;
}

/**
 * 计数模板拆分（P1 A-1）：把 "{count} reviews" / "Hotness {count}" 这类模板按
 * {count} 拆成前/数字/后三段。渲染时数字单独包在 tabular-nums 的 span 里、
 * 数字与单位之间有分隔，读屏用 fmt 后的完整短语作 aria-label，避免
 * "4.5" + "22 reviews" 在读屏里粘成 "4.522 reviews"。模板无 {count}
 * 时整段当作 after（数字仍单独渲染）。
 * 俄语复数（2026-11-30）：模板为 `{count:one|few|many}` 时同样按 {count}
 * 拆分，after 段首为按数字选好的名词形态（如 " отзывов"）。
 */
export function countParts(
  template: string,
  count: number | string,
): { before: string; count: string; after: string } {
  const idx = template.indexOf("{count");
  if (idx === -1) return { before: "", count: String(count), after: template };
  // `{count:one|few|many}`：闭合括号后的余文接在选好的形态之后。
  if (template[idx + "{count".length] === ":") {
    const close = template.indexOf("}", idx);
    if (close === -1) return { before: "", count: String(count), after: template };
    const inner = template.slice(idx + "{count:".length, close);
    const forms = inner.split("|");
    const n = typeof count === "number" ? count : Number(count);
    const form =
      forms.length === 3 && Number.isFinite(n)
        ? ruPluralForm(n, [forms[0], forms[1], forms[2]])
        : (forms[forms.length - 1] ?? "");
    return {
      before: template.slice(0, idx),
      count: String(count),
      after: `${form ? ` ${form}` : ""}${template.slice(close + 1)}`,
    };
  }
  return {
    before: template.slice(0, idx),
    count: String(count),
    after: template.slice(idx + "{count}".length),
  };
}

/** 字典取词：缺失或空值时返回英文兜底，永不返回中文。 */
function pick(
  dict: Dictionary,
  section: string,
  key: string,
  fallback: string,
): string {
  const value = dict[section]?.[key];
  return typeof value === "string" && value ? value : fallback;
}

/** 某分类在当前语言下的短名（`category` 组），未知分类回落原文。 */
export function categoryLabel(dict: Dictionary, slug: string, fallback: string): string {
  return pick(dict, "category", slug, fallback);
}

/** 某分类在当前语言下的描述（`categoryDesc` 组），未知分类回落 DB 描述。 */
export function categoryDescription(
  dict: Dictionary,
  slug: string,
  fallback: string,
): string {
  return pick(dict, "categoryDesc", slug, fallback);
}

export function getPlatformCardStrings(dict: Dictionary): PlatformCardStrings {
  return {
    noRating: pick(dict, "platformCard", "noRating", "No rating yet"),
    noReviews: pick(dict, "platformCard", "noReviews", "No reviews yet"),
    reviews: pick(dict, "platformCard", "reviews", "{count} reviews"),
    clicks: pick(dict, "platformCard", "clicks", "{count} clicks"),
    views: pick(dict, "platformCard", "views", "{count} views"),
    hotness: pick(dict, "platformCard", "hotness", "Hotness {count}"),
    viewDetails: pick(dict, "platformCard", "viewDetails", "View details"),
    brandAlt: pick(dict, "platformCard", "brandAlt", "{name} brand logo"),
    reward: pick(dict, "platformCard", "reward", "Reward"),
    updated: pick(dict, "platformCard", "updated", "Updated {date}"),
    adultOnly: pick(dict, "platformCard", "adultOnly", "18+"),
    insufficientReviews: pick(dict, "platformCard", "insufficientReviews", "Not enough reviews"),
    tagFallback: pick(
      dict,
      "platformCard",
      "tagFallback",
      "Shown in English (translation pending)",
    ),
  };
}

export function getLeaderboardStrings(dict: Dictionary): LeaderboardStrings {
  return {
    title: pick(dict, "leaderboard", "title", "Click Leaderboard"),
    rangeToday: pick(dict, "leaderboard", "rangeToday", "Today"),
    rangeWeek: pick(dict, "leaderboard", "rangeWeek", "This week"),
    rangeMonth: pick(dict, "leaderboard", "rangeMonth", "This month"),
    rangeAria: pick(dict, "leaderboard", "rangeAria", "Time range"),
    collapse: pick(dict, "leaderboard", "collapse", "Collapse"),
    expand: pick(dict, "leaderboard", "expand", "Expand"),
    loading: pick(dict, "leaderboard", "loading", "Loading…"),
    noData: pick(dict, "leaderboard", "noData", "No data yet"),
    note: pick(
      dict,
      "leaderboard",
      "note",
      "Ranked by deduplicated clicks (1 per visitor per platform per day). Default range: {range}.",
    ),
    rankUp: pick(dict, "leaderboard", "rankUp", "Up {count}"),
    rankDown: pick(dict, "leaderboard", "rankDown", "Down {count}"),
    smallSample: pick(dict, "leaderboard", "smallSample", "Sample too small to show"),
    smallSampleNote: pick(
      dict,
      "leaderboard",
      "smallSampleNote",
      "Click sample is still small — numbers are for reference only.",
    ),
  };
}

export function getPopupStrings(dict: Dictionary): PopupStrings {
  return {
    close: pick(dict, "popup", "close", "Close popup"),
    learnMore: pick(dict, "popup", "learnMore", "Learn more"),
    dontShowToday: pick(dict, "popup", "dontShowToday", "Don't show again today"),
  };
}

/** Web3 App 两页共用的 `apps` 组取词（含分类内页）。 */
export function getAppsStrings(dict: Dictionary): Record<string, string> {
  const keys: Array<[string, string]> = [
    ["subtitle", "Discover exchanges, decentralized apps and crypto entertainment platforms."],
    ["searchPlaceholder", "Search platforms, categories, tags…"],
    ["searchAria", "Site search"],
    ["searchButton", "Search"],
    ["categories", "Categories"],
    ["categoriesAria", "Categories"],
    ["recommended", "Recommended"],
    ["recommendedAria", "Recommended"],
    ["comingSoon", "Coming Soon"],
    ["emptyCategory", "No content yet — stay tuned"],
    ["platformsCount", "{count} platforms"],
    ["breadcrumb", "Breadcrumb"],
    ["searchInCategory", "Search within this category…"],
    ["searchInCategoryAria", "Search in category"],
    ["sort", "Sort"],
    ["sortRating", "Rating"],
    ["sortPopular", "Popular"],
    ["sortLatest", "Latest"],
    ["sortName", "Name"],
    ["noMatch", "No platforms match “{q}”. Try another keyword."],
    ["noPlatforms", "No platforms in this category yet."],
    ["funWebEmptyBody", "Fun Web apps are added manually in the admin panel later."],
    ["backToApps", "Back to Web3 App"],
    // 标签筛选（C 组，2026-11-27，migration-016）。
    ["tags", "Tags"],
    ["allTags", "All"],
    ["filterByTag", "Filter by tag"],
    ["clearTagFilter", "Clear tag filter"],
    ["noTagMatch", "No platforms with this tag yet."],
    // Fun Web 子类目（H 组，2026-11-27）：筛选 pill 与空态文案。
    ["subAll", "All"],
    ["subcategory", "Subcategory"],
    ["subEmpty", "No sites in this subcategory yet — check back soon."],
    ["subUnassigned", "Uncategorized"],
    // 平台对比（P1 A-2）：勾选 2–3 个平台并排对比关键字段；以下 key 尚未写入
    // locales/*.json，缺 key 时用英文兜底（与本文件 pick 的既有约定一致），
    // 待 A 组补齐九语言翻译。
    ["compare", "Compare"],
    ["compareSelected", "Added to compare"],
    ["compareMax", "Compare up to 3 platforms"],
    ["compareHint", "Select 2–3 platforms to compare"],
    ["compareTitle", "Comparison"],
    ["compareRating", "Rating"],
    ["compareReviews", "Reviews"],
    ["compareClicks", "Clicks this week"],
    ["compareReward", "Reward"],
    ["compareOfficial", "Official site"],
    ["compareClear", "Clear comparison"],
    ["compareVisit", "Visit"],
    ["clearSearch", "Clear search & filters"],
  ];
  const out: Record<string, string> = {};
  for (const [key, fallback] of keys) out[key] = pick(dict, "apps", key, fallback);
  return out;
}

/** 首页“奖励精选”区标题（`home` 组）。 */
export function getHomeRewardsStrings(dict: Dictionary): { title: string } {
  return {
    title: pick(dict, "home", "rewardsTitle", "Featured Rewards"),
  };
}
