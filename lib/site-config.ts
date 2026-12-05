/**
 * JB8.ai — 站点配置读取（A 组建，V3.8 协调契约）。
 *
 * 各组只读调用，不改实现。读 D1 的 nav_items / page_layouts / site_texts /
 * system_settings 表（migration-003 已种 nav_items 3 项与 page_layouts 3 行）。
 * 无 D1 绑定或表为空时返回内置默认值，前台永不因配置缺失而空白。
 * 写接口由 F 组（后台）实现，本文件只读。
 */
import { cache } from "react";
import { unstable_cache } from "next/cache";
import type { D1Like } from "./d1";
import { getDb } from "./d1";
import type { Locale } from "./i18n";
import { LEGACY_DEFAULT_LOGO_URL, LUMINOUS_LOGO_URL } from "./brand-assets";

export interface NavItem {
  id: string;
  /** 当前语言的导航名（AD-6 单语显示；“Web3 App”在各语言下均显示为 Web3 App）。 */
  label: string;
  /** 英文名（规范英文名，供校验与回退用；AD-6 起前台不再渲染英文小字）。 */
  labelEn: string;
  /** 站内相对路径，如 "/"、"/community"、"/apps"。 */
  href: string;
  sortOrder: number;
  visible: boolean;
  devices: "pc" | "h5" | "all";
  authState: "all" | "guest" | "authed";
}

export const DEFAULT_NAV_ITEMS: NavItem[] = [
  { id: "home", label: "首页", labelEn: "Home", href: "/", sortOrder: 0, visible: true, devices: "all", authState: "all" },
  { id: "community", label: "趣社区", labelEn: "Fun Community", href: "/community", sortOrder: 1, visible: true, devices: "all", authState: "all" },
  { id: "apps", label: "Web3 App", labelEn: "Web3 App", href: "/apps", sortOrder: 2, visible: true, devices: "all", authState: "all" },
  { id: "explorer", label: "区块链浏览器", labelEn: "Blockchain Explorer", href: "/explorer", sortOrder: 3, visible: true, devices: "all", authState: "all" },
];

/**
 * 内置导航的各语言大字（与 locales/*.json 的 nav.home / nav.community /
 * nav.apps / nav.explorer 同值；A 组，V3.8 本地化修复）。
 * 无 D1 或 nav_items 为空时，旧实现直接返回中文大字的 DEFAULT_NAV_ITEMS，
 * 导致 /en、/ko 等页顶导航出现“首页 / 趣社区”中文。现按当前语言取默认值。
 */
const DEFAULT_NAV_LABELS: Record<Locale, Record<string, string>> = {
  "zh-CN": { home: "首页", community: "趣社区", apps: "Web3 App", explorer: "区块链浏览器" },
  "zh-TW": { home: "首頁", community: "趣社區", apps: "Web3 App", explorer: "區塊鏈瀏覽器" },
  en: { home: "Home", community: "Fun Community", apps: "Web3 App", explorer: "Blockchain Explorer" },
  ko: { home: "홈", community: "펀 커뮤니티", apps: "Web3 App", explorer: "블록체인 탐색기" },
  ja: { home: "ホーム", community: "ファンコミュニティ", apps: "Web3 App", explorer: "ブロックチェーンエクスプローラー" },
  ar: { home: "الرئيسية", community: "المجتمع", apps: "Web3 App", explorer: "مستكشف البلوك تشين" },
  th: { home: "หน้าแรก", community: "ชุมชน", apps: "Web3 App", explorer: "ตัวสำรวจบล็อกเชน" },
  es: { home: "Inicio", community: "Comunidad", apps: "Web3 App", explorer: "Explorador de blockchain" },
  fr: { home: "Accueil", community: "Communauté", apps: "Web3 App", explorer: "Explorateur de blockchain" },
  ru: { home: "Главная", community: "Fun-сообщество", apps: "Web3 App", explorer: "Обозреватель блокчейна" },
};

/** 按语言取内置导航默认值（未知 id 时大字与英文小字均为 id 本身）。 */
export function defaultNavItems(locale: Locale): NavItem[] {
  const labels = DEFAULT_NAV_LABELS[locale] ?? DEFAULT_NAV_LABELS.en;
  return DEFAULT_NAV_ITEMS.map((item) => ({
    ...item,
    label: labels[item.id] ?? item.labelEn,
    labelEn: item.labelEn,
  }));
}

