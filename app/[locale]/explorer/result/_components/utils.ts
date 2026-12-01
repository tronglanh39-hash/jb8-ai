/* P2-0 机械拆分（2026-11-30）：原 page.tsx 内联定义逐字移出，不改行为。 */
import {
  CHAIN_METAS,
  knownTokenContract,
  matchChainsForQuery,
  resolveKnownToken,
  type ChainId20,
  type QueryType20,
  type TxStatus,
} from '@/lib/chains/types';
import type { ExplorerQuery, ResultLabels } from './types';

/** P2-D E-6：交易页签先览条数（Etherscan/Basescan 25 条先览 + View all 模式）。 */
export const PREVIEW_TX_COUNT = 25;
/** P2-D E-6：持仓客户端分页每页条数。 */
export const HOLDINGS_PAGE_SIZE = 10;

/**
 * 屏幕显示与 CSV 导出共用的行切片（2026-11-30 缺陷修复，见
 * docs/STAGING_DEFECT_FIX_20261130.md §2）：第 1 页只取前 25 笔先览，
 * 其余页取累计加载的全部行。AddressResult 的 displayTxs 与
 * /api/blockchain/export 必须用同一函数切片，否则文案与导出行为
 * 会再次互相矛盾。
 */
export function sliceDisplayedTxs<T>(rows: T[], page: number): T[] {
  return page === 1 ? rows.slice(0, PREVIEW_TX_COUNT) : rows;
}

/**
 * P2-D 裸代币名口子：输入是已核实代币名/符号（如 USDT / Tether）而不是
 * 合约地址时返回 true。真：绝不能进“选链 → getToken(裸名)”路径
 * （适配器只接受合约地址，必失败）；假：合约地址、未知名、其他格式
 * 均走原有路由（未知名仍进“无法识别”分支）。
 */
export function isBareKnownTokenName(q: string): boolean {
  return resolveKnownToken(q) !== null && knownTokenContract(q) === null;
}

/** P2-D E-7：交易执行结果（Tronscan Result 字段口径）。 */
export type TxResultKind = 'success' | 'failed' | 'pending' | 'unknown';
export function txResultKind(status: TxStatus | string): TxResultKind {
  if (status === 'confirmed') return 'success';
  if (status === 'failed') return 'failed';
  if (status === 'pending') return 'pending';
  return 'unknown';
}

/** P2-D E-7：上链确认状态（Tronscan Status 字段口径：失败交易本身已上链，算已确认）。 */
export type TxConfirmationState = 'confirmed' | 'unconfirmed' | 'unknown';
export function txConfirmationState(status: TxStatus | string): TxConfirmationState {
  if (status === 'confirmed' || status === 'failed') return 'confirmed';
  if (status === 'pending') return 'unconfirmed';
  return 'unknown';
}

/** P2-D E-7/E-8：绝对时间（UTC，服务端渲染确定性文本，与时区切换无关）。 */
export function formatUtcAbsolute(value: string | number): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return `${d.toISOString().replace('T', ' ').slice(0, 19)} UTC`;
}

/** P2-D E-7/E-8：相对时间（与绝对 UTC 并列；未来时间按“刚刚”处理，不编负数）。 */
export function formatRelativeTime(
  value: string | number,
  nowMs: number,
  labels: Pick<ResultLabels, 'timeJustNow' | 'timeMinutesAgo' | 'timeHoursAgo' | 'timeDaysAgo'>,
): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  if (Number.isNaN(nowMs)) return labels.timeJustNow;
  const diffSec = Math.max(0, Math.floor((nowMs - d.getTime()) / 1000));
  if (diffSec < 60) return labels.timeJustNow;
  const minutes = Math.floor(diffSec / 60);
  if (minutes < 60) return fmtTemplate(labels.timeMinutesAgo, { count: String(minutes) });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return fmtTemplate(labels.timeHoursAgo, { count: String(hours) });
  return fmtTemplate(labels.timeDaysAgo, { count: String(Math.floor(hours / 24)) });
}

