"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

// 搜索框（Client Component）：提交跳转区块链浏览器结果页，
// 另提供全站搜索链接。输入为空时进入全站搜索页。
export default function SearchBox({
  locale,
  placeholder,
}: {
  locale: string;
  placeholder?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const q = value.trim();
    if (!q) {
      router.push(`/${locale}/search`);
      return;
    }
    router.push(
      `/${locale}/explorer/result?q=${encodeURIComponent(q)}`,
    );
  }

  return (
    <div className="w-full min-w-0">
      <form
        onSubmit={submit}
        role="search"
        className="flex w-full min-w-0 items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] p-1.5"
      >
        <label htmlFor="jb8-search" className="sr-only">
          {placeholder ?? "搜索"}
        </label>
        <input
          id="jb8-search"
          type="search"
          dir="auto"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder ?? "搜索地址 / 交易哈希 / 区块 / Token…"}
          className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
        />
        <button type="submit" className="btn-primary shrink-0">
          搜索
        </button>
      </form>
      {/* 全站搜索链接用逻辑方向 text-end：LTR 靠右、RTL 靠左，随 dir 自动翻转。 */}
      <p className="mt-2 text-end text-xs">
        <Link
          href={`/${locale}/search?q=${encodeURIComponent(value.trim())}`}
          className="text-[#7cc4ff] hover:underline"
        >
          全站搜索 →
        </Link>
      </p>
    </div>
  );
}
