"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, Btn, Check, Err, Field, Area, Ok, Pager, SearchInput, SelectField, Toggle, useDirtyGuard, useErr, type PageData } from "../client";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";
import { ConfirmDialog, EmptyState, ErrorState, PageHead, Section, StatusPill, Table, Tabs } from "../ui";
import { HBarList } from "../charts";

/**
 * 趣社区管理（V3.8 第 10 节 + V3.7 第 5 节）。
 * 后台接口由 C 组建设（/api/admin/community/**、points/**、levels/**），本页调用这些接口；
 * 接口失败时显示加载失败，不编造帖子、积分或封禁数据。
 */
type CommunityTab = "posts" | "reports" | "bans" | "points" | "levels" | "users" | "categories";

export default function AdminCommunityPage() {
  const adminLocale = resolveAdminLocale();
  // 词典取自模块级常量 ADMIN_I18N，同一语言下引用恒定；useMemo 让 React Compiler
  // 认可 t 的稳定性，否则 useCallback 会报 preserve-manual-memoization（users 页同款）。
  const t = useMemo(() => getAdminDict(adminLocale).community, [adminLocale]);
  const [tab, setTab] = useState<CommunityTab>("posts");
  const { err, setErr, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  // 当前 Tab 子组件注册的切 Tab 守卫（复用内容页 bindTabGuard 模式）：子组件
  // dirty 时先弹共享确认框，确认后才执行切 Tab；未注册时直接切。
  const tabGuardRef = useRef<((next: CommunityTab) => void) | null>(null);
  const requestTab = (next: CommunityTab) => {
    const fn = tabGuardRef.current;
    if (fn) fn(next);
    else setTab(next);
  };
  const bindTabGuard = (fn: ((next: CommunityTab) => void) | null) => {
    tabGuardRef.current = fn;
  };
  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
        source={t.source}
      />
      <div className="mt-4">
        <Tabs<typeof tab>
          tabs={[
            { value: "posts", label: t.tabPosts },
            { value: "reports", label: t.tabReports },
            { value: "bans", label: t.tabBans },
            { value: "points", label: t.tabPoints },
            { value: "levels", label: t.tabLevels },
            { value: "users", label: t.tabUsers },
            { value: "categories", label: t.tabCategories },
          ]}
          value={tab}
          onChange={requestTab}
        />
      </div>
      <Err text={err} />
      <Ok text={okMsg} />
      {tab === "posts" ? <PostsTab run={run} setOk={setOkMsg} bindTabGuard={bindTabGuard} onTabChange={setTab} /> : null}
      {tab === "reports" ? <ReportsTab run={run} setOk={setOkMsg} /> : null}
      {tab === "bans" ? <BansTab run={run} setOk={setOkMsg} bindTabGuard={bindTabGuard} onTabChange={setTab} /> : null}
      {tab === "points" ? <PointsTab run={run} setOk={setOkMsg} bindTabGuard={bindTabGuard} onTabChange={setTab} /> : null}
      {tab === "levels" ? <LevelsTab run={run} setErr={setErr} setOk={setOkMsg} bindTabGuard={bindTabGuard} onTabChange={setTab} /> : null}
      {tab === "users" ? <CommunityUsersTab run={run} setOk={setOkMsg} /> : null}
      {tab === "categories" ? <CategoriesTab run={run} setOk={setOkMsg} bindTabGuard={bindTabGuard} onTabChange={setTab} /> : null}
    </div>
  );
}

type RunFn = <T>(fn: () => Promise<T>) => Promise<T | null>;

/** 调用跨组接口：失败返回 error（不再区分 404“未交付”，全部 8 条路由均已交付且导出 GET）。 */
async function crossApi<T>(path: string, init?: RequestInit): Promise<{ data: T | null; error: string }> {
  try {
    const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
    const body = (await res.json()) as { ok?: boolean; data?: T; error?: { message?: string } };
    if (!res.ok || body.ok === false) return { data: null, error: body.error?.message ?? getAdminDict(resolveAdminLocale()).community.requestFailed(res.status) };
    return { data: body.data as T, error: "" };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : getAdminDict(resolveAdminLocale()).community.requestFailedGeneric };
  }
}

interface Post { id: string; category: string; locale?: string; title: string; body?: string; authorLabel: string; status: string; official: boolean; pinnedHome: boolean; viewsCount: number; likesCount: number; commentsCount: number; favoritesCount?: number; sharesCount?: number; manualCounts?: string[]; createdAt: string }

/** 10 语言（与 lib/i18n LOCALES 一致；后台帖子语言筛选与编辑共用）。 */
const LOCALE_OPTIONS = [
  { value: "zh-CN", label: "简体中文" },
  { value: "zh-TW", label: "繁體中文" },
  { value: "en", label: "English" },
  { value: "ko", label: "한국어" },
  { value: "ja", label: "日本語" },
  { value: "ar", label: "العربية" },
  { value: "th", label: "ไทย" },
  { value: "es", label: "Español" },
  { value: "fr", label: "Français" },
  { value: "ru", label: "Русский" },
];
/**
 * 分类筛选的兜底（F 组 2026-11-26）：仅当分类接口不可用时用种子默认值；
 * 正常情况下下拉取自 /api/admin/community/categories（community_categories
 * 表），新建分类的帖子才能按新分类筛选。不要把这里当事实来源改。
 */
const FALLBACK_CATEGORIES = [
  { value: "home", label: "首页推荐" },
  { value: "daily", label: "日常生活" },
  { value: "bazaar", label: "自由集市" },
  { value: "deals", label: "羊毛分享" },
];

interface CommunitySettings {
  reviewMode: string;
  blockedWords: string[];
  /** 详情页是否显示横幅（展示规则；横幅内容本身由广告系统管理，见下方横幅卡片）。 */
  bannerShowDetail: boolean;
  googleCseId: string;
  googleCseConfigured: boolean;
}

