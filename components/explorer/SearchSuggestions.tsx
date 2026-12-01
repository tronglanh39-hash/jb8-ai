/**
 * P2-A E-2/E-3：浏览器统一搜索建议 + 搜索历史（Client Component）。
 *
 * 结构对标 OKLink 用户截图（类型 Tab + 链 chip + 结果计数 + 完整地址卡片 +
 * 清除 × + 取消），另对标 Etherscan 系分组建议：
 * - 输入 TRON 地址 → “地址 (1)” + 1 张完整地址卡片；
 * - 输入 0x40 地址 / 代币名 → 按链分条的建议卡片（移动端先给 4 条，可展开全部）；
 * - 识别不出 → 明确错误提示 + 推荐链 + 清空筛选，不留空白；
 * - 历史只存 localStorage（本设备），可逐条清除 / 全部清空 / 点回填，不上传。
 * 建议全部由本地格式识别算出（detectQuery20 / matchChainsForQuery），
 * 计数为真实兼容链数，不调接口、不编数据。弱网：提交后 12s 未完成导航
 * 出现超时提示与重试（SEARCH_TIMEOUT_MS 与首页链上查询预算一致）。
 */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  detectQuery20,
  knownTokenContract,
  matchChainsForQuery,
  resolveKnownToken,
  type ChainId20,
  type QueryType20,
} from "@/lib/chains/types";

export const HISTORY_STORAGE_KEY = "jb8-explorer-search-history-v1";
export const MAX_HISTORY_ITEMS = 10;
/** 移动端联想建议先给条数（OKLink/E-2 验收：3–4 条），多余的可展开。 */
export const SUGGESTION_LIMIT = 4;
/** 提交后导航未完成的超时提示阈值（与首页单链 12s 查询预算一致）。 */
export const SEARCH_TIMEOUT_MS = 12000;

export interface ExplorerChainOption {
  id: ChainId20;
  name: string;
  symbol: string;
}

export interface ExplorerSuggestion {
  key: string;
  type: QueryType20;
  chain: ChainId20 | null;
  chainName: string | null;
  /** 卡片主文案：完整地址 / 哈希 / 区块高度 / 代币合约地址。 */
  value: string;
  href: string;
}

export interface ExplorerSuggestionGroup {
  type: QueryType20;
  /** 兼容链数（真实计数；卡片先展示前 SUGGESTION_LIMIT 条）。 */
  totalCount: number;
  suggestions: ExplorerSuggestion[];
}

export interface SearchHistoryEntry {
  q: string;
  chain: string;
  type: string;
  ts: number;
}

export interface SearchSuggestionsLabels {
  searchLabel: string;
  placeholder: string;
  chainLabel: string;
  autoLabel: string;
  buttonLabel: string;
  clearInput: string;
  viewAll: string;
  history: string;
  clearAll: string;
  cancel: string;
  noSuggestions: string;
  invalidInput: string;
  timeout: string;
  retry: string;
  searching: string;
  typeAddress: string;
  typeTx: string;
  typeBlock: string;
  typeToken: string;
  chooseChainForToken: string;
  removeItem: string;
  supportedChains: string;
  clearFilters: string;
}

export interface SearchSuggestionsProps {
  locale: string;
  chains: ExplorerChainOption[];
  preselectedChain: string;
  labels: SearchSuggestionsLabels;
}

export function buildResultHref(
  locale: string,
  query: { q: string; chain?: ChainId20 | null; type?: QueryType20 | null },
): string {
  const params = new URLSearchParams({ q: query.q });
  if (query.chain) params.set("chain", query.chain);
  if (query.type) params.set("type", query.type);
  return `/${locale}/explorer/result?${params.toString()}`;
}

/**
 * 区块高度常带千分位分隔符（88,312,593 / 88 312 593）：只对纯数字类输入
 * 去分隔符，其余输入原样返回，避免改动地址/哈希。
 */
export function normalizeExplorerQuery(rawInput: string): string {
  const input = rawInput.trim();
  if (/^[\d,\s_]+$/.test(input) && /\d/.test(input)) {
    const digits = input.replace(/[,\s_]/g, "");
    if (/^\d{1,10}$/.test(digits)) return digits;
  }
  return input;
}

/**
 * 由输入算出建议分组（纯函数，可单元测试）。
 * 返回 null 表示无法识别（调用方显示错误提示）；totalCount 为 0 表示
 * 识别出了类型、但在已启用链里没有兼容链（调用方显示“无匹配建议”）。
 */
