"use client";

/**
 * 帖子翻译按钮（P1 L-2）：UGC 帖子语言与界面语言不同时显示。
 * 点按后调 POST /api/community/translate（MyMemory 免费接口，经
 * lib/translate.ts translateEntity，D1 缓存命中时不调接口），
 * 在卡片内展开译文（标题 + 正文），标注译自语言，可切回原文。
 * 与界面同语言的帖子不渲染按钮。
 */
import { useState } from "react";
import { languageLabel } from "@/lib/i18n";
import type { CommunityLabels } from "./errorText";

type Labels = Pick<
  CommunityLabels,
  "translate" | "showOriginal" | "translatedFrom" | "errorGeneric"
>;

interface Translation {
  title: string;
  body: string;
  sourceLocale: string;
}

export default function PostTranslateButton({
  postId,
  sourceLocale,
  locale,
  labels,
}: {
  postId: string;
  sourceLocale: string;
  locale: string;
  labels: Labels;
}) {
  const [translation, setTranslation] = useState<Translation | null>(null);
  const [showTranslated, setShowTranslated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  // 同语言不翻译；未登录访客也可翻译（公开只读操作）。
  if (sourceLocale === locale) return null;

  const load = async () => {
    if (translation) {
      setShowTranslated((v) => !v);
      return;
    }
    setBusy(true);
    setError(false);
    try {
      const r = await fetch("/api/community/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, target: locale }),
      });
      const data = (await r.json()) as {
        ok: boolean;
        data?: { title: string; body: string; sourceLocale: string };
      };
      if (!r.ok || !data.ok || !data.data) {
        setError(true);
        return;
      }
      setTranslation(data.data);
      setShowTranslated(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2">
      <button
        type="button"
        disabled={busy}
        onClick={load}
        className="inline-flex min-h-8 items-center rounded-full border border-slate-700 px-3 py-1.5 text-xs text-slate-300 transition hover:border-[#7cc4ff]/60 hover:text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc4ff]"
      >
        {busy ? "…" : showTranslated ? labels.showOriginal : labels.translate}
      </button>
      {error && <span className="ms-2 text-xs text-slate-400">{labels.errorGeneric}</span>}
      {translation && showTranslated && (
        <div className="mt-2 rounded-lg border border-slate-700/60 bg-slate-900/60 px-3 py-2">
          <p className="text-xs text-slate-400">
            {labels.translatedFrom.replaceAll("{lang}", languageLabel(translation.sourceLocale))}
          </p>
          <p className="mt-1 break-words text-sm font-semibold text-slate-200">{translation.title}</p>
          <p className="mt-1 break-words text-sm leading-relaxed whitespace-pre-line text-slate-400">
            {translation.body}
          </p>
        </div>
      )}
    </div>
  );
}
