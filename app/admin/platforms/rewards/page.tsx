"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Area, Btn, Err, Field, Ok, SelectField, useDirtyGuard, useErr, type PageData } from "../../client";
import { Card, EmptyState, ErrorState, PageHead, Section, SkeletonCards, StatusPill, Table, Tabs } from "../../ui";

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
/** 奖励状态文案（前台：已核实无额外角标；其余三类显示状态角标且不放强促销按钮）。 */
const REWARD_STATUS_OPTIONS = [
  { value: "draft", label: "草稿（前台不显示）" },
  { value: "published", label: "已核实" },
  { value: "pending_verification", label: "待核实（前台显示，不放强促销按钮）" },
  { value: "ended", label: "已结束（前台显示，不放强促销按钮）" },
  { value: "no_activity", label: "无公开活动（前台显示，不放强促销按钮）" },
] as const;
const REWARD_STATUS_LABEL: Record<string, string> = {
  draft: "草稿", published: "已核实", pending_verification: "待核实", ended: "已结束", no_activity: "无公开活动",
};
const FAQ_EMPTY = { question: "", answer: "", sort_order: "", status: "draft" };
const ANN_EMPTY = { title: "", body: "", sort_order: "", status: "draft" };

/**
 * 奖励与平台内容管理：按平台、按语言管理奖励卡（标题/文案/条款/按钮/徽章/
 * 免责小字）、FAQ 与平台公告；全部走 D1 + requireAdmin + 审计。
 * 前台“平台公告”区改版为“奖励信息”须等用户批设计稿——本页只做后台数据，
 * 不改任何前台页面。免责小字默认文案由 API 按语言回填，可编辑，不写死。
 */
