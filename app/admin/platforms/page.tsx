"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, Btn, Check, Err, Field, Area, isHttpUrl, Ok, Pager, SearchInput, SelectField, useDirtyGuard, useErr, downloadCsv, parseCsv, type PageData } from "../client";
import { getLogoEntry, logoNeedsLightChip, logoNeedsTextChip, resolveLogoPath } from "@/lib/logo-manifest";
import LogoTextChip from "@/components/LogoTextChip";
import { IS_STAGING_BUILD } from "@/lib/staging";
import { Card, ConfirmDialog, EmptyState, ErrorState, PageHead, Section, SkeletonCards, SkeletonTable, StatusPill, Table, Tabs } from "../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface Platform {
  id: string; slug: string; name: string; brand_name: string; category: string;
  tagline: string; description: string; official_url: string; affiliate_url: string;
  backup_url: string; brand_color: string; brand_color_verified?: number; logo_path: string; logo_kind: string; logo_source: string;
  logo_path_prev?: string; is_adult?: number; featured: number;
  sort_order: number; active: number; deleted_at: string | null;
  views?: number; hotness?: number; displayClicks?: number; manualCounts?: string[];
}
interface Category { slug: string; name: string; description: string; sort_order: number; active: number; platform_count: number }
/** Fun Web 子类目（H 组，2026-11-27，migration-019）。 */
interface FunSub { id: string; slug: string; name: string; sort_order: number; active: number; platform_count: number; names: Record<string, string>; missing_locales: string[]; assigned?: number }

const EMPTY = {
  slug: "", name: "", brand_name: "", category: "cex", tagline: "", description: "",
  official_url: "", affiliate_url: "", backup_url: "", brand_color: "#7C5CFF",
  // F3（C6）：品牌色已核实标记（migration-029）；默认未核实，须从官方 Logo 资产核实后勾选。
  brand_color_verified: false,
  logo_path: "", logo_kind: "jb8", logo_source: "", sort_order: "", featured: false, active: true,
  // migration-015：成人内容标记（前台 18+ 徽章与成人合规区以此为准）。
  is_adult: false,
};

