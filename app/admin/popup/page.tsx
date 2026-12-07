"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Area, Ok, SelectField, Toggle, useDirtyGuard, useErr } from "../client";
import { EmptyState, ErrorState, PageHead, Section, Skeleton, StatusPill, Table } from "../ui";

/**
 * 弹窗广告（V3.8 第 3 节）：只配一条广告，两个位置（主页中央 / 右下角，二选一）。
 * 后台接口由 E 组建设（GET/PUT /api/admin/popup），本页调用该接口；
 * 未配置弹窗广告时前台不弹任何东西。
 */
interface PopupAd {
  id: string;
  title: string;
  body: string;
  image_url: string;
  target_url: string;
  utm: string;
  position: "center" | "bottom-right";
  delay_seconds: number;
  frequency: "day" | "week" | "session";
  pages: "home" | "all";
  devices: "pc" | "h5" | "all";
  trigger: "delay" | "scroll" | "immediate";
  starts_at: string | null;
  ends_at: string | null;
  enabled: number;
  updated_at?: string;
}

interface PopupStats { impressions: number; clicks: number; closes: number; ctr: number; close_rate: number }

const EMPTY: PopupAd = {
  id: "", title: "", body: "", image_url: "", target_url: "", utm: "",
  position: "bottom-right", delay_seconds: 5, frequency: "session", pages: "home",
  devices: "all", trigger: "delay", starts_at: null, ends_at: null, enabled: 0,
};

