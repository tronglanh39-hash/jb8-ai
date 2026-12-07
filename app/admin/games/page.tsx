"use client";

/**
 * JB8 游戏管理 /admin/games（fun-removal 阶段 3，迁移 089）。
 * 三个页签：游戏（CRUD + 上下架/归档/软删除恢复）、展示配置（key/value）、
 * 接入状态（游戏 API / 虚拟积分钱包 / 结算接口，当前全部未接入，只陈述事实）。
 * 文案走本 lane 的 lib/admin-games-strings.ts（中英双语），不碰 lib/admin-i18n.ts。
 * 后台菜单入口（AdminShell）与权限矩阵 games 键由整合 lane 接线；
 * 本页直连 /admin/games 即可用，API 守卫 guard("games")（迁移 089 种子行）。
 */
import { useCallback, useEffect, useState } from "react";
import { api, Btn, Check, Err, Field, Area, isHttpUrl, Ok, Pager, SearchInput, SelectField, useErr, type PageData } from "../client";
import { Card, ConfirmDialog, EmptyState, ErrorState, PageHead, Section, SkeletonTable, StatusPill, Table, Tabs } from "../ui";
import { resolveAdminLocale } from "@/lib/admin-i18n";
import { getAdminGamesDict } from "@/lib/admin-games-strings";
import { GAME_INTEGRATION_STATUS } from "@/lib/games";

interface GameRow {
  id: string; slug: string; title: string; summary: string; description: string; rules: string;
  category_id: string; provider_id: string; status: string; featured: number; sort_order: number;
  play_url: string; logo_path: string; cover_color: string; published_at: string | null;
  deleted_at: string | null; created_at: string; updated_at: string;
}
interface CategoryRow { id: string; slug: string; name: string; active: number }
interface ProviderRow { id: string; slug: string; name: string; integration_status: string; active: number }
interface DisplayRow { key: string; value: string; updated_at: string }

const GAME_EMPTY = {
  slug: "", title: "", summary: "", description: "", rules: "", category_id: "",
  provider_id: "", play_url: "", logo_path: "", cover_color: "#7C5CFF",
  sort_order: "", featured: false,
};

type Tab = "games" | "display" | "integration";