/** P2-D E-6：持仓排序/搜索/分页的最小视图（纯函数，便于单测；渲染仍用 HoldingRow）。 */
export interface HoldingView {
  key: string;
  symbol: string;
  name: string | null;
  contractAddress: string | null;
  /** 余额数值（解析失败为 null，排序时沉底）。 */
  balanceNum: number | null;
  /** 估值（美元），无报价为 null，排序时沉底。 */
  valueUsd: number | null;
}

export type HoldingSortKey = 'value-desc' | 'value-asc' | 'balance-desc' | 'name-asc';

/** 按符号/名称/合约地址子串过滤（大小写不敏感；空查询返回全部）。 */
export function filterHoldingViews(items: HoldingView[], query: string): HoldingView[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((it) =>
    [it.symbol, it.name ?? '', it.contractAddress ?? ''].some((s) => s.toLowerCase().includes(q)),
  );
}

/** 排序：无值（null）一律沉底，不参与大小比较。 */
export function sortHoldingViews(items: HoldingView[], sort: HoldingSortKey): HoldingView[] {
  const out = [...items];
  const numOrNull = (v: number | null): number | null => (v === null || Number.isNaN(v) ? null : v);
  switch (sort) {
    case 'value-asc':
      return out.sort((a, b) => {
        const av = numOrNull(a.valueUsd);
        const bv = numOrNull(b.valueUsd);
        if (av === null && bv === null) return 0;
        if (av === null) return 1;
        if (bv === null) return -1;
        return av - bv;
      });
    case 'balance-desc':
      return out.sort((a, b) => {
        const av = numOrNull(a.balanceNum);
        const bv = numOrNull(b.balanceNum);
        if (av === null && bv === null) return 0;
        if (av === null) return 1;
        if (bv === null) return -1;
        return bv - av;
      });
    case 'name-asc':
      return out.sort((a, b) => (a.symbol || '').localeCompare(b.symbol || ''));
    case 'value-desc':
    default:
      return out.sort((a, b) => {
        const av = numOrNull(a.valueUsd);
        const bv = numOrNull(b.valueUsd);
        if (av === null && bv === null) return 0;
        if (av === null) return 1;
        if (bv === null) return -1;
        return bv - av;
      });
  }
}

/** 持仓客户端分页切片（page 1 起；越界钳制到最后一页，不返回空页）。 */
export function paginateHoldingViews(items: HoldingView[], page: number, pageSize: number): HoldingView[] {
  if (items.length === 0) return [];
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const p = Math.min(Math.max(1, page), totalPages);
  return items.slice((p - 1) * pageSize, p * pageSize);
}

export function resultHref(locale: string, query: ExplorerQuery, overrides?: Partial<ExplorerQuery>): string {
  const merged = { ...query, ...overrides };
  const params = new URLSearchParams({ q: merged.q, chain: merged.chain, type: merged.type });
  if (merged.page > 1) params.set('page', String(merged.page));
  if (merged.token !== 'all') params.set('token', merged.token);
  if (merged.tab !== 'txs') params.set('tab', merged.tab);
  if (merged.from) params.set('from', merged.from);
  if (merged.to) params.set('to', merged.to);
  if (merged.status) params.set('status', merged.status);
  if (merged.direction) params.set('direction', merged.direction);
  if (merged.minAmount) params.set('minAmount', merged.minAmount);
  if (merged.maxAmount) params.set('maxAmount', merged.maxAmount);
  if (merged.dateFrom) params.set('dateFrom', merged.dateFrom);
  if (merged.dateTo) params.set('dateTo', merged.dateTo);
  return `/${locale}/explorer/result?${params.toString()}`;
}