/** 首页模块默认顺序（V3.8 §5.3 / migration-003 page_layouts.home；E 组
 *  2026-11-27 补 categories（三大分类）与 rewards（奖励精选）两区，
 *  位置在 Partners 轮播之后、实时价格之前；A 组 2026-11-27 按用户决定
 *  把实时价格（prices）移到奖励精选（rewards）之上
 *  （migration-020）；用户 2026-11-28 02:00 决定把首页「分类」四卡片
 *  区块（categories）从首页移除（migration-025）：默认顺序不再含
 *  categories，且 getHomeLayout 只保留本数组内的已知模块名——即使
 *  D1 已发布排布或旧草稿里还残留 categories，读出时也会被丢弃，
 *  前台不渲染、不占位（不是 CSS 隐藏）。顺序与显隐仍以
 *  D1 page_layouts.home 为准，本数组只作无配置时的默认值）。
 *  2026-12-03 太阳系星轨（用户定）：新增 chains（支持的链，BTC 太阳系
 *  多链星轨系统，点星体开看板），位置在 prices 之后（migration-082
 *  同步更新已发布排布；后台排布编辑 LAYOUT_MODULES.home 亦补 chains）。
 *  2026-12-05 文章系统决策包第 3 项（推荐 B，用户定）：新增 articles
 *  （首页「最新文章」模块，最新 6 篇已发布文章），位置在 official
 *  之后、community 之前（migration-090 同步更新已发布排布；
 *  后台排布编辑 LAYOUT_MODULES.home 亦补 articles）。下架 lane 把
 *  community 换 games 后，articles 仍保持在 official 之后。 */
export const DEFAULT_HOME_LAYOUT = ["search", "partners", "prices", "chains", "rewards", "official", "articles", "community"] as const;

export type HomeModule = (typeof DEFAULT_HOME_LAYOUT)[number];

/* ------------------------------------------------------------------ */
/* 首页轮播 / 奖励精选的分类范围（A 组，2026-11-27）                    */
/* 用户决定：轮播与奖励精选默认只含 Crypto Casino + CEX + DEX 三类      */
/* （43 家），Fun Web 不进轮播、不进奖励精选；Fun Web 列表页/总览页与   */
/* 各站详情页自己的奖励不受影响。                                        */
/* 事实来源：system_settings.home_carousel_categories /                  */
/* home_featured_reward_categories（JSON 数组，后台 /admin/content      */
/* 「排布编辑 → 首页」写入，写接口 /api/admin/settings 校验 + 审计 +    */
/* revalidateHome，保存后前台下一请求即生效）。无键/损坏时回默认值。    */
/* ------------------------------------------------------------------ */

/** 平台分类（与 lib/data/platforms.ts 的 PlatformCategory 同值）。 */
export const HOME_PLATFORM_CATEGORIES = ["cex", "dex", "casino", "fun-web"] as const;

export type HomePlatformCategory = (typeof HOME_PLATFORM_CATEGORIES)[number];

export function isHomePlatformCategory(value: string): value is HomePlatformCategory {
  return (HOME_PLATFORM_CATEGORIES as readonly string[]).includes(value);
}

export const HOME_CAROUSEL_CATEGORIES_KEY = "home_carousel_categories";
export const HOME_FEATURED_REWARD_CATEGORIES_KEY = "home_featured_reward_categories";

/** 轮播默认只含三类（43 家）；奖励精选默认同三类。 */
export const DEFAULT_HOME_CAROUSEL_CATEGORIES: HomePlatformCategory[] = ["cex", "dex", "casino"];
export const DEFAULT_HOME_FEATURED_REWARD_CATEGORIES: HomePlatformCategory[] = ["cex", "dex", "casino"];

/**
 * 严格解析分类清单：JSON 字符串或数组均可；须为已知分类数组
 * （空数组合法 = 该区不展示任何分类），否则返回 null。
 * 校验通过后按 cex → dex → casino → fun-web 的固定顺序返回（去重）。
 */
