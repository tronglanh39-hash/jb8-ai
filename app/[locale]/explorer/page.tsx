/**
 * 区块链浏览器首页（Server Component，force-dynamic：链墙高度为实时链上数据）。
 * 链选择器：搜索框上方一排链芯片（前 6 条启用链）+ “更多链”下拉（其余启用链）；
 * 未接通/已停用的链不显示在选择器里。每个启用链一张卡片：数据源、网络状态、
 * 最新区块高度（1 次上游调用，失败显示“暂无”，不阻塞其他链）、示例地址。
 * 只读查询，不做转账、交易、钱包连接。
 * 2026-11-25 D 组：容器改为全站统一 max-w-7xl（旧 max-w-5xl 在宽屏上
 * 两侧留白过大）；卡片/芯片/按钮改为深色主题通用样式；硬编码中文全部
 * 改为 t('explorer.xxx', 'English fallback')；页脚报价来源文案改为实际
 * 的多源引擎说明（旧文案写死“CoinGecko（主）与 Binance（备）”）。
 * 2026-12-07 流式修复：页壳（标题/说明/搜索框）不再等上游数据——只等
 * 词典 + site_texts + 启用链清单（D1 快读）即流式先吐；MarketGrid /
 * LogoTrack / ChainWall / HomeModules 由同文件 async 组件
 * ExplorerDataSections 取数后渲染，包在 <Suspense> 里，冷渲染（上游
 * 三段可达 ~30 秒）期间页壳与搜索框已可交互，不再全程骨架屏。
 * 三路取数本身亦在 lib/explorer-home-cache.ts 内并行化（报价与高度并行、
 * 区块与报价并行等），见该文件。
 */
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { listEnabledChains20, type ChainId20 } from '@/lib/chains';
import { getExplorerHomeData } from '@/lib/explorer-home-cache';
import { getLatestCexReserves } from '@/lib/cex-reserves';
import { priceSourceLabel } from '@/lib/chains/price';
import { ChainWall, type ChainWallItem } from '@/components/explorer/ChainWall';
import { HomeModules, type ExplorerOverview } from '@/components/explorer/HomeModules';
import MarketGrid from '@/components/explorer/MarketGrid';
import LogoTrack from '@/components/LogoTrack';
import { getHomeData } from '@/lib/content';
import { getHomeCarouselCategories } from '@/lib/site-config';
import { fmt } from '@/lib/apps-strings';
import { getDictionary, type Locale } from '@/lib/i18n';
import { SITE_URL, brandTitle, pageSeo, pickSeoCopy, seoDict } from '@/lib/seo';
import { webPageJsonLd } from '@/lib/page-jsonld';
import { getDb } from '@/lib/d1';
import { getSiteTexts } from '@/lib/site-config';
import { SearchSuggestions } from '@/components/explorer/SearchSuggestions';
import { asLocale } from '../layout';

export const dynamic = 'force-dynamic';

/** 浏览器首页元数据（P0-1）：标题取词典 explorer.title，描述取 explorer.hint（21 链清单）。 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  const [dict, texts] = await Promise.all([
    getDictionary(locale),
    getSiteTexts(getDb(), locale),
  ]);
  const d = dict as unknown as Record<string, unknown>;
  const title = pickSeoCopy(
    texts,
    'explorer',
    'title',
    brandTitle(seoDict(d, 'explorer', 'title', 'Multi-Chain Blockchain Explorer')),
  );
  const description = pickSeoCopy(
    texts,
    'explorer',
    'description',
    seoDict(d, 'explorer', 'hint', ''),
  );
  return pageSeo({ locale, path: '/explorer', title, description });
}

type Dict = Record<string, unknown>;

function t(dict: Dict, path: string, fallback: string): string {
  let cur: unknown = dict;
  for (const key of path.split('.')) {
    if (cur && typeof cur === 'object') cur = (cur as Dict)[key];
    else return fallback;
  }
  return typeof cur === 'string' && cur ? cur : fallback;
}

/** site_texts 覆盖值（页壳与数据区共用，模块级函数以便两处调用）。 */
function ov(texts: Map<string, string>, page: string, key: string, fallback: string): string {
  return texts.get(`${page}:${key}`) ?? fallback;
}

