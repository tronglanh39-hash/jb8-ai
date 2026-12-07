/* P2-F E-11/E-12（2026-11-30）：筛选 + CSV 导出。
 * Client Component（Next.js Server/Client 边界指南：抽屉开合、金额草稿、
 * Esc 关闭、requestSubmit 需要 useState / 事件处理，故本组件为 Client 岛；
 * 其余结果页组件保持 Server，props 只传可序列化数据）。
 * - 快筛：全部 / 原生币（逐代币符号 chips 仍在 AddressResult 上方，本组件
 *   不重复渲染——它拿不到 data.tokens；token 选择经 hidden input 带进表单）。
 * - 高级筛选：时间范围（dateFrom/dateTo）、方向（direction）、状态、发送/
 *   接收方、金额范围（底部抽屉）。全部经 GET 表单进 URL，提交后回第 1 页
 *   （表单不带 page 参数；快筛/标签链接显式 page: 1）。
 * - 金额抽屉（准备文档 §7.1）：最大高度 70vh（≤70%），顶部拖拽把手
 *   （40×4），背景点击关闭，内有滚动区，底部常驻重置/确定 CTA；抽屉关闭
 *   时整个容器 display:none，但两个金额输入仍在 DOM 内，随表单正常提交。
 * - 已选筛选以标签置顶显示，可逐个取消（单个清除链接）；CSV 导出与筛选
 *   同行放置（导出链接与应用/清空同行，exportHref 带当前页码与全部筛选）。
 */
'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { ExplorerQuery, ResultLabels } from './types';
import { exportHref, resultHref } from './utils';