export function parseHomeCategoryListStrict(raw: unknown): HomePlatformCategory[] | null {
  let arr: unknown = raw;
  if (typeof raw === "string") {
    if (raw.trim() === "") return null;
    try {
      arr = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(arr)) return null;
  for (const v of arr) {
    if (typeof v !== "string" || !isHomePlatformCategory(v)) return null;
  }
  const out: HomePlatformCategory[] = [];
  for (const c of HOME_PLATFORM_CATEGORIES) {
    if ((arr as string[]).includes(c)) out.push(c);
  }
  return out;
}

/** 解析分类清单：非法/缺失时回 fallback（前台读配置用，绝不抛错）。 */
export function parseHomeCategoryList(raw: unknown, fallback: HomePlatformCategory[]): HomePlatformCategory[] {
  return parseHomeCategoryListStrict(raw) ?? [...fallback];
}

/** 读轮播包含的分类（system_settings.home_carousel_categories）。 */
export async function getHomeCarouselCategories(db: D1Like | null): Promise<HomePlatformCategory[]> {
  return parseHomeCategoryList(await getSetting(db, HOME_CAROUSEL_CATEGORIES_KEY), DEFAULT_HOME_CAROUSEL_CATEGORIES);
}

/** 读奖励精选包含的分类（system_settings.home_featured_reward_categories）。 */
export async function getHomeFeaturedRewardCategories(db: D1Like | null): Promise<HomePlatformCategory[]> {
  return parseHomeCategoryList(await getSetting(db, HOME_FEATURED_REWARD_CATEGORIES_KEY), DEFAULT_HOME_FEATURED_REWARD_CATEGORIES);
}

interface NavItemRow {
  id: string;
  labels: string;
  href: string;
  sort_order: number;
  visible: number;
  devices: string;
  auth_state: string;
}

function parseLabels(raw: string): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(raw || "{}");
    if (parsed && typeof parsed === "object") {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === "string" && v) out[k] = v;
      }
      return out;
    }
  } catch {
    // labels 非法 JSON 时回退到默认值，不抛错。
  }
  return {};
}

/**
 * 导航项（4 项：用户 2026-11-30 决定接受 Explorer 入场，早先"导航保持 3 项"作废；
 * 顺序与显示由后台 nav_items 控制）。
 * 某语言缺 label 时：中文语言回退 zh-CN，其他语言回退 en，再回退当前语言
 * 的内置默认值——永不向非中文页面漏出中文（A 组，V3.8 本地化修复；
 * 旧实现缺 label 时回退 zh-CN，且无 D1/空表时直接返回中文大字）。
 * labelEn 缺失时回退内置英文名，不用当前语言大字充数。
 */
export async function getNavItems(db: D1Like | null, locale: Locale): Promise<NavItem[]> {
  if (!db) return defaultNavItems(locale);
  try {
    const { results } = await db
      .prepare(
        `SELECT id, labels, href, sort_order, visible, devices, auth_state
           FROM nav_items WHERE visible = 1 ORDER BY sort_order, id`,
      )
      .all<NavItemRow>();
    if (results.length === 0) return defaultNavItems(locale);
    return results.map((r) => {
      const labels = parseLabels(r.labels);
      const fallback =
        DEFAULT_NAV_ITEMS.find((d) => d.id === r.id) ??
        ({ label: r.id, labelEn: r.id } as const);
      const localeDefault = defaultNavItems(locale).find((d) => d.id === r.id);
      const labelFallback = localeDefault?.label ?? fallback.labelEn;
      return {
        id: r.id,
        label:
          labels[locale] ??
          (locale.startsWith("zh") ? labels["zh-CN"] : labels.en) ??
          labelFallback,
        labelEn: labels.en ?? fallback.labelEn,
        href: r.href,
        sortOrder: r.sort_order,
        visible: r.visible === 1,
        devices: (r.devices === "pc" || r.devices === "h5" ? r.devices : "all") as NavItem["devices"],
        authState: (r.auth_state === "guest" || r.auth_state === "authed" ? r.auth_state : "all") as NavItem["authState"],
      };
    });
  } catch {
    return defaultNavItems(locale);
  }
}

/**
 * 首页排布：page_layouts(page='home', status='published') 的 modules JSON。
 * 未配置或非法时返回默认顺序；只保留已知模块名，未知模块直接丢弃。
 */