export function buildExplorerSuggestions(
  rawInput: string,
  locale: string,
  chains: ExplorerChainOption[],
): ExplorerSuggestionGroup | null {
  const q = normalizeExplorerQuery(rawInput);
  if (!q) return null;
  const byId = new Map(chains.map((c) => [c.id, c]));
  const enabled = (id: ChainId20): boolean => byId.has(id);
  const card = (
    type: QueryType20,
    chain: ChainId20 | null,
    value: string,
  ): ExplorerSuggestion => ({
    key: `${type}:${chain ?? "auto"}:${value}`,
    type,
    chain,
    chainName: chain ? (byId.get(chain)?.name ?? chain) : null,
    value,
    href: buildResultHref(locale, { q: value, chain, type }),
  });

  // 已核实代币合约：只给其所在链一张卡片（未启用则 0 条）。
  const knownContract = knownTokenContract(q);
  if (knownContract) {
    return {
      type: "token",
      totalCount: enabled(knownContract.chain) ? 1 : 0,
      suggestions: enabled(knownContract.chain)
        ? [card("token", knownContract.chain, knownContract.contract)]
        : [],
    };
  }

  // 已核实代币名：每条合约链一张卡片（只列已启用链）。
  const known = resolveKnownToken(q);
  if (known) {
    const tokenChains = (Object.keys(known.contracts) as ChainId20[]).filter(
      (c) => known.contracts[c] && enabled(c),
    );
    return {
      type: "token",
      totalCount: tokenChains.length,
      suggestions: tokenChains.map((c) => card("token", c, known.contracts[c] as string)),
    };
  }

  const detected = detectQuery20(q);
  if (!detected) return null;

  if (detected.type === "block") {
    // 区块高度各链通用：单卡片进选链页，不猜链。
    return { type: "block", totalCount: 1, suggestions: [card("block", null, q)] };
  }
  if (detected.type === "tx") {
    if (detected.chain) {
      return {
        type: "tx",
        totalCount: enabled(detected.chain) ? 1 : 0,
        suggestions: enabled(detected.chain) ? [card("tx", detected.chain, q)] : [],
      };
    }
    // 64 位哈希：单卡片进选链页（21 条链，不猜链）。
    return { type: "tx", totalCount: 1, suggestions: [card("tx", null, q)] };
  }
  if (detected.type === "token") return null;
  // type === "address"
  if (detected.chain) {
    return {
      type: "address",
      totalCount: enabled(detected.chain) ? 1 : 0,
      suggestions: enabled(detected.chain) ? [card("address", detected.chain, q)] : [],
    };
  }
  // 0x40 地址：7 条 EVM 链各一张卡片（只列已启用链）。
  const addressChains = matchChainsForQuery(q, "address").filter(enabled);
  return {
    type: "address",
    totalCount: addressChains.length,
    suggestions: addressChains.map((c) => card("address", c, q)),
  };
}

function readHistory(): SearchHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (e): e is SearchHistoryEntry =>
          !!e && typeof e === "object" && typeof (e as SearchHistoryEntry).q === "string",
      )
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

function writeHistory(entries: SearchHistoryEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // 存储满 / 无痕模式：历史仅本次会话有效，不阻塞搜索。
  }
}

