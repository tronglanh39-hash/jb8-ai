"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Area, Btn, Err, Field, Ok, SelectField, useDirtyGuard, useErr, type PageData } from "../../client";
import { Card, EmptyState, ErrorState, PageHead, Section, SkeletonCards, StatusPill, Table, Tabs } from "../../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"] as const;
type Locale = (typeof LOCALES)[number];

interface Platform { id: string; slug: string; name: string; category: string }
interface Reward {
  id: string; platform_id: string; locale: string; title: string; body: string;
  terms: string; cta_label: string; badge: string; disclaimer: string; status: string;
  source_url: string; verified_at: string | null; verified_by: string; expires_at: string | null;
}
interface Faq { id: string; locale: string; question: string; answer: string; sort_order: number; status: string }
interface Ann { id: string; locale: string; title: string; body: string; sort_order: number; status: string; published_at: string | null }
interface Completeness {
  allComplete: boolean; warnings: string[];
  translations: { complete: string[]; missing: string[] };
  rewards: { complete: string[]; missing: string[] };
  faqs: { complete: string[]; missing: string[] };
  announcements: { complete: string[]; missing: string[] };
}

const REWARD_EMPTY = { title: "", body: "", terms: "", cta_label: "", badge: "", disclaimer: "", status: "draft", source_url: "", verified_at: "", verified_by: "", expires_at: "" };
/** 奖励状态值（顺序固定）；选项文案与角标文案走词典 rewards 分区
 *（前台：已核实无额外角标；其余三类显示状态角标且不放强促销按钮）。 */
const REWARD_STATUS_VALUES = ["draft", "published", "pending_verification", "ended", "no_activity"] as const;
const FAQ_EMPTY = { question: "", answer: "", sort_order: "", status: "draft" };
const ANN_EMPTY = { title: "", body: "", sort_order: "", status: "draft" };

/**
 * 奖励与平台内容管理：按平台、按语言管理奖励卡（标题/文案/条款/按钮/徽章/
 * 免责小字）、FAQ 与平台公告；全部走 D1 + requireAdmin + 审计。
 * 前台“平台公告”区改版为“奖励信息”须等用户批设计稿——本页只做后台数据，
 * 不改任何前台页面。免责小字默认文案由 API 按语言回填，可编辑，不写死。
 */
