"use client";

/**
 * 游戏供应商管理 /admin/games/providers（fun-removal 阶段 3，迁移 089）。
 * 供应商列表 + 新增/编辑 + 启用停用 + 接入状态 + 删除（已有游戏引用时后端返回 409）。
 * 接入状态只记录真实情况，默认未接入；仅当真实完成接入后才可改为已接入。
 * 文案走 lib/admin-games-strings.ts（中英双语）。
 */
import { useCallback, useEffect, useState } from "react";
import { api, Btn, Check, Err, Field, Area, isHttpUrl, Ok, SearchInput, SelectField, useErr } from "../../client";
import { Card, ConfirmDialog, EmptyState, ErrorState, PageHead, Section, SkeletonTable, StatusPill, Table } from "../../ui";
import { resolveAdminLocale } from "@/lib/admin-i18n";
import { getAdminGamesDict } from "@/lib/admin-games-strings";

interface ProviderRow {
  id: string; slug: string; name: string; website_url: string;
  integration_status: string; api_base_url: string; notes: string;
  sort_order: number; active: number;
}

const PROV_EMPTY = {
  slug: "", name: "", website_url: "", integration_status: "not_connected",
  api_base_url: "", notes: "", sort_order: "", active: true,
};

export default function AdminGameProvidersPage() {
  const t = getAdminGamesDict(resolveAdminLocale());
  const [items, setItems] = useState<ProviderRow[] | null>(null);
  const [q, setQ] = useState("");
  const [form, setForm] = useState(PROV_EMPTY);
  const [editId, setEditId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [confirm, setConfirm] = useState<{ id: string; name: string } | null>(null);
  const { err, run } = useErr();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const sp = new URLSearchParams();
      if (q) sp.set("q", q);
      const data = await api<{ items: ProviderRow[] }>(`/api/admin/games/providers?${sp}`);
      setItems(data.items);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [q, t]);

  useEffect(() => { void run(load); }, [load, run]);

  const integrationLabel = (s: string) =>
    s === "connected" ? t.integrationConnected : s === "pending" ? t.integrationPending : t.integrationNotConnected;

  const openNew = () => {
    setForm(PROV_EMPTY);
    setEditId(null);
    setFormErr("");
    setShowForm(true);
  };
  const openEdit = (p: ProviderRow) => {
    setForm({
      slug: p.slug, name: p.name, website_url: p.website_url,
      integration_status: p.integration_status, api_base_url: p.api_base_url,
      notes: p.notes, sort_order: String(p.sort_order), active: p.active === 1,
    });
    setEditId(p.id);
    setFormErr("");
    setShowForm(true);
  };

  const save = async () => {
    setFormErr("");
    if (!/^[a-z0-9][a-z0-9-]*$/.test(form.slug)) { setFormErr(t.slugError); return; }
    if (!form.name.trim()) { setFormErr(t.titleRequired); return; }
    if (form.website_url && !isHttpUrl(form.website_url)) { setFormErr(t.urlError); return; }
    const payload = { ...form, sort_order: form.sort_order ? Number(form.sort_order) : 0 };
    const saved = await run(async () => {
      if (editId) return api("/api/admin/games/providers", { method: "PATCH", body: JSON.stringify({ ...payload, id: editId }) });
      return api("/api/admin/games/providers", { method: "POST", body: JSON.stringify(payload) });
    });
    if (!saved) return;
    setOkMsg(editId ? t.updated : t.created);
    setShowForm(false);
    setEditId(null);
    await load();
  };

  const toggleActive = async (p: ProviderRow) => {
    await run(async () => {
      await api("/api/admin/games/providers", { method: "PATCH", body: JSON.stringify({ id: p.id, active: p.active !== 1 }) });
      setOkMsg(t.updated);
      await load();
    });
  };

  const doDelete = async () => {
    const p = confirm;
    setConfirm(null);
    if (!p) return;
    await run(async () => {
      await api("/api/admin/games/providers", { method: "DELETE", body: JSON.stringify({ id: p.id }) });
      setOkMsg(t.deleted);
      await load();
    });
  };

  return (
    <div>
      <PageHead title={t.provTitle} intro={t.provIntro} />
      <Err text={err} />
      <Ok text={okMsg} />
      <Section title={t.provTitle} actions={<Btn onClick={openNew}>{t.addProvider}</Btn>}>
        <div className="mb-4 flex flex-wrap gap-2">
          <SearchInput value={q} onChange={setQ} placeholder={t.searchPlaceholder} />
        </div>
        {loadErr ? (
          <ErrorState text={loadErr} onRetry={() => void load()} />
        ) : loading || !items ? (
          <SkeletonTable />
        ) : items.length === 0 ? (
          <EmptyState title={t.emptyProvTitle} desc={t.emptyProvDesc} action={<Btn onClick={openNew}>{t.addProvider}</Btn>} />
        ) : (
          <Table
            headers={[t.colName, t.colSlug, t.colWebsite, t.colIntegration, t.colActive, t.colActions]}
            rows={items.map((p) => [
              <span key="n" className="font-medium text-zinc-100">{p.name}<span className="block text-xs font-normal text-zinc-500">{p.notes}</span></span>,
              <span key="s" className="font-mono text-sm">{p.slug}</span>,
              <span key="w" className="break-all text-sm">{p.website_url || "—"}</span>,
              <StatusPill key="i" text={integrationLabel(p.integration_status)} tone={p.integration_status === "connected" ? "green" : p.integration_status === "pending" ? "amber" : "zinc"} />,
              <StatusPill key="a" text={p.active === 1 ? t.active : t.inactive} tone={p.active === 1 ? "green" : "zinc"} />,
              <span key="x" className="flex flex-wrap gap-2">
                <Btn kind="subtle" onClick={() => openEdit(p)}>{t.edit}</Btn>
                <Btn kind="subtle" onClick={() => void toggleActive(p)}>{p.active === 1 ? t.inactive : t.active}</Btn>
                <Btn kind="danger" onClick={() => setConfirm({ id: p.id, name: p.name })}>{t.delete}</Btn>
              </span>,
            ])}
          />
        )}
      </Section>

      {showForm ? (
        <Card>
          <h3 className="text-base font-semibold text-zinc-100">{editId ? t.editProvider : t.addProvider}</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label={t.fieldSlug} value={form.slug} onChange={(v) => setForm({ ...form, slug: v })} required error={formErr} />
            <Field label={t.fieldName} value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
            <Field label={t.fieldWebsite} value={form.website_url} onChange={(v) => setForm({ ...form, website_url: v })} />
            <SelectField
              label={t.fieldIntegration}
              value={form.integration_status}
              onChange={(v) => setForm({ ...form, integration_status: v })}
              hint={t.integrationNote}
              options={[
                { value: "not_connected", label: t.integrationNotConnected },
                { value: "pending", label: t.integrationPending },
                { value: "connected", label: t.integrationConnected },
              ]}
            />
            <Field label={t.fieldApiBase} value={form.api_base_url} onChange={(v) => setForm({ ...form, api_base_url: v })} />
            <Field label={t.fieldSort} value={form.sort_order} onChange={(v) => setForm({ ...form, sort_order: v })} type="number" />
            <div className="flex items-end pb-1">
              <Check label={t.active} checked={form.active} onChange={(v) => setForm({ ...form, active: v })} />
            </div>
            <div className="sm:col-span-2">
              <Area label={t.fieldNotes} value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} rows={3} />
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Btn onClick={() => void save()}>{t.save}</Btn>
            <Btn kind="ghost" onClick={() => { setShowForm(false); setEditId(null); }}>{t.cancel}</Btn>
          </div>
        </Card>
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.name ?? ""}
        desc={t.confirmDeleteProv}
        confirmLabel={t.confirm}
        onConfirm={() => void doDelete()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
