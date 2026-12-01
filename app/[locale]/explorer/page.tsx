/**
 * 区块链浏览器首页（Server Component，force-dynamic：最新区块为实时链上数据）。
 * 链选择器：搜索框上方一排链芯片（前 6 条启用链）+ “更多链”下拉（其余启用链）；
 * 未接通/已停用的链不显示在选择器里。每个启用链一张卡片：数据源、网络状态、
 * 最新区块高度（1 次上游调用，失败显示“暂无”，不阻塞其他链）、示例地址。
 * 只读查询，不做转账、交易、钱包连接。
 * 2026-11-25 D 组：容器改为全站统一 max-w-7xl（旧 max-w-5xl 在宽屏上
 * 两侧留白过大）；卡片/芯片/按钮改为深色主题通用样式；硬编码中文全部
 * 改为 t('explorer.xxx', 'English fallback')；页脚报价来源文案改为实际
 * 的多源引擎说明（旧文案写死“CoinGecko（主）与 Binance（备）”）。
 */
import type { Metadata } from 'next';
import { listEnabledChains20, getLatestHeight20, queryChain20, type ChainId20 } from '@/lib/chains';
import { getPrices, priceSourceLabel } from '@/lib/chains/price';
import type { BlockInfo20 } from '@/lib/chains/types';
import { ChainWall, type ChainWallItem } from '@/components/explorer/ChainWall';
import { HomeModules, type ExplorerOverview, type LatestBlockItem } from '@/components/explorer/HomeModules';
import MarketGrid from '@/components/explorer/MarketGrid';
import LogoTrack from '@/components/LogoTrack';
import { getHomeData } from '@/lib/content';
import { getHomeCarouselCategories } from '@/lib/site-config';
import { fmt } from '@/lib/apps-strings';
import { formatRelativeTime } from './result/_components/utils';
import { getDictionary } from '@/lib/i18n';
import { brandTitle, pageSeo, pickSeoCopy, seoDict } from '@/lib/seo';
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

// 首页每链最新高度的单链预算：首页传 maxAttempts=1（只取首选节点、
// 不重试），适配器每路单设 5s 上限；各链并行取数，最慢链决定整页
// 渲染时间。用户主动查询（结果页）不传 maxAttempts，保持全部节点
// 故障转移 + 重试。
// 例外（2026-11-30 第二轮修复，第三轮改语义，第四轮再改 TON）：首页链
// 传 maxAttempts=2——首页链高度为空会让“最新区块”整栏直接失败
// （homeBlocksFailed），值得多花 1 次子请求买一次故障转移；TON 高度
// 第四轮传 maxAttempts=6 + allowStaleHeight（见 lib/chains/ton.ts 的
// 三源循环 [v2, TonAPI, v3] + 30s 高度缓存；诊断：TonAPI 从 Workers
// 出口匿名日流量已耗尽、toncenter v2 单次约 24% 成功率，6 次循环约
// 56% 成功，缓存命中时热渲染 0 上游调用）。其余链仍为 1，高度失败
// 只显示“暂无”，不挤占区块预算。
const FETCH_TIMEOUT_MS = 12000;