export async function getHomeLayout(db: D1Like | null): Promise<HomeModule[]> {
  if (!db) return [...DEFAULT_HOME_LAYOUT];
  try {
    const row = await db
      .prepare(`SELECT modules FROM page_layouts WHERE page = 'home' AND status = 'published'`)
      .first<{ modules: string }>();
    if (!row) return [...DEFAULT_HOME_LAYOUT];
    const parsed: unknown = JSON.parse(row.modules || "[]");
    if (!Array.isArray(parsed) || parsed.length === 0) return [...DEFAULT_HOME_LAYOUT];
    const known = new Set<string>(DEFAULT_HOME_LAYOUT);
    // P0-4：去重（Set 过滤），防止后台 page_layouts.home 里万一两次 "prices"
    // 真渲染两个行情板；同时保留后台排布顺序（首次出现顺序）。
    const modules = [...new Set(
      (parsed as unknown[]).filter(
        (m): m is HomeModule => typeof m === "string" && known.has(m),
      ),
    )];
    return modules.length > 0 ? modules : [...DEFAULT_HOME_LAYOUT];
  } catch {
    return [...DEFAULT_HOME_LAYOUT];
  }
}

/**
 * 单条全站文案（V3.8 §5.1 文字编辑器）：site_texts 已发布行。
 * 无已发布行时返回 null，调用方用 locales/*.json 的词典兜底。
 * 语言回退（D 组，2026-11-26）：中文只作为中文页的兜底，绝不推给
 * 非中文页——非中文语言：目标语言 → en；zh-TW：zh-TW → zh-CN → en；
 * zh-CN：zh-CN → en。旧实现一律 [目标语言, en, zh-CN]，只有 zh-CN
 * 行时 ko/ja 等页会直接拿到中文。
 */
export async function getSiteText(
  db: D1Like | null,
  page: string,
  key: string,
  locale: Locale,
): Promise<string | null> {
  if (!db) return null;
  try {
    for (const loc of siteTextFallbackLocales(locale)) {
      const row = await db
        .prepare(
          `SELECT value FROM site_texts
            WHERE page = ? AND key = ? AND locale = ? AND status = 'published'`,
        )
        .bind(page, key, loc)
        .first<{ value: string }>();
      if (row && row.value !== "") return row.value;
    }
    return null;
  } catch {
    return null;
  }
}

/** 系统设置：system_settings(key, value)，无此键返回 null。 */
export async function getSetting(db: D1Like | null, key: string): Promise<string | null> {
  if (!db) return null;
  try {
    const row = await db
      .prepare(`SELECT value FROM system_settings WHERE key = ?`)
      .bind(key)
      .first<{ value: string }>();
    return row ? row.value : null;
  } catch {
    return null;
  }
}

/**
 * site_texts 的语言回退链（D 组，2026-11-26；getSiteText 与
 * getPublishedSiteTexts 共用）。中文（zh-CN）只出现在中文页的链里，
 * 非中文页的链只有目标语言与 en——只有 zh-CN 行时，非中文页返回
 * null，由调用方用词典原文兜底，前台永不出现中文兜底。
 */
export function siteTextFallbackLocales(locale: Locale): Locale[] {
  let chain: Locale[];
  if (locale === "zh-TW") chain = ["zh-TW", "zh-CN", "en"];
  else if (locale.startsWith("zh")) chain = [locale, "en"];
  else chain = [locale, "en"];
  return [...new Set(chain)];
}

/**
 * 已发布全站文案的批量加载（文字编辑器接线，2026-11-26）：
 * 一次查询取回当前语言 + 回退语言的全部已发布行，
 * 按语言优先级合并成 Map，键为 `${page}:${key}`。
 *
 * 语言回退与 getSiteText 一致（见 siteTextFallbackLocales）：中文行
 * 只在中文页的链里参与合并。空字符串视为未设置。
 * 无 D1 / 表不存在 / 查询失败时返回空 Map，绝不抛错——调用方一律
 * 用 locales/*.json 的原有文案兜底，前台永不因此崩溃。
 */
export type SiteTextMap = Map<string, string>;

interface SiteTextRow {
  page: string;
  key: string;
  locale: string;
  value: string;
}

