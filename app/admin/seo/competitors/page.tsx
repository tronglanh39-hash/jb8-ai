"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, Pager, SelectField, useErr, type PageData } from "../../client";
import { EmptyState, PageHead, Section, StatusPill, Table } from "../../ui";

interface Competitor {
  id: string;
  domain: string;
  first_seen_at: string;
  appearances: number;
  avg_position: number | null;
  label: string;
  notes: string;
  is_active: number;
  article_count: number;
  created_at: string;
}
interface RecentArticle {
  id: string;
  url: string;
  title: string;
  word_count: number | null;
  first_seen_keyword: string;
  fetched_at: string | null;
}
type Detail = Competitor & { recent_articles: RecentArticle[] };

const LABELS = [
  { value: "", label: "全部标注" },
  { value: "competitor", label: "直接竞品" },
  { value: "official", label: "官方" },
  { value: "content_farm", label: "内容农场" },
  { value: "excluded", label: "已排除" },
];
const LABEL_TEXT: Record<string, string> = {
  competitor: "直接竞品",
  official: "官方",
  content_farm: "内容农场",
  excluded: "已排除",
};

/** 竞品域名库：域名列表 + 标注 / 排除 + 详情。 */
export default function AdminSeoCompetitorsPage() {
  const [rows, setRows] = useState<PageData<Competitor> | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [label, setLabel] = useState("");
  const [active, setActive] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ domain: "", label: "competitor", notes: "" });
  const [edit, setEdit] = useState({ label: "competitor", notes: "", is_active: true });
  const [okMsg, setOkMsg] = useState("");
  const { err, setErr, run } = useErr();

  const load = useCallback(async () => {
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (label) sp.set("label", label);
    if (active) sp.set("is_active", active);
    if (q.trim()) sp.set("q", q.trim());
    setRows(await api<PageData<Competitor>>(`/api/admin/seo/competitors?${sp}`));
  }, [page, label, active, q]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  async function openDetail(c: Competitor) {
    const d = await run(() => api<Detail>(`/api/admin/seo/competitors/${c.id}`));
    if (!d) return;
    setDetail(d);
    setEdit({ label: d.label, notes: d.notes, is_active: d.is_active === 1 });
  }

  async function addDomain() {
    setErr("");
    setOkMsg("");
    if (!form.domain.trim()) {
      setErr("域名为必填。");
      return;
    }
    const done = await run(() =>
      api("/api/admin/seo/competitors", {
        method: "POST",
        body: JSON.stringify({ domain: form.domain.trim(), label: form.label, notes: form.notes.trim() }),
      }),
    );
    if (!done) return;
    setOkMsg(`域名「${form.domain.trim()}」已添加。`);
    setForm({ domain: "", label: "competitor", notes: "" });
    await load();
  }

  async function saveEdit() {
    if (!detail) return;
    setErr("");
    setOkMsg("");
    if (edit.label === "excluded" && !edit.notes.trim()) {
      setErr("标注为排除时须填写理由。");
      return;
    }
    const done = await run(() =>
      api(`/api/admin/seo/competitors/${detail.id}`, {
        method: "PATCH",
        body: JSON.stringify({ label: edit.label, notes: edit.notes.trim(), is_active: edit.is_active }),
      }),
    );
    if (!done) return;
    setOkMsg(`域名「${detail.domain}」标注已更新（已记审计）。`);
    await load();
    await openDetail(detail);
  }

  return (
    <div>
      <PageHead
        title="竞品域名库"
        intro="从快照 TOP50 自动提取的竞品域名 + 手动添加；标注后排除的域名不再进入分析与机会计算。"
        source="快照明细（seo_snapshot_items）与域名库（seo_competitor_domains）"
      />
      <Err text={err} />
      <Ok text={okMsg} />

      <Section title="手动添加域名" desc="裸域名格式，如 example.com；重复域名返回 409。">
        <div className="flex flex-wrap items-end gap-3 p-4">
          <div className="w-64">
            <Field label="域名" value={form.domain} onChange={(v) => setForm({ ...form, domain: v })} placeholder="example.com" required />
          </div>
          <div className="w-40">
            <SelectField label="标注" value={form.label} onChange={(v) => setForm({ ...form, label: v })} options={LABELS.slice(1)} />
          </div>
          <div className="min-w-64 flex-1">
            <Field label="备注" value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} placeholder="来源 / 备注…" />
          </div>
          <Btn onClick={addDomain}>添加域名</Btn>
        </div>
      </Section>

      <Section title="域名列表" desc="出现次数为快照中出现的总次数；平均排名为空时显示“—”。">
        <div className="flex flex-wrap gap-3 border-b border-line bg-surface-2 p-4">
          <div className="w-40">
            <SelectField label="标注" value={label} onChange={(v) => { setLabel(v); setPage(1); }} options={LABELS} />
          </div>
          <div className="w-40">
            <SelectField
              label="状态"
              value={active}
              onChange={(v) => { setActive(v); setPage(1); }}
              options={[
                { value: "", label: "全部状态" },
                { value: "1", label: "启用中" },
                { value: "0", label: "已停用" },
              ]}
            />
          </div>
          <div className="w-64">
            <Field label="搜索域名" value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="按域名搜索…" />
          </div>
        </div>
        <Table
          headers={["域名", "标注", "出现次数", "平均排名", "文章数", "首次出现", "状态", "操作"]}
          rows={(rows?.items ?? []).map((c) => [
            <span key="d" className="font-medium text-text">{c.domain}</span>,
            <StatusPill key="l" text={LABEL_TEXT[c.label] ?? c.label} tone={c.label === "excluded" ? "red" : c.label === "official" ? "ice" : "violet"} />,
            String(c.appearances),
            c.avg_position === null ? "—" : String(c.avg_position),
            String(c.article_count),
            c.first_seen_at.slice(0, 10),
            c.is_active === 1 ? "启用" : "停用",
            <Btn key="b" kind="ghost" onClick={() => openDetail(c)}>详情</Btn>,
          ])}
          empty={<EmptyState title="暂无竞品域名" desc="快照触发后 TOP50 中的非 JB8 域名会自动入库；也可手动添加。" />}
        />
        {rows ? <div className="p-4"><Pager page={rows.page} pages={rows.pages} total={rows.total} onPage={setPage} /></div> : null}
      </Section>

      {detail ? (
        <Section
          title={`域名详情：${detail.domain}`}
          desc={`首次出现 ${detail.first_seen_at.slice(0, 10)} · 出现 ${detail.appearances} 次 · 文章 ${detail.article_count} 篇`}
          actions={<Btn kind="ghost" onClick={() => setDetail(null)}>关闭详情</Btn>}
        >
          <div className="flex flex-wrap items-end gap-3 border-b border-line bg-surface-2 p-4">
            <div className="w-40">
              <SelectField label="标注" value={edit.label} onChange={(v) => setEdit({ ...edit, label: v })} options={LABELS.slice(1)} />
            </div>
            <div className="min-w-64 flex-1">
              <Field label="备注 / 排除理由" value={edit.notes} onChange={(v) => setEdit({ ...edit, notes: v })} placeholder={edit.label === "excluded" ? "排除理由（必填）" : "备注…"} />
            </div>
            <div className="w-40">
              <SelectField label="状态" value={edit.is_active ? "1" : "0"} onChange={(v) => setEdit({ ...edit, is_active: v === "1" })} options={[{ value: "1", label: "启用" }, { value: "0", label: "停用" }]} />
            </div>
            <Btn onClick={saveEdit}>保存标注</Btn>
          </div>
          <Table
            headers={["文章标题", "URL", "字数", "首次关键词", "抓取时间"]}
            rows={detail.recent_articles.map((a) => [
              <span key="t" className="font-medium text-text">{a.title || "—"}</span>,
              <a key="u" className="text-brand break-all" href={a.url} target="_blank" rel="noreferrer">{a.url}</a>,
              a.word_count === null ? "—" : String(a.word_count),
              a.first_seen_keyword || "—",
              a.fetched_at ?? "—",
            ])}
            empty={<EmptyState title="该域名暂无入库文章" desc="文章库为空时只显示域名画像。" />}
          />
        </Section>
      ) : null}
    </div>
  );
}
