"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  api, Btn, Check, Err, Field, Area, isHttpUrl, Ok, Pager, SearchInput, SelectField, Toggle,
  useDirtyGuard, useErr, parseCsv, type PageData,
} from "../client";
import { Card, ConfirmDialog, EmptyState, ErrorState, PageHead, Section, StatusPill, Table, Tabs } from "../ui";

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];
const TEXT_PAGES = ["home", "apps", "community", "explorer", "auth", "account", "footer", "common", "brand", "legal", "popup", "search"];
const PAGE_LABELS: Record<string, string> = {
  home: "首页", apps: "Web3 App", community: "趣社区", explorer: "浏览器", auth: "登录/注册",
  account: "用户中心", footer: "页脚", common: "通用", brand: "品牌页", legal: "法律页",
  popup: "弹窗广告", search: "站内搜索",
};
const LAYOUT_PAGES = ["home", "apps", "community", "explorer"] as const;

interface SiteText { id: string; page: string; key: string; locale: string; value: string; status: string; updated_by: string; updated_at: string }
interface CatalogItem { page: string; key: string; label: string }
interface NavItem { id: string; labels: Record<string, string>; href: string; sort_order: number; visible: number; devices: string; auth_state: string; updated_at: string }
interface LayoutData { page: string; modules: string[]; status: string; updated_at: string | null; draft: string[] | null; available: Array<{ id: string; label: string }>; unknown_modules?: string[]; draft_unknown_modules?: string[] }
interface HistoryRow { id: string; actor_email: string; action: string; before_json: string; after_json: string; created_at: string }

type Tab = "texts" | "nav" | "layouts" | "brand";

