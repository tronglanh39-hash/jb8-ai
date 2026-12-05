/**
 * 六维评测 hub：顶部两个 tab（六维评测 / Web3 App 展示）+ 模块切换（We3 Betting / CEX / Chain DEX）。
 * 排行榜 tab 读已发布排行；App tab 复用 PlatformCard + 六维徽章展示三分类平台。
 * 数据按 API 契约走 lib/evaluation（只读已发布；迁移未应用时回退空态，不 500）。
 * 新数据政策（用户 2026-12-01 12:04，主会话 12:08 核实）：CEX/DEX 分数由公开信息+
 * 宣传资料补齐，无已发布行时排行区不渲染任何空状态面板。
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getDictionary } from "@/lib/i18n";
import { getDbOrNull, getEvaluationModule, getPublishedDetail, listPublishedRanking, type ModuleId } from "@/lib/evaluation";
import { SITE_URL, pageSeo, pickSeoCopy, seoDict } from "@/lib/seo";
import { getSiteTexts } from "@/lib/site-config";
import { collectionJsonLd } from "@/lib/page-jsonld";
import { getEvalTranslations, getHistorySnapshotNote } from "@/lib/evaluation-translations";
import {
  UPDATE_CHANNELS,
  isUpdatesUnavailableError,
  listPublishedUpdates,
  type UpdateChannel,
  type UpdateKind,
} from "@/lib/evaluation-updates";
import {
  getHistoryModule,
  getHistorySnapshot,
  historyDelta,
  listHistorySnapshots,
  prevHistorySnapshot,
} from "@/lib/evaluation-history";
import type { D1Like } from "@/lib/d1";
import { getPlatform, getPlatforms } from "@/lib/content";
import { getEffectiveRatings } from "@/lib/ratings";
import { getPlatformCardStrings } from "@/lib/apps-strings";
import { asLocale } from "../layout";
import PlatformCard from "../apps/PlatformCard";
import RankingList from "@/components/evaluation/RankingList";
import RadarSection from "@/components/evaluation/RadarSection";
import UpdatesFeed from "@/components/evaluation/UpdatesFeed";
import HistoryTable, { type HistoryTableRow } from "@/components/evaluation/HistoryTable";
import { buildEvaluationLabels } from "@/components/evaluation/labels";
import { buildUpdatesLabels } from "@/components/evaluation/updates-labels";
import { buildHistoryLabels } from "@/components/evaluation/history-labels";

const MODULES: Array<{ module: ModuleId; categoryKey: string; fallback: string }> = [
  { module: "betting", categoryKey: "category.casino", fallback: "We3 Betting" },
  { module: "cex", categoryKey: "category.cex", fallback: "CEX" },
  { module: "dex", categoryKey: "category.dex", fallback: "Chain DEX" },
];

/** 草稿品牌（无详情页、无排行行）的显示名；其动态仍进全站流（UPDATES_PLAN.md §11(6)）。 */
const DRAFT_BRAND_NAMES: Record<string, string> = {
  bitstarz: "BitStarz",
  "kings-game": "Kings.game",
};

/**
 * 有已发布动态的品牌（hub 品牌筛选下拉用）。本应进 lib/evaluation-updates.ts，
 * 后端 lane 正在写该文件，为免同文件冲突暂放此处；后端 lib 稳定后可搬过去。
 */
async function listUpdateBrands(
  db: D1Like,
  moduleId: ModuleId | null,
): Promise<Array<{ slug: string }>> {
  try {
    // moduleId 为 null = 全站（不过滤模块），与 listPublishedUpdates 的 module?: 保持一致。
    const conds = ["status = 'published'"];
    const args: unknown[] = [];
    if (moduleId) {
      conds.push("module = ?");
      args.push(moduleId);
    }
    const { results } = await db
      .prepare(
        `SELECT DISTINCT platform_slug AS slug FROM evaluation_updates WHERE ${conds.join(" AND ")} ORDER BY platform_slug`,
      )
      .bind(...args)
      .all<{ slug: string }>();
    return results;
  } catch (e) {
    if (isUpdatesUnavailableError(e)) return [];
    throw e;
  }
}

function t(dict: Record<string, Record<string, string>>, path: string, fallback: string): string {
  const [section, key] = path.split(".");
  const v = dict?.[section]?.[key];
  return typeof v === "string" && v ? v : fallback;
}

