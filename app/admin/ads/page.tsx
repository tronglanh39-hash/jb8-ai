"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Check, Err, Field, Area, Ok, Pager, SelectField, useErr, type PageData } from "../client";
import { PageHead, Section, StatusPill, Table } from "../ui";

interface Slot { id: string; code: string; name: string; placement: string; sizes: string; device: string; active: number; campaign_count: number }
interface Creative { id: string; slot_id: string; slot_code: string; advertiser: string; title: string; body: string; image_url: string; target_url: string; locale: string; status: string; version: number }
interface Campaign { id: string; name: string; slot_id: string; slot_code: string; creative_id: string; creative_title: string; status: string; starts_at: string | null; ends_at: string | null; priority: number; weight: number; device: string; locale: string; impressions: number; clicks: number }

const SLOT_EMPTY = { code: "", name: "", placement: "", sizes: "", device: "all", active: true };
const CR_EMPTY = { slot_id: "", advertiser: "", title: "", body: "", image_url: "", target_url: "", locale: "zh-CN", status: "draft" };
const CAMP_EMPTY = { name: "", slot_id: "", creative_id: "", status: "draft", starts_at: "", ends_at: "", priority: "0", weight: "1", device: "all", locale: "", country: "" };

/** 广告系统：广告位 / 素材 / 活动三个页签的真实 CRUD；统计只用 ad_events 真实记录。 */
export default function AdminAdsPage() {
  const [tab, setTab] = useState<"slots" | "creatives" | "campaigns">("slots");
  const [slots, setSlots] = useState<PageData<Slot> | null>(null);
  const [creatives, setCreatives] = useState<PageData<Creative> | null>(null);
  const [campaigns, setCampaigns] = useState<PageData<Campaign> | null>(null);
  const [page, setPage] = useState(1);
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
  const { err, run } = useErr();

  const loadSlots = useCallback(async () => setSlots(await api<PageData<Slot>>(`/api/admin/ads/slots?page=${page}&limit=20`)), [page]);
  const loadCreatives = useCallback(async () => setCreatives(await api<PageData<Creative>>(`/api/admin/ads/creatives?page=${page}&limit=20`)), [page]);
  const loadCampaigns = useCallback(async () => setCampaigns(await api<PageData<Campaign>>(`/api/admin/ads/campaigns?page=${page}&limit=20`)), [page]);

  useEffect(() => {
    if (tab === "slots") run(loadSlots);
    if (tab === "creatives") { run(loadCreatives); run(loadSlots); }
    if (tab === "campaigns") { run(loadCampaigns); run(loadSlots); run(loadCreatives); }
  }, [tab, loadSlots, loadCreatives, loadCampaigns, run]);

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

  async function submitCr(e: React.FormEvent) {
    e.preventDefault();
    const saved = await run(async () => {
      if (crEdit) return api(`/api/admin/ads/creatives/${crEdit}`, { method: "PATCH", body: JSON.stringify(crForm) });
      return api("/api/admin/ads/creatives", { method: "POST", body: JSON.stringify(crForm) });
    });
    if (!saved) return;
    setOkMsg(crEdit ? "素材已更新（版本号 +1）。" : "素材已新增（默认草稿，审核通过后才可投放）。");
    setShowCrForm(false);
    await loadCreatives();
  }

  async function submitCamp(e: React.FormEvent) {
    e.preventDefault();
    const payload = { ...campForm, priority: Number(campForm.priority), weight: Number(campForm.weight) || 1 };
    const saved = await run(async () => {
      if (campEdit) return api(`/api/admin/ads/campaigns/${campEdit}`, { method: "PATCH", body: JSON.stringify(payload) });
      return api("/api/admin/ads/campaigns", { method: "POST", body: JSON.stringify(payload) });
    });
    if (!saved) return;
    setOkMsg("活动已保存。");
    setShowCampForm(false);
    await loadCampaigns();
  }

  const slotOptions = (slots?.items ?? []).map((s) => ({ value: s.id, label: `${s.code} · ${s.name}` }));
  const creativeOptions = (creatives?.items ?? []).filter((c) => !campForm.slot_id || c.slot_id === campForm.slot_id)
    .map((c) => ({ value: c.id, label: `${c.title}（${c.status}）` }));

  return (
    <div>
      <PageHead title="广告系统" intro="广告位、素材、活动、排期、定向与统计。广告必须标记 Sponsored / 广告；统计只用 ad_events 真实记录，不伪造 CTR 与收入。" />
      <div className="mt-4 flex gap-2">
        {([["slots", "广告位"], ["creatives", "素材"], ["campaigns", "活动"]] as const).map(([k, label]) => (
          <Btn key={k} kind={tab === k ? "primary" : "subtle"} onClick={() => { setTab(k); setPage(1); }}>{label}</Btn>
        ))}
      </div>
      <Err text={err} />
      <Ok text={okMsg} />

      {tab === "slots" ? (
        <>
          <div className="mt-6"><Btn onClick={() => { setSlotForm(SLOT_EMPTY); setSlotEdit(null); setShowSlotForm(true); }}>+ 新增广告位</Btn></div>
          {showSlotForm ? (
            <form onSubmit={submitSlot} className="mt-6 grid gap-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:grid-cols-2">
              <h3 className="text-base font-semibold sm:col-span-2">{slotEdit ? "编辑广告位" : "新增广告位"}</h3>
              <Field label="Code（如 F）" value={slotForm.code} onChange={(v) => setSlotForm({ ...slotForm, code: v })} required />
              <Field label="名称" value={slotForm.name} onChange={(v) => setSlotForm({ ...slotForm, name: v })} required />
              <Field label="页面位置" value={slotForm.placement} onChange={(v) => setSlotForm({ ...slotForm, placement: v })} />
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
          <Section title={`广告位（共 ${slots?.total ?? 0} 个）`}>
            {slots && slots.items.length > 0 ? (
              <Table
                headers={["Code", "名称", "页面位置", "尺寸", "设备", "活动数", "状态", "操作"]}
                rows={slots.items.map((s) => [
                  s.code, s.name, s.placement, sizesText(s.sizes), s.device, String(s.campaign_count),
                  <StatusPill key="st" text={s.active === 1 ? "启用" : "停用"} />,
                  <span key="op" className="flex gap-2">
                    <Btn kind="subtle" onClick={() => { setSlotForm({ code: s.code, name: s.name, placement: s.placement, sizes: sizesText(s.sizes), device: s.device, active: s.active === 1 }); setSlotEdit(s.id); setShowSlotForm(true); }}>编辑</Btn>
                    <Btn kind="danger" onClick={() => run(async () => {
                      if (!window.confirm(`确定删除广告位 ${s.code}「${s.name}」吗？被活动或素材引用时将拒绝删除并提示关联。`)) return;
                      await api(`/api/admin/ads/slots/${s.id}`, { method: "DELETE" });
                      setOkMsg("广告位已删除。");
                      await loadSlots();
                    })}>删除</Btn>
                  </span>,
                ])}
              />
            ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无广告位。</p>}
          </Section>
          {slots ? <Pager page={slots.page} pages={slots.pages} total={slots.total} onPage={setPage} /> : null}
        </>
      ) : null}

      {tab === "creatives" ? (
        <>
          <div className="mt-6"><Btn onClick={() => { setCrForm({ ...CR_EMPTY, slot_id: slotOptions[0]?.value ?? "" }); setCrEdit(null); setShowCrForm(true); }}>+ 新增素材</Btn></div>
          {showCrForm ? (
            <form onSubmit={submitCr} className="mt-6 grid gap-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:grid-cols-2">
              <h3 className="text-base font-semibold sm:col-span-2">{crEdit ? "编辑素材" : "新增素材"}</h3>
              <SelectField label="广告位" value={crForm.slot_id} onChange={(v) => setCrForm({ ...crForm, slot_id: v })} options={slotOptions} />
              <Field label="广告主" value={crForm.advertiser} onChange={(v) => setCrForm({ ...crForm, advertiser: v })} />
              <Field label="标题" value={crForm.title} onChange={(v) => setCrForm({ ...crForm, title: v })} required />
              <Field label="目标链接" value={crForm.target_url} onChange={(v) => setCrForm({ ...crForm, target_url: v })} placeholder="https://" required />
              <Field label="图片链接" value={crForm.image_url} onChange={(v) => setCrForm({ ...crForm, image_url: v })} placeholder="https://" />
              <Field label="语言" value={crForm.locale} onChange={(v) => setCrForm({ ...crForm, locale: v })} />
              <SelectField label="审核状态" value={crForm.status} onChange={(v) => setCrForm({ ...crForm, status: v })}
                options={[{ value: "draft", label: "草稿" }, { value: "approved", label: "已通过" }, { value: "rejected", label: "已驳回" }]} />
              <div className="sm:col-span-2"><Area label="文案" value={crForm.body} onChange={(v) => setCrForm({ ...crForm, body: v })} /></div>
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">保存</Btn>
                <Btn kind="ghost" onClick={() => setShowCrForm(false)}>取消</Btn>
              </div>
            </form>
          ) : null}
          <Section title={`素材（共 ${creatives?.total ?? 0} 个）`}>
            {creatives && creatives.items.length > 0 ? (
              <Table
                headers={["标题", "广告主", "广告位", "语言", "状态", "版本", "操作"]}
                rows={creatives.items.map((c) => [
                  c.title, c.advertiser || "—", c.slot_code || c.slot_id, c.locale,
                  <StatusPill key="st" text={c.status} />, String(c.version),
                  <span key="op" className="flex gap-2">
                    <Btn kind="subtle" onClick={() => { setCrForm({ slot_id: c.slot_id, advertiser: c.advertiser, title: c.title, body: c.body, image_url: c.image_url, target_url: c.target_url, locale: c.locale, status: c.status }); setCrEdit(c.id); setShowCrForm(true); }}>编辑</Btn>
                    <Btn kind="danger" onClick={() => run(async () => {
                      if (!window.confirm(`确定删除素材「${c.title}」吗？被活动引用时将拒绝删除并提示关联。`)) return;
                      await api(`/api/admin/ads/creatives/${c.id}`, { method: "DELETE" });
                      setOkMsg("素材已删除。");
                      await loadCreatives();
                    })}>删除</Btn>
                  </span>,
                ])}
              />
            ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无素材。</p>}
          </Section>
          {creatives ? <Pager page={creatives.page} pages={creatives.pages} total={creatives.total} onPage={setPage} /> : null}
        </>
      ) : null}

      {tab === "campaigns" ? (
        <>
          <div className="mt-6"><Btn onClick={() => { setCampForm({ ...CAMP_EMPTY, slot_id: slotOptions[0]?.value ?? "" }); setCampEdit(null); setShowCampForm(true); }}>+ 新增活动</Btn></div>
          {showCampForm ? (
            <form onSubmit={submitCamp} className="mt-6 grid gap-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:grid-cols-2">
              <h3 className="text-base font-semibold sm:col-span-2">{campEdit ? "编辑活动" : "新增活动"}</h3>
              <Field label="活动名称" value={campForm.name} onChange={(v) => setCampForm({ ...campForm, name: v })} required />
              <SelectField label="广告位" value={campForm.slot_id} onChange={(v) => setCampForm({ ...campForm, slot_id: v, creative_id: "" })} options={slotOptions} />
              <SelectField label="素材（须与广告位一致）" value={campForm.creative_id} onChange={(v) => setCampForm({ ...campForm, creative_id: v })} options={creativeOptions} />
              <SelectField label="状态" value={campForm.status} onChange={(v) => setCampForm({ ...campForm, status: v })}
                options={[{ value: "draft", label: "草稿" }, { value: "active", label: "投放中" }, { value: "paused", label: "已暂停" }, { value: "ended", label: "已结束" }, { value: "archived", label: "已归档" }]} />
              <Field label="开始时间" value={campForm.starts_at} onChange={(v) => setCampForm({ ...campForm, starts_at: v })} type="datetime-local" />
              <Field label="结束时间" value={campForm.ends_at} onChange={(v) => setCampForm({ ...campForm, ends_at: v })} type="datetime-local" />
              <Field label="优先级" value={campForm.priority} onChange={(v) => setCampForm({ ...campForm, priority: v })} type="number" />
              <Field label="权重" value={campForm.weight} onChange={(v) => setCampForm({ ...campForm, weight: v })} type="number" />
              <SelectField label="设备" value={campForm.device} onChange={(v) => setCampForm({ ...campForm, device: v })}
                options={[{ value: "all", label: "全部" }, { value: "desktop", label: "桌面" }, { value: "mobile", label: "移动" }]} />
              <Field label="语言定向（留空不限）" value={campForm.locale} onChange={(v) => setCampForm({ ...campForm, locale: v })} />
              <Field label="地区定向（留空不限）" value={campForm.country} onChange={(v) => setCampForm({ ...campForm, country: v })} />
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">保存</Btn>
                <Btn kind="ghost" onClick={() => setShowCampForm(false)}>取消</Btn>
              </div>
              <p className="text-xs text-zinc-500 sm:col-span-2">设为“投放中”时素材须已审核通过，否则服务端会拒绝。</p>
            </form>
          ) : null}
          <Section title={`广告活动（共 ${campaigns?.total ?? 0} 个，曝光/点击为真实记录）`}>
            {campaigns && campaigns.items.length > 0 ? (
              <Table
                headers={["活动", "广告位", "素材", "状态", "曝光", "点击", "CTR", "操作"]}
                rows={campaigns.items.map((c) => [
                  c.name, c.slot_code || c.slot_id, c.creative_title || "—",
                  <StatusPill key="st" text={c.status} />, String(c.impressions), String(c.clicks),
                  c.impressions > 0 ? `${((c.clicks / c.impressions) * 100).toFixed(2)}%` : "—",
                  <span key="op" className="flex gap-2">
                    <Btn kind="subtle" onClick={() => {
                      setCampForm({
                        name: c.name, slot_id: c.slot_id, creative_id: c.creative_id, status: c.status,
                        starts_at: c.starts_at ? c.starts_at.slice(0, 16) : "", ends_at: c.ends_at ? c.ends_at.slice(0, 16) : "",
                        priority: String(c.priority), weight: String(c.weight), device: c.device, locale: c.locale ?? "", country: "",
                      });
                      setCampEdit(c.id); setShowCampForm(true);
                    }}>编辑</Btn>
                    <Btn kind="danger" onClick={() => run(async () => {
                      if (!window.confirm(`确定删除活动「${c.name}」吗？历史曝光/点击统计保留在 ad_events 中。`)) return;
                      await api(`/api/admin/ads/campaigns/${c.id}`, { method: "DELETE" });
                      setOkMsg("活动已删除。");
                      await loadCampaigns();
                    })}>删除</Btn>
                  </span>,
                ])}
              />
            ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无活动。</p>}
          </Section>
          {campaigns ? <Pager page={campaigns.page} pages={campaigns.pages} total={campaigns.total} onPage={setPage} /> : null}
        </>
      ) : null}
    </div>
  );
}
