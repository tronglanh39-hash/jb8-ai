"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  api, Btn, Check, Err, Field, Area, isHttpUrl, Ok, Pager, SearchInput, SelectField, Toggle,
  useDirtyGuard, useErr, parseCsv, type PageData,
} from "../client";
import { Card, ConfirmDialog, EmptyState, ErrorState, PageHead, Section, StatusPill, Table, Tabs } from "../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";
import { LUMINOUS_LOGO_URL } from "@/lib/brand-assets";

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];
const TEXT_PAGES = ["home", "apps", "explorer", "auth", "account", "footer", "common", "brand", "legal", "popup", "search"];
const LAYOUT_PAGES = ["home", "apps", "explorer"] as const;

interface SiteText { id: string; page: string; key: string; locale: string; value: string; status: string; updated_by: string; updated_at: string }
interface CatalogItem { page: string; key: string; label: string }
interface NavItem { id: string; labels: Record<string, string>; href: string; sort_order: number; visible: number; devices: string; auth_state: string; updated_at: string }
interface LayoutData { page: string; modules: string[]; status: string; updated_at: string | null; draft: string[] | null; available: Array<{ id: string; label: string }>; unknown_modules?: string[]; draft_unknown_modules?: string[] }
interface HistoryRow { id: string; actor_email: string; action: string; before_json: string; after_json: string; created_at: string }

type Tab = "texts" | "nav" | "layouts" | "brand";

/** 内容编辑（V3.8 第 5 节）：全站文案、导航、排布、品牌主题——全部后台可改，改动记审计。 */
export default function AdminContentPage() {
  const t = getAdminDict(resolveAdminLocale()).content;
  const [tab, setTab] = useState<Tab>("texts");
  const { err, setErr, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  // 当前 Tab 子组件注册的切 Tab 守卫：子组件 dirty 时先弹共享确认框，
  // 确认后才执行切 Tab；未注册（无未保存改动）时直接切。
  const tabGuardRef = useRef<((next: Tab) => void) | null>(null);
  const requestTab = (next: Tab) => {
    const fn = tabGuardRef.current;
    if (fn) fn(next);
    else setTab(next);
  };
  const bindTabGuard = (fn: ((next: Tab) => void) | null) => {
    tabGuardRef.current = fn;
  };

  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
        source="D1 · site_texts / nav_items / page_layouts / system_settings"
      />
      <div className="mt-4">
        <Tabs<Tab>
          tabs={[
            { value: "texts", label: t.tabTexts },
            { value: "nav", label: t.tabNav },
            { value: "layouts", label: t.tabLayouts },
            { value: "brand", label: t.tabBrand },
          ]}
          value={tab}
          onChange={requestTab}
        />
      </div>
      <Err text={err} />
      <Ok text={okMsg} />
      {tab === "texts" ? <TextsTab run={run} setErr={setErr} setOk={setOkMsg} bindTabGuard={bindTabGuard} onTabChange={setTab} /> : null}
      {tab === "nav" ? <NavTab run={run} setErr={setErr} setOk={setOkMsg} bindTabGuard={bindTabGuard} onTabChange={setTab} /> : null}
      {tab === "layouts" ? <LayoutsTab run={run} setOk={setOkMsg} bindTabGuard={bindTabGuard} onTabChange={setTab} /> : null}
      {tab === "brand" ? <BrandTab run={run} setErr={setErr} setOk={setOkMsg} bindTabGuard={bindTabGuard} onTabChange={setTab} /> : null}
    </div>
  );
}

type TabGuardProps = {
  bindTabGuard: (fn: ((next: Tab) => void) | null) => void;
  onTabChange: (t: Tab) => void;
};

/* ---------------- 全站文案 ---------------- */

