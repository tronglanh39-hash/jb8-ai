"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Ok, Field, Pager, SelectField, useErr, type PageData } from "../../client";
import { EmptyState, PageHead, Section, StatusPill, Table } from "../../ui";

interface Opportunity {
  id: string; keyword_target_id: string | null; gap_type: string; title: string;
  outline_json: string; score: number; status: string; topic_id: string | null;
  created_from: string; created_at: string; updated_at: string;
}
interface Outline { title?: string; sections?: Array<{ h2: string; points?: string[] }>; sources?: string[] }

const GAP_LABEL: Record<string, string> = {
  unanswered_question: "未回答问题",
  missing_data: "缺少的数据",
  missing_regional_guide: "缺少的地区指南",
  incomplete_review: "不完整的品牌测评",
};
const STATUS_LABEL: Record<string, string> = { new: "待处理", adopted: "已采纳", dropped: "已丢弃" };

function parseOutline(json: string): Outline {
  try {
    const v: unknown = JSON.parse(json);
    return v !== null && typeof v === "object" ? (v as Outline) : { sections: [], sources: [] };
  } catch {
    return { sections: [], sources: [] };
  }
}

/** 内容机会推荐：缺口列表 + 详情（缺口证据 + 大纲预览）+ 采纳/丢弃。 */
export default function AdminSeoOpportunitiesPage() {
  const [list, setList] = useState<PageData<Opportunity> | null>(null);
  const [gapType, setGapType] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dropReason, setDropReason] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const { err, setErr, run } = useErr();

  const load = useCallback(async () => {
    const sp = new URLSearchParams({ page: String(page), limit: "20" });
    if (gapType) sp.set("gap_type", gapType);
    if (status) sp.set("status", status);
    setList(await api<PageData<Opportunity>>(`/api/admin/seo/opportunities?${sp}`));
  }, [page, gapType, status]);

  useEffect(() => { void run(load); }, [load, run]);

  const selected = list?.items.find((o) => o.id === selectedId) ?? null;
  const outline = selected ? parseOutline(selected.outline_json) : null;

  async function adopt(o: Opportunity) {
    if (!window.confirm(`确定采纳机会「${o.title}」吗？将生成选题库行（status='idea'），进入原有选题流程。`)) return;
    const done = await run(async () => api<{ topic_id: string }>(`/api/admin/seo/opportunities/${o.id}/adopt`, { method: "POST", body: JSON.stringify({}) }));
    if (!done) return;
    setOkMsg(`已采纳「${o.title}」，选题 ID：${done.topic_id}（已记审计）。`);
    setSelectedId(null);
    await load();
  }

  async function drop(o: Opportunity) {
    if (!dropReason.trim()) { setErr("丢弃须填写理由。"); return; }
    if (!window.confirm(`确定丢弃机会「${o.title}」吗？理由：${dropReason.trim()}`)) return;
    const done = await run(async () => api(`/api/admin/seo/opportunities/${o.id}/drop`, { method: "POST", body: JSON.stringify({ reason: dropReason.trim() }) }));
    if (!done) return;
    setOkMsg(`已丢弃「${o.title}」（已记审计）。`);
    setDropReason("");
    setSelectedId(null);
    await load();
  }

  return (
    <div>
      <PageHead title="内容机会推荐" intro="把竞品缺口变成可执行的选题与大纲。先行版两类缺口：未回答问题、不完整的品牌测评；采纳后进选题库，丢弃须填理由。" />
      <Err text={err} />
      <Ok text={okMsg} />
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-44">
          <SelectField label="缺口类型" value={gapType} onChange={(v) => { setGapType(v); setPage(1); }}
            options={[{ value: "", label: "全部" }, ...Object.entries(GAP_LABEL).map(([value, label]) => ({ value, label }))]} />
        </div>
        <div className="w-40">
          <SelectField label="状态" value={status} onChange={(v) => { setStatus(v); setPage(1); }}
            options={[{ value: "", label: "全部" }, ...Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))]} />
        </div>
      </div>

      <Section title={`机会列表（共 ${list?.total ?? 0} 条，按评分排序）`} desc="每行显示缺口类型、建议选题标题、机会评分与来源。">
        {!list ? (
          <p className="text-sm text-text-faint">加载中…</p>
        ) : list.items.length === 0 ? (
          <EmptyState title="暂无机会" desc="尚未跑出缺口分析结果；先跑快照与竞品入库，再跑缺口分析。" />
        ) : (
          <Table
            headers={["缺口类型", "建议选题", "评分", "状态", "来源", "操作"]}
            rows={list.items.map((o) => [
              GAP_LABEL[o.gap_type] ?? o.gap_type,
              <span key="t" className="font-medium text-text">{o.title}</span>,
              String(o.score),
              <StatusPill key="s" text={STATUS_LABEL[o.status] ?? o.status} />,
              <span key="c" className="text-xs text-text-faint">{o.created_from || "—"}</span>,
              <Btn key="d" kind="subtle" onClick={() => setSelectedId(selectedId === o.id ? null : o.id)}>
                {selectedId === o.id ? "收起" : "详情"}
              </Btn>,
            ])}
          />
        )}
      </Section>
      {list ? <Pager page={list.page} pages={list.pages} total={list.total} onPage={setPage} /> : null}

      {selected && outline ? (
        <Section title="机会详情" desc={`缺口证据与大纲预览（${GAP_LABEL[selected.gap_type] ?? selected.gap_type}，评分 ${selected.score}）。`}>
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-semibold text-text">{selected.title}</h3>
              <p className="mt-1 text-xs text-text-faint">来源：{selected.created_from || "—"} · 状态：{STATUS_LABEL[selected.status] ?? selected.status}{selected.topic_id ? ` · 选题：${selected.topic_id}` : ""}</p>
            </div>
            <div>
              <h4 className="mb-2 text-sm font-medium text-text">原创大纲（H2 结构）</h4>
              {(outline.sections ?? []).length === 0 ? (
                <p className="text-sm text-text-faint">—</p>
              ) : (
                <div className="space-y-3">
                  {outline.sections!.map((s, i) => (
                    <div key={i} className="rounded-xl border border-line bg-surface p-3">
                      <p className="text-sm font-medium text-text">{s.h2}</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-text-dim">
                        {(s.points ?? []).map((p, j) => (<li key={j}>{p}</li>))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <h4 className="mb-1 text-sm font-medium text-text">来源清单</h4>
              <p className="text-sm text-text-dim">{(outline.sources ?? []).length > 0 ? outline.sources!.join("、") : "—"}</p>
            </div>
            {selected.status === "new" ? (
              <div className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-3">
                <Btn onClick={() => void adopt(selected)}>采纳（生成选题）</Btn>
                <div className="min-w-64 flex-1">
                  <Field label="丢弃理由（必填）" value={dropReason} onChange={setDropReason} placeholder="如：与现有选题重复 / 缺口已不存在" />
                </div>
                <Btn kind="danger" onClick={() => void drop(selected)}>丢弃</Btn>
              </div>
            ) : null}
          </div>
        </Section>
      ) : null}
    </div>
  );
}
