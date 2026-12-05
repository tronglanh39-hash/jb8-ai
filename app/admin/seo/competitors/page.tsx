"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, Btn, Err, Field, Ok, Pager, SelectField, useDirtyGuard, useErr, type PageData } from "../../client";
import { EmptyState, PageHead, Section, StatusPill, Table } from "../../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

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

/** 竞品域名库：域名列表 + 标注 / 排除 + 详情。 */
export default function AdminSeoCompetitorsPage() {
  const t = getAdminDict(resolveAdminLocale()).seo;
  const [rows, setRows] = useState<PageData<Competitor> | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [label, setLabel] = useState("");
  const [active, setActive] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ domain: "", label: "competitor", notes: "" });
  const formDirty = useMemo(() => form.domain !== "" || form.label !== "competitor" || form.notes !== "", [form]);
  const { discardDialog: formDiscardDialog } = useDirtyGuard(formDirty);
  const [edit, setEdit] = useState({ label: "competitor", notes: "", is_active: true });
  const editDirty = useMemo(
    () =>
      detail !== null &&
      (edit.label !== detail.label || edit.notes !== detail.notes || edit.is_active !== (detail.is_active === 1)),
    [edit, detail],
  );
  const { guard: editGuard, discardDialog: editDiscardDialog } = useDirtyGuard(editDirty);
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
      setErr(t.competitors.domainRequired);
      return;
    }
    const done = await run(() =>
      api("/api/admin/seo/competitors", {
        method: "POST",
        body: JSON.stringify({ domain: form.domain.trim(), label: form.label, notes: form.notes.trim() }),
      }),
    );
    if (!done) return;
    setOkMsg(t.competitors.domainAdded(form.domain.trim()));
    setForm({ domain: "", label: "competitor", notes: "" });
    await load();
  }

  async function saveEdit() {
    if (!detail) return;
    setErr("");
    setOkMsg("");
    if (edit.label === "excluded" && !edit.notes.trim()) {
      setErr(t.competitors.excludeReasonRequired);
      return;
    }
    const done = await run(() =>
      api(`/api/admin/seo/competitors/${detail.id}`, {
        method: "PATCH",
        body: JSON.stringify({ label: edit.label, notes: edit.notes.trim(), is_active: edit.is_active }),
      }),
    );
    if (!done) return;
    setOkMsg(t.competitors.labelUpdated(detail.domain));
    await load();
    await openDetail(detail);
  }

  return (
    <div>
      <PageHead
        title={t.competitors.title}
        intro={t.competitors.intro}
        source={t.competitors.source}
      />
      <Err text={err} />
      <Ok text={okMsg} />
      {formDiscardDialog}
      {editDiscardDialog}

      <Section title={t.competitors.addTitle} desc={t.competitors.addDesc}>
        <div className="flex flex-wrap items-end gap-3 p-4">
          <div className="w-64">
            <Field label={t.competitors.domainLabel} value={form.domain} onChange={(v) => setForm({ ...form, domain: v })} placeholder={t.competitors.domainPlaceholder} required />
          </div>
          <div className="w-40">
            <SelectField label={t.competitors.labelLabel} value={form.label} onChange={(v) => setForm({ ...form, label: v })} options={Object.entries(t.competitors.labelLabels).map(([value, label]) => ({ value, label }))} />
          </div>
          <div className="min-w-64 flex-1">
            <Field label={t.competitors.notesLabel} value={form.notes} onChange={(v) => setForm({ ...form, notes: v })} placeholder={t.competitors.notesPlaceholder} />
          </div>
          <Btn onClick={addDomain}>{t.competitors.addBtn}</Btn>
        </div>
      </Section>

      <Section title={t.competitors.listTitle} desc={t.competitors.listDesc}>
        <div className="flex flex-wrap gap-3 border-b border-line bg-surface-2 p-4">
          <div className="w-40">
            <SelectField label={t.competitors.labelLabel} value={label} onChange={(v) => { setLabel(v); setPage(1); }} options={[{ value: "", label: t.competitors.labelAll }, ...Object.entries(t.competitors.labelLabels).map(([value, label]) => ({ value, label }))]} />
          </div>
          <div className="w-40">
            <SelectField
              label={t.competitors.statusFilter}
              value={active}
              onChange={(v) => { setActive(v); setPage(1); }}
              options={[
                { value: "", label: t.competitors.allStatuses },
                { value: "1", label: t.competitors.statusActive },
                { value: "0", label: t.competitors.statusInactive },
              ]}
            />
          </div>
          <div className="w-64">
            <Field label={t.competitors.searchLabel} value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder={t.competitors.searchPlaceholder} />
          </div>
        </div>
        <Table
          headers={[t.competitors.colDomain, t.competitors.colLabel, t.competitors.colAppearances, t.competitors.colAvgPosition, t.competitors.colArticles, t.competitors.colFirstSeen, t.competitors.colStatus, t.competitors.colActions]}
          rows={(rows?.items ?? []).map((c) => [
            <span key="d" className="font-medium text-text">{c.domain}</span>,
            <StatusPill key="l" text={t.competitors.labelLabels[c.label] ?? c.label} tone={c.label === "excluded" ? "red" : c.label === "official" ? "ice" : "violet"} />,
            String(c.appearances),
            c.avg_position === null ? "—" : String(c.avg_position),
            String(c.article_count),
            c.first_seen_at.slice(0, 10),
            c.is_active === 1 ? t.competitors.statusEnabled : t.competitors.statusDisabled,
            <Btn key="b" kind="ghost" onClick={() => editGuard(() => void openDetail(c))}>{t.competitors.detailBtn}</Btn>,
          ])}
          empty={<EmptyState title={t.competitors.emptyTitle} desc={t.competitors.emptyDesc} />}
        />
        {rows ? <div className="p-4"><Pager page={rows.page} pages={rows.pages} total={rows.total} onPage={setPage} /></div> : null}
      </Section>

      {detail ? (
        <Section
          title={t.competitors.detailTitle(detail.domain)}
          desc={t.competitors.detailDesc(detail.first_seen_at.slice(0, 10), detail.appearances, detail.article_count)}
          actions={<Btn kind="ghost" onClick={() => editGuard(() => setDetail(null))}>{t.competitors.closeDetail}</Btn>}
        >
          <div className="flex flex-wrap items-end gap-3 border-b border-line bg-surface-2 p-4">
            <div className="w-40">
              <SelectField label={t.competitors.labelLabel} value={edit.label} onChange={(v) => setEdit({ ...edit, label: v })} options={Object.entries(t.competitors.labelLabels).map(([value, label]) => ({ value, label }))} />
            </div>
            <div className="min-w-64 flex-1">
              <Field label={t.competitors.editNotesLabel} value={edit.notes} onChange={(v) => setEdit({ ...edit, notes: v })} placeholder={edit.label === "excluded" ? t.competitors.excludeReasonPlaceholder : t.competitors.notesPlaceholderEdit} />
            </div>
            <div className="w-40">
              <SelectField label={t.competitors.statusFilter} value={edit.is_active ? "1" : "0"} onChange={(v) => setEdit({ ...edit, is_active: v === "1" })} options={[{ value: "1", label: t.competitors.statusEnabled }, { value: "0", label: t.competitors.statusDisabled }]} />
            </div>
            <Btn onClick={saveEdit}>{t.competitors.saveLabel}</Btn>
          </div>
          <Table
            headers={[t.competitors.colArticleTitle, t.competitors.colUrl, t.competitors.colWordCount, t.competitors.colFirstKeyword, t.competitors.colFetchedAt]}
            rows={detail.recent_articles.map((a) => [
              <span key="t" className="font-medium text-text">{a.title || "—"}</span>,
              <a key="u" className="text-brand break-all" href={a.url} target="_blank" rel="noreferrer">{a.url}</a>,
              a.word_count === null ? "—" : String(a.word_count),
              a.first_seen_keyword || "—",
              a.fetched_at ?? "—",
            ])}
            empty={<EmptyState title={t.competitors.emptyDetailTitle} desc={t.competitors.emptyDetailDesc} />}
          />
        </Section>
      ) : null}
    </div>
  );
}
