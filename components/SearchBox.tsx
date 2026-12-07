"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { type ChainId } from "@/lib/blockchain/types";

// 搜索框（Client Component）：链上搜索入口。
// - 链选择器：自动识别 / BTC / ETH / TRON / BNB / SOL。ETH 与 BSC 地址格式
//   相同（0x + 40 位 hex）：选“自动识别”时若输入 0x 地址，下方提示用户选链，
//   或提交后在结果页选择（结果页已有双链选择）；显式选链后直接按该链查询。
// - 文案由服务端父级经 strings 传入（首页已加载单语言词典，只取 search.*
//   六条，不再静态 import 全部 locales/*.json——此前十语言词典全打进首页
//   包约 628KB 原始；2026-12-02 前端 P1 瘦身）。
// - 提交跳转区块链浏览器结果页；输入为空时进入全站搜索页。

/** search.* 六条文案（父级从单语言词典取，缺省走英文兜底）。 */
export interface SearchBoxStrings {
  button: string;
  placeholder: string;
  chain: string;
  auto: string;
  siteSearch: string;
  ambiguousEthBsc: string;
}

const DEFAULT_STRINGS: SearchBoxStrings = {
  button: "Search",
  placeholder:
    "Enter a wallet address, transaction hash, block height, or token contract address…",
  chain: "Chain",
  auto: "Auto-detect",
  siteSearch: "Site search",
  ambiguousEthBsc: "",
};

const CHAIN_OPTIONS: { id: ChainId; label: string }[] = [
  { id: "btc", label: "BTC" },
  { id: "eth", label: "ETH" },
  { id: "tron", label: "TRON" },
  { id: "bsc", label: "BNB" },
  { id: "solana", label: "SOL" },
];

export default function SearchBox({
  locale,
  placeholder,
  placeholderShort,
  strings = DEFAULT_STRINGS,
}: {
  locale: string;
  /** 后台 site_texts 覆盖（home:search_placeholder）优先于词典。 */
  placeholder?: string;
  /** 窄屏（<640px）用的短版 placeholder：完整长文案在 390px 输入框内物理放不下。 */
  placeholderShort?: string;
  strings?: SearchBoxStrings;
}) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [chain, setChain] = useState<ChainId | "auto">("auto");
  // 窄屏用短版 placeholder：长文案在 390px 下放不下、会被输入框右缘裁切。
  const [isNarrow, setIsNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setIsNarrow(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const search = { ...DEFAULT_STRINGS, ...strings };
  // 兜底用英文（V3.8 P0-5：修硬编码中文；各语言文案见 locales/*.json 的 search.*）。
  const buttonLabel = search.button;
  const siteSearchLabel = search.siteSearch;
  const chainLabel = search.chain;
  const autoLabel = search.auto;
  const ambiguousHint = search.ambiguousEthBsc;
  const resolvedPlaceholder =
    isNarrow && placeholderShort ? placeholderShort : (placeholder ?? search.placeholder);

  // 0x 地址在 ETH 与 BSC 上无法区分：自动识别模式下提示用户选链。
  const isAmbiguousEvmAddress = useMemo(
    () => chain === "auto" && /^0x[0-9a-fA-F]{40}$/.test(value.trim()),
    [chain, value],
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = value.trim();
    if (!q) {
      router.push(`/${locale}/search`);
      return;
    }
    const params = new URLSearchParams({ q });
    if (chain !== "auto") params.set("chain", chain);
    router.push(`/${locale}/explorer/result?${params.toString()}`);
  }

  return (
    <div className="w-full min-w-0">
      <form
        onSubmit={submit}
        role="search"
        className="flex w-full min-w-0 flex-wrap items-center gap-2 rounded-3xl border border-white/15 bg-white/[0.05] p-1.5 sm:flex-nowrap sm:rounded-full"
      >
        <label htmlFor="jb8-search-chain" className="sr-only">
          {chainLabel}
        </label>
        <select
          id="jb8-search-chain"
          value={chain}
          onChange={(e) => setChain(e.target.value as ChainId | "auto")}
          aria-label={chainLabel}
          className="shrink-0 rounded-full border border-white/15 bg-[#0e1730] px-2 py-2 text-sm text-slate-200"
        >
          <option value="auto">{autoLabel}</option>
          {CHAIN_OPTIONS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <label htmlFor="jb8-search" className="sr-only">
          {resolvedPlaceholder}
        </label>
        <input
          id="jb8-search"
          type="search"
          dir="auto"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={resolvedPlaceholder}
          className="min-w-0 bg-transparent px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none max-sm:order-first max-sm:w-full sm:flex-1"
        />
        <button type="submit" className="btn-primary btn-press btn-shine max-sm:flex-1 sm:shrink-0">
          {buttonLabel}
        </button>
      </form>
      {isAmbiguousEvmAddress && ambiguousHint ? (
        <p role="status" className="mt-2 text-xs leading-relaxed text-amber-300/90">
          {ambiguousHint}
        </p>
      ) : null}
      {/* 全站搜索链接用逻辑方向 text-end：LTR 靠右、RTL 靠左，随 dir 自动翻转。 */}
      <p className="mt-2 text-end text-xs">
        <Link
          href={`/${locale}/search?q=${encodeURIComponent(value.trim())}`}
          className="text-[#7cc4ff] hover:underline"
        >
          {siteSearchLabel} <span aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></span>
        </Link>
      </p>
    </div>
  );
}
