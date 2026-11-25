"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Err, Pager, SelectField, useErr, type PageData } from "../client";
import { PageHead, Section, StatusPill, Table } from "../ui";

interface Job {
  id: string; entity: string; entity_id: string; field: string; source_locale: string;
  target_locale: string; source_text: string; translated_text: string; status: string;
  provider: string; error: string; created_at: string;
}
interface Glossary { term: string; protected: number; note: string }

const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr"];

/** 语言 SEO：9 种语言翻译任务 + 术语表（只读查看；翻译执行由翻译子代理/任务负责）。 */
export default function AdminSeoPage() {
  const [jobs, setJobs] = useState<(PageData<Job> & { glossary: Glossary[] }) | null>(null);
  const [status, setStatus] = useState("");
  const [target, setTarget] = useState("");
  const [page, setPage] = useState(1);
  const { err, run } = useErr();

  const load = useCallback(async () => {
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (status) sp.set("status", status);
    if (target) sp.set("target_locale", target);
    setJobs(await api<PageData<Job> & { glossary: Glossary[] }>(`/api/admin/translations?${sp}`));
  }, [page, status, target]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  return (
    <div>
      <PageHead title="语言 SEO" intro="9 种语言（zh-CN / zh-TW / en / ko / ja / ar / th / es / fr，阿拉伯语需完整 RTL 支持）的翻译任务与术语表。多语言覆盖导航、按钮、平台详情、广告文案、趣站、资讯、SEO 元数据；支持语言兜底和人工校对。" />
      <Err text={err} />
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
      <Section title={`翻译任务（共 ${jobs?.total ?? 0} 条）`}>
        {jobs && jobs.items.length > 0 ? (
          <Table
            headers={["对象", "字段", "源语言 → 目标语言", "源文", "译文", "状态", "时间"]}
            rows={jobs.items.map((j) => [
              `${j.entity} / ${j.entity_id}`, j.field, `${j.source_locale} → ${j.target_locale}`,
              j.source_text.slice(0, 40), j.translated_text ? j.translated_text.slice(0, 40) : "—",
              <StatusPill key="s" text={j.status} />, j.created_at.slice(0, 19).replace("T", " "),
            ])}
          />
        ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无翻译任务。</p>}
      </Section>
      {jobs ? <Pager page={jobs.page} pages={jobs.pages} total={jobs.total} onPage={setPage} /> : null}
      <Section title={`术语表（受保护术语，翻译时不得改动，共 ${jobs?.glossary.length ?? 0} 条）`}>
        {jobs && jobs.glossary.length > 0 ? (
          <Table
            headers={["术语", "受保护", "说明"]}
            rows={jobs.glossary.map((g) => [g.term, <StatusPill key="p" text={g.protected === 1 ? "是" : "否"} />, g.note || "—"])}
          />
        ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无术语。</p>}
      </Section>
    </div>
  );
}
