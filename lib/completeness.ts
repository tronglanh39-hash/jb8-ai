/**
 * JB8.ai — 发布流程多语言完整性检查（后台深化，2026-11-26）。
 *
 * 规则：后台发布任何内容（平台、文章、公告、广告、奖励）时，先算十语言
 * 覆盖情况；缺语言时在发布界面明确列出缺哪些语言（警告清单），
 * 不允许悄悄发布后前台显示中文。
 *
 * 口径：“齐全”指该语言有一行已发布内容且必填字段非空。
 * “缺失”只在该内容至少有一种语言已齐全时才报——如果十种语言全空，
 * 属于“未填写任何语言”，不报缺失清单（由必填校验拦截）。
 */
import { LOCALES, type Locale } from "./i18n";
import type { D1Like } from "./d1";

export const REQUIRED_LOCALES: readonly Locale[] = LOCALES;

/** present = 已齐全的语言集合；返回缺失语言（仅当至少一种语言齐全时）。 */
export function missingLocales(present: Iterable<string>): Locale[] {
  const have = new Set(present);
  if (have.size === 0) return [];
  return LOCALES.filter((l) => !have.has(l));
}

export interface LocaleCompleteness {
  complete: Locale[];
  missing: Locale[];
  /** 有行但必填字段不全的语言 → 缺的字段名（供发布界面逐条提示）。 */
  incomplete: Partial<Record<Locale, string[]>>;
}

function buildCompleteness(
  complete: Locale[],
  incomplete: Partial<Record<Locale, string[]>>,
): LocaleCompleteness {
  return { complete, missing: missingLocales(complete), incomplete };
}

export interface PlatformCompleteness {
  platform_id: string;
  translations: LocaleCompleteness;
  rewards: LocaleCompleteness;
  faqs: LocaleCompleteness;
  announcements: LocaleCompleteness;
  /** 四组全部无缺失（空组不计入：如全站无公告则公告组不报缺）。 */
  allComplete: boolean;
  /** 给发布界面直接展示的警告清单（中文）。 */
  warnings: string[];
}

/**
 * 某平台四组内容的多语言完整性（D1 实测）。
 * translations 齐全 = status='published' 且 name 与 description 非空；
 * rewards 齐全 = status 为四种公开状态之一（published / pending_verification /
 *   ended / no_activity，见 lib/rewards.ts PUBLIC_REWARD_STATUSES）且 title 与
 *   body 非空；草稿不算齐全；
 * faqs / announcements 齐全 = 该语言至少 1 条 status='published' 的条目。
 */
