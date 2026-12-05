"use client";

/**
 * 文章 CMS — 新建/编辑共用表单（文章字段 + 单语言翻译版本）。
 * 正文为 Markdown 文本域（body_markdown）；FAQ 与内外链用结构化文本输入，
 * 保存时转 JSON；图片目前只填 URL（本站无上传接口，与平台 Logo 一致）。
 */
import { useEffect, useState } from "react";
import { api, Area, Field, SelectField } from "../client";
import ImageUploader from "@/components/ImageUploader";
import { CMS_CATEGORIES, CMS_CATEGORY_LABELS, BRAND_LINK_KEYS, type BrandLinkKey } from "@/lib/cms-articles";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

export const CMS_LOCALES = ["zh-CN", "zh-TW", "en", "ja", "ko", "es", "ar", "th", "fr"];
/** 下拉选项由 lib/cms-articles.ts 的 CMS_CATEGORIES 派生（合并后 9 值，含站内公告/法律页）。 */
export const CMS_CATEGORY_OPTIONS = CMS_CATEGORIES.map((value) => ({ value, label: CMS_CATEGORY_LABELS[value] }));

export interface CategoryOption {
  value: string;
  label: string;
}

interface CategoryAdminItem {
  slug: string;
  labels: Record<string, string>;
  sortOrder: number;
  isActive: boolean;
  isPublic: boolean;
  usageCount: number;
}

/**
 * 分类下拉选项（2026-12-02，migration-077）：客户端读
 * /api/admin/cms-categories（后台可管的频道，中文名优先、缺中文回退英文），
 * 失败时（旧库/077 未部署）回退旧 CMS_CATEGORY_OPTIONS。
 * 供 ArticleForm 与文章列表页共用，不另抄一份。
 */
export function useCategoryOptions(): { options: CategoryOption[]; labels: Record<string, string> } {
  const [options, setOptions] = useState<CategoryOption[]>(CMS_CATEGORY_OPTIONS);
  const [labels, setLabels] = useState<Record<string, string>>(
    Object.fromEntries(CMS_CATEGORY_OPTIONS.map((o) => [o.value, o.label])),
  );
  useEffect(() => {
    let alive = true;
    api<{ items: CategoryAdminItem[] }>("/api/admin/cms-categories")
      .then((d) => {
        if (!alive) return;
        const items = d.items;
        setOptions(items.map((c) => ({ value: c.slug, label: c.labels["zh-CN"] || c.labels.en || c.slug })));
        setLabels(Object.fromEntries(items.map((c) => [c.slug, c.labels["zh-CN"] || c.labels.en || c.slug])));
      })
      .catch(() => {
        // 旧库/未部署时保持旧下拉，不阻塞表单。
      });
    return () => {
      alive = false;
    };
  }, []);
  return { options, labels };
}
/** 品牌链接键（专题五家；标签与前端组约定一致）。 */
export const BRAND_LINK_LABELS: Record<BrandLinkKey, string> = {
  m88: "M88",
  bk8: "BK8",
  fun88: "FUN88",
  pinnacle: "Pinnacle 平博",
  mk: "MK体育",
};

export interface ArticleFormValue {
  slug: string;
  category: string;
  author: string;
  /** 专题扩展（migration-038）：编辑署名。 */
  editor: string;
  /** 专题扩展：五家官网公开链接（后台可编辑；用户后续换推广链接走同一入口）。 */
  brand_links: Partial<Record<BrandLinkKey, string>>;
  /** 专题扩展：相关文章 slug，逗号分隔。 */
  related_articles: string;
  /** 专题扩展：更新记录，每行 YYYY-MM-DD|说明。 */
  update_log: string;
  featured_image: string;
  image_alt: string;
  affiliate_disclosure: string;
  risk_disclosure: string;
  platform_card_slug: string;
  scheduled_at: string;
  expires_at: string;
}

export interface TranslationFormValue {
  locale: string;
  seo_title: string;
  meta_description: string;
  h1: string;
  /** 专题扩展（migration-038）：副标题。 */
  subtitle: string;
  /** 专题扩展：赞助图片，每行 brand|image_url|caption|source_url|license_status。 */
  sponsor_images: string;
  body_markdown: string;
  keywords: string;
  longtail: string;
  search_intent: string;
  faq: string;
  internal_links: string;
  external_sources: string;
  status: string;
}

export const EMPTY_ARTICLE: ArticleFormValue = {
  slug: "",
  category: "news",
  author: "JB8.ai 编辑部",
  editor: "",
  brand_links: { m88: "", bk8: "", fun88: "", pinnacle: "", mk: "" },
  related_articles: "",
  update_log: "",
  featured_image: "",
  image_alt: "",
  affiliate_disclosure: "",
  risk_disclosure: "",
  platform_card_slug: "",
  scheduled_at: "",
  expires_at: "",
};

