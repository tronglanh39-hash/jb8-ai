"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, Btn, Check, Err, Field, Area, isHttpUrl, Ok, Pager, SearchInput, SelectField, useDirtyGuard, useErr, type PageData } from "../client";
import { Card, ConfirmDialog, EmptyState, ErrorState, PageHead, Section, SkeletonCards, SkeletonTable, StatusPill, Table, Tabs } from "../ui";
import { HBarList } from "../charts";
import ImageUploader, { DEFAULT_UPLOAD_LABELS_ZH } from "@/components/ImageUploader";
import { isSafeImageUrl } from "@/lib/uploads";

interface Slot { id: string; code: string; name: string; placement: string; sizes: string; device: string; active: number; campaign_count: number }
interface Advertiser { id: string; name: string; contact_name: string; contact_email: string; contact_im: string; status: string; notes: string; creative_count: number; approved_creative_count: number; campaign_count: number; impressions: number; clicks: number; created_at: string; updated_at: string }
interface AdvertiserReportRow { campaignId: string; campaignName: string; slotCode: string; impressions: number; clicks: number; uniqueUsers: number; ctr: number | null }
interface AdvertiserReport { advertiserId: string; advertiserName: string; totals: { impressions: number; clicks: number; uniqueUsers: number; ctr: number | null; campaigns: number }; rows: AdvertiserReportRow[] }
interface Creative { id: string; slot_id: string; slot_code: string; advertiser: string; advertiser_id: string | null; advertiser_name: string; advertiser_status: string | null; title: string; body: string; image_url: string; target_url: string; locale: string; status: string; version: number }
interface Campaign { id: string; name: string; slot_id: string; slot_code: string; creative_id: string; creative_title: string; status: string; starts_at: string | null; ends_at: string | null; priority: number; weight: number; device: string; locale: string; country: string; impressions: number; clicks: number; freq_cap_per_day: number | null; max_impressions: number | null; max_clicks: number | null }

const SLOT_EMPTY = { code: "", name: "", placement: "", sizes: "", device: "all", active: true };
const ADV_EMPTY = { name: "", contact_name: "", contact_email: "", contact_im: "", status: "active", notes: "" };
const CR_EMPTY = { slot_id: "", advertiser_id: "", advertiser: "", title: "", body: "", image_url: "", target_url: "", locale: "zh-CN", status: "draft" };
const CAMP_EMPTY = { name: "", slot_id: "", creative_id: "", status: "draft", starts_at: "", ends_at: "", priority: "0", weight: "1", device: "all", locale: "", country: "", freq_cap_per_day: "", max_impressions: "", max_clicks: "" };

type Tab = "slots" | "advertisers" | "creatives" | "campaigns" | "report" | "schedule";