export async function getPublishedSiteTexts(
  db: D1Like | null,
  locale: Locale,
): Promise<SiteTextMap> {
  const out: SiteTextMap = new Map();
  if (!db) return out;
  try {
    const locales = siteTextFallbackLocales(locale);
    // 链内越靠前优先级越高（目标语言最高）；链外语言不参与合并。
    const rank = (loc: string): number => {
      const i = locales.indexOf(loc as Locale);
      return i === -1 ? -1 : locales.length - i;
    };
    const placeholders = locales.map(() => "?").join(", ");
    const { results } = await db
      .prepare(
        `SELECT page, key, locale, value FROM site_texts
          WHERE status = 'published' AND locale IN (${placeholders})`,
      )
      .bind(...locales)
      .all<SiteTextRow>();
    const best = new Map<string, { rank: number; value: string }>();
    for (const row of results) {
      if (!row || typeof row.value !== "string" || row.value === "") continue;
      if (typeof row.page !== "string" || typeof row.key !== "string") continue;
      const k = `${row.page}:${row.key}`;
      const r = rank(row.locale);
      if (r < 0) continue;
      const prev = best.get(k);
      if (!prev || r > prev.rank) best.set(k, { rank: r, value: row.value });
    }
    for (const [k, v] of best) out.set(k, v.value);
    return out;
  } catch {
    return new Map();
  }
}

/**
 * 同一次服务端渲染内多次调用只查一次 D1（React cache 按请求去重；
 * 去重失败时也只是多查一次，结果仍正确）。各前台页与 layout 统一
 * 用它取文案 Map，再用 pickSiteText 逐条取、缺失时用原有文案兜底。
 */
export const getSiteTexts = cache(
  async (db: D1Like | null, locale: Locale): Promise<SiteTextMap> =>
    getPublishedSiteTexts(db, locale),
);

/** 从批量 Map 里取一条文案；无已发布行时返回 undefined（调用方兜底）。 */
export function pickSiteText(
  texts: SiteTextMap | null | undefined,
  page: string,
  key: string,
): string | undefined {
  return texts?.get(`${page}:${key}`);
}

/* ------------------------------------------------------------------ */
/* 品牌主题（G1，2026-11-26）：后台 /admin/content「品牌主题」标签保存   */
/* system_settings.brand_theme（JSON），前台根布局读取后注入 CSS 变量。  */
/* 字段与后台表单一一对应（见 app/admin/content/page.tsx BrandTab）：     */
/* logo_url / animation_enabled / animation_speed_s / primary_color /    */
/* button_style / radius / font。损坏或缺失的字段一律回默认，绝不抛错。  */
/* 品牌页 4 张图（B 组 G-5，F 组 2026-11-26）：主 Logo 即 logo_url；另三   */
/* 张 logo_dark_url / logo_icon_url / favicon_url 为空时用内置静态文件   */
/* （public/brand/ 下同名 svg）；填了安全地址则品牌页与浏览器 favicon    */
/* 都用配置值。logo-light.svg 是多余内置文件，品牌页未展示，不配字段。   */
/* ------------------------------------------------------------------ */

/** 品牌主题（与后台 BrandTab 的 BrandTheme 同构）。 */
export interface BrandTheme {
  /** Logo 地址；空或旧默认 /brand/logo.svg 时用发光款横版 lockup
   *（2026-12-04 全站换发光款，用户点选；见 lib/brand-assets.ts）。 */
  logo_url: string;
  /** 品牌页深色横版 Logo（浅底用）；空时用 /brand/logo-dark.svg。 */
  logo_dark_url: string;
  /** 品牌页独立图标；空时用 /brand/logo-icon.svg。 */
  logo_icon_url: string;
  /** 浏览器 favicon 与品牌页 favicon 展示；空时用 /brand/favicon.svg。 */
  favicon_url: string;
  /** Logo 动效开关。 */
  animation_enabled: boolean;
  /** 动效速度（秒/圈，4–30）。 */
  animation_speed_s: number;
  /** 品牌主色 #RRGGBB。 */
  primary_color: string;
  /** 按钮样式：rounded（圆角）/ pill（胶囊）/ square（直角）。 */
  button_style: "rounded" | "pill" | "square";
  /** 圆角大小（px，字符串形式，与后台表单一致）。 */
  radius: string;
  /** 字体：system（系统）/ sans（无衬线）/ serif（衬线）。 */
  font: "system" | "sans" | "serif";
}

/** 品牌主题默认值——与后台 DEFAULT_THEME 完全一致（改一处须同步另一处）。 */
export const DEFAULT_BRAND_THEME: BrandTheme = {
  logo_url: LUMINOUS_LOGO_URL,
  logo_dark_url: "",
  logo_icon_url: "",
  favicon_url: "",
  animation_enabled: true,
  animation_speed_s: 10,
  primary_color: "#6A4FE0",
  button_style: "rounded",
  radius: "12",
  font: "system",
};

