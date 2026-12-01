"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, Btn, Check, Err, Field, Area, isHttpUrl, Ok, Pager, SearchInput, SelectField, useDirtyGuard, useErr, downloadCsv, parseCsv, type PageData } from "../client";
import { getLogoEntry, logoNeedsLightChip, logoNeedsTextChip, resolveLogoPath } from "@/lib/logo-manifest";
import LogoTextChip from "@/components/LogoTextChip";
import { IS_STAGING_BUILD } from "@/lib/staging";
import { Card, ConfirmDialog, EmptyState, ErrorState, PageHead, Section, SkeletonCards, SkeletonTable, StatusPill, Table, Tabs } from "../ui";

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
    setOkMsg(`「${tr.platform.name}」${trLocale} 翻译已保存（${trForm.status === "published" ? "已发布，前台该语言即刻生效" : "草稿，前台不显示"}）。`);
    await loadTranslations(tr.platform, trLocale);
  }

  function openCounts(p: Platform) {
    setCounts({ platform: p });
    setCountsForm({ views: String(p.views ?? 0), hotness: String(p.hotness ?? 0), clicks: String(p.displayClicks ?? 0), reason: "" });
  }

  async function saveCounts() {
    if (!counts) return;
    if (countsForm.reason.trim().length < 2) { window.alert("手动修改展示数据必须填写原因（至少 2 个字符），原因会记入审计日志。"); return; }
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
    setOkMsg(`「${counts.platform.name}」展示数据已更新（${changed.join("、")}），手动锁定，前台即刻显示，已记审计。`);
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
    setOkMsg(`「${tagDlg.platform.name}」标签已更新（已记审计，前台详情页缓存已失效）。`);
    setTagDlg(null);
  }

  /** 未保存离开提醒（E 组）：主表单（快照对比，含子类目归属）与标签对话框。 */
  const formDirty = showForm && (JSON.stringify(form) !== JSON.stringify(formSnapshot)
    || JSON.stringify([...subAssign].sort()) !== JSON.stringify([...subAssignSnapshot].sort()));
  const tagDirty = !!tagDlg && JSON.stringify([...tagAssign].sort()) !== JSON.stringify([...tagDlg.assigned].sort());
  useDirtyGuard(formDirty || tagDirty);

  function closeTagDlg() {
    if (tagDirty && !window.confirm("标签有未保存的修改，确定关闭并放弃吗？")) return;
    setTagDlg(null);
  }

  function cancelForm() {
    if (formDirty && !window.confirm("平台表单有未保存的修改，确定取消并放弃吗？")) return;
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
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [page, q, category, status, deleted]);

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
    if (IS_STAGING_BUILD) { setErr("测试环境只读：上传已禁用，不会写入生产数据。"); return; }
    if (!file.type.startsWith("image/")) { setErr("只接受图片文件（PNG / SVG / WebP / JPEG）。"); return; }
    setLogoUploading(true);
    try {
      const fd = new FormData();
      fd.append("purpose", "logo");
      fd.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; data?: { upload?: { url?: string } }; error?: { message?: string } };
      if (!res.ok || body.ok === false || !body.data?.upload?.url) {
        throw new Error(body.error?.message ?? `上传失败（HTTP ${res.status}）`);
      }
      setForm((f) => ({ ...f, logo_path: String(body.data?.upload?.url ?? "") }));
      setOkMsg("Logo 已上传并填入地址栏；官方 / 用户提供 Logo 请同时填写来源说明，再点保存。");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "上传失败，请重试。");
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
    if (!window.confirm(`确定把 Logo 回滚到上一地址吗？\n${logoPrev}`)) return;
    const done = await run(() => api(`/api/admin/platforms/${editingId}/logo-rollback`, { method: "POST" }));
    if (!done) return;
    setOkMsg("Logo 已回滚到上一地址（已记审计，前台详情页缓存已失效）。");
    await load();
    await refreshLogoFromDetail(editingId);
  }

  /** 详情三区编辑（F 组 2026-11-27，migration-012）：参与条件 / 操作指引 / 风险披露。 */
  interface DetailSectionRow {
    id: string; platform_id: string; locale: string; section: string;
    title: string | null; body: string; sort_order: number; status: string; expires_at: string | null; updated_at: string;
  }
  const DS_SECTIONS = [
    { value: "eligibility", label: "参与条件" },
    { value: "guide", label: "操作指引" },
    { value: "risk", label: "风险披露" },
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
    if (!dsForm.body.trim()) { setErr("详情区正文为必填。"); return; }
    const saved = await run(() => api(`/api/admin/platforms/${ds.platform.id}/detail-sections`, {
      method: "POST",
      body: JSON.stringify({ locale: dsLocale, section: dsSection, title: dsForm.title, body: dsForm.body, sort_order: Number(dsForm.sort_order) || 0, status: dsForm.status, expires_at: dsForm.expires_at || "" }),
    }));
    if (!saved) return;
    setOkMsg(`「${ds.platform.name}」${dsLocale}「${DS_SECTIONS.find((s) => s.value === dsSection)?.label}」已保存（${dsForm.status === "published" ? "已发布，前台详情页即刻生效" : "草稿，前台不显示"}）。`);
    await loadDetailSections(ds.platform, dsLocale, dsSection);
  }

  async function deleteDetailSection(row: DetailSectionRow) {
    if (!ds) return;
    if (!window.confirm(`确定删除「${ds.platform.name}」${row.locale}「${DS_SECTIONS.find((s) => s.value === row.section)?.label ?? row.section}」吗？删除后前台回退到类别模板/平台覆盖内容。`)) return;
    const done = await run(() => api(`/api/admin/platforms/${ds.platform.id}/detail-sections/${row.id}`, { method: "DELETE" }));
    if (!done) return;
    setOkMsg("详情区已删除，前台已回退到模板/覆盖内容。");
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
    if (IS_STAGING_BUILD) { setErr("测试环境只读：保存已禁用，不会写入生产数据。"); return; }
    if (form.logo_path && !isHttpUrl(form.logo_path) && !form.logo_path.startsWith("/")) { setErr("Logo 地址须为 http(s) URL 或以 / 开头的站内路径。"); return; }
    if (form.logo_kind === "official" && !form.logo_source.trim()) { setErr("官方 Logo 须填写来源（如 Brand Kit 页面或资源出处），不可留空。"); return; }
    if (form.logo_kind === "user" && !form.logo_source.trim()) { setErr("用户提供的 Logo 须填写来源（如用户上传文件说明），不可留空。"); return; }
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
    setOkMsg(editingId ? "平台已更新，前台读取 /api/content 或 D1 后同步。" : "平台已新增。");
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
      title: `删除平台「${p.name}」？`,
      desc: `将软删除，可恢复。\n关联：Affiliate 事件 ${refs.affiliateEvents} 条，翻译 ${refs.translations} 条。`,
    });
  }

  async function doConfirm() {
    if (!confirm) return;
    const c = confirm;
    setConfirm(null);
    if (c.kind === "platform") {
      await run(async () => {
        await api(`/api/admin/platforms/${c.id}`, { method: "DELETE" });
        setOkMsg("平台已删除（软删除，可恢复）。");
        await load();
      });
    } else if (c.kind === "category") {
      await run(async () => {
        await api(`/api/admin/platform-categories/${c.id}`, { method: "DELETE" });
        setOkMsg("分类已删除。");
        await load();
      });
    } else {
      await run(async () => {
        await api(`/api/admin/fun-web-subcategories/${c.id}`, { method: "DELETE" });
        setOkMsg("Fun Web 子类目已删除。");
        await load();
      });
    }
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
    if ((action === "disable" || action === "archive") && !window.confirm(`确定批量${action === "disable" ? "停用" : "下线归档"}已选的 ${selected.length} 个平台吗？该操作记审计日志。`)) return;
    const r = await run(() => api<{ results: Array<{ ok: boolean }>; succeeded: number; failed: number }>("/api/admin/platforms/batch", {
      method: "POST", body: JSON.stringify({ ids: selected, action }),
    }));
    if (!r) return;
    setOkMsg(`批量操作完成：成功 ${r.succeeded} 条，失败 ${r.failed} 条。`);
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
    if (!Number.isFinite(v) || v < 0 || v > 5) { setErr("评分须为 0–5 分，保留一位小数。"); return; }
    if (ratingForm.reason.trim().length < 2) { setErr("调整评分必须填写调整原因（至少 2 个字符）。"); return; }
    const saved = await run(() => api(`/api/admin/platforms/${rating.platform.id}/rating`, { method: "POST", body: JSON.stringify({ rating: v, reason: ratingForm.reason.trim() }) }));
    if (!saved) return;
    setOkMsg(`「${rating.platform.name}」总体评分已调整为 ${v.toFixed(1)} 分（手动锁定，已记审计；前台只显示分数，不显示任何标识）。`);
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
    if (!Number.isFinite(v) || v < 0 || v > 5) { setErr("默认评分须为 0–5 分，保留一位小数。"); return; }
    if (!Number.isInteger(c) || c < 0 || c > 100) { setErr("默认评价数须为 0–100 的整数。"); return; }
    const starKeys = ["stars5", "stars4", "stars3", "stars2", "stars1"] as const;
    const hasStars = starKeys.some((k) => defaultForm[k] !== "");
    let stars: Record<(typeof starKeys)[number], number> | null = null;
    if (hasStars) {
      if (starKeys.some((k) => defaultForm[k] === "")) { setErr("默认星数须同时填写 5 星、4 星、3 星、2 星与 1 星条数。"); return; }
      const parsed = {} as Record<(typeof starKeys)[number], number>;
      for (const k of starKeys) {
        const n = Number(defaultForm[k]);
        if (!Number.isInteger(n) || n < 0 || n > 100) { setErr("默认星数条数须为 0–100 的整数。"); return; }
        parsed[k] = n;
      }
      if (starKeys.reduce((sum, k) => sum + parsed[k], 0) !== 35) { setErr("默认星数之和必须为 35 条（35 人模拟评分）。"); return; }
      stars = parsed;
    }
    if (defaultForm.reason.trim().length < 2) { setErr("修改默认评分必须填写原因（至少 2 个字符）。"); return; }
    const body: Record<string, unknown> = { action: "default", rating: v, reviewCount: c, reason: defaultForm.reason.trim() };
    if (stars !== null) { body.stars5 = stars.stars5; body.stars4 = stars.stars4; body.stars3 = stars.stars3; body.stars2 = stars.stars2; body.stars1 = stars.stars1; }
    const saved = await run(() => api(`/api/admin/platforms/${rating.platform.id}/rating`, { method: "POST", body: JSON.stringify(body) }));
    if (!saved) return;
    if (stars !== null) {
      const total = 35;
      const derived = Math.round(((5 * stars.stars5 + 4 * stars.stars4 + 3 * stars.stars3 + 2 * stars.stars2 + 1 * stars.stars1) / total) * 10) / 10;
      setOkMsg(`「${rating.platform.name}」默认展示已改为 ${derived.toFixed(1)} 分 / ${total} 条（${stars.stars5} 条 5 星 + ${stars.stars4} 条 4 星 + ${stars.stars3} 条 3 星 + ${stars.stars2} 条 2 星 + ${stars.stars1} 条 1 星，已记审计；真实评价不足 5 条时前台即刻显示，有 ≥5 条真实评价后自动计算接管）。`);
    } else {
      setOkMsg(`「${rating.platform.name}」默认展示已改为 ${v.toFixed(1)} 分 / ${c} 条（已清除显式星数、改回按分拆分布，已记审计；真实评价不足 5 条时前台即刻显示，有 ≥5 条真实评价后自动计算接管）。`);
    }
    await loadRating({ ...rating.platform, category: "", tagline: "", description: "", official_url: "", affiliate_url: "", backup_url: "", brand_color: "", logo_path: "", logo_kind: "jb8", logo_source: "", featured: 0, sort_order: 0, active: 1, deleted_at: null, brand_name: "" } as Platform);
  }

  async function revertRating() {
    if (!rating) return;
    if (!window.confirm(`确定把「${rating.platform.name}」的总体评分改回自动计算吗？手动调整记录保留在审计日志与调整历史里。`)) return;
    const done = await run(() => api(`/api/admin/platforms/${rating.platform.id}/rating`, { method: "POST", body: JSON.stringify({ action: "revert" }) }));
    if (!done) return;
    setOkMsg("已改回自动计算（由有效用户评价平均分决定）。");
    await load();
    setRating(null);
  }

  function exportCsv() {
    if (!list) return;
    downloadCsv("platforms.csv", list.items.map((p) => ({ slug: p.slug, name: p.name, category: p.category, official_url: p.official_url, affiliate_url: p.affiliate_url, tagline: p.tagline, description: p.description, sort_order: p.sort_order, active: p.active, featured: p.featured })), ["slug", "name", "category", "official_url", "affiliate_url", "tagline", "description", "sort_order", "active", "featured"]);
    setOkMsg(`已导出当前页 ${list.items.length} 条平台记录为 CSV。`);
  }

  async function importCsv(file: File) {
    const rows = parseCsv(await file.text()).filter((r) => r.slug && r.name && r.official_url);
    if (rows.length === 0) { setErr("CSV 里没有可导入的行（需要 slug、name、official_url 列）。"); return; }
    let okCount = 0;
    let failCount = 0;
    for (const r of rows) {
      const saved = await run(() => api("/api/admin/platforms", { method: "POST", body: JSON.stringify({ slug: r.slug, name: r.name, category: r.category || "cex", official_url: r.official_url, affiliate_url: r.affiliate_url || "", tagline: r.tagline || "", description: r.description || "", sort_order: r.sort_order ? Number(r.sort_order) : undefined }) }));
      if (saved) okCount++;
      else failCount++;
    }
    setOkMsg(`批量导入完成：成功 ${okCount} 条，失败 ${failCount} 条。`);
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
    if (!name) { setErr("分类名称至少填一种语言。"); return; }
    const saved = await run(() => api(`/api/admin/platform-categories/${catEdit.cat.slug}`, {
      method: "PATCH",
      body: JSON.stringify({ name, description: encodeLocalizedText(catEdit.descriptions), sort_order: Number(catEdit.sort_order) || 0, active: catEdit.active }),
    }));
    if (!saved) return;
    setOkMsg(`分类「${catEdit.names["zh-CN"] ?? catEdit.names.en ?? catEdit.cat.slug}」已更新，前台分类名与描述即刻同步。`);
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
    setOkMsg("Fun Web 子类目已新增。");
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
    if (!subEdit.name.trim()) { setErr("英文标准名为必填。"); return; }
    const saved = await run(() => api(`/api/admin/fun-web-subcategories/${subEdit.sub.id}`, {
      method: "PATCH",
      body: JSON.stringify({ name: subEdit.name, sort_order: Number(subEdit.sort_order) || 0, active: subEdit.active, names: subEdit.names }),
    }));
    if (!saved) return;
    setOkMsg(`子类目「${subEdit.name}」已更新，前台 Fun Web 列表即刻同步。`);
    setSubEdit(null);
    await load();
  }

  const set = (k: keyof typeof EMPTY) => (v: string | boolean) => setForm((f) => ({ ...f, [k]: v as never }));
  const urlErr = (v: string) => (v && !isHttpUrl(v) ? "须为 http(s) 开头的完整 URL。" : undefined);

  if (loading) {
    return (
      <div>
        <PageHead
          title="平台管理"
          intro="管理平台的分类、Logo、官方链接、推广链接、排序与上下线；Fun Web（fun-web 分类）行与其它平台共用本页编辑，详情三区与 Logo 回滚见行内入口；Fun Web 子类目（成人视频 / 影视 / VPN / 体育直播）见下方专区；打标签见行内「标签」入口（标签本身在「标签管理」页维护）。编辑保存后前台同步。"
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
          title="平台管理"
          intro="管理平台的分类、Logo、官方链接、推广链接、排序与上下线；Fun Web（fun-web 分类）行与其它平台共用本页编辑，详情三区与 Logo 回滚见行内入口；Fun Web 子类目（成人视频 / 影视 / VPN / 体育直播）见下方专区；打标签见行内「标签」入口（标签本身在「标签管理」页维护）。编辑保存后前台同步。"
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
        title="平台管理"
        intro="管理平台的分类、Logo、官方链接、推广链接、排序与上下线；Fun Web（fun-web 分类）行与其它平台共用本页编辑，详情三区与 Logo 回滚见行内入口；Fun Web 子类目（成人视频 / 影视 / VPN / 体育直播）见下方专区；打标签见行内「标签」入口（标签本身在「标签管理」页维护）。编辑保存后前台同步。"
        source="D1 · /api/admin/platforms · /api/admin/platform-categories · /api/admin/fun-web-subcategories"
        actions={<Btn onClick={startCreate}>+ 新增平台</Btn>}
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
          测试环境只读预览：保存 / 上传 / 删除 / 批量操作均已禁用，不会写入生产 D1；仅可查看各品牌新 Logo 的深浅背景预览与清单状态。
        </p>
      ) : null}

      <Section title="平台分类" desc="分类名与描述以后台 D1 为准（前台总览页、分类页、详情页、品牌页、搜索页即刻同步）；分类内排序唯一；分类下有平台时不可删除。">
        {cats.length > 0 ? (
          <Table
            headers={["分类", "Slug", "排序", "平台数", "启用", "操作"]}
            rows={cats.map((c) => [
              <span key="n" className="font-medium">{catDisplayName(c)}</span>,
              <code key="s" className="text-xs text-[#7cc4ff]">{c.slug}</code>, String(c.sort_order),
              String(c.platform_count), <StatusPill key="a" text={c.active === 1 ? "启用" : "停用"} />,
              <span key="op" className="flex gap-2">
                <Btn kind="subtle" onClick={() => startCatEdit(c)}>改名 / 翻译</Btn>
                <Btn kind="subtle" onClick={() => toggleCategory(c)}>{c.active === 1 ? "停用" : "启用"}</Btn>
                <Btn kind="danger" onClick={() => setConfirm({ kind: "category", id: c.slug, title: `删除分类「${catDisplayName(c)}」？`, desc: "分类下有平台时将拒绝删除。" })}>删除</Btn>
              </span>,
            ])}
          />
        ) : <EmptyState title="暂无分类" desc="还没有平台分类。" />}
      </Section>
      <form onSubmit={addCategory} className="mt-4 grid gap-3 rounded-2xl border border-white/10 bg-[#0d1428] p-4 sm:grid-cols-4">
        <Field label="新分类 slug" value={catForm.slug} onChange={(v) => setCatForm({ ...catForm, slug: v })} placeholder="如 new-cat" required />
        <Field label="名称" value={catForm.name} onChange={(v) => setCatForm({ ...catForm, name: v })} required hint="新增分类名称必填，不可为空。" />
        <Field label="描述" value={catForm.description} onChange={(v) => setCatForm({ ...catForm, description: v })} />
        <Field label="排序" value={catForm.sort_order} onChange={(v) => setCatForm({ ...catForm, sort_order: v })} type="number" />
        <div className="sm:col-span-4"><Btn type="submit">新增分类</Btn></div>
      </form>

      {catEdit ? (
        <Section
          title={`分类：${catEdit.cat.slug}`}
          desc="改名（十语言名）、描述、排序、显隐；各语言留空 = 删除该语言翻译，前台缺译语言回退词典/英文。名称至少填一种语言；只填一种语言时存纯文本，多语言时存 JSON 对象。保存后前台即刻同步，已记审计。"
          actions={<Btn kind="ghost" onClick={() => catEditGuard(() => setCatEdit(null))}>关闭</Btn>}
        >
          <div className="mb-4">
            <Tabs<string> tabs={TR_LOCALES.map((l) => ({ value: l, label: l }))} value={catEdit.locale} onChange={(v) => setCatEdit({ ...catEdit, locale: v })} />
          </div>
          <form onSubmit={saveCatEdit} className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-2">
            <Field label={`名称（${catEdit.locale}，留空回退词典/英文）`} value={catEdit.names[catEdit.locale] ?? ""} onChange={(v) => setCatEdit({ ...catEdit, names: { ...catEdit.names, [catEdit.locale]: v } })} />
            <Field label="排序" value={catEdit.sort_order} onChange={(v) => setCatEdit({ ...catEdit, sort_order: v })} type="number" />
            <div className="sm:col-span-2"><Area label={`描述（${catEdit.locale}，留空回退词典/英文）`} value={catEdit.descriptions[catEdit.locale] ?? ""} onChange={(v) => setCatEdit({ ...catEdit, descriptions: { ...catEdit.descriptions, [catEdit.locale]: v } })} /></div>
            <Check label="启用（前台显示）" checked={catEdit.active} onChange={(v) => setCatEdit({ ...catEdit, active: v })} />
            <div className="flex gap-2 sm:col-span-2">
              <Btn type="submit">保存分类</Btn>
            </div>
          </form>
        </Section>
      ) : null}

      <Section title="Fun Web 子类目" desc="成人视频 / 影视 / VPN / 体育直播：改名、排序、显隐；有站点的子类目不可删（先在平台编辑里移走归属，或先隐藏）。缺译语言前台回退英文名，缺译栏会列出。">
        {subMigrationMissing ? (
          <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-100/90">
            子类目表尚未建立：请先应用 database/migration-019-funweb-subcategories.sql，再刷新本页。
          </p>
        ) : subs.length > 0 ? (
          <Table
            headers={["子类目", "Slug", "排序", "站点数", "缺译", "启用", "操作"]}
            rows={subs.map((s) => [
              <span key="n" className="font-medium">{s.name}</span>,
              <code key="s" className="text-xs text-[#7cc4ff]">{s.slug}</code>, String(s.sort_order),
              String(s.platform_count),
              s.missing_locales.length > 0 ? <span key="m" className="text-amber-200">{s.missing_locales.join("、")}</span> : "—",
              <StatusPill key="a" text={s.active === 1 ? "启用" : "停用"} />,
              <span key="op" className="flex gap-2">
                <Btn kind="subtle" onClick={() => startSubEdit(s)}>改名 / 翻译</Btn>
                <Btn kind="subtle" onClick={() => toggleSub(s)}>{s.active === 1 ? "停用" : "启用"}</Btn>
                <Btn kind="danger" onClick={() => setConfirm({ kind: "subcategory", id: s.id, title: `删除子类目「${s.name}」？`, desc: "有站点的子类目将拒绝删除，请先移走归属。" })}>删除</Btn>
              </span>,
            ])}
          />
        ) : <EmptyState title="暂无子类目" desc="还没有 Fun Web 子类目（应用 migration-019 后应有成人视频 / 影视 / VPN / 体育直播四项）。" />}
      </Section>
      <form onSubmit={addSub} className="mt-4 grid gap-3 rounded-2xl border border-white/10 bg-[#0d1428] p-4 sm:grid-cols-4">
        <Field label="新子类目 slug" value={subForm.slug} onChange={(v) => setSubForm({ ...subForm, slug: v })} placeholder="如 new-sub" required />
        <Field label="英文标准名" value={subForm.name} onChange={(v) => setSubForm({ ...subForm, name: v })} hint="十语言缺译时前台回退该名" required />
        <Field label="排序" value={subForm.sort_order} onChange={(v) => setSubForm({ ...subForm, sort_order: v })} type="number" />
        <div className="sm:col-span-4">
          <p className="mb-2 text-xs text-zinc-400">十语言名称（F3 C1：新建时填写，各语言留空 = 前台回退英文标准名；保存后也可在“改名 / 翻译”里补填）。</p>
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
                placeholder={subForm.name || "与英文标准名相同可留空"}
              />
            ))}
          </div>
        </div>
        <div className="sm:col-span-4"><Btn type="submit">新增子类目</Btn></div>
      </form>

      {subEdit ? (
        <Section
          title={`子类目：${subEdit.sub.slug}`}
          desc="改名（英文标准名）、排序、显隐；各语言名留空 = 删除该语言翻译，前台回退英文。保存后前台 Fun Web 列表即刻同步，已记审计。"
          actions={<Btn kind="ghost" onClick={() => subEditGuard(() => setSubEdit(null))}>关闭</Btn>}
        >
          <div className="mb-4">
            <Tabs<string> tabs={TR_LOCALES.map((l) => ({ value: l, label: l }))} value={subEdit.locale} onChange={(v) => setSubEdit({ ...subEdit, locale: v })} />
          </div>
          {subEdit.sub.missing_locales.length > 0 ? (
            <p className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-100/90">
              缺译语言：{subEdit.sub.missing_locales.join("、")}（前台回退英文名）。
            </p>
          ) : null}
          <form onSubmit={saveSubEdit} className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-2">
            <Field label="英文标准名" value={subEdit.name} onChange={(v) => setSubEdit({ ...subEdit, name: v })} required />
            <Field label="排序" value={subEdit.sort_order} onChange={(v) => setSubEdit({ ...subEdit, sort_order: v })} type="number" />
            <Field label={`名称（${subEdit.locale}，留空回退英文）`} value={subEdit.names[subEdit.locale] ?? ""} onChange={(v) => setSubEdit({ ...subEdit, names: { ...subEdit.names, [subEdit.locale]: v } })} />
            <Check label="启用（前台显示）" checked={subEdit.active} onChange={(v) => setSubEdit({ ...subEdit, active: v })} />
            <div className="flex gap-2 sm:col-span-2">
              <Btn type="submit">保存子类目</Btn>
            </div>
          </form>
        </Section>
      ) : null}

      {/* 统一工具栏：搜索 / 筛选 / 状态 */}
      <Card className="mt-8 flex flex-wrap items-end gap-3 p-4">
        <div className="w-full sm:w-64">
          <label className="mb-1 block text-sm font-medium text-zinc-200">搜索（名称 / slug）</label>
          <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="搜索平台名称或 slug…" />
        </div>
        <div className="w-44">
          <SelectField label="分类" value={category} onChange={(v) => { setCategory(v); setPage(1); }}
            options={[{ value: "", label: "全部分类" }, ...cats.map((c) => ({ value: c.slug, label: catDisplayName(c) }))]} />
        </div>
        <div className="w-36">
          <SelectField label="状态" value={status} onChange={(v) => { setStatus(v); setPage(1); }}
            options={[{ value: "", label: "全部" }, { value: "active", label: "已上架" }, { value: "inactive", label: "已下线" }]} />
        </div>
        <Check label="仅看已删除" checked={deleted} onChange={(v) => { setDeleted(v); setPage(1); }} />
        <Btn kind="subtle" onClick={exportCsv}>导出 CSV</Btn>
        <Btn kind="subtle" onClick={() => fileRef.current?.click()}>导入 CSV</Btn>
        <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importCsv(f); e.target.value = ""; }} />
      </Card>

      {showForm ? (
        <form onSubmit={submit} className="mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 shadow-[0_8px_30px_rgba(2,6,23,0.45)] sm:grid-cols-2">
          <h3 className="text-base font-semibold text-white sm:col-span-2">{editingId ? "编辑平台" : "新增平台"}</h3>
          <Field label="Slug" value={form.slug} onChange={set("slug")} required hint="唯一标识，如 binance；创建后请勿随意更改。" />
          <Field label="名称" value={form.name} onChange={set("name")} required />
          <Field label="品牌名" value={form.brand_name} onChange={set("brand_name")} />
          <SelectField label="分类" value={form.category} onChange={set("category")}
            options={cats.map((c) => ({ value: c.slug, label: catDisplayName(c) }))} />
          {form.category === "fun-web" ? (
            <div className="sm:col-span-2">
              <p className="mb-1 block text-sm font-medium text-zinc-200">所属子类目</p>
              {subs.length === 0 ? (
                <EmptyState title="暂无子类目" desc="请先在上方“Fun Web 子类目”新增（或先应用 migration-019）。" />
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
              <p className="mt-1 text-xs text-zinc-500">可多选；保存平台时一并保存归属（已记审计）。</p>
            </div>
          ) : null}
          <Field label="官方链接" value={form.official_url} onChange={set("official_url")} placeholder="https://" error={urlErr(form.official_url)} hint="官网未核实可留空，不编造链接。" />
          <Field label="推广链接" value={form.affiliate_url} onChange={set("affiliate_url")} placeholder="https://" error={urlErr(form.affiliate_url)} hint="Affiliate 推广链接，与官方链接分开配置。" />
          <Field label="备用链接" value={form.backup_url} onChange={set("backup_url")} placeholder="https://" error={urlErr(form.backup_url)} />
          <Field label="品牌色" value={form.brand_color} onChange={set("brand_color")} hint="十六进制颜色，如 #7C5CFF。" />
          <div>
            <Check label="品牌色已核实" checked={form.brand_color_verified} onChange={set("brand_color_verified")} />
            {form.brand_color_verified ? (
              <p className="mt-1 text-xs text-zinc-500">已从官方 Logo 资产核实该品牌主色。</p>
            ) : (
              <p className="mt-1 text-xs text-amber-300">未核实：当前为暂用值，上线前须从官方 Logo 资产提取真实值并更新品牌色后勾选。</p>
            )}
          </div>
          <Field label="排序（留空自动排到末尾；冲突时自动顺移）" value={form.sort_order} onChange={set("sort_order")} type="number" />
          <Field label="一句话介绍" value={form.tagline} onChange={set("tagline")} />
          <Field label="Logo 地址（URL 或站内路径）" value={form.logo_path} onChange={set("logo_path")} placeholder="/platforms/xxx.svg 或 https://…" hint="官方资源填官方 URL；二次设计填 /platforms/xxx.svg 站内路径。也可以点下方「上传 Logo」直接上传文件（走 /api/uploads，上传后自动填入本栏，仍须点「保存」才写入 D1）。" error={form.logo_path && !isHttpUrl(form.logo_path) && !form.logo_path.startsWith("/") ? "须为 http(s) URL 或以 / 开头的站内路径。" : undefined} />
          <SelectField label="Logo 来源" value={form.logo_kind} onChange={set("logo_kind")}
            options={[{ value: "jb8", label: "二次设计（JB8.ai）" }, { value: "official", label: "官方（Brand Kit / 官网资源）" }, { value: "user", label: "用户提供（用户上传的品牌标志）" }]} />
          <Field label="Logo 来源说明" value={form.logo_source} onChange={set("logo_source")} placeholder="官方：Brand Kit 页面或资源出处；二次设计：设计说明；用户提供：用户上传文件说明" hint="须按实际来源如实记录；不可把二次设计标成官方，不可把用户提供的图标成官方或二次设计。官方 / 用户提供 Logo 必填。" />
          {(() => {
            const entry = form.slug ? getLogoEntry(form.slug) : undefined;
            const showPreview = Boolean(form.logo_path) || entry?.status === "ready" || entry?.status === "text_chip";
            if (!showPreview) return null;
            const previewSrc = resolveLogoPath(form.slug, form.logo_path);
            const chip = logoNeedsLightChip(form.slug, form.logo_path);
            const textChip = logoNeedsTextChip(form.slug);
            const statusText =
              entry?.status === "ready"
                ? `新 PNG 已启用：前台显示 /platforms/${form.slug}.png（D1 logo_path 未改动，仍为旧地址）${entry.note ? `；${entry.note}` : ""}`
                : entry?.status === "text_chip"
                  ? `纯文字 chip：前台显示品牌色底 + 系统字体品牌名（无 Logo 文件，不渲染图片）${entry.note ? `；${entry.note}` : ""}`
                  : entry?.status === "quality_insufficient"
                    ? `质量不足：前台仍显示旧 Logo，不拿新图顶替${entry.note ? `；${entry.note}` : ""}`
                    : entry?.status === "restricted"
                      ? `受限：前台仍显示现有 JB8 二次设计，不上线官方素材${entry.note ? `；${entry.note}` : ""}`
                      : "不在本轮 Logo 清单内：前台显示原 logo_path。";
            return (
              <div className="sm:col-span-2">
                <p className="mb-2 text-sm font-medium text-zinc-200">Logo 预览{form.logo_kind === "official" ? "（官方）" : form.logo_kind === "user" ? "（用户提供）" : "（二次设计）"}</p>
                <div className="flex flex-wrap items-center gap-4">
                  <span className="flex flex-col items-center gap-1">
                    {textChip ? (
                      <span className="flex h-12 items-center rounded-xl border border-white/10 bg-[#050914] px-2">
                        <LogoTextChip slug={form.slug} name={form.name || form.slug} size="md" />
                      </span>
                    ) : (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={previewSrc} alt="平台 Logo 预览（深色底）" width={120} height={48} className={chip ? "h-12 w-auto max-w-40 rounded-xl border border-white/10 bg-white object-contain p-1" : "h-12 w-auto max-w-40 rounded-xl border border-white/10 bg-[#050914] object-contain p-1"} />
                      </>
                    )}
                    <span className="text-xs text-zinc-500">深色底</span>
                  </span>
                  <span className="flex flex-col items-center gap-1">
                    {textChip ? (
                      <span className="flex h-12 items-center rounded-xl border border-black/10 bg-white px-2">
                        <LogoTextChip slug={form.slug} name={form.name || form.slug} size="md" />
                      </span>
                    ) : (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={previewSrc} alt="平台 Logo 预览（浅色底）" width={120} height={48} className="h-12 w-auto max-w-40 rounded-xl border border-black/10 bg-white object-contain p-1" />
                      </>
                    )}
                    <span className="text-xs text-zinc-500">浅色底</span>
                  </span>
                  <span className="flex flex-col items-start gap-2">
                    <label className="inline-flex cursor-pointer items-center rounded-full border border-white/15 px-3 py-1.5 text-xs text-slate-200 hover:border-white/30">
                      {logoUploading ? "上传中…" : "上传 Logo（PNG / SVG / WebP）"}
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
                      <Btn kind="subtle" onClick={() => setForm((f) => ({ ...f, logo_path: "" }))}>清除 Logo 地址</Btn>
                    ) : null}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-zinc-400">{statusText}</p>
                <p className="mt-1 text-xs text-zinc-500">上传后须点「保存」才写入 D1；删除 = 清空地址后保存（旧地址保留在 logo_path_prev，可回滚）。</p>
                {editingId && logoPrev ? (
                  <p className="mt-2 text-sm text-zinc-400">
                    上一地址：<code className="break-all text-xs text-[#7cc4ff]">{logoPrev}</code>{" "}
                    <Btn kind="subtle" onClick={() => void rollbackLogo()}>回滚到上一地址</Btn>
                  </p>
                ) : null}
              </div>
            );
          })()}
          <div className="sm:col-span-2"><Area label="描述" value={form.description} onChange={set("description")} /></div>
          <Check label="精选" checked={form.featured} onChange={set("featured")} />
          <Check label="上架" checked={form.active} onChange={set("active")} />
          <Check label="成人内容（18+，前台显示 18+ 徽章与成人合规区）" checked={form.is_adult} onChange={set("is_adult")} />
          <div className="flex gap-2 sm:col-span-2">
            <Btn type="submit">保存</Btn>
            <Btn kind="ghost" onClick={cancelForm}>取消</Btn>
          </div>
        </form>
      ) : null}

      {/* 批量操作栏：选中后出现 */}
      {selected.length > 0 ? (
        <div className="sticky top-[68px] z-30 mt-6 flex flex-wrap items-center gap-2 rounded-2xl border border-[#7C5CFF]/40 bg-[#0d1428]/95 p-3 shadow-[0_8px_30px_rgba(124,92,255,0.25)] backdrop-blur">
          <span className="text-sm text-zinc-200">已选 <b className="text-white">{selected.length}</b> 个平台</span>
          <Btn kind="subtle" onClick={() => batch("enable")}>批量启用</Btn>
          <Btn kind="subtle" onClick={() => batch("disable")}>批量停用</Btn>
          <Btn kind="subtle" onClick={() => batch("archive")}>批量下线归档</Btn>
          <button onClick={() => setSelected([])} className="ml-auto text-sm text-zinc-400 hover:text-white">清除选择</button>
        </div>
      ) : null}

      <Section title={list ? `全部平台（共 ${list.total} 家）` : "全部平台"} desc="勾选行首复选框可批量操作；删除为软删除，可恢复。">
        {list && list.items.length > 0 ? (
          <Table
            headers={["", "平台", "Slug", "分类", "排序", "启用", "总体评分", "展示数据", "操作"]}
            rows={list.items.map((p) => [
              <input key="c" type="checkbox" aria-label={`选择 ${p.name}`} checked={selected.includes(p.id)} onChange={(e) => setSelected((s) => e.target.checked ? [...s, p.id] : s.filter((x) => x !== p.id))} className="h-4 w-4 accent-[#7C5CFF]" />,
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
                {getLogoEntry(p.slug)?.status === "ready" ? <StatusPill text="新 PNG" tone="gold" /> : null}
                {p.featured === 1 ? <StatusPill text="精选" tone="gold" /> : null}
                {p.deleted_at ? <StatusPill text="已删除" tone="red" /> : null}
              </span>,
              <code key="s" className="text-xs text-[#7cc4ff]">{p.slug}</code>,
              cats.find((c) => c.slug === p.category)?.name ?? p.category,
              String(p.sort_order), <StatusPill key="a" text={p.active === 1 ? "上架" : "下线"} />,
              <Btn key="r" kind="subtle" onClick={() => void loadRating(p)}>查看 / 调分</Btn>,
              <span key="d">浏览 {p.views ?? 0} · 热度 {p.hotness ?? 0} · 点击 {p.displayClicks ?? 0}{p.manualCounts && p.manualCounts.length > 0 ? <StatusPill text="手动" tone="gold" /> : null}</span>,
              <span key="op" className="flex flex-wrap gap-2">
                {p.deleted_at ? (
                  <Btn kind="subtle" onClick={() => restore(p.id)}>恢复</Btn>
                ) : (
                  <>
                    <Btn kind="subtle" onClick={() => startEdit(p)}>编辑</Btn>
                    <Btn kind="subtle" onClick={() => void loadTranslations(p)}>翻译</Btn>
                    <Btn kind="subtle" onClick={() => void loadDetailSections(p)}>详情三区</Btn>
                    <Btn kind="subtle" onClick={() => router.push(`/admin/platforms/rewards?platform=${p.slug}`)}>奖励 / FAQ</Btn>
                    <Btn kind="subtle" onClick={() => openCounts(p)}>数据</Btn>
                    <Btn kind="subtle" onClick={() => void loadTags(p)}>标签</Btn>
                    <Btn kind="danger" onClick={() => askRemove(p)}>删除</Btn>
                  </>
                )}
              </span>,
            ])}
          />
        ) : (
          <EmptyState title="暂无平台" desc="当前筛选条件下没有平台记录，可调整筛选或新增平台。" action={<Btn onClick={startCreate}>+ 新增平台</Btn>} />
        )}
      </Section>

      {list ? <Pager page={list.page} pages={list.pages} total={list.total} onPage={setPage} /> : null}

      {rating ? (
        <Section
          title={`总体评分：${rating.platform.name}`}
          desc="V3.8 第 2 节：前台只显示一个分数和星级，绝不显示任何“编辑评分”标识；手动调整只在后台审计日志与下方历史里可见。"
          actions={<Btn kind="ghost" onClick={() => ratingGuard(() => setRating(null))}>关闭</Btn>}
        >
          <div className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-zinc-500">当前生效分数</p>
              <p className="mt-1 text-2xl font-bold text-white">{rating.effectiveRating === null ? "暂无评分" : `${rating.effectiveRating.toFixed(1)} 分`}</p>
              <p className="mt-1 text-xs text-zinc-500">{rating.lockedManual ? "手动锁定（管理员调整）" : rating.autoRating === null ? "模拟默认分（真实评价不足 5 条时显示）" : "自动计算（有效用户评价平均）"}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">自动计算分（有效评价）</p>
              <p className="mt-1 text-lg font-semibold text-zinc-100">{rating.autoRating === null ? "暂无评价" : `${rating.autoRating.toFixed(1)} 分`}</p>
              <p className="mt-1 text-xs text-zinc-500">有效评价 {rating.reviewCount} 条（前台显示 {rating.displayReviewCount} 条）</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">手动调整</p>
              <p className="mt-1 text-sm text-zinc-200">{rating.manual ? `${rating.manual.manual_rating.toFixed(1)} 分 · ${rating.manual.reason}` : "无手动调整"}</p>
              <p className="mt-1 text-xs text-zinc-500">{rating.manual ? `${rating.manual.created_at.slice(0, 19).replace("T", " ")}` : ""}</p>
            </div>
          </div>
          <div className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-2">
            <Field label="调整为（0–5 分，保留一位小数）" value={ratingForm.value} onChange={(v) => setRatingForm({ ...ratingForm, value: v })} type="number" placeholder="如 4.5" />
            <Field label="调整原因（必填，记审计）" value={ratingForm.reason} onChange={(v) => setRatingForm({ ...ratingForm, reason: v })} placeholder="如：合作方最新评测上调" />
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Btn onClick={() => void saveRating()}>保存手动评分</Btn>
              {rating.lockedManual ? <Btn kind="subtle" onClick={() => void revertRating()}>改回自动计算</Btn> : null}
            </div>
          </div>
          <div className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-2">
            <Field label={`默认评分（当前 ${rating.defaultRating.toFixed(1)} 分；真实评价不足 5 条时前台显示该分，默认 5.0）`} value={defaultForm.value} onChange={(v) => setDefaultForm({ ...defaultForm, value: v })} type="number" placeholder="如 5.0" />
            <Field label={`默认评价数（当前 ${rating.defaultReviewCount} 条；真实评价不足 5 条时前台显示该数，模拟默认 35 条）`} value={defaultForm.count} onChange={(v) => setDefaultForm({ ...defaultForm, count: v })} type="number" placeholder="如 35" />
            <Field label={`默认 5 星条数（当前 ${rating.defaultStars5 === null ? "未设置" : `${rating.defaultStars5} 条`}；五档同时填、总和须为 35 条才生效）`} value={defaultForm.stars5} onChange={(v) => setDefaultForm({ ...defaultForm, stars5: v })} type="number" placeholder="如 30" />
            <Field label={`默认 4 星条数（当前 ${rating.defaultStars4 === null ? "未设置" : `${rating.defaultStars4} 条`}；五档同时填、总和须为 35 条才生效）`} value={defaultForm.stars4} onChange={(v) => setDefaultForm({ ...defaultForm, stars4: v })} type="number" placeholder="如 3" />
            <Field label={`默认 3 星条数（当前 ${rating.defaultStars3 === null ? "未设置" : `${rating.defaultStars3} 条`}；五档同时填、总和须为 35 条才生效）`} value={defaultForm.stars3} onChange={(v) => setDefaultForm({ ...defaultForm, stars3: v })} type="number" placeholder="如 1" />
            <Field label={`默认 2 星条数（当前 ${rating.defaultStars2 === null ? "未设置" : `${rating.defaultStars2} 条`}；五档同时填、总和须为 35 条才生效）`} value={defaultForm.stars2} onChange={(v) => setDefaultForm({ ...defaultForm, stars2: v })} type="number" placeholder="如 1" />
            <Field label={`默认 1 星条数（当前 ${rating.defaultStars1 === null ? "未设置" : `${rating.defaultStars1} 条`}；五档同时填、总和须为 35 条才生效）`} value={defaultForm.stars1} onChange={(v) => setDefaultForm({ ...defaultForm, stars1: v })} type="number" placeholder="如 0" />
            {(() => {
              const starKeys = ["stars5", "stars4", "stars3", "stars2", "stars1"] as const;
              const nums = starKeys.map((k) => Number(defaultForm[k]));
              if (starKeys.every((k) => defaultForm[k] !== "") && nums.every((n) => Number.isInteger(n) && n >= 0 && n <= 100)) {
                const total = nums.reduce((a, b) => a + b, 0);
                if (total === 35) {
                  const derived = Math.round(((5 * nums[0] + 4 * nums[1] + 3 * nums[2] + 2 * nums[3] + 1 * nums[4]) / total) * 10) / 10;
                  return <p className="text-xs text-zinc-400 sm:col-span-2">星数推导：{nums[0]} 条 5 星 + {nums[1]} 条 4 星 + {nums[2]} 条 3 星 + {nums[3]} 条 2 星 + {nums[4]} 条 1 星 → 默认展示 {derived.toFixed(1)} 分 / {total} 条（保存后评分与条数按此推导写入，分布直接取显式星数）。</p>;
                }
                return <p className="text-xs text-amber-400/90 sm:col-span-2">星数总和当前为 {total} 条，必须为 35 条才能保存（35 人模拟评分）。</p>;
              }
              return <p className="text-xs text-zinc-500 sm:col-span-2">留空五档星数时，保存默认评分与条数并清除已存星数分布（分布改按评分拆分）。</p>;
            })()}
            <Field label="修改原因（必填，记审计）" value={defaultForm.reason} onChange={(v) => setDefaultForm({ ...defaultForm, reason: v })} placeholder="如：新平台默认展示五星" />
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Btn onClick={() => void saveDefaultRating()}>保存默认评分</Btn>
            </div>
          </div>
          {rating.history.length > 0 ? (
            <div className="bg-[#111a30] px-4 pb-4">
              <p className="mb-2 text-sm font-medium text-zinc-200">调整历史</p>
              <ul className="space-y-1.5 text-sm text-zinc-400">
                {rating.history.map((h) => (
                  <li key={h.id} className="flex flex-wrap gap-2">
                    <span>{h.created_at.slice(0, 19).replace("T", " ")}</span>
                    <span className="font-medium text-zinc-200">{h.manual_rating.toFixed(1)} 分</span>
                    <span>{h.reason}</span>
                    <StatusPill text={h.active === 1 ? "生效中" : "已撤销"} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Section>
      ) : null}

      {counts ? (
        <Section
          title={`展示数据：${counts.platform.name}`}
          desc="浏览量、热度与展示点击数为展示用数字：手动值锁定后前台即刻显示，不再被自动统计覆盖；改回自动请到“数据调整”页。每次修改须填原因并记审计。浏览量、热度与展示点击数自动值均为按平台种子生成的固定默认值（300–1200），三值盐值各不相同。展示点击数不是真实点击，不影响点击榜单与排序。"
          actions={<Btn kind="ghost" onClick={() => countsGuard(() => setCounts(null))}>关闭</Btn>}
        >
          <div className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-2">
            <Field label="浏览量（未手动改时为种子默认值 300–1200）" value={countsForm.views} onChange={(v) => setCountsForm({ ...countsForm, views: v })} type="number" />
            <Field label="热度（未手动改时为种子默认值 300–1200）" value={countsForm.hotness} onChange={(v) => setCountsForm({ ...countsForm, hotness: v })} type="number" />
            <Field label="展示点击数（未手动改时为种子默认值 300–1200；不是真实点击）" value={countsForm.clicks} onChange={(v) => setCountsForm({ ...countsForm, clicks: v })} type="number" />
            <Field label="修改原因（必填，记审计）" value={countsForm.reason} onChange={(v) => setCountsForm({ ...countsForm, reason: v })} placeholder="如：新品上线展示需要" />
            <div className="flex flex-wrap items-end gap-2">
              <Btn onClick={() => void saveCounts()}>保存展示数据</Btn>
            </div>
          </div>
        </Section>
      ) : null}

      {tagDlg ? (
        <Section
          title={`标签：${tagDlg.platform.name}`}
          desc="勾选该平台的业务标签（多选）；保存后前台卡片与详情页即刻显示，分类页可按标签筛选。停用的标签不可勾选；标签本身（改名/新增/删除）在「标签管理」页维护。"
          actions={<Btn kind="ghost" onClick={closeTagDlg}>关闭</Btn>}
        >
          <div className="bg-[#111a30] p-4">
            {tagDlg.tags.length === 0 ? (
              <EmptyState title="暂无标签" desc="请先到「标签管理」页新增（标签表未建时请先应用 migration-016）。" />
            ) : (
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {tagDlg.tags.filter((t) => t.active).map((t) => (
                  <Check
                    key={t.id}
                    label={`${t.names["zh-CN"] || t.names.en}（${t.slug}）`}
                    checked={tagAssign.includes(t.id)}
                    onChange={(v) => setTagAssign((cur) => (v ? [...cur, t.id] : cur.filter((x) => x !== t.id)))}
                  />
                ))}
                {tagDlg.tags.filter((t) => !t.active).map((t) => (
                  <span key={t.id} className="text-sm text-zinc-600 line-through" title="已停用，不可打标">
                    {t.names["zh-CN"] || t.names.en}（{t.slug}）
                  </span>
                ))}
              </div>
            )}
            <p className="mt-3 text-xs text-zinc-500">已打 {tagAssign.length} 个标签；保存后记审计（platform.tags.update），前台详情页缓存即刻失效。</p>
            <div className="mt-3 flex gap-2">
              <Btn onClick={() => void saveTags()}>保存标签</Btn>
              <Btn kind="ghost" onClick={closeTagDlg}>取消</Btn>
            </div>
          </div>
        </Section>
      ) : null}

      {tr ? (
        <Section
          title={`多语言翻译：${tr.platform.name}`}
          desc="按语言编辑简介与官方/推广/备用链接；链接留空 = 沿用平台主链接。状态为“已发布”该语言才在前台生效；缺语言时下方会明确列出警告，前台缺失语言只回退英文并标注机器翻译，绝不显示中文。"
          actions={<Btn kind="ghost" onClick={() => trGuard(() => setTr(null))}>关闭</Btn>}
        >
          <div className="mb-4">
            <Tabs<string> tabs={TR_LOCALES.map((l) => ({ value: l, label: l }))} value={trLocale} onChange={(v) => void loadTranslations(tr.platform, v)} />
          </div>
          {tr.completeness && tr.completeness.warnings.length > 0 ? (
            <div role="alert" className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5">
              <p className="text-sm font-semibold text-amber-200">⚠ 多语言未齐全：</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-amber-100/90">
                {tr.completeness.warnings.map((w) => <li key={w}>{w}</li>)}
              </ul>
            </div>
          ) : null}
          <form onSubmit={saveTranslation} className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-2">
            <Field label={`名称（${trLocale}）`} value={trForm.name} onChange={(v) => setTrForm({ ...trForm, name: v })} />
            <Field label={`一句话介绍（${trLocale}）`} value={trForm.tagline} onChange={(v) => setTrForm({ ...trForm, tagline: v })} />
            <div className="sm:col-span-2"><Area label={`描述（${trLocale}）`} value={trForm.description} onChange={(v) => setTrForm({ ...trForm, description: v })} rows={4} /></div>
            <Field label={`官方链接（${trLocale}，留空用主链接）`} value={trForm.official_url} onChange={(v) => setTrForm({ ...trForm, official_url: v })} placeholder="https://" error={urlErr(trForm.official_url)} />
            <Field label={`推广链接（${trLocale}，留空用主链接）`} value={trForm.affiliate_url} onChange={(v) => setTrForm({ ...trForm, affiliate_url: v })} placeholder="https://" error={urlErr(trForm.affiliate_url)} />
            <Field label={`备用链接（${trLocale}，留空用主链接）`} value={trForm.backup_url} onChange={(v) => setTrForm({ ...trForm, backup_url: v })} placeholder="https://" error={urlErr(trForm.backup_url)} />
            <SelectField label="状态" value={trForm.status} onChange={(v) => setTrForm({ ...trForm, status: v })}
              options={[{ value: "draft", label: "草稿" }, { value: "reviewed", label: "已校对" }, { value: "published", label: "已发布" }]} />
            <div className="flex items-end gap-2">
              <Btn type="submit">保存{trLocale}翻译</Btn>
            </div>
          </form>
        </Section>
      ) : null}

      {ds ? (
        <Section
          title={`详情三区：${ds.platform.name}`}
          desc="参与条件 / 操作指引 / 风险披露（migration-012）。标题留空 = 沿用类别模板标题；正文必填；状态“草稿”前台不显示。到期日（F3 C5）：留空 = 不过期，到期后前台不再展示该区（后台仍可见、可编辑）。删除行后前台回退到类别模板/平台覆盖内容，不留空区。Fun Web 平台同样在此编辑。"
          actions={<Btn kind="ghost" onClick={() => dsGuard(() => setDs(null))}>关闭</Btn>}
        >
          <div className="mb-4">
            <Tabs<string> tabs={TR_LOCALES.map((l) => ({ value: l, label: l }))} value={dsLocale} onChange={(v) => { setDsLocale(v); dsFill(ds.items, v, dsSection); }} />
          </div>
          <form onSubmit={saveDetailSection} className="grid gap-4 bg-[#111a30] p-4 sm:grid-cols-2">
            <SelectField label="分区" value={dsSection} onChange={(v) => { setDsSection(v); dsFill(ds.items, dsLocale, v); }}
              options={DS_SECTIONS.map((s) => ({ value: s.value, label: s.label }))} />
            <SelectField label="状态" value={dsForm.status} onChange={(v) => setDsForm({ ...dsForm, status: v })}
              options={[{ value: "published", label: "已发布" }, { value: "draft", label: "草稿" }]} />
            <Field label={`标题（${dsLocale}，留空用模板标题）`} value={dsForm.title} onChange={(v) => setDsForm({ ...dsForm, title: v })} />
            <Field label="排序" value={dsForm.sort_order} onChange={(v) => setDsForm({ ...dsForm, sort_order: v })} type="number" />
            <Field label="到期日（YYYY-MM-DD）" value={dsForm.expires_at} onChange={(v) => setDsForm({ ...dsForm, expires_at: v })} type="date" hint="留空 = 不过期；到期后前台不再展示该区内容（后台仍可见、可编辑）。" />
            <div className="sm:col-span-2"><Area label={`正文（${dsLocale}）`} value={dsForm.body} onChange={(v) => setDsForm({ ...dsForm, body: v })} rows={6} /></div>
            <div className="flex items-end gap-2 sm:col-span-2">
              <Btn type="submit">保存{dsLocale}「{DS_SECTIONS.find((s) => s.value === dsSection)?.label}」</Btn>
            </div>
          </form>
          {ds.items.length > 0 ? (
            <div className="bg-[#111a30] px-4 pb-4">
              <p className="mb-2 text-sm font-medium text-zinc-200">已有行（共 {ds.items.length} 条）</p>
              <ul className="space-y-1.5 text-sm text-zinc-400">
                {ds.items.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2">
                    <code className="text-xs text-[#7cc4ff]">{r.locale}</code>
                    <span>{DS_SECTIONS.find((s) => s.value === r.section)?.label ?? r.section}</span>
                    <span className="max-w-64 truncate">{r.title ?? "（模板标题）"}</span>
                    <StatusPill text={r.status === "published" ? "已发布" : "草稿"} />
                    <Btn kind="danger" onClick={() => void deleteDetailSection(r)}>删除</Btn>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <EmptyState title="暂无三区行" desc="该平台暂无后台写入的三区行，前台按类别模板/平台覆盖显示。" />
          )}
        </Section>
      ) : null}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.title ?? ""}
        desc={confirm?.desc}
        confirmLabel="确认删除"
        onConfirm={doConfirm}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