export default function AdminGamesPage() {
  const t = getAdminGamesDict(resolveAdminLocale());
  const [tab, setTab] = useState<Tab>(() => {
    if (typeof window === "undefined") return "games";
    const v = new URLSearchParams(window.location.search).get("tab");
    return v === "display" || v === "integration" ? v : "games";
  });
  const [games, setGames] = useState<PageData<GameRow> | null>(null);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [display, setDisplay] = useState<DisplayRow[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [deleted, setDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(GAME_EMPTY);
  const [editId, setEditId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [confirm, setConfirm] = useState<
    | { kind: "delete" | "publish" | "unpublish" | "archive" | "restore"; id: string; title: string; desc: string }
    | null
  >(null);
  const [displayForm, setDisplayForm] = useState({ key: "", value: "" });
  const { err, run } = useErr();

  const loadGames = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const sp = new URLSearchParams({ page: String(page), limit: "20" });
      if (q) sp.set("q", q);
      if (status) sp.set("status", status);
      if (deleted) sp.set("deleted", "1");
      setGames(await api<PageData<GameRow>>(`/api/admin/games?${sp}`));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [page, q, status, deleted, t]);

  const loadMeta = useCallback(async () => {
    try {
      const [cats, provs] = await Promise.all([
        api<{ items: CategoryRow[] }>("/api/admin/games/categories"),
        api<{ items: ProviderRow[] }>("/api/admin/games/providers"),
      ]);
      setCategories(cats.items);
      setProviders(provs.items);
    } catch {
      // 分类/供应商加载失败不阻塞游戏列表（表单下拉为空，提交时后端再校验）。
    }
  }, []);

  const loadDisplay = useCallback(async () => {
    try {
      const data = await api<{ items: DisplayRow[] }>("/api/admin/games/display");
      setDisplay(data.items);
    } catch {
      // 展示配置加载失败不阻塞游戏列表。
    }
  }, []);

  useEffect(() => { void run(loadGames); }, [loadGames, run]);
  useEffect(() => { void run(async () => { await loadMeta(); await loadDisplay(); }); }, [loadMeta, loadDisplay, run]);

  const statusLabel = (s: string) =>
    s === "published" ? t.statusPublished : s === "archived" ? t.statusArchived : t.statusDraft;
  const categoryName = (id: string) =>
    categories.find((c) => c.id === id)?.name ?? (id ? id : t.noCategory);
  const providerName = (id: string) =>
    providers.find((p) => p.id === id)?.name ?? (id ? id : t.noProvider);

  const openNew = () => {
    setForm(GAME_EMPTY);
    setEditId(null);
    setFormErr("");
    setShowForm(true);
  };
  const openEdit = (g: GameRow) => {
    setForm({
      slug: g.slug, title: g.title, summary: g.summary, description: g.description,
      rules: g.rules, category_id: g.category_id, provider_id: g.provider_id,
      play_url: g.play_url, logo_path: g.logo_path, cover_color: g.cover_color,
      sort_order: String(g.sort_order), featured: g.featured === 1,
    });
    setEditId(g.id);
    setFormErr("");
    setShowForm(true);
  };

  const saveGame = async () => {
    setFormErr("");
    if (!/^[a-z0-9][a-z0-9-]*$/.test(form.slug)) { setFormErr(t.slugError); return; }
    if (!form.title.trim()) { setFormErr(t.titleRequired); return; }
    if (form.play_url && !isHttpUrl(form.play_url)) { setFormErr(t.urlError); return; }
    const payload = { ...form, sort_order: form.sort_order ? Number(form.sort_order) : 0 };
    const saved = await run(async () => {
      if (editId) return api(`/api/admin/games/${editId}`, { method: "PATCH", body: JSON.stringify(payload) });
      return api("/api/admin/games", { method: "POST", body: JSON.stringify(payload) });
    });
    if (!saved) return;
    setOkMsg(editId ? t.updated : t.created);
    setShowForm(false);
    setEditId(null);
    await loadGames();
  };

  const doConfirm = async () => {
    const c = confirm;
    setConfirm(null);
    if (!c) return;
    if (c.kind === "delete") {
      await run(async () => {
        await api(`/api/admin/games/${c.id}`, { method: "DELETE" });
        setOkMsg(t.deleted);
        await loadGames();
      });
      return;
    }
    if (c.kind === "restore") {
      await run(async () => {
        await api(`/api/admin/games/${c.id}`, { method: "PATCH", body: JSON.stringify({ restore: true }) });
        setOkMsg(t.updated);
        await loadGames();
      });
      return;
    }
    const next = c.kind === "publish" ? "published" : "archived";
    await run(async () => {
      await api(`/api/admin/games/${c.id}`, { method: "PATCH", body: JSON.stringify({ status: next }) });
      setOkMsg(t.updated);
      await loadGames();
    });
  };

  const saveDisplay = async () => {
    if (!displayForm.key.trim()) return;
    const saved = await run(async () => {
      return api("/api/admin/games/display", { method: "POST", body: JSON.stringify(displayForm) });
    });
    if (!saved) return;
    setOkMsg(t.displaySaved);
    setDisplayForm({ key: "", value: "" });
    await loadDisplay();
  };

  return (
    <div>
      <PageHead title={t.title} intro={t.intro} />
      <Err text={err} />
      <Ok text={okMsg} />
      <Tabs<Tab>
        tabs={[
          { value: "games", label: t.tabGames, count: games?.total },
          { value: "display", label: t.tabDisplay },
          { value: "integration", label: t.tabIntegration },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "games" ? (
        <>
          <Section
            title={t.tabGames}
            actions={<Btn onClick={openNew}>{t.addGame}</Btn>}
          >
            <div className="mb-4 flex flex-wrap gap-2">
              <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t.searchPlaceholder} />
              <SelectField
                label={t.statusFilter}
                value={status}
                onChange={(v) => { setStatus(v); setPage(1); }}
                options={[
                  { value: "", label: t.allStatuses },
                  { value: "draft", label: t.statusDraft },
                  { value: "published", label: t.statusPublished },
                  { value: "archived", label: t.statusArchived },
                ]}
              />
              <Check label={t.deleted} checked={deleted} onChange={(v) => { setDeleted(v); setPage(1); }} />
            </div>
            {loadErr ? (
              <ErrorState text={loadErr} onRetry={() => void loadGames()} />
            ) : loading || !games ? (
              <SkeletonTable />
            ) : games.items.length === 0 ? (
              <EmptyState title={t.emptyTitle} desc={t.emptyDesc} action={<Btn onClick={openNew}>{t.addGame}</Btn>} />
            ) : (
              <>
                <Table
                  headers={[t.colTitle, t.colCategory, t.colProvider, t.colStatus, t.colFeatured, t.colSort, t.colActions]}
                  rows={games.items.map((g) => [
                    <span key="t" className="font-medium text-zinc-100">{g.title}<span className="block text-xs font-normal text-zinc-500">{g.slug}</span></span>,
                    <span key="c">{categoryName(g.category_id)}</span>,
                    <span key="p">{providerName(g.provider_id)}</span>,
                    <StatusPill key="s" text={statusLabel(g.status)} tone={g.status === "published" ? "green" : g.status === "archived" ? "red" : "amber"} />,
                    <span key="f">{g.featured === 1 ? (<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true" className="inline-block align-[-1px] text-amber-300"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" /></svg>) : "—"}</span>,
                    <span key="o">{g.sort_order}</span>,
                    <span key="a" className="flex flex-wrap gap-2">
                      {g.deleted_at ? (
                        <Btn kind="subtle" onClick={() => setConfirm({ kind: "restore", id: g.id, title: g.title, desc: t.confirmRestore })}>{t.restore}</Btn>
                      ) : (
                        <>
                          <Btn kind="subtle" onClick={() => openEdit(g)}>{t.edit}</Btn>
                          {g.status === "published" ? (
                            <Btn kind="subtle" onClick={() => setConfirm({ kind: "unpublish", id: g.id, title: g.title, desc: t.confirmUnpublish })}>{t.unpublish}</Btn>
                          ) : (
                            <Btn kind="subtle" onClick={() => setConfirm({ kind: "publish", id: g.id, title: g.title, desc: t.confirmPublish })}>{t.publish}</Btn>
                          )}
                          {g.status !== "archived" ? (
                            <Btn kind="subtle" onClick={() => setConfirm({ kind: "archive", id: g.id, title: g.title, desc: t.confirmArchive })}>{t.archive}</Btn>
                          ) : null}
                          <Btn kind="danger" onClick={() => setConfirm({ kind: "delete", id: g.id, title: g.title, desc: t.confirmDelete })}>{t.delete}</Btn>
                        </>
                      )}
                    </span>,
                  ])}
                />
                <Pager page={games.page} pages={games.pages} total={games.total} onPage={setPage} />
              </>
            )}
          </Section>

          {showForm ? (
            <Card>
              <h3 className="text-base font-semibold text-zinc-100">{editId ? t.editGame : t.newGame}</h3>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label={t.fieldSlug} value={form.slug} onChange={(v) => setForm({ ...form, slug: v })} required error={formErr} />
                <Field label={t.fieldTitle} value={form.title} onChange={(v) => setForm({ ...form, title: v })} required />
                <Field label={t.fieldSummary} value={form.summary} onChange={(v) => setForm({ ...form, summary: v })} />
                <SelectField
                  label={t.fieldCategory}
                  value={form.category_id}
                  onChange={(v) => setForm({ ...form, category_id: v })}
                  options={[{ value: "", label: t.noCategory }, ...categories.filter((c) => c.active === 1).map((c) => ({ value: c.id, label: c.name }))]}
                />
                <SelectField
                  label={t.fieldProvider}
                  value={form.provider_id}
                  onChange={(v) => setForm({ ...form, provider_id: v })}
                  options={[{ value: "", label: t.noProvider }, ...providers.filter((p) => p.active === 1).map((p) => ({ value: p.id, label: p.name }))]}
                />
                <Field label={t.fieldPlayUrl} value={form.play_url} onChange={(v) => setForm({ ...form, play_url: v })} hint={t.fieldPlayUrlHint} />
                <Field label={t.fieldLogoPath} value={form.logo_path} onChange={(v) => setForm({ ...form, logo_path: v })} />
                <Field label={t.fieldCoverColor} value={form.cover_color} onChange={(v) => setForm({ ...form, cover_color: v })} />
                <Field label={t.fieldSort} value={form.sort_order} onChange={(v) => setForm({ ...form, sort_order: v })} type="number" />
                <div className="flex items-end pb-1">
                  <Check label={t.fieldFeatured} checked={form.featured} onChange={(v) => setForm({ ...form, featured: v })} />
                </div>
                <div className="sm:col-span-2">
                  <Area label={t.fieldDescription} value={form.description} onChange={(v) => setForm({ ...form, description: v })} rows={4} />
                </div>
                <div className="sm:col-span-2">
                  <Area label={t.fieldRules} value={form.rules} onChange={(v) => setForm({ ...form, rules: v })} rows={4} />
                </div>
              </div>
              <div className="mt-4 flex gap-2">
                <Btn onClick={() => void saveGame()}>{t.save}</Btn>
                <Btn kind="ghost" onClick={() => { setShowForm(false); setEditId(null); }}>{t.cancel}</Btn>
              </div>
            </Card>
          ) : null}
        </>
      ) : null}

      {tab === "display" ? (
        <Section title={t.displayTitle} desc={t.displayIntro}>
          <p className="mb-4 text-xs text-zinc-400">{t.displayKeysHint}</p>
          {display.length === 0 ? (
            <EmptyState title={t.displayTitle} desc={t.displayIntro} />
          ) : (
            <Table
              headers={[t.displayKey, t.displayValue, t.colActions]}
              rows={display.map((d) => [
                <span key="k" className="font-mono text-sm">{d.key}</span>,
                <span key="v" className="break-all text-sm">{d.value || "—"}</span>,
                <span key="a">
                  <Btn kind="subtle" onClick={() => setDisplayForm({ key: d.key, value: d.value })}>{t.edit}</Btn>
                </span>,
              ])}
            />
          )}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label={t.displayKey} value={displayForm.key} onChange={(v) => setDisplayForm({ ...displayForm, key: v })} placeholder="hero_game_slug" />
            <Field label={t.displayValue} value={displayForm.value} onChange={(v) => setDisplayForm({ ...displayForm, value: v })} />
          </div>
          <div className="mt-4">
            <Btn onClick={() => void saveDisplay()}>{t.displayAdd}</Btn>
          </div>
        </Section>
      ) : null}

      {tab === "integration" ? (
        <Section title={t.integrationTitle} desc={t.integrationIntro}>
          <Table
            headers={[t.integrationTitle, t.colStatus]}
            rows={[
              [
                <span key="n">{t.integrationProviderApi}</span>,
                <StatusPill key="s" text={t.integrationStatusValue} tone="zinc" />,
              ],
              [
                <span key="n">{t.integrationWallet}</span>,
                <StatusPill key="s" text={t.integrationStatusValue} tone="zinc" />,
              ],
              [
                <span key="n">{t.integrationSettlement}</span>,
                <StatusPill key="s" text={t.integrationStatusValue} tone="zinc" />,
              ],
            ]}
          />
          <p className="mt-3 text-xs text-zinc-500">
            providerApi: {GAME_INTEGRATION_STATUS.providerApi} · wallet: {GAME_INTEGRATION_STATUS.wallet} · settlement: {GAME_INTEGRATION_STATUS.settlement}
          </p>
        </Section>
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.title ?? ""}
        desc={confirm?.desc}
        confirmLabel={t.confirm}
        onConfirm={() => void doConfirm()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
