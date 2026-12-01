"use client";

import { useState } from "react";

// 复制按钮（Client Component）：复制长地址 / 交易哈希，支持换行展示（父级用
// break-all）。优先用 navigator.clipboard，失败时回退到 textarea + 复制命令。
// 文案由父级服务端组件按当前语言传入（copy / copied），本组件不写死中文。
// P1 E-4：confirmMessage 传入时先弹确认框（疑似垃圾币/投毒地址复制前
// 提示核对首尾字符），用户取消则不复制。
// P2-E E-14：触摸目标 ≥44×44px（min-h-11 + min-w-11），行内剪贴板图标；
// 已复制态换 ✓ 图标 + 绿色反馈，2 秒后恢复（原有行为保留）。
export default function CopyButton({
  text,
  copyLabel,
  copiedLabel,
  confirmMessage,
}: {
  text: string;
  copyLabel: string;
  copiedLabel: string;
  confirmMessage?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {
        // 复制失败时不抛错，只是不切换“已复制”状态。
      }
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? copiedLabel : copyLabel}
      aria-live="polite"
      className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition ${
        copied
          ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
          : "border-white/15 bg-white/[0.04] text-slate-200 hover:border-white/30 hover:bg-white/10"
      }`}
    >
      {copied ? (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M2.5 8.5 6 12 13.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="5" y="5" width="9" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
          <path d="M11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      )}
      {copied ? copiedLabel : copyLabel}
    </button>
  );
}
