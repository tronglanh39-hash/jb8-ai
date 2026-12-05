/**
 * 全站平台公告查询（G4 §3c，站内公告流）。
 *
 * 与 lib/rewards.ts getPlatformAnnouncements 同口径：只读已发布行；
 * 请求语言无行时整平台回退英文（带 translation_status / machine_translated
 * 标注，绝不悄悄回退）。平台公告表无 source_url 列，来源链接写在 body
 * 末尾「来源：<url>」一行，前台渲染时由 extractAnnouncementSource 解析。
 */
import type { D1Like } from "@/lib/d1";
import { LOCALES } from "@/lib/i18n";

export type AnnouncementTranslationStatus = "native" | "fallback_en" | "fallback_zh";

export interface AnnouncementItem {
  id: string;
  platformId: string;
  platformSlug: string;
  platformName: string;
  platformLogoPath: string;
  locale: string;
  title: string;
  body: string;
  publishedAt: string | null;
  translationStatus: AnnouncementTranslationStatus;
  fallbackLocale: string | null;
  machineTranslated: boolean;
}

/**
 * 从公告正文末尾提取「来源：<url>」行（全角/半角冒号均可，Source: 亦可）。
 * 返回去掉来源行的正文与来源 URL；无来源行时原文返回、URL 为 null。
 */
export function extractAnnouncementSource(body: string): { text: string; sourceUrl: string | null } {
  const lines = body.split("\n");
  let end = lines.length;
  while (end > 0 && lines[end - 1].trim() === "") end -= 1;
  if (end === 0) return { text: "", sourceUrl: null };
  const last = lines[end - 1].trim();
  const m = last.match(/^(?:来源|Source)\s*[：:]\s*(https?:\/\/\S+)\s*$/);
  if (!m) return { text: body.trim(), sourceUrl: null };
  return { text: lines.slice(0, end - 1).join("\n").trim(), sourceUrl: m[1] };
}

/** 来源域名（展示用，如 binance.com）；解析失败时返回 null。 */
export function sourceDomain(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

interface AnnouncementRow {
  id: string;
  platform_id: string;
  locale: string;
  title: string;
  body: string;
  sort_order: number;
  status: string;
  published_at: string | null;
  created_at: string;
  slug: string;
  platform_name: string;
  logo_path: string;
}

const ANNOUNCEMENT_COLUMNS =
  "a.id AS id, a.platform_id AS platform_id, a.locale AS locale, a.title AS title, " +
  "a.body AS body, a.sort_order AS sort_order, a.status AS status, " +
  "a.published_at AS published_at, a.created_at AS created_at, " +
  "p.slug AS slug, p.name AS platform_name, p.logo_path AS logo_path";

/**
 * 全站已发布公告：请求语言优先、整平台回退英文；按 published_at 倒序。
 * 只取在营平台（p.active = 1，与奖励精选同口径）；表不存在/旧库时返回空，
 * 不抛错（调用方整区隐藏）。
 */
export async function listPublishedAnnouncements(
  db: D1Like | null,
  locale: string,
  opts: { limit: number; offset?: number },
): Promise<{ items: AnnouncementItem[]; total: number }> {
  if (!db) return { items: [], total: 0 };
  const wanted = (LOCALES as readonly string[]).includes(locale) ? locale : "en";
  const limit = Math.max(1, opts.limit);
  const offset = Math.max(0, opts.offset ?? 0);
  const run = async (loc: string) =>
    (
      await db
        .prepare(
          `SELECT ${ANNOUNCEMENT_COLUMNS} FROM platform_announcements a ` +
            `JOIN platforms p ON p.id = a.platform_id ` +
            `WHERE a.status = 'published' AND a.locale = ? AND p.active = 1 AND p.deleted_at IS NULL ` +
            `ORDER BY a.published_at DESC, a.created_at DESC`,
        )
        .bind(loc)
        .all<AnnouncementRow>()
    ).results;
  let rows: AnnouncementRow[];
  try {
    const wantedRows = await run(wanted);
    if (wanted === "en") {
      rows = wantedRows;
    } else {
      const enRows = await run("en");
      const hasWanted = new Set(wantedRows.map((r) => r.platform_id));
      rows = [...wantedRows, ...enRows.filter((r) => !hasWanted.has(r.platform_id))];
    }
  } catch {
    return { items: [], total: 0 };
  }
  // 合并后重排（回退行与原语言行混排，统一按发布时间倒序；无发布时间的排最后）。
  rows.sort((x, y) => {
    const px = x.published_at ?? "";
    const py = y.published_at ?? "";
    if (px !== py) return py.localeCompare(px);
    return (y.created_at ?? "").localeCompare(x.created_at ?? "");
  });
  const total = rows.length;
  const items = rows.slice(offset, offset + limit).map((r): AnnouncementItem => {
    const isNative = r.locale === wanted;
    return {
      id: r.id,
      platformId: r.platform_id,
      platformSlug: r.slug,
      platformName: r.platform_name,
      platformLogoPath: r.logo_path || `/platforms/${r.slug}.svg`,
      locale: r.locale,
      title: r.title,
      body: r.body,
      publishedAt: r.published_at,
      translationStatus: isNative ? "native" : r.locale === "zh-CN" ? "fallback_zh" : "fallback_en",
      fallbackLocale: isNative ? null : r.locale,
      machineTranslated: !isNative,
    };
  });
  return { items, total };
}

/** 首页最新公告（最新 N 条，默认 5 条）。 */
export async function getLatestAnnouncements(
  db: D1Like | null,
  locale: string,
  limit = 5,
): Promise<AnnouncementItem[]> {
  const { items } = await listPublishedAnnouncements(db, locale, { limit });
  return items;
}