function PostsTab({ run, setOk, bindTabGuard, onTabChange }: {
  run: RunFn;
  setOk: (s: string) => void;
  bindTabGuard: (fn: ((next: CommunityTab) => void) | null) => void;
  onTabChange: (t: CommunityTab) => void;
}) {
  const adminLocale = resolveAdminLocale();
  // 词典取自模块级常量 ADMIN_I18N，同一语言下引用恒定；useMemo 让 React Compiler
  // 认可 t 的稳定性，否则 useCallback 会报 preserve-manual-memoization（users 页同款）。
  const t = useMemo(() => getAdminDict(adminLocale).community, [adminLocale]);
  const [posts, setPosts] = useState<PageData<Post> | null>(null);
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [locale, setLocale] = useState("");
  const [officialOnly, setOfficialOnly] = useState(false);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [reviewMode, setReviewMode] = useState<string>("");
  const [settings, setSettings] = useState<CommunitySettings | null>(null);
  // 设置加载时的快照：CSE ID 输入与横幅详情开关直接改 settings，须与快照比对才算 dirty。
  const [settingsOrig, setSettingsOrig] = useState<CommunitySettings | null>(null);
  const [blockedWordsText, setBlockedWordsText] = useState("");
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [confirm, setConfirm] = useState<{ post: Post; action: string; label: string } | null>(null);
  const [countsPost, setCountsPost] = useState<Post | null>(null);
  const [editPost, setEditPost] = useState<Post | null>(null);
  const [editForm, setEditForm] = useState({ title: "", body: "", locale: "zh-CN", reason: "" });
  const [countsForm, setCountsForm] = useState({ views: "", likes: "", favorites: "", shares: "", comments: "", reason: "" });
  // F2 G3：未保存离开提醒（帖子编辑、展示数据调整、屏蔽词、CSE ID、横幅详情开关；
  // 审核模式切换为即时保存，不计入）。编辑表单预填原文，与原文比对判定是否改动。
  const dirty =
    (editPost !== null && (editForm.title !== editPost.title || editForm.body !== editPost.body || editForm.reason !== "")) ||
    (countsPost !== null && (
      countsForm.views !== String(countsPost.viewsCount ?? 0) ||
      countsForm.likes !== String(countsPost.likesCount ?? 0) ||
      countsForm.favorites !== String(countsPost.favoritesCount ?? 0) ||
      countsForm.shares !== String(countsPost.sharesCount ?? 0) ||
      countsForm.comments !== String(countsPost.commentsCount ?? 0) ||
      countsForm.reason !== ""
    )) ||
    (settings !== null && blockedWordsText !== (settings.blockedWords ?? []).join("，")) ||
    (settings !== null && settingsOrig !== null && (settings.googleCseId !== settingsOrig.googleCseId || settings.bannerShowDetail !== settingsOrig.bannerShowDetail));
  const { guard, discardDialog } = useDirtyGuard(dirty);
  // 页内切 Tab 守卫：父级 Tabs 切走时先弹确认（复用内容页 bindTabGuard 模式）。
  useEffect(() => {
    bindTabGuard((next) => guard(() => onTabChange(next)));
    return () => bindTabGuard(null);
  }, [bindTabGuard, guard, onTabChange]);
  /** 分类下拉取自 DB（F 组 2026-11-26，C 组缺口）：community_categories 表。 */
  const [cats, setCats] = useState<AdminCategory[]>([]);
  const categoryOptions = cats.length > 0
    ? [{ value: "", label: t.allCategories }, ...cats.map((c) => ({ value: c.slug, label: c.active ? c.name_zh : t.hiddenCategory(c.name_zh) }))]
    : [{ value: "", label: t.allCategories }, ...FALLBACK_CATEGORIES];
  const categoryLabel = (slug: string): string =>
    cats.find((c) => c.slug === slug)?.name_zh
      ?? FALLBACK_CATEGORIES.find((c) => c.value === slug)?.label
      ?? slug;

  function openCounts(p: Post) {
    setCountsPost(p);
    setCountsForm({
      views: String(p.viewsCount ?? 0), likes: String(p.likesCount ?? 0),
      favorites: String(p.favoritesCount ?? 0), shares: String(p.sharesCount ?? 0),
      comments: String(p.commentsCount ?? 0), reason: "",
    });
  }

  /** 展示数据手动调整：只提交改动过的字段；须填原因；手动值锁定直到改回自动。 */
  async function saveCounts() {
    if (!countsPost) return;
    if (countsForm.reason.trim().length < 2) { window.alert(t.countsReasonAlert); return; }
    const current = {
      views: countsPost.viewsCount ?? 0, likes: countsPost.likesCount ?? 0,
      favorites: countsPost.favoritesCount ?? 0, shares: countsPost.sharesCount ?? 0,
      comments: countsPost.commentsCount ?? 0,
    };
    const changed = (Object.keys(current) as Array<keyof typeof current>).filter((f) => {
      const v = Number(countsForm[f]);
      return countsForm[f] !== "" && Number.isInteger(v) && v >= 0 && v !== current[f];
    });
    if (changed.length === 0) { setCountsPost(null); return; }
    for (const f of changed) {
      const done = await run(() => api("/api/admin/display-overrides", {
        method: "POST",
        body: JSON.stringify({ entity_type: "community_post", entity_id: countsPost.id, field: f, value: Number(countsForm[f]), reason: countsForm.reason.trim() }),
      }));
      if (!done) return;
    }
    setOk(t.countsUpdated(countsPost.title.slice(0, 20), changed.map((f) => t.countsFieldLabels[f] ?? f)));
    setCountsPost(null);
    await load();
  }

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (status) sp.set("status", status);
    if (category) sp.set("category", category);
    if (locale) sp.set("locale", locale);
    if (officialOnly) sp.set("official", "1");
    if (q) sp.set("q", q);
    const [p, s, c] = await Promise.all([
      crossApi<PageData<Post>>(`/api/admin/community/posts?${sp}`),
      crossApi<CommunitySettings>("/api/admin/community/settings"),
      crossApi<{ items: AdminCategory[] }>("/api/admin/community/categories"),
    ]);
    if (p.error) setLoadErr(p.error);
    else if (p.data) setPosts(p.data);
    if (c.data) setCats(c.data.items);
    if (s.data) {
      setReviewMode(s.data.reviewMode);
      setSettings(s.data);
      setSettingsOrig(s.data);
      setBlockedWordsText((s.data.blockedWords ?? []).join("，"));
    }
    setLoading(false);
  }, [page, status, category, locale, officialOnly, q]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function moderate(post: Post, action: string) {
    // 驳回、隐藏与删除须填原因（接口强制）；删除走软删除 + 审计 + 通知作者。
    const reason = action === "reject" || action === "hide" || action === "delete"
      ? window.prompt(t.moderateReasonPrompt(action === "reject" ? t.moderateActionLabels.reject : action === "hide" ? t.moderateActionLabels.hide : t.moderateActionLabels.delete))
      : undefined;
    if ((action === "reject" || action === "hide" || action === "delete") && !reason) return;
    const done = await run(() => api(`/api/admin/community/posts/${post.id}/moderate`, { method: "POST", body: JSON.stringify({ action, reason }) }));
    if (!done) return;
    const label = action === "approve" ? t.moderateActionLabels.approve : action === "reject" ? t.moderateActionLabels.reject : action === "hide" ? t.moderateActionLabels.hide : action === "restore" ? t.moderateActionLabels.restore : action === "delete" ? t.moderateDeleteLabel : action;
    setOk(t.postModerated(post.title.slice(0, 20), label));
    await load();
  }

  function openEdit(p: Post) {
    setEditPost(p);
    setEditForm({ title: p.title, body: p.body ?? "", locale: p.locale ?? "zh-CN", reason: "" });
  }

  /** 后台编辑帖子标题/正文/语言（F 组 2026-11-26）：原因必填，记审计并通知作者。 */
  async function saveEdit() {
    if (!editPost) return;
    if (editForm.title.trim().length < 2 || editForm.title.trim().length > 120) { window.alert(t.editTitleAlert); return; }
    if (editForm.body.trim().length < 1 || editForm.body.trim().length > 10000) { window.alert(t.editBodyAlert); return; }
    if (editForm.reason.trim().length < 2) { window.alert(t.editReasonAlert); return; }
    const done = await run(() => api(`/api/admin/community/posts/${editPost.id}`, {
      method: "PATCH",
      body: JSON.stringify({ title: editForm.title.trim(), body: editForm.body.trim(), locale: editForm.locale, reason: editForm.reason.trim() }),
    }));
    if (!done) return;
    setOk(t.postEdited(editPost.title.slice(0, 20)));
    setEditPost(null);
    await load();
  }

  async function switchMode(mode: string) {
    if (!window.confirm(t.switchModeConfirm(mode === "pre" ? t.reviewModePre : t.reviewModePost))) return;
    const done = await run(() => api("/api/admin/community/settings", { method: "POST", body: JSON.stringify({ review_mode: mode }) }));
    if (!done) return;
    setReviewMode(mode);
    setOk(t.reviewModeSwitched(mode === "pre" ? t.reviewModePre : t.reviewModePost));
  }

  async function saveSettings(patch: Record<string, unknown>) {
    const done = await run(() => api("/api/admin/community/settings", { method: "POST", body: JSON.stringify(patch) }));
    if (!done) return;
    setOk(t.settingsSaved);
    await load();
  }

  async function saveBlockedWords() {
    const words = blockedWordsText.split(/[,，、\n]/).map((w) => w.trim()).filter(Boolean);
    await saveSettings({ blocked_words: words });
  }

  if (loading) return <div className="mt-6"><Section title={t.postsListTitle}><Table headers={[t.colTitle, t.colCategory, t.colLanguage, t.colAuthor, t.colStatus, t.colCounts, t.colActions]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-[#0d1428] p-4">
        <span className="text-sm font-medium text-zinc-200">{t.reviewModeLabel}</span>
        <StatusPill text={reviewMode === "pre" ? t.reviewModePre : reviewMode === "post" ? t.reviewModePost : t.reviewModeUnset} />
        <span className="text-xs text-zinc-500">{t.reviewModeNote}</span>
        <span className="ml-auto flex gap-2">
          <Btn kind={reviewMode === "post" ? "primary" : "subtle"} onClick={() => void switchMode("post")}>{t.reviewModePost}</Btn>
          <Btn kind={reviewMode === "pre" ? "primary" : "subtle"} onClick={() => void switchMode("pre")}>{t.reviewModePre}</Btn>
        </span>
      </div>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40"><SelectField label={t.colStatus} value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: "", label: t.all }, { value: "pending", label: t.postStatusLabels.pending }, { value: "published", label: t.postStatusLabels.published }, { value: "rejected", label: t.postStatusLabels.rejected }, { value: "hidden", label: t.postStatusLabels.hidden }]} /></div>
        <div className="w-40"><SelectField label={t.colCategory} value={category} onChange={(v) => { setCategory(v); setPage(1); }} options={categoryOptions} /></div>
        <div className="w-36"><SelectField label={t.colLanguage} value={locale} onChange={(v) => { setLocale(v); setPage(1); }} options={[{ value: "", label: t.allLanguages }, ...LOCALE_OPTIONS]} /></div>
        <div className="flex items-end pb-1"><Check label={t.officialOnlyLabel} checked={officialOnly} onChange={(v) => { setOfficialOnly(v); setPage(1); }} /></div>
        <div className="min-w-52 flex-1"><SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t.searchPostsPlaceholder} /></div>
      </div>
      <Section title={t.postsTitle(posts?.total ?? 0)} desc={t.postsDesc}>
        {posts && posts.items.length > 0 ? (
          <Table
            headers={[t.colTitle, t.colCategory, t.colLanguage, t.colAuthor, t.colStatus, t.colCounts, t.colTime, t.colActions]}
            rows={posts.items.map((p) => [
              <span key="t">{p.official ? <StatusPill text={t.official} tone="gold" /> : null} {p.pinnedHome ? <StatusPill text={t.pinnedHome} tone="gold" /> : null} <span className="block max-w-72 truncate">{p.title}</span></span>,
              categoryLabel(p.category),
              LOCALE_OPTIONS.find((l) => l.value === (p.locale ?? "zh-CN"))?.label ?? (p.locale ?? "zh-CN"),
              p.authorLabel || "—",
              <StatusPill key="s" text={t.postStatusLabels[p.status] ?? p.status} />,
              <span key="c">{p.viewsCount} / {p.likesCount} / {p.commentsCount}{p.manualCounts && p.manualCounts.length > 0 ? <StatusPill text={t.manual} tone="gold" /> : null}<span className="block text-xs text-zinc-500">{t.favoritesShares(p.favoritesCount ?? 0, p.sharesCount ?? 0)}</span></span>,
              p.createdAt.slice(0, 19).replace("T", " "),
              <span key="op" className="flex flex-wrap gap-2">
                {p.status === "pending" ? <><Btn kind="subtle" onClick={() => void moderate(p, "approve")}>{t.moderateActionLabels.approve}</Btn><Btn kind="danger" onClick={() => void moderate(p, "reject")}>{t.moderateActionLabels.reject}</Btn></> : null}
                {p.status === "published" ? <Btn kind="subtle" onClick={() => void moderate(p, "hide")}>{t.moderateActionLabels.hide}</Btn> : null}
                {p.status === "hidden" || p.status === "rejected" ? <Btn kind="subtle" onClick={() => void moderate(p, "restore")}>{t.moderateActionLabels.restore}</Btn> : null}
                <Btn kind="subtle" onClick={() => setConfirm({ post: p, action: p.pinnedHome ? "unpin_home" : "pin_home", label: p.pinnedHome ? t.unpinHome : t.pinHome })}>{p.pinnedHome ? t.unpinHome : t.pinHome}</Btn>
                <Btn kind="subtle" onClick={() => setConfirm({ post: p, action: p.official ? "unset_official" : "set_official", label: p.official ? t.unsetOfficial : t.setOfficial })}>{p.official ? t.unsetOfficial : t.setOfficial}</Btn>
                <Btn kind="subtle" onClick={() => openEdit(p)}>{t.edit}</Btn>
                <Btn kind="subtle" onClick={() => openCounts(p)}>{t.data}</Btn>
                <Btn kind="danger" onClick={() => void moderate(p, "delete")}>{t.del}</Btn>
              </span>,
            ])}
          />
        ) : (
          <EmptyState title={t.postsEmptyTitle} desc={t.postsEmptyDesc} />
        )}
      </Section>
      {posts ? <Pager page={posts.page} pages={posts.pages} total={posts.total} onPage={setPage} /> : null}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-[#0d1428] p-5">
          <h3 className="font-semibold text-white">{t.blockedWordsTitle}</h3>
          <div className="mt-3">
            <Area label={t.blockedWordsLabel} value={blockedWordsText} onChange={setBlockedWordsText} rows={3} placeholder={t.blockedWordsPlaceholder} />
          </div>
          <div className="mt-3"><Btn onClick={() => void saveBlockedWords()}>{t.saveBlockedWords}</Btn></div>
          <p className="mt-3 text-xs text-zinc-500">{t.blockedWordsNote}</p>
          <h3 className="mt-6 font-semibold text-white">{t.cseTitle}</h3>
          <p className="mt-2 text-sm text-zinc-400">
            {t.cseIdLabel}{settings?.googleCseId ? <code className="text-sky-300">{settings.googleCseId}</code> : "—"} ·
            <StatusPill text={settings?.googleCseConfigured ? t.configured : t.notConfigured} />
          </p>
          <p className="mt-1 text-xs text-zinc-500">{t.cseNote}</p>
          <div className="mt-3 flex gap-2">
            <input
              value={settings?.googleCseId ?? ""}
              onChange={(e) => setSettings((s) => (s ? { ...s, googleCseId: e.target.value } : s))}
              placeholder="Google CSE ID"
              className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#050914] px-3 py-2 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-[#7C5CFF]"
            />
            <Btn kind="subtle" onClick={() => void saveSettings({ google_cse_id: settings?.googleCseId ?? "" })}>{t.saveCseId}</Btn>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#0d1428] p-5">
          <h3 className="font-semibold text-white">{t.bannerTitle}</h3>
          {settings ? (
            <div className="mt-3 space-y-3">
              <p className="text-sm leading-relaxed text-zinc-300">
                {t.bannerDesc}
              </p>
              <div className="flex flex-wrap gap-2">
                <Link className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-sm font-medium text-zinc-200 hover:bg-white/[0.08]" href="/admin/ads?tab=campaigns">{t.bannerGoCampaigns}</Link>
                <Link className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-sm font-medium text-zinc-200 hover:bg-white/[0.08]" href="/admin/ads?tab=creatives">{t.bannerGoCreatives}</Link>
              </div>
              <Check label={t.bannerShowDetailLabel} checked={settings.bannerShowDetail} onChange={(v) => setSettings({ ...settings, bannerShowDetail: v })} />
              <Btn onClick={() => void saveSettings({ banner_show_detail: settings.bannerShowDetail })}>{t.saveBannerSettings}</Btn>
              <p className="text-xs text-zinc-500">{t.bannerLegacyNote}</p>
            </div>
          ) : <EmptyState title={t.bannerEmptyTitle} desc={t.bannerEmptyDesc} />}
        </div>
      </div>

      {editPost ? (
        <div className="mt-6 rounded-2xl border border-white/10 bg-[#0d1428] p-5">
          <h3 className="font-semibold text-white">{t.editPostTitle(editPost.title.slice(0, 24))}</h3>
          <p className="mt-2 text-sm text-zinc-400">{t.editPostDesc}</p>
          <div className="mt-4 grid gap-3">
            <Field label={t.editTitleLabel} value={editForm.title} onChange={(v) => setEditForm({ ...editForm, title: v })} />
            <Area label={t.editBodyLabel} value={editForm.body} onChange={(v) => setEditForm({ ...editForm, body: v })} rows={6} />
            <div className="flex flex-wrap gap-3">
              <div className="w-48"><SelectField label={t.colLanguage} value={editForm.locale} onChange={(v) => setEditForm({ ...editForm, locale: v })} options={LOCALE_OPTIONS} /></div>
              <div className="min-w-64 flex-1"><Field label={t.editReasonLabel} value={editForm.reason} onChange={(v) => setEditForm({ ...editForm, reason: v })} placeholder={t.editReasonPlaceholder} /></div>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <Btn onClick={() => void saveEdit()}>{t.saveEdit}</Btn>
            <Btn kind="ghost" onClick={() => guard(() => setEditPost(null))}>{t.cancel}</Btn>
          </div>
        </div>
      ) : null}

      {countsPost ? (
        <div className="mt-6 rounded-2xl border border-white/10 bg-[#0d1428] p-5">
          <h3 className="font-semibold text-white">{t.countsTitle(countsPost.title.slice(0, 24))}</h3>
          <p className="mt-2 text-sm text-zinc-400">{t.countsDesc}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-5">
            <Field label={t.countsViewsLabel} value={countsForm.views} onChange={(v) => setCountsForm({ ...countsForm, views: v })} type="number" />
            <Field label={t.countsLikesLabel} value={countsForm.likes} onChange={(v) => setCountsForm({ ...countsForm, likes: v })} type="number" />
            <Field label={t.countsFavoritesLabel} value={countsForm.favorites} onChange={(v) => setCountsForm({ ...countsForm, favorites: v })} type="number" />
            <Field label={t.countsSharesLabel} value={countsForm.shares} onChange={(v) => setCountsForm({ ...countsForm, shares: v })} type="number" />
            <Field label={t.countsCommentsLabel} value={countsForm.comments} onChange={(v) => setCountsForm({ ...countsForm, comments: v })} type="number" />
          </div>
          <div className="mt-3 max-w-xl"><Field label={t.countsReasonLabel} value={countsForm.reason} onChange={(v) => setCountsForm({ ...countsForm, reason: v })} placeholder={t.countsReasonPlaceholder} /></div>
          <div className="mt-3 flex gap-2">
            <Btn onClick={() => void saveCounts()}>{t.saveCounts}</Btn>
            <Btn kind="ghost" onClick={() => guard(() => setCountsPost(null))}>{t.cancel}</Btn>
          </div>
        </div>
      ) : null}

      {discardDialog}
      <ConfirmDialog
        open={confirm !== null}
        title={confirm ? `${confirm.label}「${confirm.post.title.slice(0, 24)}」？` : ""}
        desc={confirm && (confirm.action === "set_official" || confirm.action === "unset_official") ? t.officialDesc : t.pinDesc}
        confirmLabel={t.confirm}
        onConfirm={() => { const c = confirm; setConfirm(null); if (c) void moderate(c.post, c.action); }}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}

interface Report { id: string; target_type: string; target_id: string; reason: string; reporter_label: string; status: string; created_at: string }

function ReportsTab({ run, setOk }: { run: RunFn; setOk: (s: string) => void }) {
  const adminLocale = resolveAdminLocale();
  // 词典取自模块级常量 ADMIN_I18N，同一语言下引用恒定；useMemo 让 React Compiler
  // 认可 t 的稳定性，否则 useCallback 会报 preserve-manual-memoization（users 页同款）。
  const t = useMemo(() => getAdminDict(adminLocale).community, [adminLocale]);
  const [data, setData] = useState<PageData<Report> | null>(null);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (status) sp.set("status", status);
    const r = await crossApi<PageData<Report>>(`/api/admin/community/reports?${sp}`);
    if (r.error) setLoadErr(r.error);
    else if (r.data) setData(r.data);
    setLoading(false);
  }, [page, status]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function resolve(rep: Report, action: "upheld" | "dismissed") {
    if (action === "upheld") {
      if (!window.confirm(t.reportUpheldConfirm)) return;
    } else if (!window.confirm(t.reportDismissConfirm)) return;
    const hideTarget = action === "upheld" ? window.confirm(t.reportHideConfirm) : false;
    const done = await run(() => api(`/api/admin/community/reports/${rep.id}/resolve`, { method: "POST", body: JSON.stringify({ action, hide_target: hideTarget }) }));
    if (!done) return;
    setOk(t.reportResolvedOk(action === "upheld"));
    await load();
  }

  if (loading) return <div className="mt-6"><Section title={t.reportsListTitle}><Table headers={[t.colTarget, t.colReason, t.colReporter, t.colStatus, t.colActions]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40"><SelectField label={t.colStatus} value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: "", label: t.all }, { value: "open", label: t.reportStatusLabels.open }, { value: "resolved", label: t.reportStatusLabels.resolved }, { value: "dismissed", label: t.reportStatusLabels.dismissed }]} /></div>
      </div>
      <Section title={t.reportsTitle(data?.total ?? 0)} desc={t.reportsDesc}>
        {data && data.items.length > 0 ? (
          <Table
            headers={[t.colTarget, t.colReason, t.colReporter, t.colStatus, t.colTime, t.colActions]}
            rows={data.items.map((r) => [
              `${t.reportTargetLabels[r.target_type] ?? r.target_type} / ${r.target_id}`,
              <span key="r" className="block max-w-72 truncate" title={r.reason}>{r.reason}</span>,
              r.reporter_label || "—",
              <StatusPill key="s" text={t.reportStatusLabels[r.status] ?? r.status} />,
              r.created_at.slice(0, 19).replace("T", " "),
              <span key="op" className="flex gap-2">
                {r.status === "open" ? <><Btn kind="subtle" onClick={() => void resolve(r, "upheld")}>{t.reportUpheldBtn}</Btn><Btn kind="ghost" onClick={() => void resolve(r, "dismissed")}>{t.reportDismissBtn}</Btn></> : <span className="text-xs text-zinc-500">{t.reportHandled}</span>}
              </span>,
            ])}
          />
        ) : (
          <EmptyState title={t.reportsEmptyTitle} desc={t.reportsEmptyDesc} />
        )}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} /> : null}
    </div>
  );
}