export function FilterForm({ locale, query, labels, scopeCount }: { locale: string; query: ExplorerQuery; labels: ResultLabels; scopeCount: number }) {
  const inputCls = 'w-full rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-violet-400';
  const chipCls = (active: boolean) =>
    `inline-flex min-h-[44px] items-center rounded-full border px-3 py-1 text-xs transition ${
      active
        ? 'border-violet-400 bg-violet-500/90 text-white'
        : 'border-white/15 bg-white/[0.04] text-slate-300 hover:border-white/30'
    }`;
  const direction = query.direction ?? '';
  const directionLabel = (d: string): string => {
    if (d === 'in') return labels.inbound;
    if (d === 'out') return labels.outbound;
    if (d === 'self') return labels.directionSelf;
    return labels.all;
  };
  const statusLabel = (s: string): string => {
    if (s === 'confirmed') return labels.statusConfirmed;
    if (s === 'failed') return labels.statusFailed;
    if (s === 'pending') return labels.statusPending;
    return labels.all;
  };

  // 已选筛选标签（置顶，可逐个取消；每个标签只清自己那一项并回第 1 页）。
  const activeTags: { key: string; label: string; href: string }[] = [];
  if (query.token !== 'all') {
    activeTags.push({
      key: 'token',
      label: `${labels.token}: ${query.token === 'native' ? labels.native : query.token}`,
      href: resultHref(locale, { ...query, page: 1, token: 'all' }),
    });
  }
  if (direction) {
    activeTags.push({
      key: 'direction',
      label: `${labels.filterDirection}: ${directionLabel(direction)}`,
      href: resultHref(locale, { ...query, page: 1, direction: '' }),
    });
  }
  if (query.status) {
    activeTags.push({
      key: 'status',
      label: `${labels.filterStatus}: ${statusLabel(query.status)}`,
      href: resultHref(locale, { ...query, page: 1, status: '' }),
    });
  }
  if (query.from) {
    activeTags.push({
      key: 'from',
      label: `${labels.filterFrom}: ${query.from}`,
      href: resultHref(locale, { ...query, page: 1, from: '' }),
    });
  }
  if (query.to) {
    activeTags.push({
      key: 'to',
      label: `${labels.filterTo}: ${query.to}`,
      href: resultHref(locale, { ...query, page: 1, to: '' }),
    });
  }
  if (query.dateFrom) {
    activeTags.push({
      key: 'dateFrom',
      label: `${labels.filterDateFrom}: ${query.dateFrom}`,
      href: resultHref(locale, { ...query, page: 1, dateFrom: '' }),
    });
  }
  if (query.dateTo) {
    activeTags.push({
      key: 'dateTo',
      label: `${labels.filterDateTo}: ${query.dateTo}`,
      href: resultHref(locale, { ...query, page: 1, dateTo: '' }),
    });
  }
  if (query.minAmount || query.maxAmount) {
    activeTags.push({
      key: 'amount',
      label: `${labels.filterAmount}: ${query.minAmount || '—'} – ${query.maxAmount || '—'}`,
      href: resultHref(locale, { ...query, page: 1, minAmount: '', maxAmount: '' }),
    });
  }
  const clearAllHref = resultHref(locale, {
    ...query, page: 1, token: 'all', direction: '', from: '', to: '', status: '',
    minAmount: '', maxAmount: '', dateFrom: '', dateTo: '',
  });

  // 金额抽屉：两个金额输入为非受控（defaultValue + key），导航后 query 变化
  // 即重挂载为新值；Reset/背景关闭/Esc 关闭时经 ref 把值清回 query（丢弃
  // 未确认的草稿）；抽屉内“确定”关闭并提交表单。抽屉关闭时容器 display:none，
  // 但输入仍在 DOM 内，随表单正常提交。
  const formRef = useRef<HTMLFormElement>(null);
  const minRef = useRef<HTMLInputElement>(null);
  const maxRef = useRef<HTMLInputElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeDrawer = () => {
    if (minRef.current) minRef.current.value = query.minAmount;
    if (maxRef.current) maxRef.current.value = query.maxAmount;
    setDrawerOpen(false);
  };
  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDrawer();
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
    // closeDrawer 只读当前 query；抽屉打开期间 query 不变，依赖可省略。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerOpen]);
  const amountSummary =
    query.minAmount || query.maxAmount
      ? `${query.minAmount || '—'} – ${query.maxAmount || '—'}`
      : labels.filterAmountUnset;

  return (
    <form ref={formRef} method="get" action={`/${locale}/explorer/result`} className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <input type="hidden" name="q" value={query.q} />
      <input type="hidden" name="chain" value={query.chain} />
      <input type="hidden" name="type" value={query.type} />
      <input type="hidden" name="tab" value={query.tab} />
      <input type="hidden" name="token" value={query.token} />
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{labels.filterTitle}</p>

      {/* 已选筛选标签（置顶，可逐个取消）。 */}
      {activeTags.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2" aria-label={labels.filterActive}>
          <span className="text-xs text-slate-400">{labels.filterActive}:</span>
          {activeTags.map((tag) => (
            <Link
              key={tag.key}
              href={tag.href}
              aria-label={`${labels.filterRemove}: ${tag.label}`}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-violet-400/50 bg-violet-500/15 px-3 py-1 text-xs text-violet-100 transition hover:border-violet-400"
            >
              <span className="max-w-56 truncate">{tag.label}</span>
              <span aria-hidden="true">×</span>
            </Link>
          ))}
        </div>
      )}

      {/* 快筛：全部 / 原生币。逐代币符号的快筛 chips 已在 AddressResult 上方
          （需 data.tokens，本组件拿不到），点选同样回第 1 页。 */}
      <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label={labels.filterQuick}>
        <span className="text-xs text-slate-400">{labels.filterQuick}:</span>
        <Link href={resultHref(locale, { ...query, page: 1, token: 'all' })} className={chipCls(query.token === 'all')}>
          {labels.all}
        </Link>
        <Link href={resultHref(locale, { ...query, page: 1, token: 'native' })} className={chipCls(query.token === 'native')}>
          {labels.native}
        </Link>
        {query.token !== 'all' && query.token !== 'native' && (
          <span className={chipCls(true)} aria-current="true">
            {query.token}
          </span>
        )}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block text-xs text-slate-400">
          <span className="mb-1 block">{labels.filterDateFrom}</span>
          <input type="date" name="dateFrom" defaultValue={query.dateFrom} className={inputCls} />
        </label>
        <label className="block text-xs text-slate-400">
          <span className="mb-1 block">{labels.filterDateTo}</span>
          <input type="date" name="dateTo" defaultValue={query.dateTo} className={inputCls} />
        </label>
        <label className="block text-xs text-slate-400">
          <span className="mb-1 block">{labels.filterDirection}</span>
          <select name="direction" defaultValue={direction} className={inputCls}>
            <option value="">{labels.all}</option>
            <option value="in">{labels.inbound}</option>
            <option value="out">{labels.outbound}</option>
            <option value="self">{labels.directionSelf}</option>
          </select>
        </label>
        <label className="block text-xs text-slate-400">
          <span className="mb-1 block">{labels.filterStatus}</span>
          <select name="status" defaultValue={query.status} className={inputCls}>
            <option value="">{labels.all}</option>
            <option value="confirmed">{labels.statusConfirmed}</option>
            <option value="failed">{labels.statusFailed}</option>
            <option value="pending">{labels.statusPending}</option>
          </select>
        </label>
        <label className="block text-xs text-slate-400">
          <span className="mb-1 block">{labels.filterFrom}</span>
          <input type="text" name="from" defaultValue={query.from} placeholder={query.q} className={inputCls} />
        </label>
        <label className="block text-xs text-slate-400">
          <span className="mb-1 block">{labels.filterTo}</span>
          <input type="text" name="to" defaultValue={query.to} placeholder={query.q} className={inputCls} />
        </label>
        <div className="block text-xs text-slate-400">
          <span className="mb-1 block">{labels.filterAmount}</span>
          <button
            type="button"
            aria-expanded={drawerOpen}
            aria-controls="p2f-amount-drawer"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex min-h-[44px] w-full items-center justify-between rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-slate-100 transition hover:border-white/30"
          >
            <span className="truncate">{amountSummary}</span>
            <span aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></span>
          </button>
        </div>
      </div>

      {/* 金额底部抽屉：关闭时 display:none，但两个金额输入仍在 DOM 内，随表单提交；
          打开时为底部弹出层（最大高度 70vh，顶部拖拽把手，背景点击关闭）。 */}
      <div
        id="p2f-amount-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={labels.filterAmount}
        className={drawerOpen ? 'fixed inset-0 z-50' : 'hidden'}
      >
        {drawerOpen && (
          <button
            type="button"
            aria-label={labels.filterClose}
            onClick={closeDrawer}
            className="absolute inset-0 cursor-default bg-black/60"
          />
        )}
        <div className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[70vh] w-full max-w-lg flex-col rounded-t-2xl border border-white/10 bg-slate-900 shadow-2xl">
          <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-white/25" aria-hidden="true" />
          <div className="flex shrink-0 items-center justify-between px-4 pt-3">
            <p className="text-sm font-semibold text-slate-100">{labels.filterAmount}</p>
            <button
              type="button"
              aria-label={labels.filterClose}
              onClick={closeDrawer}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-lg text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              ×
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-slate-400">
                <span className="mb-1 block">{labels.filterMinAmount}</span>
                <input
                  ref={minRef}
                  key={`min-${query.minAmount}`}
                  type="number"
                  name="minAmount"
                  step="any"
                  min="0"
                  inputMode="decimal"
                  defaultValue={query.minAmount}
                  className={inputCls}
                />
              </label>
              <label className="block text-xs text-slate-400">
                <span className="mb-1 block">{labels.filterMaxAmount}</span>
                <input
                  ref={maxRef}
                  key={`max-${query.maxAmount}`}
                  type="number"
                  name="maxAmount"
                  step="any"
                  min="0"
                  inputMode="decimal"
                  defaultValue={query.maxAmount}
                  className={inputCls}
                />
              </label>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">{labels.filterScopeNote.replace('{count}', String(scopeCount))}</p>
          </div>
          <div className="flex shrink-0 gap-3 border-t border-white/10 p-4">
            <button
              type="button"
              onClick={() => {
                if (minRef.current) minRef.current.value = '';
                if (maxRef.current) maxRef.current.value = '';
              }}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-white/15 px-4 py-2 text-sm text-slate-200 transition hover:border-white/30 hover:bg-white/5"
            >
              {labels.filterReset}
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                formRef.current?.requestSubmit();
              }}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-violet-500/90 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-400"
            >
              {labels.filterApply}
            </button>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" className="inline-flex min-h-[44px] items-center rounded-full bg-violet-500/90 px-5 py-2 text-sm font-semibold text-white transition hover:bg-violet-400">
          {labels.filterApply}
        </button>
        <Link
          href={clearAllHref}
          className="inline-flex min-h-[44px] items-center text-sm text-slate-300 hover:text-white"
        >
          {labels.filterReset}
        </Link>
        <a
          href={exportHref(query)}
          className="inline-flex min-h-[44px] items-center rounded-full border border-white/15 px-4 py-2 text-sm text-slate-200 transition hover:border-white/30 hover:bg-white/5"
        >
          {labels.downloadCsv}
        </a>
        <span className="text-xs text-slate-400">{labels.filterScopeNote.replace('{count}', String(scopeCount))}</span>
      </div>
    </form>
  );
}