export default function AdminPopupPage() {
  const router = useRouter();
  const [ad, setAd] = useState<PopupAd>(EMPTY);
  const [stats, setStats] = useState<PopupStats | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [previewPos, setPreviewPos] = useState<"center" | "bottom-right">("center");
  const [locale, setLocale] = useState("zh-CN");
  const [savedAd, setSavedAd] = useState<PopupAd | null>(null);
  const { err, setErr, run } = useErr();
  const [okMsg, setOkMsg] = useState("");
  const dirty = savedAd !== null && JSON.stringify(ad) !== JSON.stringify(savedAd);
  const { guard, discardDialog } = useDirtyGuard(dirty);

  const load = useCallback(async () => {
    setLoadErr("");
    try {
      const d = await api<PopupAd | { ad: PopupAd | null; stats?: PopupStats }>(`/api/admin/popup?locale=${locale}`);
      const row = (d as { ad?: PopupAd | null }).ad !== undefined ? (d as { ad: PopupAd | null }).ad : (d as PopupAd);
      setStats((d as { stats?: PopupStats }).stats ?? null);
      if (row) {
        const merged = { ...EMPTY, ...row };
        setAd(merged);
        setSavedAd(merged);
        setPreviewPos(row.position === "center" ? "center" : "bottom-right");
      } else {
        setSavedAd({ ...EMPTY });
      }
      setLoaded(true);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    }
  }, [locale]);

  useEffect(() => {
    void run(load);
  }, [load, run]);

  async function save(publish: boolean) {
    if (!ad.title.trim()) {
      setErr("标题为必填（不超过 120 字）。");
      return;
    }
    if (ad.title.length > 120) {
      setErr("标题不能超过 120 字。");
      return;
    }
    if (ad.body.length > 500) {
      setErr("文案不能超过 500 字。");
      return;
    }
    if (ad.target_url && !/^https?:\/\//.test(ad.target_url)) {
      setErr("落地链接须为 http(s) 地址。");
      return;
    }
    // 素材地址：http(s) 外链或以 / 开头的站内路径均可（如 /articles/….svg，
    // 与平台 Logo 地址口径一致）；相对路径在本站渲染正常，不再误判为违规。
    if (ad.image_url && !/^https?:\/\//.test(ad.image_url) && !ad.image_url.startsWith("/")) {
      setErr("素材地址须为 http(s) 地址或以 / 开头的站内路径。");
      return;
    }
    const payload = { ...ad, locale, enabled: publish ? 1 : ad.enabled };
    const saved = await run(() => api("/api/admin/popup", { method: "PUT", body: JSON.stringify(payload) }));
    if (!saved) return;
    setOkMsg(publish ? `弹窗广告已发布（${locale}，前台按配置弹出）` : `弹窗广告已保存（${locale}）。`);
    await load();
  }

  async function disable() {
    if (!window.confirm("确定停用弹窗广告吗？停用后前台立即不弹。")) return;
    const done = await run(() => api("/api/admin/popup", { method: "PUT", body: JSON.stringify({ ...ad, locale, enabled: 0 }) }));
    if (!done) return;
    setOkMsg(`弹窗广告已停用（${locale}），前台不再弹出。`);
    await load();
  }

  /** 删除当前语言的弹窗广告（F 组 2026-11-26：此前只有停用、无删除）。 */
  async function removeAd() {
    if (!ad.id) return;
    if (!window.confirm(`确定删除 ${locale} 的弹窗广告吗？删除后前台不再弹出该广告；统计历史（popup_events）保留，可在报表里查看。`)) return;
    const done = await run(() => api(`/api/admin/popup?locale=${encodeURIComponent(locale)}`, { method: "DELETE" }));
    if (!done) return;
    setOkMsg(`弹窗广告已删除（${locale}）。`);
    await load();
  }

  if (loadErr) {
    return (
      <div>
        <PageHead title="弹窗广告" intro="只配一条弹窗广告，两个位置二选一。" />
        <div className="mt-6"><ErrorState text={loadErr} onRetry={load} /></div>
      </div>
    );
  }
  if (!loaded) {
    return (
      <div>
        <PageHead title="弹窗广告" intro="正在加载…" />
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  const configured = Boolean(ad.id || ad.title);
  return (
    <div>
      <PageHead
        title="弹窗广告"
        intro="只设置一条弹窗广告，或者一条都不设置；两个位置（主页中央 / 右下角）一次只显示一个，切换位置无需重新上传素材。默认首次访问延迟 5 秒弹出，每天最多 1 次；关闭后当天不再展示。"
        source="D1 · popup_ad（单条）/ popup_events（曝光=实际展示才算）"
        actions={<button type="button" onClick={() => guard(() => router.push("/admin/ads"))} className="rounded-xl border border-white/10 px-3.5 py-2 text-sm text-zinc-200 hover:bg-white/5">返回广告系统{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></button>}
      />
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}
      {dirty ? <p role="status" className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-200">弹窗配置有未保存的改动（离开页面前会提醒）。</p> : null}
      {!configured ? (
        <div className="mt-6">
          <EmptyState
            title="暂未配置弹窗广告"
            desc="当前没有弹窗广告记录；不设置时两个位置都不弹任何东西，也不会展示示例弹窗。填写下方表单并发布即可上线一条弹窗广告。"
          />
        </div>
      ) : null}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-[#0d1428] p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-white">弹窗广告配置</h3>
            <StatusPill text={ad.enabled === 1 ? "启用中" : "已停用"} />
          </div>
          <div className="mt-4 space-y-4">
            <SelectField label="语言（每种语言一条弹窗记录；前台按访问语言取对应行，缺失时回退英文）" value={locale} onChange={(v) => {
              if (v === locale) return;
              guard(() => setLocale(v));
            }} options={["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"].map((l) => ({ value: l, label: l }))} />
            <Toggle label="启用" checked={ad.enabled === 1} onChange={(v) => setAd({ ...ad, enabled: v ? 1 : 0 })} />
            <Field label="标题" value={ad.title} onChange={(v) => setAd({ ...ad, title: v })} required placeholder="弹窗标题" />
            <Area label="文案" value={ad.body} onChange={(v) => setAd({ ...ad, body: v })} rows={2} placeholder="弹窗短文案" />
            <Field label="素材地址（图片/视频 URL，http(s) 地址或站内路径）" value={ad.image_url} onChange={(v) => setAd({ ...ad, image_url: v })} placeholder="https://… 或 /articles/….svg" hint="素材须为 http(s) 地址或以 / 开头的站内路径；弹窗素材懒加载，不计入首屏关键资源" />
            {ad.image_url ? (
              <div className="overflow-hidden rounded-xl border border-white/10 bg-[#050914]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={ad.image_url} alt="弹窗素材预览" className="max-h-40 w-full object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
              </div>
            ) : null}
            <Field label="落地链接" value={ad.target_url} onChange={(v) => setAd({ ...ad, target_url: v })} placeholder="https://…" />
            <Field label="UTM 参数" value={ad.utm} onChange={(v) => setAd({ ...ad, utm: v })} placeholder="utm_source=jb8&utm_medium=popup" />
            <SelectField label="位置（二选一）" value={ad.position} onChange={(v) => { setAd({ ...ad, position: v as PopupAd["position"] }); setPreviewPos(v as PopupAd["position"]); }} options={[{ value: "center", label: "主页中央弹窗（遮罩 + 居中卡片）" }, { value: "bottom-right", label: "右下角弹窗（全站右下角浮动卡片）" }]} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SelectField label="触发方式" value={ad.trigger} onChange={(v) => setAd({ ...ad, trigger: v as PopupAd["trigger"] })} options={[{ value: "delay", label: "延迟弹出" }, { value: "scroll", label: "滚动触发" }, { value: "immediate", label: "立即弹出" }]} />
              <Field label="延迟秒数（默认 5）" value={String(ad.delay_seconds)} onChange={(v) => setAd({ ...ad, delay_seconds: Number(v) || 5 })} type="number" />
              <SelectField label="展示频次" value={ad.frequency} onChange={(v) => setAd({ ...ad, frequency: v as PopupAd["frequency"] })} options={[{ value: "session", label: "每会话 1 次（默认）" }, { value: "day", label: "每用户每天 1 次" }, { value: "week", label: "每用户每周 1 次" }]} />
              <SelectField label="指定页面" value={ad.pages} onChange={(v) => setAd({ ...ad, pages: v as PopupAd["pages"] })} options={[{ value: "home", label: "仅首页" }, { value: "all", label: "全部页面" }]} />
              <SelectField label="设备" value={ad.devices} onChange={(v) => setAd({ ...ad, devices: v as PopupAd["devices"] })} options={[{ value: "all", label: "PC 与 H5" }, { value: "pc", label: "仅 PC" }, { value: "h5", label: "仅 H5" }]} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="开始时间（可选）" value={ad.starts_at ? ad.starts_at.slice(0, 16) : ""} onChange={(v) => setAd({ ...ad, starts_at: v || null })} type="datetime-local" />
              <Field label="结束时间（可选）" value={ad.ends_at ? ad.ends_at.slice(0, 16) : ""} onChange={(v) => setAd({ ...ad, ends_at: v })} type="datetime-local" />
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn onClick={() => void save(false)}>保存</Btn>
              <Btn kind="subtle" onClick={() => void save(true)}>保存并发布</Btn>
              {ad.enabled === 1 ? <Btn kind="danger" onClick={() => void disable()}>停用</Btn> : null}
              {ad.id ? <Btn kind="danger" onClick={() => void removeAd()}>删除</Btn> : null}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#0d1428] p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-white">位置预览</h3>
            <div className="flex gap-1 rounded-lg border border-white/10 p-1">
              <button onClick={() => setPreviewPos("center")} className={`rounded-md px-3 py-1 text-xs ${previewPos === "center" ? "bg-[#7C5CFF] text-white" : "text-zinc-400"}`}>中央弹窗</button>
              <button onClick={() => setPreviewPos("bottom-right")} className={`rounded-md px-3 py-1 text-xs ${previewPos === "bottom-right" ? "bg-[#7C5CFF] text-white" : "text-zinc-400"}`}>右下角弹窗</button>
            </div>
          </div>
          <div className="relative mt-4 h-80 overflow-hidden rounded-xl border border-white/10 bg-[#050914]">
            <div className="px-3 py-2 text-xs text-zinc-500">JB8.ai 首页示意 · {previewPos === "center" ? "中央弹窗" : "右下角弹窗"}</div>
            {previewPos === "center" ? (
              <div className="absolute inset-0 flex items-center justify-center bg-black/60 p-4">
                <div className="w-full max-w-xs rounded-2xl border border-white/10 bg-[#0d1428] p-4 shadow-2xl">
                  <div className="flex items-start justify-between">
                    <p className="text-sm font-semibold text-white">{ad.title || "（未填标题）"}</p>
                    <span className="text-zinc-400">×</span>
                  </div>
                  {ad.image_url ? (
                    <div className="mt-3 overflow-hidden rounded-lg bg-white/5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={ad.image_url} alt="弹窗素材" className="max-h-20 w-full object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                    </div>
                  ) : null}
                  <p className="mt-3 text-xs text-zinc-400">{ad.body || "（未填文案）"}</p>
                  <p className="mt-3 rounded-xl bg-[#7C5CFF] px-3 py-2 text-center text-sm font-medium text-white">查看详情</p>
                  <label className="mt-2 flex items-center gap-1.5 text-xs text-zinc-500"><input type="checkbox" className="accent-[#7C5CFF]" /> 今天不再显示</label>
                </div>
              </div>
            ) : (
              <div className="absolute right-3 bottom-3 w-64 rounded-2xl border border-white/10 bg-[#0d1428] p-4 shadow-2xl">
                <div className="flex items-start justify-between">
                  <p className="text-sm font-semibold text-white">{ad.title || "（未填标题）"}</p>
                  <span className="text-zinc-400">×</span>
                </div>
                <p className="mt-2 text-xs text-zinc-400">{ad.body || "（未填文案）"}</p>
                <p className="mt-3 rounded-xl bg-[#7C5CFF] px-3 py-1.5 text-center text-sm font-medium text-white">查看详情</p>
              </div>
            )}
          </div>
          <p className="mt-3 text-xs text-zinc-500">弹窗滑入 300ms 缓动、关闭淡出 200ms；移动端自适应；不自动播放声音；尊重减少动态效果偏好；不遮挡关键操作按钮。统计：曝光（实际展示才算）、点击、CTR、关闭率，去重、防机器人。预览里的 × 与“今天不再显示”仅为示意，不响应点击。</p>
        </div>
      </div>

      <Section title="趣社区置顶横幅">
        <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">
          趣社区列表页顶部横幅与广告系统共用广告主、素材库、活动、排期、定向、统计、账单：请到
          <button type="button" onClick={() => guard(() => router.push("/admin/ads"))} className="text-[#7cc4ff] hover:underline"> 广告系统 </button>
          新建横幅广告位素材与活动，位置选“趣社区置顶横幅”；未配置时横幅直接隐藏，不展示示例横幅。
        </p>
      </Section>

      <Section title="弹窗统计（去重：同一用户同一天只计一次）" desc="来源：popup_events · 曝光=弹窗实际展示才算。">
        {stats ? (
          <Table
            headers={["曝光", "点击", "关闭", "CTR", "关闭率"]}
            rows={[[
              String(stats.impressions),
              String(stats.clicks),
              String(stats.closes),
              stats.impressions > 0 ? `${stats.ctr}%` : "暂无数据",
              stats.impressions > 0 ? `${stats.close_rate}%` : "暂无数据",
            ]]}
          />
        ) : (
          <EmptyState title="暂无统计" desc="还没有弹窗曝光记录。" />
        )}
      </Section>
    </div>
  );
}