/** 内容编辑（V3.8 第 5 节）：全站文案、导航、排布、品牌主题——全部后台可改，改动记审计。 */
export default function AdminContentPage() {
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
        title="内容编辑"
        intro="全站文字、导航、排布、品牌主题都在这里改：改完发布前台即生效，无需重新部署；未发布的改动只存在草稿里；每次改动都记审计日志。"
        source="D1 · site_texts / nav_items / page_layouts / system_settings"
      />
      <div className="mt-4">
        <Tabs<Tab>
          tabs={[
            { value: "texts", label: "全站文案" },
            { value: "nav", label: "导航编辑" },
            { value: "layouts", label: "排布编辑" },
            { value: "brand", label: "品牌主题" },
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
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [pg, page, locale, status, q]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  const catalogForPage = (data?.catalog ?? []).filter((c) => c.page === form.page);

  function startEdit(t: SiteText) {
    setEditing(t);
    setEditValue(t.value);
    setEditStatus(t.status);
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
    setOk(publish ? "文案已发布，前台即时生效。" : "文案草稿已保存（未发布，前台不受影响）。");
    setEditing(null);
    await load();
  }

  async function saveNew(publish: boolean) {
    if (!form.key.trim()) {
      setErr("请填写文案键（或从已有键中选择）。");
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
    setOk(downgraded ? "关键文案（法律/风险提示）发布须超级管理员确认，已保存为草稿。" : publish ? "文案已发布，前台即时生效。" : "文案草稿已保存。");
    setForm({ page: "home", key: "", locale: "zh-CN", value: "", status: "draft" });
    setShowForm(false);
    await load();
  }

  async function remove(t: SiteText) {
    if (!window.confirm(`确定删除文案 ${t.page}:${t.key}（${t.locale}）吗？删除后前台回退到默认文案。`)) return;
    const done = await run(() => api(`/api/admin/texts?page=${t.page}&key=${t.key}&locale=${t.locale}`, { method: "DELETE" }));
    if (!done) return;
    setOk("文案已删除。");
    await load();
  }

  async function showHistory(t: SiteText) {
    const h = await run(() => api<{ items: HistoryRow[] }>(`/api/admin/texts?history=1&page=${t.page}&key=${t.key}`));
    if (h) setHistory({ key: `${t.page}:${t.key}`, rows: h.items });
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
      setErr("该条历史没有可回滚的改前值（可能是首次创建）。");
      return;
    }
    if (!window.confirm(`回滚到该版本的值吗？将保存为草稿，需再点发布才生效。\n${(target.value ?? "").slice(0, 120)}`)) return;
    const saved = await run(() =>
      api("/api/admin/texts", {
        method: "POST",
        body: JSON.stringify({ page: target.page, key: target.key, locale: target.locale, value: target.value, status: "draft" }),
      }),
    );
    if (!saved) return;
    setOk("已回滚为草稿，请检查后发布。");
    setHistory(null);
    await load();
  }

  async function importFile(file: File) {
    const text = await file.text();
    const rows = parseCsv(text);
    const items = rows.filter((r) => r.page && r.key && r.locale).map((r) => ({ page: r.page, key: r.key, locale: r.locale, value: r.value ?? "", status: r.status === "published" ? "published" : "draft" }));
    if (items.length === 0) {
      setErr("CSV 里没有可导入的行（需要 page,key,locale,value 列）。");
      return;
    }
    const saved = await run(() => api("/api/admin/texts", { method: "POST", body: JSON.stringify({ items }) }));
    if (!saved) return;
    setOk(`已导入 ${items.length} 条文案。`);
    await load();
  }

  if (loading) {
    return (
      <div className="mt-6">
        <Section title="文案列表"><Table headers={["页面", "键", "语言", "内容", "状态", "操作"]} rows={[]} loading /></Section>
      </div>
    );
  }
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      {discardDialog}
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40"><SelectField label="页面" value={page} onChange={(v) => { setPage(v); setPg(1); }} options={[{ value: "", label: "全部页面" }, ...TEXT_PAGES.map((p) => ({ value: p, label: PAGE_LABELS[p] ?? p }))]} /></div>
        <div className="w-36"><SelectField label="语言" value={locale} onChange={(v) => { setLocale(v); setPg(1); }} options={[{ value: "", label: "全部语言" }, ...LOCALES.map((l) => ({ value: l, label: l }))]} /></div>
        <div className="w-36"><SelectField label="状态" value={status} onChange={(v) => { setStatus(v); setPg(1); }} options={[{ value: "", label: "全部" }, { value: "draft", label: "草稿" }, { value: "published", label: "已发布" }]} /></div>
        <div className="min-w-52 flex-1"><SearchInput value={q} onChange={(v) => { setQ(v); setPg(1); }} placeholder="搜索文案键或内容…" /></div>
        <Btn onClick={() => setShowForm(true)}>+ 新增文案</Btn>
        <a className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-sm font-medium text-zinc-200 hover:bg-white/[0.08]" href="/api/admin/texts?format=csv" download>导出 CSV</a>
        <Btn kind="subtle" onClick={() => fileRef.current?.click()}>导入 CSV</Btn>
        <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ""; }} />
      </div>

      {showForm ? (
        <form
          className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-2"
          onSubmit={(e) => { e.preventDefault(); void saveNew(false); }}
        >
          <SelectField label="页面" value={form.page} onChange={(v) => setForm({ ...form, page: v, key: "" })} options={TEXT_PAGES.map((p) => ({ value: p, label: PAGE_LABELS[p] ?? p }))} />
          <div>
            <Field label="文案键（从已有键选或自填）" value={form.key} onChange={(v) => setForm({ ...form, key: v })} placeholder="如 hero_title" required hint="只允许小写字母、数字、下划线" />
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
          <SelectField label="语言" value={form.locale} onChange={(v) => setForm({ ...form, locale: v })} options={LOCALES.map((l) => ({ value: l, label: l }))} />
          <SelectField label="保存为" value={form.status} onChange={(v) => setForm({ ...form, status: v })} options={[{ value: "draft", label: "草稿（不生效）" }, { value: "published", label: "直接发布" }]} />
          <div className="sm:col-span-2"><Area label="文案内容" value={form.value} onChange={(v) => setForm({ ...form, value: v })} rows={3} /></div>
          <div className="flex gap-2 sm:col-span-2">
            <Btn type="submit">保存草稿</Btn>
            <Btn kind="subtle" onClick={() => void saveNew(true)}>保存并发布</Btn>
            <Btn kind="ghost" onClick={() => guard(() => setShowForm(false))}>取消</Btn>
          </div>
        </form>
      ) : null}

      {editing ? (
        <div className="mt-6 rounded-2xl border border-[#7C5CFF]/40 bg-[#0d1428] p-5">
          <p className="text-sm font-semibold text-white">编辑文案：{editing.page}:{editing.key}（{editing.locale}）</p>
          <div className="mt-3"><Area label="文案内容" value={editValue} onChange={setEditValue} rows={3} /></div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <div className="w-44"><SelectField label="状态" value={editStatus} onChange={setEditStatus} options={[{ value: "draft", label: "草稿" }, { value: "published", label: "已发布" }]} /></div>
            <Btn onClick={() => void saveEdit(false)}>保存</Btn>
            <Btn kind="subtle" onClick={() => void saveEdit(true)}>保存并发布</Btn>
            <Btn kind="ghost" onClick={() => guard(() => setEditing(null))}>取消</Btn>
            <span className="text-xs text-zinc-500">关键文案（页脚法律/风险提示）发布须超级管理员确认，普通管理员保存为草稿。</span>
          </div>
        </div>
      ) : null}

      <Section title={`文案（共 ${data?.total ?? 0} 条）`} desc="只列出数据库里已有的文案；未设置的键前台走默认文案，不显示假内容。">
        {data && data.items.length > 0 ? (
          <Table
            headers={["页面", "键", "语言", "内容", "状态", "更新人", "操作"]}
            rows={data.items.map((t) => [
              PAGE_LABELS[t.page] ?? t.page,
              <code key="k" className="text-xs text-sky-300">{t.key}</code>,
              t.locale,
              <span key="v" className="block max-w-72 truncate" title={t.value}>{t.value || "—"}</span>,
              <StatusPill key="s" text={t.status === "published" ? "已发布" : "草稿"} />,
              t.updated_by || "—",
              <span key="op" className="flex flex-wrap gap-2">
                <Btn kind="subtle" onClick={() => guard(() => startEdit(t))}>编辑</Btn>
                <Btn kind="subtle" onClick={() => void showHistory(t)}>历史</Btn>
                <Btn kind="danger" onClick={() => void remove(t)}>删除</Btn>
              </span>,
            ])}
          />
        ) : (
          <EmptyState title="暂无文案" desc="当前筛选下没有已保存的文案。点“新增文案”按语言逐条添加，或导入 CSV。" action={<Btn onClick={() => setShowForm(true)}>+ 新增文案</Btn>} />
        )}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPg} /> : null}

      {history ? (
        <Section title={`版本历史：${history.key}`} desc="来自审计日志（改前/改后值）；回滚会保存为草稿，需再发布。">
          {history.rows.length > 0 ? (
            <Table
              headers={["时间", "操作人", "动作", "改前值", "改后值", "操作"]}
              rows={history.rows.map((h) => {
                let before = "—";
                let after = "—";
                try { before = String((JSON.parse(h.before_json) as { value?: string }).value ?? "（首次创建）"); } catch { before = h.before_json; }
                try { after = String((JSON.parse(h.after_json) as { value?: string }).value ?? "—"); } catch { after = h.after_json; }
                return [
                  h.created_at.slice(0, 19).replace("T", " "),
                  h.actor_email, h.action,
                  <span key="b" className="block max-w-56 truncate" title={before}>{before}</span>,
                  <span key="a" className="block max-w-56 truncate" title={after}>{after}</span>,
                  <Btn key="r" kind="subtle" onClick={() => void rollbackFrom(h)}>回滚到改前值</Btn>,
                ];
              })}
            />
          ) : (
            <EmptyState title="暂无历史" desc="该文案还没有审计记录。" />
          )}
          <div className="bg-[#111a30] px-4 py-3"><Btn kind="ghost" onClick={() => setHistory(null)}>关闭历史</Btn></div>
        </Section>
      ) : null}
    </div>
  );
}