/** 广告系统：广告位 / 广告主 / 素材 / 活动 / 数据报表 / 排期日历分层管理；统计只用 ad_events 真实记录。 */
export default function AdminAdsPage() {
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
  useDirtyGuard(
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
      else await Promise.all([loadAllCampaigns(), loadAllSlots(), loadAllAdvertisers()]);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [tab, loadSlots, loadAdvertisers, loadAllAdvertisers, loadCreatives, loadCampaigns, loadAllCreatives, loadAllCampaigns, loadAllSlots]);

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
    setOkMsg("广告位已保存。");
    setShowSlotForm(false);
    await loadSlots();
  }

  // 广告主保存：新建直接保存；编辑时改名或改为“已停用”属敏感操作，先二次确认。
  async function submitAdv(e: React.FormEvent) {
    e.preventDefault();
    if (!advForm.name.trim()) {
      setErr("广告主名称为必填。");
      return;
    }
    if (advEdit) {
      const orig = advertisers?.items.find((a) => a.id === advEdit);
      const renamed = orig && advForm.name.trim() !== orig.name;
      const suspending = advForm.status === "suspended" && orig?.status !== "suspended";
      if (renamed || suspending) {
        const descs: string[] = [];
        if (renamed) descs.push(`改名后名下全部素材的广告主名称将同步改为「${advForm.name.trim()}」，一次生效（共 ${orig?.creative_count ?? 0} 个素材）。`);
        if (suspending) descs.push(`停用后名下 ${orig?.approved_creative_count ?? 0} 个已审核素材将立即停止投放（素材与活动状态不动，恢复为“投放中”即恢复投放）。`);
        setAdvConfirm({
          id: advEdit,
          title: renamed ? `将广告主「${orig?.name}」改名为「${advForm.name.trim()}」？` : `停用广告主「${orig?.name}」？`,
          desc: descs.join(""),
          label: "确认保存",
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
    setOkMsg(advEdit ? "广告主已更新。" : "广告主已新增。");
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
        const bits: string[] = ["广告主已更新。"];
        if (saved.renamed_creative_count) bits.push(`已同步改名 ${saved.renamed_creative_count} 个素材。`);
        if (saved.suspended_creative_count) bits.push(`${saved.suspended_creative_count} 个已审核素材已停止投放。`);
        setOkMsg(bits.join(""));
        setShowAdvForm(false);
        await loadAdvertisers();
      } else if (c.action === "status") {
        const target = (c.payload?.status as string) ?? "active";
        const saved = await api<{ suspended_creative_count?: number }>(`/api/admin/ads/advertisers/${c.id}`, { method: "PATCH", body: JSON.stringify({ status: target }) });
        setOkMsg(target === "suspended"
          ? `广告主已停用，${saved.suspended_creative_count ?? 0} 个已审核素材已停止投放。`
          : "广告主已恢复投放。");
        await loadAdvertisers();
      } else {
        await api(`/api/admin/ads/advertisers/${c.id}`, { method: "DELETE" });
        setOkMsg("广告主已删除。");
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
      setErr("目标链接须为 http(s) 开头的完整 URL。");
      return;
    }
    const saved = await run(async () => {
      if (crEdit) return api(`/api/admin/ads/creatives/${crEdit}`, { method: "PATCH", body: JSON.stringify(crForm) });
      return api("/api/admin/ads/creatives", { method: "POST", body: JSON.stringify(crForm) });
    });
    if (!saved) return;
    setOkMsg(crEdit ? "素材已更新（版本号 +1）。" : "素材已新增（默认草稿，审核通过后才可投放）。");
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
      setErr("频次 / 曝光 / 点击上限须为非负整数，留空表示未设置。");
      return;
    }
    const payload = { ...campForm, priority: Number(campForm.priority), weight: Number(campForm.weight) || 1, freq_cap_per_day: freqCap, max_impressions: maxImp, max_clicks: maxClk };
    const saved = await run(async () => {
      if (campEdit) return api(`/api/admin/ads/campaigns/${campEdit}`, { method: "PATCH", body: JSON.stringify(payload) });
      return api("/api/admin/ads/campaigns", { method: "POST", body: JSON.stringify(payload) });
    });
    if (!saved) return;
    setOkMsg("活动已保存。");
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
        setOkMsg("广告位已删除。");
        await loadSlots();
      } else if (c.kind === "creative") {
        await api(`/api/admin/ads/creatives/${c.id}`, { method: "DELETE" });
        setOkMsg("素材已删除。");
        await loadCreatives();
      } else {
        await api(`/api/admin/ads/campaigns/${c.id}`, { method: "DELETE" });
        setOkMsg("活动已删除。");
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
    { value: "", label: "不关联（仅填名称）" },
    ...(advertisers?.items ?? []).map((a) => ({ value: a.id, label: `${a.name}${a.status === "suspended" ? "（已停用）" : a.status === "draft" ? "（未启用）" : ""}` })),
  ];

  // 数据报表：汇总全部活动的 ad_events 真实计数。
  const report = useMemo(() => {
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
  }, [allCampaigns]);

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
    return { cells, label: `${y} 年 ${m + 1} 月` };
  }, [calMonth, allCampaigns]);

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
        title="广告系统"
        intro="广告位、广告主、素材、活动、排期与数据报表分层管理。广告必须标记 Sponsored / 广告；统计只用 ad_events 真实记录，不伪造 CTR 与收入。"
        source="D1 · ad_slots / advertisers / ad_creatives / ad_campaigns / ad_events"
      />
      <div className="mt-5">
        <Tabs<Tab>
          value={tab}
          onChange={(v) => { setTab(v); setPage(1); }}
          tabs={[
            { value: "slots", label: "广告位", count: slots?.total },
            { value: "advertisers", label: "广告主", count: advertisers?.total },
            { value: "creatives", label: "素材", count: creatives?.total },
            { value: "campaigns", label: "活动", count: campaigns?.total },
            { value: "report", label: "数据报表" },
            { value: "schedule", label: "排期日历" },
          ]}
        />
      </div>
      <Err text={err} />
      <Ok text={okMsg} />
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <Link href="/admin/popup" className="flex items-center justify-between rounded-2xl border border-[#7C5CFF]/40 bg-[#7C5CFF]/[0.07] px-4 py-3 transition-colors hover:bg-[#7C5CFF]/15">
          <span>
            <span className="block text-sm font-medium text-white">弹窗广告（1 条，2 个位置）</span>
            <span className="block text-xs text-zinc-400">主页中央 / 右下角二选一，默认 5 秒、每天 1 次</span>
          </span>
          <span className="text-[#7cc4ff]">进入 →</span>
        </Link>
        <Link href="/admin/leaderboard" className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0d1428] px-4 py-3 transition-colors hover:border-[#7C5CFF]/50">
          <span>
            <span className="block text-sm font-medium text-white">点击榜单配置</span>
            <span className="block text-xs text-zinc-400">显示数量、时间范围、手动置顶/隐藏/排除</span>
          </span>
          <span className="text-[#7cc4ff]">进入 →</span>
        </Link>
      </div>

      {tab === "slots" ? (
        <>
          <div className="mt-6"><Btn onClick={() => { setSlotForm(SLOT_EMPTY); setSlotEdit(null); setShowSlotForm(true); }}>+ 新增广告位</Btn></div>
          {showSlotForm ? (
            <form onSubmit={submitSlot} className={formCard}>
              <h3 className="text-base font-semibold text-white sm:col-span-2">{slotEdit ? "编辑广告位" : "新增广告位"}</h3>
              <Field label="Code（如 F）" value={slotForm.code} onChange={(v) => setSlotForm({ ...slotForm, code: v })} required hint="广告位唯一编码，前台按 code 绑定展示位置。" />
              <Field label="名称" value={slotForm.name} onChange={(v) => setSlotForm({ ...slotForm, name: v })} required />
              <Field label="页面位置" value={slotForm.placement} onChange={(v) => setSlotForm({ ...slotForm, placement: v })} hint="如：首页列表下方、详情页右侧。" />
              <Field label="尺寸（逗号分隔，如 300x250, 728x90）" value={slotForm.sizes} onChange={(v) => setSlotForm({ ...slotForm, sizes: v })} />
              <SelectField label="设备" value={slotForm.device} onChange={(v) => setSlotForm({ ...slotForm, device: v })}
                options={[{ value: "all", label: "全部" }, { value: "desktop", label: "桌面" }, { value: "mobile", label: "移动" }]} />
              <Check label="启用" checked={slotForm.active} onChange={(v) => setSlotForm({ ...slotForm, active: v })} />
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">保存</Btn>
                <Btn kind="ghost" onClick={() => setShowSlotForm(false)}>取消</Btn>
              </div>
            </form>
          ) : null}
          <Section title={slots ? `广告位（共 ${slots.total} 个）` : "广告位"} desc="无真实广告时广告位在前台保持隐藏，不展示示例广告。">
            {loading ? <SkeletonTable rows={5} cols={8} /> : loadErr ? <ErrorState text={loadErr} onRetry={() => void loadTab()} /> : slots && slots.items.length > 0 ? (
              <Table
                headers={["Code", "名称", "页面位置", "尺寸", "设备", "活动数", "状态", "操作"]}
                rows={slots.items.map((s) => [
                  <code key="c" className="text-xs text-[#7cc4ff]">{s.code}</code>, s.name, s.placement || "—", sizesText(s.sizes), s.device, String(s.campaign_count),
                  <StatusPill key="st" text={s.active === 1 ? "启用" : "停用"} />,
                  <span key="op" className="flex gap-2">
                    <Btn kind="subtle" onClick={() => { setSlotForm({ code: s.code, name: s.name, placement: s.placement, sizes: sizesText(s.sizes), device: s.device, active: s.active === 1 }); setSlotEdit(s.id); setShowSlotForm(true); }}>编辑</Btn>
                    <Btn kind="danger" onClick={() => setConfirm({ kind: "slot", id: s.id, title: `删除广告位 ${s.code}「${s.name}」？`, desc: "被活动或素材引用时将拒绝删除并提示关联。" })}>删除</Btn>
                  </span>,
                ])}
              />
            ) : <EmptyState title="暂无广告位" desc="还没有创建广告位。无真实广告时前台广告位保持隐藏。" action={<Btn onClick={() => { setSlotForm(SLOT_EMPTY); setSlotEdit(null); setShowSlotForm(true); }}>+ 新增广告位</Btn>} />}
          </Section>
          {slots ? <Pager page={slots.page} pages={slots.pages} total={slots.total} onPage={setPage} /> : null}
        </>
      ) : null}

      {tab === "advertisers" ? (
        <>
          <div className="mt-6 flex flex-wrap items-end gap-3">
            <Btn onClick={() => { setAdvForm(ADV_EMPTY); setAdvEdit(null); setShowAdvForm(true); }}>+ 新增广告主</Btn>
            <div className="min-w-52 flex-1"><SearchInput value={advQ} onChange={(v) => { setAdvQ(v); setAdvPage(1); }} placeholder="按名称、联系人或邮箱搜索广告主…" /></div>
          </div>
          {showAdvForm ? (
            <form onSubmit={submitAdv} className={formCard}>
              <h3 className="text-base font-semibold text-white sm:col-span-2">{advEdit ? "编辑广告主" : "新增广告主"}</h3>
              <Field label="广告主名称" value={advForm.name} onChange={(v) => setAdvForm({ ...advForm, name: v })} required hint={advEdit ? "改名一次生效：名下全部素材的广告主名称同步更新，保存时二次确认。" : "名称唯一（不区分大小写），将作为素材的展示名。"} />
              <SelectField label="状态" value={advForm.status} onChange={(v) => setAdvForm({ ...advForm, status: v })}
                options={[{ value: "active", label: "投放中" }, { value: "draft", label: "未启用" }, { value: "suspended", label: "已停用" }]}
                hint="改为“已停用”后名下已审核素材立即停止投放（素材与活动状态不动，恢复即恢复投放），保存时二次确认。" />
              <Field label="联系人" value={advForm.contact_name} onChange={(v) => setAdvForm({ ...advForm, contact_name: v })} />
              <Field label="联系邮箱" value={advForm.contact_email} onChange={(v) => setAdvForm({ ...advForm, contact_email: v })} placeholder="name@example.com" />
              <Field label="联系 IM（如 Telegram / 微信）" value={advForm.contact_im} onChange={(v) => setAdvForm({ ...advForm, contact_im: v })} />
              <div className="sm:col-span-2"><Area label="备注（结算信息、合作条款等）" value={advForm.notes} onChange={(v) => setAdvForm({ ...advForm, notes: v })} /></div>
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">保存</Btn>
                <Btn kind="ghost" onClick={() => setShowAdvForm(false)}>取消</Btn>
              </div>
            </form>
          ) : null}
          <Section title={advertisers ? `广告主（共 ${advertisers.total} 个）` : "广告主"} desc="广告主独立建表（advertisers）；改名一次生效，停用即停投名下素材；曝光/点击按广告主归属统计。">
            {loading ? <SkeletonTable rows={5} cols={9} /> : loadErr ? <ErrorState text={loadErr} onRetry={() => void loadTab()} /> : advertisers && advertisers.items.length > 0 ? (
              <Table
                headers={["广告主", "联系人", "联系邮箱", "状态", "素材", "活动", "曝光", "点击", "操作"]}
                rows={advertisers.items.map((a) => [
                  <span key="n" className="font-medium text-white">{a.name}</span>,
                  a.contact_name || "—",
                  a.contact_email || "—",
                  <StatusPill key="st" text={a.status === "active" ? "投放中" : a.status === "suspended" ? "已停用" : "未启用"} />,
                  `${a.creative_count}（已审 ${a.approved_creative_count}）`,
                  String(a.campaign_count),
                  String(a.impressions),
                  String(a.clicks),
                  <span key="op" className="flex flex-wrap gap-2">
                    <Btn kind="subtle" onClick={() => { setAdvForm({ name: a.name, contact_name: a.contact_name, contact_email: a.contact_email, contact_im: a.contact_im, status: a.status, notes: a.notes }); setAdvEdit(a.id); setShowAdvForm(true); }}>编辑</Btn>
                    <Btn kind="subtle" onClick={() => loadAdvReport(a.id)}>报表</Btn>
                    <Btn kind="subtle" onClick={() => { setCrQ(a.name); setPage(1); setTab("creatives"); }}>查看素材 →</Btn>
                    {a.status === "suspended" ? (
                      <Btn kind="subtle" onClick={() => setAdvConfirm({ id: a.id, title: `恢复广告主「${a.name}」的投放？`, desc: "恢复后名下已审核素材重新参与投放。", label: "确认恢复", action: "status", payload: { status: "active" } })}>恢复投放</Btn>
                    ) : (
                      <Btn kind="subtle" onClick={() => setAdvConfirm({ id: a.id, title: `停用广告主「${a.name}」？`, desc: `停用后名下 ${a.approved_creative_count} 个已审核素材将立即停止投放（素材与活动状态不动，恢复即恢复投放）。`, label: "确认停用", action: "status", payload: { status: "suspended" } })}>停用</Btn>
                    )}
                    <Btn kind="danger" onClick={() => setAdvConfirm({ id: a.id, title: `删除广告主「${a.name}」？`, desc: a.creative_count > 0 ? `名下仍有 ${a.creative_count} 个素材，服务端将拒绝删除，须先转移或删除这些素材。` : "该广告主名下暂无素材，删除后不可恢复。", label: "确认删除", action: "delete" })}>删除</Btn>
                  </span>,
                ])}
              />
            ) : <EmptyState title="暂无广告主" desc="还没有创建广告主。新建广告主后，在“素材”页关联广告主即可投放。" action={<Btn onClick={() => { setAdvForm(ADV_EMPTY); setAdvEdit(null); setShowAdvForm(true); }}>+ 新增广告主</Btn>} />}
          </Section>
          {advertisers ? <Pager page={advertisers.page} pages={advertisers.pages} total={advertisers.total} onPage={setAdvPage} /> : null}
          {advReport && advReportId ? (
            <Section title={`广告主报表 · ${advReport.advertiserName}`} desc="按广告主归属的真实 ad_events 记录汇总；CTR = 有效点击 ÷ 有效曝光，无曝光时为“暂无数据”。">
              <div className="mb-4 grid gap-4 px-4 pt-4 sm:grid-cols-4">
                {[
                  { label: "曝光", value: String(advReport.totals.impressions) },
                  { label: "点击", value: String(advReport.totals.clicks) },
                  { label: "独立用户", value: String(advReport.totals.uniqueUsers) },
                  { label: "整体 CTR", value: advReport.totals.ctr !== null ? `${(advReport.totals.ctr * 100).toFixed(2)}%` : "暂无数据" },
                ].map((k) => (
                  <Card key={k.label} className="p-5">
                    <p className="text-sm text-zinc-400">{k.label}</p>
                    <p className="mt-2 text-3xl font-bold text-white">{k.value}</p>
                  </Card>
                ))}
              </div>
              {advReport.rows.length > 0 ? (
                <Table
                  headers={["活动", "广告位", "曝光", "点击", "独立用户", "CTR"]}
                  rows={advReport.rows.map((r) => [
                    r.campaignName, r.slotCode || "—", String(r.impressions), String(r.clicks), String(r.uniqueUsers),
                    r.ctr !== null ? `${(r.ctr * 100).toFixed(2)}%` : "暂无数据",
                  ])}
                />
              ) : <EmptyState title="暂无数据" desc="该广告主名下还没有曝光或点击事件记录。" />}
              <div className="mt-4 px-4 pb-4"><Btn kind="ghost" onClick={() => { setAdvReport(null); setAdvReportId(null); }}>关闭报表</Btn></div>
            </Section>
          ) : null}
        </>
      ) : null}

      {tab === "creatives" ? (
        <>
          <div className="mt-6 flex flex-wrap items-end gap-3">
            <Btn onClick={() => { setCrForm({ ...CR_EMPTY, slot_id: slotOptions[0]?.value ?? "" }); setCrEdit(null); setShowCrForm(true); }}>+ 新增素材</Btn>
            <div className="min-w-52 flex-1"><SearchInput value={crQ} onChange={(v) => { setCrQ(v); setPage(1); }} placeholder="按标题或广告主搜索素材…" /></div>
            {crQ ? <span className="self-center text-xs text-zinc-500">正在按「{crQ}」筛选；清空搜索框恢复全部。</span> : null}
          </div>
          {showCrForm ? (
            <form onSubmit={submitCr} className={formCard}>
              <h3 className="text-base font-semibold text-white sm:col-span-2">{crEdit ? "编辑素材" : "新增素材"}</h3>
              <SelectField label="广告位" value={crForm.slot_id} onChange={(v) => setCrForm({ ...crForm, slot_id: v })} options={slotOptions} />
              <SelectField label="关联广告主" value={crForm.advertiser_id} onChange={(v) => {
                const picked = (advertisers?.items ?? []).find((a) => a.id === v);
                setCrForm({ ...crForm, advertiser_id: v, advertiser: picked ? picked.name : crForm.advertiser });
              }} options={advertiserOptions} hint="选广告主后展示名自动取其标准名；选“不关联”时只填下方名称（旧口径，投放不受广告主停用影响）。" />
              <Field label="广告主名称" value={crForm.advertiser} onChange={(v) => setCrForm({ ...crForm, advertiser: v })} hint="未关联广告主时按此名称展示；与已建广告主同名时自动关联。" />
              <Field label="标题" value={crForm.title} onChange={(v) => setCrForm({ ...crForm, title: v })} required />
              <Field
                label="目标链接"
                value={crForm.target_url}
                onChange={(v) => setCrForm({ ...crForm, target_url: v })}
                placeholder="https://"
                required
                error={crForm.target_url && !isHttpUrl(crForm.target_url) ? "须为 http(s) 开头的完整 URL。" : undefined}
              />
              <Field
                label="图片链接"
                value={crForm.image_url}
                onChange={(v) => setCrForm({ ...crForm, image_url: v })}
                placeholder="https://"
                error={crForm.image_url && !isSafeImageUrl(crForm.image_url) ? "须为 http(s) 开头的完整 URL 或本站上传图片。" : undefined}
              />
              <div className="sm:col-span-2">
                <p className="mb-1.5 text-sm font-medium text-zinc-200">素材本地上传（R2）</p>
                <ImageUploader
                  purpose="ad"
                  value={crForm.image_url ? [crForm.image_url] : []}
                  onChange={(next) => setCrForm({ ...crForm, image_url: next[0] ?? "" })}
                  labels={DEFAULT_UPLOAD_LABELS_ZH}
                  maxFiles={1}
                />
              </div>
              <Field label="语言" value={crForm.locale} onChange={(v) => setCrForm({ ...crForm, locale: v })} />
              <SelectField label="审核状态" value={crForm.status} onChange={(v) => setCrForm({ ...crForm, status: v })}
                options={[{ value: "draft", label: "草稿" }, { value: "approved", label: "已通过" }, { value: "rejected", label: "已驳回" }]} />
              <div className="sm:col-span-2"><Area label="文案" value={crForm.body} onChange={(v) => setCrForm({ ...crForm, body: v })} /></div>
              {crForm.image_url && isSafeImageUrl(crForm.image_url) ? (
                <div className="sm:col-span-2">
                  <p className="mb-2 text-sm font-medium text-zinc-200">图片预览</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={crForm.image_url} alt="素材图片预览" className="max-h-40 max-w-full rounded-xl border border-white/10 object-contain" />
                </div>
              ) : null}
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">保存</Btn>
                <Btn kind="ghost" onClick={() => setShowCrForm(false)}>取消</Btn>
              </div>
            </form>
          ) : null}
          <Section title={creatives ? `素材（共 ${creatives.total} 个）` : "素材"}>
            {loading ? <SkeletonTable rows={5} cols={7} /> : loadErr ? <ErrorState text={loadErr} onRetry={() => void loadTab()} /> : creatives && creatives.items.length > 0 ? (
              <Table
                headers={["标题", "广告主", "广告位", "语言", "状态", "版本", "操作"]}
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
                    {c.advertiser_status && c.advertiser_status !== "active" ? <StatusPill text={c.advertiser_status === "suspended" ? "广告主已停用" : "广告主未启用"} /> : null}
                  </span>,
                  c.slot_code || c.slot_id, c.locale,
                  <StatusPill key="st" text={c.status} />, String(c.version),
                  <span key="op" className="flex gap-2">
                    <Btn kind="subtle" onClick={() => { setCrForm({ slot_id: c.slot_id, advertiser_id: c.advertiser_id ?? "", advertiser: c.advertiser, title: c.title, body: c.body, image_url: c.image_url, target_url: c.target_url, locale: c.locale, status: c.status }); setCrEdit(c.id); setShowCrForm(true); }}>编辑</Btn>
                    <Btn kind="danger" onClick={() => setConfirm({ kind: "creative", id: c.id, title: `删除素材「${c.title}」？`, desc: "被活动引用时将拒绝删除并提示关联。" })}>删除</Btn>
                  </span>,
                ])}
              />
            ) : <EmptyState title="暂无素材" desc="还没有创建素材。素材默认草稿，审核通过后才可投放。" action={<Btn onClick={() => { setCrForm({ ...CR_EMPTY, slot_id: slotOptions[0]?.value ?? "" }); setCrEdit(null); setShowCrForm(true); }}>+ 新增素材</Btn>} />}
          </Section>
          {creatives ? <Pager page={creatives.page} pages={creatives.pages} total={creatives.total} onPage={setPage} /> : null}
        </>
      ) : null}

      {tab === "campaigns" ? (
        <>
          <div className="mt-6"><Btn onClick={() => { setCampForm({ ...CAMP_EMPTY, slot_id: slotOptions[0]?.value ?? "" }); setCampEdit(null); setShowCampForm(true); }}>+ 新增活动</Btn></div>
          {showCampForm ? (
            <form onSubmit={submitCamp} className={formCard}>
              <h3 className="text-base font-semibold text-white sm:col-span-2">{campEdit ? "编辑活动" : "新增活动"}</h3>
              <Field label="活动名称" value={campForm.name} onChange={(v) => setCampForm({ ...campForm, name: v })} required />
              <SelectField label="广告位" value={campForm.slot_id} onChange={(v) => setCampForm({ ...campForm, slot_id: v, creative_id: "" })} options={slotOptions} />
              <SelectField label="素材（须与广告位一致）" value={campForm.creative_id} onChange={(v) => setCampForm({ ...campForm, creative_id: v })} options={creativeOptions} />
              <SelectField label="状态" value={campForm.status} onChange={(v) => setCampForm({ ...campForm, status: v })}
                options={[{ value: "draft", label: "草稿" }, { value: "active", label: "投放中" }, { value: "paused", label: "已暂停" }, { value: "ended", label: "已结束" }, { value: "archived", label: "已归档" }]} />
              <Field label="开始时间" value={campForm.starts_at} onChange={(v) => setCampForm({ ...campForm, starts_at: v })} type="datetime-local" hint="排期开始时间，留空表示不限制开始。" />
              <Field label="结束时间" value={campForm.ends_at} onChange={(v) => setCampForm({ ...campForm, ends_at: v })} type="datetime-local" hint="排期结束时间，留空表示不限制结束。" />
              <Field label="优先级" value={campForm.priority} onChange={(v) => setCampForm({ ...campForm, priority: v })} type="number" />
              <Field label="权重" value={campForm.weight} onChange={(v) => setCampForm({ ...campForm, weight: v })} type="number" />
              <SelectField label="设备" value={campForm.device} onChange={(v) => setCampForm({ ...campForm, device: v })}
                options={[{ value: "all", label: "全部" }, { value: "desktop", label: "桌面" }, { value: "mobile", label: "移动" }]} />
              <Field label="语言定向（留空不限）" value={campForm.locale} onChange={(v) => setCampForm({ ...campForm, locale: v })} />
              <Field label="地区定向（留空不限）" value={campForm.country} onChange={(v) => setCampForm({ ...campForm, country: v })} />
              <Field label="每日频次上限" value={campForm.freq_cap_per_day} onChange={(v) => setCampForm({ ...campForm, freq_cap_per_day: v })} type="number" hint="该活动每天最多曝光次数；留空 = 未设置（默认不限频），数值由运营定，不编默认值。" />
              <Field label="曝光上限" value={campForm.max_impressions} onChange={(v) => setCampForm({ ...campForm, max_impressions: v })} type="number" hint="累计曝光达上限后自动停投；留空 = 不限。" />
              <Field label="点击上限" value={campForm.max_clicks} onChange={(v) => setCampForm({ ...campForm, max_clicks: v })} type="number" hint="累计点击达上限后自动停投；留空 = 不限。" />
              {campCreative ? (
                <div className="sm:col-span-2">
                  <p className="mb-2 text-sm font-medium text-zinc-200">广告预览（前台 Sponsored 样式）</p>
                  <div className="w-full max-w-md overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
                    <div className="flex items-center justify-between px-4 pt-3">
                      <span className="text-[11px] font-medium tracking-wide text-slate-400">Sponsored · 赞助广告</span>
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
                <Btn type="submit">保存</Btn>
                <Btn kind="ghost" onClick={() => setShowCampForm(false)}>取消</Btn>
              </div>
              <p className="text-xs text-zinc-500 sm:col-span-2">设为“投放中”时素材须已审核通过，否则服务端会拒绝。</p>
            </form>
          ) : null}
          <Section title={campaigns ? `广告活动（共 ${campaigns.total} 个，曝光/点击为真实记录）` : "广告活动"} desc="CTR = 有效点击 ÷ 有效曝光 × 100%；曝光为 0 时显示“暂无数据”，不推算。">
            {loading ? <SkeletonTable rows={5} cols={10} /> : loadErr ? <ErrorState text={loadErr} onRetry={() => void loadTab()} /> : campaigns && campaigns.items.length > 0 ? (
              <Table
                headers={["活动", "广告位", "素材", "状态", "排期", "上限（频次/曝光/点击）", "曝光", "点击", "CTR", "操作"]}
                rows={campaigns.items.map((c) => [
                  <span key="n" className="font-medium">{c.name}</span>, c.slot_code || c.slot_id, c.creative_title || "—",
                  <StatusPill key="st" text={c.status} />,
                  <span key="d" className="text-xs text-zinc-400">
                    {(c.starts_at ? c.starts_at.slice(0, 10) : "不限") + " → " + (c.ends_at ? c.ends_at.slice(0, 10) : "不限")}
                  </span>,
                  <span key="cap" className="text-xs text-zinc-400">
                    {`频次 ${c.freq_cap_per_day === null || c.freq_cap_per_day === undefined ? "未设置" : `${c.freq_cap_per_day}/天`} / 曝光 ${c.max_impressions ?? "不限"} / 点击 ${c.max_clicks ?? "不限"}`}
                  </span>,
                  String(c.impressions), String(c.clicks),
                  c.impressions > 0 ? `${((c.clicks / c.impressions) * 100).toFixed(2)}%` : "暂无数据",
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
                    }}>编辑</Btn>
                    <Btn kind="danger" onClick={() => setConfirm({ kind: "campaign", id: c.id, title: `删除活动「${c.name}」？`, desc: "历史曝光/点击统计保留在 ad_events 中。" })}>删除</Btn>
                  </span>,
                ])}
              />
            ) : <EmptyState title="暂无活动" desc="还没有创建广告活动。" action={<Btn onClick={() => { setCampForm({ ...CAMP_EMPTY, slot_id: slotOptions[0]?.value ?? "" }); setCampEdit(null); setShowCampForm(true); }}>+ 新增活动</Btn>} />}
          </Section>
          {campaigns ? <Pager page={campaigns.page} pages={campaigns.pages} total={campaigns.total} onPage={setPage} /> : null}
        </>
      ) : null}

      {tab === "report" ? (loading ? <div className="mt-6"><SkeletonCards count={3} /></div> : loadErr ? <div className="mt-6"><ErrorState text={loadErr} onRetry={() => void loadTab()} /></div> : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[
              { label: "总曝光（真实事件）", value: String(report.totalImp), source: "ad_events · impression" },
              { label: "总点击（真实事件）", value: String(report.totalClicks), source: "ad_events · click" },
              { label: "整体 CTR", value: report.ctr ?? "暂无数据", source: "点击 ÷ 曝光 · 曝光为 0 时暂无数据" },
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
              <h3 className="font-semibold text-white">各广告位 CTR 对比</h3>
              <p className="mt-0.5 text-xs text-zinc-500">来源：ad_events 真实记录 · 曝光为 0 的广告位不进图</p>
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
              <h3 className="font-semibold text-white">各广告主曝光对比（Top 10）</h3>
              <p className="mt-0.5 text-xs text-zinc-500">来源：ad_events 真实记录 · 按广告主归属汇总</p>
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
          <Section title="按广告位汇总" desc="曝光、点击均来自 ad_events 真实记录；无事件时为 0，CTR 无分母时写“暂无数据”。">
            {report.bySlot.length > 0 ? (
              <Table
                headers={["广告位", "活动数", "曝光", "点击", "CTR"]}
                rows={report.bySlot.map((r) => [
                  r.slot, String(r.campaigns), String(r.impressions), String(r.clicks),
                  r.impressions > 0 ? `${((r.clicks / r.impressions) * 100).toFixed(2)}%` : "暂无数据",
                ])}
              />
            ) : <EmptyState title="暂无数据" desc="还没有广告活动或事件记录，无法生成报表。" />}
          </Section>
          <Section title="按广告主汇总" desc="曝光、点击按广告主归属汇总（活动所用素材的广告主；无 advertiser_id 的旧素材按名称匹配归属）；点“报表”看该广告主的活动明细。">
            {advertisers && advertisers.items.length > 0 ? (
              <Table
                headers={["广告主", "状态", "素材", "活动", "曝光", "点击", "CTR", "操作"]}
                rows={advertisers.items.map((a) => [
                  <span key="n" className="font-medium text-white">{a.name}</span>,
                  <StatusPill key="st" text={a.status === "active" ? "投放中" : a.status === "suspended" ? "已停用" : "未启用"} />,
                  String(a.creative_count),
                  String(a.campaign_count),
                  String(a.impressions),
                  String(a.clicks),
                  a.impressions > 0 ? `${((a.clicks / a.impressions) * 100).toFixed(2)}%` : "暂无数据",
                  <Btn key="op" kind="subtle" onClick={() => { setTab("advertisers"); loadAdvReport(a.id); }}>报表 →</Btn>,
                ])}
              />
            ) : <EmptyState title="暂无数据" desc="还没有广告主。" />}
          </Section>
          <Section title="按活动明细" desc="与“活动”页同一真实统计口径。">
            {allCampaigns.length > 0 ? (
              <Table
                headers={["活动", "广告位", "状态", "曝光", "点击", "CTR"]}
                rows={allCampaigns.map((c) => [
                  c.name, c.slot_code || c.slot_id, <StatusPill key="s" text={c.status} />,
                  String(c.impressions), String(c.clicks),
                  c.impressions > 0 ? `${((c.clicks / c.impressions) * 100).toFixed(2)}%` : "暂无数据",
                ])}
              />
            ) : <EmptyState title="暂无数据" desc="还没有广告活动。" />}
          </Section>
        </>)) : null}

      {tab === "schedule" ? (loading ? <div className="mt-6"><SkeletonCards count={1} /></div> : loadErr ? <div className="mt-6"><ErrorState text={loadErr} onRetry={() => void loadTab()} /></div> : (
        <Section
          title={`排期日历 · ${cal.label}`}
          desc="按活动的开始 / 结束时间标注覆盖日期；未设排期时间的活动不出现在日历中，见下方列表。"
          actions={
            <span className="flex flex-wrap gap-2">
              <Btn kind="subtle" onClick={() => shiftMonth(-1)}>← 上月</Btn>
              <Btn kind="subtle" onClick={() => { const n = new Date(); setCalMonth({ y: n.getFullYear(), m: n.getMonth() }); }}>本月</Btn>
              <Btn kind="subtle" onClick={() => shiftMonth(1)}>下月 →</Btn>
            </span>
          }
        >
          <div className="bg-[#111a30] p-4">
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-zinc-400">
              {["一", "二", "三", "四", "五", "六", "日"].map((d) => (
                <div key={d} className="py-1">周{d}</div>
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
            <p className="mb-2 text-sm font-medium text-zinc-200">活动排期列表</p>
            {allCampaigns.length === 0 ? (
              <EmptyState title="暂无活动" desc="还没有创建广告活动，排期日历暂无可标注的活动。" />
            ) : (
              <ul className="space-y-1.5 text-sm text-zinc-300">
                {allCampaigns.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{c.name}</span>
                    <StatusPill text={c.status} />
                    <span className="text-xs text-zinc-500">
                      {(c.starts_at ? c.starts_at.slice(0, 16).replace("T", " ") : "开始不限") + " → " + (c.ends_at ? c.ends_at.slice(0, 16).replace("T", " ") : "结束不限")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Section>
      )) : null}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.title ?? ""}
        desc={confirm?.desc}
        confirmLabel="确认删除"
        onConfirm={doDelete}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={advConfirm !== null}
        title={advConfirm?.title ?? ""}
        desc={advConfirm?.desc}
        confirmLabel={advConfirm?.label ?? "确认"}
        onConfirm={doAdvConfirm}
        onCancel={() => setAdvConfirm(null)}
      />
    </div>
  );
}
