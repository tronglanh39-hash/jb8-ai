"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Check, Err, Field, Area, Ok, Pager, SelectField, useErr, type PageData } from "../client";
import { PageHead, Section, StatusPill, Table } from "../ui";

interface Platform {
  id: string; slug: string; name: string; brand_name: string; category: string;
  tagline: string; description: string; official_url: string; affiliate_url: string;
  backup_url: string; brand_color: string; logo_path: string; featured: number;
  sort_order: number; active: number; deleted_at: string | null;
}
interface Category { slug: string; name: string; description: string; sort_order: number; active: number; platform_count: number }

const EMPTY = {
  slug: "", name: "", brand_name: "", category: "cex", tagline: "", description: "",
  official_url: "", affiliate_url: "", backup_url: "", brand_color: "#7C5CFF",
  logo_path: "", sort_order: "", featured: false, active: true,
};

/** 平台管理：真实 CRUD、分类管理、批量操作、软删除/恢复、排序冲突自动顺移（服务端）。 */
export default function AdminPlatformsPage() {
  const [list, setList] = useState<PageData<Platform> | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [deleted, setDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [okMsg, setOkMsg] = useState("");
  const { err, setErr, run } = useErr();
  const [catForm, setCatForm] = useState({ slug: "", name: "", description: "", sort_order: "" });

  const load = useCallback(async () => {
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (q) sp.set("q", q);
    if (category) sp.set("category", category);
    if (status) sp.set("status", status);
    if (deleted) sp.set("deleted", "1");
    const [p, c] = await Promise.all([
      api<PageData<Platform>>(`/api/admin/platforms?${sp}`),
      api<{ items: Category[] }>("/api/admin/platform-categories"),
    ]);
    setList(p);
    setCats(c.items);
    setSelected([]);
  }, [page, q, category, status, deleted]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  function startCreate() {
    setForm(EMPTY);
    setEditingId(null);
    setShowForm(true);
    setOkMsg("");
  }
  function startEdit(p: Platform) {
    setForm({
      slug: p.slug, name: p.name, brand_name: p.brand_name, category: p.category,
      tagline: p.tagline, description: p.description, official_url: p.official_url,
      affiliate_url: p.affiliate_url, backup_url: p.backup_url, brand_color: p.brand_color,
      logo_path: p.logo_path, sort_order: String(p.sort_order), featured: p.featured === 1, active: p.active === 1,
    });
    setEditingId(p.id);
    setShowForm(true);
    setOkMsg("");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const payload = { ...form, sort_order: form.sort_order ? Number(form.sort_order) : undefined };
    const saved = await run(async () => {
      if (editingId) return api<Platform>(`/api/admin/platforms/${editingId}`, { method: "PATCH", body: JSON.stringify(payload) });
      return api<Platform>("/api/admin/platforms", { method: "POST", body: JSON.stringify(payload) });
    });
    if (!saved) return; // 失败时表单保留输入并显示错误
    setOkMsg(editingId ? "平台已更新，前台读取 /api/content 或 D1 后同步。" : "平台已新增。");
    setShowForm(false);
    await load();
  }

  async function remove(p: Platform) {
    const detail = await run(() => api<{ references: { affiliateEvents: number; translations: number } }>(`/api/admin/platforms/${p.id}`));
    if (!detail) return;
    const refs = detail.references;
    if (!window.confirm(`确定删除平台「${p.name}」吗？将软删除，可恢复。\n关联：Affiliate 事件 ${refs.affiliateEvents} 条，翻译 ${refs.translations} 条。`)) return;
    await run(async () => {
      await api(`/api/admin/platforms/${p.id}`, { method: "DELETE" });
      setOkMsg(`已删除 ${p.name}（软删除，可恢复）。`);
      await load();
    });
  }

  async function restore(id: string) {
    await run(async () => {
      await api(`/api/admin/platforms/${id}/restore`, { method: "POST" });
      setOkMsg("平台已恢复。");
      await load();
    });
  }

  async function batch(action: string) {
    if (selected.length === 0) { setErr("请先勾选要批量操作的平台"); return; }
    const r = await run(() => api<{ results: Array<{ ok: boolean }>; succeeded: number; failed: number }>("/api/admin/platforms/batch", {
      method: "POST", body: JSON.stringify({ ids: selected, action }),
    }));
    if (!r) return;
    setOkMsg(`批量操作完成：成功 ${r.succeeded} 条，失败 ${r.failed} 条。`);
    await load();
  }

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    const saved = await run(() => api("/api/admin/platform-categories", {
      method: "POST",
      body: JSON.stringify({ ...catForm, sort_order: catForm.sort_order ? Number(catForm.sort_order) : undefined }),
    }));
    if (!saved) return;
    setCatForm({ slug: "", name: "", description: "", sort_order: "" });
    setOkMsg("分类已新增。");
    await load();
  }

  async function deleteCategory(c: Category) {
    if (!window.confirm(`确定删除分类「${c.name}」吗？分类下有平台时将拒绝删除。`)) return;
    await run(async () => {
      await api(`/api/admin/platform-categories/${c.slug}`, { method: "DELETE" });
      setOkMsg("分类已删除。");
      await load();
    });
  }

  async function toggleCategory(c: Category) {
    await run(async () => {
      await api(`/api/admin/platform-categories/${c.slug}`, { method: "PATCH", body: JSON.stringify({ active: c.active !== 1 }) });
      await load();
    });
  }

  const set = (k: keyof typeof EMPTY) => (v: string | boolean) => setForm((f) => ({ ...f, [k]: v as never }));

  return (
    <div>
      <PageHead title="平台管理" intro="管理 31 家平台的分类、Logo、官方链接、推广链接、排序与上下线。编辑保存后前台通过 /api/content 或 D1 同步。" />
      <Err text={err} />
      <Ok text={okMsg} />

      <Section title="平台分类">
        <Table
          headers={["分类", "Slug", "排序", "平台数", "启用", "操作"]}
          rows={cats.map((c) => [
            c.name, <code key="s" className="text-xs text-sky-300">{c.slug}</code>, String(c.sort_order),
            String(c.platform_count), <StatusPill key="a" text={c.active === 1 ? "启用" : "停用"} />,
            <span key="op" className="flex gap-2">
              <Btn kind="subtle" onClick={() => toggleCategory(c)}>{c.active === 1 ? "停用" : "启用"}</Btn>
              <Btn kind="danger" onClick={() => deleteCategory(c)}>删除</Btn>
            </span>,
          ])}
        />
      </Section>
      <form onSubmit={addCategory} className="mt-4 grid gap-3 rounded-xl border border-zinc-800 bg-[#111a30] p-4 sm:grid-cols-4">
        <Field label="新分类 slug" value={catForm.slug} onChange={(v) => setCatForm({ ...catForm, slug: v })} placeholder="如 new-cat" required />
        <Field label="名称" value={catForm.name} onChange={(v) => setCatForm({ ...catForm, name: v })} required />
        <Field label="描述" value={catForm.description} onChange={(v) => setCatForm({ ...catForm, description: v })} />
        <Field label="排序" value={catForm.sort_order} onChange={(v) => setCatForm({ ...catForm, sort_order: v })} type="number" />
        <div className="sm:col-span-4"><Btn type="submit">新增分类</Btn></div>
      </form>

      <div className="mt-8 flex flex-wrap items-end gap-3">
        <div className="w-56"><Field label="搜索（名称/slug）" value={q} onChange={(v) => { setQ(v); setPage(1); }} /></div>
        <div className="w-44">
          <SelectField label="分类" value={category} onChange={(v) => { setCategory(v); setPage(1); }}
            options={[{ value: "", label: "全部分类" }, ...cats.map((c) => ({ value: c.slug, label: c.name }))]} />
        </div>
        <div className="w-36">
          <SelectField label="状态" value={status} onChange={(v) => { setStatus(v); setPage(1); }}
            options={[{ value: "", label: "全部" }, { value: "active", label: "已上架" }, { value: "inactive", label: "已下线" }]} />
        </div>
        <Check label="仅看已删除" checked={deleted} onChange={(v) => { setDeleted(v); setPage(1); }} />
        <Btn onClick={startCreate}>+ 新增平台</Btn>
      </div>

      {showForm ? (
        <form onSubmit={submit} className="mt-6 grid gap-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:grid-cols-2">
          <h3 className="text-base font-semibold sm:col-span-2">{editingId ? "编辑平台" : "新增平台"}</h3>
          <Field label="Slug" value={form.slug} onChange={set("slug")} required />
          <Field label="名称" value={form.name} onChange={set("name")} required />
          <Field label="品牌名" value={form.brand_name} onChange={set("brand_name")} />
          <SelectField label="分类" value={form.category} onChange={set("category")}
            options={cats.map((c) => ({ value: c.slug, label: c.name }))} />
          <Field label="官方链接" value={form.official_url} onChange={set("official_url")} placeholder="https://" required />
          <Field label="推广链接" value={form.affiliate_url} onChange={set("affiliate_url")} placeholder="https://" />
          <Field label="备用链接" value={form.backup_url} onChange={set("backup_url")} placeholder="https://" />
          <Field label="品牌色" value={form.brand_color} onChange={set("brand_color")} />
          <Field label="排序（留空自动排到末尾；冲突时自动顺移）" value={form.sort_order} onChange={set("sort_order")} type="number" />
          <Field label="一句话介绍" value={form.tagline} onChange={set("tagline")} />
          <Field label="Logo 路径" value={form.logo_path} onChange={set("logo_path")} placeholder="/platforms/xxx.svg" />
          <div className="sm:col-span-2"><Area label="描述" value={form.description} onChange={set("description")} /></div>
          <Check label="精选" checked={form.featured} onChange={set("featured")} />
          <Check label="上架" checked={form.active} onChange={set("active")} />
          <div className="flex gap-2 sm:col-span-2">
            <Btn type="submit">保存</Btn>
            <Btn kind="ghost" onClick={() => setShowForm(false)}>取消</Btn>
          </div>
        </form>
      ) : null}

      <Section title={`全部平台（共 ${list?.total ?? 0} 家）`}>
        {list && list.items.length > 0 ? (
          <Table
            headers={["", "平台", "Slug", "分类", "排序", "启用", "操作"]}
            rows={list.items.map((p) => [
              <input key="c" type="checkbox" checked={selected.includes(p.id)} onChange={(e) => setSelected((s) => e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id))} className="h-4 w-4 accent-sky-500" />,
              p.name, <code key="s" className="text-xs text-sky-300">{p.slug}</code>,
              cats.find((c) => c.slug === p.category)?.name ?? p.category,
              String(p.sort_order), <StatusPill key="a" text={p.active === 1 ? "上架" : "下线"} />,
              <span key="op" className="flex flex-wrap gap-2">
                {p.deleted_at ? (
                  <Btn kind="subtle" onClick={() => restore(p.id)}>恢复</Btn>
                ) : (
                  <>
                    <Btn kind="subtle" onClick={() => startEdit(p)}>编辑</Btn>
                    <Btn kind="danger" onClick={() => remove(p)}>删除</Btn>
                  </>
                )}
              </span>,
            ])}
          />
        ) : (
          <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无平台。</p>
        )}
      </Section>

      <div className="mt-4 flex flex-wrap gap-2">
        <Btn kind="subtle" onClick={() => batch("enable")}>批量启用（{selected.length}）</Btn>
        <Btn kind="subtle" onClick={() => batch("disable")}>批量停用（{selected.length}）</Btn>
        <Btn kind="subtle" onClick={() => batch("archive")}>批量下线归档（{selected.length}）</Btn>
      </div>
      {list ? <Pager page={list.page} pages={list.pages} total={list.total} onPage={setPage} /> : null}
    </div>
  );
}