/** 内置 Logo 的默认地址：发光款横版 lockup（2026-12-04 全站换发光款）。
 * 存此值（或空、或旧默认 /brand/logo.svg）时前台用发光款，不换图。 */
export const DEFAULT_LOGO_URL = LUMINOUS_LOGO_URL;

/** 允许的 Logo 地址：站内相对路径或 https 外链；拒绝 javascript:/data: 等。 */
export function isSafeLogoUrl(value: string): boolean {
  const v = value.trim();
  if (v === "") return true;
  if (v.startsWith("/")) return !v.startsWith("//");
  try {
    const u = new URL(v);
    return u.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * 解析后台存的 brand_theme JSON（字符串或已解析对象均可）：
 * 逐字段校验清洗，非法/缺失字段回默认值；损坏的 JSON 整体回默认值。
 * 前台与后台（BrandTab）共用同一口径，后台保存的脏数据也进不了前台。
 */
export function parseBrandTheme(raw: unknown): BrandTheme {
  const out: BrandTheme = { ...DEFAULT_BRAND_THEME };
  let obj: Record<string, unknown> | null = null;
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      return out;
    }
  } else if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  }
  if (!obj) return out;
  if (typeof obj.logo_url === "string" && isSafeLogoUrl(obj.logo_url)) {
    out.logo_url = obj.logo_url.trim();
  }
  // 品牌页三张资产地址（G-5）：空 = 用内置静态文件；非空须过安全校验。
  for (const f of ["logo_dark_url", "logo_icon_url", "favicon_url"] as const) {
    if (typeof obj[f] === "string" && isSafeLogoUrl(obj[f])) {
      out[f] = obj[f].trim();
    }
  }
  if (typeof obj.animation_enabled === "boolean") {
    out.animation_enabled = obj.animation_enabled;
  }
  if (typeof obj.animation_speed_s === "number" && Number.isFinite(obj.animation_speed_s)) {
    out.animation_speed_s = Math.min(30, Math.max(4, Math.round(obj.animation_speed_s)));
  } else if (typeof obj.animation_speed_s === "string" && obj.animation_speed_s.trim() !== "") {
    const n = Number(obj.animation_speed_s);
    if (Number.isFinite(n)) out.animation_speed_s = Math.min(30, Math.max(4, Math.round(n)));
  }
  if (typeof obj.primary_color === "string" && /^#[0-9A-Fa-f]{6}$/.test(obj.primary_color.trim())) {
    out.primary_color = obj.primary_color.trim().toUpperCase();
  }
  if (obj.button_style === "rounded" || obj.button_style === "pill" || obj.button_style === "square") {
    out.button_style = obj.button_style;
  }
  if (typeof obj.radius === "string" || typeof obj.radius === "number") {
    const n = Number(obj.radius);
    if (Number.isFinite(n)) out.radius = String(Math.min(32, Math.max(0, Math.round(n))));
  }
  if (obj.font === "system" || obj.font === "sans" || obj.font === "serif") {
    out.font = obj.font;
  }
  return out;
}

/**
 * 前台 Logo 地址（2026-12-04 全站换发光款）：一律返回可用图片地址，永不
 * 返回 null。后台填了非默认的有效地址时返回它；空、默认发光款地址、旧默
 * 认 /brand/logo.svg（生产库历史值）或非法地址时一律回发光款默认地址。
 * 后台「留空用默认 Logo」与预填的默认地址都不改变现有外观（发光款）。
 * （旧口径：空/默认返回 null，前台用内置动态星轨 Logo；2026-12-04 起
 * 内置动态 Logo 仅作 Logo.tsx 的兜底分支保留，不再是默认。）
 */
export function brandCustomLogoUrl(theme: BrandTheme): string {
  const v = theme.logo_url.trim();
  if (v === "" || v === DEFAULT_LOGO_URL || v === LEGACY_DEFAULT_LOGO_URL) return DEFAULT_LOGO_URL;
  return isSafeLogoUrl(v) ? v : DEFAULT_LOGO_URL;
}