interface BanRow { id: string; user_id?: string; ip_hash?: string; reason: string; expires_at: string | null; scope?: string; created_by: string; created_at: string; revoked_at: string | null }

function BansTab({ run, setOk, bindTabGuard, onTabChange }: { run: RunFn; setOk: (s: string) => void; bindTabGuard: (fn: ((next: CommunityTab) => void) | null) => void; onTabChange: (t: CommunityTab) => void }) {
  const adminLocale = resolveAdminLocale();
  // 词典取自模块级常量 ADMIN_I18N，同一语言下引用恒定；useMemo 让 React Compiler
  // 认可 t 的稳定性，否则 useCallback 会报 preserve-manual-memoization（users 页同款）。
  const t = useMemo(() => getAdminDict(adminLocale).community, [adminLocale]);
  const [userBans, setUserBans] = useState<BanRow[]>([]);
  const [ipBans, setIpBans] = useState<BanRow[]>([]);
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ type: "user", target: "", reason: "", days: "7", scope: "write" });
  // F2 G3：封禁表单填了对象/原因未提交时离开提醒。
  const { guard, discardDialog } = useDirtyGuard(Boolean(form.target || form.reason));
  // 页内切 Tab 守卫：父级 Tabs 切走时先弹确认（复用内容页 bindTabGuard 模式）。
  useEffect(() => {
    bindTabGuard((next) => guard(() => onTabChange(next)));
    return () => bindTabGuard(null);
  }, [bindTabGuard, guard, onTabChange]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    const [u, i] = await Promise.all([
      crossApi<PageData<BanRow>>("/api/admin/community/bans?kind=user&limit=100"),
      crossApi<PageData<BanRow>>("/api/admin/community/bans?kind=ip&limit=100"),
    ]);
    if (u.error || i.error) setLoadErr(u.error || i.error);
    else {
      setUserBans(u.data?.items ?? []);
      setIpBans(i.data?.items ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function ban(e: React.FormEvent) {
    e.preventDefault();
    if (form.reason.trim().length < 2) return;
    if (!window.confirm(t.banConfirm(form.type === "user" ? "user" : "ip", form.target.trim(), form.reason.trim()))) return;
    const expiresAt = form.days === "0" ? null : new Date(Date.now() + Number(form.days) * 86400000).toISOString();
    const payload = form.type === "user"
      ? { kind: "user", user_id: form.target.trim(), reason: form.reason.trim(), expires_at: expiresAt }
      : { kind: "ip", ip: form.target.trim(), reason: form.reason.trim(), expires_at: expiresAt, scope: form.scope };
    const done = await run(() => api("/api/admin/community/bans", { method: "POST", body: JSON.stringify(payload) }));
    if (!done) return;
    setOk(form.type === "user" ? t.banUserOk : t.banIpOk);
    setForm({ type: "user", target: "", reason: "", days: "7", scope: "write" });
    await load();
  }

  async function unban(b: BanRow, type: "user" | "ip") {
    if (!window.confirm(t.unbanConfirm)) return;
    const done = await run(() => api(`/api/admin/community/bans/${b.id}/revoke`, { method: "POST", body: JSON.stringify({ kind: type }) }));
    if (!done) return;
    setOk(t.banUnbannedOk);
    await load();
  }

  if (loading) return <div className="mt-6"><Section title={t.tabBans}><Table headers={[t.colTarget, t.colReason, t.colExpires, t.colStatus, t.colActions]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  const banTable = (rows: BanRow[], type: "user" | "ip", label: string) => (
    <Section title={t.banSectionTitle(label, rows.length)}>
      {rows.length > 0 ? (
        <Table
          headers={[t.colTarget, t.colReason, t.colExpires, t.colStatus, t.colOperator, t.colActions]}
          rows={rows.map((b) => [
            type === "user" ? (b.user_id ?? "—") : t.ipHashLabel(String(b.ip_hash ?? "").slice(0, 12)),
            <span key="r" className="block max-w-64 truncate" title={b.reason}>{b.reason}</span>,
            b.expires_at ? b.expires_at.slice(0, 19).replace("T", " ") : t.permanent,
            <StatusPill key="s" text={b.revoked_at ? t.banRevoked : t.banActive} />,
            b.created_by || "—",
            b.revoked_at ? <span key="d" className="text-xs text-zinc-500">{t.banRevoked}</span> : <Btn key="u" kind="subtle" onClick={() => void unban(b, type)}>{t.unban}</Btn>,
          ])}
        />
      ) : (
        <EmptyState title={t.bansEmptyTitle} desc={type === "user" ? t.userBansEmptyDesc : t.ipBansEmptyDesc} />
      )}
    </Section>
  );

  return (
    <div>
      {discardDialog}
      <form className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-2" onSubmit={ban}>
        <SelectField label={t.banTypeLabel} value={form.type} onChange={(v) => setForm({ ...form, type: v })} options={[{ value: "user", label: t.banTypeUser }, { value: "ip", label: t.banTypeIp }]} />
        <Field label={form.type === "user" ? t.banUserIdLabel : t.banIpLabel} value={form.target} onChange={(v) => setForm({ ...form, target: v })} required placeholder={form.type === "user" ? t.banUserIdPlaceholder : t.banIpPlaceholder} />
        <Field label={t.banReasonLabel} value={form.reason} onChange={(v) => setForm({ ...form, reason: v })} required placeholder={t.banReasonPlaceholder} />
        <SelectField label={t.banDaysLabel} value={form.days} onChange={(v) => setForm({ ...form, days: v })} options={[{ value: "1", label: t.banDay1 }, { value: "7", label: t.banDay7 }, { value: "30", label: t.banDay30 }, { value: "0", label: t.permanent }]} />
        {form.type === "ip" ? (
          <SelectField label={t.banScopeLabel} value={form.scope} onChange={(v) => setForm({ ...form, scope: v })} options={[{ value: "write", label: t.banScopeWrite }, { value: "all", label: t.banScopeAll }]} />
        ) : null}
        <div className="flex items-end"><Btn type="submit">{t.banSubmit}</Btn></div>
      </form>
      <p className="mt-3 text-xs text-zinc-500">{t.banNote}</p>
      {banTable(userBans, "user", t.userBans)}
      {banTable(ipBans, "ip", t.ipBans)}
    </div>
  );
}

interface PointsConfig {
  checkinPoints: number; streakBonusPerDay: number; streakBonusCap: number;
  postPoints: number; commentPoints: number; likedPoints: number; favoritedPoints: number;
  recommendedPoints: number; reportPenalty: number; violationPenalty: number; dailyCap: number;
  postIntervalSeconds: number; commentIntervalSeconds: number;
  allowMakeupCheckin: boolean; makeupCheckinCost: number; makeupCheckinMax: number;
}
interface PointsStats { issuedTotal: number; deductedTotal: number; checkinToday: number; streakDistribution: Array<{ streak: number; n: number }> }
interface PointsEntry { id?: string; user_id: string; change_amount: number; reason: string; ref_type?: string; created_at: string }

function PointsTab({ run, setOk, bindTabGuard, onTabChange }: { run: RunFn; setOk: (s: string) => void; bindTabGuard: (fn: ((next: CommunityTab) => void) | null) => void; onTabChange: (t: CommunityTab) => void }) {
  const adminLocale = resolveAdminLocale();
  // 词典取自模块级常量 ADMIN_I18N，同一语言下引用恒定；useMemo 让 React Compiler
  // 认可 t 的稳定性，否则 useCallback 会报 preserve-manual-memoization（users 页同款）。
  const t = useMemo(() => getAdminDict(adminLocale).community, [adminLocale]);
  const [config, setConfig] = useState<PointsConfig | null>(null);
  const [stats, setStats] = useState<PointsStats | null>(null);
  const [ledger, setLedger] = useState<PageData<PointsEntry> | null>(null);
  const [ledgerUser, setLedgerUser] = useState("");
  const [ledgerPage, setLedgerPage] = useState(1);
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ user_id: "", delta: "", reason: "" });
  const [savedConfig, setSavedConfig] = useState("");
  // F2 G3：积分规则未保存、手动加扣分表单未提交时离开提醒。
  const { guard, discardDialog } = useDirtyGuard(
    (config !== null && savedConfig !== "" && JSON.stringify(config) !== savedConfig) ||
    Boolean(form.user_id || form.delta || form.reason),
  );
  // 页内切 Tab 守卫：父级 Tabs 切走时先弹确认（复用内容页 bindTabGuard 模式）。
  useEffect(() => {
    bindTabGuard((next) => guard(() => onTabChange(next)));
    return () => bindTabGuard(null);
  }, [bindTabGuard, guard, onTabChange]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    const [r, l] = await Promise.all([
      crossApi<{ config: PointsConfig; stats: PointsStats }>("/api/admin/community/points"),
      crossApi<PageData<PointsEntry>>(`/api/admin/community/points/ledger?page=${ledgerPage}&limit=20${ledgerUser ? `&user_id=${encodeURIComponent(ledgerUser)}` : ""}`),
    ]);
    if (r.error || l.error) setLoadErr(r.error || l.error);
    else {
      if (r.data) {
        setConfig(r.data.config);
        setStats(r.data.stats);
        setSavedConfig(JSON.stringify(r.data.config));
      }
      if (l.data) setLedger(l.data);
    }
    setLoading(false);
  }, [ledgerPage, ledgerUser]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function saveRules(e: React.FormEvent) {
    e.preventDefault();
    if (!config) return;
    const payload = {
      checkin_points: config.checkinPoints,
      streak_bonus_per_day: config.streakBonusPerDay,
      streak_bonus_cap: config.streakBonusCap,
      post_points: config.postPoints,
      comment_points: config.commentPoints,
      liked_points: config.likedPoints,
      favorited_points: config.favoritedPoints,
      recommended_points: config.recommendedPoints,
      report_penalty: config.reportPenalty,
      violation_penalty: config.violationPenalty,
      daily_cap: config.dailyCap,
      post_interval_seconds: config.postIntervalSeconds,
      comment_interval_seconds: config.commentIntervalSeconds,
      allow_makeup_checkin: config.allowMakeupCheckin,
      makeup_checkin_cost: config.makeupCheckinCost,
      makeup_checkin_max: config.makeupCheckinMax,
    };
    const done = await run(() => api("/api/admin/community/points", { method: "POST", body: JSON.stringify(payload) }));
    if (!done) return;
    setSavedConfig(JSON.stringify(config));
    setOk(t.pointsRulesSaved);
  }

  async function adjust(e: React.FormEvent) {
    e.preventDefault();
    const change = Number(form.delta);
    if (!form.user_id.trim() || !Number.isFinite(change) || change === 0 || form.reason.trim().length < 2) return;
    const done = await run(() => api("/api/admin/community/points/adjust", { method: "POST", body: JSON.stringify({ user_id: form.user_id.trim(), change, reason: form.reason.trim() }) }));
    if (!done) return;
    setOk(t.pointsAdjusted(change));
    setForm({ user_id: "", delta: "", reason: "" });
    await load();
  }

  if (loading) return <div className="mt-6"><Section title={t.pointsRulesTitle}><Table headers={[t.pointsBehaviorLabel, t.pointsValueLabel]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  const numField = (key: keyof PointsConfig, label: string) => (
    <Field key={key} label={label} value={String((config?.[key] as number | undefined) ?? "")} onChange={(v) => setConfig((c) => (c ? { ...c, [key]: Number(v) || 0 } : c))} type="number" />
  );
  return (
    <div>
      {discardDialog}
      {stats ? (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: t.pointsIssuedTotal, value: String(stats.issuedTotal) },
              { label: t.pointsDeductedTotal, value: String(stats.deductedTotal) },
              { label: t.pointsCheckinToday, value: String(stats.checkinToday) },
              { label: t.pointsStreakDist, value: stats.streakDistribution.length > 0 ? t.streakSummary(stats.streakDistribution.length, stats.streakDistribution.reduce((s, x) => s + x.n, 0)) : t.pointsNoData },
            ].map((c) => (
              <div key={c.label} className="rounded-2xl border border-white/10 bg-[#0d1428] p-4">
                <p className="text-sm text-zinc-400">{c.label}</p>
                <p className="mt-1 text-xl font-bold text-white">{c.value}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-[#0d1428] p-5">
              <h3 className="font-semibold text-white">{t.pointsStreakDist}</h3>
              <p className="mt-0.5 text-xs text-zinc-500">{t.pointsStreakChartDesc}</p>
              <div className="mt-4">
                <HBarList
                  rows={[...stats.streakDistribution]
                    .sort((a, b) => a.streak - b.streak)
                    .map((s) => ({ label: t.daysLabel(s.streak), value: s.n }))}
                />
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#0d1428] p-5">
              <h3 className="font-semibold text-white">{t.pointsCompareTitle}</h3>
              <p className="mt-0.5 text-xs text-zinc-500">{t.pointsCompareDesc}</p>
              <div className="mt-4">
                <HBarList
                  rows={[
                    { label: t.pointsIssuedLabel, value: Math.max(0, stats.issuedTotal) },
                    { label: t.pointsDeductedLabel, value: Math.abs(stats.deductedTotal) },
                  ]}
                />
              </div>
            </div>
          </div>
        </>
      ) : null}
      <form className="mt-6 rounded-2xl border border-white/10 bg-[#0d1428] p-5" onSubmit={saveRules}>
        <h3 className="font-semibold text-white">{t.pointsRulesSectionTitle}</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {numField("checkinPoints", t.pointsCheckinLabel)}
          {numField("streakBonusPerDay", t.pointsStreakBonusLabel)}
          {numField("streakBonusCap", t.pointsStreakCapLabel)}
          {numField("postPoints", t.pointsPostLabel)}
          {numField("commentPoints", t.pointsCommentLabel)}
          {numField("likedPoints", t.pointsLikedLabel)}
          {numField("favoritedPoints", t.pointsFavoritedLabel)}
          {numField("recommendedPoints", t.pointsRecommendedLabel)}
          {numField("reportPenalty", t.pointsReportPenaltyLabel)}
          {numField("violationPenalty", t.pointsViolationPenaltyLabel)}
          {numField("dailyCap", t.pointsDailyCapLabel)}
          {numField("postIntervalSeconds", t.pointsPostIntervalLabel)}
          {numField("commentIntervalSeconds", t.pointsCommentIntervalLabel)}
          {numField("makeupCheckinCost", t.pointsMakeupCostLabel)}
          {numField("makeupCheckinMax", t.pointsMakeupMaxLabel)}
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Check label={t.pointsAllowMakeupLabel} checked={Boolean(config?.allowMakeupCheckin)} onChange={(v) => setConfig((c) => (c ? { ...c, allowMakeupCheckin: v } : c))} />
          <Btn type="submit">{t.pointsSaveRules}</Btn>
        </div>
        <p className="mt-3 text-xs text-zinc-500">{t.pointsAntiAbuseNote}</p>
      </form>

      <form className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-3" onSubmit={adjust}>
        <Field label={t.banUserIdLabel} value={form.user_id} onChange={(v) => setForm({ ...form, user_id: v })} required />
        <Field label={t.pointsAdjustDeltaLabel} value={form.delta} onChange={(v) => setForm({ ...form, delta: v })} type="number" required />
        <Field label={t.pointsAdjustReasonLabel} value={form.reason} onChange={(v) => setForm({ ...form, reason: v })} required />
        <div className="sm:col-span-3"><Btn type="submit">{t.pointsAdjustSubmit}</Btn></div>
      </form>

      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="min-w-52 flex-1"><SearchInput value={ledgerUser} onChange={(v) => { setLedgerUser(v); setLedgerPage(1); }} placeholder={t.searchLedgerPlaceholder} /></div>
        <a className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-sm font-medium text-zinc-200 hover:bg-white/[0.08]" href="/api/admin/community/points/ledger?format=csv" download>{t.exportCsv}</a>
      </div>
      <Section title={t.ledgerTitle(ledger?.total ?? 0)} desc={t.ledgerDesc}>
        {ledger && ledger.items.length > 0 ? (
          <Table
            headers={[t.colUser, t.colChange, t.colReasonAction, t.colSource, t.colTime]}
            rows={ledger.items.map((e) => [
              e.user_id,
              <span key="d" className={e.change_amount >= 0 ? "text-emerald-300" : "text-red-300"}>{e.change_amount >= 0 ? `+${e.change_amount}` : e.change_amount}</span>,
              <span key="r" className="block max-w-72 truncate" title={e.reason}>{e.reason || "—"}</span>,
              e.ref_type || "—",
              e.created_at.slice(0, 19).replace("T", " "),
            ])}
          />
        ) : (
          <EmptyState title={t.ledgerEmptyTitle} desc={t.ledgerEmptyDesc} />
        )}
      </Section>
      {ledger ? <Pager page={ledger.page} pages={ledger.pages} total={ledger.total} onPage={setLedgerPage} /> : null}
    </div>
  );
}

interface Level { level: number; name: string; minPoints: number; badge: string; perks: Record<string, unknown> }

function LevelsTab({ run, setErr, setOk, bindTabGuard, onTabChange }: { run: RunFn; setErr: (s: string) => void; setOk: (s: string) => void; bindTabGuard: (fn: ((next: CommunityTab) => void) | null) => void; onTabChange: (t: CommunityTab) => void }) {
  const adminLocale = resolveAdminLocale();
  // 词典取自模块级常量 ADMIN_I18N，同一语言下引用恒定；useMemo 让 React Compiler
  // 认可 t 的稳定性，否则 useCallback 会报 preserve-manual-memoization（users 页同款）。
  const t = useMemo(() => getAdminDict(adminLocale).community, [adminLocale]);
  const [levels, setLevels] = useState<Level[]>([]);
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ user_id: "", level: "5", reason: "" });
  const [savedLevels, setSavedLevels] = useState("");
  // F2 G3：等级表未保存、手动升降级表单未提交时离开提醒。
  const { guard, discardDialog } = useDirtyGuard(
    (savedLevels !== "" && JSON.stringify(levels) !== savedLevels) ||
    Boolean(form.user_id || form.reason),
  );
  // 页内切 Tab 守卫：父级 Tabs 切走时先弹确认（复用内容页 bindTabGuard 模式）。
  useEffect(() => {
    bindTabGuard((next) => guard(() => onTabChange(next)));
    return () => bindTabGuard(null);
  }, [bindTabGuard, guard, onTabChange]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    const r = await crossApi<{ items: Level[] }>("/api/admin/community/levels");
    if (r.error) setLoadErr(r.error);
    else if (r.data) {
      setLevels(r.data.items ?? []);
      setSavedLevels(JSON.stringify(r.data.items ?? []));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function saveLevel(l: Level, perksText: string) {
    let perks: Record<string, unknown> = l.perks;
    if (perksText.trim()) {
      try {
        const parsed: unknown = JSON.parse(perksText);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not object");
        perks = parsed as Record<string, unknown>;
      } catch {
        setErr(t.levelPerksError(l.level));
        return;
      }
    }
    const done = await run(() => api("/api/admin/community/levels", { method: "POST", body: JSON.stringify({ level: l.level, min_points: l.minPoints, name: l.name, badge: l.badge, perks }) }));
    if (!done) return;
    setOk(t.levelSaved(l.level));
    await load();
  }

  async function adjustLevel(e: React.FormEvent) {
    e.preventDefault();
    if (!form.user_id.trim() || form.reason.trim().length < 2) return;
    const done = await run(() => api("/api/admin/community/levels/adjust", { method: "POST", body: JSON.stringify({ user_id: form.user_id.trim(), level: Number(form.level), reason: form.reason.trim() }) }));
    if (!done) return;
    setOk(t.levelAdjusted(Number(form.level)));
    setForm({ user_id: "", level: "5", reason: "" });
  }

  async function unlockAuto() {
    if (!form.user_id.trim() || form.reason.trim().length < 2) return;
    const done = await run(() => api("/api/admin/community/levels/adjust", { method: "POST", body: JSON.stringify({ user_id: form.user_id.trim(), level: null, reason: form.reason.trim() }) }));
    if (!done) return;
    setOk(t.levelUnlockedOk);
    setForm({ user_id: "", level: "5", reason: "" });
  }

  if (loading) return <div className="mt-6"><Section title={t.levelsTitle}><Table headers={[t.colLevel, t.colName, t.colThreshold, t.colBadge, t.colPerksShort]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      {discardDialog}
      <Section title={t.levelsSectionTitle} desc={t.levelsDesc}>
        {levels.length > 0 ? (
          <Table
            headers={[t.colLevel, t.colName, t.colThreshold, t.colBadge, t.colPerks, t.colActions]}
            rows={levels.map((l) => [
              `V${l.level}`,
              <input key="n" value={l.name} onChange={(e) => setLevels(levels.map((x) => (x.level === l.level ? { ...x, name: e.target.value } : x)))} className="w-28 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100" />,
              <input key="t" type="number" value={l.minPoints} onChange={(e) => setLevels(levels.map((x) => (x.level === l.level ? { ...x, minPoints: Number(e.target.value) || 0 } : x)))} className="w-24 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100" />,
              <input key="b" value={l.badge} onChange={(e) => setLevels(levels.map((x) => (x.level === l.level ? { ...x, badge: e.target.value } : x)))} className="w-28 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100" placeholder={t.levelsBadgePlaceholder} />,
              <input key="p" defaultValue={JSON.stringify(l.perks)} onBlur={(e) => setLevels(levels.map((x) => { if (x.level !== l.level) return x; try { return { ...x, perks: JSON.parse(e.target.value) as Record<string, unknown> }; } catch { return x; } }))} className="w-48 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-xs text-zinc-100" placeholder={t.levelsPerksPlaceholder} />,
              <Btn key="s" kind="subtle" onClick={() => void saveLevel(l, JSON.stringify(l.perks))}>{t.save}</Btn>,
            ])}
          />
        ) : (
          <EmptyState title={t.levelsEmptyTitle} desc={t.levelsEmptyDesc} />
        )}
      </Section>
      <form className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-3" onSubmit={adjustLevel}>
        <Field label={t.banUserIdLabel} value={form.user_id} onChange={(v) => setForm({ ...form, user_id: v })} required />
        <SelectField label={t.levelAdjustToLabel} value={form.level} onChange={(v) => setForm({ ...form, level: v })} options={Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: `V${i + 1}` }))} />
        <Field label={t.levelReasonLabel} value={form.reason} onChange={(v) => setForm({ ...form, reason: v })} required />
        <div className="flex gap-2 sm:col-span-3">
          <Btn type="submit">{t.levelAdjustSubmit}</Btn>
          <Btn kind="subtle" onClick={() => void unlockAuto()}>{t.levelUnlockAuto}</Btn>
        </div>
      </form>
      <p className="mt-3 text-xs text-zinc-500">{t.levelDemoteNote}</p>
    </div>
  );
}

