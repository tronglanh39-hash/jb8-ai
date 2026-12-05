/**
 * JB8.ai 资讯主题频道 — 唯一事实来源（2026-12-02，migration-077）。
 *
 * 规则（CTO 细则 + 用户“交互不换”约束）：
 * - 分类定义只活在 DB 表 cms_categories 里，后台可增/改/停用/排序，
 *   前台只读配置、不写死。DEFAULT_CHANNELS 只是旧库/无库时的回退
 *   （与 migration-038 的旧列回退同一口径），不是第二份定义。
 * - 共用模块只许一个：频道定义、标签解析、module↔频道映射、后台
 *   列表（含使用计数）全在本文件，前台/后台/API 都调这里，不许各抄一份。
 * - 交互不换：chips 点击、?category= 参数、分页、SSE/轮询行为一律
 *   保持原样；本模块只改“分类是什么、叫什么、从哪来”。
 *
 * 频道（主题频道，2026-12-02 定）：
 *   casino 加密赌场 / exchange 交易所 / dex DEX / web3 Web3 /
 *   news 资讯 / tutorial 教程 / security 防骗 / community 社区精选 /
 *   announcements 站内公告 / legal 法律页（is_public=0，不进前台）。
 * 去重：旧 cex-review 与 exchange-review 合并为 exchange。
 * 动态同一套口径：evaluation_updates.module betting→casino、
 * cex→exchange、dex→dex（其余频道无动态）。
 */
import type { D1Like } from "./d1";
import { CMS_CATEGORIES, CMS_PUBLIC_CATEGORIES } from "./cms-articles";

/** 频道标签的 10 个语言（与 LOCALES 同序同值）。 */
export const CHANNEL_LOCALES = [
  "zh-CN",
  "zh-TW",
  "en",
  "ko",
  "ja",
  "ar",
  "th",
  "es",
  "fr",
  "ru",
] as const;

export interface ArticleChannel {
  slug: string;
  /** 语言 → 标签（十语种；缺失时按 locale → en → zh-CN 回退，见 channelLabel）。 */
  labels: Record<string, string>;
  sortOrder: number;
  isActive: boolean;
  isPublic: boolean;
}

function labels(
  zhCN: string,
  zhTW: string,
  en: string,
  ko: string,
  ja: string,
  ar: string,
  th: string,
  es: string,
  fr: string,
  ru: string,
): Record<string, string> {
  return {
    "zh-CN": zhCN,
    "zh-TW": zhTW,
    en,
    ko,
    ja,
    ar,
    th,
    es,
    fr,
    ru,
  };
}

/**
 * 种子频道（与 migration-077 的 seed 一致）。只在 cms_categories 表
 * 不存在（旧库/本地无库）时作回退；表存在时以表为准，哪怕表是空的
 *（空表 = 管理员的明确状态，不用种子掩盖）。
 */
export const DEFAULT_CHANNELS: ArticleChannel[] = [
  { slug: "casino", labels: labels("加密赌场", "加密賭場", "Crypto Casino", "암호화폐 카지노", "暗号資産カジノ", "كازينو العملات المشفرة", "คาสิโนคริปโต", "Casino cripto", "Casino crypto", "Криптоказино"), sortOrder: 10, isActive: true, isPublic: true },
  { slug: "exchange", labels: labels("交易所", "交易所", "Exchange", "거래소", "取引所", "منصة التداول", "เอ็กซ์เชนจ์", "Exchange", "Exchange", "Биржа"), sortOrder: 20, isActive: true, isPublic: true },
  { slug: "dex", labels: labels("DEX", "DEX", "DEX", "DEX", "DEX", "DEX", "DEX", "DEX", "DEX", "DEX"), sortOrder: 30, isActive: true, isPublic: true },
  { slug: "web3", labels: labels("Web3", "Web3", "Web3", "Web3", "Web3", "Web3", "Web3", "Web3", "Web3", "Web3"), sortOrder: 40, isActive: true, isPublic: true },
  { slug: "news", labels: labels("资讯", "資訊", "News", "뉴스", "ニュース", "أخبار", "ข่าวสาร", "Noticias", "Actualités", "Новости"), sortOrder: 50, isActive: true, isPublic: true },
  { slug: "tutorial", labels: labels("教程", "教學", "Tutorials", "튜토리얼", "チュートリアル", "دروس تعليمية", "บทเรียน", "Tutoriales", "Tutoriels", "Руководства"), sortOrder: 60, isActive: true, isPublic: true },
  { slug: "security", labels: labels("防骗", "防騙", "Anti-Scam", "사기 예방", "詐欺防止", "مكافحة الاحتيال", "ป้องกันการหลอกลวง", "Antiestafa", "Anti-arnaque", "Антимошенничество"), sortOrder: 70, isActive: true, isPublic: true },
  { slug: "community", labels: labels("社区精选", "社區精選", "Community Picks", "커뮤니티 추천", "コミュニティ特集", "مختارات المجتمع", "คัดสรรจากชุมชน", "Selección de la comunidad", "Sélection communautaire", "Выбор сообщества"), sortOrder: 80, isActive: true, isPublic: true },
  { slug: "announcements", labels: labels("站内公告", "站內公告", "Announcements", "공지사항", "お知らせ", "إعلانات الموقع", "ประกาศ", "Anuncios", "Annonces", "Объявления"), sortOrder: 90, isActive: true, isPublic: true },
  { slug: "legal", labels: labels("法律页", "法律頁", "Legal", "법률", "法務情報", "معلومات قانونية", "ข้อมูลทางกฎหมาย", "Legal", "Mentions légales", "Правовая информация"), sortOrder: 100, isActive: true, isPublic: false },
];

