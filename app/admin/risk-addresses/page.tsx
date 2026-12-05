"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, Btn, Err, useDirtyGuard, useErr } from "../client";
import { EmptyState, ErrorState, PageHead, Section, Table } from "../ui";
import {
  RISK_ADDRESS_KINDS,
  type RiskAddressKind,
  type RiskAddressRow,
} from "@/lib/explorer-risk-addresses";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface ListPayload {
  items: RiskAddressRow[];
  migrated: boolean;
  canWrite: boolean;
}

const EVM_CHAINS = [
  { id: "eth", name: "Ethereum" },
  { id: "bsc", name: "BNB Smart Chain" },
  { id: "arbitrum", name: "Arbitrum One" },
  { id: "optimism", name: "Optimism" },
  { id: "polygon", name: "Polygon" },
  { id: "base", name: "Base" },
  { id: "avalanche", name: "Avalanche C-Chain" },
] as const;

interface FormState {
  address: string;
  chain: string;
  entitySlug: string;
  kind: RiskAddressKind;
  label: string;
  source: string;
  sourceUrl: string;
  firstListedAt: string;
  note: string;
}

const EMPTY_FORM: FormState = {
  address: "",
  chain: "eth",
  entitySlug: "htx",
  kind: "hot_wallet",
  label: "",
  source: "",
  sourceUrl: "",
  firstListedAt: "2026-12-01",
  note: "",
};

function formFromRow(r: RiskAddressRow): FormState {
  return {
    address: r.address,
    chain: r.chain,
    entitySlug: r.entitySlug,
    kind: r.kind,
    label: r.label,
    source: r.source,
    sourceUrl: r.sourceUrl,
    firstListedAt: r.firstListedAt,
    note: r.note,
  };
}