async function latestHeight(
  chain: ChainId20,
  maxAttempts: number,
  allowStaleHeight = false,
): Promise<number | null> {
  try {
    const result = await Promise.race([
      getLatestHeight20(chain, { maxAttempts, allowStaleHeight }),
      new Promise<never>((_resolve, reject) =>
        setTimeout(() => reject(new Error('timeout')), FETCH_TIMEOUT_MS),
      ),
    ]);
    return result;
  } catch {
    return null;
  }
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
  const ov = (page: string, key: string, fallback: string): string =>
    texts.get(`${page}:${key}`) ?? fallback;
  const searchPlaceholder = ov(
    "explorer",
    "search_placeholder",
    t(dict, 'explorer.searchPlaceholder', 'Address / tx hash / block height / token contract address'),
  );

  const enabled = await listEnabledChains20();
  const preselected = enabled.some((m) => m.id === chainParam) ? (chainParam as string) : '';
  // 首页链（默认 ETH）须在高度取数前定下来：它的高度决定区块栏成败，
  // 取数时给 maxAttempts=2（见 latestHeight 上方注释）。
  const homeChainIdEarly =
    (preselected !== '' ? preselected : (enabled.find((m) => m.id === 'eth') ?? enabled[0])?.id) ?? null;
  const heights = new Map<ChainId20, number | null>();
  await Promise.all(
    enabled.map(async (meta) => {
      heights.set(
        meta.id,
        // TON 高度传 maxAttempts=6 + allowStaleHeight（第四轮）：三源循环
        // [v2, TonAPI, v3]，30s 缓存，热渲染 0 上游调用。
        await latestHeight(
          meta.id,
          meta.id === 'ton' ? 6 : meta.id === homeChainIdEarly ? 2 : 1,
          meta.id === 'ton',
        ),
      );
    }),
  );

  // P2-C E-4/E-5（2026-11-30，第二批合入）：链墙与首页模块取数——只用
  // 现有查询函数，不改适配器；无真实数据源的项传 null/[]，组件按
  // “无数据不渲染、不编数”处理（平均费、市值、TPS、Gas、最新交易、
  // 热门代币暂无来源，见 docs/BATCH2_P2C_20261130.md §3）。
  //
  // 取数顺序与批量（2026-11-30 缺陷修复，见 docs/STAGING_DEFECT_FIX_20261130.md §1；
  // 2026-11-30 生产实拍失败 2 根因修复：冷启动扇出超限）：
  // Workers 单次调用子请求上限 50；旧顺序（21 链高度 + 21 链各 5 报价源
  // 约 105 次 + 6 区块查询 12 次，冷渲染约 138 次）排在最后的区块查询
  // 全部撞上限失败（staging 实拍“最新区块”整栏加载失败，日志原文
  // "Too many subrequests by single Worker invocation"）。2026-11-30 的
  // 重排只改了顺序，未改总量——生产实拍首次加载仍失败：实测冷渲染
  // 约 86+ 次（高度 41 次含故障转移 + 报价 45 次，区块未及跑就撞上限，
  // 报价随后全无预算 → 全链价格“暂无”；TON 高度与价格双失 → 链墙无卡片）。
  // 本次修总量，不只改顺序：
  // 高度（21 链，maxAttempts=1 只取首选节点、不重试，约 25 次：BTC 一轮
  // 3 路并行、TRON/DOGE 各 2 路、其余 1 路）→ 区块（6 次，maxAttempts=1）
  // → 报价一次批量取（getPrices lazyPerCoin：批量源 CoinGecko/CoinLore/
  // Binance 各 1 次，逐币源 Kraken/CoinPaprika 只补仍缺价的币种；批量源
  // 健康时整批约 3-4 次）。冷渲染典型约 34 次，留足上限余量；批量源
  // 全败的最坏情况逐币源才全量补位，区块已先拿到，整栏不再失败，
  // 只个别价格暂无。单链首选节点失败时该链高度显示“暂无”，由重试/
  // 下次渲染恢复（暖调用走内存缓存，30-60s 内不再发上游请求）。
  //
  // 第二轮（2026-11-30，同一失败的续修）：修完总量后价格与 TON 卡片
  // 好了，但区块栏冷启动仍不稳定（staging 7 次抓取：2 次整栏失败、
  // 2 次只出 1–3 个区块）。根因已变，不再是扇出超限——报价在区块之后
  // 取数却每次都成功，若上限还在撞，报价会先失败。实时 Worker 日志：
  // ethereum.publicnode.com 的 eth_getBlockByNumber 同一渲染内 6 次全
  // 部 429，polygon.publicnode.com 与 blockcypher 亦 429，1rpc.io/avax/c
  // 额度耗尽（code -32001）。即 maxAttempts=1 的代价：首选端点对共享
  // Workers 出口 IP 限流，6 个区块查询同打一个端点一起被限，又零故障
  // 转移。故本轮给区块恢复有限故障转移（maxAttempts=2，顺序试下一个
  // 节点，只在失败时多发请求），首页链与 TON 高度亦给 maxAttempts=2
  // （各至多 +1 次）。扇出账（实测脚本见
  // ~/workspace/automation-scripts/explorer-fanout-round2-20261130.mts）：
  // 健康约 35 次（高度 25 + 区块 6 + 报价 3–4）；首选端点限流时约
  // 41–43 次（高度 27 + 区块 12 + 报价 3–4）；BTC 首页最坏约 47 次
  // （高度 27 + 区块 18 + 报价 3–4，BTC 区块内层 Esplora 只试首源、
  // 第 2 次走 Blockchair，见 lib/chains/utxo.ts）。保护策略是顺序本身：
  // 高度与区块有硬上限（≤ 45 次），报价排最后、失败只降级为个别价格
  // “暂无”，绝不再让区块栏因预算耗尽整栏失败。Avalanche 首选已从
  // 1rpc 换为 drpc（D1 旧行读时改写，见 lib/chains/config.ts）。
  //
  // 第三轮（2026-11-30，TON 变体未过关）：第二轮重推后默认页冷启动
  // 5/5 通过，但 ?chain=ton 3 次 0 次出满 6 区块、TON 高度仅 2/5。
  // 核实：TON 适配器此前根本不走 tonapi.io——toncenterGet 只挑 toncenter，
  // tonapi 只用于交易详情与 Jetton；6 个区块查询并行突发 + 同节点重试，
  // 在共享 Workers 出口 IP 上被 toncenter 1 req/s 限流打满 429。本轮
  // （见 lib/chains/ton.ts）：区块/高度按源交替尝试（偶数次 toncenter、
  // 奇数次 TonAPI：区块走 /v2/blockchain/blocks/{元组 id}，高度走
  // /v2/blockchain/masterchain-head），且同一宿主的调用以 ≥1.05s 间隔
  // 串行（模块级节流队列，两宿主各一条）。扇出账不变：健康时 TON 首页
  // 约 35 次；toncenter 区块全 429 时 6 区块走 TonAPI 兜底，约 41 次；
  // 最坏（高度与区块同时触发兜底）约 43–44 次，仍在 50 上限内。
  //
  // 第四轮（2026-11-30，先诊断后修复）：第三轮重推后 ?chain=ton 仍
  // 0/5 出满 6 区块、TON 高度 2/9。诊断（临时 Worker 从 Workers 出口
  // 实测 21 轮）：toncenter v2 高度 5/21（429）、TonAPI 0/21（匿名档
  // 日流量耗尽，2026-12-01 00:00 UTC 重置）、v3 高度/区块各 1/8、
  // v2 区块头 1/4；429 均 ~95–550ms 快速返回，不是 12s 竞速问题；
  // 两源在本机均健康，证实是共享出口 IP 限流；无可用第三匿名源。
  // 本轮（见 lib/chains/ton.ts）：① tonFetchJson 失败记 console.warn
  // （源、kind、状态/错误、耗时）；② 高度三源循环 [v2, TonAPI, v3]
  // （maxAttempts=6）+ 30s 高度缓存（allowStaleHeight，仅首页）；
  // ③ 区块批量路径：?chain=ton 时 6 个并行 getBlock 共享一次 v3
  // /blocks 取最新 10 块（取其中 6 个高度；批量重试封顶 4 次，未命中
  // 单块兜底封顶 1 次 v2，区块缓存 cap 32）；④ 429 退避 1000ms → 500ms；⑤ 可选 API Key
  // 透传（TONCENTER_API_KEY / TONAPI_API_KEY，无 Key 时匿名——Key
  // 是根本解，匿名单次冷渲染成功率约 1/3，无法做到每次 6/6）。
  // 扇出账：健康约 29 次（高度 25 + 批量区块 1 + 报价 3）；最坏约
  // 43 次（高度 30 + 区块 10 + 报价 3），仍在 50 上限内。
  const homeChainMeta = enabled.find((m) => m.id === homeChainIdEarly) ?? null;
  const homeChainId = homeChainMeta?.id ?? null;
  let homeOverview: ExplorerOverview | null = null;
  let homeBlocks: LatestBlockItem[] = [];
  let homeBlocksFailed = false;
  if (homeChainMeta && homeChainId) {
    const homeHeight = heights.get(homeChainId) ?? null;
    if (homeHeight !== null) {
      const timeLabels = {
        timeJustNow: t(dict, 'explorer.timeJustNow', 'just now'),
        timeMinutesAgo: t(dict, 'explorer.timeMinutesAgo', '{count} min ago'),
        timeHoursAgo: t(dict, 'explorer.timeHoursAgo', '{count} h ago'),
        timeDaysAgo: t(dict, 'explorer.timeDaysAgo', '{count} d ago'),
      };
      const blockResults = await Promise.all(
        Array.from({ length: 6 }, (_, i) => homeHeight - i).map(async (h) => {
          try {
            const r = await Promise.race([
              // 区块 maxAttempts=2（2026-11-30 第二轮修复，第三轮改语义）：
              // maxAttempts=1 时 6 个区块查询同时打首选节点 publicnode，
              // 一起吃 429 → 整栏失败；第 2 次顺序试下一个节点（ETH 为
              // drpc），健康时仍为 6 次，只在首选失败时才多花 6 次。
              // BTC 区块第 2 次走 Blockchair（见 lib/chains/utxo.ts 的
              // 预算内层封顶），TON 区块第 2 次走 TonAPI（见
              // lib/chains/ton.ts 的按源交替 + 节流串行）。
              // 第四轮：首页链为 TON 时传 bulkBlocks + maxAttempts=6——
              // 6 个并行 getBlock 共享一次 toncenter v3 /blocks 批量调用
              // 取最新 10 块（取其中 6 个高度，limit=10 覆盖 v2 高度与
              // v3 窗口的 tip 偏差），不再是 6 个独立的单块查询各自抽
              // 限流彩票。
              queryChain20(homeChainId, 'block', String(h), {
                maxAttempts: homeChainId === 'ton' ? 6 : 2,
                bulkBlocks: homeChainId === 'ton',
              }),
              new Promise<never>((_resolve, reject) =>
                setTimeout(() => reject(new Error('timeout')), FETCH_TIMEOUT_MS),
              ),
            ]);
            if (r && typeof r === 'object' && 'height' in r) {
              const b = r as BlockInfo20;
              const nowMs = Date.parse(b.fetchedAt);
              return {
                height: b.height,
                hash: b.hash ?? null,
                age: b.timestamp ? formatRelativeTime(b.timestamp, nowMs, timeLabels) : null,
                timestamp: b.timestamp,
                txCount: b.txCount ?? null,
                producer:
                  typeof b.extra?.miner === 'string' ? (b.extra.miner as string) : null,
                source: homeChainMeta.source,
              } satisfies LatestBlockItem;
            }
            return null;
          } catch {
            return null;
          }
        }),
      );
      homeBlocks = blockResults.filter((b): b is LatestBlockItem => b !== null);
      homeBlocksFailed = homeBlocks.length === 0;
    } else {
      homeBlocksFailed = true;
    }
  }
  // 部分加载（2026-12-01 ETH 部分渲染提示 §5.2）：页面恰好取 6 个高度，活链
  // 永远有 ≥6 个区块，故 1–5 条 ⟺ 部分查询失败；0 条时 homeBlocksFailed 已覆盖。
  const homeBlocksPartial = homeBlocks.length > 0 && homeBlocks.length < 6;
  // 全链报价一次批量取（与逐链 getChainPrice 同口径：同一批中位数引擎、
  // 同一 sources[id] 展示源；Base 与 ETH 共用 coingeckoId 'ethereum'，
  // getPrices 内去重，两链取同一报价，与旧行为一致）。
  // lazyPerCoin：批量源先行、逐币源只补缺价币种（见 lib/chains/price.ts），
  // 把冷渲染报价扇出从约 45 次压到约 3-4 次，见上方取数顺序注释。
  let batchPrices: Awaited<ReturnType<typeof getPrices>> | null = null;
  try {
    batchPrices = await getPrices(enabled.map((m) => m.coingeckoId), { lazyPerCoin: true });
  } catch {
    batchPrices = null;
  }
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
      // 市值：现有报价引擎不提供，恒为 null，ChainWall 渲染“不支持”。
      marketCapUsd: null,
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
    };
  });
  // 合作品牌行（2026-12-01 浏览器改版）：与主页同款 LogoTrack
  // "JB8 Web3 Partners"；展示逻辑 CEX 在前，然后 DEX，然后博彩类（类内
  // 保持 getHomeData 原顺序）；Fun Web 不进轮播（getHomeCarouselCategories
  // 决定三类）。D1 读取，不占 fetch 子请求预算。
  const homeData = await getHomeData(locale);
  const carouselCategories = await getHomeCarouselCategories(getDb());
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
      marketCapUsd: null,
      tps: null,
      gasDisplay: null,
      latestBlock: homeHeight,
      failed: batchPrices === null && homeHeight === null,
    };
  }

  return (
    <main className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-slate-50">{t(dict, 'explorer.title', 'Blockchain Explorer')}</h1>
      <p className="mt-2 max-w-3xl text-sm text-slate-400">
        {t(dict, 'explorer.hint', 'Supports 21 chains.')}
        {t(dict, 'explorer.hint2', 'Enter a wallet address, transaction hash/signature, block height or token contract address. The chain is auto-detected; if it is ambiguous, you choose the chain.')}
      </p>

      {/* 2026-12-01 浏览器改版：行情区（主页同款 2 列卡片，币图标在前）
          + 合作品牌行（JB8 Web3 Partners，CEX → DEX → 博彩类），均在链墙之前。 */}
      <MarketGrid
        items={marketItems}
        locale={locale}
        labels={{
          title: t(dict, 'home.prices', 'Live Prices'),
          volume24h: t(dict, 'market.volume24h', '24h volume'),
          noQuote: t(dict, 'market.noQuote', 'No quote'),
        }}
      />
      <div className="mt-8">
        <LogoTrack
          title={ov('home', 'partners_title', t(dict, 'home.partners', 'JB8 Web3 Partners'))}
          subtitle={fmt(
            ov(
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
          notSupported: t(dict, 'explorer.notSupported', 'Not supported'),
          noData: t(dict, 'explorer.noData', 'Not available'),
          dataSource: t(dict, 'explorer.dataSource', 'Data source'),
          priceSource: t(dict, 'explorer.priceSource', 'Price sources'),
          viewChain: t(dict, 'explorer.chainWallViewChain', 'View chain'),
        }}
      />

      {/* P2-A E-2/E-3：统一搜索（自动识别建议下拉 + 本地历史），其余部分不动。 */}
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

      {/* P2-C E-5：浏览器首页模块（概览卡 + 最新区块/交易双栏 + 热门代币）；
          旧链卡片区与 ChainWall 重复，合入时删除（见 docs/BATCH2_P2C_20261130.md §6.2）。
          最新交易与热门代币暂无真实数据源，传 [] 隐藏对应栏目，不编数。 */}
      {homeChainId && (
        <HomeModules
          locale={locale}
          chainId={homeChainId}
          overview={homeOverview}
          latestBlocks={homeBlocks}
          blocksFailed={homeBlocksFailed}
          blocksPartial={homeBlocksPartial}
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
            latestBlocks: t(dict, 'explorer.homeLatestBlocks', 'Latest blocks'),
            latestTxs: t(dict, 'explorer.homeLatestTxs', 'Latest transactions'),
            hotTokens: t(dict, 'explorer.homeHotTokens', 'Popular tokens'),
            noData: t(dict, 'explorer.noData', 'Not available'),
            loadFailed: t(dict, 'explorer.homeLoadFailed', "Couldn't load this section. The data source may be down."),
            loadPartial: t(dict, 'explorer.homeLoadPartial', "Some data didn't finish loading. Refresh to retry."),
            retry: t(dict, 'explorer.retry', 'Retry'),
            viewAll: t(dict, 'common.viewAll', 'View all'),
            txCount: t(dict, 'explorer.homeTxCount', 'Transactions'),
            producer: t(dict, 'explorer.homeProducer', 'Producer'),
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

      <p className="mt-8 max-w-4xl text-xs leading-relaxed text-slate-400">
        {t(dict, 'explorer.dataNote', 'Data note: all results are real-time on-chain data, each labelled with its source and update time; no mock data is used. This explorer only runs queries you initiate; it offers no transfers, trading, wallet connections, monitoring, balance alerts or listeners. Chains that are not connected do not appear in the selector. Prices come from a multi-source engine (CoinGecko / CoinPaprika / Kraken / CoinLore / Binance) and show the source actually hit; assets without a quote show \u201cNo quote\u201d.')}
      </p>
    </main>
  );
}
