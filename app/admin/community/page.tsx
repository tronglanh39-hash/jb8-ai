"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, Btn, Check, Err, Field, Area, Ok, Pager, SearchInput, SelectField, Toggle, useDirtyGuard, useErr, type PageData } from "../client";
import { ConfirmDialog, EmptyState, ErrorState, PageHead, Section, StatusPill, Table, Tabs } from "../ui";

/**
 * 趣社区管理（V3.8 第 10 节 + V3.7 第 5 节）。
 * 后台接口由 C 组建设（/api/admin/community/**、points/**、levels/**），本页调用这些接口；
 * 接口未交付时如实显示“待交付”状态，不编造帖子、积分或封禁数据。
 */
export default function AdminCommunityPage() {
  const [tab, setTab] = useState<"posts" | "reports" | "bans" | "points" | "levels" | "users" | "categories">("posts");
  const { err, setErr, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  return (
    <div>
      <PageHead
        title="趣社区管理"
        intro="帖子审核、举报处理、封禁、积分与等级、分类管理。审核模式默认先发后审，可切换先审后发（V5 及以上用户发帖免审，屏蔽词硬拦截与举报仍生效）。分类改名、排序、显隐保存后前台立即生效。"
        source="D1 · community_posts / community_reports / user_bans / ip_bans（接口由 C 组提供）"
      />
      <div className="mt-4">
        <Tabs<typeof tab>
          tabs={[
            { value: "posts", label: "帖子审核" },
            { value: "reports", label: "举报处理" },
            { value: "bans", label: "封禁记录" },
            { value: "points", label: "积分管理" },
            { value: "levels", label: "等级管理" },
            { value: "users", label: "社区用户" },
            { value: "categories", label: "分类管理" },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      <Err text={err} />
      <Ok text={okMsg} />
      {tab === "posts" ? <PostsTab run={run} setOk={setOkMsg} /> : null}
      {tab === "reports" ? <ReportsTab run={run} setOk={setOkMsg} /> : null}
      {tab === "bans" ? <BansTab run={run} setOk={setOkMsg} /> : null}
      {tab === "points" ? <PointsTab run={run} setOk={setOkMsg} /> : null}
      {tab === "levels" ? <LevelsTab run={run} setErr={setErr} setOk={setOkMsg} /> : null}
      {tab === "users" ? <CommunityUsersTab run={run} setOk={setOkMsg} /> : null}
      {tab === "categories" ? <CategoriesTab run={run} setOk={setOkMsg} /> : null}
    </div>
  );
}

type RunFn = <T>(fn: () => Promise<T>) => Promise<T | null>;

/** 调用跨组接口：404 时返回依赖未交付状态（不抛错、不造数据）。 */
async function crossApi<T>(path: string, init?: RequestInit): Promise<{ data: T | null; missing: boolean; error: string }> {
  try {
    const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
    if (res.status === 404) return { data: null, missing: true, error: "" };
    const body = (await res.json()) as { ok?: boolean; data?: T; error?: { message?: string } };
    if (!res.ok || body.ok === false) return { data: null, missing: false, error: body.error?.message ?? `请求失败（HTTP ${res.status}）` };
    return { data: body.data as T, missing: false, error: "" };
  } catch (e) {
    return { data: null, missing: false, error: e instanceof Error ? e.message : "请求失败" };
  }
}

function MissingApi({ apiPath, onRetry }: { apiPath: string; onRetry: () => void }) {
  return (
    <div className="mt-6">
      <ErrorState
        text={`后台接口 ${apiPath} 尚未交付（由 C 组建设中）。本页不展示任何编造的帖子/积分/封禁数据；接口上线后刷新即可使用。`}
        onRetry={onRetry}
      />
    </div>
  );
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
  { value: "", label: "全部分类" },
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

function PostsTab({ run, setOk }: { run: RunFn; setOk: (s: string) => void }) {
  const [posts, setPosts] = useState<PageData<Post> | null>(null);
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [locale, setLocale] = useState("");
  const [officialOnly, setOfficialOnly] = useState(false);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [reviewMode, setReviewMode] = useState<string>("");
  const [settings, setSettings] = useState<CommunitySettings | null>(null);
  const [blockedWordsText, setBlockedWordsText] = useState("");
  const [missing, setMissing] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [confirm, setConfirm] = useState<{ post: Post; action: string; label: string } | null>(null);
  const [countsPost, setCountsPost] = useState<Post | null>(null);
  const [editPost, setEditPost] = useState<Post | null>(null);
  const [editForm, setEditForm] = useState({ title: "", body: "", locale: "zh-CN", reason: "" });
  const [countsForm, setCountsForm] = useState({ views: "", likes: "", favorites: "", shares: "", comments: "", reason: "" });
  // F2 G3：未保存离开提醒（帖子编辑、展示数据调整、屏蔽词；审核模式切换为
  // 即时保存，不计入）。编辑表单预填原文，与原文比对判定是否改动。
  useDirtyGuard(
    (editPost !== null && (editForm.title !== editPost.title || editForm.body !== editPost.body || editForm.reason !== "")) ||
    (countsPost !== null && (
      countsForm.views !== String(countsPost.viewsCount ?? 0) ||
      countsForm.likes !== String(countsPost.likesCount ?? 0) ||
      countsForm.favorites !== String(countsPost.favoritesCount ?? 0) ||
      countsForm.shares !== String(countsPost.sharesCount ?? 0) ||
      countsForm.comments !== String(countsPost.commentsCount ?? 0) ||
      countsForm.reason !== ""
    )) ||
    (settings !== null && blockedWordsText !== (settings.blockedWords ?? []).join("，")),
  );
  /** 分类下拉取自 DB（F 组 2026-11-26，C 组缺口）：community_categories 表。 */
  const [cats, setCats] = useState<AdminCategory[]>([]);
  const categoryOptions = cats.length > 0
    ? [{ value: "", label: "全部分类" }, ...cats.map((c) => ({ value: c.slug, label: c.active ? c.name_zh : `${c.name_zh}（已隐藏）` }))]
    : FALLBACK_CATEGORIES;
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
    if (countsForm.reason.trim().length < 2) { window.alert("手动修改展示数据必须填写原因（至少 2 个字符），原因会记入审计日志。"); return; }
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
    setOk(`帖子「${countsPost.title.slice(0, 20)}」展示数据已更新（${changed.join("、")}），手动锁定，前台即刻显示，已记审计。`);
    setCountsPost(null);
    await load();
  }

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    setMissing(false);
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
    if (p.missing || s.missing) setMissing(true);
    else if (p.error) setLoadErr(p.error);
    else if (p.data) setPosts(p.data);
    if (c.data) setCats(c.data.items);
    if (s.data) {
      setReviewMode(s.data.reviewMode);
      setSettings(s.data);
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
      ? window.prompt(`${action === "reject" ? "驳回" : action === "hide" ? "隐藏" : "删除"}原因（将通知作者，必填）：`)
      : undefined;
    if ((action === "reject" || action === "hide" || action === "delete") && !reason) return;
    const done = await run(() => api(`/api/admin/community/posts/${post.id}/moderate`, { method: "POST", body: JSON.stringify({ action, reason }) }));
    if (!done) return;
    const label = action === "approve" ? "通过" : action === "reject" ? "驳回" : action === "hide" ? "隐藏" : action === "restore" ? "恢复发布" : action === "delete" ? "删除（软删除，已通知作者）" : action;
    setOk(`帖子「${post.title.slice(0, 20)}」已处理（${label}）。`);
    await load();
  }

  function openEdit(p: Post) {
    setEditPost(p);
    setEditForm({ title: p.title, body: p.body ?? "", locale: p.locale ?? "zh-CN", reason: "" });
  }

  /** 后台编辑帖子标题/正文/语言（F 组 2026-11-26）：原因必填，记审计并通知作者。 */
  async function saveEdit() {
    if (!editPost) return;
    if (editForm.title.trim().length < 2 || editForm.title.trim().length > 120) { window.alert("标题须为 2–120 字。"); return; }
    if (editForm.body.trim().length < 1 || editForm.body.trim().length > 10000) { window.alert("正文不能为空且不超过 10000 字。"); return; }
    if (editForm.reason.trim().length < 2) { window.alert("编辑帖子必须填写原因（至少 2 个字符），原因会记入审计日志并通知作者。"); return; }
    const done = await run(() => api(`/api/admin/community/posts/${editPost.id}`, {
      method: "PATCH",
      body: JSON.stringify({ title: editForm.title.trim(), body: editForm.body.trim(), locale: editForm.locale, reason: editForm.reason.trim() }),
    }));
    if (!done) return;
    setOk(`帖子「${editPost.title.slice(0, 20)}」已编辑（已记审计并通知作者）。`);
    setEditPost(null);
    await load();
  }

  async function switchMode(mode: string) {
    if (!window.confirm(`确定把审核模式切换为「${mode === "pre" ? "先审后发" : "先发后审"}」吗？切换即时生效并记审计；切换不影响已发帖子。V5 及以上用户发帖仍免审。`)) return;
    const done = await run(() => api("/api/admin/community/settings", { method: "POST", body: JSON.stringify({ review_mode: mode }) }));
    if (!done) return;
    setReviewMode(mode);
    setOk(`审核模式已切换为${mode === "pre" ? "先审后发" : "先发后审"}。`);
  }

  async function saveSettings(patch: Record<string, unknown>) {
    const done = await run(() => api("/api/admin/community/settings", { method: "POST", body: JSON.stringify(patch) }));
    if (!done) return;
    setOk("趣社区设置已保存。");
    await load();
  }

  async function saveBlockedWords() {
    const words = blockedWordsText.split(/[,，、\n]/).map((w) => w.trim()).filter(Boolean);
    await saveSettings({ blocked_words: words });
  }

  if (missing) return <MissingApi apiPath="/api/admin/community/posts、/api/admin/community/settings" onRetry={load} />;
  if (loading) return <div className="mt-6"><Section title="帖子列表"><Table headers={["标题", "分类", "语言", "作者", "状态", "浏览/点赞/评论", "操作"]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-[#0d1428] p-4">
        <span className="text-sm font-medium text-zinc-200">审核模式：</span>
        <StatusPill text={reviewMode === "pre" ? "先审后发" : reviewMode === "post" ? "先发后审" : "未配置"} />
        <span className="text-xs text-zinc-500">默认先发后审；V5 及以上用户发帖免审，屏蔽词硬拦截与举报仍生效。</span>
        <span className="ml-auto flex gap-2">
          <Btn kind={reviewMode === "post" ? "primary" : "subtle"} onClick={() => void switchMode("post")}>先发后审</Btn>
          <Btn kind={reviewMode === "pre" ? "primary" : "subtle"} onClick={() => void switchMode("pre")}>先审后发</Btn>
        </span>
      </div>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40"><SelectField label="状态" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: "", label: "全部" }, { value: "pending", label: "待审核" }, { value: "published", label: "已发布" }, { value: "rejected", label: "已驳回" }, { value: "hidden", label: "已隐藏" }]} /></div>
        <div className="w-40"><SelectField label="分类" value={category} onChange={(v) => { setCategory(v); setPage(1); }} options={categoryOptions} /></div>
        <div className="w-36"><SelectField label="语言" value={locale} onChange={(v) => { setLocale(v); setPage(1); }} options={[{ value: "", label: "全部语言" }, ...LOCALE_OPTIONS]} /></div>
        <div className="flex items-end pb-1"><Check label="仅看官方帖" checked={officialOnly} onChange={(v) => { setOfficialOnly(v); setPage(1); }} /></div>
        <div className="min-w-52 flex-1"><SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="搜索帖子标题…" /></div>
      </div>
      <Section title={`帖子（共 ${posts?.total ?? 0} 条）`} desc="官方帖（official=1）在趣社区首页最上方展示；点“设为官方/取消官方”即可切换，无需直连数据库。编辑改标题/正文/语言（记审计并通知作者）；删除为软删除（须填原因，记审计并通知作者）。">
        {posts && posts.items.length > 0 ? (
          <Table
            headers={["标题", "分类", "语言", "作者", "状态", "浏览/点赞/评论", "时间", "操作"]}
            rows={posts.items.map((p) => [
              <span key="t">{p.official ? <StatusPill text="官方" tone="gold" /> : null} {p.pinnedHome ? <StatusPill text="首页置顶" tone="gold" /> : null} <span className="block max-w-72 truncate">{p.title}</span></span>,
              categoryLabel(p.category),
              LOCALE_OPTIONS.find((l) => l.value === (p.locale ?? "zh-CN"))?.label ?? (p.locale ?? "zh-CN"),
              p.authorLabel || "—",
              <StatusPill key="s" text={p.status === "published" ? "已发布" : p.status === "pending" ? "待审核" : p.status === "rejected" ? "已驳回" : "已隐藏"} />,
              <span key="c">{p.viewsCount} / {p.likesCount} / {p.commentsCount}{p.manualCounts && p.manualCounts.length > 0 ? <StatusPill text="手动" tone="gold" /> : null}<span className="block text-xs text-zinc-500">收藏 {p.favoritesCount ?? 0} · 分享 {p.sharesCount ?? 0}</span></span>,
              p.createdAt.slice(0, 19).replace("T", " "),
              <span key="op" className="flex flex-wrap gap-2">
                {p.status === "pending" ? <><Btn kind="subtle" onClick={() => void moderate(p, "approve")}>通过</Btn><Btn kind="danger" onClick={() => void moderate(p, "reject")}>驳回</Btn></> : null}
                {p.status === "published" ? <Btn kind="subtle" onClick={() => void moderate(p, "hide")}>隐藏</Btn> : null}
                {p.status === "hidden" || p.status === "rejected" ? <Btn kind="subtle" onClick={() => void moderate(p, "restore")}>恢复发布</Btn> : null}
                <Btn kind="subtle" onClick={() => setConfirm({ post: p, action: p.pinnedHome ? "unpin_home" : "pin_home", label: p.pinnedHome ? "取消首页置顶" : "首页置顶" })}>{p.pinnedHome ? "取消置顶" : "首页置顶"}</Btn>
                <Btn kind="subtle" onClick={() => setConfirm({ post: p, action: p.official ? "unset_official" : "set_official", label: p.official ? "取消官方" : "设为官方" })}>{p.official ? "取消官方" : "设为官方"}</Btn>
                <Btn kind="subtle" onClick={() => openEdit(p)}>编辑</Btn>
                <Btn kind="subtle" onClick={() => openCounts(p)}>数据</Btn>
                <Btn kind="danger" onClick={() => void moderate(p, "delete")}>删除</Btn>
              </span>,
            ])}
          />
        ) : (
          <EmptyState title="暂无帖子" desc="当前筛选下没有帖子；待审帖子会在切换到先审后发后出现在这里。" />
        )}
      </Section>
      {posts ? <Pager page={posts.page} pages={posts.pages} total={posts.total} onPage={setPage} /> : null}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-[#0d1428] p-5">
          <h3 className="font-semibold text-white">屏蔽词（命中自动进入待审不公开）</h3>
          <div className="mt-3">
            <Area label="屏蔽词（逗号、顿号或换行分隔，最多 100 个）" value={blockedWordsText} onChange={setBlockedWordsText} rows={3} placeholder="诈骗，传销，色情…" />
          </div>
          <div className="mt-3"><Btn onClick={() => void saveBlockedWords()}>保存屏蔽词</Btn></div>
          <p className="mt-3 text-xs text-zinc-500">命中屏蔽词的帖子自动进入待审不公开；V5 及以上用户同样受屏蔽词硬拦截。</p>
          <h3 className="mt-6 font-semibold text-white">站内搜索（Google CSE）</h3>
          <p className="mt-2 text-sm text-zinc-400">
            Google CSE ID：{settings?.googleCseId ? <code className="text-sky-300">{settings.googleCseId}</code> : "—"} ·
            <StatusPill text={settings?.googleCseConfigured ? "已配置" : "未配置"} />
          </p>
          <p className="mt-1 text-xs text-zinc-500">未提供 Google CSE ID 与 Key 前只用站内搜索并标注待配置；Key 由用户自行配置。</p>
          <div className="mt-3 flex gap-2">
            <input
              value={settings?.googleCseId ?? ""}
              onChange={(e) => setSettings((s) => (s ? { ...s, googleCseId: e.target.value } : s))}
              placeholder="Google CSE ID"
              className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#050914] px-3 py-2 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-[#7C5CFF]"
            />
            <Btn kind="subtle" onClick={() => void saveSettings({ google_cse_id: settings?.googleCseId ?? "" })}>保存 CSE ID</Btn>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#0d1428] p-5">
          <h3 className="font-semibold text-white">置顶横幅（趣社区列表页顶部）</h3>
          {settings ? (
            <div className="mt-3 space-y-3">
              <p className="text-sm leading-relaxed text-zinc-300">
                横幅内容由广告系统统一管理：在「广告管理 → 广告位 COMMUNITY_BANNER」新建或编辑素材（标题、文案、图片、落地链接）与活动（时间窗、语言、优先级）；无有效投放时横幅直接隐藏，不占位。曝光与点击统计复用广告事件口径（ad_events），可在广告报表里按广告位查看。
              </p>
              <div className="flex flex-wrap gap-2">
                <Link className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-sm font-medium text-zinc-200 hover:bg-white/[0.08]" href="/admin/ads?tab=campaigns">去广告管理建活动</Link>
                <Link className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-sm font-medium text-zinc-200 hover:bg-white/[0.08]" href="/admin/ads?tab=creatives">去广告管理建素材</Link>
              </div>
              <Check label="帖子详情页也显示横幅" checked={settings.bannerShowDetail} onChange={(v) => setSettings({ ...settings, bannerShowDetail: v })} />
              <Btn onClick={() => void saveSettings({ banner_show_detail: settings.bannerShowDetail })}>保存展示设置</Btn>
              <p className="text-xs text-zinc-500">旧版社区设置里的横幅标题/文案/图片字段已停用（内容改走广告系统），历史数据保留在库中，不再读取。</p>
            </div>
          ) : <p className="mt-3 text-sm text-zinc-500">暂无横幅配置。</p>}
        </div>
      </div>

      {editPost ? (
        <div className="mt-6 rounded-2xl border border-white/10 bg-[#0d1428] p-5">
          <h3 className="font-semibold text-white">编辑帖子：「{editPost.title.slice(0, 24)}」</h3>
          <p className="mt-2 text-sm text-zinc-400">标题/正文/语言均可改；保存后记审计日志并通知作者，原因必填（至少 2 个字符）。</p>
          <div className="mt-4 grid gap-3">
            <Field label="标题（2–120 字）" value={editForm.title} onChange={(v) => setEditForm({ ...editForm, title: v })} />
            <Area label="正文（1–10000 字）" value={editForm.body} onChange={(v) => setEditForm({ ...editForm, body: v })} rows={6} />
            <div className="flex flex-wrap gap-3">
              <div className="w-48"><SelectField label="语言" value={editForm.locale} onChange={(v) => setEditForm({ ...editForm, locale: v })} options={LOCALE_OPTIONS} /></div>
              <div className="min-w-64 flex-1"><Field label="编辑原因（必填，至少 2 个字符）" value={editForm.reason} onChange={(v) => setEditForm({ ...editForm, reason: v })} placeholder="如：修正错别字 / 去除违规内容" /></div>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <Btn onClick={() => void saveEdit()}>保存编辑</Btn>
            <Btn kind="ghost" onClick={() => setEditPost(null)}>取消</Btn>
          </div>
        </div>
      ) : null}

      {countsPost ? (
        <div className="mt-6 rounded-2xl border border-white/10 bg-[#0d1428] p-5">
          <h3 className="font-semibold text-white">展示数据调整：「{countsPost.title.slice(0, 24)}」</h3>
          <p className="mt-2 text-sm text-zinc-400">只提交改动过的字段；手动值锁定后不再被自动统计覆盖，改回自动请到“数据调整”页。每次修改须填原因并记审计。</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-5">
            <Field label="浏览量" value={countsForm.views} onChange={(v) => setCountsForm({ ...countsForm, views: v })} type="number" />
            <Field label="点赞数" value={countsForm.likes} onChange={(v) => setCountsForm({ ...countsForm, likes: v })} type="number" />
            <Field label="收藏数" value={countsForm.favorites} onChange={(v) => setCountsForm({ ...countsForm, favorites: v })} type="number" />
            <Field label="分享数" value={countsForm.shares} onChange={(v) => setCountsForm({ ...countsForm, shares: v })} type="number" />
            <Field label="评论数" value={countsForm.comments} onChange={(v) => setCountsForm({ ...countsForm, comments: v })} type="number" />
          </div>
          <div className="mt-3 max-w-xl"><Field label="修改原因（必填，至少 2 个字符）" value={countsForm.reason} onChange={(v) => setCountsForm({ ...countsForm, reason: v })} placeholder="如：运营活动置顶展示需要" /></div>
          <div className="mt-3 flex gap-2">
            <Btn onClick={() => void saveCounts()}>保存展示数据</Btn>
            <Btn kind="ghost" onClick={() => setCountsPost(null)}>取消</Btn>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm ? `${confirm.label}「${confirm.post.title.slice(0, 24)}」？` : ""}
        desc={confirm && (confirm.action === "set_official" || confirm.action === "unset_official") ? "官方帖在趣社区首页最上方展示；该操作记审计日志。" : "置顶操作记审计日志。"}
        confirmLabel="确认"
        onConfirm={() => { const c = confirm; setConfirm(null); if (c) void moderate(c.post, c.action); }}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}

interface Report { id: string; target_type: string; target_id: string; reason: string; reporter_label: string; status: string; created_at: string }

function ReportsTab({ run, setOk }: { run: RunFn; setOk: (s: string) => void }) {
  const [data, setData] = useState<PageData<Report> | null>(null);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [missing, setMissing] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (status) sp.set("status", status);
    const r = await crossApi<PageData<Report>>(`/api/admin/community/reports?${sp}`);
    if (r.missing) setMissing(true);
    else if (r.error) setLoadErr(r.error);
    else if (r.data) setData(r.data);
    setLoading(false);
  }, [page, status]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function resolve(rep: Report, action: "upheld" | "dismissed") {
    const hideTarget = action === "upheld" ? window.confirm("举报成立：是否同时隐藏被举报内容？") : false;
    const done = await run(() => api(`/api/admin/community/reports/${rep.id}/resolve`, { method: "POST", body: JSON.stringify({ action, hide_target: hideTarget }) }));
    if (!done) return;
    setOk(`举报已${action === "upheld" ? "处理（成立，作者按规则扣分）" : "驳回"}。`);
    await load();
  }

  if (missing) return <MissingApi apiPath="/api/admin/community/reports" onRetry={load} />;
  if (loading) return <div className="mt-6"><Section title="举报列表"><Table headers={["对象", "原因", "举报人", "状态", "操作"]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40"><SelectField label="状态" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: "", label: "全部" }, { value: "open", label: "未处理" }, { value: "resolved", label: "已处理" }, { value: "dismissed", label: "已驳回" }]} /></div>
      </div>
      <Section title={`举报（共 ${data?.total ?? 0} 条）`} desc="举报成立可扣分/下架（见积分管理）；V5 及以上用户的举报处理同样生效，等级不是免罚牌。">
        {data && data.items.length > 0 ? (
          <Table
            headers={["对象", "原因", "举报人", "状态", "时间", "操作"]}
            rows={data.items.map((r) => [
              `${r.target_type === "post" ? "帖子" : "评论"} / ${r.target_id}`,
              <span key="r" className="block max-w-72 truncate" title={r.reason}>{r.reason}</span>,
              r.reporter_label || "—",
              <StatusPill key="s" text={r.status === "open" ? "未处理" : r.status === "resolved" ? "已处理" : "已驳回"} />,
              r.created_at.slice(0, 19).replace("T", " "),
              <span key="op" className="flex gap-2">
                {r.status === "open" ? <><Btn kind="subtle" onClick={() => void resolve(r, "upheld")}>处理（成立）</Btn><Btn kind="ghost" onClick={() => void resolve(r, "dismissed")}>驳回举报</Btn></> : <span className="text-xs text-zinc-500">已处理</span>}
              </span>,
            ])}
          />
        ) : (
          <EmptyState title="暂无举报" desc="当前筛选下没有举报记录。" />
        )}
      </Section>
      {data ? <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} /> : null}
    </div>
  );
}

interface BanRow { id: string; user_id?: string; ip_hash?: string; reason: string; expires_at: string | null; scope?: string; created_by: string; created_at: string; revoked_at: string | null }

function BansTab({ run, setOk }: { run: RunFn; setOk: (s: string) => void }) {
  const [userBans, setUserBans] = useState<BanRow[]>([]);
  const [ipBans, setIpBans] = useState<BanRow[]>([]);
  const [missing, setMissing] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ type: "user", target: "", reason: "", days: "7", scope: "write" });
  // F2 G3：封禁表单填了对象/原因未提交时离开提醒。
  useDirtyGuard(Boolean(form.target || form.reason));

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    const [u, i] = await Promise.all([
      crossApi<PageData<BanRow>>("/api/admin/community/bans?kind=user&limit=100"),
      crossApi<PageData<BanRow>>("/api/admin/community/bans?kind=ip&limit=100"),
    ]);
    if (u.missing || i.missing) setMissing(true);
    else if (u.error || i.error) setLoadErr(u.error || i.error);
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
    const expiresAt = form.days === "0" ? null : new Date(Date.now() + Number(form.days) * 86400000).toISOString();
    const payload = form.type === "user"
      ? { kind: "user", user_id: form.target.trim(), reason: form.reason.trim(), expires_at: expiresAt }
      : { kind: "ip", ip: form.target.trim(), reason: form.reason.trim(), expires_at: expiresAt, scope: form.scope };
    const done = await run(() => api("/api/admin/community/bans", { method: "POST", body: JSON.stringify(payload) }));
    if (!done) return;
    setOk(form.type === "user" ? "用户已封禁（登录会话已吊销），已记审计并通知用户。" : "IP 已封禁（默认只封写操作，不封只读访问）。");
    setForm({ type: "user", target: "", reason: "", days: "7", scope: "write" });
    await load();
  }

  async function unban(b: BanRow, type: "user" | "ip") {
    if (!window.confirm("确定解封吗？该操作记审计日志。")) return;
    const done = await run(() => api(`/api/admin/community/bans/${b.id}/revoke`, { method: "POST", body: JSON.stringify({ kind: type }) }));
    if (!done) return;
    setOk("已解封。");
    await load();
  }

  if (missing) return <MissingApi apiPath="/api/admin/community/bans" onRetry={load} />;
  if (loading) return <div className="mt-6"><Section title="封禁记录"><Table headers={["对象", "原因", "期限", "状态", "操作"]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  const banTable = (rows: BanRow[], type: "user" | "ip", label: string) => (
    <Section title={`${label}（${rows.length} 条）`}>
      {rows.length > 0 ? (
        <Table
          headers={["对象", "原因", "到期", "状态", "操作人", "操作"]}
          rows={rows.map((b) => [
            type === "user" ? (b.user_id ?? "—") : `IP（哈希 ${String(b.ip_hash ?? "").slice(0, 12)}…）`,
            <span key="r" className="block max-w-64 truncate" title={b.reason}>{b.reason}</span>,
            b.expires_at ? b.expires_at.slice(0, 19).replace("T", " ") : "永久",
            <StatusPill key="s" text={b.revoked_at ? "已解封" : "封禁中"} />,
            b.created_by || "—",
            b.revoked_at ? <span key="d" className="text-xs text-zinc-500">已解封</span> : <Btn key="u" kind="subtle" onClick={() => void unban(b, type)}>解封</Btn>,
          ])}
        />
      ) : (
        <EmptyState title="暂无封禁记录" desc={`还没有${label}记录。`} />
      )}
    </Section>
  );

  return (
    <div>
      <form className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-2" onSubmit={ban}>
        <SelectField label="封禁类型" value={form.type} onChange={(v) => setForm({ ...form, type: v })} options={[{ value: "user", label: "封禁用户（主）" }, { value: "ip", label: "封禁 IP（辅）" }]} />
        <Field label={form.type === "user" ? "用户 ID" : "IP 地址（只存哈希，不展示完整 IP）"} value={form.target} onChange={(v) => setForm({ ...form, target: v })} required placeholder={form.type === "user" ? "用户 ID" : "如 203.0.113.10"} />
        <Field label="封禁原因（必填）" value={form.reason} onChange={(v) => setForm({ ...form, reason: v })} required placeholder="如：多次发布垃圾广告" />
        <SelectField label="期限" value={form.days} onChange={(v) => setForm({ ...form, days: v })} options={[{ value: "1", label: "1 天" }, { value: "7", label: "7 天" }, { value: "30", label: "30 天" }, { value: "0", label: "永久" }]} />
        {form.type === "ip" ? (
          <SelectField label="IP 封禁范围" value={form.scope} onChange={(v) => setForm({ ...form, scope: v })} options={[{ value: "write", label: "只封写操作（默认，避免误伤）" }, { value: "all", label: "全部封禁" }]} />
        ) : null}
        <div className="flex items-end"><Btn type="submit">执行封禁</Btn></div>
      </form>
      <p className="mt-3 text-xs text-zinc-500">封禁用户时立即吊销其全部登录会话；IP 会变、共用 IP、VPN 可换，故封禁用户为主、IP 为辅；误封有申诉与快速解封通道。</p>
      {banTable(userBans, "user", "用户封禁")}
      {banTable(ipBans, "ip", "IP 封禁")}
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

function PointsTab({ run, setOk }: { run: RunFn; setOk: (s: string) => void }) {
  const [config, setConfig] = useState<PointsConfig | null>(null);
  const [stats, setStats] = useState<PointsStats | null>(null);
  const [ledger, setLedger] = useState<PageData<PointsEntry> | null>(null);
  const [ledgerUser, setLedgerUser] = useState("");
  const [ledgerPage, setLedgerPage] = useState(1);
  const [missing, setMissing] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ user_id: "", delta: "", reason: "" });
  const [savedConfig, setSavedConfig] = useState("");
  // F2 G3：积分规则未保存、手动加扣分表单未提交时离开提醒。
  useDirtyGuard(
    (config !== null && savedConfig !== "" && JSON.stringify(config) !== savedConfig) ||
    Boolean(form.user_id || form.delta || form.reason),
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    const [r, l] = await Promise.all([
      crossApi<{ config: PointsConfig; stats: PointsStats }>("/api/admin/community/points"),
      crossApi<PageData<PointsEntry>>(`/api/admin/community/points/ledger?page=${ledgerPage}&limit=20${ledgerUser ? `&user_id=${encodeURIComponent(ledgerUser)}` : ""}`),
    ]);
    if (r.missing || l.missing) setMissing(true);
    else if (r.error || l.error) setLoadErr(r.error || l.error);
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
    setOk("积分规则已保存。");
  }

  async function adjust(e: React.FormEvent) {
    e.preventDefault();
    const change = Number(form.delta);
    if (!form.user_id.trim() || !Number.isFinite(change) || change === 0 || form.reason.trim().length < 2) return;
    const done = await run(() => api("/api/admin/community/points/adjust", { method: "POST", body: JSON.stringify({ user_id: form.user_id.trim(), change, reason: form.reason.trim() }) }));
    if (!done) return;
    setOk(`已${change > 0 ? "加" : "扣"} ${Math.abs(change)} 积分（已记审计并通知用户）。`);
    setForm({ user_id: "", delta: "", reason: "" });
    await load();
  }

  if (missing) return <MissingApi apiPath="/api/admin/community/points、/api/admin/community/points/ledger" onRetry={load} />;
  if (loading) return <div className="mt-6"><Section title="积分规则"><Table headers={["行为", "分值"]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  const numField = (key: keyof PointsConfig, label: string) => (
    <Field key={key} label={label} value={String((config?.[key] as number | undefined) ?? "")} onChange={(v) => setConfig((c) => (c ? { ...c, [key]: Number(v) || 0 } : c))} type="number" />
  );
  return (
    <div>
      {stats ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "累计发放积分", value: String(stats.issuedTotal) },
            { label: "累计扣除积分", value: String(stats.deductedTotal) },
            { label: "今日签到人数", value: String(stats.checkinToday) },
            { label: "连续签到分布", value: stats.streakDistribution.length > 0 ? stats.streakDistribution.map((s) => `${s.streak}天×${s.n}人`).join("、") : "暂无数据" },
          ].map((c) => (
            <div key={c.label} className="rounded-2xl border border-white/10 bg-[#0d1428] p-4">
              <p className="text-sm text-zinc-400">{c.label}</p>
              <p className="mt-1 text-xl font-bold text-white">{c.value}</p>
            </div>
          ))}
        </div>
      ) : null}
      <form className="mt-6 rounded-2xl border border-white/10 bg-[#0d1428] p-5" onSubmit={saveRules}>
        <h3 className="font-semibold text-white">积分规则配置（各行为分值、每日上限、防刷）</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {numField("checkinPoints", "每日签到")}
          {numField("streakBonusPerDay", "连续签到每日奖励")}
          {numField("streakBonusCap", "连续签到奖励上限")}
          {numField("postPoints", "发帖")}
          {numField("commentPoints", "评论")}
          {numField("likedPoints", "被点赞")}
          {numField("favoritedPoints", "帖子被收藏")}
          {numField("recommendedPoints", "被推荐到首页")}
          {numField("reportPenalty", "举报成立扣分")}
          {numField("violationPenalty", "违规下架扣分")}
          {numField("dailyCap", "每日上限")}
          {numField("postIntervalSeconds", "发帖间隔（秒）")}
          {numField("commentIntervalSeconds", "评论间隔（秒）")}
          {numField("makeupCheckinCost", "补签消耗积分")}
          {numField("makeupCheckinMax", "补签次数上限")}
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Check label="允许补签（默认不允许）" checked={Boolean(config?.allowMakeupCheckin)} onChange={(v) => setConfig((c) => (c ? { ...c, allowMakeupCheckin: v } : c))} />
          <Btn type="submit">保存规则</Btn>
        </div>
        <p className="mt-3 text-xs text-zinc-500">防刷：同一用户短时间内重复操作只计一次；发帖/评论频率限制；刷分查实后扣回积分并可降级。</p>
      </form>

      <form className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-3" onSubmit={adjust}>
        <Field label="用户 ID" value={form.user_id} onChange={(v) => setForm({ ...form, user_id: v })} required />
        <Field label="调整积分（正数加分，负数扣分）" value={form.delta} onChange={(v) => setForm({ ...form, delta: v })} type="number" required />
        <Field label="原因（必填，记审计并通知用户）" value={form.reason} onChange={(v) => setForm({ ...form, reason: v })} required />
        <div className="sm:col-span-3"><Btn type="submit">手动调整积分</Btn></div>
      </form>

      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="min-w-52 flex-1"><SearchInput value={ledgerUser} onChange={(v) => { setLedgerUser(v); setLedgerPage(1); }} placeholder="按用户 ID 筛选积分明细…" /></div>
        <a className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-sm font-medium text-zinc-200 hover:bg-white/[0.08]" href="/api/admin/community/points/ledger?format=csv" download>导出 CSV</a>
      </div>
      <Section title={`积分明细（共 ${ledger?.total ?? 0} 条）`} desc="按用户、行为、时间查询；扣分须填原因。">
        {ledger && ledger.items.length > 0 ? (
          <Table
            headers={["用户", "变动", "原因/行为", "来源", "时间"]}
            rows={ledger.items.map((e) => [
              e.user_id,
              <span key="d" className={e.change_amount >= 0 ? "text-emerald-300" : "text-red-300"}>{e.change_amount >= 0 ? `+${e.change_amount}` : e.change_amount}</span>,
              <span key="r" className="block max-w-72 truncate" title={e.reason}>{e.reason || "—"}</span>,
              e.ref_type || "—",
              e.created_at.slice(0, 19).replace("T", " "),
            ])}
          />
        ) : (
          <EmptyState title="暂无积分明细" desc="还没有积分发放或扣减记录。" />
        )}
      </Section>
      {ledger ? <Pager page={ledger.page} pages={ledger.pages} total={ledger.total} onPage={setLedgerPage} /> : null}
    </div>
  );
}

