/**
 * 重大事件管理页（平台详情页“平台动向”左列，迁移 071）：
 * 列表（品牌/状态/类型筛选 + 服务端分页）+ 新建/编辑表单 +
 * 发布/下架/置顶/删除按钮。发布守卫失败时服务端原因显示在错误横幅里。
 * 页面骨架抄 app/admin/roles/page.tsx（加载态、失败重试、
 * 脏检查、保存后“已保存，立即生效”提示），列表/表单/操作按钮抄
 * app/admin/evaluation/_components/UpdatesPanel.tsx。
 * 事件类型清单与 lib/platform-events.ts 的 MAJOR_EVENT_TYPES 同值；
 * 该 lib 间接引用服务端 D1 层，故本客户端页本地定义清单，不直接 import。
 */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, Btn, Err, Ok, Field, Area, SelectField, Check, Pager, SearchInput, useDirtyGuard, useErr } from "../client";
import { EmptyState, ErrorState, PageHead, Section, StatusPill, Table } from "../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

interface EventRow {
  id: number;
  platformSlug: string;
  title: string;
  summary: string | null;
  eventType: string;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string;
  status: string;
  sortOrder: number;
  isPinned: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

interface ListPayload {
  items: EventRow[];
  total: number;
  page: number;
  limit: number;
  pages: number;
  canWrite: boolean;
  migrated: boolean;
}

const EVENT_TYPES = [
  "listing",
  "delisting",
  "partnership",
  "product_launch",
  "security_incident",
  "regulatory",
  "funding",
  "rebrand",
  "maintenance",
  "other",
] as const;

interface FormState {
  platformSlug: string;
  title: string;
  summary: string;
  eventType: string;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string;
  sortOrder: string;
  isPinned: boolean;
}

const EMPTY_FORM: FormState = {
  platformSlug: "",
  title: "",
  summary: "",
  eventType: "other",
  sourceName: "",
  sourceUrl: "",
  publishedAt: "",
  sortOrder: "0",
  isPinned: false,
};

function toLocalInput(iso: string): string {
  return iso.slice(0, 16);
}

function formFromRow(r: EventRow): FormState {
  return {
    platformSlug: r.platformSlug,
    title: r.title,
    summary: r.summary ?? "",
    eventType: r.eventType,
    sourceName: r.sourceName,
    sourceUrl: r.sourceUrl,
    publishedAt: toLocalInput(r.publishedAt),
    sortOrder: String(r.sortOrder),
    isPinned: r.isPinned === 1,
  };
}

/** 重大事件管理页：列表 + 新建/编辑/发布/下架/置顶/删除；写权限复用 platforms 模块。 */
export default function AdminPlatformEventsPage() {
  const [data, setData] = useState<ListPayload | null>(null);
  const [meRole, setMeRole] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<EventRow | "new" | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const { err, run } = useErr();

  const t = getAdminDict(resolveAdminLocale()).platformEvents;
  const canEdit = (data?.canWrite ?? false) && (data?.migrated ?? false);
  const baseline = useMemo(() => {
    if (!editing) return EMPTY_FORM;
    if (editing === "new") return EMPTY_FORM;
    return formFromRow(editing);
  }, [editing]);
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(baseline), [form, baseline]);
  const { guard, discardDialog } = useDirtyGuard(dirty);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    setSavedMsg("");
    try {
      const qs = new URLSearchParams({ page: String(page), limit: "20" });
      if (brandFilter.trim()) qs.set("brand", brandFilter.trim());
      if (statusFilter) qs.set("status", statusFilter);
      if (typeFilter) qs.set("eventType", typeFilter);
      const [list, me] = await Promise.all([
        api<ListPayload>(`/api/admin/platform-events?${qs}`),
        api<{ user: { role: string } }>("/api/admin/auth/me"),
      ]);
      setData(list);
      setMeRole(me.user.role);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFail);
    } finally {
      setLoading(false);
    }
  }, [page, brandFilter, statusFilter, typeFilter, t.loadFail]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  const openCreate = () => {
    guard(() => {
      setForm(EMPTY_FORM);
      setEditing("new");
      setSavedMsg("");
      setOkMsg("");
    });
  };

  const openEdit = (row: EventRow) => {
    guard(() => {
      setForm(formFromRow(row));
      setEditing(row);
      setSavedMsg("");
      setOkMsg("");
    });
  };

  const saveForm = async () => {
    if (!canEdit) return;
    setSaving(true);
    const r = await run(async () => {
      const payload: Record<string, unknown> = {
        title: form.title.trim(),
        summary: form.summary.trim() || null,
        eventType: form.eventType,
        sourceName: form.sourceName.trim(),
        sourceUrl: form.sourceUrl.trim(),
        publishedAt: form.publishedAt ? new Date(form.publishedAt).toISOString() : "",
        sortOrder: Number(form.sortOrder) || 0,
        isPinned: form.isPinned,
      };
      if (editing === "new") {
        const created = await api<{ id: number }>("/api/admin/platform-events", {
          method: "POST",
          body: JSON.stringify({ ...payload, platformSlug: form.platformSlug.trim() }),
        });
        setOkMsg(t.savedNew(created.id));
      } else if (editing) {
        await api(`/api/admin/platform-events/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setOkMsg(t.savedEdit);
      }
      setEditing(null);
      setForm(EMPTY_FORM);
      setSavedMsg(t.saved);
      await load();
    });
    setSaving(false);
    void r;
  };

  const act = async (row: EventRow, kind: "publish" | "unpublish" | "pin" | "delete") => {
    if (!canEdit) return;
    if (kind === "delete" && !window.confirm(t.confirmDelete(row.title))) return;
    setSaving(true);
    const r = await run(async () => {
      if (kind === "delete") {
        await api(`/api/admin/platform-events/${row.id}`, { method: "DELETE" });
        setOkMsg(t.deletedMsg);
      } else {
        const res = await api<{ status?: string; isPinned?: boolean }>(
          `/api/admin/platform-events/${row.id}/${kind}`,
          { method: "POST", body: JSON.stringify(kind === "pin" ? { pinned: row.isPinned !== 1 } : {}) },
        );
        setOkMsg(
          kind === "publish"
            ? t.publishedMsg
            : kind === "unpublish"
              ? t.unpublishedMsg
              : res.isPinned
                ? t.pinnedMsg
                : t.unpinnedMsg,
        );
      }
      setSavedMsg(t.saved);
      await load();
    });
    setSaving(false);
    void r;
  };

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const statusLabel = (s: string) => (s === "published" ? t.published : s === "archived" ? t.archived : t.draft);

  return (
    <div>
      <PageHead
        title={t.title}
        intro={t.intro}
      />
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}
      {loading ? (
        <Section title={t.title}>
          <Table headers={[t.title]} rows={[]} loading />
        </Section>
      ) : loadErr || !data ? (
        <div className="mt-6">
          <ErrorState text={loadErr || t.loadFail} onRetry={() => void load()} />
        </div>
      ) : (
        <>
          <Section
            title={t.title}
            desc={`${data.migrated ? t.sourceDb : t.notMigrated} ${canEdit ? "" : t.readonly(meRole)}`}
          >
            {/* 筛选 + 新建 */}
            <div className="mb-4 flex flex-wrap items-end gap-3">
              <div className="min-w-44">
                <SearchInput
                  value={brandFilter}
                  onChange={(v) => { setBrandFilter(v); setPage(1); }}
                  placeholder={t.brandPlaceholder}
                />
              </div>
              <SelectField
                label=""
                value={statusFilter}
                onChange={(v) => { setStatusFilter(v); setPage(1); }}
                options={[
                  { value: "", label: t.allStatus },
                  { value: "draft", label: t.draft },
                  { value: "published", label: t.published },
                  { value: "archived", label: t.archived },
                ]}
              />
              <SelectField
                label=""
                value={typeFilter}
                onChange={(v) => { setTypeFilter(v); setPage(1); }}
                options={[
                  { value: "", label: t.allTypes },
                  ...EVENT_TYPES.map((ty) => ({ value: ty, label: t.typeLabel(ty) })),
                ]}
              />
              <Btn kind="primary" disabled={!canEdit} onClick={openCreate}>
                {t.add}
              </Btn>
            </div>

            {/* 新建/编辑表单 */}
            {editing ? (
              <div className="mb-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <h4 className="text-sm font-semibold text-white">
                  {editing === "new" ? t.newFormTitle : t.editFormTitle(editing.id, editing.platformSlug)}
                </h4>
                <p className="mt-1 text-xs text-zinc-500">
                  {editing === "new" ? t.newNote : t.editNote(editing.platformSlug, editing.status, editing.createdBy)}
                </p>
                {editing === "new" ? (
                  <div className="mt-3">
                    <Field label={t.slugLabel} value={form.platformSlug} onChange={(v) => set("platformSlug", v)} placeholder="binance" required />
                  </div>
                ) : null}
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label={t.titleLabel} value={form.title} onChange={(v) => set("title", v)} required />
                  <Field label={t.sourceNameLabel} value={form.sourceName} onChange={(v) => set("sourceName", v)} required />
                  <div className="sm:col-span-2">
                    <Area label={t.summaryLabel} value={form.summary} onChange={(v) => set("summary", v)} rows={2} />
                  </div>
                  <Field label={t.sourceUrlLabel} value={form.sourceUrl} onChange={(v) => set("sourceUrl", v)} required placeholder="https://…" />
                  <Field label={t.publishedAtLabel} value={form.publishedAt} onChange={(v) => set("publishedAt", v)} type="datetime-local" required />
                  <SelectField
                    label={t.eventTypeLabel}
                    value={form.eventType}
                    onChange={(v) => set("eventType", v)}
                    options={EVENT_TYPES.map((ty) => ({ value: ty, label: `${t.typeLabel(ty)} (${ty})` }))}
                  />
                  <Field label={t.sortOrderLabel} value={form.sortOrder} onChange={(v) => set("sortOrder", v)} type="number" />
                  <div className="flex items-center pt-6">
                    <Check label={t.pinLabel} checked={form.isPinned} onChange={(v) => set("isPinned", v)} />
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Btn
                    kind="primary"
                    disabled={!canEdit || saving || !form.title.trim() || !form.sourceName.trim() || !form.sourceUrl.trim() || !form.publishedAt || (editing === "new" && !form.platformSlug.trim())}
                    onClick={() => void saveForm()}
                  >
                    {saving ? t.saving : t.save}
                  </Btn>
                  <Btn kind="ghost" disabled={saving} onClick={() => guard(() => { setEditing(null); setForm(EMPTY_FORM); setSavedMsg(""); })}>
                    {t.cancel}
                  </Btn>
                  {savedMsg ? <span className="text-sm text-emerald-400">{savedMsg}</span> : null}
                </div>
              </div>
            ) : null}

            <Table
              headers={[t.title, t.brand, t.type, t.source, t.publishedAt, t.status, t.pinned, t.actions]}
              rows={data.items.map((row) => [
                <span key="t">
                  <span className="font-medium text-zinc-100">{row.title}</span>
                  {row.summary ? <span className="block text-xs text-zinc-500">{row.summary}</span> : null}
                  <span className="block text-xs text-zinc-600">{t.createdBy(row.createdBy, row.createdAt)}</span>
                </span>,
                row.platformSlug,
                <span key="ty">
                  {t.typeLabel(row.eventType)}
                  <span className="ml-2 text-xs text-zinc-500">{row.eventType}</span>
                </span>,
                <span key="s">
                  <a href={row.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-zinc-100 underline decoration-zinc-600 underline-offset-2 hover:text-white">
                    {row.sourceName}
                  </a>
                  <span className="block max-w-56 truncate text-xs text-zinc-500" title={row.sourceUrl}>
                    {row.sourceUrl}
                  </span>
                </span>,
                row.publishedAt.slice(0, 16).replace("T", " "),
                <StatusPill key="st" text={statusLabel(row.status)} />,
                row.isPinned === 1 ? <StatusPill key="p" text={t.pinnedLabel} tone="gold" /> : "—",
                <span key="a" className="flex flex-wrap gap-1">
                  <Btn kind="ghost" disabled={!canEdit || saving} onClick={() => openEdit(row)}>{t.edit}</Btn>
                  {row.status !== "published" ? (
                    <Btn kind="ghost" disabled={!canEdit || saving} onClick={() => void act(row, "publish")}>{t.publish}</Btn>
                  ) : (
                    <Btn kind="ghost" disabled={!canEdit || saving} onClick={() => void act(row, "unpublish")}>{t.unpublish}</Btn>
                  )}
                  <Btn kind="ghost" disabled={!canEdit || saving} onClick={() => void act(row, "pin")}>
                    {row.isPinned === 1 ? t.unpin : t.pin}
                  </Btn>
                  <Btn kind="ghost" disabled={!canEdit || saving} onClick={() => void act(row, "delete")}>{t.del}</Btn>
                </span>,
              ])}
              empty={<EmptyState title={t.empty} desc="" />}
            />
            <Pager page={page} pages={data.pages} total={data.total} onPage={setPage} />
            {savedMsg && !editing ? <p className="mt-3 text-sm text-emerald-400">{savedMsg}</p> : null}
          </Section>
        </>
      )}
    </div>
  );
}
