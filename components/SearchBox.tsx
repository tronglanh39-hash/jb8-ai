"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import arDict from "@/locales/ar.json";
import enDict from "@/locales/en.json";
import esDict from "@/locales/es.json";
import frDict from "@/locales/fr.json";
import jaDict from "@/locales/ja.json";
import koDict from "@/locales/ko.json";
import ruDict from "@/locales/ru.json";
import thDict from "@/locales/th.json";
import zhCNDict from "@/locales/zh-CN.json";
import zhTWDict from "@/locales/zh-TW.json";
import { type ChainId } from "@/lib/blockchain/types";

// 搜索框（Client Component）：链上搜索入口。
// - 链选择器：自动识别 / BTC / ETH / TRON / BNB / SOL。ETH 与 BSC 地址格式
//   相同（0x + 40 位 hex）：选“自动识别”时若输入 0x 地址，下方提示用户选链，
//   或提交后在结果页选择（结果页已有双链选择）；显式选链后直接按该链查询。
// - 文案全部走 locales/*.json（search.*），不在组件里写死中文；
//   placeholder 由父级传入（已走词典），未传时用当前语言的 search.placeholder，
//   兜底用英文（V3.8 P0-5：修硬编码中文）。
// - 提交跳转区块链浏览器结果页；输入为空时进入全站搜索页。

type SearchDict = {
  search?: Record<string, string>;
};

const DICTS: Record<string, SearchDict> = {
  "zh-CN": zhCNDict as SearchDict,
  "zh-TW": zhTWDict as SearchDict,
  en: enDict as SearchDict,
  ko: koDict as SearchDict,
  ja: jaDict as SearchDict,
  ar: arDict as SearchDict,
  th: thDict as SearchDict,
  es: esDict as SearchDict,
  fr: frDict as SearchDict,
  ru: ruDict as SearchDict,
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
}: {
  locale: string;
  placeholder?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [chain, setChain] = useState<ChainId | "auto">("auto");

  const dict = DICTS[locale] ?? DICTS["zh-CN"];
  const search = dict.search ?? {};
  // 兜底用英文（V3.8 P0-5：修硬编码中文；各语言文案见 locales/*.json 的 search.*）。
  const buttonLabel = search.button ?? "Search";
  const siteSearchLabel = search.siteSearch ?? "Site search";
  const chainLabel = search.chain ?? "Chain";
  const autoLabel = search.auto ?? "Auto-detect";
  const ambiguousHint = search.ambiguousEthBsc ?? "";
  const resolvedPlaceholder =
    placeholder ?? search.placeholder ?? "Enter a wallet address, transaction hash, block height, or token contract address…";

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
          className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
        />
        <button type="submit" className="btn-primary shrink-0 max-sm:w-full">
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
          {siteSearchLabel} <span aria-hidden="true">→</span>
        </Link>
      </p>
    </div>
  );
}