function parseLabels(raw: unknown): Record<string, string> {
  if (typeof raw !== "string" || !raw) return {};
  try {
    const v: unknown = JSON.parse(raw);
    if (v === null || typeof v !== "object" || Array.isArray(v)) return {};
    const out: Record<string, string> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (typeof val === "string" && val.trim() !== "") out[k] = val.trim();
    }
    return out;
  } catch {
    return {};
  }
}

interface ChannelRow {
  slug: string;
  labels_json: string | null;
  sort_order: number | null;
  is_active: number | null;
  is_public: number | null;
}

function normalizeChannelRow(row: ChannelRow): ArticleChannel {
  return {
    slug: String(row.slug),
    labels: parseLabels(row.labels_json),
    sortOrder: typeof row.sort_order === "number" ? row.sort_order : 0,
    isActive: row.is_active !== 0,
    isPublic: row.is_public !== 0,
  };
}

/** 频道 slug：小写字母/数字，连字符分隔（URL 参数用，不含下划线），与标签同口径。 */
export function isCategorySlug(s: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
}

/**
 * 校验 labels：须为对象、键须为 10 语言之一、值须为字符串；英文名必填
 *（英文是前台回退语言，无英文名时回退链断裂）。返回清洗后的名称表。
 * 管理端两路由（新建 / 编辑）共用，不另抄一份。
 */
export function parseCategoryLabels(
  input: unknown,
): { labels: Record<string, string>; error?: string } {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return { labels: {}, error: "labels 须为对象（按语言：{ locale: 名称 }）" };
  }
  const labels: Record<string, string> = {};
  for (const [locale, value] of Object.entries(input as Record<string, unknown>)) {
    if (!(CHANNEL_LOCALES as readonly string[]).includes(locale)) {
      return { labels: {}, error: `未知语言：${locale}` };
    }
    if (typeof value !== "string") {
      return { labels: {}, error: `名称须为字符串：${locale}` };
    }
    const v = value.trim();
    if (v) labels[locale] = v;
  }
  if (!labels.en) return { labels: {}, error: "英文名称（en）必填，它是前台回退语言" };
  return { labels };
}

/** 读全部频道（按 sort_order）：表不存在/无库时回退 DEFAULT_CHANNELS。 */
export async function getArticleChannels(
  db: D1Like | null | undefined,
): Promise<ArticleChannel[]> {
  if (!db) return DEFAULT_CHANNELS;
  try {
    const r = await db
      .prepare(
        "SELECT slug, labels_json, sort_order, is_active, is_public FROM cms_categories ORDER BY sort_order ASC, slug ASC",
      )
      .all<ChannelRow>();
    return r.results.map(normalizeChannelRow);
  } catch {
    return DEFAULT_CHANNELS;
  }
}

/** 前台可见频道：启用且公开（legal 的 is_public=0，永不进前台列表）。 */
export function publicChannels(channels: ArticleChannel[]): ArticleChannel[] {
  return channels.filter((c) => c.isActive && c.isPublic);
}

/** 频道标签：locale → en → zh-CN → slug（永不返回空字符串）。 */
export function channelLabel(
  channels: ArticleChannel[],
  slug: string,
  locale: string,
): string {
  const ch = channels.find((c) => c.slug === slug);
  const labels = ch?.labels ?? {};
  return labels[locale] || labels.en || labels["zh-CN"] || slug;
}

