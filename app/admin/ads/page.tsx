"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, Btn, Check, Err, Field, Area, isHttpUrl, Ok, Pager, SearchInput, SelectField, useDirtyGuard, useErr, type PageData } from "../client";
import { Card, ConfirmDialog, EmptyState, ErrorState, PageHead, Section, SkeletonCards, SkeletonTable, StatusPill, Table, Tabs } from "../ui";
import { HBarList } from "../charts";
import ImageUploader from "@/components/ImageUploader";
import { isSafeImageUrl } from "@/lib/uploads";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface Slot { id: string; code: string; name: string; placement: string; sizes: string; device: string; active: number; campaign_count: number }
interface Advertiser { id: string; name: string; contact_name: string; contact_email: string; contact_im: string; status: string; notes: string; creative_count: number; approved_creative_count: number; campaign_count: number; impressions: number; clicks: number; created_at: string; updated_at: string }
interface AdvertiserReportRow { campaignId: string; campaignName: string; slotCode: string; impressions: number; clicks: number; uniqueUsers: number; ctr: number | null }
interface AdvertiserReport { advertiserId: string; advertiserName: string; totals: { impressions: number; clicks: number; uniqueUsers: number; ctr: number | null; campaigns: number }; rows: AdvertiserReportRow[] }
/** 服务端报表聚合：总数与按广告位汇总均对 ad_events 全表聚合（/api/admin/ads/report）。 */
interface AdsReport { totals: { impressions: number; clicks: number }; bySlot: Array<{ slot: string; campaigns: number; impressions: number; clicks: number }> }
interface Creative { id: string; slot_id: string; slot_code: string; advertiser: string; advertiser_id: string | null; advertiser_name: string; advertiser_status: string | null; title: string; body: string; image_url: string; target_url: string; locale: string; status: string; version: number }
interface Campaign { id: string; name: string; slot_id: string; slot_code: string; creative_id: string; creative_title: string; status: string; starts_at: string | null; ends_at: string | null; priority: number; weight: number; device: string; locale: string; country: string; impressions: number; clicks: number; freq_cap_per_day: number | null; max_impressions: number | null; max_clicks: number | null }

const SLOT_EMPTY = { code: "", name: "", placement: "", sizes: "", device: "all", active: true };
const ADV_EMPTY = { name: "", contact_name: "", contact_email: "", contact_im: "", status: "active", notes: "" };
const CR_EMPTY = { slot_id: "", advertiser_id: "", advertiser: "", title: "", body: "", image_url: "", target_url: "", locale: "zh-CN", status: "draft" };
const CAMP_EMPTY = { name: "", slot_id: "", creative_id: "", status: "draft", starts_at: "", ends_at: "", priority: "0", weight: "1", device: "all", locale: "", country: "", freq_cap_per_day: "", max_impressions: "", max_clicks: "" };

type Tab = "slots" | "advertisers" | "creatives" | "campaigns" | "report" | "schedule";