export function exportHref(query: ExplorerQuery): string {
  // P2-F E-12：CSV 导出范围——导出接口按单页工作（page 缺省为 1），故本链接
  // 带当前页码（page > 1 时），始终导出当前筛选下屏幕显示的行（第 1 页
  // 25 笔先览，其余页累计行，见 sliceDisplayedTxs；2026-11-30 缺陷修复前
  // 此处写“当前页的 10 笔”，与首屏 25 条显示互相矛盾）；范围见结果页下方
  // csvScopeNote 文案（{count} 为实际显示行数）。
  const params = new URLSearchParams({ chain: query.chain, q: query.q, tab: query.tab === 'balances' ? 'txs' : query.tab });
  if (query.page > 1) params.set('page', String(query.page));
  if (query.token !== 'all') params.set('token', query.token);
  if (query.from) params.set('from', query.from);
  if (query.to) params.set('to', query.to);
  if (query.status) params.set('status', query.status);
  if (query.direction) params.set('direction', query.direction);
  if (query.minAmount) params.set('minAmount', query.minAmount);
  if (query.maxAmount) params.set('maxAmount', query.maxAmount);
  if (query.dateFrom) params.set('dateFrom', query.dateFrom);
  if (query.dateTo) params.set('dateTo', query.dateTo);
  return `/api/blockchain/export?${params.toString()}`;
}

export function explorerLink(chain: ChainId20, type: QueryType20, value: string): string {
  const base = CHAIN_METAS[chain].explorerUrl;
  switch (chain) {
    case 'tron':
      if (type === 'address' || type === 'token') return `${base}/#/address/${value}`;
      if (type === 'tx') return `${base}/#/transaction/${value}`;
      return `${base}/#/block/${value}`;
    case 'solana':
      if (type === 'address' || type === 'token') return `${base}/account/${value}`;
      if (type === 'tx') return `${base}/tx/${value}`;
      return `${base}/block/${value}`;
    case 'cosmos':
      if (type === 'address') return `${base}/account/${value}`;
      if (type === 'tx') return `${base}/txs/${value}`;
      return `${base}/blocks/${value}`;
    case 'sui':
      if (type === 'address') return `${base}/account/${value}`;
      if (type === 'tx') return `${base}/tx/${value}`;
      return `${base}/checkpoint/${value}`;
    case 'aptos':
      if (type === 'address') return `${base}/account/${value}?network=mainnet`;
      if (type === 'tx') return `${base}/txn/${value}?network=mainnet`;
      return `${base}/block/${value}?network=mainnet`;
    case 'near':
      if (type === 'address') return `${base}/address/${value}`;
      if (type === 'tx') return `${base}/txns/${value}`;
      return `${base}/blocks/${value}`;
    case 'polkadot':
      if (type === 'address') return `${base}/account/${value}`;
      return `${base}/block/${value}`;
    case 'xrp':
      if (type === 'address') return `${base}/account/${value}`;
      if (type === 'tx') return `${base}/tx/${value}`;
      return `${base}/ledger/${value}`;
    case 'cardano':
      if (type === 'address') return `${base}/address/${value}`;
      if (type === 'tx') return `${base}/transaction/${value}`;
      return `${base}/block/${value}`;
    case 'stellar':
      if (type === 'address') return `${base}/account/${value}`;
      if (type === 'tx') return `${base}/tx/${value}`;
      return `${base}/ledger/${value}`;
    case 'ton':
      if (type === 'address') return `${base}/address/${value}`;
      if (type === 'tx') return `${base}/tx/${value}`;
      return `${base}/`;
    default:
      if (type === 'address' || type === 'token') return `${base}/address/${value}`;
      if (type === 'tx') return `${base}/tx/${value}`;
      return `${base}/block/${value}`;
  }
}

/** 歧义输入的候选链：P1 E-1 起与链切换器共用 matchChainsForQuery（同一套格式规则）。 */
export function candidateChains(type: QueryType20, q: string): ChainId20[] {
  return matchChainsForQuery(q, type);
}

export function fmtUsd(value: number | null, digits = 2): string {
  if (value === null) return '—';
  return `$${value.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })}`;
}

export function fmtPct(value: number | null): string {
  if (value === null) return '—';
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

export function fmtTemplate(template: string, vars: Record<string, string>): string {
  let out = template;
  for (const [key, value] of Object.entries(vars)) out = out.replace(`{${key}}`, value);
  return out;
}

export function statusLabel(status: string, labels: ResultLabels): string {
  if (status === 'confirmed') return labels.statusConfirmed;
  if (status === 'failed') return labels.statusFailed;
  if (status === 'pending') return labels.statusPending;
  return labels.statusUnknown;
}

export function truncateMiddle(value: string, head = 10, tail = 8): string {
  if (value.length <= head + tail + 3) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}