interface CommunityUser {
  id: string; email: string | null; display_name: string; status: string; created_at: string;
  points_total: number; points_available: number; level: number;
  posts_count: number; comments_count: number; banned: number;
}
interface UserDetail {
  user: { id: string; email: string | null; display_name: string; status: string; created_at: string };
  level: { level: number; name: string; pointsTotal?: number };
  ledger: Array<{ change_amount: number; reason: string; created_at: string }>;
  posts: Array<{ id: string; title: string; category: string; status: string; likes_count: number; comments_count: number; views_count: number; created_at: string }>;
  comments: Array<{ id: string; post_id: string; body: string; status: string; created_at: string }>;
  bans: Array<{ reason: string; expires_at: string | null; revoked_at: string | null; created_at: string }>;
  checkins: Array<{ check_date: string; streak: number; points_awarded: number }>;
}

function CommunityUsersTab({ run, setOk }: { run: RunFn; setOk: (s: string) => void }) {
  const adminLocale = resolveAdminLocale();
  // 词典取自模块级常量 ADMIN_I18N，同一语言下引用恒定；useMemo 让 React Compiler
  // 认可 t 的稳定性，否则 useCallback 会报 preserve-manual-memoization（users 页同款）。
  const t = useMemo(() => getAdminDict(adminLocale).community, [adminLocale]);
  const [users, setUsers] = useState<PageData<CommunityUser> | null>(null);
  const [q, setQ] = useState("");
  const [level, setLevel] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (q) sp.set("q", q);
    if (level) sp.set("level", level);
    if (status) sp.set("status", status);
    const r = await crossApi<PageData<CommunityUser>>(`/api/admin/community/users?${sp}`);
    if (r.error) setLoadErr(r.error);
    else if (r.data) setUsers(r.data);
    setLoading(false);
  }, [page, q, level, status]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function banUser(u: CommunityUser) {
    const reason = window.prompt(t.banUserPrompt(u.display_name || u.email || u.id));
    if (!reason || reason.trim().length < 2) return;
    if (!window.confirm(t.banUserConfirm(u.display_name || u.email || u.id, reason.trim()))) return;
    const done = await run(() => api("/api/admin/community/bans", { method: "POST", body: JSON.stringify({ kind: "user", user_id: u.id, reason: reason.trim(), expires_at: null }) }));
    if (!done) return;
    setOk(t.userBannedOk);
    await load();
  }

  async function showDetail(u: CommunityUser) {
    const d = await run(() => api<UserDetail>(`/api/admin/community/users/${u.id}`));
    if (d) setDetail(d);
  }

  if (loading) return <div className="mt-6"><Section title={t.tabUsers}><Table headers={[t.colUser, t.colLevel, t.colPoints, t.colPostsComments, t.colStatus, t.colRegistered, t.colActions]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="min-w-52 flex-1"><SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t.searchUsersPlaceholder} /></div>
        <div className="w-36"><SelectField label={t.colLevel} value={level} onChange={(v) => { setLevel(v); setPage(1); }} options={[{ value: "", label: t.allLevels }, ...Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: `V${i + 1}` }))]} /></div>
        <div className="w-36"><SelectField label={t.colStatus} value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: "", label: t.all }, { value: "active", label: t.userStatusLabels.active }, { value: "disabled", label: t.userStatusLabels.disabled }]} /></div>
      </div>
      <Section title={t.usersTitle(users?.total ?? 0)} desc={t.usersDesc}>
        {users && users.items.length > 0 ? (
          <Table
            headers={[t.colUser, t.colLevel, t.colPoints, t.colPostsComments, t.colStatus, t.colRegistered, t.colActions]}
            rows={users.items.map((u) => [
              <span key="u">{u.display_name || u.id}<span className="block text-xs text-zinc-500">{u.email || "—"}</span></span>,
              `V${u.level}`,
              t.pointsAvailable(u.points_total, u.points_available),
              `${u.posts_count} / ${u.comments_count}`,
              <StatusPill key="s" text={u.banned ? t.banActive : t.userStatusLabels[u.status] ?? u.status} />,
              u.created_at.slice(0, 19).replace("T", " "),
              <span key="op" className="flex flex-wrap gap-2">
                <Btn kind="subtle" onClick={() => void showDetail(u)}>{t.usersDetailBtn}</Btn>
                {u.banned ? <span className="self-center text-xs text-zinc-500">{t.usersBanned}</span> : <Btn kind="danger" onClick={() => void banUser(u)}>{t.banBtn}</Btn>}
              </span>,
            ])}
          />
        ) : (
          <EmptyState title={t.usersEmptyTitle} desc={t.usersEmptyDesc} />
        )}
      </Section>
      {users ? <Pager page={users.page} pages={users.pages} total={users.total} onPage={setPage} /> : null}

      {detail ? (
        <Section
          title={t.userDetailTitle(detail.user.display_name || detail.user.id)}
          desc={t.userDetailDesc(detail.level.level, detail.level.name, detail.user.created_at.slice(0, 19).replace("T", " "))}
          actions={<Btn kind="ghost" onClick={() => setDetail(null)}>{t.close}</Btn>}
        >
          <div className="grid gap-4 bg-[#111a30] p-4 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-medium text-zinc-200">{t.userDetailLedgerTitle}</p>
              {detail.ledger.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-zinc-400">
                  {detail.ledger.map((e, i) => (
                    <li key={i} className="flex gap-2"><span className={e.change_amount >= 0 ? "text-emerald-300" : "text-red-300"}>{e.change_amount >= 0 ? `+${e.change_amount}` : e.change_amount}</span><span className="flex-1 truncate">{e.reason}</span><span className="text-xs text-zinc-500">{e.created_at.slice(0, 10)}</span></li>
                  ))}
                </ul>
              ) : <EmptyState title={t.userDetailLedgerEmptyTitle} desc={t.userDetailLedgerEmptyDesc} />}
              <p className="mt-4 mb-2 text-sm font-medium text-zinc-200">{t.userDetailCheckinsTitle}</p>
              {detail.checkins.length > 0 ? (
                <p className="text-sm text-zinc-400">{t.checkinSummary(detail.checkins.length, detail.checkins[0]?.streak ?? 0)}</p>
              ) : <EmptyState title={t.userDetailCheckinsEmptyTitle} desc={t.userDetailCheckinsEmptyDesc} />}
              <p className="mt-4 mb-2 text-sm font-medium text-zinc-200">{t.tabBans}</p>
              {detail.bans.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-zinc-400">
                  {detail.bans.map((b, i) => (
                    <li key={i}>{b.reason} · {b.revoked_at ? t.banRevoked : b.expires_at ? t.banUntil(b.expires_at.slice(0, 10)) : t.permanent}</li>
                  ))}
                </ul>
              ) : <EmptyState title={t.userDetailBansEmptyTitle} desc={t.userDetailBansEmptyDesc} />}
            </div>
            <div>
              <p className="mb-2 text-sm font-medium text-zinc-200">{t.userDetailPostsTitle}</p>
              {detail.posts.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-zinc-400">
                  {detail.posts.map((p) => (
                    <li key={p.id} className="flex gap-2"><span className="flex-1 truncate">{p.title}</span><StatusPill text={t.postStatusLabels[p.status] ?? p.status} /><span className="text-xs text-zinc-500">{t.viewsCount(p.views_count)}</span></li>
                  ))}
                </ul>
              ) : <EmptyState title={t.userDetailPostsEmptyTitle} desc={t.userDetailPostsEmptyDesc} />}
              <p className="mt-4 mb-2 text-sm font-medium text-zinc-200">{t.userDetailCommentsTitle}</p>
              {detail.comments.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-zinc-400">
                  {detail.comments.map((c) => (
                    <li key={c.id} className="truncate">{c.body}</li>
                  ))}
                </ul>
              ) : <EmptyState title={t.userDetailCommentsEmptyTitle} desc={t.userDetailCommentsEmptyDesc} />}
            </div>
          </div>
        </Section>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 分类管理（G7，C 组 2026-11-26）：community_categories 表的后台入口。 */
