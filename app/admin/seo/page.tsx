"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Check, Err, Field, Ok, Pager, SelectField, useDirtyGuard, useErr, type PageData } from "../client";
import { Card, PageHead, Section, StatusPill, Table } from "../ui";
import { DonutChart, HBarList } from "../charts";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface Job {
  id: string; entity: string; entity_id: string; field: string; source_locale: string;
  target_locale: string; source_text: string; translated_text: string; status: string;
  provider: string; error: string; created_at: string;
}
interface Glossary { term: string; protected: number; note: string }
interface TranslationStats {
  byStatus: { status: string; n: number }[];
  byLocale: { target_locale: string; n: number }[];
}
const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];

/** 语言 SEO：10 种语言翻译任务 + 术语表（只读查看；翻译执行由翻译子代理/任务负责）。 */
export default function AdminSeoPage() {
  const t = getAdminDict(resolveAdminLocale()).seo;
  const [jobs, setJobs] = useState<(PageData<Job> & { glossary: Glossary[]; stats?: TranslationStats }) | null>(null);
  const [status, setStatus] = useState("");
  const [target, setTarget] = useState("");
  const [page, setPage] = useState(1);
  const [okMsg, setOkMsg] = useState("");
  const [retrying, setRetrying] = useState("");
  const { err, setErr, run } = useErr();
  // F2 G6：术语表增删改（此前只读）。改动记审计；受保护术语翻译时不得改动。
  const [glossaryForm, setGlossaryForm] = useState({ term: "", note: "", protected: true });
  const [glossaryEdit, setGlossaryEdit] = useState<string | null>(null);
  const glossaryDirty = glossaryEdit !== null || glossaryForm.term !== "" || glossaryForm.note !== "";
  useDirtyGuard(glossaryDirty);

  async function submitGlossary(e: React.FormEvent) {
    e.preventDefault();
    if (!glossaryForm.term.trim()) { setErr(t.main.glossaryRequired); return; }
    const done = await run(async () => {
      if (glossaryEdit) {
        return api(`/api/admin/glossary/${encodeURIComponent(glossaryEdit)}`, {
          method: "PATCH",
          body: JSON.stringify({ note: glossaryForm.note, protected: glossaryForm.protected }),
        });
      }
      return api("/api/admin/glossary", {
        method: "POST",
        body: JSON.stringify({ term: glossaryForm.term.trim(), note: glossaryForm.note, protected: glossaryForm.protected }),
      });
    });
    if (!done) return;
    setOkMsg(glossaryEdit ? t.main.glossaryUpdated(glossaryEdit) : t.main.glossaryAdded(glossaryForm.term.trim()));
    setGlossaryForm({ term: "", note: "", protected: true });
    setGlossaryEdit(null);
    await load();
  }

  async function deleteGlossary(term: string) {
    if (!window.confirm(t.main.confirmDeleteGlossary(term))) return;
    const done = await run(() => api(`/api/admin/glossary/${encodeURIComponent(term)}`, { method: "DELETE" }));
    if (!done) return;
    setOkMsg(t.main.glossaryDeleted(term));
    await load();
  }

  const load = useCallback(async () => {
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (status) sp.set("status", status);
    if (target) sp.set("target_locale", target);
    setJobs(await api<PageData<Job> & { glossary: Glossary[]; stats?: TranslationStats }>(`/api/admin/translations?${sp}`));
  }, [page, status, target]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  /** 重试失败任务：retry 接口返回 {ok, job}（无 data 信封），不用共用 api()。 */
  async function retryJob(j: Job) {
    setRetrying(j.id);
    setErr("");
    setOkMsg("");
    try {
      const res = await fetch(`/api/admin/translate/${j.id}/retry`, { method: "POST" });
      const body = (await res.json()) as { ok?: boolean; error?: { message?: string } | string; job?: { status?: string } };
      if (!res.ok || body.ok === false) {
        setErr(typeof body.error === "string" ? body.error : (body.error?.message ?? t.main.retryFailed(res.status)));
      } else {
        setOkMsg(t.main.retrySuccess(body.job?.status ?? "done"));
        await load();
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : t.main.retryRequestFailed);
    } finally {
      setRetrying("");
    }
  }

  return (
    <div>
      <PageHead title={t.main.title} intro={t.main.intro} />
      <Err text={err} />
      <Ok text={okMsg} />
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40">
          <SelectField label={t.main.statusFilterLabel} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
            options={[{ value: "", label: t.main.all }, { value: "pending", label: t.main.jobStatusLabels.pending }, { value: "done", label: t.main.jobStatusLabels.done }, { value: "failed", label: t.main.jobStatusLabels.failed }, { value: "reviewed", label: t.main.jobStatusLabels.reviewed }]} />
        </div>
        <div className="w-40">
          <SelectField label={t.main.targetFilterLabel} value={target} onChange={(v) => { setTarget(v); setPage(1); }}
            options={[{ value: "", label: t.main.all }, ...LOCALES.map((l) => ({ value: l, label: l }))]} />
        </div>
      </div>
      {jobs?.stats ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <h3 className="font-semibold text-white">{t.main.statsStatusTitle}</h3>
            <p className="mt-0.5 text-xs text-zinc-500">{t.main.statsStatusSource}</p>
            <div className="mt-4">
              <DonutChart
                data={jobs.stats.byStatus.map((s) => ({ label: t.main.jobStatusLabels[s.status] ?? s.status, value: s.n }))}
                size={160}
                thickness={24}
                centerLabel={t.main.donutCenter}
              />
            </div>
          </Card>
          <Card className="p-5">
            <h3 className="font-semibold text-white">{t.main.statsLocaleTitle}</h3>
            <p className="mt-0.5 text-xs text-zinc-500">{t.main.statsLocaleSource}</p>
            <div className="mt-4">
              <HBarList rows={jobs.stats.byLocale.map((l) => ({ label: l.target_locale, value: l.n }))} />
            </div>
          </Card>
        </div>
      ) : null}
      <Section title={t.main.jobsTitle(jobs?.total ?? 0)} desc={t.main.jobsDesc}>
        {jobs && jobs.items.length > 0 ? (
          <Table
            headers={[t.main.colObject, t.main.colField, t.main.colLocales, t.main.colSourceText, t.main.colTranslatedText, t.main.colStatus, t.main.colTime, t.main.colActions]}
            rows={jobs.items.map((j) => [
              `${j.entity} / ${j.entity_id}`, j.field, `${j.source_locale} › ${j.target_locale}`,
              j.source_text.slice(0, 40), j.translated_text ? j.translated_text.slice(0, 40) : "—",
              <StatusPill key="s" text={j.status} />, j.created_at.slice(0, 19).replace("T", " "),
              j.status === "failed" ? (
                <Btn key="r" kind="subtle" disabled={retrying === j.id} onClick={() => void retryJob(j)}>
                  {retrying === j.id ? t.main.retrying : t.main.retry}
                </Btn>
              ) : j.error ? (
                <span key="e" className="block max-w-48 truncate text-xs text-red-300" title={j.error}>{j.error}</span>
              ) : (
                <span key="n" className="text-xs text-zinc-500">—</span>
              ),
            ])}
          />
        ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">{t.main.noJobs}</p>}
      </Section>
      {jobs ? <Pager page={jobs.page} pages={jobs.pages} total={jobs.total} onPage={setPage} /> : null}
      <Section title={t.main.glossaryTitle(jobs?.glossary.length ?? 0)} desc={t.main.glossaryDesc}>
        <form onSubmit={submitGlossary} className="mb-4 grid gap-3 rounded-2xl border border-white/10 bg-[#0d1428] p-4 sm:grid-cols-[1fr_1fr_auto_auto]">
          <Field label={glossaryEdit ? t.main.editTerm(glossaryEdit) : t.main.newTerm} value={glossaryEdit ?? glossaryForm.term} onChange={(v) => setGlossaryForm({ ...glossaryForm, term: v })} placeholder={t.main.termPlaceholder} required />
          <Field label={t.main.noteLabel} value={glossaryForm.note} onChange={(v) => setGlossaryForm({ ...glossaryForm, note: v })} placeholder={t.main.notePlaceholder} />
          <div className="flex items-end pb-2">
            <Check label={t.main.protectedLabel} checked={glossaryForm.protected} onChange={(v) => setGlossaryForm({ ...glossaryForm, protected: v })} />
          </div>
          <div className="flex items-end gap-2 pb-1">
            <Btn type="submit">{glossaryEdit ? t.main.saveEdit : t.main.addTerm}</Btn>
            {glossaryEdit ? <Btn kind="ghost" onClick={() => { setGlossaryEdit(null); setGlossaryForm({ term: "", note: "", protected: true }); }}>{t.main.cancel}</Btn> : null}
          </div>
        </form>
        {jobs && jobs.glossary.length > 0 ? (
          <Table
            headers={[t.main.colTerm, t.main.colProtected, t.main.colNote, t.main.colActions]}
            rows={jobs.glossary.map((g) => [g.term, <StatusPill key="p" text={g.protected === 1 ? t.main.yes : t.main.no} />, g.note || "—",
              <span key="op" className="flex gap-2">
                <Btn kind="subtle" onClick={() => { setGlossaryEdit(g.term); setGlossaryForm({ term: g.term, note: g.note || "", protected: g.protected === 1 }); }}>{t.main.edit}</Btn>
                <Btn kind="danger" onClick={() => void deleteGlossary(g.term)}>{t.main.del}</Btn>
              </span>])}
          />
        ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">{t.main.noGlossary}</p>}
      </Section>
      <Section title={t.main.modulesTitle} desc={t.main.modulesDesc}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { href: "/admin/seo/engines", key: "engines" },
            { href: "/admin/seo/keywords", key: "keywords" },
            { href: "/admin/seo/competitors", key: "competitors" },
            { href: "/admin/seo/competitor-articles", key: "competitor-articles" },
            { href: "/admin/seo/originality", key: "originality" },
            { href: "/admin/seo/opportunities", key: "opportunities" },
            { href: "/admin/seo/rankings", key: "rankings" },
          ].map((c) => (
            <a key={c.href} href={c.href} className="rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-line-strong">
              <span className="block text-base font-semibold text-text">{t.main.moduleTitles[c.key]}</span>
              <span className="mt-1 block text-sm text-text-dim">{t.main.moduleDescs[c.key]}</span>
              <span className="mt-2 block text-sm text-brand">{t.main.enter}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></span>
            </a>
          ))}
        </div>
      </Section>
      <Section title={t.main.langsTitle} desc={t.main.langsDesc}>
        <div className="flex flex-wrap gap-2 bg-[#111a30] p-4">
          {LOCALES.map((l) => (
            <a key={l} href={`/${l}`} target="_blank" rel="noreferrer" className="rounded-lg border border-white/10 bg-[#0d1428] px-3 py-1.5 text-sm text-[#7cc4ff] hover:border-[#7C5CFF]/50">
              /{l}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>
            </a>
          ))}
          <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="rounded-lg border border-white/10 bg-[#0d1428] px-3 py-1.5 text-sm text-[#7cc4ff] hover:border-[#7C5CFF]/50">/sitemap.xml{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg></a>
          <a href="/robots.txt" target="_blank" rel="noreferrer" className="rounded-lg border border-white/10 bg-[#0d1428] px-3 py-1.5 text-sm text-[#7cc4ff] hover:border-[#7C5CFF]/50">/robots.txt{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg></a>
        </div>
      </Section>
      {/* 回退规则说明独立成段展示，不再挤在卡片内被截断。 */}
      <p className="mt-4 rounded-xl border border-white/10 bg-[#0d1428] px-4 py-3 text-sm leading-relaxed text-zinc-400">
        {t.main.fallbackNote}
      </p>
    </div>
  );
}
