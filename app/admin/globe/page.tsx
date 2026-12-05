/**
 * 地球仪后台 /admin/globe（接线 lane，G10/G11）。
 *
 * 复用 AdminShell + admin-i18n 模式（globe 分区）：轨道层、成员、国家档案、
 * 流星配置四区。写操作走 POST /api/admin/globe；G11（33 家硬上限与黑名单）
 * 由服务端强制执行，前台只做提示，不做唯一校验。
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import { api, useErr } from "../client";
import { EmptyState, ErrorState, PageHead, Section, Table } from "../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface LayerRow {
  id: string;
  slug: string;
  label: string;
  radius: number;
  tilt_x: number;
  tilt_z: number;
  speed: number;
  color: string;
  opacity: number;
  tube: number;
  sort: number;
  active: number;
}
interface MemberRow {
  id: number;
  layer_id: string;
  platform_slug: string;
  sort: number;
}
interface CountryRow {
  iso2: string;
  name_en: string;
  name_zh: string | null;
  offline_json: string | null;
  online_text: string | null;
  updated_at: string | null;
}
interface PlatformRow {
  slug: string;
  name: string;
  category: string;
}
interface GlobeData {
  layers: LayerRow[];
  members: MemberRow[];
  countries: CountryRow[];
  meteor: { casinoCadenceSec: number; asianCadenceSec: number; asianArticleSlug: string };
  cappedTotal: number;
  platforms: PlatformRow[];
}

function parseOffline(json: string | null): string {
  if (!json) return "";
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.map((v) => String(v)).join("\n") : "";
  } catch {
    return "";
  }
}

export default function AdminGlobePage() {
  const t = getAdminDict(resolveAdminLocale()).globe;
  const [data, setData] = useState<GlobeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const { run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  const [errMsg, setErrMsg] = useState("");
  const [busy, setBusy] = useState(false);

  // 行内草稿：轨道层 / 国家档案按 id/iso2 存；新增行另用表单 state。
  const [layerDrafts, setLayerDrafts] = useState<Record<string, Partial<LayerRow>>>({});
  const [countryDrafts, setCountryDrafts] = useState<Record<string, { nameZh: string; offline: string; onlineText: string }>>({});
  const [addMember, setAddMember] = useState({ layerId: "cex", platformSlug: "", sort: "" });
  const [addLayer, setAddLayer] = useState({ id: "", slug: "", label: "", radius: "20.2", tiltX: "0", tiltZ: "0", speed: "0.0007", color: "#6A4FE0", opacity: "0.18", tube: "0.018", sort: "6", active: true });
  const [addCountry, setAddCountry] = useState({ iso2: "", nameZh: "", offline: "", onlineText: "" });
  const [meteorDraft, setMeteorDraft] = useState({ casinoCadenceSec: "30", asianCadenceSec: "90", asianArticleSlug: "top-5-asian-online-casinos-2026" });

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const d = await api<GlobeData>("/api/admin/globe");
      setData(d);
      setLayerDrafts({});
      setCountryDrafts({});
      setMeteorDraft({
        casinoCadenceSec: String(d.meteor.casinoCadenceSec),
        asianCadenceSec: String(d.meteor.asianCadenceSec),
        asianArticleSlug: d.meteor.asianArticleSlug,
      });
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [t.loadFailed]);

  useEffect(() => {
    run(load);
  }, [run, load]);

  const post = async (body: Record<string, unknown>) => {
    setBusy(true);
    setErrMsg("");
    setOkMsg("");
    try {
      await api("/api/admin/globe", { method: "POST", body: JSON.stringify(body) });
      setOkMsg(t.savedMsg);
      await load();
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : t.saveFailed);
    } finally {
      setBusy(false);
    }
  };

  const layerVal = (l: LayerRow, key: keyof LayerRow): string | number => {
    const d = layerDrafts[l.id]?.[key];
    return d !== undefined ? d : l[key];
  };

  if (loading) {
    return (
      <div>
        <PageHead title={t.title} intro={t.intro} />
        <p className="text-sm text-slate-400">…</p>
      </div>
    );
  }
  if (loadErr || !data) {
    return (
      <div>
        <PageHead title={t.title} intro={t.intro} />
        <ErrorState text={loadErr || t.loadFailed} onRetry={() => void load()} />
      </div>
    );
  }

  const layerName = (id: string) => data.layers.find((l) => l.id === id)?.label ?? id;
  const inOrbit = new Set(data.members.map((m) => m.platform_slug));
  const addablePlatforms = data.platforms.filter((p) => !inOrbit.has(p.slug));

  return (
    <div>
      <PageHead title={t.title} intro={t.intro} />
      <p className="mb-4 text-sm text-slate-300">{t.capNote(data.cappedTotal)}</p>
      {okMsg && <p className="mb-4 rounded-xl border border-emerald-400/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">{okMsg}</p>}
      {errMsg && <p className="mb-4 rounded-xl border border-red-400/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{errMsg}</p>}

      <Section title={t.layersTitle}>
        {data.layers.length === 0 ? (
          <EmptyState title={t.noMembers} />
        ) : (
          <Table
            headers={t.layerHeaders}
            rows={data.layers.map((l) => [
              l.id,
              l.slug,
              <input
                key="label"
                value={String(layerVal(l, "label"))}
                onChange={(e) => setLayerDrafts((d) => ({ ...d, [l.id]: { ...d[l.id], label: e.target.value } }))}
                className="w-28 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white"
                aria-label={t.layerLabelLabel}
              />,
              <input
                key="radius"
                type="number"
                step="0.1"
                value={Number(layerVal(l, "radius"))}
                onChange={(e) => setLayerDrafts((d) => ({ ...d, [l.id]: { ...d[l.id], radius: Number(e.target.value) } }))}
                className="w-16 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white"
                aria-label={t.radiusLabel}
              />,
              <span key="tilt" className="flex gap-1">
                <input
                  type="number"
                  step="0.01"
                  value={Number(layerVal(l, "tilt_x"))}
                  onChange={(e) => setLayerDrafts((d) => ({ ...d, [l.id]: { ...d[l.id], tilt_x: Number(e.target.value) } }))}
                  className="w-14 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white"
                  aria-label="tilt_x"
                />
                <input
                  type="number"
                  step="0.01"
                  value={Number(layerVal(l, "tilt_z"))}
                  onChange={(e) => setLayerDrafts((d) => ({ ...d, [l.id]: { ...d[l.id], tilt_z: Number(e.target.value) } }))}
                  className="w-14 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white"
                  aria-label="tilt_z"
                />
              </span>,
              <input
                key="speed"
                type="number"
                step="0.0001"
                value={Number(layerVal(l, "speed"))}
                onChange={(e) => setLayerDrafts((d) => ({ ...d, [l.id]: { ...d[l.id], speed: Number(e.target.value) } }))}
                className="w-20 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white"
                aria-label={t.speedLabel}
              />,
              <input
                key="color"
                value={String(layerVal(l, "color"))}
                onChange={(e) => setLayerDrafts((d) => ({ ...d, [l.id]: { ...d[l.id], color: e.target.value } }))}
                className="w-20 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white"
                aria-label={t.colorLabel}
              />,
              <input
                key="opacity"
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={Number(layerVal(l, "opacity"))}
                onChange={(e) => setLayerDrafts((d) => ({ ...d, [l.id]: { ...d[l.id], opacity: Number(e.target.value) } }))}
                className="w-14 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white"
                aria-label={t.opacityLabel}
              />,
              <input
                key="tube"
                type="number"
                step="0.005"
                value={Number(layerVal(l, "tube"))}
                onChange={(e) => setLayerDrafts((d) => ({ ...d, [l.id]: { ...d[l.id], tube: Number(e.target.value) } }))}
                className="w-14 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white"
                aria-label={t.tubeLabel}
              />,
              <input
                key="sort"
                type="number"
                value={Number(layerVal(l, "sort"))}
                onChange={(e) => setLayerDrafts((d) => ({ ...d, [l.id]: { ...d[l.id], sort: Number(e.target.value) } }))}
                className="w-12 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white"
                aria-label={t.sortLabel}
              />,
              <label key="active" className="flex items-center gap-1 text-xs text-white/70">
                <input
                  type="checkbox"
                  checked={Number(layerVal(l, "active")) === 1}
                  onChange={(e) => setLayerDrafts((d) => ({ ...d, [l.id]: { ...d[l.id], active: e.target.checked ? 1 : 0 } }))}
                />
                {t.activeLabel}
              </label>,
              <span key="ops" className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void post({
                      action: "upsertLayer",
                      id: l.id,
                      slug: l.slug,
                      label: layerVal(l, "label"),
                      radius: layerVal(l, "radius"),
                      tiltX: layerVal(l, "tilt_x"),
                      tiltZ: layerVal(l, "tilt_z"),
                      speed: layerVal(l, "speed"),
                      color: layerVal(l, "color"),
                      opacity: layerVal(l, "opacity"),
                      tube: layerVal(l, "tube"),
                      sort: layerVal(l, "sort"),
                      active: layerVal(l, "active"),
                    })
                  }
                  className="rounded-full border border-white/15 px-2.5 py-1 text-xs text-white/80 hover:border-white/30 disabled:opacity-50"
                >
                  {t.saveBtn}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(t.deleteConfirm(l.label))) void post({ action: "deleteLayer", id: l.id });
                  }}
                  className="rounded-full border border-red-400/40 px-2.5 py-1 text-xs text-red-300 hover:border-red-300 disabled:opacity-50"
                >
                  {t.deleteBtn}
                </button>
              </span>,
            ])}
          />
        )}
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs text-white/60">
            {t.layerIdLabel}
            <input value={addLayer.id} onChange={(e) => setAddLayer((v) => ({ ...v, id: e.target.value }))} className="w-24 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white" />
          </label>
          <label className="flex flex-col gap-1 text-xs text-white/60">
            {t.layerSlugLabel}
            <input value={addLayer.slug} onChange={(e) => setAddLayer((v) => ({ ...v, slug: e.target.value }))} className="w-24 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white" />
          </label>
          <label className="flex flex-col gap-1 text-xs text-white/60">
            {t.layerLabelLabel}
            <input value={addLayer.label} onChange={(e) => setAddLayer((v) => ({ ...v, label: e.target.value }))} className="w-40 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white" />
          </label>
          <label className="flex flex-col gap-1 text-xs text-white/60">
            {t.radiusLabel}
            <input type="number" step="0.1" value={addLayer.radius} onChange={(e) => setAddLayer((v) => ({ ...v, radius: e.target.value }))} className="w-20 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white" />
          </label>
          <label className="flex flex-col gap-1 text-xs text-white/60">
            {t.sortLabel}
            <input type="number" value={addLayer.sort} onChange={(e) => setAddLayer((v) => ({ ...v, sort: e.target.value }))} className="w-16 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white" />
          </label>
          <button
            type="button"
            disabled={busy || !addLayer.id || !addLayer.slug || !addLayer.label}
            onClick={() =>
              void post({
                action: "upsertLayer",
                id: addLayer.id,
                slug: addLayer.slug,
                label: addLayer.label,
                radius: Number(addLayer.radius),
                tiltX: Number(addLayer.tiltX),
                tiltZ: Number(addLayer.tiltZ),
                speed: Number(addLayer.speed),
                color: addLayer.color,
                opacity: Number(addLayer.opacity),
                tube: Number(addLayer.tube),
                sort: Number(addLayer.sort),
                active: addLayer.active,
              })
            }
            className="rounded-full border border-violet-400/50 bg-violet-500/15 px-3 py-1.5 text-xs text-white disabled:opacity-50"
          >
            {t.addLayerBtn}
          </button>
        </div>
      </Section>

      <Section title={t.membersTitle}>
        <div className="mb-4 flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs text-white/60">
            {t.layersTitle}
            <select
              value={addMember.layerId}
              onChange={(e) => setAddMember((v) => ({ ...v, layerId: e.target.value }))}
              className="rounded-lg border border-white/10 bg-[#0a0918] px-2 py-1.5 text-xs text-white"
            >
              {data.layers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label} ({l.id})
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-white/60">
            {t.memberSlugLabel}
            <select
              value={addMember.platformSlug}
              onChange={(e) => setAddMember((v) => ({ ...v, platformSlug: e.target.value }))}
              className="rounded-lg border border-white/10 bg-[#0a0918] px-2 py-1.5 text-xs text-white"
            >
              <option value="">{t.memberSlugPlaceholder}</option>
              {addablePlatforms.map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.name} ({p.slug})
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-white/60">
            {t.sortLabel}
            <input
              type="number"
              value={addMember.sort}
              onChange={(e) => setAddMember((v) => ({ ...v, sort: e.target.value }))}
              placeholder="auto"
              className="w-16 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white"
            />
          </label>
          <button
            type="button"
            disabled={busy || !addMember.platformSlug}
            onClick={() =>
              void post({
                action: "addMember",
                layerId: addMember.layerId,
                platformSlug: addMember.platformSlug,
                sort: addMember.sort ? Number(addMember.sort) : 0,
              })
            }
            className="rounded-full border border-violet-400/50 bg-violet-500/15 px-3 py-1.5 text-xs text-white disabled:opacity-50"
          >
            {t.addMemberBtn}
          </button>
        </div>
        {data.members.length === 0 ? (
          <EmptyState title={t.noMembers} />
        ) : (
          <Table
            headers={t.memberHeaders}
            rows={data.members.map((m) => [
              layerName(m.layer_id),
              m.platform_slug,
              String(m.sort),
              <button
                key="del"
                type="button"
                disabled={busy}
                onClick={() => {
                  if (window.confirm(t.deleteConfirm(m.platform_slug))) void post({ action: "removeMember", id: m.id });
                }}
                className="rounded-full border border-red-400/40 px-2.5 py-1 text-xs text-red-300 hover:border-red-300 disabled:opacity-50"
              >
                {t.deleteBtn}
              </button>,
            ])}
          />
        )}
      </Section>

      <Section title={t.countriesTitle}>
        {data.countries.length === 0 ? (
          <EmptyState title={t.noCountries} />
        ) : (
          <Table
            headers={t.countryHeaders}
            rows={data.countries.map((c) => {
              const d = countryDrafts[c.iso2] ?? {
                nameZh: c.name_zh ?? "",
                offline: parseOffline(c.offline_json),
                onlineText: c.online_text ?? "",
              };
              const setDraft = (patch: Partial<typeof d>) =>
                setCountryDrafts((prev) => ({ ...prev, [c.iso2]: { ...d, ...patch } }));
              return [
                `${c.iso2} · ${c.name_en}`,
                <input
                  key="zh"
                  value={d.nameZh}
                  onChange={(e) => setDraft({ nameZh: e.target.value })}
                  className="w-32 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white"
                  aria-label={t.countryNameZhLabel}
                />,
                <textarea
                  key="off"
                  value={d.offline}
                  rows={2}
                  onChange={(e) => setDraft({ offline: e.target.value })}
                  className="w-56 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white"
                  aria-label={t.offlineLabel}
                />,
                <textarea
                  key="on"
                  value={d.onlineText}
                  rows={2}
                  onChange={(e) => setDraft({ onlineText: e.target.value })}
                  className="w-56 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-xs text-white"
                  aria-label={t.onlineLabel}
                />,
                <button
                  key="save"
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void post({
                      action: "upsertCountry",
                      iso2: c.iso2,
                      nameZh: d.nameZh,
                      offline: d.offline,
                      onlineText: d.onlineText,
                    })
                  }
                  className="rounded-full border border-white/15 px-2.5 py-1 text-xs text-white/80 hover:border-white/30 disabled:opacity-50"
                >
                  {t.saveBtn}
                </button>,
              ];
            })}
          />
        )}
        <p className="mt-2 text-xs text-white/40">{t.offlineHint}</p>
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs text-white/60">
            {t.countryIsoLabel}
            <input value={addCountry.iso2} onChange={(e) => setAddCountry((v) => ({ ...v, iso2: e.target.value.toUpperCase() }))} maxLength={2} className="w-16 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white" />
          </label>
          <label className="flex flex-col gap-1 text-xs text-white/60">
            {t.countryNameZhLabel}
            <input value={addCountry.nameZh} onChange={(e) => setAddCountry((v) => ({ ...v, nameZh: e.target.value }))} className="w-32 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white" />
          </label>
          <button
            type="button"
            disabled={busy || !addCountry.iso2}
            onClick={() =>
              void post({
                action: "upsertCountry",
                iso2: addCountry.iso2,
                nameZh: addCountry.nameZh,
                offline: addCountry.offline,
                onlineText: addCountry.onlineText,
              })
            }
            className="rounded-full border border-violet-400/50 bg-violet-500/15 px-3 py-1.5 text-xs text-white disabled:opacity-50"
          >
            {t.addCountryBtn}
          </button>
        </div>
      </Section>

      <Section title={t.meteorTitle}>
        <p className="mb-3 text-xs text-white/50">{t.meteorHint}</p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-white/60">
            {t.casinoCadenceLabel}
            <input
              type="number"
              min="10"
              max="300"
              value={meteorDraft.casinoCadenceSec}
              onChange={(e) => setMeteorDraft((v) => ({ ...v, casinoCadenceSec: e.target.value }))}
              className="w-24 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-white/60">
            {t.asianCadenceLabel}
            <input
              type="number"
              min="30"
              max="600"
              value={meteorDraft.asianCadenceSec}
              onChange={(e) => setMeteorDraft((v) => ({ ...v, asianCadenceSec: e.target.value }))}
              className="w-24 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-white/60">
            {t.asianSlugLabel}
            <input
              value={meteorDraft.asianArticleSlug}
              onChange={(e) => setMeteorDraft((v) => ({ ...v, asianArticleSlug: e.target.value }))}
              className="w-72 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white"
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void post({
                action: "saveMeteor",
                casinoCadenceSec: Number(meteorDraft.casinoCadenceSec),
                asianCadenceSec: Number(meteorDraft.asianCadenceSec),
                asianArticleSlug: meteorDraft.asianArticleSlug,
              })
            }
            className="rounded-full border border-violet-400/50 bg-violet-500/15 px-3 py-1.5 text-xs text-white disabled:opacity-50"
          >
            {t.saveBtn}
          </button>
        </div>
      </Section>
    </div>
  );
}
