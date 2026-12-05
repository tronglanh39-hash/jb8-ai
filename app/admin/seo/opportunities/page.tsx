"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, Btn, Err, Ok, Field, Pager, SelectField, useDirtyGuard, useErr, type PageData } from "../../client";
import { EmptyState, PageHead, Section, StatusPill, Table } from "../../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface Opportunity {
  id: string; keyword_target_id: string | null; gap_type: string; title: string;
  outline_json: string; score: number; status: string; topic_id: string | null;
  created_from: string; created_at: string; updated_at: string;
}
interface Outline { title?: string; sections?: Array<{ h2: string; points?: string[] }>; sources?: string[] }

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
  const t = getAdminDict(resolveAdminLocale()).seo;
  const [list, setList] = useState<PageData<Opportunity> | null>(null);
  const [gapType, setGapType] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dropReason, setDropReason] = useState("");
  const dropDirty = useMemo(() => dropReason.trim() !== "", [dropReason]);
  const { guard: dropGuard, discardDialog: dropDiscardDialog } = useDirtyGuard(dropDirty);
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
    if (!window.confirm(t.opportunities.confirmAdopt(o.title))) return;
    const done = await run(async () => api<{ topic_id: string }>(`/api/admin/seo/opportunities/${o.id}/adopt`, { method: "POST", body: JSON.stringify({}) }));
    if (!done) return;
    setOkMsg(t.opportunities.adopted(o.title, done.topic_id));
    setDropReason("");
    setSelectedId(null);
    await load();
  }

  async function drop(o: Opportunity) {
    if (!dropReason.trim()) { setErr(t.opportunities.dropReasonRequired); return; }
    if (!window.confirm(t.opportunities.confirmDrop(o.title, dropReason.trim()))) return;
    const done = await run(async () => api(`/api/admin/seo/opportunities/${o.id}/drop`, { method: "POST", body: JSON.stringify({ reason: dropReason.trim() }) }));
    if (!done) return;
    setOkMsg(t.opportunities.dropped(o.title));
    setDropReason("");
    setSelectedId(null);
    await load();
  }

  return (
    <div>
      <PageHead title={t.opportunities.title} intro={t.opportunities.intro} />
      <Err text={err} />
      <Ok text={okMsg} />
      {dropDiscardDialog}
      <div className="mt-6 flex flex-wrap items-end gap-3">
        <div className="w-44">
          <SelectField label={t.opportunities.gapFilter} value={gapType} onChange={(v) => { setGapType(v); setPage(1); }}
            options={[{ value: "", label: t.opportunities.all }, ...Object.entries(t.opportunities.gapLabels).map(([value, label]) => ({ value, label }))]} />
        </div>
        <div className="w-40">
          <SelectField label={t.opportunities.statusFilter} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
            options={[{ value: "", label: t.opportunities.all }, ...Object.entries(t.opportunities.statusLabels).map(([value, label]) => ({ value, label }))]} />
        </div>
      </div>

      <Section title={t.opportunities.listTitle(list?.total ?? 0)} desc={t.opportunities.listDesc}>
        {!list ? (
          <p className="text-sm text-text-faint">{t.opportunities.loading}</p>
        ) : list.items.length === 0 ? (
          <EmptyState title={t.opportunities.emptyTitle} desc={t.opportunities.emptyDesc} />
        ) : (
          <Table
            headers={[t.opportunities.colGap, t.opportunities.colTitle, t.opportunities.colScore, t.opportunities.colStatus, t.opportunities.colSource, t.opportunities.colActions]}
            rows={list.items.map((o) => [
              t.opportunities.gapLabels[o.gap_type] ?? o.gap_type,
              <span key="t" className="font-medium text-text">{o.title}</span>,
              String(o.score),
              <StatusPill key="s" text={t.opportunities.statusLabels[o.status] ?? o.status} />,
              <span key="c" className="text-xs text-text-faint">{o.created_from || "—"}</span>,
              <Btn key="d" kind="subtle" onClick={() => dropGuard(() => { setSelectedId(selectedId === o.id ? null : o.id); setDropReason(""); })}>
                {selectedId === o.id ? t.opportunities.collapse : t.opportunities.detailBtn}
              </Btn>,
            ])}
          />
        )}
      </Section>
      {list ? <Pager page={list.page} pages={list.pages} total={list.total} onPage={setPage} /> : null}

      {selected && outline ? (
        <Section title={t.opportunities.detailTitle} desc={t.opportunities.detailDesc(t.opportunities.gapLabels[selected.gap_type] ?? selected.gap_type, selected.score)}>
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-semibold text-text">{selected.title}</h3>
              <p className="mt-1 text-xs text-text-faint">{t.opportunities.detailMeta(selected.created_from || "—", t.opportunities.statusLabels[selected.status] ?? selected.status, selected.topic_id ?? "")}</p>
            </div>
            <div>
              <h4 className="mb-2 text-sm font-medium text-text">{t.opportunities.outlineTitle}</h4>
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
              <h4 className="mb-1 text-sm font-medium text-text">{t.opportunities.sourcesTitle}</h4>
              <p className="text-sm text-text-dim">{(outline.sources ?? []).length > 0 ? outline.sources!.join("、") : "—"}</p>
            </div>
            {selected.status === "new" ? (
              <div className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-3">
                <Btn onClick={() => void adopt(selected)}>{t.opportunities.adoptBtn}</Btn>
                <div className="min-w-64 flex-1">
                  <Field label={t.opportunities.dropReasonLabel} value={dropReason} onChange={setDropReason} placeholder={t.opportunities.dropReasonPlaceholder} />
                </div>
                <Btn kind="danger" onClick={() => void drop(selected)}>{t.opportunities.dropBtn}</Btn>
              </div>
            ) : null}
          </div>
        </Section>
      ) : null}
    </div>
  );
}
