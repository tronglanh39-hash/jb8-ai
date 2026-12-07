/**
 * 浏览器结果页（Server Component，V3.8，21 链；2026-11-25 D 组 OKLink 化重做）。
 * P2-0 机械拆分（2026-11-30）：详情组件与共享片段已移入 ./_components/，
 * 本文件只剩路由入口：读 searchParams（q / chain / type / page / token /
 * tab / from / to / status / minAmount / maxAmount / dateFrom / dateTo），
 * 调 detectQuery20 + queryChain20，按类型分发到对应组件。行为不变。
 * 文案全部走 t('explorer.xxx', 'English fallback')，不新增 locales/*.json 条目。
 * 右侧广告位 A 只在有有效投放时占栏，无投放时单栏占满（见 AddressResult）。
 * 只读查询，不做转账、交易、钱包连接。
 */
import Link from 'next/link';
import { TimezoneToggle } from './ExplorerTime';
import { queryChain20, listEnabledChains20, type QueryResult20 } from '@/lib/chains';
import { getExplorerTxConfig } from '@/lib/chains/tx-config';
import { getDb } from '@/lib/d1';
import { translateChainError } from '@/lib/chains/notes-i18n';
import { getAdForSlot } from '@/lib/content';
import { getDictionary, normalizeLocale, type Locale } from '@/lib/i18n';
import { brandTitle, pageSeo, seoDict } from '@/lib/seo';
import {
  CHAIN_METAS,
  ChainError,
  detectQuery20,
  isChainId20,
  isQueryType20,
  resolveKnownToken,
  type AddressInfo20,
  type BlockInfo20,
  type ChainId20,
  type QueryType20,
  type TokenInfo20,
  type TxInfo20,
} from '@/lib/chains/types';
import { getLabels } from './_components/labels';
import type { ExplorerQuery } from './_components/types';
import { candidateChains, explorerLink, fmtTemplate, isBareKnownTokenName, resultHref } from './_components/utils';
import { AddressResult } from './_components/AddressResult';
import { TxResult } from './_components/TxResult';
import { TokenResult } from './_components/TokenResult';
import { BlockResult } from './_components/BlockResult';