/** 已知风险地址管理页：列表 + 新增/编辑/删除；仅 super_admin 可写。 */
export default function AdminRiskAddressesPage() {
  const [data, setData] = useState<ListPayload | null>(null);
  const [meRole, setMeRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editing, setEditing] = useState<string | null>(null);
  const { err, run } = useErr();

  const t = getAdminDict(resolveAdminLocale()).riskAddresses;
  const canEdit = meRole === "super_admin" && (data?.canWrite ?? false);
  const baseline = useMemo(() => {
    if (!editing) return EMPTY_FORM;
    const row = data?.items.find((r) => r.address === editing);
    return row ? formFromRow(row) : EMPTY_FORM;
  }, [editing, data]);
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(baseline), [form, baseline]);
  const { guard, discardDialog } = useDirtyGuard(dirty);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    setSavedMsg("");
    try {
      const [list, me] = await Promise.all([
        api<ListPayload>("/api/admin/risk-addresses"),
        api<{ user: { role: string } }>("/api/admin/auth/me"),
      ]);
      setData(list);
      setMeRole(me.user.role);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFail);
    } finally {
      setLoading(false);
    }
  }, [t.loadFail]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  const startEdit = (row: RiskAddressRow) => {
    guard(() => {
      setEditing(row.address);
      setForm(formFromRow(row));
      setSavedMsg("");
    });
  };

  const save = async () => {
    if (!canEdit) return;
    setSaving(true);
    const r = await run(async () => {
      const fields = {
        chain: form.chain,
        entitySlug: form.entitySlug,
        kind: form.kind,
        label: form.label,
        source: form.source,
        sourceUrl: form.sourceUrl,
        firstListedAt: form.firstListedAt,
        note: form.note,
      };
      if (editing) {
        await api(`/api/admin/risk-addresses/${encodeURIComponent(editing)}`, {
          method: "PUT",
          body: JSON.stringify(fields),
        });
      } else {
        await api("/api/admin/risk-addresses", {
          method: "POST",
          body: JSON.stringify({ address: form.address, ...fields }),
        });
      }
      setEditing(null);
      setForm(EMPTY_FORM);
      setSavedMsg(t.saved);
      await load();
    });
    setSaving(false);
    void r;
  };

  const remove = async (row: RiskAddressRow) => {
    if (!canEdit) return;
    if (!window.confirm(t.confirmDelete(row.address))) return;
    setSaving(true);
    const r = await run(async () => {
      await api(`/api/admin/risk-addresses/${encodeURIComponent(row.address)}`, { method: "DELETE" });
      setSavedMsg(t.saved);
      await load();
    });
    setSaving(false);
    void r;
  };

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const inputCls = "w-full rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-zinc-100 outline-none focus:border-[#7C5CFF]";

  const kindLabel = (k: RiskAddressKind) => t.kindLabels[k] ?? k;

  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
      />
      <Err text={err} />
      {discardDialog}
      {loading ? (
        <Section title={t.title}>
          <Table headers={[t.address]} rows={[]} loading />
        </Section>
      ) : loadErr || !data ? (
        <div className="mt-6">
          <ErrorState text={loadErr || t.loadFail} onRetry={() => void load()} />
        </div>
      ) : (
        <>
          <Section
            title={t.title}
            desc={`${data.migrated ? t.sourceDb : t.notMigrated} ${canEdit ? "" : t.readonly(meRole)}`}
          >
            <Table
              headers={[t.address, t.chain, t.entity, t.kind, t.label, t.source, t.firstListed, t.actions]}
              rows={data.items.map((row) => [
                <span key="a" className="break-all font-mono text-xs text-zinc-100">
                  {row.address}
                </span>,
                <span key="c">{row.chain}</span>,
                <span key="e">{row.entitySlug}</span>,
                <span key="k">
                  {kindLabel(row.kind)}
                  <span className="ml-2 text-xs text-zinc-500">{row.kind}</span>
                </span>,
                <span key="l" className="font-medium text-zinc-100">
                  {row.label}
                </span>,
                <span key="s" title={row.note || undefined}>
                  {row.source}
                </span>,
                <span key="f">{row.firstListedAt}</span>,
                <span key="x" className="inline-flex gap-2">
                  <Btn kind="ghost" disabled={!canEdit || saving} onClick={() => startEdit(row)}>
                    {t.edit}
                  </Btn>
                  <Btn kind="ghost" disabled={!canEdit || saving} onClick={() => void remove(row)}>
                    {t.del}
                  </Btn>
                </span>,
              ])}
              empty={<EmptyState title={t.empty} desc="" />}
            />
          </Section>

          {canEdit && data.migrated && (
            <Section title={editing ? `${t.edit} ${editing.slice(0, 10)}…` : t.add}>
              <div className="grid gap-3 p-4 sm:grid-cols-2">
                <label className="block text-sm text-zinc-300">
                  {t.address}
                  <input
                    className={`${inputCls} mt-1 font-mono`}
                    value={form.address}
                    disabled={editing !== null}
                    onChange={(e) => set("address", e.target.value)}
                    placeholder="0x…"
                  />
                </label>
                <label className="block text-sm text-zinc-300">
                  {t.chain}
                  <select className={inputCls + " mt-1"} value={form.chain} onChange={(e) => set("chain", e.target.value)}>
                    {EVM_CHAINS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.id})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm text-zinc-300">
                  {t.entity}
                  <input className={inputCls + " mt-1"} value={form.entitySlug} onChange={(e) => set("entitySlug", e.target.value)} placeholder="htx" />
                </label>
                <label className="block text-sm text-zinc-300">
                  {t.kind}
                  <select className={inputCls + " mt-1"} value={form.kind} onChange={(e) => set("kind", e.target.value as RiskAddressKind)}>
                    {RISK_ADDRESS_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {kindLabel(k)} ({k})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm text-zinc-300">
                  {t.label}
                  <input className={inputCls + " mt-1"} value={form.label} onChange={(e) => set("label", e.target.value)} />
                </label>
                <label className="block text-sm text-zinc-300">
                  {t.source}
                  <input className={inputCls + " mt-1"} value={form.source} onChange={(e) => set("source", e.target.value)} />
                </label>
                <label className="block text-sm text-zinc-300">
                  {t.sourceUrl}
                  <input className={inputCls + " mt-1"} value={form.sourceUrl} onChange={(e) => set("sourceUrl", e.target.value)} />
                </label>
                <label className="block text-sm text-zinc-300">
                  {t.firstListed}
                  <input className={inputCls + " mt-1"} value={form.firstListedAt} onChange={(e) => set("firstListedAt", e.target.value)} />
                </label>
                <label className="block text-sm text-zinc-300 sm:col-span-2">
                  {t.note}
                  <input className={inputCls + " mt-1"} value={form.note} onChange={(e) => set("note", e.target.value)} />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-3 px-4 pb-4">
                <Btn kind="primary" disabled={!dirty || saving} onClick={() => void save()}>
                  {saving ? t.saving : t.save}
                </Btn>
                <Btn kind="ghost" disabled={!dirty || saving} onClick={() => guard(() => { setEditing(null); setForm(EMPTY_FORM); setSavedMsg(""); })}>
                  {t.cancel}
                </Btn>
                {savedMsg ? <span className="text-sm text-emerald-400">{savedMsg}</span> : null}
              </div>
            </Section>
          )}
        </>
      )}
    </div>
  );
}
