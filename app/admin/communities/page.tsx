"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, isHttpUrl, Ok, Toggle, useDirtyGuard, useErr } from "../client";
import { Card, EmptyState, ErrorState, PageHead, Section, Skeleton, StatusPill } from "../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface Community { slug: string; name: string; url: string | null; enabled: number; sort_order: number; icon: string; note: string }

type Draft = { url: string; enabled: boolean; sort_order: string; icon: string; note: string };

function defaultIcon(slug: string): string {
  return `/communities/${slug}.svg`;
}

interface OpLog { time: string; text: string }

/** 社区生态：社区入口的链接、图标、启用、排序与备注真实编辑（卡片式，非简单编辑框）。
 * 2026-11-28 用户决定：只启用五家——Telegram（真实链接）、YouTube / X /
 * WhatsApp / Threads（官方首页占位链接，待替换为官方账号链接）；TikTok 保持禁用。
 * 占位行以 note 字段 + “占位链接”徽标明示，绝不在前台冒充官方账号。 */
export default function AdminCommunitiesPage() {
  const t = getAdminDict(resolveAdminLocale()).communities;
  const [items, setItems] = useState<Community[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [testMsg, setTestMsg] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [testing, setTesting] = useState<Record<string, boolean>>({});
  const [savingAll, setSavingAll] = useState(false);
  const [opLog, setOpLog] = useState<OpLog[]>([]);
  const { err, run } = useErr();

  const load = useCallback(async () => {
    setLoadErr("");
    try {
      const d = await api<{ items: Community[] }>("/api/admin/communities");
      setItems(d.items);
      setDrafts(Object.fromEntries(d.items.map((c) => [c.slug, { url: c.url ?? "", enabled: c.enabled === 1, sort_order: String(c.sort_order), icon: c.icon ?? "", note: c.note ?? "" }])));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    }
  }, [t.loadFailed]);

  useEffect(() => {
    run(load).finally(() => setLoading(false));
  }, [run, load]);

  function log(text: string) {
    setOpLog((x) => [{ time: new Date().toLocaleString("zh-CN", { hour12: false }), text }, ...x].slice(0, 20));
  }

  function setDraft(slug: string, patch: Partial<Draft>) {
    setDrafts((x) => {
      const cur = x[slug] ?? { url: "", enabled: false, sort_order: "0", icon: "", note: "" };
      return { ...x, [slug]: { ...cur, ...patch } };
    });
  }

  function isDirty(c: Community): boolean {
    const d = drafts[c.slug];
    if (!d) return false;
    return (
      d.url.trim() !== (c.url ?? "") ||
      d.enabled !== (c.enabled === 1) ||
      Number(d.sort_order) !== c.sort_order ||
      (d.icon || "") !== (c.icon ?? "") ||
      (d.note || "") !== (c.note ?? "")
    );
  }
  const dirtyCount = items.filter(isDirty).length;
  const { guard, discardDialog } = useDirtyGuard(dirtyCount > 0);

  async function saveOne(c: Community, d: Draft): Promise<boolean> {
    const url = d.url.trim();
    if (url && !isHttpUrl(url)) throw new Error(t.urlFormatErr(c.name));
    if (d.enabled && !url) throw new Error(t.enableNeedsUrl(c.name));
    await api(`/api/admin/communities/${c.slug}`, {
      method: "PATCH",
      body: JSON.stringify({ url, enabled: d.enabled, sort_order: Number(d.sort_order) || 0, icon: d.icon.trim(), note: d.note.trim() }),
    });
    return true;
  }

  async function save(c: Community) {
    const d = drafts[c.slug];
    if (!d) return;
    const ok = await run(async () => {
      await saveOne(c, d);
      setOkMsg(t.saved(c.name));
      log(t.savedLog(c.name, d.url.trim(), d.enabled, d.sort_order));
      await load();
    });
    if (ok === null) return;
  }

  async function saveAll() {
    const dirty = items.filter(isDirty);
    if (dirty.length === 0) return;
    setSavingAll(true);
    let done = 0;
    for (const c of dirty) {
      const d = drafts[c.slug];
      if (!d) continue;
      const r = await run(() => saveOne(c, d));
      if (r !== null) done += 1;
    }
    setSavingAll(false);
    if (done > 0) {
      setOkMsg(t.savedAll(done));
      log(t.savedAllLog(done));
      await load();
    }
  }

  function cancelAll() {
    guard(() => {
      load();
      setOkMsg("");
      log(t.cancelAllLog);
    });
  }

  /** 上下移动排序：与相邻项交换排序值并立即保存两者。 */
  async function move(c: Community, dir: -1 | 1) {
    const sorted = [...items].sort((a, b) => a.sort_order - b.sort_order);
    const idx = sorted.findIndex((x) => x.slug === c.slug);
    const other = sorted[idx + dir];
    if (!other) return;
    const d1 = drafts[c.slug];
    const d2 = drafts[other.slug];
    if (!d1 || !d2) return;
    const a = Number(d1.sort_order) || 0;
    const b = Number(d2.sort_order) || 0;
    await run(async () => {
      await saveOne(c, { ...d1, sort_order: String(b) });
      await saveOne(other, { ...d2, sort_order: String(a) });
      setOkMsg(t.moved(c.name, dir < 0));
      log(t.movedLog(c.name, dir < 0, other.name));
      await load();
    });
  }

  /** 链接测试：先校验格式，再发一次跨域请求探测可达性；失败只代表本次探测未通。 */
  async function testLink(c: Community) {
    const d = drafts[c.slug];
    const url = (d?.url ?? "").trim();
    if (!url) {
      setTestMsg((x) => ({ ...x, [c.slug]: { ok: false, text: t.testNoUrl } }));
      return;
    }
    if (!isHttpUrl(url)) {
      setTestMsg((x) => ({ ...x, [c.slug]: { ok: false, text: t.urlFormatShort } }));
      return;
    }
    setTesting((x) => ({ ...x, [c.slug]: true }));
    try {
      await fetch(url, { mode: "no-cors", cache: "no-store" });
      setTestMsg((x) => ({ ...x, [c.slug]: { ok: true, text: t.testOk } }));
      log(t.testLogOk(c.name));
    } catch {
      setTestMsg((x) => ({ ...x, [c.slug]: { ok: false, text: t.testFailed } }));
      log(t.testLogFail(c.name));
    } finally {
      setTesting((x) => ({ ...x, [c.slug]: false }));
    }
  }

  function onIconFile(c: Community, file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setTestMsg((x) => ({ ...x, [c.slug]: { ok: false, text: t.iconMustBeImage } }));
      return;
    }
    if (file.size > 500 * 1024) {
      setTestMsg((x) => ({ ...x, [c.slug]: { ok: false, text: t.iconTooLarge } }));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setDraft(c.slug, { icon: String(reader.result ?? "") });
      setOkMsg(t.iconLoaded(c.name));
    };
    reader.onerror = () => {
      setTestMsg((x) => ({ ...x, [c.slug]: { ok: false, text: t.iconReadFailed } }));
    };
    reader.readAsDataURL(file);
  }

  // 前台预览：只渲染有有效链接且已启用的入口（与前台 CommunityBar 同规则）。
  const preview = items
    .map((c) => ({ c, d: drafts[c.slug] }))
    .filter(({ d }) => d && isHttpUrl(d.url) && d.enabled)
    .sort((a, b) => (Number(a.d.sort_order) || 0) - (Number(b.d.sort_order) || 0));

  const previewPill = (c: Community, d: Draft) => (
    <span
      key={c.slug}
      className="flex shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] py-1.5 pr-4 pl-1.5 text-sm whitespace-nowrap text-slate-200"
    >
      <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full ring-1 ring-white/20">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={d.icon || defaultIcon(c.slug)} alt="" width={32} height={32} className="h-8 w-8 rounded-full object-cover" />
      </span>
      {c.name}
    </span>
  );

  if (loading) {
    return (
      <div>
        <PageHead title={t.title} intro={t.introShort} source="D1 · /api/admin/communities" />
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-64" />
          ))}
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
          source="D1 · /api/admin/communities"
        />
        <Err text={err} />
        <div className="mt-6">
          <ErrorState text={loadErr} onRetry={() => { setLoading(true); load().finally(() => setLoading(false)); }} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
        source="D1 · /api/admin/communities"
        actions={
          <>
            <Btn kind="ghost" disabled={dirtyCount === 0} onClick={cancelAll}>
              {t.cancelChanges(dirtyCount)}
            </Btn>
            <Btn disabled={dirtyCount === 0 || savingAll} onClick={saveAll}>
              {savingAll ? t.saving : t.saveAllChanges(dirtyCount)}
            </Btn>
          </>
        }
      />
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}

      {items.length === 0 && !err ? (
        <div className="mt-6 rounded-2xl border border-white/10 bg-[#0d1428]">
          <EmptyState title={t.emptyTitle} desc={t.emptyDesc} />
        </div>
      ) : (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {[...items]
            .sort((a, b) => a.sort_order - b.sort_order)
            .map((c, idx, arr) => {
              const d = drafts[c.slug] ?? { url: "", enabled: false, sort_order: "0", icon: "", note: "" };
              const tm = testMsg[c.slug];
              const configured = Boolean(d.url.trim());
              const dirty = isDirty(c);
              return (
                <Card key={c.slug} className={`p-5 ${dirty ? "ring-1 ring-[#7C5CFF]/50" : ""}`}>
                  <div className="flex items-start gap-4">
                    {/* 圆形图标预览（大） */}
                    <div className="flex shrink-0 flex-col items-center gap-1.5">
                      <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-full bg-[#050914] ring-2 ring-[#7C5CFF]/40 transition-all hover:ring-[#7cc4ff]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={d.icon || defaultIcon(c.slug)}
                          alt={t.iconPreviewAlt(c.name)}
                          width={56}
                          height={56}
                          className="h-14 w-14 rounded-full object-cover"
                        />
                      </span>
                      <span className="text-[11px] text-zinc-500">{t.circlePreview}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-white">{c.name}</h3>
                        <code className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-xs text-[#7cc4ff]">{c.slug}</code>
                        <StatusPill text={configured ? t.configured : t.notConfigured} tone={configured ? "green" : "zinc"} />
                        <StatusPill text={c.enabled === 1 ? t.enabled : t.disabled} />
                        {d.note.includes("占位") ? <StatusPill text={t.placeholderLink} tone="amber" /> : null}
                        {dirty ? <StatusPill text={t.unsaved} tone="amber" /> : null}
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        {d.note
                          ? d.note
                          : configured
                            ? t.noteConfigured
                            : t.noteNotConfigured}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-center gap-1">
                      <span className="text-[11px] text-zinc-500">{t.sortLabel(d.sort_order)}</span>
                      <span className="flex gap-1">
                        <button
                          type="button"
                          aria-label={t.moveUpAria(c.name)}
                          disabled={idx === 0}
                          onClick={() => move(c, -1)}
                          className="rounded-lg border border-white/10 px-2 py-1 text-sm text-zinc-200 hover:bg-white/5 disabled:opacity-30"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          aria-label={t.moveDownAria(c.name)}
                          disabled={idx === arr.length - 1}
                          onClick={() => move(c, 1)}
                          className="rounded-lg border border-white/10 px-2 py-1 text-sm text-zinc-200 hover:bg-white/5 disabled:opacity-30"
                        >
                          ↓
                        </button>
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <label className="block text-sm text-zinc-300">
                      <span className="font-medium text-zinc-200">{t.officialUrlLabel}</span>
                      <input
                        value={d.url}
                        placeholder={t.urlPlaceholder}
                        onChange={(e) => setDraft(c.slug, { url: e.target.value })}
                        className="mt-1 block w-full rounded-xl border border-white/10 bg-[#050914] px-3 py-2 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-[#7C5CFF] focus:ring-2 focus:ring-[#7C5CFF]/30"
                      />
                      {d.url.trim() && !isHttpUrl(d.url) ? (
                        <span className="mt-1 block text-xs text-red-300">{t.urlFormatShort}</span>
                      ) : null}
                    </label>
                    <label className="block text-sm text-zinc-300">
                      <span className="font-medium text-zinc-200">{t.noteLabel}</span>
                      <input
                        value={d.note}
                        placeholder={t.notePlaceholder}
                        onChange={(e) => setDraft(c.slug, { note: e.target.value })}
                        className="mt-1 block w-full rounded-xl border border-white/10 bg-[#050914] px-3 py-2 text-sm text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-[#7C5CFF] focus:ring-2 focus:ring-[#7C5CFF]/30"
                      />
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <Btn kind="subtle" disabled={!d.url.trim() || testing[c.slug]} onClick={() => testLink(c)}>
                        {testing[c.slug] ? t.testing : t.testLinkBtn}
                      </Btn>
                      {d.url.trim() && isHttpUrl(d.url) ? (
                        <a href={d.url.trim()} target="_blank" rel="noopener noreferrer" className="text-xs text-[#7cc4ff] hover:underline">
                          {t.openNewTab}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>
                        </a>
                      ) : null}
                      {tm ? <span className={`text-xs ${tm.ok ? "text-emerald-400" : "text-amber-400"}`}>{tm.text}</span> : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/5 pt-3">
                      <Toggle label={t.enabled} checked={d.enabled} onChange={(v) => setDraft(c.slug, { enabled: v })} />
                      <label className="cursor-pointer rounded-xl bg-white/[0.06] px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10">
                        {t.uploadIcon}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            onIconFile(c, e.target.files?.[0]);
                            e.target.value = "";
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        className="text-xs text-zinc-400 hover:text-zinc-200"
                        onClick={() => setDraft(c.slug, { icon: defaultIcon(c.slug) })}
                      >
                        {t.restoreDefaultIcon}
                      </button>
                      <span className="text-[11px] text-zinc-600">{t.iconHint}</span>
                    </div>

                    <div className="flex gap-2 border-t border-white/5 pt-3">
                      <Btn disabled={!dirty} onClick={() => save(c)}>
                        {t.save}
                      </Btn>
                      <Btn kind="ghost" disabled={!dirty} onClick={() => guard(() => void load())}>
                        {t.cancel}
                      </Btn>
                    </div>
                  </div>
                </Card>
              );
            })}
        </div>
      )}

      <Section title={t.previewTitle} desc={t.previewDesc}>
        <div className="space-y-4 bg-[#111a30] px-4 py-4 text-sm">
          <div>
            <p className="mb-2 text-xs font-medium text-zinc-300">{t.previewPc}</p>
            {preview.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {preview.map(({ c, d }) => previewPill(c, d))}
              </div>
            ) : (
              <EmptyState title={t.previewEmptyTitle} desc={t.previewEmptyDesc} />
            )}
          </div>
          <div>
            <p className="mb-2 text-xs font-medium text-zinc-300">{t.previewH5}</p>
            {preview.length > 0 ? (
              <div className="w-[375px] max-w-full overflow-x-auto rounded-xl border border-white/10 bg-[#0b1120] p-3">
                <div className="flex w-max gap-2">
                  {preview.map(({ c, d }) => previewPill(c, d))}
                </div>
              </div>
            ) : (
              <EmptyState title={t.previewEmptyTitle} desc={t.previewEmptyDesc} />
            )}
          </div>
        </div>
      </Section>

      <Section
        title={t.logTitle}
        desc={t.logDesc}
        actions={
          <Link href="/admin/audit" className="text-sm text-[#7cc4ff] hover:underline">
            {t.viewAuditLog}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>
          </Link>
        }
      >
        <div className="bg-[#111a30] px-4 py-3 text-sm">
          {opLog.length === 0 ? (
            <EmptyState title={t.logEmptyTitle} desc={t.logEmptyDesc} />
          ) : (
            <ul className="space-y-1.5">
              {opLog.map((o, i) => (
                <li key={i} className="flex gap-3 text-zinc-300">
                  <span className="shrink-0 text-xs text-zinc-500">{o.time}</span>
                  <span>{o.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Section>

      {/* 占位说明独立成段展示，避免被卡片截断。 */}
      <p className="mt-4 rounded-xl border border-white/10 bg-[#0d1428] px-4 py-3 text-sm leading-relaxed text-zinc-400">
        {t.footerNote}
      </p>
    </div>
  );
}