/**
 * 结果页元数据（P0-1）：查询结果页不参与索引（robots index:false）；
 * canonical 自引用且去查询串（不含 ?q=… 等参数），标题取词典 explorer.resultTitle。
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<import('next').Metadata> {
  const { locale: rawLocale } = await params;
  const locale = normalizeLocale(rawLocale);
  const dict = (await getDictionary(locale)) as unknown as Record<string, unknown>;
  return pageSeo({
    locale,
    path: '/explorer/result',
    title: brandTitle(seoDict(dict, 'explorer', 'resultTitle', 'Results')),
    description: seoDict(dict, 'seo', 'explorerResultDesc', 'On-chain lookup results.'),
    indexable: false,
  });
}

interface ResultPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    q?: string;
    chain?: string;
    type?: string;
    page?: string;
    token?: string;
    tab?: string;
    from?: string;
    to?: string;
    status?: string;
    direction?: string;
    minAmount?: string;
    maxAmount?: string;
    dateFrom?: string;
    dateTo?: string;
  }>;
}

export default async function ExplorerResultPage({ params, searchParams }: ResultPageProps) {
  const { locale } = await params;
  const sp = await searchParams;
  const q = (sp.q ?? '').trim();
  const explorerHref = `/${locale}/explorer`;
  const labels = await getLabels(locale);
  const enabledChains = await listEnabledChains20();
  // F1（N15）：分页上限与筛选扫描窗口走后台配置（默认各 10 页/100 笔）。
  const txCfg = await getExplorerTxConfig(getDb());
  const page = Math.max(1, Math.min(txCfg.maxPages, Number(sp.page ?? '1') || 1));
  const tokenFilter = (sp.token ?? 'all').trim() || 'all';
  const tab: ExplorerQuery['tab'] =
    sp.tab === 'token' || sp.tab === 'balances' ? sp.tab : 'txs';
  const filters = {
    from: (sp.from ?? '').trim(),
    to: (sp.to ?? '').trim(),
    status: (sp.status ?? '').trim(),
    // P2-F E-11：方向筛选（in | out | self），非法值由入口 queryChain20 忽略。
    direction: (sp.direction ?? '').trim(),
    minAmount: (sp.minAmount ?? '').trim(),
    maxAmount: (sp.maxAmount ?? '').trim(),
    dateFrom: (sp.dateFrom ?? '').trim(),
    dateTo: (sp.dateTo ?? '').trim(),
  };

  if (!q) {
    return (
      <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold text-slate-50">{labels.enterQuery}</h1>
        <p className="mt-2 text-sm text-slate-400">{labels.enterQueryHint}</p>
        <Link href={explorerHref} className="mt-4 inline-block text-sky-300">
          {labels.backToExplorer}
        </Link>
      </div>
    );
  }

  const detected = detectQuery20(q);
  const chain: ChainId20 | null = isChainId20(sp.chain) ? sp.chain : (detected?.chain ?? null);
  const type: QueryType20 | null = isQueryType20(sp.type) ? sp.type : (detected?.type ?? null);

  // P2-D 裸代币名口子：q 为已核实代币名/符号（如 USDT / Tether）而不是
  // 合约地址时，绝不进“选链 → getToken(裸名)”路径（适配器只接受合约
  // 地址，必失败）。正确处理：说明需合约/mint 地址，并给出该代币已核实
  // 的各链合约地址入口（取自 KNOWN_TOKENS20 / USDT_CONTRACTS20 的真实
  // 数据）；未收录的代币名不在此拦截，仍走下方“无法识别”分支。
  // 本拦截与 chain/type 参数无关：即使用户直接拼 ?q=USDT&chain=eth
  // &type=token 也一样拦截，不调 queryChain20。
  if (isBareKnownTokenName(q)) {
    const known = resolveKnownToken(q);
    const contracts = (
      known ? (Object.entries(known.contracts) as [ChainId20, string | undefined][]) : []
    )
      .filter((entry): entry is [ChainId20, string] => typeof entry[1] === 'string' && entry[1].length > 0)
      .filter(([c]) => enabledChains.some((m) => m.id === c));
    return (
      <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold text-slate-50">{labels.bareTokenTitle}</h1>
        <p className="mt-2 break-all text-sm text-slate-400">
          {fmtTemplate(labels.bareTokenBody, { q })}
        </p>
        {contracts.length > 0 && known && (
          <>
            <h2 className="mt-6 text-base font-semibold text-slate-100">
              {labels.verifiedContracts} ({known.symbol} — {known.name})
            </h2>
            <ul className="mt-3 space-y-2">
              {contracts.map(([c, contract]) => (
                <li key={c}>
                  <Link
                    href={resultHref(locale, {
                      q: contract, chain: c, type: 'token', page: 1, token: 'all', tab: 'txs',
                      from: '', to: '', status: '', minAmount: '', maxAmount: '', dateFrom: '', dateTo: '',
                    })}
                    className="inline-block break-all rounded-full border border-white/15 px-4 py-2 text-sky-300 transition hover:border-white/30 hover:bg-white/5"
                  >
                    {CHAIN_METAS[c].name} · <span className="font-mono">{contract}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        <Link href={explorerHref} className="mt-6 inline-block text-sm text-sky-300">
          {labels.backToExplorer}
        </Link>
      </div>
    );
  }

  // 链有歧义（如 0x 地址分不清 ETH/BSC/各 L2、纯数字区块高度）：让用户选择链
  if (!chain && type) {
    const candidates = candidateChains(type, q).filter((c) =>
      enabledChains.some((m) => m.id === c),
    );
    return (
      <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold text-slate-50">{labels.chooseChain}</h1>
        <p className="mt-2 break-all text-sm text-slate-400">
          {fmtTemplate(labels.chooseChainHint, { q })}
        </p>
        <ul className="mt-6 space-y-2">
          {candidates.map((c) => (
            <li key={c}>
              <Link
                href={resultHref(locale, {
                  q, chain: c, type, page: 1, token: 'all', tab: 'txs',
                  from: '', to: '', status: '', minAmount: '', maxAmount: '', dateFrom: '', dateTo: '',
                })}
                className="inline-block rounded-full border border-white/15 px-4 py-2 text-sky-300 transition hover:border-white/30 hover:bg-white/5"
              >
                {CHAIN_METAS[c].name} ({CHAIN_METAS[c].symbol})
              </Link>
            </li>
          ))}
        </ul>
        {type === 'address' && q.startsWith('0x') && (
          <p className="mt-4 text-sm text-slate-400">{labels.sameFormatHint}</p>
        )}
        <Link href={explorerHref} className="mt-6 inline-block text-sm text-slate-400">
          {labels.backToExplorer}
        </Link>
      </div>
    );
  }

  if (!chain || !type) {
    // 明确提示输入错在哪：按输入形态给出格式指引，而不是只说“无法识别”。
    const hints: string[] = [];
    if (q.startsWith('0x')) {
      if (/^0x[0-9a-fA-F]*$/.test(q) && q.length !== 42 && q.length !== 66) {
        hints.push(fmtTemplate(labels.hint0xLength, { n: String(q.length) }));
      } else if (!/^0x[0-9a-fA-F]*$/.test(q)) {
        hints.push(labels.hint0xChars);
      }
    } else if (/^\d+$/.test(q) && q.length > 10) {
      hints.push(labels.hintBlockHeight);
    } else if (/^[13]/.test(q) || q.startsWith('bc1')) {
      hints.push(labels.hintBtc);
    } else if (q.startsWith('T')) {
      hints.push(labels.hintTron);
    } else if (q.startsWith('cosmos1')) {
      hints.push(labels.hintCosmos);
    } else if (q.startsWith('addr1')) {
      hints.push(labels.hintCardano);
    } else if (q.startsWith('G')) {
      hints.push(labels.hintStellar);
    } else if (q.startsWith('r')) {
      hints.push(labels.hintXrp);
    } else if (q.startsWith('D')) {
      hints.push(labels.hintDoge);
    } else if (q.startsWith('L') || q.startsWith('ltc1')) {
      hints.push(labels.hintLtc);
    } else if (/^[EU]Q/.test(q)) {
      hints.push(labels.hintTon);
    } else if (q.endsWith('.near')) {
      hints.push(labels.hintNear);
    } else {
      hints.push(labels.hintFormats);
    }
    return (
      <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold text-slate-50">{labels.unrecognized}</h1>
        <p className="mt-2 break-all text-sm text-slate-400">
          {fmtTemplate(labels.unrecognizedBody, { q })}
        </p>
        <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-slate-400">
          {hints.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
        <Link href={explorerHref} className="mt-4 inline-block text-sky-300">
          {labels.backToExplorer}
        </Link>
      </div>
    );
  }

  const query: ExplorerQuery = {
    q, chain, type, page, token: tokenFilter, tab,
    from: filters.from, to: filters.to, status: filters.status,
    direction: filters.direction || undefined,
    minAmount: filters.minAmount, maxAmount: filters.maxAmount,
    dateFrom: filters.dateFrom, dateTo: filters.dateTo,
  };

  let data: QueryResult20;
  try {
    const minAmount = query.minAmount ? Number(query.minAmount) : undefined;
    const maxAmount = query.maxAmount ? Number(query.maxAmount) : undefined;
    data = await queryChain20(chain, type, q, {
      page,
      // P1 E-5：累计加载——结果页按 page 累计返回第 1..page 页交易。
      // 集成定夺（2026-11-30，第二批）：首屏即给 25 条先览（E-6），累计取数
      // 下限为 3 页——第 1 页只取 1 页时先览只能显示 10 条（P2-D 报告 §3.2）。
      cumulativePages: Math.max(page, 3),
      token: tokenFilter,
      tab,
      from: query.from || undefined,
      to: query.to || undefined,
      status: query.status || undefined,
      direction: query.direction || undefined,
      minAmount: minAmount !== undefined && Number.isFinite(minAmount) ? minAmount : undefined,
      maxAmount: maxAmount !== undefined && Number.isFinite(maxAmount) ? maxAmount : undefined,
      dateFrom: query.dateFrom || undefined,
      dateTo: query.dateTo || undefined,
    });
  } catch (error) {
    const message = error instanceof ChainError ? translateChainError(error.message, locale) : labels.queryFailed;
    const retryHref = resultHref(locale, query);
    return (
      <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold text-slate-50">{labels.queryFailed}</h1>
        <p className="mt-2 text-sm text-slate-400">{message}</p>
        {error instanceof ChainError && error.code === 'CHAIN_DISABLED' && (
          <p className="mt-2 text-sm text-slate-400">{labels.chainDisabled}</p>
        )}
        <div className="mt-4 flex gap-4">
          <Link href={retryHref} className="rounded-full bg-violet-500/90 px-4 py-2 text-white">
            {labels.retry}
          </Link>
          <Link href={explorerHref} className="rounded-full border border-white/15 px-4 py-2 text-slate-200">
            {labels.backToExplorer}
          </Link>
        </div>
      </div>
    );
  }

  // 广告位 A 只在有有效投放时占右侧栏：无投放时 AdSlot 返回 null，但外层
  // 300px 栅格列仍会留白（线上复验问题 1），故先查一次投放决定布局；
  // 有投放时 aside 内再由 AdSlot 取同一投放渲染（D1 读为单条索引查询）。
  const hasAdA =
    type === 'address' ? (await getAdForSlot('A', locale as Locale)) !== null : false;

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-50">{labels.resultTitle}</h1>
      <p className="mt-2 break-all text-sm text-slate-400">
        {CHAIN_METAS[chain].name} ·{' '}
        {type === 'address' ? labels.addressLabel : type === 'tx' ? labels.txHash : type === 'token' ? labels.token : labels.block} ·{' '}
        <span className="font-mono">{q}</span>
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-3 text-sm">
        <a
          href={explorerLink(chain, type, q)}
          target="_blank"
          rel="noreferrer"
          className="text-sky-300"
        >
          {/* P1 E-2：文案用对外浏览器品牌名（如 Tronscan），链接仍为
              explorerUrl（TRON 即 tronscan.org），两者一致。 */}
          {fmtTemplate(labels.viewInExplorer, { source: CHAIN_METAS[chain].explorerName })}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>
        </a>
        {/* P1 L-3：时区切换（默认 UTC），本页全部时间同步切换。 */}
        <TimezoneToggle
          timezoneLabel={labels.timezone}
          utcLabel={labels.timezoneUtc}
          localLabel={labels.timezoneLocal}
        />
      </p>

      <div className="mt-6">
        {type === 'address' && (
          <AddressResult
            data={data as AddressInfo20}
            locale={locale}
            labels={labels}
            query={query}
            enabledChains={enabledChains}
            hasAd={hasAdA}
            maxPages={txCfg.maxPages}
            scanCount={txCfg.filterScanPages * 10}
          />
        )}
        {type === 'tx' && <TxResult data={data as TxInfo20} labels={labels} locale={locale} />}
        {type === 'token' && <TokenResult data={data as TokenInfo20} labels={labels} locale={locale} />}
        {type === 'block' && <BlockResult data={data as BlockInfo20} labels={labels} locale={locale} query={query} enabledChains={enabledChains} />}
      </div>

      <Link href={explorerHref} className="mt-6 inline-block text-sm text-slate-400">
        {labels.backToExplorer}
      </Link>
    </div>
  );
}