export async function platformCompleteness(db: D1Like, platformId: string): Promise<PlatformCompleteness> {
  const { results: tr } = await db
    .prepare("SELECT locale, name, description, status FROM platform_translations WHERE platform_id = ?")
    .bind(platformId)
    .all<{ locale: string; name: string; description: string; status: string }>();
  const trComplete: Locale[] = [];
  const trIncomplete: Partial<Record<Locale, string[]>> = {};
  for (const r of tr) {
    const missingFields: string[] = [];
    if (!r.name.trim()) missingFields.push("name");
    if (!r.description.trim()) missingFields.push("description");
    if (r.status !== "published") missingFields.push("status=published");
    if (missingFields.length === 0) trComplete.push(r.locale as Locale);
    else trIncomplete[r.locale as Locale] = missingFields;
  }

  const { results: rw } = await db
    .prepare("SELECT locale, title, body, status FROM platform_rewards WHERE platform_id = ?")
    .bind(platformId)
    .all<{ locale: string; title: string; body: string; status: string }>();
  const rwComplete: Locale[] = [];
  const rwIncomplete: Partial<Record<Locale, string[]>> = {};
  // 奖励齐全 = 四种公开状态之一且 title/body 非空（待核实/已结束/无公开活动
  // 同样是已公开的诚实内容，不算缺失；只有草稿才报未完成）。
  const PUBLIC_REWARD = new Set(["published", "pending_verification", "ended", "no_activity"]);
  for (const r of rw) {
    const missingFields: string[] = [];
    if (!r.title.trim()) missingFields.push("title");
    if (!r.body.trim()) missingFields.push("body");
    if (!PUBLIC_REWARD.has(r.status)) missingFields.push("status=未公开");
    if (missingFields.length === 0) rwComplete.push(r.locale as Locale);
    else rwIncomplete[r.locale as Locale] = missingFields;
  }

  const countComplete = async (table: string): Promise<Locale[]> => {
    const { results } = await db
      .prepare(`SELECT locale, COUNT(*) AS n FROM ${table} WHERE platform_id = ? AND status = 'published' GROUP BY locale`)
      .bind(platformId)
      .all<{ locale: string; n: number }>();
    return results.filter((r) => r.n > 0).map((r) => r.locale as Locale);
  };
  const faqComplete = await countComplete("platform_faqs");
  const annComplete = await countComplete("platform_announcements");

  const translations = buildCompleteness(trComplete, trIncomplete);
  const rewards = buildCompleteness(rwComplete, rwIncomplete);
  const faqs = buildCompleteness(faqComplete, {});
  const announcements = buildCompleteness(annComplete, {});

  const warnings: string[] = [];
  const pushWarnings = (label: string, c: LocaleCompleteness) => {
    if (c.missing.length > 0) warnings.push(`${label}缺语言：${c.missing.join("、")}（前台这些语言将回退英文并标注机器翻译）`);
    for (const [loc, fields] of Object.entries(c.incomplete)) {
      warnings.push(`${label} ${loc} 未完成：缺 ${fields.join("、")}`);
    }
  };
  pushWarnings("平台翻译", translations);
  pushWarnings("奖励信息", rewards);
  pushWarnings("FAQ", faqs);
  pushWarnings("平台公告", announcements);

  const allComplete =
    translations.missing.length === 0 &&
    rewards.missing.length === 0 &&
    faqs.missing.length === 0 &&
    announcements.missing.length === 0 &&
    Object.keys(translations.incomplete).length === 0 &&
    Object.keys(rewards.incomplete).length === 0;
  return { platform_id: platformId, translations, rewards, faqs, announcements, allComplete, warnings };
}

/**
 * 文章（cms_article_translations）完整性：齐全 = status='published' 且 h1 与
 * body_markdown 非空（与旧 article_translations 的 title/body 口径对齐）。
 * 未完成提示另含 seo_title / meta_description 缺失（仅作提示，不计入齐全判定，
 * 避免与翻译 PUT 的 validateSeo 校验重复计算、口径打架）。
 * 合并后唯一表（2026-11-28，旧 articles / article_translations 已并入 cms_*）。
 */
export async function articleCompleteness(db: D1Like, articleId: string): Promise<LocaleCompleteness> {
  const { results } = await db
    .prepare("SELECT locale, seo_title, meta_description, h1, body_markdown, status FROM cms_article_translations WHERE article_id = ?")
    .bind(articleId)
    .all<{ locale: string; seo_title: string; meta_description: string; h1: string; body_markdown: string; status: string }>();
  const complete: Locale[] = [];
  const incomplete: Partial<Record<Locale, string[]>> = {};
  for (const r of results) {
    const missingFields: string[] = [];
    if (!r.h1.trim()) missingFields.push("h1");
    if (!r.body_markdown.trim()) missingFields.push("body_markdown");
    if (r.status !== "published") missingFields.push("status=published");
    if (!r.seo_title.trim()) missingFields.push("seo_title");
    if (!r.meta_description.trim()) missingFields.push("meta_description");
    if (r.status === "published" && r.h1.trim() && r.body_markdown.trim()) complete.push(r.locale as Locale);
    else incomplete[r.locale as Locale] = missingFields;
  }
  return buildCompleteness(complete, incomplete);
}
