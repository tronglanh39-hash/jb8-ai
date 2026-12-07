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
  isChainId20,
  knownTokenContract,
  matchChainsForQuery,
  resolveKnownToken,
  type ChainId20,
  type QueryType20,
} from "@/lib/chains/types";
import { cleanExplorerInput, validCandidateChains } from "@/lib/chains/validate";

export const HISTORY_STORAGE_KEY = "jb8-explorer-search-history-v1";
export const MAX_HISTORY_ITEMS = 10;
/** 上次所选链（区块高度默认用它；只存本设备，不上传）。 */
export const LAST_CHAIN_STORAGE_KEY = "jb8-explorer-last-chain-v1";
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
  /** 自动识别新增文案（可选：首页未传时用英文默认值，不改首页文件）。 */
  advancedOptions?: string;
  /** 含 {count} 占位符，如 "Checking {count} chains…"。 */
  checkingChains?: string;
  probeNotFound?: string;
  probeManualHint?: string;
  probeTimedOut?: string;
  probeFoundOn?: string;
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

/** 上次所选链（区块高度默认用它；非法值忽略）。 */
export function readLastChain(): string {
  if (typeof window === "undefined") return "";
  try {
    const v = window.localStorage.getItem(LAST_CHAIN_STORAGE_KEY) ?? "";
    return isChainId20(v) ? v : "";
  } catch {
    return "";
  }
}

function writeLastChain(chain: string): void {
  if (typeof window === "undefined" || !isChainId20(chain)) return;
  try {
    window.localStorage.setItem(LAST_CHAIN_STORAGE_KEY, chain);
  } catch {
    // 忽略存储异常。
  }
}

/** 多链探测面板状态（先返回的先展示）。 */
export interface ProbeChainState {
  chain: ChainId20;
  status: string;
}

export interface ProbePanelState {
  q: string;
  type: QueryType20;
  candidates: ChainId20[];
  total: number;
  done: boolean;
  results: ProbeChainState[];
  found: ChainId20[];
  timedOut: string[];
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
  const [probe, setProbe] = useState<ProbePanelState | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<number | null>(null);
  const pendingHrefRef = useRef<string | null>(null);
  const probeAbortRef = useRef<AbortController | null>(null);

  // 自动识别新增文案：首页未传时用英文默认值（不改首页文件）。
  const advancedOptionsLabel = labels.advancedOptions ?? "Advanced options";
  const checkingChainsLabel = labels.checkingChains ?? "Checking {count} chains…";
  const probeNotFoundLabel = labels.probeNotFound ?? "No results found on the checked chains.";
  const probeManualHintLabel = labels.probeManualHint ?? "Choose a chain to try manually:";
  const probeTimedOutLabel = labels.probeTimedOut ?? "Some chains timed out and were skipped.";
  const probeFoundOnLabel = labels.probeFoundOn ?? "Found on:";

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      probeAbortRef.current?.abort();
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

  // 建议下拉按清洗后的输入算（粘贴带空格/换行时与提交行为一致）。
  const cleanedInput = cleanExplorerInput(query);
  const trimmed = query.trim();
  const group = useMemo(
    () => (cleanedInput ? buildExplorerSuggestions(cleanedInput, locale, chains) : null),
    [cleanedInput, locale, chains],
  );
  const isTokenName = useMemo(() => resolveKnownToken(cleanedInput) !== null, [cleanedInput]);
  // 校验和失败（如 EIP-55 大小写不符、base58check 错）：格式正则能过、
  // 但没有一条链校验通过——按格式错误提示，不给建议卡片。
  const checksumFailed = useMemo(() => {
    if (!cleanedInput || !group) return false;
    const detected = detectQuery20(cleanedInput);
    if (!detected || (detected.type !== "address" && detected.type !== "token")) return false;
    if (detected.type === "token" && resolveKnownToken(cleanedInput)) return false;
    return validCandidateChains(cleanedInput, detected.type, chains.map((c) => c.id)).length === 0;
  }, [cleanedInput, group, chains]);
  const visibleSuggestions = useMemo(() => {
    if (!group) return [];
    return expanded ? group.suggestions : group.suggestions.slice(0, SUGGESTION_LIMIT);
  }, [group, expanded]);
  const invalid = trimmed.length > 0 && (group === null || checksumFailed);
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
    if (entry.chain) writeLastChain(entry.chain);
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

