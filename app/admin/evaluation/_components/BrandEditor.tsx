/**
 * 品牌编辑器：六维分数（分数+证据+来源必填）/ 牌照 / 资金风险与市场份额 /
 * 资金保障参考分（5 项分值可空，未知显示暂无数据，永不编造）/ 奖励说明 /
 * 视频链接 / 受限数量标签与备注 / 受限与支持国家列表 / 华人常问五地（只读）。
 * 综合分与评级永不手填（后台按权重重算）；已发布品牌锁定综合分/评级，
 * 改分后须重新发布才生效。
 */
"use client";

import { useState } from "react";
import { api, Btn, Err, Ok, SelectField, useErr, Field, Area } from "../../client";
import { GradeBadge } from "./GradeBadge";
import { FUND_RISKS, LICENSE_STATUSES } from "./types";
import type { BrandDetail, CountryItem, FundRefBreakdown } from "./types";
import { CountriesEditor } from "./CountriesEditor";

const FUND_REF_FIELDS: Array<{ key: keyof FundRefBreakdown; label: string; weight: number }> = [
  { key: "por", label: "储备证明 PoR", weight: 35 },
  { key: "isolation", label: "客户资金隔离", weight: 15 },
  { key: "insurance", label: "保险保障", weight: 5 },
  { key: "scale", label: "平台规模", weight: 30 },
  { key: "withdrawal", label: "提款能力", weight: 15 },
];

/** 从品牌详情构建表单初始值（六维/资料/资金保障/国家列表/快照）。 */
function formStateFromDetail(detail: BrandDetail) {
  const dims: Record<string, { score: string; evidence: string; source: string }> = {};
  for (const dim of detail.dimensions) {
    dims[dim.key] = {
      score: dim.score === null ? "" : String(dim.score),
      evidence: dim.evidence ?? "",
      source: dim.source ?? "",
    };
  }
  const meta: Record<string, string> = {
    intro: detail.intro ?? "",
    operator: detail.operator ?? "",
    year: detail.year === null ? "" : String(detail.year),
    licenseText: detail.licenseText ?? "",
    licenseStatus: detail.licenseStatus ?? "",
    licenseNote: detail.licenseNote ?? "",
    fundRisk: detail.fundRisk ?? "",
    fundRiskNote: detail.fundRiskNote ?? "",
    marketShare: detail.marketShare ?? "",
    marketShareNote: detail.marketShareNote ?? "",
    deposits: detail.deposits ?? "",
    fundRefScore: detail.fundRefScore === null ? "" : String(detail.fundRefScore),
    fundRefNote: detail.fundRefNote ?? "",
    rewardsNote: detail.rewardsNote ?? "",
    videoUrl: detail.videoUrl ?? "",
    restrictedCountLabel: detail.restrictedCountLabel ?? "",
    restrictedNote: detail.restrictedNote ?? "",
    supportedNote: detail.supportedNote ?? "",
    reviewDate: detail.reviewDate ?? "",
  };
  const fundRef: Record<string, string> = {};
  for (const f of FUND_REF_FIELDS) {
    const v = detail.fundRefBreakdown?.[f.key];
    fundRef[f.key] = v === null || v === undefined ? "" : String(v);
  }
  return {
    dims,
    meta,
    fundRef,
    restricted: detail.restricted,
    supported: detail.supported,
    savedSnapshot: JSON.stringify({
      dims,
      meta,
      fundRef,
      restricted: detail.restricted,
      supported: detail.supported,
    }),
  };
}