export const EMPTY_TRANSLATION: TranslationFormValue = {
  locale: "zh-CN",
  seo_title: "",
  meta_description: "",
  h1: "",
  subtitle: "",
  sponsor_images: "",
  body_markdown: "",
  keywords: "",
  longtail: "",
  search_intent: "",
  faq: "",
  internal_links: "",
  external_sources: "",
  status: "draft",
};

function faqToText(faq: Array<{ q: string; a: string }>): string {
  return faq.map((f) => `${f.q}\n${f.a}`).join("\n---\n");
}

function textToFaq(text: string): Array<{ q: string; a: string }> {
  return text
    .split("\n---\n")
    .map((block) => {
      const lines = block.split("\n").map((s) => s.trim()).filter(Boolean);
      return { q: lines[0] ?? "", a: lines.slice(1).join(" ") };
    })
    .filter((f) => f.q || f.a);
}

function linksToText(links: Array<Record<string, string>>, labelKey: string): string {
  return links.map((l) => `${l[labelKey] ?? ""}|${l.url ?? ""}`).join("\n");
}

function textToLinks(text: string, labelKey: string): Array<Record<string, string>> {
  return text
    .split("\n")
    .map((line) => {
      const [label, ...rest] = line.split("|");
      return { [labelKey]: (label ?? "").trim(), url: rest.join("|").trim() };
    })
    .filter((l) => l[labelKey] || l.url);
}

/** 更新记录：[{date, note}] ↔ 每行 "YYYY-MM-DD|说明"。 */
export function updateLogToText(entries: Array<{ date: string; note: string }>): string {
  return entries.map((e) => `${e.date}|${e.note}`).join("\n");
}

export function textToUpdateLog(text: string): Array<{ date: string; note: string }> {
  return text
    .split("\n")
    .map((line) => {
      const [date, ...rest] = line.split("|");
      return { date: (date ?? "").trim(), note: rest.join("|").trim() };
    })
    .filter((e) => e.date || e.note);
}

/** 赞助图片：[{brand, image_url, caption, source_url, license_status}] ↔ 每行 5 段 | 分隔。 */
export function sponsorImagesToText(images: Array<Record<string, string>>): string {
  return images
    .map((im) => [im.brand ?? "", im.image_url ?? "", im.caption ?? "", im.source_url ?? "", im.license_status ?? "pending"].join("|"))
    .join("\n");
}

export function textToSponsorImages(text: string): Array<Record<string, string>> {
  return text
    .split("\n")
    .map((line) => {
      const [brand = "", image_url = "", caption = "", source_url = "", license_status = "pending"] = line.split("|");
      return {
        brand: brand.trim(),
        image_url: image_url.trim(),
        caption: caption.trim(),
        source_url: source_url.trim(),
        license_status: (license_status.trim() || "pending") as string,
      };
    })
    .filter((im) => im.brand || im.image_url);
}