type EnabledChain = Awaited<ReturnType<typeof listEnabledChains20>>[number];

/**
 * 数据区骨架（2026-12-07 流式修复）：Suspense fallback，只占位不读库。
 * 与 MarketGrid（6 币卡片）+ ChainWall（链卡片网格）的版式对应，冷渲染
 * 期间页壳（标题/搜索框）已先吐出，此处只遮数据区。
 */
function ExplorerSectionsSkeleton() {
  return (
    <div aria-busy="true" className="animate-pulse">
      <div className="mt-8 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-2xl bg-white/[0.04] p-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-white/10" />
              <div className="h-5 w-24 rounded bg-white/10" />
            </div>
            <div className="mt-3 h-4 w-full rounded bg-white/[0.07]" />
            <div className="mt-2 h-4 w-1/2 rounded bg-white/[0.07]" />
          </div>
        ))}
      </div>
      <div className="mt-8 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={`w${i}`} className="rounded-2xl bg-white/[0.04] p-4">
            <div className="h-5 w-32 rounded bg-white/10" />
            <div className="mt-3 h-4 w-full rounded bg-white/[0.07]" />
            <div className="mt-2 h-4 w-2/3 rounded bg-white/[0.07]" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * 数据区（2026-12-07 流式修复）：取数后才渲染的全部区块——MarketGrid /
 * LogoTrack / ChainWall / HomeModules，顺序与流式修复前一致。
 * 四路取数并行：explorer 上游数据（60 秒缓存，冷时三段已在
 * lib/explorer-home-cache.ts 内并行）+ CEX 储备快照（D1）+ 首页数据
 * （D1）+ 轮播分类（D1）；页壳不等它们，先流式输出。
 */
