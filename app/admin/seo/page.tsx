"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Check, Err, Field, Ok, Pager, SelectField, useDirtyGuard, useErr, type PageData } from "../client";
import { Card, PageHead, Section, StatusPill, Table } from "../ui";
import { DonutChart, HBarList } from "../charts";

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
const JOB_STATUS_LABEL: Record<string, string> = { pending: "待处理", done: "已完成", failed: "失败", reviewed: "已校对" };

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"];

/** 语言 SEO：9 种语言翻译任务 + 术语表（只读查看；翻译执行由翻译子代理/任务负责）。 */
export default function AdminSeoPage() {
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
    if (!glossaryForm.term.trim()) { setErr("术语为必填。"); return; }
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
    setOkMsg(glossaryEdit ? `术语「${glossaryEdit}」已更新（已记审计）。` : `术语「${glossaryForm.term.trim()}」已新增（已记审计）。`);
    setGlossaryForm({ term: "", note: "", protected: true });
    setGlossaryEdit(null);
    await load();
  }

  async function deleteGlossary(term: string) {
    if (!window.confirm(`确定删除术语「${term}」吗？删除后翻译时不再保护该词（改动记审计）。`)) return;
    const done = await run(() => api(`/api/admin/glossary/${encodeURIComponent(term)}`, { method: "DELETE" }));
    if (!done) return;
    setOkMsg(`术语「${term}」已删除（已记审计）。`);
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
        setErr(typeof body.error === "string" ? body.error : (body.error?.message ?? `重试失败（HTTP ${res.status}）`));
      } else {
        setOkMsg(`翻译任务已重试成功（状态：${body.job?.status ?? "done"}）。`);
        await load();
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "重试请求失败");
    } finally {
      setRetrying("");
    }
  }

  return (
    <div>
      <PageHead title="SEO 管理" intro="9 种语言（zh-CN / zh-TW / en / ko / ja / ar / th / es / fr，阿拉伯语需完整 RTL 支持）的翻译任务与术语表。多语言覆盖导航、按钮、平台详情、广告文案、趣站、资讯、SEO 元数据；支持语言兜底和人工校对。" />
      <Err text={err} />
      <Ok text={okMsg} />
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-40">
          <SelectField label="任务状态" value={status} onChange={(v) => { setStatus(v); setPage(1); }}
            options={[{ value: "", label: "全部" }, { value: "pending", label: "待处理" }, { value: "done", label: "已完成" }, { value: "failed", label: "失败" }, { value: "reviewed", label: "已校对" }]} />
        </div>
        <div className="w-40">
          <SelectField label="目标语言" value={target} onChange={(v) => { setTarget(v); setPage(1); }}
            options={[{ value: "", label: "全部" }, ...LOCALES.map((l) => ({ value: l, label: l }))]} />
        </div>
      </div>
      {jobs?.stats ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <h3 className="font-semibold text-white">翻译任务状态分布</h3>
            <p className="mt-0.5 text-xs text-zinc-500">来源：translation_jobs · 全量任务按状态分组</p>
            <div className="mt-4">
              <DonutChart
                data={jobs.stats.byStatus.map((s) => ({ label: JOB_STATUS_LABEL[s.status] ?? s.status, value: s.n }))}
                size={160}
                thickness={24}
                centerLabel="任务"
              />
            </div>
          </Card>
          <Card className="p-5">
            <h3 className="font-semibold text-white">各语言任务量</h3>
            <p className="mt-0.5 text-xs text-zinc-500">来源：translation_jobs · 全量任务按目标语言分组</p>
            <div className="mt-4">
              <HBarList rows={jobs.stats.byLocale.map((l) => ({ label: l.target_locale, value: l.n }))} />
            </div>
          </Card>
        </div>
      ) : null}
      <Section title={`翻译任务（共 ${jobs?.total ?? 0} 条）`} desc="失败任务可点“重试”重新调翻译服务；已人工校对（reviewed）的译文绝不被自动翻译覆盖。">
        {jobs && jobs.items.length > 0 ? (
          <Table
            headers={["对象", "字段", "源语言 → 目标语言", "源文", "译文", "状态", "时间", "操作"]}
            rows={jobs.items.map((j) => [
              `${j.entity} / ${j.entity_id}`, j.field, `${j.source_locale} → ${j.target_locale}`,
              j.source_text.slice(0, 40), j.translated_text ? j.translated_text.slice(0, 40) : "—",
              <StatusPill key="s" text={j.status} />, j.created_at.slice(0, 19).replace("T", " "),
              j.status === "failed" ? (
                <Btn key="r" kind="subtle" disabled={retrying === j.id} onClick={() => void retryJob(j)}>
                  {retrying === j.id ? "重试中…" : "重试"}
                </Btn>
              ) : j.error ? (
                <span key="e" className="block max-w-48 truncate text-xs text-red-300" title={j.error}>{j.error}</span>
              ) : (
                <span key="n" className="text-xs text-zinc-500">—</span>
              ),
            ])}
          />
        ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无翻译任务。</p>}
      </Section>
      {jobs ? <Pager page={jobs.page} pages={jobs.pages} total={jobs.total} onPage={setPage} /> : null}
      <Section title={`术语表（受保护术语，翻译时不得改动，共 ${jobs?.glossary.length ?? 0} 条）`} desc="可增删改，改动记审计。术语本身是主键，不可改名（改名请删旧建新）；取消“受保护”后翻译时该词不再强制保留原文。">
        <form onSubmit={submitGlossary} className="mb-4 grid gap-3 rounded-2xl border border-white/10 bg-[#0d1428] p-4 sm:grid-cols-[1fr_1fr_auto_auto]">
          <Field label={glossaryEdit ? `编辑术语：${glossaryEdit}（术语名不可改）` : "新术语"} value={glossaryEdit ?? glossaryForm.term} onChange={(v) => setGlossaryForm({ ...glossaryForm, term: v })} placeholder="如 BTC" required />
          <Field label="说明" value={glossaryForm.note} onChange={(v) => setGlossaryForm({ ...glossaryForm, note: v })} placeholder="如：专有名词，翻译时不得改动" />
          <div className="flex items-end pb-2">
            <Check label="受保护" checked={glossaryForm.protected} onChange={(v) => setGlossaryForm({ ...glossaryForm, protected: v })} />
          </div>
          <div className="flex items-end gap-2 pb-1">
            <Btn type="submit">{glossaryEdit ? "保存修改" : "新增术语"}</Btn>
            {glossaryEdit ? <Btn kind="ghost" onClick={() => { setGlossaryEdit(null); setGlossaryForm({ term: "", note: "", protected: true }); }}>取消</Btn> : null}
          </div>
        </form>
        {jobs && jobs.glossary.length > 0 ? (
          <Table
            headers={["术语", "受保护", "说明", "操作"]}
            rows={jobs.glossary.map((g) => [g.term, <StatusPill key="p" text={g.protected === 1 ? "是" : "否"} />, g.note || "—",
              <span key="op" className="flex gap-2">
                <Btn kind="subtle" onClick={() => { setGlossaryEdit(g.term); setGlossaryForm({ term: g.term, note: g.note || "", protected: g.protected === 1 }); }}>编辑</Btn>
                <Btn kind="danger" onClick={() => void deleteGlossary(g.term)}>删除</Btn>
              </span>])}
          />
        ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无术语。</p>}
      </Section>
      <Section title="SEO 情报七模块" desc="竞品情报（免费部分）七个独立模块入口。">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { href: "/admin/seo/engines", title: "搜索引擎监控", desc: "七家引擎数据源状态、成本与健康度" },
            { href: "/admin/seo/keywords", title: "关键词库", desc: "关键词与语言 × 引擎目标矩阵" },
            { href: "/admin/seo/competitors", title: "竞品域名库", desc: "竞品域名画像与标注" },
            { href: "/admin/seo/competitor-articles", title: "竞品文章分析", desc: "竞品文章结构与覆盖对比" },
            { href: "/admin/seo/originality", title: "原创检测", desc: "发布前原创关与人工复核" },
            { href: "/admin/seo/opportunities", title: "内容机会推荐", desc: "竞品缺口选题与大纲" },
            { href: "/admin/seo/rankings", title: "排名报表", desc: "排名总表、位移与成本报表" },
          ].map((c) => (
            <a key={c.href} href={c.href} className="rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-line-strong">
              <span className="block text-base font-semibold text-text">{c.title}</span>
              <span className="mt-1 block text-sm text-text-dim">{c.desc}</span>
              <span className="mt-2 block text-sm text-brand">进入 →</span>
            </a>
          ))}
        </div>
      </Section>
      <Section title="十语言与 SEO（hreflang / sitemap）" desc="语言体现在路径里（/zh-CN、/en 等），分享链接带语言路径；搜索引擎按 hreflang 抓取各语言版本；阿拉伯语完整 RTL。">
        <div className="flex flex-wrap gap-2 bg-[#111a30] p-4">
          {LOCALES.map((l) => (
            <a key={l} href={`/${l}`} target="_blank" rel="noreferrer" className="rounded-lg border border-white/10 bg-[#0d1428] px-3 py-1.5 text-sm text-[#7cc4ff] hover:border-[#7C5CFF]/50">
              /{l} ↗
            </a>
          ))}
          <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="rounded-lg border border-white/10 bg-[#0d1428] px-3 py-1.5 text-sm text-[#7cc4ff] hover:border-[#7C5CFF]/50">/sitemap.xml ↗</a>
          <a href="/robots.txt" target="_blank" rel="noreferrer" className="rounded-lg border border-white/10 bg-[#0d1428] px-3 py-1.5 text-sm text-[#7cc4ff] hover:border-[#7C5CFF]/50">/robots.txt ↗</a>
        </div>
        <p className="bg-[#111a30] px-4 pb-4 text-sm text-zinc-400">
          翻译状态：有人工翻译的显示人工翻译，没有的走自动翻译 + 回退（平台内容只回退英文并标注“机器翻译”，绝不悄悄回退中文；回退规则见 lib/rewards.ts 与 lib/completeness.ts）。逐语言编辑与回退在「内容编辑 → 全站文案」中按语言逐条改；元信息（标题/描述）随各语言文案发布同步。
        </p>
      </Section>
    </div>
  );
}