export default function AdminRewardsPage() {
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
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    }
  }, []);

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
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [loadPlatforms, loadAll]);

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
    setOkMsg(`奖励信息已保存（${locale}，${REWARD_STATUS_LABEL[rewardForm.status] ?? rewardForm.status}；免责小字已写入数据库，可随时再改）。`);
    await loadAll(platformId, locale);
  }

  async function deleteReward() {
    if (!reward) return;
    if (!window.confirm(`确定删除 ${locale} 的奖励信息吗？该操作记审计日志。`)) return;
    await run(async () => {
      await api(`/api/admin/platform-rewards/${reward.id}`, { method: "DELETE" });
      setOkMsg("奖励信息已删除。");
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
    setOkMsg(faqEdit ? "FAQ 已更新。" : "FAQ 已新增。");
    setFaqForm(FAQ_EMPTY); setFaqEdit(null);
    await loadAll(platformId, locale);
  }

  async function deleteFaq(f: Faq) {
    if (!window.confirm(`确定删除 FAQ「${f.question.slice(0, 20)}」吗？`)) return;
    await run(async () => {
      await api(`/api/admin/platforms/${platformId}/faqs/${f.id}`, { method: "DELETE" });
      setOkMsg("FAQ 已删除。");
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
    setOkMsg(annEdit ? "公告已更新。" : "公告已新增。");
    setAnnForm(ANN_EMPTY); setAnnEdit(null);
    await loadAll(platformId, locale);
  }

  async function deleteAnn(a: Ann) {
    if (!window.confirm(`确定删除公告「${a.title.slice(0, 20)}」吗？`)) return;
    await run(async () => {
      await api(`/api/admin/platforms/${platformId}/announcements/${a.id}`, { method: "DELETE" });
      setOkMsg("公告已删除。");
      await loadAll(platformId, locale);
    });
  }

  const current = platforms.find((p) => p.id === platformId);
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
          title="奖励与平台内容"
          intro="按平台、按语言管理奖励卡、FAQ 与平台公告。奖励卡含免责小字（默认文案按语言自动填入，可编辑，存在数据库里，不写死在前端）；前台公告区改版须等用户批准设计稿，本页不改前台。"
          source="D1 · platform_rewards / platform_faqs / platform_announcements"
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
          title="奖励与平台内容"
          intro="按平台、按语言管理奖励卡、FAQ 与平台公告。奖励卡含免责小字（默认文案按语言自动填入，可编辑，存在数据库里，不写死在前端）；前台公告区改版须等用户批准设计稿，本页不改前台。"
          source="D1 · platform_rewards / platform_faqs / platform_announcements"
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
        title="奖励与平台内容"
        intro="按平台、按语言管理奖励卡、FAQ 与平台公告。奖励卡含免责小字（默认文案按语言自动填入，可编辑，存在数据库里，不写死在前端）；前台公告区改版须等用户批准设计稿，本页不改前台。"
        source="D1 · platform_rewards / platform_faqs / platform_announcements"
      />
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}

      <Card className="mt-6 flex flex-wrap items-end gap-3 p-4">
        <div className="w-64">
          <SelectField label="平台" value={platformId} onChange={(v) => void changePlatform(v)}
            options={platforms.map((p) => ({ value: p.id, label: `${p.name}（${p.slug}）` }))} />
        </div>
        <div className="min-w-72 flex-1">
          <Tabs<Locale> tabs={LOCALES.map((l) => ({ value: l, label: l }))} value={locale} onChange={(v) => void changeLocale(v)} />
        </div>
      </Card>

      {completeness && completeness.warnings.length > 0 ? (
        <div role="alert" className="mt-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3">
          <p className="text-sm font-semibold text-amber-200">⚠ 多语言未齐全——发布前请注意（缺失语言前台将回退英文并标注机器翻译，绝不显示中文）：</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-amber-100/90">
            {completeness.warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
        </div>
      ) : completeness ? (
        <p role="status" className="mt-4 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          ✓ 该平台翻译 / 奖励 / FAQ / 公告十语言已齐全（或暂无须多语言的内容）。
        </p>
      ) : null}

      {current ? (
        <>
          <Section title={`奖励卡 · ${current.name} · ${locale}`} desc="每平台每语言一张奖励卡；已核实/待核实/已结束/无公开活动四种状态都会被公开接口返回（草稿除外）。待核实/已结束/无公开活动前台不放强促销按钮。免责小字放在奖励卡片底部、领奖按钮下方，字号小于正文。">
            {isExchange ? (
              <div role="alert" className="mb-4 rounded-2xl border border-sky-500/40 bg-sky-500/10 px-4 py-3">
                <p className="text-sm font-semibold text-sky-200">交易所奖励展示口径：只展示面向用户的欢迎奖励</p>
                <p className="mt-1 text-sm text-sky-100/90">标题、正文、徽章、条款里只写新用户注册奖励、首存奖励、手续费折扣等用户向福利；返佣 / 佣金分成计划不在前台展示，请勿写入（推荐人佣金比例请勿写入；Affiliate 推广链接本身仍保留在平台链接中）。Casino 与 Fun Web 不受此限。</p>
              </div>
            ) : null}
            {reward ? null : (
              <EmptyState title="本语言暂无奖励" desc="还没有该语言的奖励信息，填写下方表单并保存即可创建。" />
            )}
            <form onSubmit={saveReward} className="grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-2">
              <Field label="标题" value={rewardForm.title} onChange={setR("title")} placeholder="如：新用户专享奖励" />
              <Field label="按钮文案" value={rewardForm.cta_label} onChange={setR("cta_label")} placeholder="如：立即领取（待核实/已结束/无公开活动请留空）" />
              <Field label="徽章" value={rewardForm.badge} onChange={setR("badge")} placeholder="如：限时 / 独家" />
              <SelectField label="状态" value={rewardForm.status} onChange={setR("status")}
                options={[...REWARD_STATUS_OPTIONS]} />
              <Field label="来源 URL" value={rewardForm.source_url} onChange={setR("source_url")} type="url" placeholder="https://…"
                hint="选填；已填须为 HTTPS 链接。仅作后台内部可追溯，前台奖励卡只显示核验日期，不显示来源链接。" />
              <Field label="核验日期" value={rewardForm.verified_at} onChange={setR("verified_at")} type="date"
                hint="非草稿状态必填；前台按页面语言显示“最后核验时间”。" />
              <Field label="到期日" value={rewardForm.expires_at} onChange={setR("expires_at")} type="date"
                hint="留空 = 不过期；到期后前台不再展示该奖励（后台仍可见、可编辑）。" />
              <Field label="核验人" value={rewardForm.verified_by} onChange={setR("verified_by")} placeholder="如：rewards-research-20261127"
                hint="非草稿状态必填；记录是谁核验了这条奖励。" />
              <div className="sm:col-span-2"><Area label="奖励文案" value={rewardForm.body} onChange={setR("body")} rows={4} placeholder={isExchange ? "用户向欢迎奖励，如：新用户注册奖励、首存奖励、手续费折扣、有效期等（不要写返佣 / 佣金分成）。" : "奖励内容，如：首存匹配、返现比例、有效期等。"} /></div>
              <div className="sm:col-span-2"><Area label="条款" value={rewardForm.terms} onChange={setR("terms")} rows={3} placeholder="领取条件、 wagering 要求、限制条款等。" /></div>
              <div className="sm:col-span-2">
                <Area label="免责小字（奖励卡片底部、领奖按钮下方，字号小于正文）" value={rewardForm.disclaimer} onChange={setR("disclaimer")} rows={2}
                  hint="留空保存时按当前语言自动填入默认文案；已填内容可随时改，存在数据库里，不写死在前端。" />
              </div>
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">保存奖励信息</Btn>
                {reward ? <Btn kind="danger" onClick={() => void deleteReward()}>删除本语言奖励</Btn> : null}
                {reward ? <StatusPill text={REWARD_STATUS_LABEL[reward.status] ?? reward.status} /> : null}
              </div>
            </form>
          </Section>

          <Section title={`FAQ · ${locale}`} desc="前台详情页 FAQ 按语言展示；无本语言已发布条目时公开接口整组回退英文并标注。">
            {faqs.length > 0 ? (
              <Table headers={["排序", "问题", "答案", "状态", "操作"]}
                rows={faqs.map((f) => [
                  String(f.sort_order), <span key="q" className="font-medium">{f.question}</span>,
                  <span key="a" className="block max-w-md truncate" title={f.answer}>{f.answer}</span>,
                  <StatusPill key="s" text={f.status === "published" ? "已发布" : "草稿"} />,
                  <span key="op" className="flex gap-2">
                    <Btn kind="subtle" onClick={() => { setFaqForm({ question: f.question, answer: f.answer, sort_order: String(f.sort_order), status: f.status }); setFaqEdit(f.id); }}>编辑</Btn>
                    <Btn kind="danger" onClick={() => void deleteFaq(f)}>删除</Btn>
                  </span>,
                ])} />
            ) : <EmptyState title="本语言暂无 FAQ" desc="还没有该语言的 FAQ 条目。" />}
            <form onSubmit={submitFaq} className="mt-4 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-2">
              <h3 className="text-base font-semibold text-white sm:col-span-2">{faqEdit ? "编辑 FAQ" : "新增 FAQ"}</h3>
              <Field label="问题" value={faqForm.question} onChange={setF("question")} required />
              <Field label="排序" value={faqForm.sort_order} onChange={setF("sort_order")} type="number" />
              <div className="sm:col-span-2"><Area label="答案" value={faqForm.answer} onChange={setF("answer")} rows={3} /></div>
              <SelectField label="状态" value={faqForm.status} onChange={setF("status")}
                options={[{ value: "draft", label: "草稿" }, { value: "published", label: "已发布" }]} />
              <div className="flex items-end gap-2">
                <Btn type="submit">保存 FAQ</Btn>
                {faqEdit ? <Btn kind="ghost" onClick={() => pageGuard(() => { setFaqForm(FAQ_EMPTY); setFaqEdit(null); })}>取消编辑</Btn> : null}
              </div>
            </form>
          </Section>

          <Section title={`平台公告 · ${locale}`} desc="按语言管理平台公告；发布时自动写发布时间。">
            <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
              注意：平台公告目前前台不渲染，仅作历史数据管理，待产品定夺是否恢复公告流。请勿以“已发布”理解为前台可见。
            </div>
            {anns.length > 0 ? (
              <Table headers={["排序", "标题", "正文", "状态", "操作"]}
                rows={anns.map((a) => [
                  String(a.sort_order), <span key="t" className="font-medium">{a.title}</span>,
                  <span key="b" className="block max-w-md truncate" title={a.body}>{a.body}</span>,
                  <StatusPill key="s" text={a.status === "published" ? "已发布" : "草稿"} />,
                  <span key="op" className="flex gap-2">
                    <Btn kind="subtle" onClick={() => { setAnnForm({ title: a.title, body: a.body, sort_order: String(a.sort_order), status: a.status }); setAnnEdit(a.id); }}>编辑</Btn>
                    <Btn kind="danger" onClick={() => void deleteAnn(a)}>删除</Btn>
                  </span>,
                ])} />
            ) : <EmptyState title="本语言暂无公告" desc="还没有该语言的平台公告。" />}
            <form onSubmit={submitAnn} className="mt-4 grid gap-4 rounded-2xl border border-white/10 bg-[#0d1428] p-5 sm:grid-cols-2">
              <h3 className="text-base font-semibold text-white sm:col-span-2">{annEdit ? "编辑公告" : "新增公告"}</h3>
              <Field label="标题" value={annForm.title} onChange={setA("title")} required />
              <Field label="排序" value={annForm.sort_order} onChange={setA("sort_order")} type="number" />
              <div className="sm:col-span-2"><Area label="正文" value={annForm.body} onChange={setA("body")} rows={3} /></div>
              <SelectField label="状态" value={annForm.status} onChange={setA("status")}
                options={[{ value: "draft", label: "草稿" }, { value: "published", label: "已发布" }]} />
              <div className="flex items-end gap-2">
                <Btn type="submit">保存公告</Btn>
                {annEdit ? <Btn kind="ghost" onClick={() => pageGuard(() => { setAnnForm(ANN_EMPTY); setAnnEdit(null); })}>取消编辑</Btn> : null}
              </div>
            </form>
          </Section>
        </>
      ) : null}
    </div>
  );
}