async function ExplorerDataSections({
  locale,
  dict,
  texts,
  enabled,
  preselected,
  homeChainIdEarly,
}: {
  locale: Locale;
  dict: Dict;
  texts: Map<string, string>;
  enabled: EnabledChain[];
  preselected: string;
  homeChainIdEarly: string | null;
}) {
  // 页面缓存（2026-12-01）：三路取数（21 链高度 + 首页链 6 区块 + 批量报价）
  // 改走 lib/explorer-home-cache.ts 的 getExplorerHomeData（60 秒缓存），
  // 冷渲染约 29–47 次上游子请求只在缓存过期时发一次，命中时不再发上游请求。
  // 取数顺序与预算（高度/报价并行 → 区块与报价并行等、Workers 单次调用
  // 子请求上限 50、TON 节流/批量）见该文件；页壳仍 force-dynamic 每请求渲染。
  // 启用清单每请求现查（listEnabledChains20，D1），缓存键只含首页链 id 与
  // 启用链 id 列表；后台停用某链时当次即不显示，新启用链最迟 60 秒补齐高度。
  const [cachedHome, cexReserves, homeData, carouselCategories] = await Promise.all([
    getExplorerHomeData(homeChainIdEarly, enabled.map((m) => m.id)),
    // 交易所资产看板（2026-12-02）：读 D1 最新快照（DefiLlama 日快照，每小时
    // 采集一次）；有快照时 HomeModules 用它替换概览卡位置，无快照时回退
    // 旧概览卡（homeOverview）。D1 读一次，不占上游子请求预算。
    getLatestCexReserves(getDb()),
    getHomeData(locale),
    getHomeCarouselCategories(getDb()),
  ]);
  const heights = new Map(Object.entries(cachedHome.heights)) as Map<ChainId20, number | null>;
  const batchPrices = cachedHome.prices;
  const homeChainMeta = enabled.find((m) => m.id === homeChainIdEarly) ?? null;
  const homeChainId = homeChainMeta?.id ?? null;
  let homeOverview: ExplorerOverview | null = null;
  const chainWallItems: ChainWallItem[] = enabled.map((meta) => {
    const quote = batchPrices?.prices[meta.coingeckoId] ?? null;
    const source = batchPrices?.sources[meta.coingeckoId] ?? null;
    return {
      id: meta.id,
      name: meta.name,
      symbol: meta.symbol,
      source: meta.source,
      priceUsd: quote?.usd ?? null,
      priceChange24h: quote?.change24h ?? null,
      priceSource: quote ? priceSourceLabel(source, t(dict, "market.sourceMixed", "Multiple sources")) : null,
      latestBlock: heights.get(meta.id) ?? null,
      avgFeeUsd: null,
      avgFeeDisplay: null,
      volume24h: quote?.volume24h ?? null,
      // 市值/流通量：与报价同一次快照（lib/market.ts 唯一数据源，CoinGecko
      // /coins/markets 原生字段）；无数据时为 null，ChainWall 按既有规则
      // 隐藏流通量行、市值行显示“不支持”，绝不编造。共用 ETH coingeckoId
      // 的链（Base/Arbitrum/Optimism）市值行同样显示“不支持”（2026-12-03
      // 视觉修复打包 lane ⑧：不取 ETH 值、不整行隐藏，统一 6 行），
      // 流通量行不渲染（值与 ETH 完全相同，会误导）。
      marketCapUsd: cachedHome.market[meta.coingeckoId]?.marketCap ?? null,
      circulatingSupply: cachedHome.market[meta.coingeckoId]?.circulatingSupply ?? null,
      marketCapShared: meta.coingeckoId === 'ethereum' && meta.id !== 'eth',
    };
  });
  // 行情区（2026-12-01 浏览器改版）：主页同款 6 币 2 列卡片，复用页内
  // batchPrices，不新增上游调用；多链共用同一 coingeckoId 时去重（Base /
  // Arbitrum / Optimism 与 ETH 共用 'ethereum'，只出一次 ETH）。
  const MARKET_CHAIN_PRIORITY = ['btc', 'eth', 'solana', 'tron', 'bsc', 'ton'];
  const seenCoingeckoIds = new Set<string>();
  const marketChainIds: string[] = [];
  for (const id of [...MARKET_CHAIN_PRIORITY, ...enabled.map((m) => m.id)]) {
    if (marketChainIds.length >= 6) break;
    const meta = enabled.find((m) => m.id === id);
    if (!meta || seenCoingeckoIds.has(meta.coingeckoId)) continue;
    seenCoingeckoIds.add(meta.coingeckoId);
    marketChainIds.push(id);
  }
  const marketItems = marketChainIds.map((id) => {
    const meta = enabled.find((m) => m.id === id)!;
    const quote = batchPrices?.prices[meta.coingeckoId] ?? null;
    return {
      id: meta.id,
      symbol: meta.symbol,
      name: meta.name,
      priceUsd: quote?.usd ?? null,
      change24h: quote?.change24h ?? null,
      volume24h: quote?.volume24h ?? null,
      // 成交量口径（2026-12-04 A2）：单所量卡片标“单所”。?. 守卫部署前旧缓存快照（无 volumeScopes 字段）。
      volumeScope: batchPrices?.volumeScopes?.[meta.coingeckoId] ?? null,
    };
  });
  // 合作品牌行（2026-12-01 浏览器改版）：与主页同款 LogoTrack
  // "JB8 Web3 Partners"；展示逻辑 CEX 在前，然后 DEX，然后博彩类（类内
  // 保持 getHomeData 原顺序）；Fun Web 不进轮播（getHomeCarouselCategories
  // 决定三类）。D1 读取，不占 fetch 子请求预算。
  const PARTNER_CATEGORY_ORDER: Record<string, number> = { cex: 0, dex: 1, casino: 2 };
  const partnerPlatforms = homeData.platforms
    .filter((p) => carouselCategories.includes(p.category))
    .sort((a, b) => (PARTNER_CATEGORY_ORDER[a.category] ?? 99) - (PARTNER_CATEGORY_ORDER[b.category] ?? 99));
  if (homeChainMeta && homeChainId) {
    const homeHeight = heights.get(homeChainId) ?? null;
    const homeQuote = batchPrices?.prices[homeChainMeta.coingeckoId] ?? null;
    const homeSource = batchPrices?.sources[homeChainMeta.coingeckoId] ?? null;
    homeOverview = {
      chainName: homeChainMeta.name,
      chainSymbol: homeChainMeta.symbol,
      priceUsd: homeQuote?.usd ?? null,
      priceChange24h: homeQuote?.change24h ?? null,
      priceSource: homeQuote ? priceSourceLabel(homeSource, t(dict, "market.sourceMixed", "Multiple sources")) : null,
      marketCapUsd: cachedHome.market[homeChainMeta.coingeckoId]?.marketCap ?? null,
      tps: null,
      gasDisplay: null,
      latestBlock: homeHeight,
      failed: batchPrices === null && homeHeight === null,
    };
  }

  return (
    <>
      {/* 2026-12-01 浏览器改版：行情区（主页同款 2 列卡片，币图标在前）
          + 合作品牌行（JB8 Web3 Partners，CEX → DEX → 博彩类），均在链墙之前。 */}
      <MarketGrid
        items={marketItems}
        locale={locale}
        // 旧价复用标记随批量报价透传（2026-12-05 stale 提示接线）：
        // batchPrices.stale 为真时行情区提示“行情延迟”，updatedAt 即原快照时间。
        stale={batchPrices?.stale ?? false}
        updatedAt={batchPrices?.fetchedAt}
        labels={{
          title: t(dict, 'home.prices', 'Live Prices'),
          volume24h: t(dict, 'market.volume24h', '24h volume'),
          noQuote: t(dict, 'market.noQuote', 'No quote'),
          stale: t(dict, 'market.stale', 'Delayed quotes · data as of {time}'),
        }}
      />
      <div className="mt-8">
        <LogoTrack
          title={ov(texts, 'home', 'partners_title', t(dict, 'home.partners', 'JB8 Web3 Partners'))}
          subtitle={fmt(
            ov(
              texts,
              'home',
              'partners_subtitle',
              t(dict, 'home.partnersSub', '{count} partner platforms — click a logo to view details'),
            ),
            { count: partnerPlatforms.length },
          )}
          platforms={partnerPlatforms}
          locale={locale}
        />
      </div>

      {/* P2-C E-4：链墙（可搜索链下拉 + 每链币价/最新块/平均费），替换旧芯片+下拉。 */}
      <ChainWall
        locale={locale}
        chains={chainWallItems}
        selectedChain={preselected === '' ? null : preselected}
        // 旧价复用标记与 MarketGrid 同一批次报价（2026-12-05 stale 提示接线）：
        // stale 时链墙标题下同样提示“行情延迟”，各卡币价为旧价。
        stale={batchPrices?.stale ?? false}
        updatedAt={batchPrices?.fetchedAt}
        // 高度 stale 回退（2026-12-05）：任一链用了上次好高度时提示“高度延迟”，
        // 与价格 stale 同位置、同组件；各卡最新块为旧值。
        heightsStale={cachedHome.heightsStale ?? false}
        heightsFetchedAt={cachedHome.heightsFetchedAt}
        labels={{
          title: t(dict, 'explorer.chainWallTitle', 'Supported chains'),
          searchLabel: t(dict, 'explorer.chainWallSearch', 'Search chains'),
          searchPlaceholder: t(dict, 'explorer.chainWallSearchPlaceholder', 'Search by chain name or symbol'),
          clearSearch: t(dict, 'explorer.chainWallClearSearch', 'Clear'),
          noMatch: t(dict, 'explorer.chainWallNoMatch', 'No chains match your search'),
          noChains: t(dict, 'explorer.chainWallNoChains', 'No chains available'),
          allChains: t(dict, 'explorer.chainWallAllChains', 'All chains'),
          selected: t(dict, 'explorer.chainWallSelected', 'Selected'),
          price: t(dict, 'explorer.chainWallPrice', 'Price'),
          latestBlock: t(dict, 'explorer.latestBlock', 'Latest block'),
          avgFee: t(dict, 'explorer.chainWallAvgFee', 'Average fee'),
          volume24h: t(dict, 'explorer.homeVolume24h', '24h volume'),
          marketCap: t(dict, 'explorer.homeMarketCap', 'Market cap'),
          circulatingSupply: t(dict, 'explorer.homeCirculatingSupply', 'Circulating supply'),
          notSupported: t(dict, 'explorer.notSupported', 'Not supported'),
          noData: t(dict, 'explorer.noData', 'Not available'),
          dataSource: t(dict, 'explorer.dataSource', 'Data source'),
          priceSource: t(dict, 'explorer.priceSource', 'Price sources'),
          viewChain: t(dict, 'explorer.chainWallViewChain', 'View chain'),
          stale: t(dict, 'market.stale', 'Delayed quotes · data as of {time}'),
          heightStale: t(dict, 'explorer.heightStale', 'Delayed block heights · data as of {time}'),
        }}
      />


      {/* P2-C E-5：浏览器首页模块（概览卡 / 交易所储备三线图 + 最新交易栏 + 热门代币）；
          2026-12-03 最新区块栏停止展示（渲染移除，API/取数不动）。
          最新交易与热门代币暂无真实数据源，传 [] 隐藏对应栏目，不编数。 */}
      {homeChainId && (
        <HomeModules
          locale={locale}
          chainId={homeChainId}
          overview={homeOverview}
          cexReserves={cexReserves}
          cexLabels={{
            title: t(dict, 'explorer.cexChartTitle', 'CEX Exchange Reserves & Net Flow'),
            lineReserves: t(dict, 'explorer.cexChartLineReserves', 'Total reserves'),
            line24h: t(dict, 'explorer.cexChartLine24h', '24H net inflow'),
            line30d: t(dict, 'explorer.cexChartLine30d', '30D net inflow'),
            showLine: t(dict, 'explorer.cexChartShowLine', 'Show'),
            hideLine: t(dict, 'explorer.cexChartHideLine', 'Hide'),
            noPorTitle: t(dict, 'explorer.cexChartNoPorTitle', 'No public proof of reserves'),
            noPorNote: t(dict, 'explorer.cexChartNoPorNote', 'These exchanges do not publish wallet addresses, so no on-chain reserve data is available.'),
            pending30d: t(dict, 'explorer.cexChartPending30d', '30D net inflow pending first collection.'),
            scaleNote: t(dict, 'explorer.cexChartScaleNote', 'Each line is scaled independently, lowest to highest.'),
            updatedAt: t(dict, 'explorer.cexUpdatedAt', 'Updated {date} (UTC)'),
            noData: t(dict, 'explorer.noData', 'Not available'),
            noReserves: t(dict, 'explorer.cexNoReserves', 'No public on-chain reserve data'),
            methodology: t(dict, 'explorer.cexMethodology', 'On-chain disclosed wallet assets only; excludes liabilities and is not proof of solvency. Net inflow is derived from wallet balance changes.'),
            source: t(dict, 'explorer.cexSource', 'Source'),
            proofOfReserves: t(dict, 'explorer.cexProofOfReserves', 'Proof of reserves'),
          }}
          latestTxs={[]}
          txsFailed={false}
          hotTokens={[]}
          tokensFailed={false}
          labels={{
            overviewTitle: t(dict, 'explorer.homeOverview', 'Overview'),
            price: t(dict, 'explorer.chainWallPrice', 'Price'),
            marketCap: t(dict, 'explorer.homeMarketCap', 'Market cap'),
            tps: t(dict, 'explorer.homeTps', 'TPS'),
            gas: t(dict, 'explorer.homeGas', 'Gas price'),
            latestBlock: t(dict, 'explorer.latestBlock', 'Latest block'),
            latestTxs: t(dict, 'explorer.homeLatestTxs', 'Latest transactions'),
            hotTokens: t(dict, 'explorer.homeHotTokens', 'Popular tokens'),
            noData: t(dict, 'explorer.noData', 'Not available'),
            loadFailed: t(dict, 'explorer.homeLoadFailed', "Couldn't load this section. The data source may be down."),
            retry: t(dict, 'explorer.retry', 'Retry'),
            viewAll: t(dict, 'common.viewAll', 'View all'),
            from: t(dict, 'explorer.sender', 'From'),
            to: t(dict, 'explorer.receiver', 'To'),
            amount: t(dict, 'explorer.amount', 'Amount'),
            volume24h: t(dict, 'explorer.homeVolume24h', '24h volume'),
            change24h: t(dict, 'explorer.homeChange24h', '24h change'),
            priceSource: t(dict, 'explorer.dataSource', 'Data source'),
            statusSuccess: t(dict, 'explorer.homeStatusSuccess', 'Success'),
            statusFailed: t(dict, 'explorer.homeStatusFailed', 'Failed'),
            statusPending: t(dict, 'explorer.homeStatusPending', 'Pending'),
          }}
        />
      )}
    </>
  );
}