function parseJsonField(v: unknown): Record<string, unknown> {
  if (typeof v !== "string") return {};
  try {
    const parsed: unknown = JSON.parse(v);
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function parseJsonArrayField(v: unknown): Array<Record<string, string>> {
  if (typeof v !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(v);
    return Array.isArray(parsed) ? (parsed as Array<Record<string, string>>) : [];
  } catch {
    return [];
  }
}

/** 后台详情行 → 文章表单值（含专题扩展字段；缺列的旧库行走默认值）。 */
export function articleFromRow(row: Record<string, unknown>): ArticleFormValue {
  const links = parseJsonField(row.brand_links_json);
  const brand_links: Partial<Record<BrandLinkKey, string>> = {};
  for (const k of BRAND_LINK_KEYS) brand_links[k] = typeof links[k] === "string" ? (links[k] as string) : "";
  return {
    slug: String(row.slug ?? ""),
    category: String(row.category ?? "news"),
    author: String(row.author ?? ""),
    editor: String(row.editor ?? ""),
    brand_links,
    related_articles: parseJsonArrayField(row.related_articles_json).map((s) => String(s)).join("，"),
    update_log: updateLogToText(
      parseJsonArrayField(row.update_log_json).map((e) => ({ date: String(e.date ?? ""), note: String(e.note ?? "") })),
    ),
    featured_image: String(row.featured_image ?? ""),
    image_alt: String(row.image_alt ?? ""),
    affiliate_disclosure: String(row.affiliate_disclosure ?? ""),
    risk_disclosure: String(row.risk_disclosure ?? ""),
    platform_card_slug: String(row.platform_card_slug ?? ""),
    scheduled_at: String(row.scheduled_at ?? ""),
    expires_at: String(row.expires_at ?? ""),
  };
}

/** 文章表单值 → API 请求体（相关文章转 slug 数组，更新记录转结构化数组）。 */
export function articleToPayload(a: ArticleFormValue) {
  return {
    ...a,
    related_articles: a.related_articles.split(/[,，、\n]/).map((s) => s.trim()).filter(Boolean),
    update_log: textToUpdateLog(a.update_log),
  };
}

export function translationFromRow(row: Record<string, unknown>): TranslationFormValue {
  const parse = (v: unknown): Array<Record<string, string>> => {
    if (typeof v !== "string") return [];
    try {
      const parsed: unknown = JSON.parse(v);
      return Array.isArray(parsed) ? (parsed as Array<Record<string, string>>) : [];
    } catch {
      return [];
    }
  };
  return {
    locale: String(row.locale ?? "zh-CN"),
    seo_title: String(row.seo_title ?? ""),
    meta_description: String(row.meta_description ?? ""),
    h1: String(row.h1 ?? ""),
    subtitle: String(row.subtitle ?? ""),
    sponsor_images: sponsorImagesToText(parse(row.sponsor_images_json)),
    body_markdown: String(row.body_markdown ?? ""),
    keywords: parse(row.keywords_json).map((k) => String(k)).join("，"),
    longtail: parse(row.longtail_json).map((k) => String(k)).join("，"),
    search_intent: String(row.search_intent ?? ""),
    faq: faqToText(parse(row.faq_json).map((f) => ({ q: String(f.q ?? ""), a: String(f.a ?? "") }))),
    internal_links: linksToText(parse(row.internal_links_json), "text"),
    external_sources: linksToText(parse(row.external_sources_json), "title"),
    status: String(row.status ?? "draft"),
  };
}

export function translationToPayload(t: TranslationFormValue) {
  const splitWords = (s: string) => s.split(/[,，、\n]/).map((x) => x.trim()).filter(Boolean);
  return {
    locale: t.locale,
    seo_title: t.seo_title,
    meta_description: t.meta_description,
    h1: t.h1,
    subtitle: t.subtitle,
    sponsor_images: textToSponsorImages(t.sponsor_images),
    body_markdown: t.body_markdown,
    keywords: splitWords(t.keywords),
    longtail: splitWords(t.longtail),
    search_intent: t.search_intent,
    faq: textToFaq(t.faq),
    internal_links: textToLinks(t.internal_links, "text"),
    external_sources: textToLinks(t.external_sources, "title"),
    status: t.status,
  };
}

/** 保存翻译版本（PUT），返回错误文本（空 = 成功）。 */
export async function saveTranslation(articleId: string, t: TranslationFormValue): Promise<string> {
  try {
    await api(`/api/admin/cms-articles/${articleId}/translations`, {
      method: "PUT",
      body: JSON.stringify(translationToPayload(t)),
    });
    return "";
  } catch (e) {
    return e instanceof Error ? e.message : getAdminDict(resolveAdminLocale()).articleForm.saveTranslationFailed;
  }
}

export default function ArticleForm({
  article, setArticle, translation, setTranslation, onLocaleChange,
}: {
  article: ArticleFormValue;
  setArticle: (v: ArticleFormValue) => void;
  translation: TranslationFormValue;
  setTranslation: (v: TranslationFormValue) => void;
  /** 切换语言时先加载该语言已保存的行（编辑页用；新建页不传）。 */
  onLocaleChange?: (locale: string) => void;
}) {
  const t = getAdminDict(resolveAdminLocale()).articleForm;
  const uploadLabels = getAdminDict(resolveAdminLocale()).imageUploader;
  // 分类下拉：读后台频道（失败回退旧分类）。
  const { options: categoryOptions } = useCategoryOptions();
  return (
    <div className="space-y-4 p-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Slug" value={article.slug} onChange={(v) => setArticle({ ...article, slug: v })} placeholder={t.slugPlaceholder} required hint={t.slugHint} />
        <SelectField label={t.category} value={article.category} onChange={(v) => setArticle({ ...article, category: v })} options={categoryOptions} />
        <Field label={t.author} value={article.author} onChange={(v) => setArticle({ ...article, author: v })} />
        <Field label={t.editor} value={article.editor} onChange={(v) => setArticle({ ...article, editor: v })} hint={t.editorHint} />
        <Field label={t.platformCardSlug} value={article.platform_card_slug} onChange={(v) => setArticle({ ...article, platform_card_slug: v })} placeholder={t.platformCardSlugPlaceholder} />
        <Field label={t.relatedArticles} value={article.related_articles} onChange={(v) => setArticle({ ...article, related_articles: v })} placeholder={t.relatedPlaceholder} />
        <Field label={t.featuredImage} value={article.featured_image} onChange={(v) => setArticle({ ...article, featured_image: v })} placeholder={t.featuredImagePlaceholder} hint={t.featuredImageHint} />
        <div>
          <p className="mb-1.5 text-sm font-medium text-zinc-200">{t.uploadTitle}</p>
          <ImageUploader
            purpose="article"
            value={article.featured_image ? [article.featured_image] : []}
            onChange={(next) => setArticle({ ...article, featured_image: next[0] ?? "" })}
            labels={uploadLabels}
            maxFiles={1}
          />
        </div>
        <Field label={t.imageAlt} value={article.image_alt} onChange={(v) => setArticle({ ...article, image_alt: v })} hint={t.imageAltHint} />
        <Field label={t.scheduledAt} value={article.scheduled_at} onChange={(v) => setArticle({ ...article, scheduled_at: v })} placeholder={t.scheduledPlaceholder} hint={t.scheduledHint} />
        <Field label={t.expiresAt} value={article.expires_at} onChange={(v) => setArticle({ ...article, expires_at: v })} placeholder={t.expiresPlaceholder} />
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-zinc-300">{t.brandLinksTitle}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          {BRAND_LINK_KEYS.map((k) => (
            <Field
              key={k}
              label={BRAND_LINK_LABELS[k]}
              value={article.brand_links[k] ?? ""}
              onChange={(v) => setArticle({ ...article, brand_links: { ...article.brand_links, [k]: v } })}
              placeholder="https://…"
            />
          ))}
        </div>
      </div>
      <Area label={t.updateLog} value={article.update_log} onChange={(v) => setArticle({ ...article, update_log: v })} rows={3} placeholder={t.updateLogPlaceholder} />
      <Area label={t.affiliateDisclosure} value={article.affiliate_disclosure} onChange={(v) => setArticle({ ...article, affiliate_disclosure: v })} rows={2} placeholder={t.affiliatePlaceholder} />
      <Area label={t.riskDisclosure} value={article.risk_disclosure} onChange={(v) => setArticle({ ...article, risk_disclosure: v })} rows={2} placeholder={t.riskPlaceholder} />
      <hr className="border-white/10" />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label={t.locale} value={translation.locale} onChange={(v) => { if (onLocaleChange) onLocaleChange(v); else setTranslation({ ...translation, locale: v }); }} options={CMS_LOCALES.map((l) => ({ value: l, label: l }))} />
        <SelectField label={t.status} value={translation.status} onChange={(v) => setTranslation({ ...translation, status: v })} options={[{ value: "draft", label: t.statusLabels.draft }, { value: "reviewed", label: t.statusLabels.reviewed }, { value: "published", label: t.statusLabels.published }]} hint={t.statusHint} />
        <Field label={t.seoTitle} value={translation.seo_title} onChange={(v) => setTranslation({ ...translation, seo_title: v })} hint={t.seoTitleHint} />
        <Field label="H1" value={translation.h1} onChange={(v) => setTranslation({ ...translation, h1: v })} hint={t.requiredHint} />
        <Field label={t.subtitle} value={translation.subtitle} onChange={(v) => setTranslation({ ...translation, subtitle: v })} hint={t.subtitleHint} />
      </div>
      <Area label={t.sponsorImages} value={translation.sponsor_images} onChange={(v) => setTranslation({ ...translation, sponsor_images: v })} rows={3} placeholder={t.sponsorImagesPlaceholder} />
      <Area label={t.metaDescription} value={translation.meta_description} onChange={(v) => setTranslation({ ...translation, meta_description: v })} rows={2} hint={t.metaDescriptionHint} />
      <Area label={t.bodyMarkdown} value={translation.body_markdown} onChange={(v) => setTranslation({ ...translation, body_markdown: v })} rows={12} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.keywords} value={translation.keywords} onChange={(v) => setTranslation({ ...translation, keywords: v })} />
        <Field label={t.longtail} value={translation.longtail} onChange={(v) => setTranslation({ ...translation, longtail: v })} />
      </div>
      <Area label={t.searchIntent} value={translation.search_intent} onChange={(v) => setTranslation({ ...translation, search_intent: v })} rows={2} />
      <Area label="FAQ" value={translation.faq} onChange={(v) => setTranslation({ ...translation, faq: v })} rows={5} hint={t.faqHint} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Area label={t.internalLinks} value={translation.internal_links} onChange={(v) => setTranslation({ ...translation, internal_links: v })} rows={3} />
        <Area label={t.externalSources} value={translation.external_sources} onChange={(v) => setTranslation({ ...translation, external_sources: v })} rows={3} />
      </div>
      <p className="text-xs text-zinc-500">{t.localeSwitchNote}</p>
    </div>
  );
}