/** 平台管理：真实 CRUD、分类管理、批量操作、软删除/恢复、排序冲突自动顺移（服务端）。 */
export default function AdminPlatformsPage() {
  const router = useRouter();
  const t = getAdminDict(resolveAdminLocale()).platforms;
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
  /** 未保存离开提醒（E 组）：主表单快照对比；子类目归属另计快照。 */
  const [formSnapshot, setFormSnapshot] = useState(EMPTY);
  const [subAssignSnapshot, setSubAssignSnapshot] = useState<string[]>([]);
  const [okMsg, setOkMsg] = useState("");
  const { err, setErr, run } = useErr();
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [catForm, setCatForm] = useState({ slug: "", name: "", description: "", sort_order: "" });
  /** F1（N03）：分类“改名 / 翻译”编辑面板。D1 name/description 列可为纯文本或
   * locale→文本 JSON 对象；本页为客户端组件，解析/编码用下方同款本地
   * 工具（与 lib/categories.ts 同口径），不直接引 lib/categories 以免把
   * 9 份词典 JSON 打进客户端包。 */
  const [catEdit, setCatEdit] = useState<{ cat: Category; locale: string; names: Record<string, string>; descriptions: Record<string, string>; sort_order: string; active: boolean } | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "platform" | "category" | "subcategory"; id: string; title: string; desc: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  /** Fun Web 子类目（H 组）：列表、新增表单、改名/翻译编辑面板、平台归属勾选。 */
  const [subs, setSubs] = useState<FunSub[]>([]);
  const [subMigrationMissing, setSubMigrationMissing] = useState(false);
  const [subForm, setSubForm] = useState<{ slug: string; name: string; sort_order: string; names: Record<string, string> }>({ slug: "", name: "", sort_order: "", names: {} });
  const [subEdit, setSubEdit] = useState<{ sub: FunSub; locale: string; name: string; sort_order: string; active: boolean; names: Record<string, string> } | null>(null);
  const [subAssign, setSubAssign] = useState<string[]>([]);

  interface RatingState {
    platform: { id: string; slug: string; name: string };
    manual: { manual_rating: number; reason: string; admin_id: string; created_at: string } | null;
    autoRating: number | null;
    defaultRating: number;
    defaultReviewCount: number;
    defaultStars5: number | null;
    defaultStars4: number | null;
    defaultStars3: number | null;
    defaultStars2: number | null;
    defaultStars1: number | null;
    reviewCount: number;
    displayReviewCount: number;
    effectiveRating: number | null;
    lockedManual: boolean;
    history: Array<{ id: string; manual_rating: number; reason: string; admin_id: string; active: number; created_at: string; reverted_at: string | null }>;
  }
  const [rating, setRating] = useState<RatingState | null>(null);
  const [ratingForm, setRatingForm] = useState({ value: "", reason: "" });
  const [defaultForm, setDefaultForm] = useState({ value: "", count: "", reason: "", stars5: "", stars4: "", stars3: "", stars2: "", stars1: "" });

  /** 展示数据手动调整（用户追加需求 2026-11-26）：浏览量/热度/展示点击数可手动改值并锁定，改回自动在“数据调整”页。 */
  const [counts, setCounts] = useState<{ platform: Platform } | null>(null);
  const [countsForm, setCountsForm] = useState({ views: "", hotness: "", clicks: "", reason: "" });

  /** 按语言翻译（后台深化 2026-11-26）：简介 / 官方与推广链接按语言编辑，保存进 D1。 */
  interface TranslationRow {
    platform_id: string; locale: string; name: string; tagline: string; description: string;
    official_url: string; affiliate_url: string; backup_url: string; status: string; reviewed: number; updated_at: string;
  }
  const TR_LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"] as const;

  /** F1（N03）：分类名/描述的 locale→文本 JSON 解析（与 lib/categories.ts 同款）。 */
  function parseLocaleJson(value: string): Record<string, string> | null {
    const trimmed = value.trim();
    if (!trimmed.startsWith("{")) return null;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === "string" && v.trim()) out[k] = v.trim();
      }
      return out;
    } catch {
      return null;
    }
  }
  /** F1（N03）：各语言名编码回 D1 TEXT 列——只剩一种语言存纯文本，多语言存 JSON 对象。 */
  function encodeLocalizedText(names: Record<string, string>): string {
    const entries: Array<[string, string]> = [];
    for (const locale of TR_LOCALES) {
      const v = names[locale];
      if (typeof v === "string" && v.trim()) entries.push([locale, v.trim()]);
    }
    if (entries.length === 0) return "";
    if (entries.length === 1) return entries[0][1];
    return JSON.stringify(Object.fromEntries(entries));
  }
  /** F1（N03）：纯文本值落到编辑面板的初始语言——含中文字符 → zh-CN，否则 en（历史种子名如 "CEX" 为英文、描述为中文）。 */
  function seedLocalized(value: string): Record<string, string> {
    const obj = parseLocaleJson(value);
    if (obj) return { ...obj };
    const trimmed = value.trim();
    if (!trimmed) return {};
    return /[\u3400-\u9fff]/.test(trimmed) ? { "zh-CN": trimmed } : { en: trimmed };
  }
  /** F1（N03）：管理后台列表显示用名——JSON 取 zh-CN → en → 首值，纯文本直接返回，永不为空。 */
  function catDisplayName(c: Category): string {
    const obj = parseLocaleJson(c.name);
    if (!obj) return c.name || c.slug;
    return obj["zh-CN"] ?? obj.en ?? Object.values(obj)[0] ?? c.slug;
  }
  const [tr, setTr] = useState<{ platform: Platform; items: TranslationRow[]; completeness: { allComplete: boolean; warnings: string[] } | null } | null>(null);
  const [trLocale, setTrLocale] = useState<string>("zh-CN");
  const [trForm, setTrForm] = useState({ name: "", tagline: "", description: "", official_url: "", affiliate_url: "", backup_url: "", status: "draft" });

  async function loadTranslations(p: Platform, loc = "zh-CN") {
    const d = await run(() => api<{ items: TranslationRow[]; completeness: { allComplete: boolean; warnings: string[] } }>(`/api/admin/platforms/${p.id}/translations`));
    if (!d) return;
    setTr({ platform: p, items: d.items, completeness: d.completeness });
    setTrLocale(loc);
    const row = d.items.find((r) => r.locale === loc);
    setTrForm(row
      ? { name: row.name, tagline: row.tagline, description: row.description, official_url: row.official_url, affiliate_url: row.affiliate_url, backup_url: row.backup_url, status: row.status }
      : { name: p.name, tagline: p.tagline, description: p.description, official_url: "", affiliate_url: "", backup_url: "", status: "draft" });
  }

  async function saveTranslation(e: React.FormEvent) {
    e.preventDefault();
    if (!tr) return;
    const saved = await run(() => api<{ completeness: { allComplete: boolean; warnings: string[] } }>(`/api/admin/platforms/${tr.platform.id}/translations`, {
      method: "PUT",
      body: JSON.stringify({ locale: trLocale, ...trForm }),
    }));
    if (!saved) return;
    setOkMsg(t.trSaved(tr.platform.name, trLocale, trForm.status === "published"));
    await loadTranslations(tr.platform, trLocale);
  }

  function openCounts(p: Platform) {
    setCounts({ platform: p });
    setCountsForm({ views: String(p.views ?? 0), hotness: String(p.hotness ?? 0), clicks: String(p.displayClicks ?? 0), reason: "" });
  }

  async function saveCounts() {
    if (!counts) return;
    if (countsForm.reason.trim().length < 2) { window.alert(t.countsReasonRequired); return; }
    const current = { views: counts.platform.views ?? 0, hotness: counts.platform.hotness ?? 0, clicks: counts.platform.displayClicks ?? 0 };
    const changed = (Object.keys(current) as Array<keyof typeof current>).filter((f) => {
      const v = Number(countsForm[f]);
      return countsForm[f] !== "" && Number.isInteger(v) && v >= 0 && v !== current[f];
    });
    if (changed.length === 0) { setCounts(null); return; }
    for (const f of changed) {
      const done = await run(() => api("/api/admin/display-overrides", {
        method: "POST",
        body: JSON.stringify({ entity_type: "platform", entity_id: counts.platform.slug, field: f, value: Number(countsForm[f]), reason: countsForm.reason.trim() }),
      }));
      if (!done) return;
    }
    setOkMsg(t.countsUpdated(counts.platform.name, changed.join("、")));
    setCounts(null);
    await load();
  }

  /** 打标签（C 组，2026-11-27，migration-016）：行内「标签」入口打开的复选框对话框。 */
  interface TagOption {
    id: string; slug: string; sortOrder: number; active: boolean;
    names: Record<string, string>; usageCount: number; platformSlugs: string[];
  }
  const [tagDlg, setTagDlg] = useState<{ platform: Platform; tags: TagOption[]; assigned: string[] } | null>(null);
  const [tagAssign, setTagAssign] = useState<string[]>([]);

  async function loadTags(p: Platform) {
    const d = await run(() => api<{ platform: { slug: string }; tags: TagOption[]; assigned: string[] }>(`/api/admin/platforms/${p.id}/tags`));
    if (!d) return;
    setTagDlg({ platform: p, tags: d.tags, assigned: d.assigned });
    setTagAssign(d.assigned);
  }

  async function saveTags() {
    if (!tagDlg) return;
    const saved = await run(() => api(`/api/admin/platforms/${tagDlg.platform.id}/tags`, {
      method: "PUT",
      body: JSON.stringify({ tagIds: tagAssign }),
    }));
    if (!saved) return;
    setOkMsg(t.tagsUpdated(tagDlg.platform.name));
    setTagDlg(null);
  }

  /** 未保存离开提醒（E 组）：主表单（快照对比，含子类目归属）与标签对话框。 */
  const formDirty = showForm && (JSON.stringify(form) !== JSON.stringify(formSnapshot)
    || JSON.stringify([...subAssign].sort()) !== JSON.stringify([...subAssignSnapshot].sort()));
  const tagDirty = !!tagDlg && JSON.stringify([...tagAssign].sort()) !== JSON.stringify([...tagDlg.assigned].sort());
  useDirtyGuard(formDirty || tagDirty);

  function closeTagDlg() {
    if (tagDirty && !window.confirm(t.tagConfirmClose)) return;
    setTagDlg(null);
  }

  function cancelForm() {
    if (formDirty && !window.confirm(t.formConfirmCancel)) return;
    setShowForm(false);
  }

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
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
      // 子类目表不存在（migration-019 未应用）时不阻塞整页：只提示先应用迁移。
      try {
        const s = await api<{ items: FunSub[]; migration_missing?: boolean }>("/api/admin/fun-web-subcategories");
        setSubs(s.items ?? []);
        setSubMigrationMissing(!!s.migration_missing);
      } catch {
        setSubs([]);
      }
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [page, q, category, status, deleted, t.loadFailed]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Logo 回滚（F 组 2026-11-27，migration-013）：上一地址只由详情接口返回（列表接口不含该列）。 */
  const [logoPrev, setLogoPrev] = useState("");
  /** Logo 替换轮 B 组：每品牌独立上传状态（上传到 R2，purpose=logo）。 */
  const [logoUploading, setLogoUploading] = useState(false);
  /** Logo 上传：文件进 R2（/api/uploads，purpose=logo），返回的站内地址填入
   * Logo 地址栏；仍须点「保存」才写入 D1（staging 上保存被只读 guard 拦截）。
   * 上传本身写 R2 + uploads 表，staging 上同样禁用（先判 IS_STAGING_BUILD）。 */
  async function uploadLogo(file: File) {
    if (IS_STAGING_BUILD) { setErr(t.stagingUploadDisabled); return; }
    if (!file.type.startsWith("image/")) { setErr(t.onlyImages); return; }
    setLogoUploading(true);
    try {
      const fd = new FormData();
      fd.append("purpose", "logo");
      fd.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; data?: { upload?: { url?: string } }; error?: { message?: string } };
      if (!res.ok || body.ok === false || !body.data?.upload?.url) {
        throw new Error(body.error?.message ?? t.uploadFailed(res.status));
      }
      setForm((f) => ({ ...f, logo_path: String(body.data?.upload?.url ?? "") }));
      setOkMsg(t.logoUploaded);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t.uploadFailedRetry);
    } finally {
      setLogoUploading(false);
    }
  }
  async function refreshLogoFromDetail(id: string) {
    try {
      const d = await api<{ logo_path: string; logo_kind: string; logo_source: string; logo_path_prev?: string }>(`/api/admin/platforms/${id}`);
      setForm((f) => ({ ...f, logo_path: d.logo_path ?? f.logo_path, logo_kind: d.logo_kind ?? f.logo_kind, logo_source: d.logo_source ?? f.logo_source }));
      setLogoPrev(typeof d.logo_path_prev === "string" ? d.logo_path_prev : "");
    } catch { setLogoPrev(""); }
  }
  async function rollbackLogo() {
    if (!editingId) return;
    if (!window.confirm(t.rollbackConfirm(logoPrev))) return;
    const done = await run(() => api(`/api/admin/platforms/${editingId}/logo-rollback`, { method: "POST" }));
    if (!done) return;
    setOkMsg(t.logoRolledBack);
    await load();
    await refreshLogoFromDetail(editingId);
  }

  /** 详情三区编辑（F 组 2026-11-27，migration-012）：参与条件 / 操作指引 / 风险披露。 */
  interface DetailSectionRow {
    id: string; platform_id: string; locale: string; section: string;
    title: string | null; body: string; sort_order: number; status: string; expires_at: string | null; updated_at: string;
  }
  const DS_SECTIONS = [
    { value: "eligibility", label: t.dsSectionLabels.eligibility },
    { value: "guide", label: t.dsSectionLabels.guide },
    { value: "risk", label: t.dsSectionLabels.risk },
  ] as const;
  const [ds, setDs] = useState<{ platform: Platform; items: DetailSectionRow[] } | null>(null);
  const [dsLocale, setDsLocale] = useState<string>("zh-CN");
  const [dsSection, setDsSection] = useState<string>("eligibility");
  const [dsForm, setDsForm] = useState({ title: "", body: "", sort_order: "0", status: "published", expires_at: "" });

  function dsFill(items: DetailSectionRow[], locale: string, section: string) {
    const row = items.find((r) => r.locale === locale && r.section === section);
    setDsForm(row
      ? { title: row.title ?? "", body: row.body, sort_order: String(row.sort_order), status: row.status, expires_at: row.expires_at ?? "" }
      : { title: "", body: "", sort_order: "0", status: "published", expires_at: "" });
  }

  async function loadDetailSections(p: Platform, locale = "zh-CN", section = "eligibility") {
    const d = await run(() => api<{ items: DetailSectionRow[] }>(`/api/admin/platforms/${p.id}/detail-sections`));
    if (!d) return;
    setDs({ platform: p, items: d.items });
    setDsLocale(locale);
    setDsSection(section);
    dsFill(d.items, locale, section);
  }

  async function saveDetailSection(e: React.FormEvent) {
    e.preventDefault();
    if (!ds) return;
    if (!dsForm.body.trim()) { setErr(t.dsBodyRequired); return; }
    const saved = await run(() => api(`/api/admin/platforms/${ds.platform.id}/detail-sections`, {
      method: "POST",
      body: JSON.stringify({ locale: dsLocale, section: dsSection, title: dsForm.title, body: dsForm.body, sort_order: Number(dsForm.sort_order) || 0, status: dsForm.status, expires_at: dsForm.expires_at || "" }),
    }));
    if (!saved) return;
    setOkMsg(t.dsSaved(ds.platform.name, dsLocale, DS_SECTIONS.find((s) => s.value === dsSection)?.label ?? dsSection, dsForm.status === "published"));
    await loadDetailSections(ds.platform, dsLocale, dsSection);
  }

  async function deleteDetailSection(row: DetailSectionRow) {
    if (!ds) return;
    if (!window.confirm(t.dsDeleteConfirm(ds.platform.name, row.locale, DS_SECTIONS.find((s) => s.value === row.section)?.label ?? row.section))) return;
    const done = await run(() => api(`/api/admin/platforms/${ds.platform.id}/detail-sections/${row.id}`, { method: "DELETE" }));
    if (!done) return;
    setOkMsg(t.dsDeleted);
    await loadDetailSections(ds.platform, dsLocale, dsSection);
  }

  /** 子面板未保存提醒（B 组，2026-12-01，审计 §2 标准5）：评分 / 展示数据 /
   * 翻译 / 详情三区 / 分类改名 / 子类目改名各面板关闭时先确认。各面板 dirty
   * 以打开时载入的基线为准（与各 load/open 函数填入表单的初值同口径）。 */
  const starStr = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));
  const ratingDirty = !!rating && (
    ratingForm.value !== (rating.manual ? String(rating.manual.manual_rating) : "") ||
    ratingForm.reason !== "" ||
    defaultForm.value !== String(rating.defaultRating ?? 5) ||
    defaultForm.count !== String(rating.defaultReviewCount ?? 10) ||
    defaultForm.reason !== "" ||
    defaultForm.stars5 !== starStr(rating.defaultStars5) ||
    defaultForm.stars4 !== starStr(rating.defaultStars4) ||
    defaultForm.stars3 !== starStr(rating.defaultStars3) ||
    defaultForm.stars2 !== starStr(rating.defaultStars2) ||
    defaultForm.stars1 !== starStr(rating.defaultStars1));
  const { guard: ratingGuard, discardDialog: ratingDiscard } = useDirtyGuard(ratingDirty);
  const countsDirty = !!counts && (
    countsForm.views !== String(counts.platform.views ?? 0) ||
    countsForm.hotness !== String(counts.platform.hotness ?? 0) ||
    countsForm.clicks !== String(counts.platform.displayClicks ?? 0) ||
    countsForm.reason !== "");
  const { guard: countsGuard, discardDialog: countsDiscard } = useDirtyGuard(countsDirty);
  const trRow = tr ? tr.items.find((r) => r.locale === trLocale) : null;
  const trBaseline = tr
    ? trRow
      ? { name: trRow.name, tagline: trRow.tagline, description: trRow.description, official_url: trRow.official_url, affiliate_url: trRow.affiliate_url, backup_url: trRow.backup_url, status: trRow.status }
      : { name: tr.platform.name, tagline: tr.platform.tagline, description: tr.platform.description, official_url: "", affiliate_url: "", backup_url: "", status: "draft" }
    : null;
  const trDirty = !!tr && !!trBaseline && JSON.stringify(trForm) !== JSON.stringify(trBaseline);
  const { guard: trGuard, discardDialog: trDiscard } = useDirtyGuard(trDirty);
  const dsRow = ds ? ds.items.find((r) => r.locale === dsLocale && r.section === dsSection) : null;
  const dsBaseline = ds
    ? dsRow
      ? { title: dsRow.title ?? "", body: dsRow.body, sort_order: String(dsRow.sort_order), status: dsRow.status, expires_at: dsRow.expires_at ?? "" }
      : { title: "", body: "", sort_order: "0", status: "published", expires_at: "" }
    : null;
  const dsDirty = !!ds && !!dsBaseline && JSON.stringify(dsForm) !== JSON.stringify(dsBaseline);
  const { guard: dsGuard, discardDialog: dsDiscard } = useDirtyGuard(dsDirty);
  const catEditDirty = !!catEdit && (
    JSON.stringify(catEdit.names) !== JSON.stringify(seedLocalized(catEdit.cat.name)) ||
    JSON.stringify(catEdit.descriptions) !== JSON.stringify(seedLocalized(catEdit.cat.description)) ||
    catEdit.sort_order !== String(catEdit.cat.sort_order) ||
    catEdit.active !== (catEdit.cat.active === 1));
  const { guard: catEditGuard, discardDialog: catEditDiscard } = useDirtyGuard(catEditDirty);
  const subEditDirty = !!subEdit && (
    subEdit.name !== subEdit.sub.name ||
    subEdit.sort_order !== String(subEdit.sub.sort_order) ||
    subEdit.active !== (subEdit.sub.active === 1) ||
    JSON.stringify(subEdit.names) !== JSON.stringify(subEdit.sub.names));
  const { guard: subEditGuard, discardDialog: subEditDiscard } = useDirtyGuard(subEditDirty);

  function startCreate() {
    setForm(EMPTY);
    setFormSnapshot(EMPTY);
    setSubAssignSnapshot([]);
    setEditingId(null);
    setShowForm(true);
    setOkMsg("");
    setLogoPrev("");
    setSubAssign([]);
  }
  function startEdit(p: Platform) {
    const nextForm = {
      slug: p.slug, name: p.name, brand_name: p.brand_name, category: p.category,
      tagline: p.tagline, description: p.description, official_url: p.official_url,
      affiliate_url: p.affiliate_url, backup_url: p.backup_url, brand_color: p.brand_color,
      // F3（C6）：旧库行无该键时按未核实处理。
      brand_color_verified: p.brand_color_verified === 1,
      logo_path: p.logo_path, logo_kind: p.logo_kind, logo_source: p.logo_source,
      // 旧库行无 is_adult 键时按旧口径回退（fun-web 即成人）。
      is_adult: p.is_adult === undefined ? p.category === "fun-web" : p.is_adult === 1,
      sort_order: String(p.sort_order), featured: p.featured === 1, active: p.active === 1,
    };
    setForm(nextForm);
    setFormSnapshot(nextForm);
    setEditingId(p.id);
    setShowForm(true);
    setOkMsg("");
    setLogoPrev("");
    void refreshLogoFromDetail(p.id);
    // Fun Web 平台：读当前所属子类目，供表单勾选；其它分类不挂子类目。
    if (p.category === "fun-web") {
      void (async () => {
        try {
          const d = await api<{ items: FunSub[] }>(`/api/admin/fun-web-subcategories?platform_id=${p.id}`);
          const assigned = d.items.filter((x) => x.assigned === 1).map((x) => x.id);
          setSubAssign(assigned);
          setSubAssignSnapshot(assigned);
        } catch {
          setSubAssign([]);
          setSubAssignSnapshot([]);
        }
      })();
    } else {
      setSubAssign([]);
      setSubAssignSnapshot([]);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    // Staging 只读展示：保存拦截（后台 api() 亦拦截，双保险）。
    if (IS_STAGING_BUILD) { setErr(t.stagingSaveDisabled); return; }
    if (form.logo_path && !isHttpUrl(form.logo_path) && !form.logo_path.startsWith("/")) { setErr(t.logoUrlErr); return; }
    if (form.logo_kind === "official" && !form.logo_source.trim()) { setErr(t.logoOfficialSourceRequired); return; }
    if (form.logo_kind === "user" && !form.logo_source.trim()) { setErr(t.logoUserSourceRequired); return; }
    const payload = { ...form, sort_order: form.sort_order ? Number(form.sort_order) : undefined };
    const saved = await run(async () => {
      if (editingId) return api<Platform>(`/api/admin/platforms/${editingId}`, { method: "PATCH", body: JSON.stringify(payload) });
      return api<Platform>("/api/admin/platforms", { method: "POST", body: JSON.stringify(payload) });
    });
    if (!saved) return; // 失败时表单保留输入并显示错误
    // Fun Web 平台：保存归属（失败时表单保留，可重试；平台本身已保存）。
    if (form.category === "fun-web") {
      const assigned = await run(() => api("/api/admin/fun-web-subcategories/assign", {
        method: "POST",
        body: JSON.stringify({ platform_id: saved.id, subcategory_ids: subAssign }),
      }));
      if (!assigned) return;
    }
    setOkMsg(editingId ? t.platformUpdated : t.platformCreated);
    setShowForm(false);
    await load();
  }

  async function askRemove(p: Platform) {
    const detail = await run(() => api<{ references: { affiliateEvents: number; translations: number } }>(`/api/admin/platforms/${p.id}`));
    if (!detail) return;
    const refs = detail.references;
    setConfirm({
      kind: "platform",
      id: p.id,
      title: t.deletePlatformTitle(p.name),
      desc: t.deletePlatformDesc(refs.affiliateEvents, refs.translations),
    });
  }

  async function doConfirm() {
    if (!confirm) return;
    const c = confirm;
    setConfirm(null);
    if (c.kind === "platform") {
      await run(async () => {
        await api(`/api/admin/platforms/${c.id}`, { method: "DELETE" });
        setOkMsg(t.platformDeleted);
        await load();
      });
    } else if (c.kind === "category") {
      await run(async () => {
        await api(`/api/admin/platform-categories/${c.id}`, { method: "DELETE" });
        setOkMsg(t.categoryDeleted);
        await load();
      });
    } else {
      await run(async () => {
        await api(`/api/admin/fun-web-subcategories/${c.id}`, { method: "DELETE" });
        setOkMsg(t.subDeleted);
        await load();
      });
    }
  }

  async function restore(id: string) {
    await run(async () => {
      await api(`/api/admin/platforms/${id}/restore`, { method: "POST" });
      setOkMsg(t.platformRestored);
      await load();
    });
  }

  async function batch(action: string) {
    if (selected.length === 0) { setErr(t.batchSelectFirst); return; }
    if ((action === "disable" || action === "archive") && !window.confirm(t.batchConfirm(action === "disable" ? t.batchDisableWord : t.batchArchiveWord, selected.length))) return;
    const r = await run(() => api<{ results: Array<{ ok: boolean }>; succeeded: number; failed: number }>("/api/admin/platforms/batch", {
      method: "POST", body: JSON.stringify({ ids: selected, action }),
    }));
    if (!r) return;
    setOkMsg(t.batchDone(r.succeeded, r.failed));
    await load();
  }

  /** 总体评分调整（V3.8 第 2 节）：须填原因、记审计；手动分锁定直到改回自动；前台绝不显示任何标识。 */
  async function loadRating(p: Platform) {
    const r = await run(() => api<RatingState>(`/api/admin/platforms/${p.id}/rating`));
    if (!r) return;
    setRating(r);
    setRatingForm({ value: r.manual ? String(r.manual.manual_rating) : "", reason: "" });
    setDefaultForm({ value: String(r.defaultRating ?? 5), count: String(r.defaultReviewCount ?? 10), reason: "", stars5: r.defaultStars5 === null || r.defaultStars5 === undefined ? "" : String(r.defaultStars5), stars4: r.defaultStars4 === null || r.defaultStars4 === undefined ? "" : String(r.defaultStars4), stars3: r.defaultStars3 === null || r.defaultStars3 === undefined ? "" : String(r.defaultStars3), stars2: r.defaultStars2 === null || r.defaultStars2 === undefined ? "" : String(r.defaultStars2), stars1: r.defaultStars1 === null || r.defaultStars1 === undefined ? "" : String(r.defaultStars1) });
  }

  async function saveRating() {
    if (!rating) return;
    const v = Number(ratingForm.value);
    if (!Number.isFinite(v) || v < 0 || v > 5) { setErr(t.ratingRangeErr); return; }
    if (ratingForm.reason.trim().length < 2) { setErr(t.ratingReasonErr); return; }
    const saved = await run(() => api(`/api/admin/platforms/${rating.platform.id}/rating`, { method: "POST", body: JSON.stringify({ rating: v, reason: ratingForm.reason.trim() }) }));
    if (!saved) return;
    setOkMsg(t.ratingSaved(rating.platform.name, t.points(v.toFixed(1))));
    await loadRating({ ...rating.platform, category: "", tagline: "", description: "", official_url: "", affiliate_url: "", backup_url: "", brand_color: "", logo_path: "", logo_kind: "jb8", logo_source: "", featured: 0, sort_order: 0, active: 1, deleted_at: null, brand_name: "" } as Platform);
  }

  /** 默认评分与默认评价数（方案 A，2026-11-30，35 人模拟评分）：真实评价 <5 条时
   * 前台显示该分与该条数（优先 7 家 4.8 分 / 35 条、其余 4.5 分 / 35 条）；
   * 有 ≥5 条真实评价后自动计算接管。两项可一起改，须填原因，记审计。
   * 显式默认星数（migration-050，W-D 方案 A）：5 档星数都填时总和必须 = 35，
   * 评分与条数按星数推导写入（30×5★+3×4★+1×3★+1×2★+0×1★ → 4.8 分 / 35 条；
   * 24×5★+7×4★+2×3★+1×2★+1×1★ → 4.5 分 / 35 条），分布直接取显式星数；
   * 只改评分/条数而不填星数时清除已存星数，改回按分拆分布。 */
  async function saveDefaultRating() {
    if (!rating) return;
    const v = Number(defaultForm.value);
    const c = Number(defaultForm.count);
    if (!Number.isFinite(v) || v < 0 || v > 5) { setErr(t.defaultRatingRangeErr); return; }
    if (!Number.isInteger(c) || c < 0 || c > 100) { setErr(t.defaultCountErr); return; }
    const starKeys = ["stars5", "stars4", "stars3", "stars2", "stars1"] as const;
    const hasStars = starKeys.some((k) => defaultForm[k] !== "");
    let stars: Record<(typeof starKeys)[number], number> | null = null;
    if (hasStars) {
      if (starKeys.some((k) => defaultForm[k] === "")) { setErr(t.starsAllRequired); return; }
      const parsed = {} as Record<(typeof starKeys)[number], number>;
      for (const k of starKeys) {
        const n = Number(defaultForm[k]);
        if (!Number.isInteger(n) || n < 0 || n > 100) { setErr(t.starsRangeErr); return; }
        parsed[k] = n;
      }
      if (starKeys.reduce((sum, k) => sum + parsed[k], 0) !== 35) { setErr(t.starsSumErr); return; }
      stars = parsed;
    }
    if (defaultForm.reason.trim().length < 2) { setErr(t.defaultReasonErr); return; }
    const body: Record<string, unknown> = { action: "default", rating: v, reviewCount: c, reason: defaultForm.reason.trim() };
    if (stars !== null) { body.stars5 = stars.stars5; body.stars4 = stars.stars4; body.stars3 = stars.stars3; body.stars2 = stars.stars2; body.stars1 = stars.stars1; }
    const saved = await run(() => api(`/api/admin/platforms/${rating.platform.id}/rating`, { method: "POST", body: JSON.stringify(body) }));
    if (!saved) return;
    if (stars !== null) {
      const total = 35;
      const derived = Math.round(((5 * stars.stars5 + 4 * stars.stars4 + 3 * stars.stars3 + 2 * stars.stars2 + 1 * stars.stars1) / total) * 10) / 10;
      setOkMsg(t.defaultSavedWithStars(rating.platform.name, t.points(derived.toFixed(1)), total, stars.stars5, stars.stars4, stars.stars3, stars.stars2, stars.stars1));
    } else {
      setOkMsg(t.defaultSavedSimple(rating.platform.name, t.points(v.toFixed(1)), c));
    }
    await loadRating({ ...rating.platform, category: "", tagline: "", description: "", official_url: "", affiliate_url: "", backup_url: "", brand_color: "", logo_path: "", logo_kind: "jb8", logo_source: "", featured: 0, sort_order: 0, active: 1, deleted_at: null, brand_name: "" } as Platform);
  }

  async function revertRating() {
    if (!rating) return;
    if (!window.confirm(t.revertRatingConfirm(rating.platform.name))) return;
    const done = await run(() => api(`/api/admin/platforms/${rating.platform.id}/rating`, { method: "POST", body: JSON.stringify({ action: "revert" }) }));
    if (!done) return;
    setOkMsg(t.revertedToAuto);
    await load();
    setRating(null);
  }

  function exportCsv() {
    if (!list) return;
    downloadCsv("platforms.csv", list.items.map((p) => ({ slug: p.slug, name: p.name, category: p.category, official_url: p.official_url, affiliate_url: p.affiliate_url, tagline: p.tagline, description: p.description, sort_order: p.sort_order, active: p.active, featured: p.featured })), ["slug", "name", "category", "official_url", "affiliate_url", "tagline", "description", "sort_order", "active", "featured"]);
    setOkMsg(t.exportedCsv(list.items.length));
  }

  async function importCsv(file: File) {
    const rows = parseCsv(await file.text()).filter((r) => r.slug && r.name && r.official_url);
    if (rows.length === 0) { setErr(t.csvEmpty); return; }
    let okCount = 0;
    let failCount = 0;
    for (const r of rows) {
      const saved = await run(() => api("/api/admin/platforms", { method: "POST", body: JSON.stringify({ slug: r.slug, name: r.name, category: r.category || "cex", official_url: r.official_url, affiliate_url: r.affiliate_url || "", tagline: r.tagline || "", description: r.description || "", sort_order: r.sort_order ? Number(r.sort_order) : undefined }) }));
      if (saved) okCount++;
      else failCount++;
    }
    setOkMsg(t.importDone(okCount, failCount));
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
    setOkMsg(t.categoryAdded);
    await load();
  }

  async function toggleCategory(c: Category) {
    await run(async () => {
      await api(`/api/admin/platform-categories/${c.slug}`, { method: "PATCH", body: JSON.stringify({ active: c.active !== 1 }) });
      await load();
    });
  }

  /** F1（N03）：分类“改名 / 翻译”——十语言名与描述按 locale 编辑，保存为
   * D1 name/description 列（一种语言存纯文本，多语言存 JSON 对象），
   * 前台分类名/描述即刻同步；名称至少填一种语言，服务端同样校验。 */
  function startCatEdit(c: Category) {
    setCatEdit({ cat: c, locale: "zh-CN", names: seedLocalized(c.name), descriptions: seedLocalized(c.description), sort_order: String(c.sort_order), active: c.active === 1 });
  }

  async function saveCatEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!catEdit) return;
    const name = encodeLocalizedText(catEdit.names);
    if (!name) { setErr(t.catNameRequired); return; }
    const saved = await run(() => api(`/api/admin/platform-categories/${catEdit.cat.slug}`, {
      method: "PATCH",
      body: JSON.stringify({ name, description: encodeLocalizedText(catEdit.descriptions), sort_order: Number(catEdit.sort_order) || 0, active: catEdit.active }),
    }));
    if (!saved) return;
    setOkMsg(t.catUpdated(catEdit.names["zh-CN"] ?? catEdit.names.en ?? catEdit.cat.slug));
    setCatEdit(null);
    await load();
  }

  /** Fun Web 子类目增删改名、排序、显隐（H 组，migration-019；改动记审计）。 */
  async function addSub(e: React.FormEvent) {
    e.preventDefault();
    const saved = await run(() => api("/api/admin/fun-web-subcategories", {
      method: "POST",
      // F3（C1）：新增时一并传十语言名 names，后台存翻译表；缺译语言前台回退英文。
      body: JSON.stringify({ ...subForm, names: subForm.names, sort_order: subForm.sort_order ? Number(subForm.sort_order) : undefined }),
    }));
    if (!saved) return;
    setSubForm({ slug: "", name: "", sort_order: "", names: {} });
    setOkMsg(t.subAdded);
    await load();
  }

  async function toggleSub(s: FunSub) {
    await run(async () => {
      await api(`/api/admin/fun-web-subcategories/${s.id}`, { method: "PATCH", body: JSON.stringify({ active: s.active !== 1 }) });
      await load();
    });
  }

  function startSubEdit(s: FunSub) {
    setSubEdit({ sub: s, locale: "zh-CN", name: s.name, sort_order: String(s.sort_order), active: s.active === 1, names: { ...s.names } });
  }

  async function saveSubEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!subEdit) return;
    if (!subEdit.name.trim()) { setErr(t.subNameRequired); return; }
    const saved = await run(() => api(`/api/admin/fun-web-subcategories/${subEdit.sub.id}`, {
      method: "PATCH",
      body: JSON.stringify({ name: subEdit.name, sort_order: Number(subEdit.sort_order) || 0, active: subEdit.active, names: subEdit.names }),
    }));
    if (!saved) return;
    setOkMsg(t.subUpdated(subEdit.name));
    setSubEdit(null);
    await load();
  }

  const set = (k: keyof typeof EMPTY) => (v: string | boolean) => setForm((f) => ({ ...f, [k]: v as never }));
  const urlErr = (v: string) => (v && !isHttpUrl(v) ? t.urlErrText : undefined);

  if (loading) {
    return (
      <div>
        <PageHead
          title={t.title}
          intro={t.intro}
          source="D1 · /api/admin/platforms · /api/admin/platform-categories · /api/admin/fun-web-subcategories"
        />
        <div className="mt-6">
          <SkeletonTable rows={5} cols={6} />
        </div>
        <div className="mt-4">
          <SkeletonCards count={3} />
        </div>
      </div>
    );
  }
  if (loadErr) {
    return (
      <div>
        <PageHead
          title={t.title}
          intro={t.intro}
          source="D1 · /api/admin/platforms · /api/admin/platform-categories · /api/admin/fun-web-subcategories"
        />
        <Err text={err} />
        <div className="mt-6">
          <ErrorState text={loadErr} onRetry={() => void load()} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
        source="D1 · /api/admin/platforms · /api/admin/platform-categories · /api/admin/fun-web-subcategories"
        actions={<Btn onClick={startCreate}>{t.addPlatform}</Btn>}
      />
      <Err text={err} />
      <Ok text={okMsg} />
      {ratingDiscard}
      {countsDiscard}
      {trDiscard}
      {dsDiscard}
      {catEditDiscard}
      {subEditDiscard}
      {IS_STAGING_BUILD ? (
        <p className="mt-4 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          {t.stagingNotice}
        </p>
      ) : null}

      <Section title={t.catSectionTitle} desc={t.catSectionDesc}>
        {cats.length > 0 ? (
          <Table
            headers={[t.colCategory, "Slug", t.colSort, t.colCount, t.colEnabled, t.colActions]}
            rows={cats.map((c) => [
              <span key="n" className="font-medium">{catDisplayName(c)}</span>,
              <code key="s" className="text-xs text-[#7cc4ff]">{c.slug}</code>, String(c.sort_order),
              String(c.platform_count), <StatusPill key="a" text={c.active === 1 ? t.enabled : t.disabled} />,
              <span key="op" className="flex gap-2">
                <Btn kind="subtle" onClick={() => startCatEdit(c)}>{t.renameTranslate}</Btn>
                <Btn kind="subtle" onClick={() => toggleCategory(c)}>{c.active === 1 ? t.disabled : t.enabled}</Btn>
                <Btn kind="danger" onClick={() => setConfirm({ kind: "category", id: c.slug, title: t.deleteCategoryTitle(catDisplayName(c)), desc: t.deleteCategoryDesc })}>{t.del}</Btn>
              </span>,
            ])}
          />
        ) : <EmptyState title={t.noCategoriesTitle} desc={t.noCategoriesDesc} />}
      </Section>
      <form onSubmit={addCategory} className="mt-4 grid gap-3 rounded-2xl border border-white/10 bg-[#0d1428] p-4 sm:grid-cols-4">
        <Field label={t.newCatSlug} value={catForm.slug} onChange={(v) => setCatForm({ ...catForm, slug: v })} placeholder={t.example("new-cat")} required />
        <Field label={t.nameLabel} value={catForm.name} onChange={(v) => setCatForm({ ...catForm, name: v })} required />
        <Field label={t.descLabel} value={catForm.description} onChange={(v) => setCatForm({ ...catForm, description: v })} />
        <Field label={t.sortLabel} value={catForm.sort_order} onChange={(v) => setCatForm({ ...catForm, sort_order: v })} type="number" />
        <div className="sm:col-span-4"><Btn type="submit">{t.addCategoryBtn}</Btn></div>
      </form>

      {catEdit ? (
        <Section
          title={t.catEditTitle(catEdit.cat.slug)}
          desc={t.catEditDesc}
          actions={<Btn kind="ghost" onClick={() => catEditGuard(() => setCatEdit(null))}>{t.close}</Btn>}
        >
          <div className="mb-4">
            <Tabs<string> tabs={TR_LOCALES.map((l) => ({ value: l, label: l }))} value={catEdit.locale} onChange={(v) => setCatEdit({ ...catEdit, locale: v })} />
          </div>
          <form onSubmit={saveCatEdit} className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-2">
            <Field label={t.nameLocaleLabel(catEdit.locale)} value={catEdit.names[catEdit.locale] ?? ""} onChange={(v) => setCatEdit({ ...catEdit, names: { ...catEdit.names, [catEdit.locale]: v } })} />
            <Field label={t.sortLabel} value={catEdit.sort_order} onChange={(v) => setCatEdit({ ...catEdit, sort_order: v })} type="number" />
            <div className="sm:col-span-2"><Area label={t.descLocaleLabel(catEdit.locale)} value={catEdit.descriptions[catEdit.locale] ?? ""} onChange={(v) => setCatEdit({ ...catEdit, descriptions: { ...catEdit.descriptions, [catEdit.locale]: v } })} /></div>
            <Check label={t.enableFrontend} checked={catEdit.active} onChange={(v) => setCatEdit({ ...catEdit, active: v })} />
            <div className="flex gap-2 sm:col-span-2">
              <Btn type="submit">{t.saveCategory}</Btn>
            </div>
          </form>
        </Section>
      ) : null}

      <Section title={t.subSectionTitle} desc={t.subSectionDesc}>
        {subMigrationMissing ? (
          <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-100/90">
            {t.subMigrationMissing}
          </p>
        ) : subs.length > 0 ? (
          <Table
            headers={[t.colSub, "Slug", t.colSort, t.colSites, t.colMissing, t.colEnabled, t.colActions]}
            rows={subs.map((s) => [
              <span key="n" className="font-medium">{s.name}</span>,
              <code key="s" className="text-xs text-[#7cc4ff]">{s.slug}</code>, String(s.sort_order),
              String(s.platform_count),
              s.missing_locales.length > 0 ? <span key="m" className="text-amber-200">{s.missing_locales.join("、")}</span> : "—",
              <StatusPill key="a" text={s.active === 1 ? t.enabled : t.disabled} />,
              <span key="op" className="flex gap-2">
                <Btn kind="subtle" onClick={() => startSubEdit(s)}>{t.renameTranslate}</Btn>
                <Btn kind="subtle" onClick={() => toggleSub(s)}>{s.active === 1 ? t.disabled : t.enabled}</Btn>
                <Btn kind="danger" onClick={() => setConfirm({ kind: "subcategory", id: s.id, title: t.deleteSubTitle(s.name), desc: t.deleteSubDesc })}>{t.del}</Btn>
              </span>,
            ])}
          />
        ) : <EmptyState title={t.noSubsTitle} desc={t.noSubsDesc} />}
      </Section>
      <form onSubmit={addSub} className="mt-4 grid gap-3 rounded-2xl border border-white/10 bg-[#0d1428] p-4 sm:grid-cols-4">
        <Field label={t.newSubSlug} value={subForm.slug} onChange={(v) => setSubForm({ ...subForm, slug: v })} placeholder={t.example("new-sub")} required />
        <Field label={t.englishName} value={subForm.name} onChange={(v) => setSubForm({ ...subForm, name: v })} hint={t.englishNameHint} required />
        <Field label={t.sortLabel} value={subForm.sort_order} onChange={(v) => setSubForm({ ...subForm, sort_order: v })} type="number" />
        <div className="sm:col-span-4">
          <p className="mb-2 text-xs text-zinc-400">{t.tenLangNamesNote}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {([
              ["zh-CN", "简体中文"], ["zh-TW", "繁體中文"], ["en", "English"],
              ["ko", "한국어"], ["ja", "日本語"], ["ar", "العربية"],
              ["th", "ไทย"], ["es", "Español"], ["fr", "Français"],
              ["ru", "Русский"],
            ] as const).map(([loc, label]) => (
              <Field
                key={loc}
                label={`${label}（${loc}）`}
                value={subForm.names[loc] ?? ""}
                onChange={(v) => setSubForm({ ...subForm, names: { ...subForm.names, [loc]: v } })}
                placeholder={subForm.name || t.subNamePlaceholder}
              />
            ))}
          </div>
        </div>
        <div className="sm:col-span-4"><Btn type="submit">{t.addSubBtn}</Btn></div>
      </form>

      {subEdit ? (
        <Section
          title={t.subEditTitle(subEdit.sub.slug)}
          desc={t.subEditDesc}
          actions={<Btn kind="ghost" onClick={() => subEditGuard(() => setSubEdit(null))}>{t.close}</Btn>}
        >
          <div className="mb-4">
            <Tabs<string> tabs={TR_LOCALES.map((l) => ({ value: l, label: l }))} value={subEdit.locale} onChange={(v) => setSubEdit({ ...subEdit, locale: v })} />
          </div>
          {subEdit.sub.missing_locales.length > 0 ? (
            <p className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-100/90">
              {t.missingLocales(subEdit.sub.missing_locales.join("、"))}
            </p>
          ) : null}
          <form onSubmit={saveSubEdit} className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-2">
            <Field label={t.englishName} value={subEdit.name} onChange={(v) => setSubEdit({ ...subEdit, name: v })} required />
            <Field label={t.sortLabel} value={subEdit.sort_order} onChange={(v) => setSubEdit({ ...subEdit, sort_order: v })} type="number" />
            <Field label={t.subNameLocaleLabel(subEdit.locale)} value={subEdit.names[subEdit.locale] ?? ""} onChange={(v) => setSubEdit({ ...subEdit, names: { ...subEdit.names, [subEdit.locale]: v } })} />
            <Check label={t.enableFrontend} checked={subEdit.active} onChange={(v) => setSubEdit({ ...subEdit, active: v })} />
            <div className="flex gap-2 sm:col-span-2">
              <Btn type="submit">{t.saveSub}</Btn>
            </div>
          </form>
        </Section>
      ) : null}

      {/* 统一工具栏：搜索 / 筛选 / 状态 */}
      <Card className="mt-8 flex flex-wrap items-end gap-3 p-4">
        <div className="w-full sm:w-64">
          <label className="mb-1 block text-sm font-medium text-zinc-200">{t.searchLabel}</label>
          <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t.searchPlaceholder} />
        </div>
        <div className="w-44">
          <SelectField label={t.categoryLabel} value={category} onChange={(v) => { setCategory(v); setPage(1); }}
            options={[{ value: "", label: t.allCategories }, ...cats.map((c) => ({ value: c.slug, label: catDisplayName(c) }))]} />
        </div>
        <div className="w-36">
          <SelectField label={t.statusLabel} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
            options={[{ value: "", label: t.allStatus }, { value: "active", label: t.listedStatus }, { value: "inactive", label: t.delistedStatus }]} />
        </div>
        <Check label={t.onlyDeleted} checked={deleted} onChange={(v) => { setDeleted(v); setPage(1); }} />
        <Btn kind="subtle" onClick={exportCsv}>{t.exportCsv}</Btn>
        <Btn kind="subtle" onClick={() => fileRef.current?.click()}>{t.importCsv}</Btn>
        <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importCsv(f); e.target.value = ""; }} />
      </Card>

      {showForm ? (
        <form onSubmit={submit} className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 shadow-[0_8px_30px_rgba(2,6,23,0.45)] sm:grid-cols-2">
          <h3 className="text-base font-semibold text-white sm:col-span-2">{editingId ? t.editPlatform : t.newPlatform}</h3>
          <Field label="Slug" value={form.slug} onChange={set("slug")} required hint={t.slugHint} />
          <Field label={t.nameLabel} value={form.name} onChange={set("name")} required />
          <Field label={t.brandName} value={form.brand_name} onChange={set("brand_name")} />
          <SelectField label={t.categoryLabel} value={form.category} onChange={set("category")}
            options={cats.map((c) => ({ value: c.slug, label: catDisplayName(c) }))} />
          {form.category === "fun-web" ? (
            <div className="sm:col-span-2">
              <p className="mb-1 block text-sm font-medium text-zinc-200">{t.subAssignTitle}</p>
              {subs.length === 0 ? (
                <EmptyState title={t.noSubsInFormTitle} desc={t.noSubsInFormDesc} />
              ) : (
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {subs.map((s) => (
                    <Check
                      key={s.id}
                      label={`${s.name}（${s.slug}）`}
                      checked={subAssign.includes(s.id)}
                      onChange={(v) => setSubAssign((cur) => (v ? [...cur, s.id] : cur.filter((x) => x !== s.id)))}
                    />
                  ))}
                </div>
              )}
              <p className="mt-1 text-xs text-zinc-500">{t.subAssignHint}</p>
            </div>
          ) : null}
          <Field label={t.officialUrl} value={form.official_url} onChange={set("official_url")} placeholder="https://" error={urlErr(form.official_url)} hint={t.officialUrlHint} />
          <Field label={t.affiliateUrl} value={form.affiliate_url} onChange={set("affiliate_url")} placeholder="https://" error={urlErr(form.affiliate_url)} hint={t.affiliateUrlHint} />
          <Field label={t.backupUrl} value={form.backup_url} onChange={set("backup_url")} placeholder="https://" error={urlErr(form.backup_url)} />
          <Field label={t.brandColor} value={form.brand_color} onChange={set("brand_color")} hint={t.brandColorHint} />
          <div>
            <Check label={t.brandColorVerified} checked={form.brand_color_verified} onChange={set("brand_color_verified")} />
            {form.brand_color_verified ? (
              <p className="mt-1 text-xs text-zinc-500">{t.brandColorVerifiedNote}</p>
            ) : (
              <p className="mt-1 text-xs text-amber-300">{t.brandColorUnverified}</p>
            )}
          </div>
          <Field label={t.sortLabelLong} value={form.sort_order} onChange={set("sort_order")} type="number" />
          <Field label={t.taglineLabel} value={form.tagline} onChange={set("tagline")} />
          <Field label={t.logoPathLabel} value={form.logo_path} onChange={set("logo_path")} placeholder={t.logoPathPlaceholder} hint={t.logoPathHint} error={form.logo_path && !isHttpUrl(form.logo_path) && !form.logo_path.startsWith("/") ? t.logoUrlErr : undefined} />
          <SelectField label={t.logoKindLabel} value={form.logo_kind} onChange={set("logo_kind")}
            options={[{ value: "jb8", label: t.logoKindLabels.jb8 }, { value: "official", label: t.logoKindLabels.official }, { value: "user", label: t.logoKindLabels.user }]} />
          <Field label={t.logoSourceLabel} value={form.logo_source} onChange={set("logo_source")} placeholder={t.logoSourcePlaceholder} hint={t.logoSourceHint} />
          {(() => {
            const entry = form.slug ? getLogoEntry(form.slug) : undefined;
            const showPreview = Boolean(form.logo_path) || entry?.status === "ready" || entry?.status === "text_chip";
            if (!showPreview) return null;
            const previewSrc = resolveLogoPath(form.slug, form.logo_path);
            const chip = logoNeedsLightChip(form.slug, form.logo_path);
            const textChip = logoNeedsTextChip(form.slug);
            const statusText =
              entry?.status === "ready"
                ? t.logoStatusReady(form.slug, entry.note ?? "")
                : entry?.status === "text_chip"
                  ? t.logoStatusTextChip(entry.note ?? "")
                  : entry?.status === "quality_insufficient"
                    ? t.logoStatusQuality(entry.note ?? "")
                    : entry?.status === "restricted"
                      ? t.logoStatusRestricted(entry.note ?? "")
                      : t.logoStatusNotListed;
            return (
              <div className="sm:col-span-2">
                <p className="mb-2 text-sm font-medium text-zinc-200">{t.logoPreview}{t.logoPreviewKind[form.logo_kind] ?? t.logoPreviewKind.jb8}</p>
                <div className="flex flex-wrap items-center gap-4">
                  <span className="flex flex-col items-center gap-1">
                    {textChip ? (
                      <span className="flex h-12 items-center rounded-xl border border-white/10 bg-[#050914] px-2">
                        <LogoTextChip slug={form.slug} name={form.name || form.slug} size="md" />
                      </span>
                    ) : (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={previewSrc} alt={t.logoAltDark} width={120} height={48} className={chip ? "h-12 w-auto max-w-40 rounded-xl border border-white/10 bg-white object-contain p-1" : "h-12 w-auto max-w-40 rounded-xl border border-white/10 bg-[#050914] object-contain p-1"} />
                      </>
                    )}
                    <span className="text-xs text-zinc-500">{t.darkBg}</span>
                  </span>
                  <span className="flex flex-col items-center gap-1">
                    {textChip ? (
                      <span className="flex h-12 items-center rounded-xl border border-black/10 bg-white px-2">
                        <LogoTextChip slug={form.slug} name={form.name || form.slug} size="md" />
                      </span>
                    ) : (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={previewSrc} alt={t.logoAltLight} width={120} height={48} className="h-12 w-auto max-w-40 rounded-xl border border-black/10 bg-white object-contain p-1" />
                      </>
                    )}
                    <span className="text-xs text-zinc-500">{t.lightBg}</span>
                  </span>
                  <span className="flex flex-col items-start gap-2">
                    <label className="inline-flex cursor-pointer items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:border-white/30">
                      {logoUploading ? t.uploading : t.uploadLogo}
                      <input
                        type="file"
                        accept="image/png,image/svg+xml,image/webp,image/jpeg"
                        className="hidden"
                        disabled={logoUploading || IS_STAGING_BUILD}
                        onChange={(ev) => {
                          const f = ev.target.files?.[0];
                          ev.target.value = "";
                          if (f) void uploadLogo(f);
                        }}
                      />
                    </label>
                    {form.logo_path ? (
                      <Btn kind="subtle" onClick={() => setForm((f) => ({ ...f, logo_path: "" }))}>{t.clearLogo}</Btn>
                    ) : null}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-400">{statusText}</p>
                <p className="mt-1 text-xs text-zinc-500">{t.logoSaveNote}</p>
                {editingId && logoPrev ? (
                  <p className="mt-2 text-sm text-zinc-400">
                    {t.prevAddress}<code className="break-all text-xs text-[#7cc4ff]">{logoPrev}</code>{" "}
                    <Btn kind="subtle" onClick={() => void rollbackLogo()}>{t.rollbackLogo}</Btn>
                  </p>
                ) : null}
              </div>
            );
          })()}
          <div className="sm:col-span-2"><Area label={t.descLabel} value={form.description} onChange={set("description")} /></div>
          <Check label={t.featured} checked={form.featured} onChange={set("featured")} />
          <Check label={t.activeCheck} checked={form.active} onChange={set("active")} />
          <Check label={t.adultCheck} checked={form.is_adult} onChange={set("is_adult")} />
          <div className="flex gap-2 sm:col-span-2">
            <Btn type="submit">{t.save}</Btn>
            <Btn kind="ghost" onClick={cancelForm}>{t.cancel}</Btn>
          </div>
        </form>
      ) : null}

      {/* 批量操作栏：选中后出现 */}
      {selected.length > 0 ? (
        <div className="sticky top-[68px] z-30 mt-6 flex flex-wrap items-center gap-2 rounded-2xl border border-[#7C5CFF]/40 bg-[#0d1428]/95 p-3 shadow-[0_8px_30px_rgba(124,92,255,0.25)] backdrop-blur">
          <span className="text-sm text-zinc-200">{t.batchSelectedPrefix} <b className="text-white">{selected.length}</b> {t.batchSelectedSuffix}</span>
          <Btn kind="subtle" onClick={() => batch("enable")}>{t.batchEnable}</Btn>
          <Btn kind="subtle" onClick={() => batch("disable")}>{t.batchDisable}</Btn>
          <Btn kind="subtle" onClick={() => batch("archive")}>{t.batchArchive}</Btn>
          <button onClick={() => setSelected([])} className="ml-auto text-sm text-zinc-400 hover:text-white">{t.clearSelection}</button>
        </div>
      ) : null}

      <Section title={list ? t.allPlatformsTitle(list.total) : t.allPlatformsTitleEmpty} desc={t.listDesc}>
        {list && list.items.length > 0 ? (
          <Table
            headers={["", t.colPlatform, "Slug", t.colCategory, t.colSort, t.colEnabled, t.colRating, t.colCounts, t.colActions]}
            rows={list.items.map((p) => [
              <input key="c" type="checkbox" aria-label={t.selectAria(p.name)} checked={selected.includes(p.id)} onChange={(e) => setSelected((s) => e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id))} className="h-4 w-4 accent-[#7C5CFF]" />,
              <span key="n" className="flex items-center gap-2.5">
                {p.logo_path ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.logo_path} alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-lg border border-white/10 bg-[#050914] object-contain p-0.5" />
                ) : (
                  <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#7C5CFF]/15 text-xs font-bold text-[#b7a6ff]">
                    {p.name.slice(0, 1)}
                  </span>
                )}
                <span className="font-medium">{p.name}</span>
                {getLogoEntry(p.slug)?.status === "ready" ? <StatusPill text={t.newPng} tone="gold" /> : null}
                {p.featured === 1 ? <StatusPill text={t.featured} tone="gold" /> : null}
                {p.deleted_at ? <StatusPill text={t.deletedPill} tone="red" /> : null}
              </span>,
              <code key="s" className="text-xs text-[#7cc4ff]">{p.slug}</code>,
              cats.find((c) => c.slug === p.category)?.name ?? p.category,
              String(p.sort_order), <StatusPill key="a" text={p.active === 1 ? t.activeCheck : t.delistedPill} />,
              <Btn key="r" kind="subtle" onClick={() => void loadRating(p)}>{t.viewRating}</Btn>,
              <span key="d">{t.viewsLabel} {p.views ?? 0} · {t.hotnessLabel} {p.hotness ?? 0} · {t.clicksLabel} {p.displayClicks ?? 0}{p.manualCounts && p.manualCounts.length > 0 ? <StatusPill text={t.manualPill} tone="gold" /> : null}</span>,
              <span key="op" className="flex flex-wrap gap-2">
                {p.deleted_at ? (
                  <Btn kind="subtle" onClick={() => restore(p.id)}>{t.restore}</Btn>
                ) : (
                  <>
                    <Btn kind="subtle" onClick={() => startEdit(p)}>{t.edit}</Btn>
                    <Btn kind="subtle" onClick={() => void loadTranslations(p)}>{t.translateBtn}</Btn>
                    <Btn kind="subtle" onClick={() => void loadDetailSections(p)}>{t.detailSectionsBtn}</Btn>
                    <Btn kind="subtle" onClick={() => router.push(`/admin/platforms/rewards?platform=${p.slug}`)}>{t.rewardsFaq}</Btn>
                    <Btn kind="subtle" onClick={() => openCounts(p)}>{t.dataBtn}</Btn>
                    <Btn kind="subtle" onClick={() => void loadTags(p)}>{t.tagsBtn}</Btn>
                    <Btn kind="danger" onClick={() => askRemove(p)}>{t.del}</Btn>
                  </>
                )}
              </span>,
            ])}
          />
        ) : (
          <EmptyState title={t.noPlatformsTitle} desc={t.noPlatformsDesc} action={<Btn onClick={startCreate}>{t.addPlatform}</Btn>} />
        )}
      </Section>

      {list ? <Pager page={list.page} pages={list.pages} total={list.total} onPage={setPage} /> : null}

      {rating ? (
        <Section
          title={t.ratingTitle(rating.platform.name)}
          desc={t.ratingDesc}
          actions={<Btn kind="ghost" onClick={() => ratingGuard(() => setRating(null))}>{t.close}</Btn>}
        >
          <div className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-zinc-500">{t.currentScore}</p>
              <p className="mt-1 text-2xl font-bold text-white">{rating.effectiveRating === null ? t.noRating : t.points(rating.effectiveRating.toFixed(1))}</p>
              <p className="mt-1 text-xs text-zinc-500">{rating.lockedManual ? t.ratingLockedManual : rating.autoRating === null ? t.ratingSimulated : t.ratingAuto}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">{t.autoScore}</p>
              <p className="mt-1 text-lg font-semibold text-zinc-100">{rating.autoRating === null ? t.noReviews : t.points(rating.autoRating.toFixed(1))}</p>
              <p className="mt-1 text-xs text-zinc-500">{t.validReviews(rating.reviewCount, rating.displayReviewCount)}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">{t.manualAdjust}</p>
              <p className="mt-1 text-sm text-zinc-200">{rating.manual ? `${t.points(rating.manual.manual_rating.toFixed(1))} · ${rating.manual.reason}` : t.noManualAdjust}</p>
              <p className="mt-1 text-xs text-zinc-500">{rating.manual ? `${rating.manual.created_at.slice(0, 19).replace("T", " ")}` : ""}</p>
            </div>
          </div>
          <div className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-2">
            <Field label={t.adjustTo} value={ratingForm.value} onChange={(v) => setRatingForm({ ...ratingForm, value: v })} type="number" placeholder={t.example("4.5")} />
            <Field label={t.adjustReason} value={ratingForm.reason} onChange={(v) => setRatingForm({ ...ratingForm, reason: v })} placeholder={t.adjustReasonPlaceholder} />
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Btn onClick={() => void saveRating()}>{t.saveManualRating}</Btn>
              {rating.lockedManual ? <Btn kind="subtle" onClick={() => void revertRating()}>{t.revertToAuto}</Btn> : null}
            </div>
          </div>
          <div className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-2">
            <Field label={t.defaultRatingLabel(t.points(rating.defaultRating.toFixed(1)))} value={defaultForm.value} onChange={(v) => setDefaultForm({ ...defaultForm, value: v })} type="number" placeholder={t.example("5.0")} />
            <Field label={t.defaultCountLabel(t.countItems(rating.defaultReviewCount))} value={defaultForm.count} onChange={(v) => setDefaultForm({ ...defaultForm, count: v })} type="number" placeholder={t.example("35")} />
            <Field label={t.defaultStarsLabel(5, rating.defaultStars5 === null ? t.notSet : t.countItems(rating.defaultStars5))} value={defaultForm.stars5} onChange={(v) => setDefaultForm({ ...defaultForm, stars5: v })} type="number" placeholder={t.example("30")} />
            <Field label={t.defaultStarsLabel(4, rating.defaultStars4 === null ? t.notSet : t.countItems(rating.defaultStars4))} value={defaultForm.stars4} onChange={(v) => setDefaultForm({ ...defaultForm, stars4: v })} type="number" placeholder={t.example("3")} />
            <Field label={t.defaultStarsLabel(3, rating.defaultStars3 === null ? t.notSet : t.countItems(rating.defaultStars3))} value={defaultForm.stars3} onChange={(v) => setDefaultForm({ ...defaultForm, stars3: v })} type="number" placeholder={t.example("1")} />
            <Field label={t.defaultStarsLabel(2, rating.defaultStars2 === null ? t.notSet : t.countItems(rating.defaultStars2))} value={defaultForm.stars2} onChange={(v) => setDefaultForm({ ...defaultForm, stars2: v })} type="number" placeholder={t.example("1")} />
            <Field label={t.defaultStarsLabel(1, rating.defaultStars1 === null ? t.notSet : t.countItems(rating.defaultStars1))} value={defaultForm.stars1} onChange={(v) => setDefaultForm({ ...defaultForm, stars1: v })} type="number" placeholder={t.example("0")} />
            {(() => {
              const starKeys = ["stars5", "stars4", "stars3", "stars2", "stars1"] as const;
              const nums = starKeys.map((k) => Number(defaultForm[k]));
              if (starKeys.every((k) => defaultForm[k] !== "") && nums.every((n) => Number.isInteger(n) && n >= 0 && n <= 100)) {
                const total = nums.reduce((a, b) => a + b, 0);
                if (total === 35) {
                  const derived = Math.round(((5 * nums[0] + 4 * nums[1] + 3 * nums[2] + 2 * nums[3] + 1 * nums[4]) / total) * 10) / 10;
                  return <p className="text-xs text-zinc-400 sm:col-span-2">{t.starDerived(nums[0], nums[1], nums[2], nums[3], nums[4], t.points(derived.toFixed(1)), total)}</p>;
                }
                return <p className="text-xs text-amber-400/90 sm:col-span-2">{t.starSumNow(total)}</p>;
              }
              return <p className="text-xs text-zinc-500 sm:col-span-2">{t.starEmptyNote}</p>;
            })()}
            <Field label={t.modifyReason} value={defaultForm.reason} onChange={(v) => setDefaultForm({ ...defaultForm, reason: v })} placeholder={t.defaultReasonPlaceholder} />
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Btn onClick={() => void saveDefaultRating()}>{t.saveDefaultRating}</Btn>
            </div>
          </div>
          {rating.history.length > 0 ? (
            <div className="bg-[#111a30] px-4 pb-4">
              <p className="mb-2 text-sm font-medium text-zinc-200">{t.historyTitle}</p>
              <ul className="space-y-1.5 text-sm text-zinc-400">
                {rating.history.map((h) => (
                  <li key={h.id} className="flex flex-wrap gap-2">
                    <span>{h.created_at.slice(0, 19).replace("T", " ")}</span>
                    <span className="font-medium text-zinc-200">{t.points(h.manual_rating.toFixed(1))}</span>
                    <span>{h.reason}</span>
                    <StatusPill text={h.active === 1 ? t.historyActive : t.historyRevoked} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Section>
      ) : null}

      {counts ? (
        <Section
          title={t.countsTitle(counts.platform.name)}
          desc={t.countsDesc}
          actions={<Btn kind="ghost" onClick={() => countsGuard(() => setCounts(null))}>{t.close}</Btn>}
        >
          <div className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-2">
            <Field label={t.viewsLabelLong} value={countsForm.views} onChange={(v) => setCountsForm({ ...countsForm, views: v })} type="number" />
            <Field label={t.hotnessLabelLong} value={countsForm.hotness} onChange={(v) => setCountsForm({ ...countsForm, hotness: v })} type="number" />
            <Field label={t.clicksLabelLong} value={countsForm.clicks} onChange={(v) => setCountsForm({ ...countsForm, clicks: v })} type="number" />
            <Field label={t.modifyReason} value={countsForm.reason} onChange={(v) => setCountsForm({ ...countsForm, reason: v })} placeholder={t.countsReasonPlaceholder} />
            <div className="flex flex-wrap items-end gap-2">
              <Btn onClick={() => void saveCounts()}>{t.saveCounts}</Btn>
            </div>
          </div>
        </Section>
      ) : null}

      {tagDlg ? (
        <Section
          title={t.tagsTitle(tagDlg.platform.name)}
          desc={t.tagsDesc}
          actions={<Btn kind="ghost" onClick={closeTagDlg}>{t.close}</Btn>}
        >
          <div className="bg-[#111a30] p-4">
            {tagDlg.tags.length === 0 ? (
              <EmptyState title={t.noTagsTitle} desc={t.noTagsDesc} />
            ) : (
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {tagDlg.tags.filter((tag) => tag.active).map((tag) => (
                  <Check
                    key={tag.id}
                    label={`${tag.names["zh-CN"] || tag.names.en}（${tag.slug}）`}
                    checked={tagAssign.includes(tag.id)}
                    onChange={(v) => setTagAssign((cur) => (v ? [...cur, tag.id] : cur.filter((x) => x !== tag.id)))}
                  />
                ))}
                {tagDlg.tags.filter((tag) => !tag.active).map((tag) => (
                  <span key={tag.id} className="text-sm text-zinc-600 line-through" title={t.disabledTagTitle}>
                    {tag.names["zh-CN"] || tag.names.en}（{tag.slug}）
                  </span>
                ))}
              </div>
            )}
            <p className="mt-3 text-xs text-zinc-500">{t.taggedCount(tagAssign.length)}</p>
            <div className="mt-3 flex gap-2">
              <Btn onClick={() => void saveTags()}>{t.saveTags}</Btn>
              <Btn kind="ghost" onClick={closeTagDlg}>{t.cancel}</Btn>
            </div>
          </div>
        </Section>
      ) : null}

      {tr ? (
        <Section
          title={t.trTitle(tr.platform.name)}
          desc={t.trDesc}
          actions={<Btn kind="ghost" onClick={() => trGuard(() => setTr(null))}>{t.close}</Btn>}
        >
          <div className="mb-4">
            <Tabs<string> tabs={TR_LOCALES.map((l) => ({ value: l, label: l }))} value={trLocale} onChange={(v) => void loadTranslations(tr.platform, v)} />
          </div>
          {tr.completeness && tr.completeness.warnings.length > 0 ? (
            <div role="alert" className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5">
              <p className="text-sm font-semibold text-amber-200"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mr-1 inline-block shrink-0 align-[-1px]"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" /><path d="M12 9v4" /><path d="M12 17h.01" /></svg>{t.trIncompleteTitle}</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-amber-100/90">
                {tr.completeness.warnings.map((w) => <li key={w}>{w}</li>)}
              </ul>
            </div>
          ) : null}
          <form onSubmit={saveTranslation} className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-2">
            <Field label={t.trName(trLocale)} value={trForm.name} onChange={(v) => setTrForm({ ...trForm, name: v })} />
            <Field label={t.trTagline(trLocale)} value={trForm.tagline} onChange={(v) => setTrForm({ ...trForm, tagline: v })} />
            <div className="sm:col-span-2"><Area label={t.trDescription(trLocale)} value={trForm.description} onChange={(v) => setTrForm({ ...trForm, description: v })} rows={4} /></div>
            <Field label={t.trOfficial(trLocale)} value={trForm.official_url} onChange={(v) => setTrForm({ ...trForm, official_url: v })} placeholder="https://" error={urlErr(trForm.official_url)} />
            <Field label={t.trAffiliate(trLocale)} value={trForm.affiliate_url} onChange={(v) => setTrForm({ ...trForm, affiliate_url: v })} placeholder="https://" error={urlErr(trForm.affiliate_url)} />
            <Field label={t.trBackup(trLocale)} value={trForm.backup_url} onChange={(v) => setTrForm({ ...trForm, backup_url: v })} placeholder="https://" error={urlErr(trForm.backup_url)} />
            <SelectField label={t.statusLabel} value={trForm.status} onChange={(v) => setTrForm({ ...trForm, status: v })}
              options={[{ value: "draft", label: t.statusDraft }, { value: "reviewed", label: t.statusReviewed }, { value: "published", label: t.statusPublished }]} />
            <div className="flex items-end gap-2">
              <Btn type="submit">{t.saveTr(trLocale)}</Btn>
            </div>
          </form>
        </Section>
      ) : null}

      {ds ? (
        <Section
          title={t.dsTitle(ds.platform.name)}
          desc={t.dsDesc}
          actions={<Btn kind="ghost" onClick={() => dsGuard(() => setDs(null))}>{t.close}</Btn>}
        >
          <div className="mb-4">
            <Tabs<string> tabs={TR_LOCALES.map((l) => ({ value: l, label: l }))} value={dsLocale} onChange={(v) => { setDsLocale(v); dsFill(ds.items, v, dsSection); }} />
          </div>
          <form onSubmit={saveDetailSection} className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-2">
            <SelectField label={t.dsSectionLabel} value={dsSection} onChange={(v) => { setDsSection(v); dsFill(ds.items, dsLocale, v); }}
              options={DS_SECTIONS.map((s) => ({ value: s.value, label: s.label }))} />
            <SelectField label={t.statusLabel} value={dsForm.status} onChange={(v) => setDsForm({ ...dsForm, status: v })}
              options={[{ value: "published", label: t.statusPublished }, { value: "draft", label: t.statusDraft }]} />
            <Field label={t.dsTitleLabel(dsLocale)} value={dsForm.title} onChange={(v) => setDsForm({ ...dsForm, title: v })} />
            <Field label={t.sortLabel} value={dsForm.sort_order} onChange={(v) => setDsForm({ ...dsForm, sort_order: v })} type="number" />
            <Field label={t.dsExpires} value={dsForm.expires_at} onChange={(v) => setDsForm({ ...dsForm, expires_at: v })} type="date" hint={t.dsExpiresHint} />
            <div className="sm:col-span-2"><Area label={t.dsBodyLabel(dsLocale)} value={dsForm.body} onChange={(v) => setDsForm({ ...dsForm, body: v })} rows={6} /></div>
            <div className="flex items-end gap-2 sm:col-span-2">
              <Btn type="submit">{t.saveDs(dsLocale, DS_SECTIONS.find((s) => s.value === dsSection)?.label ?? dsSection)}</Btn>
            </div>
          </form>
          {ds.items.length > 0 ? (
            <div className="bg-[#111a30] px-4 pb-4">
              <p className="mb-2 text-sm font-medium text-zinc-200">{t.dsRowsTitle(ds.items.length)}</p>
              <ul className="space-y-1.5 text-sm text-zinc-400">
                {ds.items.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2">
                    <code className="text-xs text-[#7cc4ff]">{r.locale}</code>
                    <span>{DS_SECTIONS.find((s) => s.value === r.section)?.label ?? r.section}</span>
                    <span className="max-w-64 truncate">{r.title ?? t.templateTitle}</span>
                    <StatusPill text={r.status === "published" ? t.statusPublished : t.statusDraft} />
                    <Btn kind="danger" onClick={() => void deleteDetailSection(r)}>{t.del}</Btn>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <EmptyState title={t.noDsRowsTitle} desc={t.noDsRowsDesc} />
          )}
        </Section>
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.title ?? ""}
        desc={confirm?.desc}
        confirmLabel={t.confirmDeleteLabel}
        onConfirm={doConfirm}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
