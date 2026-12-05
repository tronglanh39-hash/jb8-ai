/**
 * 平台公告全列表 /[locale]/announcements（G4 §3c，站内公告流）。
 *
 * 只读已发布公告，按 published_at 倒序，分页（?page=，10 条/页）。
 * 缺译文回退英文（与 getPlatformAnnouncements 同口径，回退行带语言标记）。
 * 结构照抄文章列表页（/articles）：外壳同步直出，读库部分挂 Suspense，
 * 骨架与分页 UI 同款。
 */
import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { getDb } from "@/lib/d1";
import { isRtlLocale } from "@/lib/cms-articles";
import { getDictionary, type Locale } from "@/lib/i18n";
import { pageSeo, seoDict } from "@/lib/seo";
import { listPublishedAnnouncements } from "@/lib/announcements";
import { AnnouncementCard } from "@/components/home/AnnouncementsSection";
import { asLocale } from "../layout";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const l = asLocale(locale);
  const dict = (await getDictionary(l)) as unknown as Record<string, unknown>;
  return pageSeo({
    locale: l,
    path: "/announcements",
    title: seoDict(dict, "seo", "announcementsTitle", "Platform Announcements | JB8.ai"),
    description: seoDict(
      dict,
      "seo",
      "announcementsDesc",
      "Latest official announcements from the platforms listed on JB8.ai.",
    ),
  });
}

function AnnouncementsLoadingSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse">
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-2xl bg-white/[0.04] p-4">
            <div className="h-5 w-1/3 rounded bg-white/10" />
            <div className="mt-3 h-5 w-3/4 rounded bg-white/10" />
            <div className="mt-2 h-4 w-full rounded bg-white/[0.07]" />
            <div className="mt-2 h-4 w-1/2 rounded bg-white/[0.07]" />
          </div>
        ))}
      </div>
    </div>
  );
}

async function AnnouncementsList({
  locale,
  searchParams,
  dict,
}: {
  locale: Locale;
  searchParams: Promise<{ page?: string }>;
  dict: Record<string, unknown>;
}) {
  const l = locale;
  const t = (key: string, fallback: string) => seoDict(dict, "announcements", key, fallback);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  const limit = 10;
  const db = getDb();
  const { items, total } = db
    ? await listPublishedAnnouncements(db, l, { limit, offset: (page - 1) * limit })
    : { items: [], total: 0 };
  const pages = Math.max(1, Math.ceil(total / limit));
  const oddTotal = items.length % 2 === 1;
  return (
    <>
      {items.length === 0 ? (
        <p className="mt-8 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-8 text-center text-sm text-slate-400">
          {t("empty", "No announcements yet.")}
        </p>
      ) : (
        <ul className="mt-6 grid gap-4 lg:grid-cols-2">
          {items.map((item, i) => (
            <AnnouncementCard
              key={item.id}
              item={item}
              locale={l}
              dict={dict}
              span={oddTotal && i === items.length - 1}
            />
          ))}
        </ul>
      )}
      {pages > 1 ? (
        <nav className="mt-8 flex items-center justify-center gap-2" aria-label={t("paginationLabel", "Pagination")}>
          {page > 1 ? (
            <Link
              href={`/${l}/announcements?page=${page - 1}`}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-slate-200"
            >
              {t("prevPage", "Previous page")}
            </Link>
          ) : null}
          <span className="text-sm text-slate-400">
            {page} / {pages}
          </span>
          {page < pages ? (
            <Link
              href={`/${l}/announcements?page=${page + 1}`}
              className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-slate-200"
            >
              {t("nextPage", "Next page")}
            </Link>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}

export default async function AnnouncementsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { locale } = await params;
  const l = asLocale(locale);
  const rtl = isRtlLocale(l);
  const dict = (await getDictionary(l)) as unknown as Record<string, unknown>;
  return (
    <main dir={rtl ? "rtl" : "ltr"} className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-100">
        {seoDict(dict, "announcements", "title", "Platform Announcements")}
      </h1>
      <p className="mt-1 text-sm text-slate-400">
        {seoDict(
          dict,
          "announcements",
          "subtitle",
          "Official announcements from the platforms listed on JB8.ai.",
        )}
      </p>
      <Suspense fallback={<AnnouncementsLoadingSkeleton />}>
        <AnnouncementsList locale={l} searchParams={searchParams} dict={dict} />
      </Suspense>
    </main>
  );
}