interface Level { level: number; name: string; minPoints: number; badge: string; perks: Record<string, unknown> }

function LevelsTab({ run, setErr, setOk }: { run: RunFn; setErr: (s: string) => void; setOk: (s: string) => void }) {
  const [levels, setLevels] = useState<Level[]>([]);
  const [missing, setMissing] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ user_id: "", level: "5", reason: "" });
  const [savedLevels, setSavedLevels] = useState("");
  // F2 G3：等级表未保存、手动升降级表单未提交时离开提醒。
  useDirtyGuard(
    (savedLevels !== "" && JSON.stringify(levels) !== savedLevels) ||
    Boolean(form.user_id || form.reason),
  );

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    const r = await crossApi<{ items: Level[] }>("/api/admin/community/levels");
    if (r.missing) setMissing(true);
    else if (r.error) setLoadErr(r.error);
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
        setErr(`等级 V${l.level} 的权益 JSON 格式不正确（须为 JSON 对象，如 {"dailyPostLimit": 10}），未保存。`);
        return;
      }
    }
    const done = await run(() => api("/api/admin/community/levels", { method: "POST", body: JSON.stringify({ level: l.level, min_points: l.minPoints, name: l.name, badge: l.badge, perks }) }));
    if (!done) return;
    setOk(`等级 V${l.level} 已保存。`);
    await load();
  }

  async function adjustLevel(e: React.FormEvent) {
    e.preventDefault();
    if (!form.user_id.trim() || form.reason.trim().length < 2) return;
    const done = await run(() => api("/api/admin/community/levels/adjust", { method: "POST", body: JSON.stringify({ user_id: form.user_id.trim(), level: Number(form.level), reason: form.reason.trim() }) }));
    if (!done) return;
    setOk(`用户等级已手动调整为 V${form.level}（手动锁定，已记审计并通知用户）。`);
    setForm({ user_id: "", level: "5", reason: "" });
  }

  async function unlockAuto() {
    if (!form.user_id.trim() || form.reason.trim().length < 2) return;
    const done = await run(() => api("/api/admin/community/levels/adjust", { method: "POST", body: JSON.stringify({ user_id: form.user_id.trim(), level: null, reason: form.reason.trim() }) }));
    if (!done) return;
    setOk("已解除手动锁定，恢复按累计积分自动升级。");
    setForm({ user_id: "", level: "5", reason: "" });
  }

  if (missing) return <MissingApi apiPath="/api/admin/community/levels" onRetry={load} />;
  if (loading) return <div className="mt-6"><Section title="等级 V1–V10"><Table headers={["等级", "名称", "积分阈值", "徽章", "权益"]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      <Section title="等级 V1–V10（阈值、名称、徽章、权益均可改）" desc="升级唯一依据是累计积分；V5 及以上发帖不用审核（即使先审后发），违规照样下架、扣分、降级。权益以 JSON 对象保存。">
        {levels.length > 0 ? (
          <Table
            headers={["等级", "名称", "积分阈值", "徽章", "权益（JSON）", "操作"]}
            rows={levels.map((l) => [
              `V${l.level}`,
              <input key="n" value={l.name} onChange={(e) => setLevels(levels.map((x) => (x.level === l.level ? { ...x, name: e.target.value } : x)))} className="w-28 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100" />,
              <input key="t" type="number" value={l.minPoints} onChange={(e) => setLevels(levels.map((x) => (x.level === l.level ? { ...x, minPoints: Number(e.target.value) || 0 } : x)))} className="w-24 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100" />,
              <input key="b" value={l.badge} onChange={(e) => setLevels(levels.map((x) => (x.level === l.level ? { ...x, badge: e.target.value } : x)))} className="w-28 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100" placeholder="徽章名/图标" />,
              <input key="p" defaultValue={JSON.stringify(l.perks)} onBlur={(e) => setLevels(levels.map((x) => { if (x.level !== l.level) return x; try { return { ...x, perks: JSON.parse(e.target.value) as Record<string, unknown> }; } catch { return x; } }))} className="w-48 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-xs text-zinc-100" placeholder='{"dailyPostLimit": 10}' />,
              <Btn key="s" kind="subtle" onClick={() => void saveLevel(l, JSON.stringify(l.perks))}>保存</Btn>,
            ])}
          />
        ) : (
          <EmptyState title="暂无等级配置" desc="等级配置尚未建立（V1–V10）；接口返回空时不展示假阈值。" />
        )}
      </Section>
      <form className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-3" onSubmit={adjustLevel}>
        <Field label="用户 ID" value={form.user_id} onChange={(v) => setForm({ ...form, user_id: v })} required />
        <SelectField label="调整到等级" value={form.level} onChange={(v) => setForm({ ...form, level: v })} options={Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: `V${i + 1}` }))} />
        <Field label="原因（必填，记审计）" value={form.reason} onChange={(v) => setForm({ ...form, reason: v })} required />
        <div className="flex gap-2 sm:col-span-3">
          <Btn type="submit">手动升降级</Btn>
          <Btn kind="subtle" onClick={() => void unlockAuto()}>解除锁定恢复自动</Btn>
        </div>
      </form>
      <p className="mt-3 text-xs text-zinc-500">降级后失去对应特权（含免审）；降级记录进审计日志并通知用户。</p>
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
  const [users, setUsers] = useState<PageData<CommunityUser> | null>(null);
  const [q, setQ] = useState("");
  const [level, setLevel] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [missing, setMissing] = useState(false);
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
    if (r.missing) setMissing(true);
    else if (r.error) setLoadErr(r.error);
    else if (r.data) setUsers(r.data);
    setLoading(false);
  }, [page, q, level, status]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function banUser(u: CommunityUser) {
    const reason = window.prompt(`封禁用户 ${u.display_name || u.email || u.id} 的原因（必填，记审计并通知用户）：`);
    if (!reason || reason.trim().length < 2) return;
    const done = await run(() => api("/api/admin/community/bans", { method: "POST", body: JSON.stringify({ kind: "user", user_id: u.id, reason: reason.trim(), expires_at: null }) }));
    if (!done) return;
    setOk("用户已封禁（登录会话已吊销）。");
    await load();
  }

  async function showDetail(u: CommunityUser) {
    const d = await run(() => api<UserDetail>(`/api/admin/community/users/${u.id}`));
    if (d) setDetail(d);
  }

  if (missing) return <MissingApi apiPath="/api/admin/community/users" onRetry={load} />;
  if (loading) return <div className="mt-6"><Section title="社区用户"><Table headers={["用户", "等级", "积分", "发帖/评论", "状态", "注册时间", "操作"]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="min-w-52 flex-1"><SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="搜索用户昵称/邮箱…" /></div>
        <div className="w-36"><SelectField label="等级" value={level} onChange={(v) => { setLevel(v); setPage(1); }} options={[{ value: "", label: "全部等级" }, ...Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: `V${i + 1}` }))]} /></div>
        <div className="w-36"><SelectField label="状态" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: "", label: "全部" }, { value: "active", label: "正常" }, { value: "disabled", label: "禁用" }]} /></div>
      </div>
      <Section title={`社区用户（共 ${users?.total ?? 0} 人）`} desc="昵称、等级、积分、发帖数、评论数、注册时间、状态；点“详情”看积分明细、发帖/评论记录、封禁记录与签到。">
        {users && users.items.length > 0 ? (
          <Table
            headers={["用户", "等级", "积分", "发帖 / 评论", "状态", "注册时间", "操作"]}
            rows={users.items.map((u) => [
              <span key="u">{u.display_name || u.id}<span className="block text-xs text-zinc-500">{u.email || "—"}</span></span>,
              `V${u.level}`,
              `${u.points_total}（可用 ${u.points_available}）`,
              `${u.posts_count} / ${u.comments_count}`,
              <StatusPill key="s" text={u.banned ? "封禁中" : u.status === "active" ? "正常" : "禁用"} />,
              u.created_at.slice(0, 19).replace("T", " "),
              <span key="op" className="flex flex-wrap gap-2">
                <Btn kind="subtle" onClick={() => void showDetail(u)}>详情</Btn>
                {u.banned ? <span className="self-center text-xs text-zinc-500">已封禁</span> : <Btn kind="danger" onClick={() => void banUser(u)}>封禁</Btn>}
              </span>,
            ])}
          />
        ) : (
          <EmptyState title="暂无注册用户" desc="还没有前台注册用户。" />
        )}
      </Section>
      {users ? <Pager page={users.page} pages={users.pages} total={users.total} onPage={setPage} /> : null}

      {detail ? (
        <Section
          title={`用户详情：${detail.user.display_name || detail.user.id}`}
          desc={`等级 V${detail.level.level}（${detail.level.name}）· 注册于 ${detail.user.created_at.slice(0, 19).replace("T", " ")}`}
          actions={<Btn kind="ghost" onClick={() => setDetail(null)}>关闭</Btn>}
        >
          <div className="grid gap-4 bg-[#111a30] p-4 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-medium text-zinc-200">积分明细（最近 20 条）</p>
              {detail.ledger.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-zinc-400">
                  {detail.ledger.map((e, i) => (
                    <li key={i} className="flex gap-2"><span className={e.change_amount >= 0 ? "text-emerald-300" : "text-red-300"}>{e.change_amount >= 0 ? `+${e.change_amount}` : e.change_amount}</span><span className="flex-1 truncate">{e.reason}</span><span className="text-xs text-zinc-500">{e.created_at.slice(0, 10)}</span></li>
                  ))}
                </ul>
              ) : <p className="text-sm text-zinc-500">暂无积分明细。</p>}
              <p className="mt-4 mb-2 text-sm font-medium text-zinc-200">签到（最近 31 天）</p>
              {detail.checkins.length > 0 ? (
                <p className="text-sm text-zinc-400">共签到 {detail.checkins.length} 天，当前连续 {detail.checkins[0]?.streak ?? 0} 天。</p>
              ) : <p className="text-sm text-zinc-500">暂无签到记录。</p>}
              <p className="mt-4 mb-2 text-sm font-medium text-zinc-200">封禁记录</p>
              {detail.bans.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-zinc-400">
                  {detail.bans.map((b, i) => (
                    <li key={i}>{b.reason} · {b.revoked_at ? "已解封" : b.expires_at ? `至 ${b.expires_at.slice(0, 10)}` : "永久"}</li>
                  ))}
                </ul>
              ) : <p className="text-sm text-zinc-500">暂无封禁记录。</p>}
            </div>
            <div>
              <p className="mb-2 text-sm font-medium text-zinc-200">发帖记录（最近 20 条）</p>
              {detail.posts.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-zinc-400">
                  {detail.posts.map((p) => (
                    <li key={p.id} className="flex gap-2"><span className="flex-1 truncate">{p.title}</span><StatusPill text={p.status} /><span className="text-xs text-zinc-500">{p.views_count} 浏览</span></li>
                  ))}
                </ul>
              ) : <p className="text-sm text-zinc-500">暂无发帖记录。</p>}
              <p className="mt-4 mb-2 text-sm font-medium text-zinc-200">评论记录（最近 20 条）</p>
              {detail.comments.length > 0 ? (
                <ul className="space-y-1.5 text-sm text-zinc-400">
                  {detail.comments.map((c) => (
                    <li key={c.id} className="truncate">{c.body}</li>
                  ))}
                </ul>
              ) : <p className="text-sm text-zinc-500">暂无评论记录。</p>}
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

