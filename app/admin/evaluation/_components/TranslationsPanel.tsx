/**
 * 评测内容译文管理面板（迁移 074 evaluation_translations）：
 * 译文列表（实体/模块/语种/状态筛选）+ 新建 / 编辑（upsert，按唯一键
 * entity_type + entity_key + module + field + locale；写审计，父页审计
 * 日志区刷新）。资金风险不走本表（只走词典），面板不提供 fund_risk。
 * zh-CN 为原文，不存行；缺译文时前台回退中文原文。
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Ok, Field, Area, SelectField, Pager, SearchInput, useErr } from "../../client";
import { StatusPill, Table } from "../../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

export interface TranslationRow {
  id: number;
  entityType: string;
  entityKey: string;
  module: string;
  field: string;
  locale: string;
  text: string;
  status: string;
  source: string;
  createdAt: string;
  updatedAt: string;
}

interface PageData {
  items: TranslationRow[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}





const LOCALE_OPTIONS = [
  { value: "en", label: "en" },
  { value: "ja", label: "ja" },
  { value: "ko", label: "ko" },
  { value: "zh-TW", label: "zh-TW" },
  { value: "th", label: "th" },
  { value: "es", label: "es" },
  { value: "fr", label: "fr" },
  { value: "ar", label: "ar" },
  { value: "ru", label: "ru" },
];





export function TranslationsPanel({ onChanged }: { onChanged: () => void }) {
  const t = getAdminDict(resolveAdminLocale()).evaluation;
  const [entityTypeFilter, setEntityTypeFilter] = useState("");
  const [moduleFilter, setModuleFilter] = useState("");
  const [localeFilter, setLocaleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [keyFilter, setKeyFilter] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<TranslationRow[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [editing, setEditing] = useState<TranslationRow | "new" | null>(null);
  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();

  // 表单 state（新建与编辑共用；编辑时 key 字段只读，只改译文与状态）。
  const [fEntityType, setFEntityType] = useState("brand");
  const [fEntityKey, setFEntityKey] = useState("");
  const [fModule, setFModule] = useState("betting");
  const [fField, setFField] = useState("intro");
  const [fDimKey, setFDimKey] = useState("");
  const [fLocale, setFLocale] = useState("en");
  const [fText, setFText] = useState("");
  const [fStatus, setFStatus] = useState("published");

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ page: String(page), limit: "20" });
    if (entityTypeFilter) qs.set("entityType", entityTypeFilter);
    if (moduleFilter) qs.set("module", moduleFilter);
    if (localeFilter) qs.set("locale", localeFilter);
    if (statusFilter) qs.set("status", statusFilter);
    if (keyFilter.trim()) qs.set("entityKey", keyFilter.trim());
    const d = await api<PageData>(`/api/admin/evaluation/translations?${qs}`);
    setItems(d.items);
    setTotal(d.total);
    setPages(d.pages);
  }, [page, entityTypeFilter, moduleFilter, localeFilter, statusFilter, keyFilter]);

  useEffect(() => {
    run(load);
  }, [run, load]);

  const openCreate = () => {
    setFEntityType("brand");
    setFEntityKey("");
    setFModule("betting");
    setFField("intro");
    setFDimKey("");
    setFLocale("en");
    setFText("");
    setFStatus("published");
    setEditing("new");
    setOkMsg("");
  };

  const openEdit = (row: TranslationRow) => {
    setFEntityType(row.entityType);
    setFEntityKey(row.entityKey);
    setFModule(row.module);
    if (row.field.startsWith("evidence:")) {
      setFField("evidence");
      setFDimKey(row.field.slice("evidence:".length));
    } else {
      setFField(row.field);
      setFDimKey("");
    }
    setFLocale(row.locale);
    setFText(row.text);
    setFStatus(row.status);
    setEditing(row);
    setOkMsg("");
  };

  const save = async () => {
    const field =
      fField === "evidence"
        ? `evidence:${fDimKey.trim()}`
        : fField;
    if (!fEntityKey.trim()) throw new Error(t.translations.errEntityKey);
    if (fField === "evidence" && !fDimKey.trim()) throw new Error(t.translations.errDimKey);
    if (!fText.trim()) throw new Error(t.translations.errText);
    await api(`/api/admin/evaluation/translations`, {
      method: "PUT",
      body: JSON.stringify({
        entityType: fEntityType,
        entityKey: fEntityKey.trim(),
        module: fEntityType === "brand" ? fModule : "",
        field,
        locale: fLocale,
        text: fText,
        status: fStatus,
      }),
    });
    setOkMsg(editing === "new" ? t.translations.created : t.translations.saved);
    setEditing(null);
    onChanged();
    await load();
  };

  const isNew = editing === "new";

  return (
    <div>
      <Err text={err} />
      <Ok text={okMsg} />
      <div className="flex flex-wrap items-end gap-3">
        <SelectField label={t.translations.entityLabel} value={entityTypeFilter} onChange={(v) => { setEntityTypeFilter(v); setPage(1); }} options={[{ value: "", label: t.translations.allEntities }, { value: "brand", label: t.entityTypeLabels.brand }, { value: "history_snapshot", label: t.entityTypeLabels.history_snapshot }]} />
        <SelectField label={t.moduleLabel} value={moduleFilter} onChange={(v) => { setModuleFilter(v); setPage(1); }} options={[{ value: "", label: t.allModules }, { value: "betting", label: t.moduleLabels.betting }, { value: "cex", label: t.moduleLabels.cex }, { value: "dex", label: t.moduleLabels.dex }]} />
        <SelectField label={t.translations.localeLabel} value={localeFilter} onChange={(v) => { setLocaleFilter(v); setPage(1); }} options={[{ value: "", label: t.translations.allLocales }, ...LOCALE_OPTIONS.filter((o) => o.value)]} />
        <SelectField label={t.statusLabel} value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1); }} options={[{ value: "", label: t.allStatuses }, { value: "draft", label: t.statusLabels.draft }, { value: "reviewed", label: t.statusLabels.reviewed }, { value: "published", label: t.statusLabels.published }]} />
        <SearchInput value={keyFilter} onChange={(v) => { setKeyFilter(v); setPage(1); }} placeholder={t.translations.keyPlaceholder} />
        <Btn kind="primary" onClick={openCreate}>{t.translations.newTranslation}</Btn>
      </div>

      <div className="mt-4">
        <Table
          headers={t.translations.tableHeaders}
          rows={items.map((r) => [
            t.entityTypeLabels[r.entityType] ?? r.entityType,
            <span key="k" className="break-all">{r.entityKey}</span>,
            r.module || "—",
            <span key="f" className="break-all">{r.field}</span>,
            r.locale,
            <StatusPill key="s" text={t.statusLabels[r.status] ?? r.status} />,
            <span key="t" className="block max-w-md truncate" title={r.text}>{r.text}</span>,
            <Btn key="e" kind={editing !== "new" && editing?.id === r.id ? "primary" : "subtle"} onClick={() => openEdit(r)}>
              {editing !== "new" && editing?.id === r.id ? t.editing : t.edit}
            </Btn>,
          ])}
        />
        <Pager page={page} pages={pages} total={total} onPage={setPage} />
      </div>

      {editing ? (
        <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <h4 className="text-sm font-semibold text-white">
            {isNew ? t.translations.newTranslation : t.translations.editTranslation(fEntityType, fEntityKey, fField === "evidence" ? `evidence:${fDimKey}` : fField, fLocale)}
          </h4>
          {isNew ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <SelectField label={t.translations.entityLabel} value={fEntityType} onChange={setFEntityType} options={[{ value: "brand", label: t.entityTypeLabels.brand }, { value: "history_snapshot", label: t.entityTypeLabels.history_snapshot }]} />
              <Field label={t.translations.entityKeyLabel} value={fEntityKey} onChange={setFEntityKey} placeholder={fEntityType === "brand" ? t.translations.entityKeyPlaceholderBrand : t.translations.entityKeyPlaceholderSnapshot} />
              {fEntityType === "brand" ? (
                <SelectField label={t.moduleLabel} value={fModule} onChange={setFModule} options={[{ value: "betting", label: t.moduleLabels.betting }, { value: "cex", label: t.moduleLabels.cex }, { value: "dex", label: t.moduleLabels.dex }]} />
              ) : null}
              <SelectField label={t.translations.fieldLabel} value={fField} onChange={setFField} options={fEntityType === "brand" ? ["intro", "restricted_count_label", "restricted_note", "evidence"].map((v) => ({ value: v, label: t.translations.fieldLabels[v] })) : [{ value: "note", label: t.translations.fieldLabels.note }]} />
              {fField === "evidence" ? (
                <Field label={t.translations.dimKeyLabel} value={fDimKey} onChange={setFDimKey} placeholder={t.translations.dimKeyPlaceholder} />
              ) : null}
              <SelectField label={t.translations.localeLabel} value={fLocale} onChange={setFLocale} options={LOCALE_OPTIONS.filter((o) => o.value)} />
              <SelectField label={t.statusLabel} value={fStatus} onChange={setFStatus} options={["draft", "reviewed", "published"].map((v) => ({ value: v, label: t.statusLabels[v] }))} />
            </div>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <SelectField label={t.statusLabel} value={fStatus} onChange={setFStatus} options={["draft", "reviewed", "published"].map((v) => ({ value: v, label: t.statusLabels[v] }))} />
            </div>
          )}
          <div className="mt-4">
            <Area label={t.translations.translationLabel} value={fText} onChange={setFText} rows={4} placeholder={t.translations.translationPlaceholder} />
          </div>
          <div className="mt-4 flex gap-2">
            <Btn kind="primary" onClick={() => run(save)}>{t.save}</Btn>
            <Btn kind="ghost" onClick={() => setEditing(null)}>{t.cancel}</Btn>
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            {t.translations.saveNote}
          </p>
        </div>
      ) : null}
    </div>
  );
}
