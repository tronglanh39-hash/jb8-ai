/**
 * 导入面板：上传评测 JSON 文档，先 dryRun 校验并看统计，确认后再提交。
 * 校验失败整批拒绝；批次内任一品牌已发布也整批拒绝（点名）。
 * 导入落库为草稿状态，需逐家审核后发布。
 */
"use client";

import { useRef, useState } from "react";
import { api, Btn, Err, Ok, useErr } from "../../client";

interface ImportSummary {
  brands: number;
  publishEligible: number;
  drafts: number;
  restrictedRows: number;
  supportedRows: number;
  reviewDate: string | null;
}

export function ImportPanel({ onImported }: { onImported: () => void }) {
  const [doc, setDoc] = useState<Record<string, unknown> | null>(null);
  const [fileName, setFileName] = useState("");
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();
  const inputRef = useRef<HTMLInputElement>(null);

  const loadFile = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    try {
      setDoc(JSON.parse(text) as Record<string, unknown>);
      setFileName(f.name);
      setSummary(null);
      setOkMsg("");
    } catch {
      setDoc(null);
      setFileName(f.name);
      setSummary(null);
    }
  };

  const dryRun = async () => {
    if (!doc) return;
    await run(async () => {
      const r = await api<ImportSummary>("/api/admin/evaluation/import", {
        method: "POST",
        body: JSON.stringify({ doc, dryRun: true }),
      });
      setSummary(r);
      setOkMsg("校验通过：见下方统计，确认无误后再点“确认导入”。");
    });
  };

  const commit = async () => {
    if (!doc) return;
    await run(async () => {
      const r = await api<ImportSummary>("/api/admin/evaluation/import", {
        method: "POST",
        body: JSON.stringify({ doc }),
      });
      setSummary(r);
      setOkMsg(`导入完成：${r.brands} 个品牌（可发布 ${r.publishEligible} / 草稿 ${r.drafts}），${r.restrictedRows} 受限 + ${r.supportedRows} 支持国家行。全部为草稿，需逐家审核后发布。`);
      onImported();
    });
  };

  return (
    <div>
      <Err text={err} />
      <Ok text={okMsg} />
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => loadFile(e.target.files?.[0])}
        />
        <Btn kind="subtle" onClick={() => inputRef.current?.click()}>
          选择 JSON 文档
        </Btn>
        <span className="text-sm text-zinc-400">{fileName || "未选择文件（导入文档格式见设计文档 §10）"}</span>
        <Btn kind="subtle" disabled={!doc} onClick={dryRun}>
          校验（dryRun）
        </Btn>
        <Btn kind="primary" disabled={!doc || !summary} onClick={commit}>
          确认导入
        </Btn>
      </div>
      {summary ? (
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <dt className="text-xs text-zinc-500">品牌</dt>
            <dd className="text-base font-semibold text-white">{summary.brands}</dd>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <dt className="text-xs text-zinc-500">可发布</dt>
            <dd className="text-base font-semibold text-white">{summary.publishEligible}</dd>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <dt className="text-xs text-zinc-500">草稿</dt>
            <dd className="text-base font-semibold text-white">{summary.drafts}</dd>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <dt className="text-xs text-zinc-500">受限国家行</dt>
            <dd className="text-base font-semibold text-white">{summary.restrictedRows}</dd>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <dt className="text-xs text-zinc-500">支持国家行</dt>
            <dd className="text-base font-semibold text-white">{summary.supportedRows}</dd>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <dt className="text-xs text-zinc-500">评测日期</dt>
            <dd className="text-base font-semibold text-white">{summary.reviewDate ?? "—"}</dd>
          </div>
        </dl>
      ) : null}
    </div>
  );
}