function CategoriesTab({ run, setOk }: { run: RunFn; setOk: (s: string) => void }) {
  const [items, setItems] = useState<AdminCategory[] | null>(null);
  const [missing, setMissing] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<CategoryForm | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminCategory | null>(null);
  // F2 G3：分类新增/编辑表单打开时离开提醒。
  useDirtyGuard(form !== null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    const r = await crossApi<{ items: AdminCategory[] }>("/api/admin/community/categories");
    if (r.missing) setMissing(true);
    else if (r.error) setLoadErr(r.error);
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
      setOk(`已新建分类 ${done.category.slug}（${done.category.name_zh} / ${done.category.name_en} / ${done.category.name_ru}），前台导航与发帖表单即时生效。`);
    } else {
      const done = await run(() =>
        api<{ category: AdminCategory }>(`/api/admin/community/categories/${encodeURIComponent(f.slug)}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        }),
      );
      if (!done) return;
      setOk(`分类 ${done.category.slug} 已保存（${done.category.name_zh} / ${done.category.name_en} / ${done.category.name_ru}），前台即时生效。`);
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
    setOk(`分类 ${c.slug} 已${active ? "启用" : "隐藏"}${active ? "，前台导航恢复显示。" : "，前台导航不再显示，已有帖子不受影响。"}`);
    await load();
  }

  async function removeCategory(c: AdminCategory) {
    const done = await run(() =>
      api<{ deleted: string }>(`/api/admin/community/categories/${encodeURIComponent(c.slug)}`, { method: "DELETE" }),
    );
    setConfirmDelete(null);
    if (!done) return;
    setOk(`已删除分类 ${done.deleted}。`);
    await load();
  }

  if (missing) return <MissingApi apiPath="/api/admin/community/categories" onRetry={load} />;
  if (loading) return <div className="mt-6"><Section title="分类列表"><Table headers={["slug", "中文名", "英文名", "排序", "状态", "帖子数", "操作"]} rows={[]} loading /></Section></div>;
  if (loadErr) return <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>;

  return (
    <div>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Btn onClick={() => setForm({ mode: "create", slug: "", nameZh: "", nameEn: "", nameRu: "", sortOrder: String((items?.length ?? 0)), active: true })}>+ 新建分类</Btn>
        <p className="text-xs text-zinc-500">slug 创建后不可改（帖子存的就是 slug）；home 为聚合分类，不可删除；仍有帖子的分类不可删除，可先隐藏——已有帖子不受影响。</p>
      </div>

      {form ? (
        <Section title={form.mode === "create" ? "新建分类" : `编辑分类 ${form.slug}`}>
          <div className="p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="slug（标识）"
                value={form.slug}
                onChange={(v) => setForm({ ...form, slug: v })}
                placeholder="例如 events"
                required
                hint={form.mode === "edit" ? "slug 创建后不可改" : "1–30 位小写字母、数字或连字符"}
              />
              <Field label="排序" type="number" value={form.sortOrder} onChange={(v) => setForm({ ...form, sortOrder: v })} hint="数字越小越靠前" />
              <Field label="中文名" value={form.nameZh} onChange={(v) => setForm({ ...form, nameZh: v })} placeholder="例如 活动专区" required />
              <Field label="英文名" value={form.nameEn} onChange={(v) => setForm({ ...form, nameEn: v })} placeholder="例如 Events" required />
              <Field label="俄语名" value={form.nameRu} onChange={(v) => setForm({ ...form, nameRu: v })} placeholder="例如 Скидки и акции" hint="俄语名需母语者复核；留空时 /ru 页回退显示英文名" />
              <div className="flex items-end pb-2">
                <Toggle label="前台显示" checked={form.active} onChange={(v) => setForm({ ...form, active: v })} />
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <Btn onClick={() => void saveForm(form)}>保存</Btn>
              <Btn kind="ghost" onClick={() => setForm(null)}>取消</Btn>
            </div>
          </div>
        </Section>
      ) : null}

      <Section title={`分类（共 ${items?.length ?? 0} 个）`} desc="前台社区分类导航与发帖表单均按此表渲染；改名、排序、显隐保存后立即生效，无需重新部署。">
        {items && items.length > 0 ? (
          <Table
            headers={["slug", "中文名", "英文名", "俄语名", "排序", "状态", "帖子数", "操作"]}
            rows={items.map((c) => [
              <code key="s" className="text-sm text-zinc-100">{c.slug}</code>,
              c.name_zh,
              c.name_en,
              c.name_ru || "—",
              String(c.sort_order),
              <StatusPill key="st" text={c.active ? "启用" : "隐藏"} />,
              String(c.posts_count),
              <span key="op" className="flex flex-wrap items-center gap-2">
                <Btn kind="subtle" onClick={() => setForm({ mode: "edit", slug: c.slug, nameZh: c.name_zh, nameEn: c.name_en, nameRu: c.name_ru ?? "", sortOrder: String(c.sort_order), active: c.active })}>编辑</Btn>
                <Toggle label="显示" checked={c.active} onChange={(v) => void toggleActive(c, v)} />
                {c.slug === "home" ? (
                  <span className="text-xs text-zinc-500">聚合分类，不可删除</span>
                ) : (
                  <Btn kind="danger" onClick={() => setConfirmDelete(c)}>删除</Btn>
                )}
              </span>,
            ])}
          />
        ) : (
          <EmptyState title="暂无分类" desc="分类表为空时前台回退到内置默认分类；新建分类后即按后台配置渲染。" />
        )}
      </Section>

      <ConfirmDialog
        open={confirmDelete !== null}
        title={`删除分类 ${confirmDelete?.slug ?? ""}？`}
        desc={confirmDelete ? `将删除分类“${confirmDelete.name_zh} / ${confirmDelete.name_en}”。${confirmDelete.posts_count > 0 ? `该分类下还有 ${confirmDelete.posts_count} 条帖子，服务端会拒绝删除（请先隐藏分类）；` : ""}帖子本身不会被删除，删除后不可恢复。` : ""}
        confirmLabel="确认删除"
        onConfirm={() => { if (confirmDelete) void removeCategory(confirmDelete); }}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