  /**
   * 多候选链并行探测：调 /api/blockchain/probe（SSE 流），每条链出结果
   * 即在面板里展示；只有一条有数据就直接跳转，多条有数据就留面板让
   * 用户选链，都没有就提示未找到并给手动选链入口。探测失败/限流时
   * 回落到手动选链面板，不阻塞用户。
   */
  const runProbe = async (q: string, type: QueryType20, candidates: ChainId20[]): Promise<void> => {
    probeAbortRef.current?.abort();
    const controller = new AbortController();
    probeAbortRef.current = controller;
    setProbe({ q, type, candidates, total: candidates.length, done: false, results: [], found: [], timedOut: [] });
    setOpen(true);
    setExpanded(false);
    setActiveIndex(-1);
    setSearching(true);
    setTimedOut(false);
    try {
      const res = await fetch("/api/blockchain/probe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ q, type, chains: candidates }),
        signal: controller.signal,
      });
      if (!res.ok) {
        // 400（格式无效）/ 429（限流）：回落手动选链面板。
        setProbe(null);
        setSearching(false);
        setOpen(true);
        return;
      }
      const contentType = res.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        const data = (await res.json()) as { single?: ChainId20 };
        if (data.single) {
          navigate(buildResultHref(locale, { q, chain: data.single, type }), { q, chain: data.single, type });
        } else {
          setProbe(null);
          setSearching(false);
        }
        return;
      }
      const reader = res.body?.getReader();
      if (!reader) {
        setProbe(null);
        setSearching(false);
        return;
      }
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;
      while (!finished) {
        const { value, done: streamDone } = await reader.read();
        if (streamDone) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith("data:")) continue;
          let evt: unknown;
          try {
            evt = JSON.parse(line.slice(5).trim());
          } catch {
            continue;
          }
          const e = evt as {
            event?: string;
            chain?: ChainId20;
            status?: string;
            found?: ChainId20[];
            timedOut?: string[];
          };
          if (e.event === "chain" && e.chain) {
            const next: ProbeChainState = { chain: e.chain, status: e.status ?? "" };
            setProbe((prev) =>
              prev
                ? { ...prev, results: [...prev.results.filter((r) => r.chain !== next.chain), next] }
                : prev,
            );
          } else if (e.event === "done") {
            finished = true;
            const found = (e.found ?? []) as ChainId20[];
            const timedOutChains = (e.timedOut ?? []) as string[];
            setProbe((prev) => (prev ? { ...prev, done: true, found, timedOut: timedOutChains } : prev));
            setSearching(false);
            if (found.length === 1) {
              navigate(buildResultHref(locale, { q, chain: found[0], type }), { q, chain: found[0], type });
            }
            // 0 条或多条：留在面板里展示（多条给选链列表，0 条给未找到 + 手动选链）。
          }
        }
      }
    } catch {
      if (!controller.signal.aborted) {
        setProbe(null);
        setSearching(false);
      }
    }
  };

  const submitQuery = (rawQ: string, selectedChain: string): void => {
    // 先清洗（去全部空格/换行），再去区块高度的千分位分隔符。
    const q = normalizeExplorerQuery(cleanExplorerInput(rawQ));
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
    // 纯数字（区块高度）：默认用上次所选链；没有则不猜链，结果页给选链入口。
    if (detected.type === "block") {
      const targetChain = selectedChain || readLastChain();
      navigate(
        buildResultHref(locale, {
          q,
          chain: (targetChain || null) as ChainId20 | null,
          type: "block",
        }),
        { q, chain: targetChain, type: "block" },
      );
      return;
    }
    // 手动选了链：直接按所选链走，不探测。
    if (selectedChain) {
      navigate(
        buildResultHref(locale, { q, chain: selectedChain as ChainId20, type: detected.type }),
        { q, chain: selectedChain, type: detected.type },
      );
      return;
    }
    // 自动识别：按格式 + 校验和收窄候选链。
    const candidates = validCandidateChains(q, detected.type, chains.map((c) => c.id));
    if (candidates.length === 0) {
      // 格式正则能过但校验和全灭（如 EIP-55 大小写不符）：显示格式错误提示。
      setProbe(null);
      setOpen(true);
      return;
    }
    if (candidates.length === 1) {
      navigate(
        buildResultHref(locale, { q, chain: candidates[0], type: detected.type }),
        { q, chain: candidates[0], type: detected.type },
      );
      return;
    }
    // 多候选链：并行探测，哪条有数据去哪条。
    void runProbe(q, detected.type, candidates);
  };

  const onSubmit = (e: React.FormEvent<HTMLFormElement>): void => {
    e.preventDefault();
    submitQuery(query, chain);
  };

  const activateSuggestion = (s: ExplorerSuggestion): void => {
    navigate(s.href, { q: s.value, chain: s.chain ?? "", type: s.type });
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
      <form action={`/${locale}/explorer/result`} method="get" onSubmit={onSubmit} className="mt-6 flex flex-wrap items-stretch gap-3" role="search">
        <div className="relative min-w-0 flex-1">
          <label htmlFor="explorer-q" className="sr-only">
            {labels.searchLabel}
          </label>
          {/* 2026-12-02 搜索条上移：装饰性放大镜图标（aria-hidden，不参与交互逻辑）。 */}
          <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-violet-300">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.5" y2="16.5" />
            </svg>
          </span>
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
            className="ltr-field w-full min-w-0 rounded-full border border-violet-400/50 bg-white/[0.04] px-4 py-3.5 pr-11 pl-12 text-base font-medium text-slate-100 shadow-[0_0_0_1px_rgba(139,92,246,0.15),0_8px_30px_rgba(139,92,246,0.12)] outline-none placeholder:text-slate-500 focus:border-violet-400 focus:ring-2 focus:ring-violet-500/40 sm:py-4 sm:text-lg"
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
          className="rounded-full bg-violet-500/90 px-6 py-3.5 text-base font-bold text-white shadow-lg shadow-violet-500/30 transition hover:bg-violet-400 disabled:opacity-60 max-sm:w-full sm:px-8 sm:py-4"
        >
          {searching ? labels.searching : labels.buttonLabel}
        </button>
        {/* 链选择器默认折叠在“高级选项”里：默认 Auto-detect，自动识别；
            手动选链只在需要时展开（select 仍在 form 内，无 JS 时 GET 提交
            仍带 chain 参数）。 */}
        <details className="w-full">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm text-slate-400 transition hover:text-slate-200 [&::-webkit-details-marker]:hidden">
            {advancedOptionsLabel}
            {chain && (
              <span className="text-sky-300">
                · {chains.find((c) => c.id === chain)?.name ?? chain}
              </span>
            )}
            {/* 内联 SVG chevron：原 ▸（U+25B8）不在 Geist latin 子集内，全靠系统字体
                回退；缺字体的环境（无 DejaVu/Noto Sans Mono 的容器/浏览器）会
                渲染为空框缺字形。SVG 与字体无关，各环境一致。 */}
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m9 6 6 6-6 6" />
            </svg>
          </summary>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label htmlFor="explorer-chain" className="text-sm text-slate-400">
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
          </div>
        </details>
      </form>

      {open && (
        <div
          id="explorer-search-panel"
          role="listbox"
          aria-label={labels.searchLabel}
          className="absolute inset-x-0 z-20 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-white/10 bg-[#0e1730] p-3 shadow-xl"
        >
          {probe ? (
            <>
              <div className="flex items-center justify-between gap-2 px-1">
                <p className="text-sm font-semibold text-slate-100">
                  {probe.done
                    ? probe.found.length > 1
                      ? probeFoundOnLabel
                      : probe.found.length === 0
                        ? probeNotFoundLabel
                        : checkingChainsLabel.replace("{count}", String(probe.total))
                    : checkingChainsLabel.replace("{count}", String(probe.total))}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    probeAbortRef.current?.abort();
                    setProbe(null);
                    setOpen(false);
                  }}
                  className="min-h-11 shrink-0 rounded-full px-4 text-sm text-slate-300 transition hover:bg-white/5"
                >
                  {labels.cancel}
                </button>
              </div>
              {/* 逐条结果：先返回的先展示；未返回的链显示“检查中”。 */}
              <ul className="mt-2 space-y-1">
                {probe.candidates.map((c) => {
                  const r = probe.results.find((x) => x.chain === c);
                  const meta = chains.find((m) => m.id === c);
                  const statusText = !r
                    ? "Checking…"
                    : r.status === "found"
                      ? "Found"
                      : r.status === "not_found"
                        ? "No data"
                        : r.status === "timeout"
                          ? "Timed out"
                          : r.status === "disabled"
                            ? "Unavailable"
                            : r.status === "skipped"
                              ? "Skipped"
                              : "Error";
                  return (
                    <li
                      key={c}
                      className="flex min-h-11 items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm"
                    >
                      <span className="text-slate-200">
                        {meta?.name ?? c} {meta ? `(${meta.symbol})` : ""}
                      </span>
                      <span className={r?.status === "found" ? "font-semibold text-emerald-300" : "text-slate-400"}>
                        {r?.status === "found" ? (<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mr-1 inline-block shrink-0 align-[-1px]"><path d="M20 6 9 17l-5-5" /></svg>) : null}
                        {statusText}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {probe.done && probe.found.length > 1 && (
                <ul className="mt-2 space-y-1">
                  {probe.found.map((c) => (
                    <li key={c}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() =>
                          navigate(buildResultHref(locale, { q: probe.q, chain: c, type: probe.type }), {
                            q: probe.q,
                            chain: c,
                            type: probe.type,
                          })
                        }
                        className="flex min-h-11 w-full items-center rounded-xl px-3 py-2.5 text-left text-sm text-sky-300 transition hover:bg-white/5"
                      >
                        {chains.find((m) => m.id === c)?.name ?? c}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {probe.done && probe.found.length === 0 && (
                <>
                  {probe.timedOut.length > 0 && (
                    <p className="mt-2 px-1 text-sm text-amber-200">{probeTimedOutLabel}</p>
                  )}
                  <p className="mt-2 px-1 text-sm font-semibold text-slate-100">{probeManualHintLabel}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {probe.candidates.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          setChain(c);
                          navigate(buildResultHref(locale, { q: probe.q, chain: c, type: probe.type }), {
                            q: probe.q,
                            chain: c,
                            type: probe.type,
                          });
                        }}
                        className="chip transition hover:border-white/30 hover:bg-white/10"
                      >
                        {chains.find((m) => m.id === c)?.name ?? c}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          ) : trimmed.length === 0 ? (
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