/**
 * 品牌页资产地址解析（G-5）：后台配了安全地址用配置值，否则用内置文件。
 * favicon_url 解析后还供根布局 generateMetadata 的 icons 使用（本站无
 * public/favicon.ico，默认即 /brand/favicon.svg，配了则跟随配置）。
 */
export function resolveBrandAssetUrl(configured: string, fallback: string): string {
  const v = configured.trim();
  return v !== "" && isSafeLogoUrl(v) ? v : fallback;
}

/** 读后台品牌主题（system_settings.brand_theme）：无 D1/无键/损坏时回默认。 */
export async function getBrandTheme(db: D1Like | null): Promise<BrandTheme> {
  const raw = await getSetting(db, "brand_theme");
  return parseBrandTheme(raw);
}

/**
 * 同一次服务端渲染内多次调用只查一次 D1（与 getSiteTexts 同口径）。
 * 布局与 Header/Footer 共用它；后台保存后由 settings 写接口 revalidatePath
 * 主动失效布局缓存，下一请求即读到新值。
 */
export const getBrandThemeCached = cache(
  async (db: D1Like | null): Promise<BrandTheme> => getBrandTheme(db),
);

/* ------------------------------------------------------------------ */
/* 语言自适应设置（F 组 2026-11-26，E 组 G2 统一）                       */
/* 唯一事实来源：system_settings.language_settings（JSON，后台          */
/* /admin/content「品牌主题」标签的语言区写入）。语义：                   */
/* - default_locale：无任何语言依据时的根路径重定向目标；                */
/* - auto_adapt：关 = 不看浏览器语言，直接去 default_locale；            */
/* - fallback_locale：浏览器语言不在 enabled_locales 内时的重定向目标；  */
/* - enabled_locales：语言切换器里展示的语言（当前语言即使被停用，       */
/*   用户已保存的手动选择仍优先，不会被强制跳走）。                       */
/* 旧的独立键 default_locale / fallback_locale（lib/d1.ts 曾播种）从未    */
/* 被任何代码读取，是并存混乱的根源：自本轮起不再播种，历史行视为遗留、   */
/* 不再读取；不要再写这两个键。词典缺 key 的回退（zh→zh-CN、其他→en）    */
/* 是另一回事，见 lib/i18n.ts getDictionary，不受本设置影响。             */
/* 语言判定本身仍只按浏览器语言（不用 IP，V3.8 §4.1）；本设置只决定      */
/* “无依据 / 关自适应 / 语言被停用”三种情况下的兜底去向。                */
/* ------------------------------------------------------------------ */

export interface LanguageSettings {
  default_locale: Locale;
  auto_adapt: boolean;
  fallback_locale: Locale;
  enabled_locales: Locale[];
}

/** 语言设置默认值——与后台 DEFAULT_LANG 完全一致（改一处须同步另一处）。 */
export const DEFAULT_LANGUAGE_SETTINGS: LanguageSettings = {
  default_locale: "en",
  auto_adapt: true,
  fallback_locale: "en",
  enabled_locales: ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"],
};

const ALL_LOCALES: Locale[] = [...DEFAULT_LANGUAGE_SETTINGS.enabled_locales];

/** 解析后台存的 language_settings JSON：逐字段校验清洗，非法/缺失回默认。 */
export function parseLanguageSettings(raw: unknown): LanguageSettings {
  const out: LanguageSettings = {
    ...DEFAULT_LANGUAGE_SETTINGS,
    enabled_locales: [...DEFAULT_LANGUAGE_SETTINGS.enabled_locales],
  };
  let obj: Record<string, unknown> | null = null;
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      return out;
    }
  } else if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  }
  if (!obj) return out;
  const isLocaleValue = (v: unknown): v is Locale =>
    typeof v === "string" && (ALL_LOCALES as readonly string[]).includes(v);
  if (isLocaleValue(obj.default_locale)) out.default_locale = obj.default_locale;
  if (isLocaleValue(obj.fallback_locale)) out.fallback_locale = obj.fallback_locale;
  if (typeof obj.auto_adapt === "boolean") out.auto_adapt = obj.auto_adapt;
  if (Array.isArray(obj.enabled_locales)) {
    const list = obj.enabled_locales.filter(isLocaleValue);
    // 至少保留一种语言，否则停用配置无效（回默认全开）。
    if (list.length > 0) out.enabled_locales = [...new Set(list)];
  }
  // 兜底目标本身必须在启用清单内，否则重定向会跳到一个切换器里没有的语言。
  if (!out.enabled_locales.includes(out.default_locale)) {
    out.enabled_locales = [...out.enabled_locales, out.default_locale];
  }
  if (!out.enabled_locales.includes(out.fallback_locale)) {
    out.enabled_locales = [...out.enabled_locales, out.fallback_locale];
  }
  return out;
}