export default function AdminRewardsPage() {
  const t = getAdminDict(resolveAdminLocale()).rewards;
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [platformId, setPlatformId] = useState("");
  const [locale, setLocale] = useState<Locale>("zh-CN");  const [reward, setReward] = useState<Reward | null>(null);
  const [rewardForm, setRewardForm] = useState(REWARD_EMPTY);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [faqForm, setFaqForm] = useState(FAQ_EMPTY);
  const [faqEdit, setFaqEdit] = useState<string | null>(null);
  const [anns, setAnns] = useState<Ann[]>([]);
  const [annForm, setAnnForm] = useState(ANN_EMPTY);
  const [annEdit, setAnnEdit] = useState<string | null>(null);
  const [completeness, setCompleteness] = useState<Completeness | null>(null);
  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");

  const loadPlatforms = useCallback(async () => {
    const d = await api<PageData<Platform>>("/api/admin/platforms?page=1&limit=100");
    setPlatforms(d.items);
    return d.items;
  }, []);

  const loadAll = useCallback(async (pid: string, loc: string) => {
    setLoadErr("");
    try {
      const [rw, fq, an, comp] = await Promise.all([
        api<{ items: Reward[] }>(`/api/admin/platform-rewards?platform_id=${pid}`),
        api<{ items: Faq[] }>(`/api/admin/platforms/${pid}/faqs?locale=${loc}`),
        api<{ items: Ann[] }>(`/api/admin/platforms/${pid}/announcements?locale=${loc}`),
        api<Completeness>(`/api/admin/platforms/${pid}/completeness`),
      ]);
      const row = rw.items.find((r) => r.locale === loc) ?? null;
      setReward(row);
      setRewardForm(row ? {
        title: row.title, body: row.body, terms: row.terms, cta_label: row.cta_label,
        badge: row.badge, disclaimer: row.disclaimer, status: row.status,
        source_url: row.source_url ?? "", verified_at: row.verified_at ?? "", verified_by: row.verified_by ?? "",
        expires_at: row.expires_at ?? "",
      } : REWARD_EMPTY);
      setFaqs(fq.items);
      setAnns(an.items);
      setCompleteness(comp);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    }
  }, [t]);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    try {
      const items = await loadPlatforms();
      // 支持从平台管理页带 ?platform=<id|slug> 深链进入。
      const fromQuery = typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("platform") ?? ""
        : "";
      const first = items.find((p) => p.id === fromQuery || p.slug === fromQuery) ?? items[0];
      if (first) {
        setPlatformId(first.id);
        await loadAll(first.id, "zh-CN");
      }
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [loadPlatforms, loadAll, t]);

  useEffect(() => {
    void run(loadInitial);
  }, [loadInitial, run]);

  async function changePlatform(pid: string) {
    if (pid === platformId) return;
    pageGuard(() => void doChangePlatform(pid));
  }
  async function doChangePlatform(pid: string) {
    setPlatformId(pid);
    setOkMsg("");
    await run(() => loadAll(pid, locale));
  }
  async function changeLocale(loc: Locale) {
    if (loc === locale) return;
    pageGuard(() => void doChangeLocale(loc));
  }
  async function doChangeLocale(loc: Locale) {
    setLocale(loc);
    setOkMsg("");
    setFaqForm(FAQ_EMPTY); setFaqEdit(null);
    setAnnForm(ANN_EMPTY); setAnnEdit(null);
    if (platformId) await run(() => loadAll(platformId, loc));
  }

  async function saveReward(e: React.FormEvent) {
    e.preventDefault();
    if (!platformId) return;
    const saved = await run(() => api<{ completeness: Completeness } & Reward>("/api/admin/platform-rewards", {
      method: "POST",
      body: JSON.stringify({ platform_id: platformId, locale, ...rewardForm }),
    }));
    if (!saved) return;
    setCompleteness(saved.completeness);
    setOkMsg(t.savedReward(locale, t.rewardStatusLabels[rewardForm.status] ?? rewardForm.status));
    await loadAll(platformId, locale);
  }

  async function deleteReward() {
    if (!reward) return;
    if (!window.confirm(t.confirmDeleteReward(locale))) return;
    await run(async () => {
      await api(`/api/admin/platform-rewards/${reward.id}`, { method: "DELETE" });
      setOkMsg(t.rewardDeleted);
      await loadAll(platformId, locale);
    });
  }

  async function submitFaq(e: React.FormEvent) {
    e.preventDefault();
    if (!platformId) return;
    const payload = { ...faqForm, sort_order: faqForm.sort_order ? Number(faqForm.sort_order) : 0 };
    const saved = await run(async () => {
      if (faqEdit) return api(`/api/admin/platforms/${platformId}/faqs/${faqEdit}`, { method: "PATCH", body: JSON.stringify(payload) });
      return api(`/api/admin/platforms/${platformId}/faqs`, { method: "POST", body: JSON.stringify({ ...payload, locale }) });
    });
    if (!saved) return;
    setOkMsg(faqEdit ? t.faqUpdated : t.faqAdded);
    setFaqForm(FAQ_EMPTY); setFaqEdit(null);
    await loadAll(platformId, locale);
  }

  async function deleteFaq(f: Faq) {
    if (!window.confirm(t.confirmDeleteFaq(f.question.slice(0, 20)))) return;
    await run(async () => {
      await api(`/api/admin/platforms/${platformId}/faqs/${f.id}`, { method: "DELETE" });
      setOkMsg(t.faqDeleted);
      await loadAll(platformId, locale);
    });
  }

  async function submitAnn(e: React.FormEvent) {
    e.preventDefault();
    if (!platformId) return;
    const payload = { ...annForm, sort_order: annForm.sort_order ? Number(annForm.sort_order) : 0 };
    const saved = await run(async () => {
      if (annEdit) return api(`/api/admin/platforms/${platformId}/announcements/${annEdit}`, { method: "PATCH", body: JSON.stringify(payload) });
      return api(`/api/admin/platforms/${platformId}/announcements`, { method: "POST", body: JSON.stringify({ ...payload, locale }) });
    });
    if (!saved) return;
    setOkMsg(annEdit ? t.annUpdated : t.annAdded);
    setAnnForm(ANN_EMPTY); setAnnEdit(null);
    await loadAll(platformId, locale);
  }

  async function deleteAnn(a: Ann) {
    if (!window.confirm(t.confirmDeleteAnn(a.title.slice(0, 20)))) return;
    await run(async () => {
      await api(`/api/admin/platforms/${platformId}/announcements/${a.id}`, { method: "DELETE" });
      setOkMsg(t.annDeleted);
      await loadAll(platformId, locale);
    });
  }

  const current = platforms.find((p) => p.id === platformId);
  const rewardStatusOptions = REWARD_STATUS_VALUES.map((value) => ({ value, label: t.rewardStatusOptionLabels[value] }));
  const setR = (k: keyof typeof REWARD_EMPTY) => (v: string) => setRewardForm((f) => ({ ...f, [k]: v }));
  const setF = (k: keyof typeof FAQ_EMPTY) => (v: string) => setFaqForm((f) => ({ ...f, [k]: v }));
  const setA = (k: keyof typeof ANN_EMPTY) => (v: string) => setAnnForm((f) => ({ ...f, [k]: v }));

  /** 未保存离开提醒（E 组）：奖励表单 / FAQ / 公告任一有未保存修改即提醒。 */
  const rewardBaseline = reward ? {
    title: reward.title, body: reward.body, terms: reward.terms, cta_label: reward.cta_label,
    badge: reward.badge, disclaimer: reward.disclaimer, status: reward.status,
    source_url: reward.source_url ?? "", verified_at: reward.verified_at ?? "", verified_by: reward.verified_by ?? "",
  } : REWARD_EMPTY;
  const rewardDirty = JSON.stringify(rewardForm) !== JSON.stringify(rewardBaseline);
  const faqBase = faqEdit ? faqs.find((f) => f.id === faqEdit) ?? null : null;
  const faqDirty = faqBase
    ? faqForm.question !== faqBase.question || faqForm.answer !== faqBase.answer
      || faqForm.sort_order !== String(faqBase.sort_order) || faqForm.status !== faqBase.status
    : faqForm.question !== "" || faqForm.answer !== "" || faqForm.sort_order !== "" || faqForm.status !== "draft";
  const annBase = annEdit ? anns.find((a) => a.id === annEdit) ?? null : null;
  const annDirty = annBase
    ? annForm.title !== annBase.title || annForm.body !== annBase.body
      || annForm.sort_order !== String(annBase.sort_order) || annForm.status !== annBase.status
    : annForm.title !== "" || annForm.body !== "" || annForm.sort_order !== "" || annForm.status !== "draft";
  const { guard: pageGuard, discardDialog } = useDirtyGuard(rewardDirty || faqDirty || annDirty);
  /** I 组口径（用户 2026-11-27 23:47 决定）：交易所只展示面向用户的欢迎奖励。 */
  const isExchange = current?.category === "cex" || current?.category === "dex";

  function retryLoad() {
    if (platformId) {
      setLoading(true);
      void loadAll(platformId, locale).finally(() => setLoading(false));
    } else {
      void loadInitial();
    }
  }

  if (loading) {
    return (
      <div>
        <PageHead
          title={t.title}
          intro={t.intro}
          source={t.source}
        />
        <div className="mt-6">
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
          source={t.source}
        />
        <Err text={err} />
        <div className="mt-6">
          <ErrorState text={loadErr} onRetry={retryLoad} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
        source={t.source}
      />
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}

      <Card className="mt-6 flex flex-wrap items-end gap-3 p-4">
        <div className="w-64">
          <SelectField label={t.platformLabel} value={platformId} onChange={(v) => void changePlatform(v)}
            options={platforms.map((p) => ({ value: p.id, label: `${p.name}（${p.slug}）` }))} />
        </div>
        <div className="min-w-72 flex-1">
          <Tabs<Locale> tabs={LOCALES.map((l) => ({ value: l, label: l }))} value={locale} onChange={(v) => void changeLocale(v)} />
        </div>
      </Card>

      {completeness && completeness.warnings.length > 0 ? (
        <div role="alert" className="mt-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3">
          <p className="text-sm font-semibold text-amber-200"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mr-1 inline-block shrink-0 align-[-1px]"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" /><path d="M12 9v4" /><path d="M12 17h.01" /></svg>{t.warnTitle}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-100/90">
            {completeness.warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
        </div>
      ) : completeness ? (
        <p role="status" className="mt-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mr-1 inline-block shrink-0 align-[-1px]"><path d="M20 6 9 17l-5-5" /></svg>{t.completeNote}
        </p>
      ) : null}

      {current ? (
        <>
          <Section title={t.rewardSectionTitle(current.name, locale)} desc={t.rewardSectionDesc}>
            {isExchange ? (
              <div role="alert" className="mb-4 rounded-2xl border border-sky-500/40 bg-sky-500/10 px-4 py-3">
                <p className="text-sm font-semibold text-sky-200">{t.exchangeTitle}</p>
                <p className="mt-1 text-sm text-sky-100/90">{t.exchangeDesc}</p>
              </div>
            ) : null}
            {reward ? null : (
              <EmptyState title={t.rewardEmptyTitle} desc={t.rewardEmptyDesc} />
            )}
            <form onSubmit={saveReward} className="grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-2">
              <Field label={t.titleLabel} value={rewardForm.title} onChange={setR("title")} placeholder={t.titlePlaceholder} />
              <Field label={t.ctaLabel} value={rewardForm.cta_label} onChange={setR("cta_label")} placeholder={t.ctaPlaceholder} />
              <Field label={t.badgeLabel} value={rewardForm.badge} onChange={setR("badge")} placeholder={t.badgePlaceholder} />
              <SelectField label={t.statusLabel} value={rewardForm.status} onChange={setR("status")}
                options={rewardStatusOptions} />
              <Field label={t.sourceUrlLabel} value={rewardForm.source_url} onChange={setR("source_url")} type="url" placeholder={t.sourceUrlPlaceholder}
                hint={t.sourceUrlHint} />
              <Field label={t.verifiedAtLabel} value={rewardForm.verified_at} onChange={setR("verified_at")} type="date"
                hint={t.verifiedAtHint} />
              <Field label={t.expiresAtLabel} value={rewardForm.expires_at} onChange={setR("expires_at")} type="date"
                hint={t.expiresAtHint} />
              <Field label={t.verifiedByLabel} value={rewardForm.verified_by} onChange={setR("verified_by")} placeholder={t.verifiedByPlaceholder}
                hint={t.verifiedByHint} />
              <div className="sm:col-span-2"><Area label={t.bodyLabel} value={rewardForm.body} onChange={setR("body")} rows={4} placeholder={isExchange ? t.bodyPlaceholderExchange : t.bodyPlaceholderDefault} /></div>
              <div className="sm:col-span-2"><Area label={t.termsLabel} value={rewardForm.terms} onChange={setR("terms")} rows={3} placeholder={t.termsPlaceholder} /></div>
              <div className="sm:col-span-2">
                <Area label={t.disclaimerLabel} value={rewardForm.disclaimer} onChange={setR("disclaimer")} rows={2}
                  hint={t.disclaimerHint} />
              </div>
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">{t.saveReward}</Btn>
                {reward ? <Btn kind="danger" onClick={() => void deleteReward()}>{t.deleteReward}</Btn> : null}
                {reward ? <StatusPill text={t.rewardStatusLabels[reward.status] ?? reward.status} /> : null}
              </div>
            </form>
          </Section>

          <Section title={t.faqSectionTitle(locale)} desc={t.faqSectionDesc}>
            {faqs.length > 0 ? (
              <Table headers={[t.colSort, t.colQuestion, t.colAnswer, t.colStatus, t.colActions]}
                rows={faqs.map((f) => [
                  String(f.sort_order), <span key="q" className="font-medium">{f.question}</span>,
                  <span key="a" className="block max-w-md truncate" title={f.answer}>{f.answer}</span>,
                  <StatusPill key="s" text={f.status === "published" ? t.publishedLabel : t.draftLabel} />,
                  <span key="op" className="flex gap-2">
                    <Btn kind="subtle" onClick={() => { setFaqForm({ question: f.question, answer: f.answer, sort_order: String(f.sort_order), status: f.status }); setFaqEdit(f.id); }}>{t.edit}</Btn>
                    <Btn kind="danger" onClick={() => void deleteFaq(f)}>{t.del}</Btn>
                  </span>,
                ])} />
            ) : <EmptyState title={t.faqEmptyTitle} desc={t.faqEmptyDesc} />}
            <form onSubmit={submitFaq} className="mt-4 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-2">
              <h3 className="text-base font-semibold text-white sm:col-span-2">{faqEdit ? t.faqEditTitle : t.faqAddTitle}</h3>
              <Field label={t.questionLabel} value={faqForm.question} onChange={setF("question")} required />
              <Field label={t.sortLabel} value={faqForm.sort_order} onChange={setF("sort_order")} type="number" />
              <div className="sm:col-span-2"><Area label={t.answerLabel} value={faqForm.answer} onChange={setF("answer")} rows={3} /></div>
              <SelectField label={t.statusLabel} value={faqForm.status} onChange={setF("status")}
                options={[{ value: "draft", label: t.draftLabel }, { value: "published", label: t.publishedLabel }]} />
              <div className="flex items-end gap-2">
                <Btn type="submit">{t.saveFaq}</Btn>
                {faqEdit ? <Btn kind="ghost" onClick={() => pageGuard(() => { setFaqForm(FAQ_EMPTY); setFaqEdit(null); })}>{t.cancelEdit}</Btn> : null}
              </div>
            </form>
          </Section>

          <Section title={t.annSectionTitle(locale)} desc={t.annSectionDesc}>
            <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
              {t.annNotice}
            </div>
            {anns.length > 0 ? (
              <Table headers={[t.colSort, t.titleLabel, t.annBodyLabel, t.colStatus, t.colActions]}
                rows={anns.map((a) => [
                  String(a.sort_order), <span key="t" className="font-medium">{a.title}</span>,
                  <span key="b" className="block max-w-md truncate" title={a.body}>{a.body}</span>,
                  <StatusPill key="s" text={a.status === "published" ? t.publishedLabel : t.draftLabel} />,
                  <span key="op" className="flex gap-2">
                    <Btn kind="subtle" onClick={() => { setAnnForm({ title: a.title, body: a.body, sort_order: String(a.sort_order), status: a.status }); setAnnEdit(a.id); }}>{t.edit}</Btn>
                    <Btn kind="danger" onClick={() => void deleteAnn(a)}>{t.del}</Btn>
                  </span>,
                ])} />
            ) : <EmptyState title={t.annEmptyTitle} desc={t.annEmptyDesc} />}
            <form onSubmit={submitAnn} className="mt-4 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-2">
              <h3 className="text-base font-semibold text-white sm:col-span-2">{annEdit ? t.annEditTitle : t.annAddTitle}</h3>
              <Field label={t.titleLabel} value={annForm.title} onChange={setA("title")} required />
              <Field label={t.sortLabel} value={annForm.sort_order} onChange={setA("sort_order")} type="number" />
              <div className="sm:col-span-2"><Area label={t.annBodyLabel} value={annForm.body} onChange={setA("body")} rows={3} /></div>
              <SelectField label={t.statusLabel} value={annForm.status} onChange={setA("status")}
                options={[{ value: "draft", label: t.draftLabel }, { value: "published", label: t.publishedLabel }]} />
              <div className="flex items-end gap-2">
                <Btn type="submit">{t.saveAnn}</Btn>
                {annEdit ? <Btn kind="ghost" onClick={() => pageGuard(() => { setAnnForm(ANN_EMPTY); setAnnEdit(null); })}>{t.cancelEdit}</Btn> : null}
              </div>
            </form>
          </Section>
        </>
      ) : null}
    </div>
  );
}