export function SearchSuggestions({ locale, chains, preselectedChain, labels }: SearchSuggestionsProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [chain, setChain] = useState(preselectedChain);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [historyEntries, setHistoryEntries] = useState<SearchHistoryEntry[]>(() => readHistory());
  const [searching, setSearching] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<number | null>(null);
  const pendingHrefRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  // 点击面板外关闭（面板内 mousedown 已 preventDefault，不会先失焦）。
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent): void => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open ]);

  const typeLabels: Record<QueryType20, string> = useMemo(
    () => ({
      address: labels.typeAddress,
      tx: labels.typeTx,
      block: labels.typeBlock,
      token: labels.typeToken,
    }),
    [labels.typeAddress, labels.typeTx, labels.typeBlock, labels.typeToken],
  );

  const trimmed = query.trim();
  const group = useMemo(
    () => (trimmed ? buildExplorerSuggestions(trimmed, locale, chains) : null),
    [trimmed, locale, chains],
  );
  const isTokenName = useMemo(() => resolveKnownToken(trimmed) !== null, [trimmed]);
  const visibleSuggestions = useMemo(() => {
    if (!group) return [];
    return expanded ? group.suggestions : group.suggestions.slice(0, SUGGESTION_LIMIT);
  }, [group, expanded]);
  const invalid = trimmed.length > 0 && group === null;
  const chainChips = useMemo(() => {
    const names: string[] = [];
    for (const s of visibleSuggestions) {
      if (s.chainName && !names.includes(s.chainName)) names.push(s.chainName);
    }
    return names;
  }, [visibleSuggestions]);
  const activeId = activeIndex >= 0 ? `explorer-suggestion-${activeIndex}` : undefined;

  const saveHistory = (entry: SearchHistoryEntry): void => {
    setHistoryEntries((prev) => {
      const next = [
        entry,
        ...prev.filter((e) => !(e.q === entry.q && e.chain === entry.chain)),
      ].slice(0, MAX_HISTORY_ITEMS);
      writeHistory(next);
      return next;
    });
  };

  const navigate = (href: string, entry: Omit<SearchHistoryEntry, "ts">): void => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    pendingHrefRef.current = href;
    saveHistory({ ...entry, ts: Date.now() });
    setSearching(true);
    setTimedOut(false);
    setOpen(false);
    setActiveIndex(-1);
    timerRef.current = window.setTimeout(() => setTimedOut(true), SEARCH_TIMEOUT_MS);
    try {
      router.push(href);
    } catch {
      setSearching(false);
      setTimedOut(false);
    }
  };

  const retryPending = (): void => {
    const href = pendingHrefRef.current;
    if (!href) return;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setTimedOut(false);
    timerRef.current = window.setTimeout(() => setTimedOut(true), SEARCH_TIMEOUT_MS);
    try {
      router.push(href);
    } catch {
      setSearching(false);
    }
  };

  const cancelPending = (): void => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    pendingHrefRef.current = null;
    setSearching(false);
    setTimedOut(false);
  };

  const submitQuery = (rawQ: string, selectedChain: string): void => {
    const q = normalizeExplorerQuery(rawQ);
    if (!q) {
      setOpen(true);
      inputRef.current?.focus();
      return;
    }
    // 已核实代币名：有明确链且该链有合约 → 直达代币详情；否则打开下拉选链，不猜链。
    const known = resolveKnownToken(q);
    if (known) {
      const contract = selectedChain ? known.contracts[selectedChain as ChainId20] : undefined;
      if (contract && selectedChain) {
        navigate(buildResultHref(locale, { q: contract, chain: selectedChain as ChainId20, type: "token" }), {
          q,
          chain: selectedChain,
          type: "token",
        });
      } else {
        setExpanded(false);
        setActiveIndex(-1);
        setOpen(true);
      }
      return;
    }
    const detected = detectQuery20(q);
    if (!detected) {
      if (selectedChain) {
        // 用户已手动选链：按所选链提交，结果页会给出该链的格式提示。
        navigate(buildResultHref(locale, { q, chain: selectedChain as ChainId20 }), {
          q,
          chain: selectedChain,
          type: "",
        });
      } else {
        setOpen(true);
      }
      return;
    }
    const targetChain = selectedChain || detected.chain || "";
    navigate(
      buildResultHref(locale, {
        q,
        chain: (targetChain || null) as ChainId20 | null,
        type: detected.type,
      }),
      { q, chain: targetChain, type: detected.type },
    );
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    submitQuery(query, chain);
  };

  const activateSuggestion = (s: ExplorerSuggestion): void => {
    navigate(s.href, { q: trimmed, chain: s.chain ?? "", type: s.type });
  };

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!open) setOpen(true);
      if (visibleSuggestions.length === 0) return;
      e.preventDefault();
      setActiveIndex((prev) => {
        const next = e.key === "ArrowDown" ? prev + 1 : prev - 1;
        if (next < 0) return 0;
        if (next >= visibleSuggestions.length) return visibleSuggestions.length - 1;
        return next;
      });
      return;
    }
    if (e.key === "Enter" && open && activeIndex >= 0 && visibleSuggestions[activeIndex]) {
      e.preventDefault();
      activateSuggestion(visibleSuggestions[activeIndex]);
    }
  };

  const refillHistory = (entry: SearchHistoryEntry): void => {
    setQuery(entry.q);
    setChain(entry.chain);
    setOpen(false);
    setActiveIndex(-1);
    inputRef.current?.focus();
  };

  const removeHistory = (entry: SearchHistoryEntry): void => {
    setHistoryEntries((prev) => {
      const next = prev.filter((e) => !(e.q === entry.q && e.chain === entry.chain && e.ts === entry.ts));
      writeHistory(next);
      return next;
    });
  };

  const clearAllHistory = (): void => {
    setHistoryEntries([]);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(HISTORY_STORAGE_KEY);
      } catch {
        // 忽略存储异常。
      }
    }
  };

  const clearFilters = (): void => {
    setQuery("");
    setChain("");
    setExpanded(false);
    setActiveIndex(-1);
    setOpen(true);
    inputRef.current?.focus();
  };

  return (
    <div ref={containerRef} className="relative">
      <form action={`/${locale}/explorer/result`} method="get" onSubmit={onSubmit} className="mt-4 flex flex-wrap gap-2" role="search">
        <label htmlFor="explorer-chain" className="sr-only">
          {labels.chainLabel}
        </label>
        <select
          id="explorer-chain"
          name="chain"
          value={chain}
          onChange={(e) => setChain(e.target.value)}
          className="rounded-full border border-white/15 bg-white/[0.04] px-4 py-3 text-sm text-slate-100 outline-none focus:border-violet-400"
          aria-label={labels.chainLabel}
        >
          <option value="">{labels.autoLabel}</option>
          {chains.map((meta) => (
            <option key={meta.id} value={meta.id}>
              {meta.name} ({meta.symbol})
            </option>
          ))}
        </select>
        <div className="relative min-w-0 flex-1">
          <label htmlFor="explorer-q" className="sr-only">
            {labels.searchLabel}
          </label>
          <input
            ref={inputRef}
            id="explorer-q"
            name="q"
            type="search"
            required
            dir="ltr"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder={labels.placeholder}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setExpanded(false);
              setActiveIndex(-1);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onInputKeyDown}
            role="combobox"
            aria-expanded={open}
            aria-controls="explorer-search-panel"
            aria-activedescendant={activeId}
            aria-invalid={invalid}
            className="ltr-field w-full min-w-0 rounded-full border border-white/15 bg-white/[0.04] px-4 py-3 pr-11 text-base text-slate-100 outline-none placeholder:text-slate-500 focus:border-violet-400"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setExpanded(false);
                setActiveIndex(-1);
                setOpen(true);
                inputRef.current?.focus();
              }}
              aria-label={labels.clearInput}
              className="absolute top-1/2 right-2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-lg text-slate-400 transition hover:bg-white/10 hover:text-slate-100"
            >
              ×
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={searching}
          className="rounded-full bg-violet-500/90 px-5 py-3 text-sm font-semibold text-white transition hover:bg-violet-400 disabled:opacity-60 max-sm:w-full"
        >
          {searching ? labels.searching : labels.buttonLabel}
        </button>
      </form>

      {open && (
        <div
          id="explorer-search-panel"
          role="listbox"
          aria-label={labels.searchLabel}
          className="absolute inset-x-0 z-20 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#0e1730] p-3 shadow-xl"
        >
          {trimmed.length === 0 ? (
            <>
              {historyEntries.length > 0 && (
                <div>
                  <div className="flex items-center justify-between gap-2 px-1">
                    <p className="text-sm font-semibold text-slate-100">{labels.history}</p>
                    <button
                      type="button"
                      onClick={clearAllHistory}
                      className="min-h-11 rounded-full px-3 text-sm text-sky-300 transition hover:bg-white/5"
                    >
                      {labels.clearAll}
                    </button>
                  </div>
                  <ul className="mt-1">
                    {historyEntries.map((entry) => (
                      <li key={`${entry.q}:${entry.chain}:${entry.ts}`} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => refillHistory(entry)}
                          className="min-h-11 min-w-0 flex-1 truncate rounded-lg px-2 py-2 text-left font-mono text-sm text-slate-200 transition hover:bg-white/5"
                        >
                          <span dir="ltr">{entry.q}</span>
                          {entry.chain && (
                            <span className="ml-2 font-sans text-xs text-slate-400">
                              {chains.find((c) => c.id === entry.chain)?.name ?? entry.chain}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeHistory(entry)}
                          aria-label={`${labels.removeItem}: ${entry.q}`}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg text-slate-400 transition hover:bg-white/10 hover:text-slate-100"
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className={historyEntries.length > 0 ? "mt-3 border-t border-white/10 pt-3" : ""}>
                <p className="px-1 text-sm font-semibold text-slate-100">{labels.supportedChains}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {chains.map((meta) => (
                    <button
                      key={meta.id}
                      type="button"
                      onClick={() => {
                        setChain(meta.id);
                        inputRef.current?.focus();
                      }}
                      className="chip transition hover:border-white/30 hover:bg-white/10"
                    >
                      {meta.name} ({meta.symbol})
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-3 flex justify-end border-t border-white/10 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    inputRef.current?.blur();
                  }}
                  className="min-h-11 rounded-full px-4 text-sm text-slate-300 transition hover:bg-white/5"
                >
                  {labels.cancel}
                </button>
              </div>
            </>
          ) : group && group.totalCount > 0 ? (
            <>
              <div className="flex items-center justify-between gap-2 px-1">
                <div role="tablist" aria-label={labels.searchLabel} className="flex min-w-0 gap-1">
                  <button
                    type="button"
                    role="tab"
                    aria-selected="true"
                    className="min-h-11 rounded-full bg-violet-500/90 px-4 text-sm font-semibold text-white"
                  >
                    {typeLabels[group.type]} ({group.totalCount})
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    inputRef.current?.blur();
                  }}
                  className="min-h-11 shrink-0 rounded-full px-4 text-sm text-slate-300 transition hover:bg-white/5"
                >
                  {labels.cancel}
                </button>
              </div>
              {chainChips.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2 px-1">
                  {chainChips.map((name) => (
                    <span key={name} className="chip">
                      {name}
                    </span>
                  ))}
                </div>
              )}
              {isTokenName && (
                <p className="mt-2 px-1 text-sm text-slate-400">{labels.chooseChainForToken}</p>
              )}
              <ul className="mt-2 space-y-1">
                {visibleSuggestions.map((s, idx) => (
                  <li key={s.key}>
                    <button
                      type="button"
                      role="option"
                      id={`explorer-suggestion-${idx}`}
                      aria-selected={idx === activeIndex}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => activateSuggestion(s)}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={`flex min-h-11 w-full flex-col items-start gap-0.5 rounded-xl px-3 py-2.5 text-left transition ${
                        idx === activeIndex ? "bg-violet-500/20" : "hover:bg-white/5"
                      }`}
                    >
                      <span dir="ltr" className="w-full break-all font-mono text-sm text-slate-100">
                        {s.value}
                      </span>
                      <span className="text-xs text-slate-400">
                        {s.chainName ? `${s.chainName} · ` : ""}
                        {typeLabels[s.type]}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {group.totalCount > SUGGESTION_LIMIT && !expanded && (
                <button
                  type="button"
                  onClick={() => setExpanded(true)}
                  className="mt-2 min-h-11 w-full rounded-full border border-white/15 px-4 text-sm text-sky-300 transition hover:bg-white/5"
                >
                  {labels.viewAll} ({group.totalCount})
                </button>
              )}
            </>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2 px-1">
                <p role="alert" className="py-2 text-sm leading-relaxed text-amber-200">
                  {group && group.totalCount === 0 ? labels.noSuggestions : labels.invalidInput}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    inputRef.current?.blur();
                  }}
                  className="min-h-11 shrink-0 rounded-full px-4 text-sm text-slate-300 transition hover:bg-white/5"
                >
                  {labels.cancel}
                </button>
              </div>
              <p className="mt-2 px-1 text-sm font-semibold text-slate-100">{labels.supportedChains}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {chains.map((meta) => (
                  <button
                    key={meta.id}
                    type="button"
                    onClick={() => {
                      setChain(meta.id);
                      inputRef.current?.focus();
                    }}
                    className="chip transition hover:border-white/30 hover:bg-white/10"
                  >
                    {meta.name} ({meta.symbol})
                  </button>
                ))}
              </div>
              <div className="mt-3 border-t border-white/10 pt-2">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="min-h-11 rounded-full px-4 text-sm text-sky-300 transition hover:bg-white/5"
                >
                  {labels.clearFilters}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {searching && timedOut && (
        <div role="status" className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-amber-300/30 bg-amber-400/10 px-4 py-3">
          <p className="min-w-0 flex-1 text-sm text-amber-100">{labels.timeout}</p>
          <button
            type="button"
            onClick={retryPending}
            className="min-h-11 rounded-full bg-violet-500/90 px-4 text-sm font-semibold text-white transition hover:bg-violet-400"
          >
            {labels.retry}
          </button>
          <button
            type="button"
            onClick={cancelPending}
            className="min-h-11 rounded-full px-4 text-sm text-slate-200 transition hover:bg-white/10"
          >
            {labels.cancel}
          </button>
        </div>
      )}
    </div>
  );
}