export function BrandEditor({
  detail,
  onSaved,
}: {
  detail: BrandDetail;
  onSaved: () => void;
}) {
  const [prevDetail, setPrevDetail] = useState<BrandDetail | null>(null);
  const [dims, setDims] = useState<Record<string, { score: string; evidence: string; source: string }>>({});
  const [meta, setMeta] = useState<Record<string, string>>({});
  const [fundRef, setFundRef] = useState<Record<string, string>>({});
  const [restricted, setRestricted] = useState<CountryItem[]>([]);
  const [supported, setSupported] = useState<CountryItem[]>([]);
  const [savedSnapshot, setSavedSnapshot] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();

  // 品牌切换时同步重置表单（渲染期调整，避免 effect 内同步 setState）。
  if (prevDetail !== detail) {
    setPrevDetail(detail);
    const next = formStateFromDetail(detail);
    setDims(next.dims);
    setMeta(next.meta);
    setFundRef(next.fundRef);
    setRestricted(next.restricted);
    setSupported(next.supported);
    setSavedSnapshot(next.savedSnapshot);
    setOkMsg("");
  }

  const snapshot = JSON.stringify({ dims, meta, fundRef, restricted, supported });
  const dirty = savedSnapshot !== "" && snapshot !== savedSnapshot;
  const dimsComplete = detail.dimensions.every((dim) => {
    const d = dims[dim.key];
    return d && d.score !== "" && Number.isInteger(Number(d.score)) && d.evidence.trim() !== "" && d.source.trim() !== "";
  });
  const isPublished = detail.status === "published";

  const setM = (key: string, value: string) => setMeta((x) => ({ ...x, [key]: value }));

  const save = async () => {
    await run(async () => {
      const body: Record<string, unknown> = {
        intro: meta.intro || null,
        operator: meta.operator || null,
        year: meta.year === "" ? null : Number(meta.year),
        licenseText: meta.licenseText || null,
        licenseStatus: meta.licenseStatus || null,
        licenseNote: meta.licenseNote || null,
        fundRisk: meta.fundRisk || null,
        fundRiskNote: meta.fundRiskNote || null,
        marketShare: meta.marketShare || null,
        marketShareNote: meta.marketShareNote || null,
        deposits: meta.deposits || null,
        fundRefScore: meta.fundRefScore === "" ? null : Number(meta.fundRefScore),
        fundRefBreakdown: Object.fromEntries(
          FUND_REF_FIELDS.map((f) => [f.key, fundRef[f.key] === "" ? null : Number(fundRef[f.key])]),
        ),
        fundRefNote: meta.fundRefNote || null,
        rewardsNote: meta.rewardsNote || null,
        videoUrl: meta.videoUrl || null,
        restrictedCountLabel: meta.restrictedCountLabel || null,
        restrictedNote: meta.restrictedNote || null,
        supportedNote: meta.supportedNote || null,
        reviewDate: meta.reviewDate || undefined,
        countries: {
          restricted: restricted.map((c) => ({ iso: c.iso, nameZh: c.nameZh, note: c.note, source: c.source })),
          supported: supported.map((c) => ({ iso: c.iso, nameZh: c.nameZh, note: c.note, source: c.source })),
        },
      };
      if (dimsComplete) {
        body.dims = Object.fromEntries(
          detail.dimensions.map((dim) => [
            dim.key,
            { score: Number(dims[dim.key].score), evidence: dims[dim.key].evidence, source: dims[dim.key].source },
          ]),
        );
      }
      const r = await api<{ composite: number | null; grade: string | null; locked: boolean }>(
        `/api/admin/evaluation/brands/${detail.slug}?module=${detail.module}`,
        { method: "PUT", body: JSON.stringify(body) },
      );
      setOkMsg(
        r.locked
          ? `已保存（草稿值）。该品牌已发布，综合分/评级已锁定为 ${r.composite ?? "—"}（${r.grade ?? "—"}），重新发布后才按新分值生效。`
          : `已保存。综合分 ${r.composite ?? "—"}，评级 ${r.grade ?? "—"}。`,
      );
      setSavedSnapshot(snapshot);
      onSaved();
    });
  };

  const publish = async () => {
    await run(async () => {
      const r = await api<{ version: number; composite: number; grade: string }>(
        `/api/admin/evaluation/brands/${detail.slug}/publish?module=${detail.module}`,
        { method: "POST", body: JSON.stringify({}) },
      );
      setOkMsg(`已发布（版本 ${r.version}）：综合分 ${r.composite}，评级 ${r.grade}。前台排行榜与详情页已更新。`);
      onSaved();
    });
  };

  const unpublish = async () => {
    if (!window.confirm(`确定下架 ${detail.slug} 吗？下架后前台排行榜与详情页立即不再显示该品牌评测。`)) return;
    await run(async () => {
      await api(`/api/admin/evaluation/brands/${detail.slug}/unpublish?module=${detail.module}`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setOkMsg("已下架（回到草稿），前台不再显示。");
      onSaved();
    });
  };

  return (
    <div>
      <Err text={err} />
      <Ok text={okMsg} />
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-lg font-bold text-white">{detail.slug}</span>
        <GradeBadge grade={detail.grade} composite={detail.composite} />
        <span className="text-xs text-zinc-400">
          {isPublished ? `已发布 · 版本 ${detail.publishedVersion}` : "草稿"}
          {detail.publishedAt ? ` · 发布于 ${detail.publishedAt.slice(0, 19).replace("T", " ")}` : ""}
        </span>
        {isPublished ? (
          <span className="rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs text-amber-300 ring-1 ring-inset ring-amber-500/25">
            综合分/评级已锁定
          </span>
        ) : null}
        {!detail.onSite && (
          <span className="rounded-full bg-zinc-500/15 px-2.5 py-0.5 text-xs text-zinc-300 ring-1 ring-inset ring-zinc-500/25">
            待上架（无品牌页，不可发布）
          </span>
        )}
        <span className="ml-auto flex gap-2">
          <Btn kind="primary" disabled={isPublished} onClick={publish}>
            发布
          </Btn>
          <Btn kind="subtle" disabled={!isPublished} onClick={unpublish}>
            下架
          </Btn>
          <a
            className="rounded-xl border border-white/10 px-3 py-2 text-sm text-zinc-200 hover:border-white/25"
            href={`/zh-CN/platform/${detail.slug}`}
            target="_blank"
            rel="noreferrer"
          >
            前台品牌页
          </a>
        </span>
      </div>

      <h4 className="mt-6 text-sm font-semibold text-white">六维评分（分数 0–100 整数；证据与来源必填）</h4>
      {!dimsComplete ? (
        <p className="mt-1 text-xs text-amber-300">六维未填全：保存时只保存下方资料，国家列表除外；填全 6 维（含证据与来源）后保存才会重算综合分。</p>
      ) : null}
      <div className="mt-2 space-y-4">
        {detail.dimensions.map((dim) => {
          const d = dims[dim.key] ?? { score: "", evidence: "", source: "" };
          return (
            <div key={dim.key} className="rounded-2xl border border-white/10 bg-white/[0.02] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-white">
                  {dim.name}（{dim.key}）
                </span>
                <span className="text-xs text-zinc-500">权重 {dim.weight}%</span>
                <label className="ml-auto flex items-center gap-1.5 text-xs text-zinc-400">
                  分数
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={d.score}
                    onChange={(e) => setDims((x) => ({ ...x, [dim.key]: { ...d, score: e.target.value } }))}
                    className="w-20 rounded-lg border border-white/10 bg-bg px-2 py-1.5 text-sm text-zinc-100"
                  />
                </label>
              </div>
              <div className="mt-2 grid gap-2 md:grid-cols-2">
                <Area
                  label="证据"
                  value={d.evidence}
                  onChange={(v) => setDims((x) => ({ ...x, [dim.key]: { ...d, evidence: v } }))}
                  rows={2}
                />
                <Field
                  label="来源"
                  value={d.source}
                  onChange={(v) => setDims((x) => ({ ...x, [dim.key]: { ...d, source: v } }))}
                />
              </div>
            </div>
          );
        })}
      </div>

      <h4 className="mt-6 text-sm font-semibold text-white">牌照与资金</h4>
      <div className="mt-2 grid gap-3 md:grid-cols-2">
        <Field label="运营方" value={meta.operator ?? ""} onChange={(v) => setM("operator", v)} />
        <Field label="成立年份" value={meta.year ?? ""} onChange={(v) => setM("year", v)} />
        <Field label="牌照文字" value={meta.licenseText ?? ""} onChange={(v) => setM("licenseText", v)} />
        <SelectField
          label="牌照真实性"
          value={meta.licenseStatus ?? ""}
          onChange={(v) => setM("licenseStatus", v)}
          options={[{ value: "", label: "未填" }, ...LICENSE_STATUSES.map((s) => ({ value: s, label: s }))]}
        />
        <Area label="牌照备注" value={meta.licenseNote ?? ""} onChange={(v) => setM("licenseNote", v)} rows={2} />
        <SelectField
          label="资金风险"
          value={meta.fundRisk ?? ""}
          onChange={(v) => setM("fundRisk", v)}
          options={[{ value: "", label: "未填" }, ...FUND_RISKS.map((s) => ({ value: s, label: s }))]}
        />
        <Field label="市场份额" value={meta.marketShare ?? ""} onChange={(v) => setM("marketShare", v)} />
        <Field label="市场份额备注" value={meta.marketShareNote ?? ""} onChange={(v) => setM("marketShareNote", v)} />
        <Field label="存款规模" value={meta.deposits ?? ""} onChange={(v) => setM("deposits", v)} />
        <Field label="评测日期" value={meta.reviewDate ?? ""} onChange={(v) => setM("reviewDate", v)} />
      </div>
      <div className="mt-3">
        <Area label="品牌简介" value={meta.intro ?? ""} onChange={(v) => setM("intro", v)} rows={3} />
      </div>

      <h4 className="mt-6 text-sm font-semibold text-white">资金保障参考分（不计入综合分；未知留空显示“暂无数据”）</h4>
      <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field
          label="参考总分（0–100，可空）"
          value={meta.fundRefScore ?? ""}
          onChange={(v) => setM("fundRefScore", v)}
        />
        {FUND_REF_FIELDS.map((f) => (
          <Field
            key={f.key}
            label={`${f.label}（权重 ${f.weight}%）`}
            value={fundRef[f.key] ?? ""}
            onChange={(v) => setFundRef((x) => ({ ...x, [f.key]: v }))}
          />
        ))}
      </div>
      <div className="mt-3">
        <Area label="资金保障备注" value={meta.fundRefNote ?? ""} onChange={(v) => setM("fundRefNote", v)} rows={2} />
      </div>

      <h4 className="mt-6 text-sm font-semibold text-white">奖励与视频</h4>
      <div className="mt-2 grid gap-3">
        <Area label="奖励说明" value={meta.rewardsNote ?? ""} onChange={(v) => setM("rewardsNote", v)} rows={2} />
        <Field label="视频链接（YouTube 等，可空）" value={meta.videoUrl ?? ""} onChange={(v) => setM("videoUrl", v)} />
      </div>

      <h4 className="mt-6 text-sm font-semibold text-white">国家列表</h4>
      <div className="mt-2 grid gap-4 md:grid-cols-2">
        <div>
          <Field
            label="受限数量标签（按源文件原样保留，不许修正）"
            value={meta.restrictedCountLabel ?? ""}
            onChange={(v) => setM("restrictedCountLabel", v)}
          />
          <div className="mt-2">
            <Area label="受限说明" value={meta.restrictedNote ?? ""} onChange={(v) => setM("restrictedNote", v)} rows={2} />
          </div>
          <div className="mt-3">
            <CountriesEditor title="受限国家" desc="在该品牌受限名单上的国家/地区。" items={restricted} onChange={setRestricted} />
          </div>
        </div>
        <div>
          <div className="mt-0">
            <Area label="支持说明" value={meta.supportedNote ?? ""} onChange={(v) => setM("supportedNote", v)} rows={2} />
          </div>
          <div className="mt-3">
            <CountriesEditor title="支持国家" desc="品牌明确公布支持的市场；多数品牌仅公布受限名单，此处为空是正常的。" items={supported} onChange={setSupported} />
          </div>
        </div>
      </div>

      {detail.regions ? (
        <div className="mt-6">
          <h4 className="text-sm font-semibold text-white">华人常问五地（只读，v1 前台不渲染，数据仍保存）</h4>
          <p className="mt-1 text-sm text-zinc-400">
            {Object.entries(detail.regions)
              .map(([k, v]) => `${k}：${v}`)
              .join("；")}
          </p>
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Btn kind="primary" disabled={!dirty} onClick={save}>
          保存品牌{dirty ? "（有改动）" : ""}
        </Btn>
        <span className="text-xs text-zinc-500">综合分与评级由后台按权重自动重算，永不手填；每次保存与发布都写审计。</span>
      </div>
    </div>
  );
}