/** 广告系统：广告位 / 广告主 / 素材 / 活动 / 数据报表 / 排期日历分层管理；统计只用 ad_events 真实记录。 */
export default function AdminAdsPage() {
  const adminLocale = resolveAdminLocale();
  const t = getAdminDict(adminLocale).ads;
  const uploadLabels = getAdminDict(adminLocale).imageUploader;
  // 支持总览 / 其他页以 ?tab=xxx 深链进入对应标签页（懒初始化，避免 effect 内同步 setState）。
  const [tab, setTab] = useState<Tab>(() => {
    if (typeof window === "undefined") return "slots";
    const t = new URLSearchParams(window.location.search).get("tab");
    return t === "slots" || t === "advertisers" || t === "creatives" || t === "campaigns" || t === "report" || t === "schedule"
      ? t
      : "slots";
  });
  const [slots, setSlots] = useState<PageData<Slot> | null>(null);
  const [advertisers, setAdvertisers] = useState<PageData<Advertiser> | null>(null);
  const [advForm, setAdvForm] = useState(ADV_EMPTY);
  const [advEdit, setAdvEdit] = useState<string | null>(null);
  const [showAdvForm, setShowAdvForm] = useState(false);
  const [advReport, setAdvReport] = useState<AdvertiserReport | null>(null);
  const [advReportId, setAdvReportId] = useState<string | null>(null);
  // 广告主敏感操作二次确认：改名（一次生效）、停用/启用、删除。
  const [advConfirm, setAdvConfirm] = useState<{ id: string; title: string; desc: string; label: string; action: "save" | "status" | "delete"; payload?: Record<string, unknown> } | null>(null);
  const [creatives, setCreatives] = useState<PageData<Creative> | null>(null);
  const [campaigns, setCampaigns] = useState<PageData<Campaign> | null>(null);
  const [allCreatives, setAllCreatives] = useState<Creative[]>([]);
  const [allCampaigns, setAllCampaigns] = useState<Campaign[]>([]);
  const [allSlots, setAllSlots] = useState<Slot[]>([]);
  const [serverReport, setServerReport] = useState<AdsReport | null>(null);
  const [page, setPage] = useState(1);
  const [advPage, setAdvPage] = useState(1);
  const [advQ, setAdvQ] = useState("");
  const [slotForm, setSlotForm] = useState(SLOT_EMPTY);
  const [slotEdit, setSlotEdit] = useState<string | null>(null);
  const [showSlotForm, setShowSlotForm] = useState(false);
  const [crForm, setCrForm] = useState(CR_EMPTY);
  const [crEdit, setCrEdit] = useState<string | null>(null);
  const [showCrForm, setShowCrForm] = useState(false);
  const [campForm, setCampForm] = useState(CAMP_EMPTY);
  const [campEdit, setCampEdit] = useState<string | null>(null);
  const [showCampForm, setShowCampForm] = useState(false);
  const [okMsg, setOkMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [confirm, setConfirm] = useState<{ kind: "slot" | "creative" | "campaign"; id: string; title: string; desc: string } | null>(null);
  const [crQ, setCrQ] = useState("");
  // F2 G3：未保存离开提醒（广告位/广告主/素材/投放四张表单）。
  // 打开表单瞬间抓一次快照（新建=空表单，编辑=原值），之后与快照比对。
  const useFormOrig = <T,>(show: boolean, form: T, empty: T) => {
    const [orig, setOrig] = useState<T>(empty);
    const prevShow = useRef(false);
    useEffect(() => {
      if (show && !prevShow.current) setOrig(form);
      prevShow.current = show;
    }, [show, form]);
    return orig;
  };
  const slotOrig = useFormOrig(showSlotForm, slotForm, SLOT_EMPTY);
  const advOrig = useFormOrig(showAdvForm, advForm, ADV_EMPTY);
  const crOrig = useFormOrig(showCrForm, crForm, CR_EMPTY);
  const campOrig = useFormOrig(showCampForm, campForm, CAMP_EMPTY);
  const { guard, discardDialog } = useDirtyGuard(
    (showSlotForm && JSON.stringify(slotForm) !== JSON.stringify(slotOrig)) ||
    (showAdvForm && JSON.stringify(advForm) !== JSON.stringify(advOrig)) ||
    (showCrForm && JSON.stringify(crForm) !== JSON.stringify(crOrig)) ||
    (showCampForm && JSON.stringify(campForm) !== JSON.stringify(campOrig)),
  );
  const [calMonth, setCalMonth] = useState(() => {
    const n = new Date();
    return { y: n.getFullYear(), m: n.getMonth() };
  });
  const { err, setErr, run } = useErr();

  const loadSlots = useCallback(async () => setSlots(await api<PageData<Slot>>(`/api/admin/ads/slots?page=${page}&limit=20`)), [page]);
  const loadAdvertisers = useCallback(async () => setAdvertisers(await api<PageData<Advertiser>>(`/api/admin/ads/advertisers?page=${advPage}&limit=20${advQ ? `&q=${encodeURIComponent(advQ)}` : ""}`)), [advPage, advQ]);
  const loadAllAdvertisers = useCallback(async () => {
    const d = await api<PageData<Advertiser>>("/api/admin/ads/advertisers?page=1&limit=100");
    setAdvertisers(d);
  }, []);
  const loadCreatives = useCallback(async () => setCreatives(await api<PageData<Creative>>(`/api/admin/ads/creatives?page=${page}&limit=20${crQ ? `&q=${encodeURIComponent(crQ)}` : ""}`)), [page, crQ]);
  const loadCampaigns = useCallback(async () => setCampaigns(await api<PageData<Campaign>>(`/api/admin/ads/campaigns?page=${page}&limit=20`)), [page]);
  const loadAllCreatives = useCallback(async () => {
    const d = await api<PageData<Creative>>("/api/admin/ads/creatives?page=1&limit=100");
    setAllCreatives(d.items);
  }, []);
  const loadAllCampaigns = useCallback(async () => {
    const d = await api<PageData<Campaign>>("/api/admin/ads/campaigns?page=1&limit=100");
    setAllCampaigns(d.items);
  }, []);
  // 数据报表：服务端全表聚合，不再对截断的活动列表求和。
  const loadReport = useCallback(async () => {
    const d = await api<AdsReport>("/api/admin/ads/report");
    setServerReport(d);
  }, []);
  const loadAllSlots = useCallback(async () => {
    const d = await api<PageData<Slot>>("/api/admin/ads/slots?page=1&limit=100");
    setAllSlots(d.items);
  }, []);

  const loadTab = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      if (tab === "slots") await loadSlots();
      else if (tab === "advertisers") await loadAdvertisers();
      else if (tab === "creatives") await Promise.all([loadCreatives(), loadAllSlots(), loadAllAdvertisers()]);
      else if (tab === "campaigns") await Promise.all([loadCampaigns(), loadAllSlots(), loadAllCreatives()]);
      else if (tab === "report") await Promise.all([loadReport(), loadAllCampaigns(), loadAllAdvertisers()]);
      else await Promise.all([loadAllCampaigns(), loadAllSlots(), loadAllAdvertisers()]);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [tab, loadSlots, loadAdvertisers, loadAllAdvertisers, loadCreatives, loadCampaigns, loadAllCreatives, loadAllCampaigns, loadAllSlots, loadReport, t]);

  useEffect(() => {
    void run(loadTab);
  }, [loadTab, run]);

  function parseSizes(s: string): string[] {
    return s.split(/[,\s]+/).map((x) => x.trim()).filter(Boolean);
  }
  function sizesText(s: string): string {
    try {
      const arr = JSON.parse(s) as unknown;
      return Array.isArray(arr) ? arr.join(", ") : s;
    } catch {
      return s;
    }
  }

  async function submitSlot(e: React.FormEvent) {
    e.preventDefault();
    const payload = { ...slotForm, sizes: parseSizes(slotForm.sizes) };
    const saved = await run(async () => {
      if (slotEdit) return api(`/api/admin/ads/slots/${slotEdit}`, { method: "PATCH", body: JSON.stringify(payload) });
      return api("/api/admin/ads/slots", { method: "POST", body: JSON.stringify(payload) });
    });
    if (!saved) return;
    setOkMsg(t.slotSaved);
    setShowSlotForm(false);
    await loadSlots();
  }

  // 广告主保存：新建直接保存；编辑时改名或改为“已停用”属敏感操作，先二次确认。
  async function submitAdv(e: React.FormEvent) {
    e.preventDefault();
    if (!advForm.name.trim()) {
      setErr(t.advNameRequired);
      return;
    }
    if (advEdit) {
      const orig = advertisers?.items.find((a) => a.id === advEdit);
      const renamed = orig && advForm.name.trim() !== orig.name;
      const suspending = advForm.status === "suspended" && orig?.status !== "suspended";
      if (renamed || suspending) {
        const descs: string[] = [];
        if (renamed) descs.push(t.advRenameDesc(advForm.name.trim(), orig?.creative_count ?? 0));
        if (suspending) descs.push(t.advSuspendDesc(orig?.approved_creative_count ?? 0));
        setAdvConfirm({
          id: advEdit,
          title: renamed ? t.advRenameTitle(orig?.name ?? "", advForm.name.trim()) : t.advSuspendTitle(orig?.name ?? ""),
          desc: descs.join(""),
          label: t.advConfirmSave,
          action: "save",
          payload: { ...advForm },
        });
        return;
      }
    }
    const saved = await run(async () => {
      if (advEdit) return api(`/api/admin/ads/advertisers/${advEdit}`, { method: "PATCH", body: JSON.stringify(advForm) });
      return api("/api/admin/ads/advertisers", { method: "POST", body: JSON.stringify(advForm) });
    });
    if (!saved) return;
    setOkMsg(advEdit ? t.advSavedEdit : t.advSavedNew);
    setShowAdvForm(false);
    await loadAdvertisers();
  }

  // 广告主二次确认后的执行：保存（改名/停用）、状态切换、删除。
  async function doAdvConfirm() {
    if (!advConfirm) return;
    const c = advConfirm;
    setAdvConfirm(null);
    await run(async () => {
      if (c.action === "save") {
        const saved = await api<{ renamed_creative_count?: number; suspended_creative_count?: number }>(`/api/admin/ads/advertisers/${c.id}`, { method: "PATCH", body: JSON.stringify(c.payload ?? advForm) });
        const bits: string[] = [t.advSavedEdit];
        if (saved.renamed_creative_count) bits.push(t.advRenamedCreatives(saved.renamed_creative_count));
        if (saved.suspended_creative_count) bits.push(t.advSuspendedCreatives(saved.suspended_creative_count));
        setOkMsg(bits.join(""));
        setShowAdvForm(false);
        await loadAdvertisers();
      } else if (c.action === "status") {
        const target = (c.payload?.status as string) ?? "active";
        const saved = await api<{ suspended_creative_count?: number }>(`/api/admin/ads/advertisers/${c.id}`, { method: "PATCH", body: JSON.stringify({ status: target }) });
        setOkMsg(target === "suspended"
          ? t.advSuspendedMsg(saved.suspended_creative_count ?? 0)
          : t.advResumed);
        await loadAdvertisers();
      } else {
        await api(`/api/admin/ads/advertisers/${c.id}`, { method: "DELETE" });
        setOkMsg(t.advDeleted);
        if (advReportId === c.id) { setAdvReport(null); setAdvReportId(null); }
        await loadAdvertisers();
      }
    });
  }

  async function loadAdvReport(id: string) {
    setAdvReportId(id);
    setAdvReport(await run(async () => api<AdvertiserReport>(`/api/admin/ads/advertisers/${id}/report`)) ?? null);
  }

  async function submitCr(e: React.FormEvent) {
    e.preventDefault();
    if (crForm.target_url && !isHttpUrl(crForm.target_url)) {
      setErr(t.crTargetUrlError);
      return;
    }
    const saved = await run(async () => {
      if (crEdit) return api(`/api/admin/ads/creatives/${crEdit}`, { method: "PATCH", body: JSON.stringify(crForm) });
      return api("/api/admin/ads/creatives", { method: "POST", body: JSON.stringify(crForm) });
    });
    if (!saved) return;
    setOkMsg(crEdit ? t.crSavedEdit : t.crSavedNew);
    setShowCrForm(false);
    await loadCreatives();
  }

  // AD-B：上限字段（空 = 未设置，服务端存 NULL；非负整数才合法）。
  function nullableCap(v: string): number | null | undefined {
    if (v.trim() === "") return null;
    const n = Number(v);
    return Number.isInteger(n) && n >= 0 ? n : undefined;
  }

  async function submitCamp(e: React.FormEvent) {
    e.preventDefault();
    const freqCap = nullableCap(campForm.freq_cap_per_day);
    const maxImp = nullableCap(campForm.max_impressions);
    const maxClk = nullableCap(campForm.max_clicks);
    if (freqCap === undefined || maxImp === undefined || maxClk === undefined) {
      setErr(t.campCapsError);
      return;
    }
    const payload = { ...campForm, priority: Number(campForm.priority), weight: Number(campForm.weight) || 1, freq_cap_per_day: freqCap, max_impressions: maxImp, max_clicks: maxClk };
    const saved = await run(async () => {
      if (campEdit) return api(`/api/admin/ads/campaigns/${campEdit}`, { method: "PATCH", body: JSON.stringify(payload) });
      return api("/api/admin/ads/campaigns", { method: "POST", body: JSON.stringify(payload) });
    });
    if (!saved) return;
    setOkMsg(t.campSaved);
    setShowCampForm(false);
    await loadCampaigns();
  }

  async function doDelete() {
    if (!confirm) return;
    const c = confirm;
    setConfirm(null);
    await run(async () => {
      if (c.kind === "slot") {
        await api(`/api/admin/ads/slots/${c.id}`, { method: "DELETE" });
        setOkMsg(t.slotDeleted);
        await loadSlots();
      } else if (c.kind === "creative") {
        await api(`/api/admin/ads/creatives/${c.id}`, { method: "DELETE" });
        setOkMsg(t.crDeleted);
        await loadCreatives();
      } else {
        await api(`/api/admin/ads/campaigns/${c.id}`, { method: "DELETE" });
        setOkMsg(t.campDeleted);
        await loadCampaigns();
      }
    });
  }

  // 下拉选项必须用全量列表：此前用当前分页（每页 20 条）里的素材/广告位，
  // 第 2 页以后的素材在新建活动时根本选不到。现活动页加载全量（limit=100）。
  const slotOptions = (allSlots.length > 0 ? allSlots : (slots?.items ?? [])).map((s) => ({ value: s.id, label: `${s.code} · ${s.name}` }));
  const creativeOptions = allCreatives.filter((c) => !campForm.slot_id || c.slot_id === campForm.slot_id)
    .map((c) => ({ value: c.id, label: `${c.title}（${c.status}）` }));
  // AD-B：活动表单的广告预览（所选素材按前台 Sponsored 样式渲染）。
  const campCreative = allCreatives.find((c) => c.id === campForm.creative_id) ?? null;
  // 素材表单的广告主下拉：已建广告主行；选“不关联”时只填文本（旧口径兼容）。
  const advertiserOptions = [
    { value: "", label: t.advNoLinkOption },
    ...(advertisers?.items ?? []).map((a) => ({ value: a.id, label: `${a.name}${a.status === "suspended" ? t.advSuspendedSuffix : a.status === "draft" ? t.advDraftSuffix : ""}` })),
  ];

  // 数据报表：总数与按广告位汇总取服务端全表聚合（serverReport）；此前浏览器端
  // 对 limit=100 的活动列表求和，100 条以外的活动事件全被漏计。serverReport
  // 为空时（加载瞬间）才用活动列表临时估算，报表页加载完成前显示骨架屏。
  const report = useMemo(() => {
    if (serverReport) {
      const totalImp = serverReport.totals.impressions;
      const totalClicks = serverReport.totals.clicks;
      return { totalImp, totalClicks, ctr: totalImp > 0 ? ((totalClicks / totalImp) * 100).toFixed(2) + "%" : null, bySlot: serverReport.bySlot };
    }
    const totalImp = allCampaigns.reduce((s, c) => s + c.impressions, 0);
    const totalClicks = allCampaigns.reduce((s, c) => s + c.clicks, 0);
    const bySlot = new Map<string, { slot: string; impressions: number; clicks: number; campaigns: number }>();
    for (const c of allCampaigns) {
      const key = c.slot_code || c.slot_id;
      const cur = bySlot.get(key) ?? { slot: key, impressions: 0, clicks: 0, campaigns: 0 };
      cur.impressions += c.impressions;
      cur.clicks += c.clicks;
      cur.campaigns += 1;
      bySlot.set(key, cur);
    }
    return { totalImp, totalClicks, ctr: totalImp > 0 ? ((totalClicks / totalImp) * 100).toFixed(2) + "%" : null, bySlot: [...bySlot.values()] };
  }, [serverReport, allCampaigns]);

  // 排期日历：当月网格，标注各活动覆盖日期。
  const cal = useMemo(() => {
    const { y, m } = calMonth;
    const first = new Date(y, m, 1);
    const startDay = (first.getDay() + 6) % 7; // 周一起始
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const cells: Array<{ day: number | null; camps: Campaign[] }> = [];
    for (let i = 0; i < startDay; i++) cells.push({ day: null, camps: [] });
    for (let d = 1; d <= daysInMonth; d++) {
      const camps = allCampaigns.filter((c) => {
        if (!c.starts_at && !c.ends_at) return false;
        const s = c.starts_at ? new Date(c.starts_at) : null;
        const e = c.ends_at ? new Date(c.ends_at) : null;
        const dayStart = new Date(y, m, d, 0, 0, 0);
        const dayEnd = new Date(y, m, d, 23, 59, 59);
        return (!s || s <= dayEnd) && (!e || e >= dayStart);
      });
      cells.push({ day: d, camps });
    }
    return { cells, label: t.calLabel(y, m) };
  }, [calMonth, allCampaigns, t]);

  function shiftMonth(delta: number) {
    setCalMonth(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  }

  const formCard = "mt-6 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 shadow-[0_8px_30px_rgba(2,6,23,0.45)] sm:grid-cols-2";

  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
        source="D1 · ad_slots / advertisers / ad_creatives / ad_campaigns / ad_events"
      />
      <div className="mt-5">
        <Tabs<Tab>
          value={tab}
          onChange={(v) => guard(() => { setTab(v); setPage(1); })}
          tabs={[
            { value: "slots", label: t.tabSlots, count: slots?.total },
            { value: "advertisers", label: t.tabAdvertisers, count: advertisers?.total },
            { value: "creatives", label: t.tabCreatives, count: creatives?.total },
            { value: "campaigns", label: t.tabCampaigns, count: campaigns?.total },
            { value: "report", label: t.tabReport },
            { value: "schedule", label: t.tabSchedule },
          ]}
        />
      </div>
      <Err text={err} />
      <Ok text={okMsg} />
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <Link href="/admin/popup" className="flex items-center justify-between rounded-2xl border border-[#7C5CFF]/40 bg-[#7C5CFF]/[0.07] px-4 py-3 transition-colors hover:bg-[#7C5CFF]/15">
          <span>
            <span className="block text-sm font-medium text-white">{t.popupTitle}</span>
            <span className="block text-xs text-zinc-400">{t.popupDesc}</span>
          </span>
          <span className="text-[#7cc4ff]">{t.enterLink}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></span>
        </Link>
        <Link href="/admin/leaderboard" className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0d1428] px-4 py-3 transition-colors hover:border-[#7C5CFF]/50">
          <span>
            <span className="block text-sm font-medium text-white">{t.leaderboardTitle}</span>
            <span className="block text-xs text-zinc-400">{t.leaderboardDesc}</span>
          </span>
          <span className="text-[#7cc4ff]">{t.enterLink}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></span>
        </Link>
      </div>

      {tab === "slots" ? (
        <>
          <div className="mt-6"><Btn onClick={() => { setSlotForm(SLOT_EMPTY); setSlotEdit(null); setShowSlotForm(true); }}>+ {t.addSlot}</Btn></div>
          {showSlotForm ? (
            <form onSubmit={submitSlot} className={formCard}>
              <h3 className="text-base font-semibold text-white sm:col-span-2">{slotEdit ? t.editSlot : t.addSlot}</h3>
              <Field label={t.slotCodeLabel} value={slotForm.code} onChange={(v) => setSlotForm({ ...slotForm, code: v })} required hint={t.slotCodeHint} />
              <Field label={t.nameLabel} value={slotForm.name} onChange={(v) => setSlotForm({ ...slotForm, name: v })} required />
              <Field label={t.placementLabel} value={slotForm.placement} onChange={(v) => setSlotForm({ ...slotForm, placement: v })} hint={t.placementHint} />
              <Field label={t.sizesLabel} value={slotForm.sizes} onChange={(v) => setSlotForm({ ...slotForm, sizes: v })} />
              <SelectField label={t.deviceLabel} value={slotForm.device} onChange={(v) => setSlotForm({ ...slotForm, device: v })}
                options={[{ value: "all", label: t.deviceAll }, { value: "desktop", label: t.deviceDesktop }, { value: "mobile", label: t.deviceMobile }]} />
              <Check label={t.enabledLabel} checked={slotForm.active} onChange={(v) => setSlotForm({ ...slotForm, active: v })} />
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">{t.save}</Btn>
                <Btn kind="ghost" onClick={() => guard(() => setShowSlotForm(false))}>{t.cancel}</Btn>
              </div>
            </form>
          ) : null}
          <Section title={slots ? t.slotsTitle(slots.total) : t.slotsTitleEmpty} desc={t.slotsDesc}>
            {loading ? <SkeletonTable rows={5} cols={8} /> : loadErr ? <ErrorState text={loadErr} onRetry={() => void loadTab()} /> : slots && slots.items.length > 0 ? (
              <Table
                headers={[t.hCode, t.hName, t.hPlacement, t.hSizes, t.hDevice, t.hCampaignCount, t.hStatus, t.hActions]}
                rows={slots.items.map((s) => [
                  <code key="c" className="text-xs text-[#7cc4ff]">{s.code}</code>, s.name, s.placement || "—", sizesText(s.sizes), t.deviceLabels[s.device] ?? s.device, String(s.campaign_count),
                  <StatusPill key="st" text={s.active === 1 ? t.slotEnabled : t.slotDisabled} />,
                  <span key="op" className="flex gap-2">
                    <Btn kind="subtle" className="whitespace-nowrap" onClick={() => { setSlotForm({ code: s.code, name: s.name, placement: s.placement, sizes: sizesText(s.sizes), device: s.device, active: s.active === 1 }); setSlotEdit(s.id); setShowSlotForm(true); }}>{t.edit}</Btn>
                    <Btn kind="danger" onClick={() => setConfirm({ kind: "slot", id: s.id, title: t.deleteSlotTitle(s.code, s.name), desc: t.deleteSlotDesc })}>{t.del}</Btn>
                  </span>,
                ])}
              />
            ) : <EmptyState title={t.slotsEmptyTitle} desc={t.slotsEmptyDesc} action={<Btn onClick={() => { setSlotForm(SLOT_EMPTY); setSlotEdit(null); setShowSlotForm(true); }}>+ {t.addSlot}</Btn>} />}
          </Section>
          {slots ? <Pager page={slots.page} pages={slots.pages} total={slots.total} onPage={setPage} /> : null}
        </>
      ) : null}

      {tab === "advertisers" ? (
        <>
          <div className="mt-6 flex flex-wrap items-end gap-3">
            <Btn onClick={() => { setAdvForm(ADV_EMPTY); setAdvEdit(null); setShowAdvForm(true); }}>+ {t.addAdvertiser}</Btn>
            <div className="min-w-52 flex-1"><SearchInput value={advQ} onChange={(v) => { setAdvQ(v); setAdvPage(1); }} placeholder={t.advSearchPlaceholder} /></div>
          </div>
          {showAdvForm ? (
            <form onSubmit={submitAdv} className={formCard}>
              <h3 className="text-base font-semibold text-white sm:col-span-2">{advEdit ? t.editAdvertiser : t.addAdvertiser}</h3>
              <Field label={t.advNameLabel} value={advForm.name} onChange={(v) => setAdvForm({ ...advForm, name: v })} required hint={advEdit ? t.advNameHintEdit : t.advNameHintNew} />
              <SelectField label={t.advStatusLabel} value={advForm.status} onChange={(v) => setAdvForm({ ...advForm, status: v })}
                options={[{ value: "active", label: t.advStatusLabels.active ?? "active" }, { value: "draft", label: t.advStatusLabels.draft ?? "draft" }, { value: "suspended", label: t.advStatusLabels.suspended ?? "suspended" }]}
                hint={t.advStatusHint} />
              <Field label={t.advContactLabel} value={advForm.contact_name} onChange={(v) => setAdvForm({ ...advForm, contact_name: v })} />
              <Field label={t.advEmailLabel} value={advForm.contact_email} onChange={(v) => setAdvForm({ ...advForm, contact_email: v })} placeholder="name@example.com" />
              <Field label={t.advImLabel} value={advForm.contact_im} onChange={(v) => setAdvForm({ ...advForm, contact_im: v })} />
              <div className="sm:col-span-2"><Area label={t.advNotesLabel} value={advForm.notes} onChange={(v) => setAdvForm({ ...advForm, notes: v })} /></div>
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">{t.save}</Btn>
                <Btn kind="ghost" onClick={() => guard(() => setShowAdvForm(false))}>{t.cancel}</Btn>
              </div>
            </form>
          ) : null}
          <Section title={advertisers ? t.advTitle(advertisers.total) : t.advTitleEmpty} desc={t.advDesc}>
            {loading ? <SkeletonTable rows={5} cols={9} /> : loadErr ? <ErrorState text={loadErr} onRetry={() => void loadTab()} /> : advertisers && advertisers.items.length > 0 ? (
              <Table
                headers={[t.hAdvertiser, t.hContact, t.hEmail, t.hStatus, t.hCreatives, t.hCampaigns, t.hImpressions, t.hClicks, t.hActions]}
                rows={advertisers.items.map((a) => [
                  <span key="n" className="font-medium text-white">{a.name}</span>,
                  a.contact_name || "—",
                  a.contact_email || "—",
                  <StatusPill key="st" text={t.advStatusLabels[a.status] ?? a.status} />,
                  t.advCreativeCount(a.creative_count, a.approved_creative_count),
                  String(a.campaign_count),
                  String(a.impressions),
                  String(a.clicks),
                  <span key="op" className="flex flex-wrap gap-2">
                    <Btn kind="subtle" className="whitespace-nowrap" onClick={() => { setAdvForm({ name: a.name, contact_name: a.contact_name, contact_email: a.contact_email, contact_im: a.contact_im, status: a.status, notes: a.notes }); setAdvEdit(a.id); setShowAdvForm(true); }}>{t.edit}</Btn>
                    <Btn kind="subtle" onClick={() => loadAdvReport(a.id)}>{t.advReportBtn}</Btn>
                    <Btn kind="subtle" onClick={() => guard(() => { setCrQ(a.name); setPage(1); setTab("creatives"); })}>{t.advViewCreatives}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></Btn>
                    {a.status === "suspended" ? (
                      <Btn kind="subtle" onClick={() => setAdvConfirm({ id: a.id, title: t.advResumeTitle(a.name), desc: t.advResumeDesc, label: t.advResumeLabel, action: "status", payload: { status: "active" } })}>{t.advResumeBtn}</Btn>
                    ) : (
                      <Btn kind="subtle" onClick={() => setAdvConfirm({ id: a.id, title: t.advSuspendTitle(a.name), desc: t.advSuspendDesc(a.approved_creative_count), label: t.advSuspendLabel, action: "status", payload: { status: "suspended" } })}>{t.advSuspendBtn}</Btn>
                    )}
                    <Btn kind="danger" onClick={() => setAdvConfirm({ id: a.id, title: t.advDeleteTitle(a.name), desc: a.creative_count > 0 ? t.advDeleteDescHasCreatives(a.creative_count) : t.advDeleteDescEmpty, label: t.confirmDelete, action: "delete" })}>{t.del}</Btn>
                  </span>,
                ])}
              />
            ) : <EmptyState title={t.advEmptyTitle} desc={t.advEmptyDesc} action={<Btn onClick={() => { setAdvForm(ADV_EMPTY); setAdvEdit(null); setShowAdvForm(true); }}>+ {t.addAdvertiser}</Btn>} />}
          </Section>
          {advertisers ? <Pager page={advertisers.page} pages={advertisers.pages} total={advertisers.total} onPage={setAdvPage} /> : null}
          {advReport && advReportId ? (
            <Section title={t.advReportTitle(advReport.advertiserName)} desc={t.advReportDesc}>
              <div className="mb-4 grid gap-4 px-4 pt-4 sm:grid-cols-4">
                {[
                  { label: t.hImpressions, value: String(advReport.totals.impressions) },
                  { label: t.hClicks, value: String(advReport.totals.clicks) },
                  { label: t.hUniqueUsers, value: String(advReport.totals.uniqueUsers) },
                  { label: t.reportTotalCtr, value: advReport.totals.ctr !== null ? `${(advReport.totals.ctr * 100).toFixed(2)}%` : t.noData },
                ].map((k) => (
                  <Card key={k.label} className="p-5">
                    <p className="text-sm text-zinc-400">{k.label}</p>
                    <p className="mt-2 text-3xl font-bold text-white">{k.value}</p>
                  </Card>
                ))}
              </div>
              {advReport.rows.length > 0 ? (
                <Table
                  headers={[t.hActivity, t.hSlot, t.hImpressions, t.hClicks, t.hUniqueUsers, t.hCtr]}
                  rows={advReport.rows.map((r) => [
                    r.campaignName, r.slotCode || "—", String(r.impressions), String(r.clicks), String(r.uniqueUsers),
                    r.ctr !== null ? `${(r.ctr * 100).toFixed(2)}%` : t.noData,
                  ])}
                />
              ) : <EmptyState title={t.advReportEmptyTitle} desc={t.advReportEmptyDesc} />}
              <div className="mt-4 px-4 pb-4"><Btn kind="ghost" onClick={() => { setAdvReport(null); setAdvReportId(null); }}>{t.advReportClose}</Btn></div>
            </Section>
          ) : null}
        </>
      ) : null}

      {tab === "creatives" ? (
        <>
          <div className="mt-6 flex flex-wrap items-end gap-3">
            <Btn onClick={() => { setCrForm({ ...CR_EMPTY, slot_id: slotOptions[0]?.value ?? "" }); setCrEdit(null); setShowCrForm(true); }}>+ {t.addCreative}</Btn>
            <div className="min-w-52 flex-1"><SearchInput value={crQ} onChange={(v) => { setCrQ(v); setPage(1); }} placeholder={t.crSearchPlaceholder} /></div>
            {crQ ? <span className="self-center text-xs text-zinc-500">{t.crFilterNote(crQ)}</span> : null}
          </div>
          {showCrForm ? (
            <form onSubmit={submitCr} className={formCard}>
              <h3 className="text-base font-semibold text-white sm:col-span-2">{crEdit ? t.editCreative : t.addCreative}</h3>
              <SelectField label={t.crSlotLabel} value={crForm.slot_id} onChange={(v) => setCrForm({ ...crForm, slot_id: v })} options={slotOptions} />
              <SelectField label={t.crAdvertiserLabel} value={crForm.advertiser_id} onChange={(v) => {
                const picked = (advertisers?.items ?? []).find((a) => a.id === v);
                setCrForm({ ...crForm, advertiser_id: v, advertiser: picked ? picked.name : crForm.advertiser });
              }} options={advertiserOptions} hint={t.crAdvertiserHint} />
              <Field label={t.crAdvertiserNameLabel} value={crForm.advertiser} onChange={(v) => setCrForm({ ...crForm, advertiser: v })} hint={t.crAdvertiserNameHint} />
              <Field label={t.crTitleLabel} value={crForm.title} onChange={(v) => setCrForm({ ...crForm, title: v })} required />
              <Field
                label={t.crTargetUrlLabel}
                value={crForm.target_url}
                onChange={(v) => setCrForm({ ...crForm, target_url: v })}
                placeholder="https://"
                required
                error={crForm.target_url && !isHttpUrl(crForm.target_url) ? t.crTargetUrlError : undefined}
              />
              <Field
                label={t.crImageUrlLabel}
                value={crForm.image_url}
                onChange={(v) => setCrForm({ ...crForm, image_url: v })}
                placeholder="https://"
                error={crForm.image_url && !isSafeImageUrl(crForm.image_url) ? t.crImageUrlError : undefined}
              />
              <div className="sm:col-span-2">
                <p className="mb-1.5 text-sm font-medium text-zinc-200">{t.crUploadTitle}</p>
                <ImageUploader
                  purpose="ad"
                  value={crForm.image_url ? [crForm.image_url] : []}
                  onChange={(next) => setCrForm({ ...crForm, image_url: next[0] ?? "" })}
                  labels={uploadLabels}
                  maxFiles={1}
                />
              </div>
              <Field label={t.crLanguageLabel} value={crForm.locale} onChange={(v) => setCrForm({ ...crForm, locale: v })} />
              <SelectField label={t.crReviewLabel} value={crForm.status} onChange={(v) => setCrForm({ ...crForm, status: v })}
                options={[{ value: "draft", label: t.crReviewLabels.draft ?? "draft" }, { value: "approved", label: t.crReviewLabels.approved ?? "approved" }, { value: "rejected", label: t.crReviewLabels.rejected ?? "rejected" }]} />
              <div className="sm:col-span-2"><Area label={t.crBodyLabel} value={crForm.body} onChange={(v) => setCrForm({ ...crForm, body: v })} /></div>
              {crForm.image_url && isSafeImageUrl(crForm.image_url) ? (
                <div className="sm:col-span-2">
                  <p className="mb-2 text-sm font-medium text-zinc-200">{t.crPreviewTitle}</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={crForm.image_url} alt={t.crPreviewAlt} className="max-h-40 max-w-full rounded-xl border border-white/10 object-contain" />
                </div>
              ) : null}
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">{t.save}</Btn>
                <Btn kind="ghost" onClick={() => guard(() => setShowCrForm(false))}>{t.cancel}</Btn>
              </div>
            </form>
          ) : null}
          <Section title={creatives ? t.crTitle(creatives.total) : t.crTitleEmpty}>
            {loading ? <SkeletonTable rows={5} cols={7} /> : loadErr ? <ErrorState text={loadErr} onRetry={() => void loadTab()} /> : creatives && creatives.items.length > 0 ? (
              <Table
                headers={[t.hTitle, t.hAdvertiser, t.hSlot, t.hLanguage, t.hStatus, t.hVersion, t.hActions]}
                rows={creatives.items.map((c) => [
                  <span key="t" className="flex items-center gap-2">
                    {c.image_url && isSafeImageUrl(c.image_url) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.image_url} alt="" width={40} height={28} className="h-7 w-10 shrink-0 rounded-md border border-white/10 object-cover" />
                    ) : null}
                    <span className="font-medium">{c.title}</span>
                  </span>,
                  <span key="adv" className="flex flex-wrap items-center gap-2">
                    {c.advertiser_name || c.advertiser || "—"}
                    {c.advertiser_status && c.advertiser_status !== "active" ? <StatusPill text={c.advertiser_status === "suspended" ? t.crAdvertiserSuspended : t.crAdvertiserNotEnabled} /> : null}
                  </span>,
                  c.slot_code || c.slot_id, c.locale,
                  <StatusPill key="st" text={c.status} />, String(c.version),
                  <span key="op" className="flex gap-2">
                    <Btn kind="subtle" className="whitespace-nowrap" onClick={() => { setCrForm({ slot_id: c.slot_id, advertiser_id: c.advertiser_id ?? "", advertiser: c.advertiser, title: c.title, body: c.body, image_url: c.image_url, target_url: c.target_url, locale: c.locale, status: c.status }); setCrEdit(c.id); setShowCrForm(true); }}>{t.edit}</Btn>
                    <Btn kind="danger" onClick={() => setConfirm({ kind: "creative", id: c.id, title: t.crDeleteTitle(c.title), desc: t.crDeleteDesc })}>{t.del}</Btn>
                  </span>,
                ])}
              />
            ) : <EmptyState title={t.crEmptyTitle} desc={t.crEmptyDesc} action={<Btn onClick={() => { setCrForm({ ...CR_EMPTY, slot_id: slotOptions[0]?.value ?? "" }); setCrEdit(null); setShowCrForm(true); }}>+ {t.addCreative}</Btn>} />}
          </Section>
          {creatives ? <Pager page={creatives.page} pages={creatives.pages} total={creatives.total} onPage={setPage} /> : null}
        </>
      ) : null}

      {tab === "campaigns" ? (
        <>
          <div className="mt-6"><Btn onClick={() => { setCampForm({ ...CAMP_EMPTY, slot_id: slotOptions[0]?.value ?? "" }); setCampEdit(null); setShowCampForm(true); }}>+ {t.addCampaign}</Btn></div>
          {showCampForm ? (
            <form onSubmit={submitCamp} className={formCard}>
              <h3 className="text-base font-semibold text-white sm:col-span-2">{campEdit ? t.editCampaign : t.addCampaign}</h3>
              <Field label={t.campNameLabel} value={campForm.name} onChange={(v) => setCampForm({ ...campForm, name: v })} required />
              <SelectField label={t.campSlotLabel} value={campForm.slot_id} onChange={(v) => setCampForm({ ...campForm, slot_id: v, creative_id: "" })} options={slotOptions} />
              <SelectField label={t.campCreativeLabel} value={campForm.creative_id} onChange={(v) => setCampForm({ ...campForm, creative_id: v })} options={creativeOptions} />
              <SelectField label={t.campStatusLabel} value={campForm.status} onChange={(v) => setCampForm({ ...campForm, status: v })}
                options={[{ value: "draft", label: t.campStatusLabels.draft ?? "draft" }, { value: "active", label: t.campStatusLabels.active ?? "active" }, { value: "paused", label: t.campStatusLabels.paused ?? "paused" }, { value: "ended", label: t.campStatusLabels.ended ?? "ended" }, { value: "archived", label: t.campStatusLabels.archived ?? "archived" }]} />
              <Field label={t.campStartsLabel} value={campForm.starts_at} onChange={(v) => setCampForm({ ...campForm, starts_at: v })} type="datetime-local" hint={t.campStartsHint} />
              <Field label={t.campEndsLabel} value={campForm.ends_at} onChange={(v) => setCampForm({ ...campForm, ends_at: v })} type="datetime-local" hint={t.campEndsHint} />
              <Field label={t.campPriorityLabel} value={campForm.priority} onChange={(v) => setCampForm({ ...campForm, priority: v })} type="number" />
              <Field label={t.campWeightLabel} value={campForm.weight} onChange={(v) => setCampForm({ ...campForm, weight: v })} type="number" />
              <SelectField label={t.campDeviceLabel} value={campForm.device} onChange={(v) => setCampForm({ ...campForm, device: v })}
                options={[{ value: "all", label: t.deviceAll }, { value: "desktop", label: t.deviceDesktop }, { value: "mobile", label: t.deviceMobile }]} />
              <Field label={t.campLocaleLabel} value={campForm.locale} onChange={(v) => setCampForm({ ...campForm, locale: v })} />
              <Field label={t.campCountryLabel} value={campForm.country} onChange={(v) => setCampForm({ ...campForm, country: v })} />
              <Field label={t.campFreqCapLabel} value={campForm.freq_cap_per_day} onChange={(v) => setCampForm({ ...campForm, freq_cap_per_day: v })} type="number" hint={t.campFreqCapHint} />
              <Field label={t.campMaxImpLabel} value={campForm.max_impressions} onChange={(v) => setCampForm({ ...campForm, max_impressions: v })} type="number" hint={t.campMaxImpHint} />
              <Field label={t.campMaxClkLabel} value={campForm.max_clicks} onChange={(v) => setCampForm({ ...campForm, max_clicks: v })} type="number" hint={t.campMaxClkHint} />
              {campCreative ? (
                <div className="sm:col-span-2">
                  <p className="mb-2 text-sm font-medium text-zinc-200">{t.campPreviewTitle}</p>
                  <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
                    <div className="flex items-center justify-between px-4 pt-3">
                      <span className="text-[11px] font-medium tracking-wide text-slate-400">{t.campPreviewSponsored}</span>
                      {campCreative.advertiser ? (
                        <span className="truncate text-[11px] text-slate-400">{campCreative.advertiser_name || campCreative.advertiser}</span>
                      ) : null}
                    </div>
                    <div className="px-4 pb-4">
                      {campCreative.image_url && isSafeImageUrl(campCreative.image_url) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={campCreative.image_url} alt={campCreative.title} className="mt-2 w-full rounded-xl object-cover" />
                      ) : (
                        <div className="mt-2 flex min-h-24 items-center justify-center rounded-xl bg-gradient-to-r from-[#1b1440] via-[#14264d] to-[#0d2f3f] px-4 py-6 text-center">
                          <span className="text-base font-semibold text-slate-100">{campCreative.title}</span>
                        </div>
                      )}
                      {campCreative.image_url ? (
                        <p className="mt-3 text-base font-semibold text-slate-100">{campCreative.title}</p>
                      ) : null}
                      {campCreative.body ? (
                        <p className="mt-3 line-clamp-2 text-sm text-slate-400">{campCreative.body}</p>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">{t.save}</Btn>
                <Btn kind="ghost" onClick={() => guard(() => setShowCampForm(false))}>{t.cancel}</Btn>
              </div>
              <p className="text-xs text-zinc-500 sm:col-span-2">{t.campActiveNote}</p>
            </form>
          ) : null}
          <Section title={campaigns ? t.campTitle(campaigns.total) : t.campTitleEmpty} desc={t.campDesc}>
            {loading ? <SkeletonTable rows={5} cols={10} /> : loadErr ? <ErrorState text={loadErr} onRetry={() => void loadTab()} /> : campaigns && campaigns.items.length > 0 ? (
              <Table
                headers={[t.hActivity, t.hSlot, t.hCreatives, t.hStatus, t.hSchedule, t.hCaps, t.hImpressions, t.hClicks, t.hCtr, t.hActions]}
                rows={campaigns.items.map((c) => [
                  <span key="n" className="font-medium">{c.name}</span>, c.slot_code || c.slot_id, c.creative_title || "—",
                  <StatusPill key="st" text={c.status} />,
                  <span key="d" className="text-xs text-zinc-400">
                    {(c.starts_at ? c.starts_at.slice(0, 10) : t.campScheduleUnlimited) + " – " + (c.ends_at ? c.ends_at.slice(0, 10) : t.campScheduleUnlimited)}
                  </span>,
                  <span key="cap" className="text-xs text-zinc-400">
                    {t.campCapLine(c.freq_cap_per_day === null || c.freq_cap_per_day === undefined ? t.campUnset : t.campFreqPerDay(c.freq_cap_per_day), c.max_impressions === null || c.max_impressions === undefined ? t.campUnlimited : String(c.max_impressions), c.max_clicks === null || c.max_clicks === undefined ? t.campUnlimited : String(c.max_clicks))}
                  </span>,
                  String(c.impressions), String(c.clicks),
                  c.impressions > 0 ? `${((c.clicks / c.impressions) * 100).toFixed(2)}%` : t.noData,
                  <span key="op" className="flex gap-2">
                    <Btn kind="subtle" onClick={() => {
                      setCampForm({
                        name: c.name, slot_id: c.slot_id, creative_id: c.creative_id, status: c.status,
                        starts_at: c.starts_at ? c.starts_at.slice(0, 16) : "", ends_at: c.ends_at ? c.ends_at.slice(0, 16) : "",
                        priority: String(c.priority), weight: String(c.weight), device: c.device, locale: c.locale ?? "", country: c.country ?? "",
                        freq_cap_per_day: c.freq_cap_per_day === null || c.freq_cap_per_day === undefined ? "" : String(c.freq_cap_per_day),
                        max_impressions: c.max_impressions === null || c.max_impressions === undefined ? "" : String(c.max_impressions),
                        max_clicks: c.max_clicks === null || c.max_clicks === undefined ? "" : String(c.max_clicks),
                      });
                      setCampEdit(c.id); setShowCampForm(true);
                    }}>{t.edit}</Btn>
                    <Btn kind="danger" onClick={() => setConfirm({ kind: "campaign", id: c.id, title: t.campDeleteTitle(c.name), desc: t.campDeleteDesc })}>{t.del}</Btn>
                  </span>,
                ])}
              />
            ) : <EmptyState title={t.campEmptyTitle} desc={t.campEmptyDesc} action={<Btn onClick={() => { setCampForm({ ...CAMP_EMPTY, slot_id: slotOptions[0]?.value ?? "" }); setCampEdit(null); setShowCampForm(true); }}>+ {t.addCampaign}</Btn>} />}
          </Section>
          {campaigns ? <Pager page={campaigns.page} pages={campaigns.pages} total={campaigns.total} onPage={setPage} /> : null}
        </>
      ) : null}

      {tab === "report" ? (loading ? <div className="mt-6"><SkeletonCards count={3} /></div> : loadErr ? <div className="mt-6"><ErrorState text={loadErr} onRetry={() => void loadTab()} /></div> : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[
              { label: t.reportTotalImp, value: String(report.totalImp), source: "ad_events · impression" },
              { label: t.reportTotalClicks, value: String(report.totalClicks), source: "ad_events · click" },
              { label: t.reportTotalCtr, value: report.ctr ?? t.noData, source: t.reportCtrSource },
            ].map((k) => (
              <Card key={k.label} className="p-5">
                <p className="text-sm text-zinc-400">{k.label}</p>
                <p className="mt-2 text-3xl font-bold text-white">{k.value}</p>
                <p className="mt-1 text-xs text-zinc-500">{k.source}</p>
              </Card>
            ))}
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <Card className="p-5">
              <h3 className="font-semibold text-white">{t.reportCtrTitle}</h3>
              <p className="mt-0.5 text-xs text-zinc-500">{t.reportCtrDesc}</p>
              <div className="mt-4">
                <HBarList
                  rows={report.bySlot
                    .filter((r) => r.impressions > 0)
                    .map((r) => ({ label: r.slot, value: (r.clicks / r.impressions) * 100 }))
                    .sort((a, b) => b.value - a.value)}
                  format={(v) => `${v.toFixed(2)}%`}
                />
              </div>
            </Card>
            <Card className="p-5">
              <h3 className="font-semibold text-white">{t.reportAdvImpTitle}</h3>
              <p className="mt-0.5 text-xs text-zinc-500">{t.reportAdvImpDesc}</p>
              <div className="mt-4">
                <HBarList
                  rows={(advertisers?.items ?? [])
                    .map((a) => ({ label: a.name, value: a.impressions }))
                    .sort((a, b) => b.value - a.value)
                    .slice(0, 10)}
                />
              </div>
            </Card>
          </div>
          <Section title={t.reportBySlotTitle} desc={t.reportBySlotDesc}>
            {report.bySlot.length > 0 ? (
              <Table
                headers={[t.hSlot, t.hCampaignCount, t.hImpressions, t.hClicks, t.hCtr]}
                rows={report.bySlot.map((r) => [
                  r.slot, String(r.campaigns), String(r.impressions), String(r.clicks),
                  r.impressions > 0 ? `${((r.clicks / r.impressions) * 100).toFixed(2)}%` : t.noData,
                ])}
              />
            ) : <EmptyState title={t.reportBySlotEmptyTitle} desc={t.reportBySlotEmptyDesc} />}
          </Section>
          <Section title={t.reportByAdvTitle} desc={t.reportByAdvDesc}>
            {advertisers && advertisers.items.length > 0 ? (
              <Table
                headers={[t.hAdvertiser, t.hStatus, t.hCreatives, t.hCampaigns, t.hImpressions, t.hClicks, t.hCtr, t.hActions]}
                rows={advertisers.items.map((a) => [
                  <span key="n" className="font-medium text-white">{a.name}</span>,
                  <StatusPill key="st" text={t.advStatusLabels[a.status] ?? a.status} />,
                  String(a.creative_count),
                  String(a.campaign_count),
                  String(a.impressions),
                  String(a.clicks),
                  a.impressions > 0 ? `${((a.clicks / a.impressions) * 100).toFixed(2)}%` : t.noData,
                  <Btn key="op" kind="subtle" onClick={() => guard(() => { setTab("advertisers"); loadAdvReport(a.id); })}>{t.advReportBtn}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></Btn>,
                ])}
              />
            ) : <EmptyState title={t.reportByAdvEmptyTitle} desc={t.reportByAdvEmptyDesc} />}
          </Section>
          <Section title={t.reportByCampTitle} desc={t.reportByCampDesc}>
            {allCampaigns.length > 0 ? (
              <Table
                headers={[t.hActivity, t.hSlot, t.hStatus, t.hImpressions, t.hClicks, t.hCtr]}
                rows={allCampaigns.map((c) => [
                  c.name, c.slot_code || c.slot_id, <StatusPill key="s" text={c.status} />,
                  String(c.impressions), String(c.clicks),
                  c.impressions > 0 ? `${((c.clicks / c.impressions) * 100).toFixed(2)}%` : t.noData,
                ])}
              />
            ) : <EmptyState title={t.reportByCampEmptyTitle} desc={t.reportByCampEmptyDesc} />}
          </Section>
        </>)) : null}

      {tab === "schedule" ? (loading ? <div className="mt-6"><SkeletonCards count={1} /></div> : loadErr ? <div className="mt-6"><ErrorState text={loadErr} onRetry={() => void loadTab()} /></div> : (
        <Section
          title={t.scheduleTitle(cal.label)}
          desc={t.scheduleDesc}
          actions={
            <span className="flex flex-wrap gap-2">
              <Btn kind="subtle" onClick={() => shiftMonth(-1)}>{<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>}{" "}{t.schedulePrevMonth}</Btn>
              <Btn kind="subtle" onClick={() => { const n = new Date(); setCalMonth({ y: n.getFullYear(), m: n.getMonth() }); }}>{t.scheduleThisMonth}</Btn>
              <Btn kind="subtle" onClick={() => shiftMonth(1)}>{t.scheduleNextMonth}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></Btn>
            </span>
          }
        >
          <div className="bg-[#111a30] p-4">
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-zinc-400">
              {t.scheduleWeekdays.map((d) => (
                <div key={d} className="py-1">{d}</div>
              ))}
            </div>
            <div className="mt-1 grid grid-cols-7 gap-1">
              {cal.cells.map((cell, i) => (
                <div
                  key={i}
                  className={`min-h-16 rounded-xl border p-1.5 text-xs ${
                    cell.day === null
                      ? "border-transparent"
                      : cell.camps.length > 0
                        ? "border-[#7C5CFF]/40 bg-[#7C5CFF]/10"
                        : "border-white/5 bg-white/[0.02]"
                  }`}
                >
                  {cell.day !== null ? (
                    <>
                      <span className="font-medium text-zinc-200">{cell.day}</span>
                      {cell.camps.map((c) => (
                        <span key={c.id} className="mt-1 block truncate rounded-md bg-[#7C5CFF]/25 px-1 py-0.5 text-[11px] text-[#d9d2ff]" title={c.name}>
                          {c.name}
                        </span>
                      ))}
                    </>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
          <div className="border-t border-white/10 bg-[#111a30] px-4 py-3">
            <p className="mb-2 text-sm font-medium text-zinc-200">{t.scheduleListTitle}</p>
            {allCampaigns.length === 0 ? (
              <EmptyState title={t.scheduleEmptyTitle} desc={t.scheduleEmptyDesc} />
            ) : (
              <ul className="space-y-1.5 text-sm text-zinc-300">
                {allCampaigns.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{c.name}</span>
                    <StatusPill text={c.status} />
                    <span className="text-xs text-zinc-500">
                      {(c.starts_at ? c.starts_at.slice(0, 16).replace("T", " ") : t.scheduleStartsUnlimited) + " – " + (c.ends_at ? c.ends_at.slice(0, 16).replace("T", " ") : t.scheduleEndsUnlimited)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Section>
      )) : null}

      {discardDialog}
      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.title ?? ""}
        desc={confirm?.desc}
        confirmLabel={t.confirmDelete}
        onConfirm={doDelete}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={advConfirm !== null}
        title={advConfirm?.title ?? ""}
        desc={advConfirm?.desc}
        confirmLabel={advConfirm?.label ?? t.confirmFallback}
        onConfirm={doAdvConfirm}
        onCancel={() => setAdvConfirm(null)}
      />
    </div>
  );
}