/** 读后台语言自适应设置（system_settings.language_settings）：无 D1/无键/损坏时回默认。 */
export async function getLanguageSettings(db: D1Like | null): Promise<LanguageSettings> {
  const raw = await getSetting(db, "language_settings");
  return parseLanguageSettings(raw);
}

/** 同一次服务端渲染内多次调用只查一次 D1（与 getBrandThemeCached 同口径）。 */
export const getLanguageSettingsCached = cache(
  async (db: D1Like | null): Promise<LanguageSettings> => getLanguageSettings(db),
);

/* ------------------------------------------------------------------ */
/* 布局数据跨请求缓存（页面缓存 2026-12-01，page-cache lane）             */
/* 根布局每请求读 7 次 D1（导航/文案/品牌主题/语言设置/法律标题/浮条      */
/* 设置×2），动态页（评测/应用列表/社区）每次点 tab 都重查。上述原函数    */
/* 一律保留原签名与原行为（测试传内存 D1 依赖它），这里另起一批包装函数：  */
/* 只接可序列化参数（locale / key），D1 在函数内经 getDb() 解析——D1      */
/* 绑定对象不可进 unstable_cache 的缓存键（encodeReply 无法序列化）。     */
/* revalidate 60 与布局自身的 revalidate=60 同口径；标签统一 layout-data，*/
/* 后台写接口 revalidateHome() 内 revalidateTag("layout-data", { expire: 0 }) 立即失效，  */
/* 保存后下一请求即见新值（“改完立即生效”不变；无主动失效时最迟 60 秒）。 */
/* 管理后台与账号页不走这些包装（仍按请求实时读库），登录态不受影响。     */
/* ------------------------------------------------------------------ */

/** 导航项（跨请求 60 秒缓存，layout-data 标签）。 */
export const getCachedNavItems = unstable_cache(
  async (locale: Locale): Promise<NavItem[]> => getNavItems(getDb(), locale),
  ["layout-nav-items"],
  { tags: ["layout-data"], revalidate: 60 },
);

/** 已发布全站文案 Map（跨请求 60 秒缓存，layout-data 标签）。
 * 注意：unstable_cache 会序列化缓存值，Map 序列化后变 {}（JSON 无 Map
 * 口径），Footer 的 siteTexts.get() 会在缓存命中后抛错、全站 500
 * （部署阻塞 1 号，2026-12-02）。故缓存层只存可序列化的
 * [key, value][] 条目，出口处再还原为 Map；缓存键加 v2，避免旧缓存
 * 里的 {} 被读回。 */
const getCachedSiteTextEntries = unstable_cache(
  async (locale: Locale): Promise<[string, string][]> => {
    const m = await getPublishedSiteTexts(getDb(), locale);
    return [...m.entries()];
  },
  ["layout-site-texts-v2"],
  { tags: ["layout-data"], revalidate: 60 },
);

export const getCachedSiteTexts = async (locale: Locale): Promise<SiteTextMap> =>
  new Map(await getCachedSiteTextEntries(locale));

/** 品牌主题（跨请求 60 秒缓存，layout-data 标签）。 */
export const getCachedBrandTheme = unstable_cache(
  async (): Promise<BrandTheme> => getBrandTheme(getDb()),
  ["layout-brand-theme"],
  { tags: ["layout-data"], revalidate: 60 },
);

/** 语言自适应设置（跨请求 60 秒缓存，layout-data 标签）。 */
export const getCachedLanguageSettings = unstable_cache(
  async (): Promise<LanguageSettings> => getLanguageSettings(getDb()),
  ["layout-language-settings"],
  { tags: ["layout-data"], revalidate: 60 },
);

/** 单条系统设置（跨请求 60 秒缓存，layout-data 标签；布局只用它读浮条两键）。 */
export const getCachedSetting = unstable_cache(
  async (key: string): Promise<string | null> => getSetting(getDb(), key),
  ["layout-setting"],
  { tags: ["layout-data"], revalidate: 60 },
);