export default async function ExplorerPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ chain?: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  const { chain: chainParam } = await searchParams;
  const dict = (await getDictionary(locale)) as unknown as Dict;
  // 文案接线（2026-11-26）：本次渲染只查一次 site_texts（与 layout 共用
  // 请求缓存）。explorer.search_placeholder → 搜索框 placeholder（词典
  // 键 explorer.searchPlaceholder）；explorer.empty → 链卡片最新区块取
  // 不到时的“暂无”（explorer.noData）。结果页（result/page.tsx）不在
  // 本次范围内。
  const texts = await getSiteTexts(getDb(), locale);
  const searchPlaceholder = ov(
    texts,
    "explorer",
    "search_placeholder",
    t(dict, 'explorer.searchPlaceholder', 'Address / tx hash / block height / token contract address'),
  );

  const enabled = await listEnabledChains20();
  const preselected = enabled.some((m) => m.id === chainParam) ? (chainParam as string) : '';
  // 首页链（默认 ETH）须在高度取数前定下来：它的高度决定区块栏成败，
  // 取数时给 maxAttempts=2（见 lib/explorer-home-cache.ts）。
  const homeChainIdEarly =
    (preselected !== '' ? preselected : (enabled.find((m) => m.id === 'eth') ?? enabled[0])?.id) ?? null;

  // P2（2026-12-01，SEO 走查）：浏览器页 WebPage + 面包屑 JSON-LD（标题/描述与 metadata 同源）。
  const explorerJsonLd = webPageJsonLd({
    siteUrl: SITE_URL,
    locale,
    path: '/explorer',
    name: pickSeoCopy(
      texts,
      'explorer',
      'title',
      brandTitle(seoDict(dict, 'explorer', 'title', 'Multi-Chain Blockchain Explorer')),
    ),
    description: pickSeoCopy(texts, 'explorer', 'description', seoDict(dict, 'explorer', 'hint', '')),
  });

  return (
    <main className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      {explorerJsonLd.map((node, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(node) }}
        />
      ))}
      <h1 className="text-3xl font-bold tracking-tight text-slate-50">{t(dict, 'explorer.title', 'Blockchain Explorer')}</h1>
      <p className="mt-2 max-w-3xl text-sm text-slate-400">
        {t(dict, 'explorer.hint', 'Supports 21 chains.')}{' '}
        {t(dict, 'explorer.hint2', 'Enter a wallet address, transaction hash/signature, block height or token contract address. The chain is auto-detected; if it is ambiguous, you choose the chain.')}
      </p>

      {/* P2-A E-2/E-3：统一搜索（自动识别建议下拉 + 本地历史），其余部分不动。
          2026-12-02 搜索条上移：移到页顶（H1 下方、MarketGrid 上方），首屏可见；
          同一个 SearchSuggestions 组件，识别/跳转逻辑一字不改。 */}
      <SearchSuggestions
        locale={locale}
        chains={enabled.map((meta) => ({ id: meta.id, name: meta.name, symbol: meta.symbol }))}
        preselectedChain={preselected}
        labels={{
          searchLabel: t(dict, 'explorer.searchLabel', 'Search address, transaction hash, block height or token contract'),
          placeholder: searchPlaceholder,
          chainLabel: t(dict, 'search.chain', 'Chain'),
          autoLabel: t(dict, 'search.auto', 'Auto-detect'),
          buttonLabel: t(dict, 'search.button', 'Search'),
          clearInput: t(dict, 'explorer.searchClearInput', 'Clear'),
          viewAll: t(dict, 'common.viewAll', 'View all'),
          history: t(dict, 'explorer.searchHistory', 'Recent searches'),
          clearAll: t(dict, 'explorer.searchClearAll', 'Clear all'),
          cancel: t(dict, 'explorer.searchCancel', 'Cancel'),
          noSuggestions: t(dict, 'explorer.searchNoSuggestions', 'No matching suggestions'),
          invalidInput: t(dict, 'explorer.searchInvalidInput', 'We couldn\u2019t recognise this input. Check the format, or pick a chain and try again.'),
          timeout: t(dict, 'explorer.searchTimeout', 'Still loading — the connection may be slow. You can retry.'),
          retry: t(dict, 'explorer.searchRetry', 'Retry'),
          searching: t(dict, 'explorer.searchSearching', 'Searching…'),
          typeAddress: t(dict, 'explorer.searchTypeAddress', 'Addresses'),
          typeTx: t(dict, 'explorer.searchTypeTx', 'Transactions'),
          typeBlock: t(dict, 'explorer.searchTypeBlock', 'Blocks'),
          typeToken: t(dict, 'explorer.searchTypeToken', 'Tokens'),
          chooseChainForToken: t(dict, 'explorer.searchChooseChainForToken', 'Choose a chain to view this token:'),
          removeItem: t(dict, 'explorer.searchRemoveItem', 'Remove'),
          supportedChains: t(dict, 'explorer.supportedChains', 'Supported chains'),
          clearFilters: t(dict, 'explorer.filterReset', 'Clear filters'),
        }}
      />

      {/* 2026-12-07 流式修复：数据区包 Suspense——页壳（标题/搜索框）不等
          上游数据先流式输出；冷渲染期间此处只显示数据区骨架，搜索框已可用。 */}
      <Suspense fallback={<ExplorerSectionsSkeleton />}>
        <ExplorerDataSections
          locale={locale}
          dict={dict}
          texts={texts}
          enabled={enabled}
          preselected={preselected}
          homeChainIdEarly={homeChainIdEarly}
        />
      </Suspense>

      <p className="mt-8 max-w-4xl text-xs leading-relaxed text-slate-400">
        {t(dict, 'explorer.dataNote', 'Data note: all results are real-time on-chain data, each labelled with its source and update time; no mock data is used. This explorer only runs queries you initiate; it offers no transfers, trading, wallet connections, monitoring, balance alerts or listeners. Chains that are not connected do not appear in the selector. Prices come from a multi-source engine (CoinGecko / CoinPaprika / Kraken / Binance) and show the source actually hit; assets without a quote show \u201cNo quote\u201d.')}
      </p>
    </main>
  );
}