/* 增删改名、排序、显隐；中英文名按语言显示；改动保存后前台立即生效。 */
/* ------------------------------------------------------------------ */

interface AdminCategory {
  slug: string;
  name_zh: string;
  name_en: string;
  name_ru: string;
  sort_order: number;
  active: boolean;
  posts_count: number;
}

interface CategoryForm {
  mode: "create" | "edit";
  slug: string;
  nameZh: string;
  nameEn: string;
  nameRu: string;
  sortOrder: string;
  active: boolean;
}

function CategoriesTab({ run, setOk, bindTabGuard, onTabChange }: { run: RunFn; setOk: (s: string) => void; bindTabGuard: (fn: ((next: CommunityTab) => void) | null) => void; onTabChange: (t: CommunityTab) => void }) {
  const adminLocale = resolveAdminLocale();
  // 词典取自模块级常量 ADMIN_I18N，同一语言下引用恒定；useMemo 让 React Compiler
  // 认可 t 的稳定性，否则 useCallback 会报 preserve-manual-memoization（users 页同款）。
  const t = useMemo(() => getAdminDict(adminLocale).community, [adminLocale]);
  const [items, setItems] = useState<AdminCategory[] | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<CategoryForm | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminCategory | null>(null);
  // F2 G3：分类新增/编辑表单打开时离开提醒。
  const { guard, discardDialog } = useDirtyGuard(form !== null);
  // 页内切 Tab 守卫：父级 Tabs 切走时先弹确认（复用内容页 bindTabGuard 模式）。
  useEffect(() => {
    bindTabGuard((next) => guard(() => onTabChange(next)));
    return () => bindTabGuard(null);
  }, [bindTabGuard, guard, onTabChange]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    const r = await crossApi<{ items: AdminCategory[] }>("/api/admin/community/categories");
    if (r.error) setLoadErr(r.error);
    else if (r.data) setItems(r.data.items);
    setLoading(false);
  }, []);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function saveForm(f: CategoryForm) {
    const sortOrder = Number(f.sortOrder);
    const payload: Record<string, unknown> = {
      name_zh: f.nameZh.trim(),
      name_en: f.nameEn.trim(),
      name_ru: f.nameRu.trim(),
      sort_order: Number.isFinite(sortOrder) ? Math.trunc(sortOrder) : 0,
      active: f.active,
    };
    if (f.mode === "create") {
      const done = await run(() =>
        api<{ category: AdminCategory }>("/api/admin/community/categories", {
          method: "POST",
          body: JSON.stringify({ slug: f.slug.trim().toLowerCase(), ...payload }),
        }),
      );
      if (!done) return;
      setOk(t.categoryCreated(done.category.slug, done.category.name_zh, done.category.name_en, done.category.name_ru));
    } else {
      const done = await run(() =>
        api<{ category: AdminCategory }>(`/api/admin/community/categories/${encodeURIComponent(f.slug)}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        }),
      );
      if (!done) return;
      setOk(t.categorySaved(done.category.slug, done.category.name_zh, done.category.name_en, done.category.name_ru));
    }
    setForm(null);
    await load();
  }

  async function toggleActive(c: AdminCategory, active: boolean) {
    const done = await run(() =>
      api<{ category: AdminCategory }>(`/api/admin/community/categories/${encodeURIComponent(c.slug)}`, {
        method: "PATCH",
        body: JSON.stringify({ active }),
      }),
    );
    if (!done) return;
    setOk(t.categoryToggled(c.slug, active));
    await load();
  }

  async function removeCategory(c: AdminCategory) {
    const done = await run(() =>
      api<{ deleted: string }>(`/api/admin/community/categories/${encodeURIComponent(c.slug)}`, { method: "DELETE" }),
    );
    setConfirmDelete(null);
    if (!done) return;
    setOk(t.categoryDeleted(done.deleted));
    await load();
  }

  if (loading) return <div className="mt-6"><Section title={t.categoriesListTitle}><Table headers={[t.colSlug, t.colChineseName, t.colEnglishName, t.colSort, t.colStatus, t.colPostCount, t.colActions]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      {discardDialog}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Btn onClick={() => setForm({ mode: "create", slug: "", nameZh: "", nameEn: "", nameRu: "", sortOrder: String((items?.length ?? 0)), active: true })}>{t.newCategory}</Btn>
        <p className="text-xs text-zinc-500">{t.categoriesNote}</p>
      </div>

      {form ? (
        <Section title={form.mode === "create" ? t.newCategoryTitle : t.editCategoryTitle(form.slug)}>
          <div className="p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={t.slugLabel}
                value={form.slug}
                onChange={(v) => setForm({ ...form, slug: v })}
                placeholder={t.slugPlaceholder}
                required
                hint={form.mode === "edit" ? t.slugEditHint : t.slugCreateHint}
              />
              <Field label={t.colSort} type="number" value={form.sortOrder} onChange={(v) => setForm({ ...form, sortOrder: v })} hint={t.sortHint} />
              <Field label={t.colChineseName} value={form.nameZh} onChange={(v) => setForm({ ...form, nameZh: v })} placeholder={t.nameZhPlaceholder} required />
              <Field label={t.colEnglishName} value={form.nameEn} onChange={(v) => setForm({ ...form, nameEn: v })} placeholder={t.nameEnPlaceholder} required />
              <Field label={t.colRussianName} value={form.nameRu} onChange={(v) => setForm({ ...form, nameRu: v })} placeholder={t.nameRuPlaceholder} hint={t.nameRuHint} />
              <div className="flex items-end pb-2">
                <Toggle label={t.showOnSiteLabel} checked={form.active} onChange={(v) => setForm({ ...form, active: v })} />
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <Btn onClick={() => void saveForm(form)}>{t.save}</Btn>
              <Btn kind="ghost" onClick={() => guard(() => setForm(null))}>{t.cancel}</Btn>
            </div>
          </div>
        </Section>
      ) : null}

      <Section title={t.categoriesTitle(items?.length ?? 0)} desc={t.categoriesDesc}>
        {items && items.length > 0 ? (
          <Table
            headers={[t.colSlug, t.colChineseName, t.colEnglishName, t.colRussianName, t.colSort, t.colStatus, t.colPostCount, t.colActions]}
            rows={items.map((c) => [
              <code key="s" className="text-sm text-zinc-100">{c.slug}</code>,
              c.name_zh,
              c.name_en,
              c.name_ru || "—",
              String(c.sort_order),
              <StatusPill key="st" text={c.active ? t.categoryEnabled : t.categoryHidden} />,
              String(c.posts_count),
              <span key="op" className="flex flex-wrap items-center gap-2">
                <Btn kind="subtle" onClick={() => setForm({ mode: "edit", slug: c.slug, nameZh: c.name_zh, nameEn: c.name_en, nameRu: c.name_ru ?? "", sortOrder: String(c.sort_order), active: c.active })}>{t.edit}</Btn>
                <Toggle label={t.showLabel} checked={c.active} onChange={(v) => void toggleActive(c, v)} />
                {c.slug === "home" ? (
                  <span className="text-xs text-zinc-500">{t.homeCategoryNote}</span>
                ) : (
                  <Btn kind="danger" onClick={() => setConfirmDelete(c)}>{t.del}</Btn>
                )}
              </span>,
            ])}
          />
        ) : (
          <EmptyState title={t.categoriesEmptyTitle} desc={t.categoriesEmptyDesc} />
        )}
      </Section>

      <ConfirmDialog
        open={confirmDelete !== null}
        title={t.deleteCategoryTitle(confirmDelete?.slug ?? "")}
        desc={confirmDelete ? t.deleteCategoryDesc(confirmDelete.name_zh, confirmDelete.name_en, confirmDelete.posts_count) : ""}
        confirmLabel={t.confirmDelete}
        onConfirm={() => { if (confirmDelete) void removeCategory(confirmDelete); }}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