function TextsTab({ run, setErr, setOk, bindTabGuard, onTabChange }: { run: <T>(fn: () => Promise<T>) => Promise<T | null>; setErr: (s: string) => void; setOk: (s: string) => void } & TabGuardProps) {
  const t = getAdminDict(resolveAdminLocale()).content;
  const [data, setData] = useState<(PageData<SiteText> & { catalog: CatalogItem[] }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [page, setPage] = useState("");
  const [locale, setLocale] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [pg, setPg] = useState(1);
  const [editing, setEditing] = useState<SiteText | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editStatus, setEditStatus] = useState("draft");
  const [history, setHistory] = useState<{ key: string; rows: HistoryRow[] } | null>(null);
  const [form, setForm] = useState({ page: "home", key: "", locale: "zh-CN", value: "", status: "draft" });
  const [showForm, setShowForm] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // dirty 含新增表单与行内编辑两部分：行内编辑改了值/状态即 dirty。
  const formDirty = showForm && (form.value !== "" || form.key !== "");
  const editDirty = editing !== null && (editValue !== editing.value || editStatus !== editing.status);
  const dirty = formDirty || editDirty;
  const { guard, discardDialog } = useDirtyGuard(dirty);
  useEffect(() => {
    bindTabGuard((next) => guard(() => onTabChange(next)));
    return () => bindTabGuard(null);
  }, [bindTabGuard, guard, onTabChange]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const sp = new URLSearchParams({ page: String(pg), limit: "20" });
      if (page) sp.set("page", page);
      if (locale) sp.set("locale", locale);
      if (status) sp.set("status", status);
      if (q) sp.set("q", q);
      setData(await api<PageData<SiteText> & { catalog: CatalogItem[] }>(`/api/admin/texts?${sp}`));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [pg, page, locale, status, q, t]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  const catalogForPage = (data?.catalog ?? []).filter((c) => c.page === form.page);

  function startEdit(row: SiteText) {
    setEditing(row);
    setEditValue(row.value);
    setEditStatus(row.status);
    setHistory(null);
  }

  async function saveEdit(publish: boolean) {
    if (!editing) return;
    const saved = await run(() =>
      api("/api/admin/texts", {
        method: "POST",
        body: JSON.stringify({ page: editing.page, key: editing.key, locale: editing.locale, value: editValue, status: publish ? "published" : editStatus }),
      }),
    );
    if (!saved) return;
    setOk(publish ? t.okPublished : t.okDraftSaved);
    setEditing(null);
    await load();
  }

  async function saveNew(publish: boolean) {
    if (!form.key.trim()) {
      setErr(t.errKeyRequired);
      return;
    }
    const saved = await run(() =>
      api("/api/admin/texts", {
        method: "POST",
        body: JSON.stringify({ ...form, key: form.key.trim(), status: publish ? "published" : form.status }),
      }),
    );
    if (!saved) return;
    const downgraded = (saved as { items?: Array<{ downgraded?: boolean }> }).items?.[0]?.downgraded;
    setOk(downgraded ? t.okKeyCopyDowngraded : publish ? t.okPublished : t.okDraftSavedShort);
    setForm({ page: "home", key: "", locale: "zh-CN", value: "", status: "draft" });
    setShowForm(false);
    await load();
  }

  async function remove(row: SiteText) {
    if (!window.confirm(t.confirmDeleteText(row.page, row.key, row.locale))) return;
    const done = await run(() => api(`/api/admin/texts?page=${row.page}&key=${row.key}&locale=${row.locale}`, { method: "DELETE" }));
    if (!done) return;
    setOk(t.okDeleted);
    await load();
  }

  async function showHistory(row: SiteText) {
    const h = await run(() => api<{ items: HistoryRow[] }>(`/api/admin/texts?history=1&page=${row.page}&key=${row.key}`));
    if (h) setHistory({ key: `${row.page}:${row.key}`, rows: h.items });
  }

  async function rollbackFrom(h: HistoryRow) {
    type TextSnapshot = { value?: string; page?: string; key?: string; locale?: string };
    const parseSnapshot = (s: string): TextSnapshot | null => {
      try {
        return JSON.parse(s) as TextSnapshot;
      } catch {
        return null;
      }
    };
    const before = parseSnapshot(h.before_json);
    const target = before && before.value !== undefined ? before : null;
    if (!target || !target.page || !target.key || !target.locale) {
      setErr(t.errNoRollback);
      return;
    }
    if (!window.confirm(t.confirmRollback(target.value ?? ""))) return;
    const saved = await run(() =>
      api("/api/admin/texts", {
        method: "POST",
        body: JSON.stringify({ page: target.page, key: target.key, locale: target.locale, value: target.value, status: "draft" }),
      }),
    );
    if (!saved) return;
    setOk(t.okRolledBack);
    setHistory(null);
    await load();
  }

  async function importFile(file: File) {
    const text = await file.text();
    const rows = parseCsv(text);
    const items = rows.filter((r) => r.page && r.key && r.locale).map((r) => ({ page: r.page, key: r.key, locale: r.locale, value: r.value ?? "", status: r.status === "published" ? "published" : "draft" }));
    if (items.length === 0) {
      setErr(t.errImportEmpty);
      return;
    }
    const saved = await run(() => api("/api/admin/texts", { method: "POST", body: JSON.stringify({ items }) }));
    if (!saved) return;
    setOk(t.okImported(items.length));
    await load();
  }

  if (loading) {
    return (
      <div className="mt-6">
        <Section title={t.textsListTitle}><Table headers={[t.colPage, t.colKey, t.colLanguage, t.colContent, t.colStatus, t.colActions]} rows={[]} loading /></Section>
      </div>
    );
  }
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      {discardDialog}
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40"><SelectField label={t.filterPage} value={page} onChange={(v) => { setPage(v); setPg(1); }} options={[{ value: "", label: t.allPages }, ...TEXT_PAGES.map((p) => ({ value: p, label: t.pageLabels[p] ?? p }))]} /></div>
        <div className="w-36"><SelectField label={t.filterLanguage} value={locale} onChange={(v) => { setLocale(v); setPg(1); }} options={[{ value: "", label: t.allLanguages }, ...LOCALES.map((l) => ({ value: l, label: l }))]} /></div>
        <div className="w-36"><SelectField label={t.filterStatus} value={status} onChange={(v) => { setStatus(v); setPg(1); }} options={[{ value: "", label: t.all }, { value: "draft", label: t.draft }, { value: "published", label: t.published }]} /></div>
        <div className="min-w-52 flex-1"><SearchInput value={q} onChange={(v) => { setQ(v); setPg(1); }} placeholder={t.searchPlaceholder} /></div>
        <Btn onClick={() => setShowForm(true)}>{t.addText}</Btn>
        <a className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-sm font-medium text-zinc-200 hover:bg-white/[0.08]" href="/api/admin/texts?format=csv" download>{t.exportCsv}</a>
        <Btn kind="subtle" onClick={() => fileRef.current?.click()}>{t.importCsv}</Btn>
        <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ""; }} />
      </div>

      {showForm ? (
        <form
          className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-2"
          onSubmit={(e) => { e.preventDefault(); void saveNew(false); }}
        >
          <SelectField label={t.filterPage} value={form.page} onChange={(v) => setForm({ ...form, page: v, key: "" })} options={TEXT_PAGES.map((p) => ({ value: p, label: t.pageLabels[p] ?? p }))} />
          <div>
            <Field label={t.keyLabel} value={form.key} onChange={(v) => setForm({ ...form, key: v })} placeholder={t.keyPlaceholder} required hint={t.keyHint} />
            {catalogForPage.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {catalogForPage.map((c) => (
                  <button key={c.key} type="button" onClick={() => setForm({ ...form, key: c.key })} className={`rounded-lg px-2 py-1 text-xs ${form.key === c.key ? "bg-[#7C5CFF] text-white" : "bg-white/[0.06] text-zinc-300 hover:bg-white/10"}`}>
                    {c.key} · {c.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <SelectField label={t.filterLanguage} value={form.locale} onChange={(v) => setForm({ ...form, locale: v })} options={LOCALES.map((l) => ({ value: l, label: l }))} />
          <SelectField label={t.saveAs} value={form.status} onChange={(v) => setForm({ ...form, status: v })} options={[{ value: "draft", label: t.saveAsDraftOpt }, { value: "published", label: t.saveAsPublishedOpt }]} />
          <div className="sm:col-span-2"><Area label={t.contentLabel} value={form.value} onChange={(v) => setForm({ ...form, value: v })} rows={3} /></div>
          <div className="flex gap-2 sm:col-span-2">
            <Btn type="submit">{t.saveDraft}</Btn>
            <Btn kind="subtle" onClick={() => void saveNew(true)}>{t.saveAndPublish}</Btn>
            <Btn kind="ghost" onClick={() => guard(() => setShowForm(false))}>{t.cancel}</Btn>
          </div>
        </form>
      ) : null}

      {editing ? (
        <div className="mt-6 rounded-2xl border border-[#7C5CFF]/40 bg-[#0d1428] p-5">
          <p className="text-sm font-semibold text-white">{t.editTitle(editing.page, editing.key, editing.locale)}</p>
          <div className="mt-3"><Area label={t.contentLabel} value={editValue} onChange={setEditValue} rows={3} /></div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <div className="w-44"><SelectField label={t.filterStatus} value={editStatus} onChange={setEditStatus} options={[{ value: "draft", label: t.draft }, { value: "published", label: t.published }]} /></div>
            <Btn onClick={() => void saveEdit(false)}>{t.save}</Btn>
            <Btn kind="subtle" onClick={() => void saveEdit(true)}>{t.saveAndPublish}</Btn>
            <Btn kind="ghost" onClick={() => guard(() => setEditing(null))}>{t.cancel}</Btn>
            <span className="text-xs text-zinc-500">{t.keyCopyNote}</span>
          </div>
        </div>
      ) : null}

      <Section title={t.textsSectionTitle(data?.total ?? 0)} desc={t.textsSectionDesc}>
        {data && data.items.length > 0 ? (
          <Table
            headers={[t.colPage, t.colKey, t.colLanguage, t.colContent, t.colStatus, t.colUpdatedBy, t.colActions]}
            rows={data.items.map((row) => [
              t.pageLabels[row.page] ?? row.page,
              <code key="k" className="text-xs text-sky-300">{row.key}</code>,
              row.locale,
              <span key="v" className="block max-w-72 truncate" title={row.value}>{row.value || "—"}</span>,
              <StatusPill key="s" text={row.status === "published" ? t.published : t.draft} />,
              row.updated_by || "—",
              <span key="op" className="flex flex-wrap gap-2">
                <Btn kind="subtle" onClick={() => guard(() => startEdit(row))}>{t.edit}</Btn>
                <Btn kind="subtle" onClick={() => void showHistory(row)}>{t.history}</Btn>
                <Btn kind="danger" onClick={() => void remove(row)}>{t.del}</Btn>
              </span>,
            ])}
          />
        ) : (
          <EmptyState title={t.textsEmptyTitle} desc={t.textsEmptyDesc} action={<Btn onClick={() => setShowForm(true)}>{t.addText}</Btn>} />
        )}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPg} /> : null}

      {history ? (
        <Section title={t.historyTitle(history.key)} desc={t.historyDesc}>
          {history.rows.length > 0 ? (
            <Table
              headers={[t.histColTime, t.histColActor, t.histColAction, t.histColBefore, t.histColAfter, t.colActions]}
              rows={history.rows.map((h) => {
                let before = "—";
                let after = "—";
                try { before = String((JSON.parse(h.before_json) as { value?: string }).value ?? t.firstCreated); } catch { before = h.before_json; }
                try { after = String((JSON.parse(h.after_json) as { value?: string }).value ?? "—"); } catch { after = h.after_json; }
                return [
                  h.created_at.slice(0, 19).replace("T", " "),
                  h.actor_email, h.action,
                  <span key="b" className="block max-w-56 truncate" title={before}>{before}</span>,
                  <span key="a" className="block max-w-56 truncate" title={after}>{after}</span>,
                  <Btn key="r" kind="subtle" onClick={() => void rollbackFrom(h)}>{t.rollbackToBefore}</Btn>,
                ];
              })}
            />
          ) : (
            <EmptyState title={t.historyEmptyTitle} desc={t.historyEmptyDesc} />
          )}
          <div className="bg-[#111a30] px-4 py-3"><Btn kind="ghost" onClick={() => setHistory(null)}>{t.closeHistory}</Btn></div>
        </Section>
      ) : null}
    </div>
  );
}

/* ---------------- 导航编辑 ---------------- */

function NavTab({ run, setErr, setOk, bindTabGuard, onTabChange }: { run: <T>(fn: () => Promise<T>) => Promise<T | null>; setErr: (s: string) => void; setOk: (s: string) => void } & TabGuardProps) {
  const t = getAdminDict(resolveAdminLocale()).content;
  const [items, setItems] = useState<NavItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [editing, setEditing] = useState<NavItem | null>(null);
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [href, setHref] = useState("");
  const [devices, setDevices] = useState("all");
  const [authState, setAuthState] = useState("all");
  const [visible, setVisible] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [confirm, setConfirm] = useState<NavItem | null>(null);
  const dirty = showForm || editing !== null;
  const { guard, discardDialog } = useDirtyGuard(dirty);
  useEffect(() => {
    bindTabGuard((next) => guard(() => onTabChange(next)));
    return () => bindTabGuard(null);
  }, [bindTabGuard, guard, onTabChange]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const d = await api<{ items: NavItem[] }>("/api/admin/nav");
      setItems(d.items);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  function startCreate() {
    setEditing(null);
    setLabels({ "zh-CN": "", en: "" });
    setHref("/");
    setDevices("all");
    setAuthState("all");
    setVisible(true);
    setShowForm(true);
  }
  function startEdit(n: NavItem) {
    setEditing(n);
    setLabels(n.labels);
    setHref(n.href);
    setDevices(n.devices);
    setAuthState(n.auth_state);
    setVisible(n.visible === 1);
    setShowForm(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!labels["zh-CN"]?.trim() && !labels.en?.trim()) {
      setErr(t.errNavNameRequired);
      return;
    }
    const payload = { labels, href, devices, auth_state: authState, visible };
    const saved = await run(() =>
      editing
        ? api(`/api/admin/nav/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) })
        : api("/api/admin/nav", { method: "POST", body: JSON.stringify(payload) }),
    );
    if (!saved) return;
    setOk(editing ? t.okNavUpdated : t.okNavAdded);
    setShowForm(false);
    setEditing(null);
    await load();
  }

  async function move(n: NavItem, dir: -1 | 1) {
    const idx = items.findIndex((x) => x.id === n.id);
    const other = items[idx + dir];
    if (!other) return;
    const done = await run(async () => {
      await api(`/api/admin/nav/${n.id}`, { method: "PATCH", body: JSON.stringify({ sort_order: other.sort_order }) });
      await api(`/api/admin/nav/${other.id}`, { method: "PATCH", body: JSON.stringify({ sort_order: n.sort_order }) });
    });
    if (done === null) return;
    setOk(t.okNavMoved);
    await load();
  }

  async function toggleVisible(n: NavItem) {
    const done = await run(() => api(`/api/admin/nav/${n.id}`, { method: "PATCH", body: JSON.stringify({ visible: n.visible !== 1 }) }));
    if (!done) return;
    setOk(t.okNavToggled(n.labels["zh-CN"] ?? n.id, n.visible !== 1));
    await load();
  }

  async function doDelete() {
    if (!confirm) return;
    const c = confirm;
    setConfirm(null);
    const done = await run(() => api(`/api/admin/nav/${c.id}`, { method: "DELETE" }));
    if (!done) return;
    setOk(t.okNavDeleted);
    await load();
  }

  if (loading) return <div className="mt-6"><Section title={t.navListTitle}><Table headers={[t.navColName, t.colLink, t.colOrder, t.colVisible, t.colDevices, t.colAuth, t.colActions]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      {discardDialog}
      <div className="mt-6 flex flex-wrap gap-2">
        <Btn onClick={startCreate}>{t.addNav}</Btn>
        <span className="self-center text-xs text-zinc-500">{t.coreNavHint}</span>
      </div>

      {showForm ? (
        <form className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-2" onSubmit={save}>
          <div className="sm:col-span-2">
            <p className="mb-2 text-sm font-medium text-zinc-200">{t.navNameLabel}</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {LOCALES.map((l) => (
                <Field key={l} label={l} value={labels[l] ?? ""} onChange={(v) => setLabels({ ...labels, [l]: v })} />
              ))}
            </div>
          </div>
          <Field label={t.linkLabel} value={href} onChange={setHref} placeholder={t.linkPlaceholder} required hint={t.linkHint} />
          <SelectField label={t.devicesLabel} value={devices} onChange={setDevices} options={[{ value: "all", label: t.devicesAll }, { value: "pc", label: t.devicesPc }, { value: "h5", label: t.devicesH5 }]} />
          <SelectField label={t.authLabel} value={authState} onChange={setAuthState} options={[{ value: "all", label: t.authAll }, { value: "guest", label: t.authGuest }, { value: "authed", label: t.authAuthed }]} />
          <div className="flex items-end pb-1"><Check label={t.showOnSite} checked={visible} onChange={setVisible} /></div>
          <div className="flex gap-2 sm:col-span-2">
            <Btn type="submit">{editing ? t.saveNavEdit : t.addNavSubmit}</Btn>
            <Btn kind="ghost" onClick={() => guard(() => { setShowForm(false); setEditing(null); })}>{t.cancel}</Btn>
          </div>
        </form>
      ) : null}

      <Section title={t.navSectionTitle(items.length)} desc={t.navSectionDesc}>
        {items.length > 0 ? (
          <Table
            headers={[t.navColName, t.colLink, t.colOrder, t.colVisible, t.colDevices, t.colAuth, t.colActions]}
            rows={items.map((n, i) => [
              <span key="n">{n.labels["zh-CN"] ?? "—"}{n.labels.en ? ` / ${n.labels.en}` : ""}</span>,
              <code key="h" className="text-xs text-sky-300">{n.href}</code>,
              String(n.sort_order),
              <StatusPill key="v" text={n.visible === 1 ? t.visible : t.hidden} />,
              n.devices === "all" ? t.devicesAll : n.devices === "pc" ? t.devicesPc : t.devicesH5,
              n.auth_state === "all" ? t.authAllCell : n.auth_state === "guest" ? t.guestCell : t.authedCell,
              <span key="op" className="flex flex-wrap gap-2">
                <Btn kind="subtle" onClick={() => void move(n, -1)} disabled={i === 0}>↑</Btn>
                <Btn kind="subtle" onClick={() => void move(n, 1)} disabled={i === items.length - 1}>↓</Btn>
                <Btn kind="subtle" onClick={() => startEdit(n)}>{t.edit}</Btn>
                <Btn kind="subtle" onClick={() => void toggleVisible(n)}>{n.visible === 1 ? t.hide : t.show}</Btn>
                <Btn kind="danger" onClick={() => setConfirm(n)} disabled={["home", "apps"].includes(n.id)}>{t.del}</Btn>
              </span>,
            ])}
          />
        ) : (
          <EmptyState title={t.navEmptyTitle} desc={t.navEmptyDesc} action={<Btn onClick={startCreate}>{t.addNav}</Btn>} />
        )}
      </Section>

      <Section title={t.footerNavTitle}>
        <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">
          {t.footerNavDesc}
        </p>
      </Section>

      <ConfirmDialog
        open={confirm !== null}
        title={confirm ? t.confirmDeleteNavTitle(confirm.labels["zh-CN"] ?? confirm.id) : ""}
        desc={t.confirmDeleteNavDesc}
        onConfirm={() => void doDelete()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}

/* ---------------- 排布编辑 ---------------- */

function LayoutsTab({ run, setOk, bindTabGuard, onTabChange }: { run: <T>(fn: () => Promise<T>) => Promise<T | null>; setOk: (s: string) => void } & TabGuardProps) {
  const t = getAdminDict(resolveAdminLocale()).content;
  const [page, setPage] = useState<(typeof LAYOUT_PAGES)[number]>("home");
  const [data, setData] = useState<LayoutData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [draft, setDraft] = useState<string[]>([]);
  const [previewMode, setPreviewMode] = useState<"pc" | "h5">("pc");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  // 首页轮播范围卡片的 dirty 也并入本 Tab 守卫（它挂在 home 页签下）。
  const [scopeDirty, setScopeDirty] = useState(false);
  const ownDirty = data !== null && JSON.stringify(draft) !== JSON.stringify(data.draft ?? data.modules);
  const dirty = ownDirty || scopeDirty;
  const { guard, discardDialog } = useDirtyGuard(dirty);
  useEffect(() => {
    bindTabGuard((next) => guard(() => onTabChange(next)));
    return () => bindTabGuard(null);
  }, [bindTabGuard, guard, onTabChange]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const d = await api<LayoutData>(`/api/admin/layouts/${page}`);
      setData(d);
      setDraft(d.draft ?? d.modules);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [page, t]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  const available = data?.available ?? [];
  const hidden = available.filter((m) => !draft.includes(m.id));
  const labelOf = (id: string) => available.find((m) => m.id === id)?.label ?? id;
  // F2 G2：草稿/已发布排布里的未知模块（已下线，如首页 categories）：
  // 对应行标出“未知模块（已下线）”并可一键隐藏；保存/发布时服务端也会
  // 自动剔除并返回提示，不再 400。
  const unknownIds = draft.filter((id) => !available.some((m) => m.id === id));

  function move(id: string, dir: -1 | 1) {
    const idx = draft.indexOf(id);
    const next = idx + dir;
    if (idx < 0 || next < 0 || next >= draft.length) return;
    const copy = [...draft];
    [copy[idx], copy[next]] = [copy[next], copy[idx]];
    setDraft(copy);
  }

  // 原版本只有上移/下移按钮，界面文案却写“拖动排序”。
  // 这里补上真正的 HTML5 拖放排序；保留方向按钮作为键盘/触屏替代操作。
  function dropAt(targetId: string, after: boolean) {
    if (!draggingId || draggingId === targetId) return;
    const next = [...draft];
    const from = next.indexOf(draggingId);
    if (from < 0 || !next.includes(targetId)) return;
    next.splice(from, 1);
    const targetIndex = next.indexOf(targetId);
    if (targetIndex < 0) return;
    next.splice(targetIndex + (after ? 1 : 0), 0, draggingId);
    setDraft(next);
  }

  async function saveDraft() {
    const saved = await run(() => api<{ removed?: string[]; warning?: string | null }>(`/api/admin/layouts/${page}`, { method: "PUT", body: JSON.stringify({ modules: draft }) }));
    if (!saved) return;
    setOk(t.okLayoutDraft(saved.warning ?? ""));
    await load();
  }
  async function publish() {
    const saved = await run(() => api<{ removed?: string[]; warning?: string | null }>(`/api/admin/layouts/${page}`, { method: "POST", body: JSON.stringify({ action: "publish", modules: draft }) }));
    if (!saved) return;
    setOk(t.okLayoutPublished(saved.warning ?? ""));
    await load();
  }
  async function discard() {
    if (!window.confirm(t.confirmDiscardDraft)) return;
    const done = await run(() => api(`/api/admin/layouts/${page}`, { method: "POST", body: JSON.stringify({ action: "discard" }) }));
    if (!done) return;
    setOk(t.okLayoutDiscarded);
    await load();
  }
  async function rollback() {
    if (!window.confirm(t.confirmRollbackLayout)) return;
    const done = await run(() => api(`/api/admin/layouts/${page}`, { method: "POST", body: JSON.stringify({ action: "rollback" }) }));
    if (!done) return;
    setOk(t.okLayoutRolledBack);
    await load();
  }

  if (loading) return <div className="mt-6"><Section title={t.layoutsListTitle}><Table headers={[t.layoutColModule, t.layoutColOrder, t.layoutColActions]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;
  if (!data) return <div className="mt-6"><EmptyState title={t.layoutsEmptyTitle} desc={t.layoutsEmptyDesc} /></div>;

  return (
    <div>
      {discardDialog}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Tabs<(typeof LAYOUT_PAGES)[number]>
          tabs={LAYOUT_PAGES.map((p) => ({ value: p, label: t.pageLabels[p] ?? p }))}
          value={page}
          onChange={(v) => guard(() => setPage(v))}
        />
        <span className="text-xs text-zinc-500">
          {t.layoutMeta(data.updated_at ? data.updated_at.slice(0, 19).replace("T", " ") : "—", !!data.draft, dirty)}
        </span>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-semibold text-white">{t.modulesTitle}</h3>
          <p className="mt-0.5 text-xs text-zinc-500">{t.modulesDesc}</p>
          {unknownIds.length > 0 ? (
            <div role="alert" className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-100">
              <p className="font-semibold text-amber-200">{t.unknownAlertTitle(unknownIds.length, unknownIds.join("、"))}</p>
              <p className="mt-1">{t.unknownAlertDesc}</p>
            </div>
          ) : null}
          <ul className="mt-4 space-y-2">
            {draft.map((id, i) => (
              <li
                key={id}
                draggable
                onDragStart={(event) => {
                  setDraggingId(id);
                  setDropTargetId(null);
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", id);
                }}
                onDragOver={(event) => {
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  if (dropTargetId !== id) setDropTargetId(id);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  const rect = event.currentTarget.getBoundingClientRect();
                  const after = event.clientY > rect.top + rect.height / 2;
                  dropAt(id, after);
                  setDraggingId(null);
                  setDropTargetId(null);
                }}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDropTargetId(null);
                }}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                  draggingId === id ? "opacity-40" : ""
                } ${
                  dropTargetId === id && draggingId !== id ? "border-[#7C5CFF] bg-[#7C5CFF]/10" :
                  unknownIds.includes(id) ? "border-amber-500/50 bg-amber-500/10" : "border-white/10 bg-[#050914]"
                }`}
              >
                <span className="flex h-7 w-7 shrink-0 cursor-grab items-center justify-center rounded-lg bg-white/[0.06] text-xs text-zinc-400" aria-label={t.dragHandleLabel} title={t.dragHandleTitle}>{<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="inline-block align-[-1px]"><circle cx="9" cy="12" r="1.6" /><circle cx="9" cy="5" r="1.6" /><circle cx="9" cy="19" r="1.6" /><circle cx="15" cy="12" r="1.6" /><circle cx="15" cy="5" r="1.6" /><circle cx="15" cy="19" r="1.6" /></svg>}</span>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#7C5CFF]/15 text-xs font-bold text-[#b7a6ff]">{i + 1}</span>
                <span className="min-w-0 flex-1 text-sm text-zinc-100">{labelOf(id)} <code className="text-xs text-zinc-500">{id}</code>
                  {unknownIds.includes(id) ? <span className="ml-2 rounded-md bg-amber-500/25 px-1.5 py-0.5 text-[11px] font-medium text-amber-200">{t.unknownBadge}</span> : null}
                </span>
                <Btn kind="subtle" onClick={() => move(id, -1)} disabled={i === 0}>↑</Btn>
                <Btn kind="subtle" onClick={() => move(id, 1)} disabled={i === draft.length - 1}>↓</Btn>
                <Btn kind="danger" onClick={() => setDraft(draft.filter((x) => x !== id))}>{unknownIds.includes(id) ? t.hideOneClick : t.hide}</Btn>
              </li>
            ))}
            {draft.length === 0 ? <li className="text-sm text-zinc-500">{t.allHidden}</li> : null}
          </ul>
          {hidden.length > 0 ? (
            <div className="mt-4">
              <p className="text-xs text-zinc-500">{t.hiddenModules}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {hidden.map((m) => (
                  <Btn key={m.id} kind="subtle" onClick={() => setDraft([...draft, m.id])}>+ {m.label}</Btn>
                ))}
              </div>
            </div>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-2">
            <Btn onClick={() => void saveDraft()}>{t.saveDraft}</Btn>
            <Btn kind="subtle" onClick={() => void publish()}>{t.publishBtn}</Btn>
            <Btn kind="ghost" onClick={() => void discard()}>{t.discardDraft}</Btn>
            <Btn kind="ghost" onClick={() => void rollback()}>{t.rollbackPrev}</Btn>
          </div>
          <p className="mt-3 text-xs text-zinc-500">{t.threeSteps}</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-white">{t.previewTitle}</h3>
            <div className="flex gap-1 rounded-lg border border-white/10 p-1">
              <button onClick={() => setPreviewMode("pc")} className={`rounded-md px-3 py-1 text-xs ${previewMode === "pc" ? "bg-[#7C5CFF] text-white" : "text-zinc-400"}`}>PC</button>
              <button onClick={() => setPreviewMode("h5")} className={`rounded-md px-3 py-1 text-xs ${previewMode === "h5" ? "bg-[#7C5CFF] text-white" : "text-zinc-400"}`}>H5</button>
            </div>
          </div>
          <div className={`mt-4 overflow-hidden rounded-xl border border-white/10 bg-[#050914] ${previewMode === "h5" ? "mx-auto max-w-[360px]" : ""}`}>
            <div className="border-b border-white/10 bg-[#0d1428] px-3 py-2 text-xs text-zinc-400">{t.previewHeader(page, previewMode === "pc" ? t.previewDevicePc : t.previewDeviceH5)}</div>
            {draft.length > 0 ? (
              draft.map((id, i) => (
                <div key={id} className="border-b border-white/5 px-3 py-3 last:border-0">
                  <p className="text-xs text-zinc-500">{t.previewModule(i + 1)}</p>
                  <p className="text-sm font-medium text-zinc-100">{labelOf(id)}</p>
                </div>
              ))
            ) : (
              <p className="px-3 py-6 text-center text-sm text-zinc-500">{t.previewEmpty}</p>
            )}
          </div>
          <p className="mt-3 text-xs text-zinc-500">{t.previewNote}</p>
        </Card>
      </div>

      {page === "home" ? <HomeScopeCard run={run} setOk={setOk} onDirtyChange={setScopeDirty} /> : null}
    </div>
  );
}

/* ---------------- 首页轮播与奖励精选范围（A 组，2026-11-27） ----------------
 * 用户决定：轮播与奖励精选默认只含 CEX / Chain DEX / Crypto Casino
 * （43 家），Fun Web 不进轮播与奖励精选。范围存在 system_settings
 * （home_carousel_categories / home_featured_reward_categories，
 * JSON 数组），经 /api/admin/settings 保存（服务端校验 + 审计 +
 * revalidateHome，保存后前台下一请求即生效）。
 * 首页模块顺序（实时价格在奖励精选之上）由上方排布编辑调：上移/下移
 * → 保存草稿 → 发布，同样前台即时生效；默认顺序见 migration-020。 */

const HOME_SCOPE_CATEGORIES = [
  { id: "cex", label: "CEX" },
  { id: "dex", label: "Chain DEX" },
  { id: "casino", label: "Crypto Casino" },
  { id: "fun-web", label: "Fun Web" },
] as const;

const DEFAULT_HOME_SCOPE = ["cex", "dex", "casino"];

function HomeScopeCard({ run, setOk, onDirtyChange }: { run: <T>(fn: () => Promise<T>) => Promise<T | null>; setOk: (s: string) => void; onDirtyChange?: (d: boolean) => void }) {
  const t = getAdminDict(resolveAdminLocale()).content;
  const [carousel, setCarousel] = useState<string[]>(DEFAULT_HOME_SCOPE);
  const [featured, setFeatured] = useState<string[]>(DEFAULT_HOME_SCOPE);
  const [savedCarousel, setSavedCarousel] = useState(JSON.stringify(DEFAULT_HOME_SCOPE));
  const [savedFeatured, setSavedFeatured] = useState(JSON.stringify(DEFAULT_HOME_SCOPE));
  const [loaded, setLoaded] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const dirty = JSON.stringify(carousel) !== savedCarousel || JSON.stringify(featured) !== savedFeatured;
  const { discardDialog } = useDirtyGuard(dirty);
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const load = useCallback(async () => {
    setLoadErr("");
    try {
      const d = await api<{ items: Array<{ key: string; value: string }> }>("/api/admin/settings");
        const byKey = Object.fromEntries(d.items.map((s) => [s.key, s.value]));
        const parse = (raw: string | undefined): string[] => {
          if (!raw) return [...DEFAULT_HOME_SCOPE];
          try {
            const v: unknown = JSON.parse(raw);
            if (Array.isArray(v)) {
              return [...new Set(v.filter((x): x is string => typeof x === "string" && HOME_SCOPE_CATEGORIES.some((c) => c.id === x)))];
            }
          } catch { /* 损坏值按默认处理 */ }
          return [...DEFAULT_HOME_SCOPE];
        };
        const c = parse(byKey.home_carousel_categories);
        const f = parse(byKey.home_featured_reward_categories);
        setCarousel(c);
        setSavedCarousel(JSON.stringify(c));
        setFeatured(f);
        setSavedFeatured(JSON.stringify(f));
        setLoaded(true);
      } catch (e) {
        setLoadErr(e instanceof Error ? e.message : t.loadFailed);
      }
  }, [t]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  function toggle(list: string[], setList: (v: string[]) => void, id: string) {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  async function save() {
    const done = await run(() =>
      api("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({
          settings: {
            home_carousel_categories: JSON.stringify(carousel),
            home_featured_reward_categories: JSON.stringify(featured),
          },
        }),
      }),
    );
    if (!done) return;
    setSavedCarousel(JSON.stringify(carousel));
    setSavedFeatured(JSON.stringify(featured));
    setOk(t.okScopeSaved);
  }

  if (loadErr) return <div className="mt-4"><ErrorState text={loadErr} onRetry={load} /></div>;
  if (!loaded) return null;

  return (
    <>
      {discardDialog}
      <Card className="mt-4 p-5">
      <h3 className="font-semibold text-white">{t.scopeTitle}</h3>
      <p className="mt-0.5 text-xs text-zinc-500">{t.scopeDesc}</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-sm font-medium text-zinc-200">{t.scopeCarouselLabel}</p>
          <div className="space-y-2">
            {HOME_SCOPE_CATEGORIES.map((c) => (
              <Check key={c.id} label={c.label} checked={carousel.includes(c.id)} onChange={() => toggle(carousel, setCarousel, c.id)} />
            ))}
          </div>
          <p className="mt-2 text-xs text-zinc-500">{t.scopeCarouselSummary(carousel)}</p>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium text-zinc-200">{t.scopeFeaturedLabel}</p>
          <div className="space-y-2">
            {HOME_SCOPE_CATEGORIES.map((c) => (
              <Check key={c.id} label={c.label} checked={featured.includes(c.id)} onChange={() => toggle(featured, setFeatured, c.id)} />
            ))}
          </div>
          <p className="mt-2 text-xs text-zinc-500">{t.scopeFeaturedNote}</p>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Btn onClick={() => void save()}>{t.saveScope}</Btn>
        {dirty ? <span className="text-xs text-amber-300">{t.unsavedChanges}</span> : <span className="text-xs text-zinc-500">{t.saved}</span>}
      </div>
    </Card>
    </>
  );
}

/* ---------------- 品牌主题 ---------------- */

interface BrandTheme {
  logo_url: string;
  logo_dark_url: string;
  logo_icon_url: string;
  favicon_url: string;
  animation_enabled: boolean;
  animation_speed_s: number;
  primary_color: string;
  button_style: string;
  radius: string;
  font: string;
}
interface LangSettings {
  default_locale: string;
  auto_adapt: boolean;
  fallback_locale: string;
  enabled_locales: string[];
}

const DEFAULT_THEME: BrandTheme = {
  logo_url: LUMINOUS_LOGO_URL,
  logo_dark_url: "",
  logo_icon_url: "",
  favicon_url: "",
  animation_enabled: true,
  animation_speed_s: 10,
  primary_color: "#6A4FE0",
  button_style: "rounded",
  radius: "12",
  font: "system",
};
const DEFAULT_LANG: LangSettings = { default_locale: "en", auto_adapt: true, fallback_locale: "en", enabled_locales: [...LOCALES] };

function BrandTab({ run, setErr, setOk, bindTabGuard, onTabChange }: { run: <T>(fn: () => Promise<T>) => Promise<T | null>; setErr: (s: string) => void; setOk: (s: string) => void } & TabGuardProps) {
  const t = getAdminDict(resolveAdminLocale()).content;
  const [theme, setTheme] = useState<BrandTheme>(DEFAULT_THEME);
  const [lang, setLang] = useState<LangSettings>(DEFAULT_LANG);
  const [loaded, setLoaded] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [savedTheme, setSavedTheme] = useState(JSON.stringify(DEFAULT_THEME));
  const [savedLang, setSavedLang] = useState(JSON.stringify(DEFAULT_LANG));
  const dirty = JSON.stringify(theme) !== savedTheme || JSON.stringify(lang) !== savedLang;
  const { guard, discardDialog } = useDirtyGuard(dirty);
  useEffect(() => {
    bindTabGuard((next) => guard(() => onTabChange(next)));
    return () => bindTabGuard(null);
  }, [bindTabGuard, guard, onTabChange]);

  const load = useCallback(async () => {
    setLoadErr("");
    try {
      const d = await api<{ items: Array<{ key: string; value: string }> }>("/api/admin/settings");
        const byKey = Object.fromEntries(d.items.map((s) => [s.key, s.value]));
        if (byKey.brand_theme) {
          try {
            const t = { ...DEFAULT_THEME, ...(JSON.parse(byKey.brand_theme) as Partial<BrandTheme>) };
            setTheme(t);
            setSavedTheme(JSON.stringify(t));
          } catch { /* 损坏的主题配置按默认处理 */ }
        }
        if (byKey.language_settings) {
          try {
            const l = { ...DEFAULT_LANG, ...(JSON.parse(byKey.language_settings) as Partial<LangSettings>) };
            setLang(l);
            setSavedLang(JSON.stringify(l));
          } catch { /* 同上 */ }
        }
        setLoaded(true);
      } catch (e) {
        setLoadErr(e instanceof Error ? e.message : t.loadFailed);
      }
  }, [t]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function save() {
    if (theme.animation_speed_s < 4 || theme.animation_speed_s > 30) {
      setErr(t.errAnimSpeed);
      return;
    }
    if (!/^#[0-9A-Fa-f]{6}$/.test(theme.primary_color)) {
      setErr(t.errPrimaryColor);
      return;
    }
    // F2 G10：品牌 Logo 地址须为 http(s) URL 或 / 开头的站内路径，非法格式禁止保存。
    for (const [label, v] of [[t.urlLabels.logo, theme.logo_url], [t.urlLabels.dark, theme.logo_dark_url], [t.urlLabels.icon, theme.logo_icon_url], [t.urlLabels.favicon, theme.favicon_url]] as const) {
      if (v && !isHttpUrl(v) && !v.startsWith("/")) {
        setErr(t.errUrlFormat(label));
        return;
      }
    }
    const done = await run(() =>
      api("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({ settings: { brand_theme: JSON.stringify(theme), language_settings: JSON.stringify(lang) } }),
      }),
    );
    if (!done) return;
    setSavedTheme(JSON.stringify(theme));
    setSavedLang(JSON.stringify(lang));
    setOk(t.okBrandSaved);
  }

  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;
  if (!loaded) return <div className="mt-6"><Section title={t.brandListTitle}><Table headers={[t.brandColSetting, t.brandColValue]} rows={[]} loading /></Section></div>;

  return (
    <div>
      {discardDialog}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-semibold text-white">{t.brandTitle}</h3>
          <p className="mt-1 text-xs leading-relaxed text-amber-300/90">{t.brandUploadNote}</p>
          <div className="mt-4 space-y-4">
            <Field label={t.logoUrlLabel} value={theme.logo_url} onChange={(v) => setTheme({ ...theme, logo_url: v })} placeholder="/brand/logo-luminous.png" hint={t.logoUrlHint} error={theme.logo_url && !isHttpUrl(theme.logo_url) && !theme.logo_url.startsWith("/") ? t.urlFormatError : undefined} />
            {theme.logo_url ? (
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#050914] p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={theme.logo_url} alt={t.logoPreviewAlt} width={40} height={40} className="h-10 w-10 rounded-lg bg-white/5 object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                <span className="text-xs text-zinc-500">{t.logoPreviewNote}</span>
              </div>
            ) : null}
            <Field label={t.logoDarkLabel} value={theme.logo_dark_url} onChange={(v) => setTheme({ ...theme, logo_dark_url: v })} placeholder="/brand/logo-dark.svg" hint={t.logoDarkHint} error={theme.logo_dark_url && !isHttpUrl(theme.logo_dark_url) && !theme.logo_dark_url.startsWith("/") ? t.urlFormatError : undefined} />
            <Field label={t.logoIconLabel} value={theme.logo_icon_url} onChange={(v) => setTheme({ ...theme, logo_icon_url: v })} placeholder="/brand/logo-icon.svg" hint={t.logoIconHint} error={theme.logo_icon_url && !isHttpUrl(theme.logo_icon_url) && !theme.logo_icon_url.startsWith("/") ? t.urlFormatError : undefined} />
            <Field label={t.faviconLabel} value={theme.favicon_url} onChange={(v) => setTheme({ ...theme, favicon_url: v })} placeholder="/brand/favicon.svg" hint={t.faviconHint} error={theme.favicon_url && !isHttpUrl(theme.favicon_url) && !theme.favicon_url.startsWith("/") ? t.urlFormatError : undefined} />
            {(theme.logo_dark_url || theme.logo_icon_url || theme.favicon_url) ? (
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#050914] p-3">
                {theme.logo_dark_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={theme.logo_dark_url} alt={t.logoDarkPreviewAlt} width={40} height={40} className="h-10 w-10 rounded-lg bg-white object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                ) : null}
                {theme.logo_icon_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={theme.logo_icon_url} alt={t.logoIconPreviewAlt} width={40} height={40} className="h-10 w-10 rounded-lg bg-white/5 object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                ) : null}
                {theme.favicon_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={theme.favicon_url} alt={t.faviconPreviewAlt} width={40} height={40} className="h-10 w-10 rounded-lg bg-white/5 object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                ) : null}
                <span className="text-xs text-zinc-500">{t.brandPreviewNote}</span>
              </div>
            ) : null}
            <Toggle label={t.animToggle} checked={theme.animation_enabled} onChange={(v) => setTheme({ ...theme, animation_enabled: v })} />
            <Field label={t.animSpeedLabel} value={String(theme.animation_speed_s)} onChange={(v) => setTheme({ ...theme, animation_speed_s: Number(v) || 10 })} type="number" hint={t.animSpeedHint} />
            <Field label={t.primaryColorLabel} value={theme.primary_color} onChange={(v) => setTheme({ ...theme, primary_color: v })} hint={t.primaryColorHint} />
            <SelectField label={t.buttonStyleLabel} value={theme.button_style} onChange={(v) => setTheme({ ...theme, button_style: v })} options={[{ value: "rounded", label: t.buttonRounded }, { value: "pill", label: t.buttonPill }, { value: "square", label: t.buttonSquare }]} />
            <Field label={t.radiusLabel} value={theme.radius} onChange={(v) => setTheme({ ...theme, radius: v })} type="number" />
            <SelectField label={t.fontLabel} value={theme.font} onChange={(v) => setTheme({ ...theme, font: v })} options={[{ value: "system", label: t.fontSystem }, { value: "sans", label: t.fontSans }, { value: "serif", label: t.fontSerif }]} />
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="font-semibold text-white">{t.langTitle}</h3>
          <p className="mt-0.5 text-xs text-zinc-500">{t.langDesc}</p>
          <div className="mt-4 space-y-4">
            <SelectField label={t.defaultLangLabel} value={lang.default_locale} onChange={(v) => setLang({ ...lang, default_locale: v })} options={LOCALES.map((l) => ({ value: l, label: l }))} />
            <Toggle label={t.autoAdaptLabel} checked={lang.auto_adapt} onChange={(v) => setLang({ ...lang, auto_adapt: v })} />
            <SelectField label={t.fallbackLangLabel} value={lang.fallback_locale} onChange={(v) => setLang({ ...lang, fallback_locale: v })} options={LOCALES.map((l) => ({ value: l, label: l }))} />
            <div>
              <p className="mb-2 text-sm font-medium text-zinc-200">{t.enabledLangLabel}</p>
              <div className="flex flex-wrap gap-2">
                {LOCALES.map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLang({ ...lang, enabled_locales: lang.enabled_locales.includes(l) ? lang.enabled_locales.filter((x) => x !== l) : [...lang.enabled_locales, l] })}
                    className={`rounded-lg px-2.5 py-1.5 text-xs ${lang.enabled_locales.includes(l) ? "bg-[#7C5CFF] text-white" : "bg-white/[0.06] text-zinc-400 line-through"}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-xs text-zinc-500">
              {t.clearLangMemoryNote}
            </p>
          </div>
        </Card>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Btn onClick={() => void save()}>{t.saveBrand}</Btn>
        {dirty ? <span className="text-xs text-amber-300">{t.unsavedBrand}</span> : <span className="text-xs text-zinc-500">{t.saved}</span>}
      </div>
    </div>
  );
}
