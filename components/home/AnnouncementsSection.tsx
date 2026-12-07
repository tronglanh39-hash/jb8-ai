/**
 * 首页「平台公告」区块（G4 §3c，站内公告流）+ 公告卡片（/announcements 列表页复用）。
 *
 * 样式与首页其他区块一致（OfficialSection / RewardsSection 同款 section + card）：
 * 深黑底、卡片细边框、标题行 + 右侧「查看更多」。无已发布公告时整区隐藏。
 * 每条含平台名（链详情页）、标题（链官方来源）、发布时间、来源链接。
 * 非请求语言的回退行带语言标记（EN 等），绝不悄悄展示回退语言。
 */
import Link from "next/link";
import { getDb } from "@/lib/d1";
import { formatDate } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { seoDict } from "@/lib/seo";
import {
  extractAnnouncementSource,
  getLatestAnnouncements,
  sourceDomain,
  type AnnouncementItem,
} from "@/lib/announcements";
import { getLogoDims } from "@/lib/logo-dims";
import { logoNeedsLightChip, logoNeedsTextChip, resolveLogoPath } from "@/lib/logo-manifest";
import LogoTextChip from "@/components/LogoTextChip";

type Dict = Record<string, unknown>;

/** 单条公告卡片（首页区块与全列表页共用）。 */
export function AnnouncementCard({
  item,
  locale,
  dict,
  span = false,
}: {
  item: AnnouncementItem;
  locale: Locale;
  dict: Dict;
  span?: boolean;
}) {
  const { text, sourceUrl } = extractAnnouncementSource(item.body);
  const domain = sourceDomain(sourceUrl);
  const sourceLabel = seoDict(dict, "announcements", "source", "Source");
  const date = item.publishedAt ? formatDate(item.publishedAt, locale) : null;
  const logoPath = resolveLogoPath(item.platformSlug, item.platformLogoPath);
  const logoDims = getLogoDims(logoPath);
  return (
    <li
      className={`card group transition hover:border-[#7cc4ff]/40${span ? " lg:col-span-2" : ""}`}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <span
          className={
            logoNeedsTextChip(item.platformSlug)
              ? "inline-flex shrink-0 items-center justify-center"
              : logoNeedsLightChip(item.platformSlug, item.platformLogoPath)
                ? "inline-flex shrink-0 items-center justify-center rounded-md bg-white px-2 py-1"
                : "inline-flex shrink-0 items-center justify-center"
          }
        >
          {logoNeedsTextChip(item.platformSlug) ? (
            <LogoTextChip slug={item.platformSlug} name={item.platformName} size="xs" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoPath}
              alt={item.platformName}
              width={logoDims.width}
              height={logoDims.height}
              className={
                logoNeedsLightChip(item.platformSlug, item.platformLogoPath)
                  ? "max-h-6 w-auto max-w-20 shrink-0 transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none"
                  : "max-h-8 w-auto max-w-24 shrink-0 transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transform-none"
              }
              loading="lazy"
              decoding="async"
            />
          )}
        </span>
        <Link
          href={`/${locale}/platform/${item.platformSlug}`}
          className="min-w-0 truncate text-sm font-semibold text-slate-100 hover:text-[#7cc4ff]"
        >
          {item.platformName}
        </Link>
        {item.fallbackLocale ? (
          <span className="chip shrink-0 border-white/15 text-slate-400" title={item.fallbackLocale}>
            {item.fallbackLocale.toUpperCase()}
          </span>
        ) : null}
        {date ? (
          <span className="ms-auto shrink-0 text-xs text-slate-400">{date}</span>
        ) : null}
      </div>
      <h3 className="mt-3 text-base font-semibold leading-snug text-slate-100">
        {sourceUrl ? (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#7cc4ff]"
          >
            {item.title}
          </a>
        ) : (
          <Link
            href={`/${locale}/platform/${item.platformSlug}`}
            className="hover:text-[#7cc4ff]"
          >
            {item.title}
          </Link>
        )}
      </h3>
      {text ? (
        <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-400">{text}</p>
      ) : null}
      {sourceUrl ? (
        <p className="mt-3 text-xs text-slate-400">
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#7cc4ff] hover:underline"
          >
            {sourceLabel}：{domain ?? sourceUrl}
          </a>
        </p>
      ) : null}
    </li>
  );
}

/** 首页「平台公告」区块：最新 5 条，按 published_at 倒序；无公告时整区隐藏。 */
export default async function AnnouncementsSection({
  locale,
  dict,
}: {
  locale: Locale;
  dict: Dict;
}) {
  let items: AnnouncementItem[] = [];
  try {
    items = await getLatestAnnouncements(getDb(), locale, 5);
  } catch {
    items = [];
  }
  if (items.length === 0) return null;
  const title = seoDict(dict, "home", "announcements", "Platform Announcements");
  const viewAll = seoDict(dict, "common", "viewAll", "View all");
  // 末卡跨两列（OfficialSection 同款：静态卡片总数为奇数时末卡在 lg 下跨两列补满空位）。
  const oddTotal = items.length % 2 === 1;
  return (
    <section className="mt-12">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="text-xl font-semibold text-slate-100">{title}</h2>
        <Link
          href={`/${locale}/announcements`}
          className="shrink-0 text-sm text-[#7cc4ff] hover:underline"
        >
          {viewAll}
          <span className="dir-arrow" aria-hidden="true">
            {" "}
            {<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>}
          </span>
        </Link>
      </div>
      <ul className="grid w-full grid-cols-1 gap-4 lg:grid-cols-2">
        {items.map((item, i) => (
          <AnnouncementCard
            key={item.id}
            item={item}
            locale={locale}
            dict={dict}
            span={oddTotal && i === items.length - 1}
          />
        ))}
      </ul>
    </section>
  );
}
