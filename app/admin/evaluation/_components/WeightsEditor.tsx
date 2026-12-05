/**
 * 权重编辑器：6 维权重，合计必须为 100 才可保存；保存即重算该模块草稿品牌
 * 综合分与评级（已发布品牌锁定值不变，须重新发布才生效），并写审计。
 */
"use client";

import { useState } from "react";
import { api, Btn, Err, Ok, useErr } from "../../client";
import type { ModuleDef } from "./types";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

export function WeightsEditor({ moduleDef, onSaved }: { moduleDef: ModuleDef; onSaved: () => void }) {
  const t = getAdminDict(resolveAdminLocale()).evaluation;
  const [prevModuleDef, setPrevModuleDef] = useState<ModuleDef | null>(null);
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();

  // 模块切换时同步重置表单（渲染期调整，避免 effect 内同步 setState）。
  if (prevModuleDef !== moduleDef) {
    setPrevModuleDef(moduleDef);
    const next = Object.fromEntries(moduleDef.dimensions.map((d) => [d.key, String(d.weight)]));
    setWeights(next);
    setSaved(next);
    setOkMsg("");
  }

  const sum = moduleDef.dimensions.reduce((n, d) => n + (Number(weights[d.key]) || 0), 0);
  const dirty = JSON.stringify(weights) !== JSON.stringify(saved);

  const save = async () => {
    if (sum !== 100) return;
    await run(async () => {
      const dimensions = moduleDef.dimensions.map((d) => ({
        key: d.key,
        name: d.name,
        weight: Number(weights[d.key]) || 0,
      }));
      const r = await api<{ recomputed: number }>("/api/admin/evaluation/modules", {
        method: "PUT",
        body: JSON.stringify({ module: moduleDef.module, dimensions }),
      });
      setSaved(weights);
      setOkMsg(t.weights.saved(r.recomputed));
      onSaved();
    });
  };

  return (
    <div>
      <Err text={err} />
      <Ok text={okMsg} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {moduleDef.dimensions.map((d) => (
          <label key={d.key} className="block">
            <span className="text-xs text-zinc-400">
              {t.dimLabel(d.name, d.key)}
            </span>
            <span className="mt-1 flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                max={100}
                value={weights[d.key] ?? ""}
                onChange={(e) => setWeights((x) => ({ ...x, [d.key]: e.target.value }))}
                className="w-24 rounded-lg border border-white/10 bg-bg px-2 py-1.5 text-sm text-zinc-100"
              />
              <span className="text-sm text-zinc-500">%</span>
            </span>
          </label>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span className={`text-sm font-medium ${sum === 100 ? "text-emerald-300" : "text-amber-300"}`}>
          {t.weights.total(sum, sum === 100)}
        </span>
        <Btn kind="primary" disabled={!dirty || sum !== 100} onClick={save}>
          {t.weights.saveWeights}
        </Btn>
        <span className="text-xs text-zinc-500">{t.weights.weightsNote}</span>
      </div>
    </div>
  );
}
