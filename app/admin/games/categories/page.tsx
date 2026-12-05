"use client";

/**
 * 游戏分类管理 /admin/games/categories（fun-removal 阶段 3，迁移 089）。
 * 分类列表 + 新增/编辑 + 启用停用 + 删除（已有游戏引用时后端返回 409）。
 * 文案走 lib/admin-games-strings.ts（中英双语）。
 */
import { useCallback, useEffect, useState } from "react";
import { api, Btn, Check, Err, Field, Ok, SearchInput, useErr } from "../../client";
import { Card, ConfirmDialog, EmptyState, ErrorState, PageHead, Section, SkeletonTable, StatusPill, Table } from "../../ui";
import { resolveAdminLocale } from "@/lib/admin-i18n";
import { getAdminGamesDict } from "@/lib/admin-games-strings";

interface CategoryRow {
  id: string; slug: string; name: string; description: string; icon: string;
  sort_order: number; active: number;
}

const CAT_EMPTY = { slug: "", name: "", description: "", icon: "", sort_order: "", active: true };

export default function AdminGameCategoriesPage() {
  const t = getAdminGamesDict(resolveAdminLocale());
  const [items, setItems] = useState<CategoryRow[] | null>(null);
  const [q, setQ] = useState("");
  const [form, setForm] = useState(CAT_EMPTY);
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
      const data = await api<{ items: CategoryRow[] }>(`/api/admin/games/categories?${sp}`);
      setItems(data.items);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [q, t]);

  useEffect(() => { void run(load); }, [load, run]);

  const openNew = () => {
    setForm(CAT_EMPTY);
    setEditId(null);
    setFormErr("");
    setShowForm(true);
  };
  const openEdit = (c: CategoryRow) => {
    setForm({
      slug: c.slug, name: c.name, description: c.description, icon: c.icon,
      sort_order: String(c.sort_order), active: c.active === 1,
    });
    setEditId(c.id);
    setFormErr("");
    setShowForm(true);
  };

  const save = async () => {
    setFormErr("");
    if (!/^[a-z0-9][a-z0-9-]*$/.test(form.slug)) { setFormErr(t.slugError); return; }
    if (!form.name.trim()) { setFormErr(t.titleRequired); return; }
    const payload = { ...form, sort_order: form.sort_order ? Number(form.sort_order) : 0 };
    const saved = await run(async () => {
      if (editId) return api("/api/admin/games/categories", { method: "PATCH", body: JSON.stringify({ ...payload, id: editId }) });
      return api("/api/admin/games/categories", { method: "POST", body: JSON.stringify(payload) });
    });
    if (!saved) return;
    setOkMsg(editId ? t.updated : t.created);
    setShowForm(false);
    setEditId(null);
    await load();
  };

  const toggleActive = async (c: CategoryRow) => {
    await run(async () => {
      await api("/api/admin/games/categories", { method: "PATCH", body: JSON.stringify({ id: c.id, active: c.active !== 1 }) });
      setOkMsg(t.updated);
      await load();
    });
  };

  const doDelete = async () => {
    const c = confirm;
    setConfirm(null);
    if (!c) return;
    await run(async () => {
      await api("/api/admin/games/categories", { method: "DELETE", body: JSON.stringify({ id: c.id }) });
      setOkMsg(t.deleted);
      await load();
    });
  };

  return (
    <div>
      <PageHead title={t.catTitle} intro={t.catIntro} />
      <Err text={err} />
      <Ok text={okMsg} />
      <Section title={t.catTitle} actions={<Btn onClick={openNew}>{t.addCategory}</Btn>}>
        <div className="mb-4 flex flex-wrap gap-2">
          <SearchInput value={q} onChange={setQ} placeholder={t.searchPlaceholder} />
        </div>
        {loadErr ? (
          <ErrorState text={loadErr} onRetry={() => void load()} />
        ) : loading || !items ? (
          <SkeletonTable />
        ) : items.length === 0 ? (
          <EmptyState title={t.emptyCatTitle} desc={t.emptyCatDesc} action={<Btn onClick={openNew}>{t.addCategory}</Btn>} />
        ) : (
          <Table
            headers={[t.colName, t.colSlug, t.colSort, t.colActive, t.colActions]}
            rows={items.map((c) => [
              <span key="n" className="font-medium text-zinc-100">{c.name}<span className="block text-xs font-normal text-zinc-500">{c.description}</span></span>,
              <span key="s" className="font-mono text-sm">{c.slug}</span>,
              <span key="o">{c.sort_order}</span>,
              <StatusPill key="a" text={c.active === 1 ? t.active : t.inactive} tone={c.active === 1 ? "green" : "zinc"} />,
              <span key="x" className="flex flex-wrap gap-2">
                <Btn kind="subtle" onClick={() => openEdit(c)}>{t.edit}</Btn>
                <Btn kind="subtle" onClick={() => void toggleActive(c)}>{c.active === 1 ? t.inactive : t.active}</Btn>
                <Btn kind="danger" onClick={() => setConfirm({ id: c.id, name: c.name })}>{t.delete}</Btn>
              </span>,
            ])}
          />
        )}
      </Section>

      {showForm ? (
        <Card>
          <h3 className="text-base font-semibold text-zinc-100">{editId ? t.editCategory : t.addCategory}</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label={t.fieldSlug} value={form.slug} onChange={(v) => setForm({ ...form, slug: v })} required error={formErr} />
            <Field label={t.fieldName} value={form.name} onChange={(v) => setForm({ ...form, name: v })} required />
            <Field label={t.fieldDescriptionShort} value={form.description} onChange={(v) => setForm({ ...form, description: v })} />
            <Field label={t.fieldIcon} value={form.icon} onChange={(v) => setForm({ ...form, icon: v })} />
            <Field label={t.fieldSort} value={form.sort_order} onChange={(v) => setForm({ ...form, sort_order: v })} type="number" />
            <div className="flex items-end pb-1">
              <Check label={t.active} checked={form.active} onChange={(v) => setForm({ ...form, active: v })} />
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
        desc={t.confirmDeleteCat}
        confirmLabel={t.confirm}
        onConfirm={() => void doDelete()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