/* ---------------- 导航编辑 ---------------- */

function NavTab({ run, setErr, setOk, bindTabGuard, onTabChange }: { run: <T>(fn: () => Promise<T>) => Promise<T | null>; setErr: (s: string) => void; setOk: (s: string) => void } & TabGuardProps) {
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
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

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
      setErr("导航名称至少填写简体中文或英文。");
      return;
    }
    const payload = { labels, href, devices, auth_state: authState, visible };
    const saved = await run(() =>
      editing
        ? api(`/api/admin/nav/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) })
        : api("/api/admin/nav", { method: "POST", body: JSON.stringify(payload) }),
    );
    if (!saved) return;
    setOk(editing ? "导航项已更新。" : "导航项已新增。");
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
    setOk("导航顺序已更新。");
    await load();
  }

  async function toggleVisible(n: NavItem) {
    const done = await run(() => api(`/api/admin/nav/${n.id}`, { method: "PATCH", body: JSON.stringify({ visible: n.visible !== 1 }) }));
    if (!done) return;
    setOk(`导航项「${n.labels["zh-CN"] ?? n.id}」已${n.visible === 1 ? "隐藏" : "显示"}。`);
    await load();
  }

  async function doDelete() {
    if (!confirm) return;
    const c = confirm;
    setConfirm(null);
    const done = await run(() => api(`/api/admin/nav/${c.id}`, { method: "DELETE" }));
    if (!done) return;
    setOk("导航项已删除。");
    await load();
  }

  if (loading) return <div className="mt-6"><Section title="导航项"><Table headers={["名称", "链接", "顺序", "显示", "设备", "登录状态", "操作"]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      {discardDialog}
      <div className="mt-6 flex flex-wrap gap-2">
        <Btn onClick={startCreate}>+ 新增导航项</Btn>
        <span className="self-center text-xs text-zinc-500">首页 / 趣社区 / Web3 App 为核心导航项，可改名、改链接、隐藏、排序，不可删除。</span>
      </div>

      {showForm ? (
        <form className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-2" onSubmit={save}>
          <div className="sm:col-span-2">
            <p className="mb-2 text-sm font-medium text-zinc-200">名称（九种语言，至少填简体中文或英文）</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {LOCALES.map((l) => (
                <Field key={l} label={l} value={labels[l] ?? ""} onChange={(v) => setLabels({ ...labels, [l]: v })} />
              ))}
            </div>
          </div>
          <Field label="链接" value={href} onChange={setHref} placeholder="/apps 或 https://…" required hint="站内以 / 开头，或完整 http(s) URL" />
          <SelectField label="按设备显示" value={devices} onChange={setDevices} options={[{ value: "all", label: "PC 与 H5" }, { value: "pc", label: "仅 PC" }, { value: "h5", label: "仅 H5" }]} />
          <SelectField label="按登录状态显示" value={authState} onChange={setAuthState} options={[{ value: "all", label: "全部访客" }, { value: "guest", label: "仅未登录" }, { value: "authed", label: "仅已登录" }]} />
          <div className="flex items-end pb-1"><Check label="前台显示" checked={visible} onChange={setVisible} /></div>
          <div className="flex gap-2 sm:col-span-2">
            <Btn type="submit">{editing ? "保存修改" : "新增导航项"}</Btn>
            <Btn kind="ghost" onClick={() => guard(() => { setShowForm(false); setEditing(null); })}>取消</Btn>
          </div>
        </form>
      ) : null}

      <Section title={`导航项（共 ${items.length} 项）`} desc="顺序即前台顶部导航顺序；单行导航，当前项底线高亮。">
        {items.length > 0 ? (
          <Table
            headers={["名称（中 / 英）", "链接", "顺序", "显示", "设备", "登录状态", "操作"]}
            rows={items.map((n, i) => [
              <span key="n">{n.labels["zh-CN"] ?? "—"}{n.labels.en ? ` / ${n.labels.en}` : ""}</span>,
              <code key="h" className="text-xs text-sky-300">{n.href}</code>,
              String(n.sort_order),
              <StatusPill key="v" text={n.visible === 1 ? "显示" : "隐藏"} />,
              n.devices === "all" ? "PC 与 H5" : n.devices === "pc" ? "仅 PC" : "仅 H5",
              n.auth_state === "all" ? "全部" : n.auth_state === "guest" ? "未登录" : "已登录",
              <span key="op" className="flex flex-wrap gap-2">
                <Btn kind="subtle" onClick={() => void move(n, -1)} disabled={i === 0}>↑</Btn>
                <Btn kind="subtle" onClick={() => void move(n, 1)} disabled={i === items.length - 1}>↓</Btn>
                <Btn kind="subtle" onClick={() => startEdit(n)}>编辑</Btn>
                <Btn kind="subtle" onClick={() => void toggleVisible(n)}>{n.visible === 1 ? "隐藏" : "显示"}</Btn>
                <Btn kind="danger" onClick={() => setConfirm(n)} disabled={["home", "community", "apps"].includes(n.id)}>删除</Btn>
              </span>,
            ])}
          />
        ) : (
          <EmptyState title="暂无导航项" desc="导航为空时前台无导航可显示，请新增导航项。" action={<Btn onClick={startCreate}>+ 新增导航项</Btn>} />
        )}
      </Section>

      <Section title="页脚导航">
        <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">
          页脚链接分组、版权与政策文案在「全站文案 → footer」中编辑（footer.copyright、footer.risk_notice）；页脚链接分组随导航项改动同步，前台页脚只显示已配置的链接。
        </p>
      </Section>

      <ConfirmDialog
        open={confirm !== null}
        title={confirm ? `删除导航项「${confirm.labels["zh-CN"] ?? confirm.id}」？` : ""}
        desc="删除后前台导航立即少一项，该操作记审计日志。"
        confirmLabel="确认删除"
        onConfirm={() => void doDelete()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}

/* ---------------- 排布编辑 ---------------- */

function LayoutsTab({ run, setOk, bindTabGuard, onTabChange }: { run: <T>(fn: () => Promise<T>) => Promise<T | null>; setOk: (s: string) => void } & TabGuardProps) {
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
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [page]);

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
    setOk(`草稿已保存（未发布，前台不受影响）。${saved.warning ?? ""}`);
    await load();
  }
  async function publish() {
    const saved = await run(() => api<{ removed?: string[]; warning?: string | null }>(`/api/admin/layouts/${page}`, { method: "POST", body: JSON.stringify({ action: "publish", modules: draft }) }));
    if (!saved) return;
    setOk(`排布已发布，前台即时生效。${saved.warning ?? ""}`);
    await load();
  }
  async function discard() {
    if (!window.confirm("确定丢弃未发布的草稿吗？将恢复到已发布版本。")) return;
    const done = await run(() => api(`/api/admin/layouts/${page}`, { method: "POST", body: JSON.stringify({ action: "discard" }) }));
    if (!done) return;
    setOk("草稿已丢弃。");
    await load();
  }
  async function rollback() {
    if (!window.confirm("确定回滚到上一个已发布版本吗？当前已发布排布将被替换，该操作记审计。")) return;
    const done = await run(() => api(`/api/admin/layouts/${page}`, { method: "POST", body: JSON.stringify({ action: "rollback" }) }));
    if (!done) return;
    setOk("已回滚到上一个已发布版本。");
    await load();
  }

  if (loading) return <div className="mt-6"><Section title="排布编辑"><Table headers={["模块", "顺序", "操作"]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;
  if (!data) return <div className="mt-6"><EmptyState title="暂无数据" desc="该页面没有排布记录。" /></div>;

  return (
    <div>
      {discardDialog}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Tabs<(typeof LAYOUT_PAGES)[number]>
          tabs={LAYOUT_PAGES.map((p) => ({ value: p, label: p === "home" ? "首页" : p === "apps" ? "Web3 App" : p === "community" ? "趣社区" : "浏览器" }))}
          value={page}
          onChange={(v) => guard(() => setPage(v))}
        />
        <span className="text-xs text-zinc-500">
          已发布版本更新于 {data.updated_at ? data.updated_at.slice(0, 19).replace("T", " ") : "—"} · {data.draft ? "有未发布草稿" : "无未发布草稿"}
          {dirty ? " · 有未保存的改动" : ""}
        </span>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-semibold text-white">模块顺序（可拖动排序，也可用上移/下移；隐藏不会删除配置）</h3>
          <p className="mt-0.5 text-xs text-zinc-500">顺序即前台自上而下的模块顺序；隐藏的模块不删除配置，可随时恢复显示。</p>
          {unknownIds.length > 0 ? (
            <div role="alert" className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs leading-relaxed text-amber-100">
              <p className="font-semibold text-amber-200">发现 {unknownIds.length} 个未知模块（已下线，前台不渲染）：{unknownIds.join("、")}</p>
              <p className="mt-1">点下方对应行的“一键隐藏”可立即从草稿里去掉；直接点“保存草稿 / 发布”时服务端也会自动剔除并提示，不会再报错。</p>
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
                <span className="flex h-7 w-7 shrink-0 cursor-grab items-center justify-center rounded-lg bg-white/[0.06] text-xs text-zinc-400" aria-label="拖动排序" title="拖动调整顺序">⠿</span>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#7C5CFF]/15 text-xs font-bold text-[#b7a6ff]">{i + 1}</span>
                <span className="min-w-0 flex-1 text-sm text-zinc-100">{labelOf(id)} <code className="text-xs text-zinc-500">{id}</code>
                  {unknownIds.includes(id) ? <span className="ml-2 rounded-md bg-amber-500/25 px-1.5 py-0.5 text-[11px] font-medium text-amber-200">未知模块（已下线）</span> : null}
                </span>
                <Btn kind="subtle" onClick={() => move(id, -1)} disabled={i === 0}>↑</Btn>
                <Btn kind="subtle" onClick={() => move(id, 1)} disabled={i === draft.length - 1}>↓</Btn>
                <Btn kind="danger" onClick={() => setDraft(draft.filter((x) => x !== id))}>{unknownIds.includes(id) ? "一键隐藏" : "隐藏"}</Btn>
              </li>
            ))}
            {draft.length === 0 ? <li className="text-sm text-zinc-500">全部模块已隐藏：前台该页面将只显示空状态。</li> : null}
          </ul>
          {hidden.length > 0 ? (
            <div className="mt-4">
              <p className="text-xs text-zinc-500">已隐藏模块（点恢复）：</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {hidden.map((m) => (
                  <Btn key={m.id} kind="subtle" onClick={() => setDraft([...draft, m.id])}>+ {m.label}</Btn>
                ))}
              </div>
            </div>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-2">
            <Btn onClick={() => void saveDraft()}>保存草稿</Btn>
            <Btn kind="subtle" onClick={() => void publish()}>发布</Btn>
            <Btn kind="ghost" onClick={() => void discard()}>丢弃草稿</Btn>
            <Btn kind="ghost" onClick={() => void rollback()}>回滚到上一版本</Btn>
          </div>
          <p className="mt-3 text-xs text-zinc-500">三步走：保存草稿 → 预览确认 → 发布；发布前可随时回滚到上一个已发布版本。</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-white">实时预览</h3>
            <div className="flex gap-1 rounded-lg border border-white/10 p-1">
              <button onClick={() => setPreviewMode("pc")} className={`rounded-md px-3 py-1 text-xs ${previewMode === "pc" ? "bg-[#7C5CFF] text-white" : "text-zinc-400"}`}>PC</button>
              <button onClick={() => setPreviewMode("h5")} className={`rounded-md px-3 py-1 text-xs ${previewMode === "h5" ? "bg-[#7C5CFF] text-white" : "text-zinc-400"}`}>H5</button>
            </div>
          </div>
          <div className={`mt-4 overflow-hidden rounded-xl border border-white/10 bg-[#050914] ${previewMode === "h5" ? "mx-auto max-w-[360px]" : ""}`}>
            <div className="border-b border-white/10 bg-[#0d1428] px-3 py-2 text-xs text-zinc-400">JB8.ai · {page} 页面预览（{previewMode === "pc" ? "桌面 1440" : "手机 360"}）</div>
            {draft.length > 0 ? (
              draft.map((id, i) => (
                <div key={id} className="border-b border-white/5 px-3 py-3 last:border-0">
                  <p className="text-xs text-zinc-500">模块 {i + 1}</p>
                  <p className="text-sm font-medium text-zinc-100">{labelOf(id)}</p>
                </div>
              ))
            ) : (
              <p className="px-3 py-6 text-center text-sm text-zinc-500">暂无模块（空状态）</p>
            )}
          </div>
          <p className="mt-3 text-xs text-zinc-500">预览只展示模块顺序与显示/隐藏；模块内部样式以前台实际渲染为准。</p>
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
        setLoadErr(e instanceof Error ? e.message : "加载失败");
      }
  }, []);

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
    setOk("首页轮播与奖励精选范围已保存，前台即时生效（已记审计）。");
  }

  if (loadErr) return <div className="mt-4"><ErrorState text={loadErr} onRetry={load} /></div>;
  if (!loaded) return null;

  return (
    <>
      {discardDialog}
      <Card className="mt-4 p-5">
      <h3 className="font-semibold text-white">首页轮播与奖励精选范围</h3>
      <p className="mt-0.5 text-xs text-zinc-500">默认只含 CEX / Chain DEX / Crypto Casino（43 家）；Fun Web 默认不进轮播与奖励精选。改完保存即前台生效，无需重新部署。轮播副标题为文案 home.partnersSub（{"{count}"} 模板，按实际在营轮播平台数动态填充，现为 43 家），改范围后副标题数字自动跟随；如需改副标题文案请到「全站文案 → home」编辑。</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-sm font-medium text-zinc-200">Partners 轮播包含的分类</p>
          <div className="space-y-2">
            {HOME_SCOPE_CATEGORIES.map((c) => (
              <Check key={c.id} label={c.label} checked={carousel.includes(c.id)} onChange={() => toggle(carousel, setCarousel, c.id)} />
            ))}
          </div>
          <p className="mt-2 text-xs text-zinc-500">当前轮播{carousel.length === 0 ? "不展示任何平台（轮播区隐藏）" : `包含 ${carousel.join("、")}`}。</p>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium text-zinc-200">奖励精选包含的分类</p>
          <div className="space-y-2">
            {HOME_SCOPE_CATEGORIES.map((c) => (
              <Check key={c.id} label={c.label} checked={featured.includes(c.id)} onChange={() => toggle(featured, setFeatured, c.id)} />
            ))}
          </div>
          <p className="mt-2 text-xs text-zinc-500">Fun Web 各站详情页自己的奖励不受此开关影响；无有效奖励时精选区整区隐藏。</p>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Btn onClick={() => void save()}>保存轮播与奖励范围</Btn>
        {dirty ? <span className="text-xs text-amber-300">有未保存的改动。</span> : <span className="text-xs text-zinc-500">已保存。</span>}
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
  logo_url: "/brand/logo.svg",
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
        setLoadErr(e instanceof Error ? e.message : "加载失败");
      }
  }, []);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function save() {
    if (theme.animation_speed_s < 4 || theme.animation_speed_s > 30) {
      setErr("Logo 动效速度须为 4–30 秒/圈。");
      return;
    }
    if (!/^#[0-9A-Fa-f]{6}$/.test(theme.primary_color)) {
      setErr("品牌主色须为 #RRGGBB。");
      return;
    }
    // F2 G10：品牌 Logo 地址须为 http(s) URL 或 / 开头的站内路径，非法格式禁止保存。
    for (const [label, v] of [["Logo 地址", theme.logo_url], ["深色 Logo 地址", theme.logo_dark_url], ["独立图标地址", theme.logo_icon_url], ["Favicon 地址", theme.favicon_url]] as const) {
      if (v && !isHttpUrl(v) && !v.startsWith("/")) {
        setErr(`${label}须为 http(s) URL 或以 / 开头的站内路径。`);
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
    setOk("品牌主题与语言设置已保存，全站统一生效（已记审计）。");
  }

  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;
  if (!loaded) return <div className="mt-6"><Section title="品牌主题"><Table headers={["配置", "值"]} rows={[]} loading /></Section></div>;

  return (
    <div>
      {discardDialog}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-semibold text-white">品牌与 Logo</h3>
          <p className="mt-1 text-xs leading-relaxed text-amber-300/90">暂不支持直接上传：直传需开通 R2 对象存储。请先把文件放到 public/brand/ 或外部图床，再填写 http(s) 地址或站内路径；保存时会校验地址格式。</p>
          <div className="mt-4 space-y-4">
            <Field label="Logo 地址（留空用默认 Logo）" value={theme.logo_url} onChange={(v) => setTheme({ ...theme, logo_url: v })} placeholder="/brand/logo.svg" hint="Logo 文件请放 public/brand/ 后填相对路径，或填 https 外链；动效为星轨环绕，见 components/Logo.tsx" error={theme.logo_url && !isHttpUrl(theme.logo_url) && !theme.logo_url.startsWith("/") ? "须为 http(s) URL 或以 / 开头的站内路径。" : undefined} />
            {theme.logo_url ? (
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#050914] p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={theme.logo_url} alt="Logo 预览" width={40} height={40} className="h-10 w-10 rounded-lg bg-white/5 object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                <span className="text-xs text-zinc-500">Logo 预览（加载失败时不显示图片，请检查地址）</span>
              </div>
            ) : null}
            <Field label="品牌页深色横版 Logo 地址（浅底用；留空用 /brand/logo-dark.svg）" value={theme.logo_dark_url} onChange={(v) => setTheme({ ...theme, logo_dark_url: v })} placeholder="/brand/logo-dark.svg" hint="品牌页第二张图；文件放 public/brand/ 后填相对路径，或填 https 外链" error={theme.logo_dark_url && !isHttpUrl(theme.logo_dark_url) && !theme.logo_dark_url.startsWith("/") ? "须为 http(s) URL 或以 / 开头的站内路径。" : undefined} />
            <Field label="品牌页独立图标地址（留空用 /brand/logo-icon.svg）" value={theme.logo_icon_url} onChange={(v) => setTheme({ ...theme, logo_icon_url: v })} placeholder="/brand/logo-icon.svg" hint="品牌页第三张图" error={theme.logo_icon_url && !isHttpUrl(theme.logo_icon_url) && !theme.logo_icon_url.startsWith("/") ? "须为 http(s) URL 或以 / 开头的站内路径。" : undefined} />
            <Field label="Favicon 地址（留空用 /brand/favicon.svg）" value={theme.favicon_url} onChange={(v) => setTheme({ ...theme, favicon_url: v })} placeholder="/brand/favicon.svg" hint="品牌页第四张图，同时也是浏览器标签页图标；本站无 public/favicon.ico，默认即用此值" error={theme.favicon_url && !isHttpUrl(theme.favicon_url) && !theme.favicon_url.startsWith("/") ? "须为 http(s) URL 或以 / 开头的站内路径。" : undefined} />
            {(theme.logo_dark_url || theme.logo_icon_url || theme.favicon_url) ? (
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#050914] p-3">
                {theme.logo_dark_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={theme.logo_dark_url} alt="深色 Logo 预览" width={40} height={40} className="h-10 w-10 rounded-lg bg-white object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                ) : null}
                {theme.logo_icon_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={theme.logo_icon_url} alt="图标预览" width={40} height={40} className="h-10 w-10 rounded-lg bg-white/5 object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                ) : null}
                {theme.favicon_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={theme.favicon_url} alt="Favicon 预览" width={40} height={40} className="h-10 w-10 rounded-lg bg-white/5 object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                ) : null}
                <span className="text-xs text-zinc-500">品牌资产预览（加载失败时不显示图片，请检查地址）</span>
              </div>
            ) : null}
            <Toggle label="Logo 动效" checked={theme.animation_enabled} onChange={(v) => setTheme({ ...theme, animation_enabled: v })} />
            <Field label="动效速度（秒/圈，4–30）" value={String(theme.animation_speed_s)} onChange={(v) => setTheme({ ...theme, animation_speed_s: Number(v) || 10 })} type="number" hint="默认 10 秒一圈；尊重 prefers-reduced-motion，减弱动效时静止" />
            <Field label="品牌主色" value={theme.primary_color} onChange={(v) => setTheme({ ...theme, primary_color: v })} hint="#RRGGBB；前台品牌紫默认为 #7C5CFF，冰蓝 #7CC4FF，金色点缀 #E8B64C" />
            <SelectField label="按钮样式" value={theme.button_style} onChange={(v) => setTheme({ ...theme, button_style: v })} options={[{ value: "rounded", label: "圆角按钮" }, { value: "pill", label: "胶囊按钮" }, { value: "square", label: "直角按钮" }]} />
            <Field label="圆角大小（px）" value={theme.radius} onChange={(v) => setTheme({ ...theme, radius: v })} type="number" />
            <SelectField label="字体" value={theme.font} onChange={(v) => setTheme({ ...theme, font: v })} options={[{ value: "system", label: "系统字体" }, { value: "sans", label: "无衬线" }, { value: "serif", label: "衬线" }]} />
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="font-semibold text-white">语言自适应（V3.8 第 4 节）</h3>
          <p className="mt-0.5 text-xs text-zinc-500">语言只按浏览器语言判定，不用 IP；用户手动切换后永久优先。以下四项现已生效（G2 统一）：自动适配关时根路径直接去默认语言；浏览器语言被停用时去回退语言；切换器只展示启用的语言；旧的独立键 default_locale / fallback_locale 已停用，不再读取。</p>
          <div className="mt-4 space-y-4">
            <SelectField label="默认语言（无任何依据时）" value={lang.default_locale} onChange={(v) => setLang({ ...lang, default_locale: v })} options={LOCALES.map((l) => ({ value: l, label: l }))} />
            <Toggle label="自动适配开关" checked={lang.auto_adapt} onChange={(v) => setLang({ ...lang, auto_adapt: v })} />
            <SelectField label="回退语言" value={lang.fallback_locale} onChange={(v) => setLang({ ...lang, fallback_locale: v })} options={LOCALES.map((l) => ({ value: l, label: l }))} />
            <div>
              <p className="mb-2 text-sm font-medium text-zinc-200">启用的语言（九种）</p>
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
              <p className="mt-2 text-xs text-zinc-500">趣社区只做 zh-CN 与 en，其他语言进入自动回退到 en 并提示一次。</p>
            </div>
            <p className="text-xs text-zinc-500">
              清除用户语言记忆（恢复自动判断）：用户手动切换记录在 Cookie（jb8-locale）与账号偏好里；全局清除会改动用户数据，需总协调人确认后由服务端执行，本页不提供一键清除，避免误删用户偏好。
            </p>
          </div>
        </Card>
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Btn onClick={() => void save()}>保存品牌与语言设置</Btn>
        {dirty ? <span className="text-xs text-amber-300">有未保存的改动（离开页面前会提醒）。</span> : <span className="text-xs text-zinc-500">已保存。</span>}
      </div>
    </div>
  );
}