/** slug → 当前语言标签（首页/文章列表的眉标与 chips 共用）。 */
export function channelLabelsBySlug(
  channels: ArticleChannel[],
  locale: string,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of channels) out[c.slug] = channelLabel(channels, c.slug, locale);
  return out;
}

/** 平台动态 module → 资讯频道（文章与动态同一套分类口径）。 */
export const MODULE_TO_CHANNEL: Record<string, string> = {
  betting: "casino",
  cex: "exchange",
  dex: "dex",
};

/** 资讯频道 → 平台动态 module（频道筛选动态时用；无对应 module 返回 null）。 */
export const CHANNEL_TO_MODULE: Record<string, string> = {
  casino: "betting",
  exchange: "cex",
  dex: "dex",
};

export function updateModuleToChannel(module: string): string | null {
  return MODULE_TO_CHANNEL[module] ?? null;
}

export function channelToUpdateModule(channel: string): string | null {
  return CHANNEL_TO_MODULE[channel] ?? null;
}

export interface AdminCategory extends ArticleChannel {
  /** 引用该频道的文章数（全部状态，含草稿/已删外的行）。 */
  usageCount: number;
  articleSlugs: string[];
}

/**
 * 后台分类列表（含使用计数）。表不存在时抛错（调用方按 tags 的
 * TAG_TABLE_MISSING 口径返回明确提示，不裸 500）。
 */
export async function listCategoriesAdmin(db: D1Like): Promise<AdminCategory[]> {
  const r = await db
    .prepare(
      "SELECT slug, labels_json, sort_order, is_active, is_public FROM cms_categories ORDER BY sort_order ASC, slug ASC",
    )
    .all<ChannelRow>();
  const channels = r.results.map(normalizeChannelRow);
  let usage = new Map<string, { n: number; slugs: string[] }>();
  try {
    const u = await db
      .prepare("SELECT category, slug FROM cms_articles WHERE deleted_at IS NULL")
      .all<{ category: string; slug: string }>();
    for (const row of u.results) {
      const cur = usage.get(row.category) ?? { n: 0, slugs: [] };
      cur.n += 1;
      cur.slugs.push(row.slug);
      usage.set(row.category, cur);
    }
  } catch {
    usage = new Map();
  }
  return channels.map((c) => {
    const u = usage.get(c.slug) ?? { n: 0, slugs: [] };
    return { ...c, usageCount: u.n, articleSlugs: u.slugs };
  });
}

/** 各频道已发布文章数（/articles chips 的计数；表/库缺失返回 {}）。 */
export async function getArticleCategoryCounts(
  db: D1Like | null | undefined,
): Promise<Record<string, number>> {
  if (!db) return {};
  try {
    const r = await db
      .prepare(
        "SELECT category, COUNT(*) AS n FROM cms_articles WHERE status = 'published' AND deleted_at IS NULL GROUP BY category",
      )
      .all<{ category: string; n: number }>();
    const out: Record<string, number> = {};
    for (const row of r.results) out[String(row.category)] = row.n;
    return out;
  } catch {
    return {};
  }
}

/**
 * 写操作（新建/编辑/导入文章）可用的分类 slug：
 * cms_categories 存在时取 is_active=1 的行；表不存在（旧库/内存测试库）
 * 时回退旧 CMS_CATEGORIES，保证旧数据与既有测试不断。
 */
export async function getArticleCategorySlugsForValidation(
  db: D1Like | null | undefined,
): Promise<string[]> {
  if (!db) return [...CMS_CATEGORIES];
  try {
    const r = await db
      .prepare("SELECT slug FROM cms_categories WHERE is_active = 1")
      .all<{ slug: string }>();
    if (r.results.length > 0) return r.results.map((x) => String(x.slug));
    return [];
  } catch {
    return [...CMS_CATEGORIES];
  }
}

/**
 * 前台公开分类 slug：启用且公开的行；表不存在时回退旧
 * CMS_PUBLIC_CATEGORIES（legal 排除在外，同一口径）。
 */
export async function getPublicArticleCategorySlugs(
  db: D1Like | null | undefined,
): Promise<string[]> {
  if (!db) return [...CMS_PUBLIC_CATEGORIES];
  try {
    const r = await db
      .prepare("SELECT slug FROM cms_categories WHERE is_active = 1 AND is_public = 1")
      .all<{ slug: string }>();
    if (r.results.length > 0) return r.results.map((x) => String(x.slug));
    return [];
  } catch {
    return [...CMS_PUBLIC_CATEGORIES];
  }
}