/** 评测 hub 描述兜底（词典 seo.evaluationDesc 缺失时；site_texts 优先）。 */
const EVAL_DESC_FALLBACK =
  "JB8.ai six-dimension reviews: composite scores, rankings and latest updates for exchanges and betting platforms.";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  const [dict, texts] = await Promise.all([
    getDictionary(locale),
    getSiteTexts(getDbOrNull(), locale),
  ]);
  const labels = buildEvaluationLabels((p, f) => t(dict as never, p, f));
  const d = dict as unknown as Record<string, unknown>;
  const title = pickSeoCopy(texts, "evaluation", "title", `${labels.title} | JB8.ai`);
  const description = pickSeoCopy(
    texts,
    "evaluation",
    "description",
    seoDict(d, "seo", "evaluationDesc", EVAL_DESC_FALLBACK),
  );
  return pageSeo({ locale, path: "/evaluation", title, description });
}

export default async function EvaluationPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ module?: string; tab?: string; brand?: string; channel?: string; kind?: string; snapshot?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  const dict = (await getDictionary(locale)) as unknown as Record<string, Record<string, string>>;
  const texts = await getSiteTexts(getDbOrNull(), locale);
  const labels = buildEvaluationLabels((p, f) => t(dict, p, f));
  const updatesLabels = buildUpdatesLabels((p, f) => t(dict, p, f), locale);
  const historyLabels = buildHistoryLabels((p, f) => t(dict, p, f));
  const sp = await searchParams;
  const moduleId: ModuleId =
    sp.module === "cex" || sp.module === "dex" ? sp.module : "betting";
  const tab =
    sp.tab === "apps" ? "apps" : sp.tab === "updates" ? "updates" : sp.tab === "history" ? "history" : "ranking";
  const brand = (sp.brand ?? "").trim() || null;
  const db = getDbOrNull();
  // ?brand= 深链（排行 tab）：站内品牌直接打开详情页；站外/非法 slug 不跳转，
  // 落回排行高亮（RankingList 按 ?brand= 高亮行）。最新动态 tab 的 ?brand=
  // 是品牌筛选，不跳转。
  if (tab === "ranking" && brand) {
    const target = await getPlatform(locale, brand).catch(() => null);
    if (target) redirect(`/${locale}/platform/${brand}`);
  }
  // 当前 tab 生效的模块：排行/应用/历史用 moduleId（默认 betting）；
  // 最新动态是全站流，未指定 ?module= 时不过滤模块（null = 全部已发布），
  // 显式 ?module= 时按该模块过滤。
  const tabModule: ModuleId | null =
    tab === "updates" && sp.module !== "betting" && sp.module !== "cex" && sp.module !== "dex"
      ? null
      : moduleId;
  const moduleDef = db ? await getEvaluationModule(db, moduleId).catch(() => null) : null;
  const ranking = db ? await listPublishedRanking(db, moduleId).catch(() => []) : [];
  // 排行 tab 顶部共享雷达：当前模块第 1 名品牌（综合分最高）；无排行行时不渲染。
  const topDetail =
    tab === "ranking" && db && ranking.length > 0
      ? await getPublishedDetail(db, moduleId, ranking[0].slug, locale).catch(() => null)
      : null;
  // 最新动态 tab 的筛选（非法值按“全部”处理，不 400、不 404）。
  const updatesChannel: UpdateChannel | null =
    sp.channel && (UPDATE_CHANNELS as readonly string[]).includes(sp.channel)
      ? (sp.channel as UpdateChannel)
      : null;
  const updatesKind: UpdateKind | null =
    sp.kind === "official" || sp.kind === "hot" ? sp.kind : null;
  const updatesPage =
    tab === "updates" && db
      ? await listPublishedUpdates(db, {
          module: tabModule ?? undefined,
          brand: brand ?? undefined,
          channel: updatesChannel ?? undefined,
          kind: updatesKind ?? undefined,
          limit: 10,
          locale,
        }).catch(() => ({ items: [], nextCursor: null }))
      : { items: [], nextCursor: null };
  const updateBrands =
    tab === "updates" && db ? await listUpdateBrands(db, tabModule).catch(() => []) : [];
  // 历史记录 tab（静态数据文件驱动，不读 D1；非法 snapshot 回最新快照）。
  const historySnapshots = tab === "history" ? listHistorySnapshots() : [];
  const historySnapshot = tab === "history" ? getHistorySnapshot(sp.snapshot ?? null) : null;
  // P6 历史快照说明：非中文语种时查 evaluation_translations（迁移 074）覆盖
  // 快照 note；缺译文回退 JSON 原文。HistoryTable 只收已解析的 note，不动。
  const historySnapshotNote =
    tab === "history" && historySnapshot && db
      ? getHistorySnapshotNote(
          await getEvalTranslations(db, locale, {
            kind: "history_snapshot",
            entityKey: historySnapshot.snapshotId,
          }),
          historySnapshot.snapshotId,
        )
      : undefined;
  const historySnapshotView =
    historySnapshot && historySnapshotNote
      ? { ...historySnapshot, note: historySnapshotNote }
      : historySnapshot;
  const historyModule = historySnapshot ? getHistoryModule(historySnapshot, moduleId) : null;
  const historyPrevModule =
    historySnapshot && historyModule
      ? getHistoryModule(prevHistorySnapshot(historySnapshot.snapshotId), moduleId)
      : null;
  const historyRows: HistoryTableRow[] = (historyModule?.brands ?? [])
    .map((b) => {
      const prevBrand = historyPrevModule?.brands.find((p) => p.slug === b.slug) ?? null;
      const d = historyDelta(b, prevBrand);
      return {
        slug: b.slug,
        name: b.name,
        composite: b.composite,
        grade: b.grade,
        rank: b.rank,
        deltaComposite: d.composite,
        deltaRank: d.rank,
      };
    })
    .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
  const rankingNameBySlug = new Map(ranking.map((r) => [r.slug, r.name] as const));
  const updateBrandOptions = updateBrands.map((b) => ({
    slug: b.slug,
    name: rankingNameBySlug.get(b.slug) ?? DRAFT_BRAND_NAMES[b.slug] ?? b.slug,
  }));
  const cardStrings = getPlatformCardStrings(dict as never);
  const moduleName =
    t(dict, MODULES.find((m) => m.module === moduleId)?.categoryKey ?? "category.casino", "We3 Betting");
  // 标题后缀跟当前 tab 生效的模块走；最新动态全站时显示“全部”。
  const titleModuleName = tabModule === null ? updatesLabels.filterAll : moduleName;

  let appsSections: Array<{
    key: string;
    name: string;
    items: Array<{
      slug: string;
      name: string;
      tagline: string;
      description: string;
      logoPath: string;
      category: string;
      isAdult: boolean;
      rating: number | null;
      reviewCount: number;
      composite: number | null;
      grade: string | null;
    }>;
  }> = [];
  if (tab === "apps" && db) {
    const [cexList, dexList, casinoList] = await Promise.all([
      getPlatforms(locale, "cex"),
      getPlatforms(locale, "dex"),
      getPlatforms(locale, "casino"),
    ]);
    const allSlugs = [...cexList, ...dexList, ...casinoList].map((p) => p.slug);
    const ratings = await getEffectiveRatings(db, allSlugs).catch(() => new Map());
    const [bettingRows, cexRows, dexRows] = await Promise.all([
      listPublishedRanking(db, "betting").catch(() => []),
      listPublishedRanking(db, "cex").catch(() => []),
      listPublishedRanking(db, "dex").catch(() => []),
    ]);
    const evalBySlug = new Map(
      [...bettingRows, ...cexRows, ...dexRows].map((r) => [r.slug, r] as const),
    );
    const toItem = (p: (typeof cexList)[number]) => ({
      slug: p.slug,
      name: p.name,
      tagline: p.tagline,
      description: p.description,
      logoPath: p.logoPath,
      category: p.category,
      isAdult: p.isAdult,
      rating: ratings.get(p.slug)?.rating ?? null,
      reviewCount: ratings.get(p.slug)?.reviewCount ?? 0,
      composite: evalBySlug.get(p.slug)?.composite ?? null,
      grade: evalBySlug.get(p.slug)?.grade ?? null,
    });
    appsSections = [
      { key: "cex", name: t(dict, "category.cex", "CEX"), items: cexList.map(toItem) },
      { key: "dex", name: t(dict, "category.dex", "Chain DEX"), items: dexList.map(toItem) },
      { key: "casino", name: t(dict, "category.casino", "We3 Betting"), items: casinoList.map(toItem) },
    ];
  }

  const tabHref = (nextTab: string, nextModule: ModuleId) =>
    `/${locale}/evaluation?module=${nextModule}&tab=${nextTab}`;
  const tabPill = (active: boolean) =>
    active
      ? "inline-flex min-h-9 items-center rounded-full bg-violet-500/90 px-3 py-1.5 text-xs font-semibold text-white"
      : "inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-300 hover:border-white/30";

  // SEO 走查 P1-3：评测 hub CollectionPage + 面包屑 JSON-LD（标题/描述与 metadata 同源）。
  const evalJsonLd = collectionJsonLd({
    siteUrl: SITE_URL,
    locale,
    path: "/evaluation",
    name: labels.title,
    description: pickSeoCopy(
      texts,
      "evaluation",
      "description",
      seoDict(
        dict as unknown as Record<string, unknown>,
        "seo",
        "evaluationDesc",
        EVAL_DESC_FALLBACK,
      ),
    ),
  });

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      {evalJsonLd.map((node, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(node) }}
        />
      ))}
      <nav aria-label="Breadcrumb" className="text-sm text-slate-500">
        <Link href={`/${locale}`} className="hover:text-slate-200">
          {t(dict, "nav.home", "Home")}
        </Link>
        {" / "}
        <span className="text-slate-300">{labels.title}</span>
      </nav>
      <h1 className="mt-4 text-2xl font-bold text-slate-100 sm:text-3xl">
        {labels.title}
        <span className="ml-2 text-lg font-normal text-slate-400">· {titleModuleName}</span>
      </h1>

      <div className="mt-6 flex flex-wrap items-center gap-2" role="tablist" aria-label={labels.title}>
        <Link
          href={tabHref("ranking", moduleId)}
          role="tab"
          aria-selected={tab === "ranking"}
          className={tabPill(tab === "ranking")}
        >
          {labels.rankingTab}
        </Link>
        <Link
          href={tabHref("apps", moduleId)}
          role="tab"
          aria-selected={tab === "apps"}
          className={tabPill(tab === "apps")}
        >
          {labels.appsTab}
        </Link>
        <Link
          href={tabHref("updates", moduleId)}
          role="tab"
          aria-selected={tab === "updates"}
          className={tabPill(tab === "updates")}
        >
          {updatesLabels.title}
        </Link>
        <Link
          href={tabHref("history", moduleId)}
          role="tab"
          aria-selected={tab === "history"}
          className={tabPill(tab === "history")}
        >
          {historyLabels.title}
        </Link>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label={labels.title}>
        {tab === "updates" ? (
          <Link
            href={`/${locale}/evaluation?tab=updates`}
            aria-current={tabModule === null ? "true" : undefined}
            className={tabPill(tabModule === null)}
          >
            {updatesLabels.filterAll}
          </Link>
        ) : null}
        {MODULES.map((m) => (
          <Link
            key={m.module}
            href={tabHref(tab, m.module)}
            aria-current={tabModule === m.module ? "true" : undefined}
            className={tabPill(tabModule === m.module)}
          >
            {t(dict, m.categoryKey, m.fallback)}
          </Link>
        ))}
      </div>

      {tab === "ranking" ? (
        <>
          {topDetail ? (
            <div className="mt-6">
              <RadarSection
                key={moduleId}
                dimensions={topDetail.dimensions}
                labels={{
                  weight: labels.weight,
                  score: labels.score,
                  evidence: labels.evidence,
                  radarTitle: labels.radarTitle,
                }}
                dimNames={labels.dimNames}
              />
            </div>
          ) : null}
          <RankingList
            key={`${moduleId}|${brand ?? ""}`}
            module={moduleId}
            initialItems={ranking}
            dimensions={moduleDef?.dimensions ?? []}
            locale={locale}
            labels={labels}
            initialBrand={brand}
          />
          <p className="mt-8 text-xs leading-relaxed text-slate-400">{labels.methodology}</p>
        </>
      ) : tab === "updates" ? (
        <UpdatesFeed
          key={`${tabModule ?? "all"}|${brand ?? ""}|${updatesChannel ?? ""}|${updatesKind ?? ""}`}
          initialItems={updatesPage.items}
          initialNextCursor={updatesPage.nextCursor}
          filters={{ module: tabModule, brand, channel: updatesChannel, kind: updatesKind }}
          brands={updateBrandOptions}
          locale={locale}
          labels={updatesLabels}
          basePath={`/${locale}/evaluation`}
        />
      ) : tab === "history" ? (
        historySnapshotView ? (
          <HistoryTable
            snapshot={historySnapshotView}
            snapshots={historySnapshots}
            module={moduleId}
            moduleName={moduleName}
            rows={historyRows}
            labels={historyLabels}
            locale={locale}
            basePath={`/${locale}/evaluation`}
            badgeLabel={labels.badgeLabel}
          />
        ) : (
          <p className="mt-8 text-sm text-slate-400">{historyLabels.noHistory}</p>
        )
      ) : (
        <>
          {appsSections.map((section) => (
            <section key={section.key} aria-label={section.name} className="mt-8">
              <h2 className="text-lg font-semibold text-slate-100">
                {section.name}
                <span className="ml-2 text-sm font-normal text-slate-400">({section.items.length})</span>
              </h2>
              <div className="mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {section.items.map((p) => (
                  <PlatformCard
                    key={p.slug}
                    locale={locale}
                    platform={{
                      slug: p.slug,
                      name: p.name,
                      tagline: p.tagline,
                      description: p.description,
                      logoPath: p.logoPath,
                      category: p.category,
                      isAdult: p.isAdult,
                    }}
                    rating={p.rating}
                    reviewCount={p.reviewCount}
                    clicks={0}
                    views={0}
                    hotness={0}
                    strings={cardStrings}
                    categoryLabel={section.name}
                    tags={[]}
                    eager={false}
                    evaluationComposite={p.composite}
                    evaluationGrade={p.grade}
                    evaluationLabel={labels.badgeLabel}
                  />
                ))}
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
