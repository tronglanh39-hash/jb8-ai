"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Check, Err, Field, Ok, useDirtyGuard, useErr } from "../../client";
import { ConfirmDialog, EmptyState, ErrorState, PageHead, Section, SkeletonTable, StatusPill, Table } from "../../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

/**
 * 资讯频道管理（2026-12-02，migration-077）：
 * 频道增删改（十语言名称、排序、启用/停用、公开/不公开）+ 使用计数；
 * 前台 /articles 分类 chips 与首页资讯精选眉标只读本表，不写死代码。
 * 有文章在用的频道不可删除（须先把文章改到别的频道，后端同样拦截并记审计）。
 * legal 频道 is_public=0（永不进前台），仅后台可见。
 */

interface ChannelAdmin {
  slug: string;
  labels: Record<string, string>;
  sortOrder: number;
  isActive: boolean;
  isPublic: boolean;
  usageCount: number;
}

const CHANNEL_LOCALES: Array<{ code: string; label: string }> = [
  { code: "zh-CN", label: "简体中文" },
  { code: "zh-TW", label: "繁體中文" },
  { code: "en", label: "English" },
  { code: "ko", label: "한국어" },
  { code: "ja", label: "日本語" },
  { code: "ar", label: "العربية" },
  { code: "th", label: "ไทย" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "ru", label: "Русский" },
];

const EMPTY_LABELS: Record<string, string> = {
  "zh-CN": "",
  "zh-TW": "",
  en: "",
  ko: "",
  ja: "",
  ar: "",
  th: "",
  es: "",
  fr: "",
  ru: "",
};

export default function AdminArticleCategoriesPage() {
  const t = getAdminDict(resolveAdminLocale()).articleCategories;
  const [channels, setChannels] = useState<ChannelAdmin[] | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ChannelAdmin | null>(null);
  const [slug, setSlug] = useState("");
  const [labels, setLabels] = useState<Record<string, string>>(EMPTY_LABELS);
  const [sortOrder, setSortOrder] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [isPublic, setIsPublic] = useState(true);
  const [okMsg, setOkMsg] = useState("");
  const { err, setErr, run } = useErr();
  const [loadErr, setLoadErr] = useState("");
  const [confirm, setConfirm] = useState<ChannelAdmin | null>(null);

  const load = useCallback(async () => {
    setLoadErr("");
    try {
      const d = await api<{ items: ChannelAdmin[] }>("/api/admin/cms-categories");
      setChannels(d.items);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    }
  }, [t.loadFailed]);

  useEffect(() => {
    run(load);
  }, [load, run]);

  /** 未保存离开提醒（E 组）：新增/编辑表单有改动即提醒。 */
  const channelDirty = showForm && (editing
    ? JSON.stringify(labels) !== JSON.stringify({ ...EMPTY_LABELS, ...editing.labels })
      || sortOrder !== String(editing.sortOrder) || isActive !== editing.isActive || isPublic !== editing.isPublic
    : slug !== "" || JSON.stringify(labels) !== JSON.stringify(EMPTY_LABELS)
      || sortOrder !== "" || isActive !== true || isPublic !== true);
  // E 组：页内切走（新增/编辑入口）同样守卫，未保存时弹共享确认；关闭/取消表单仍走原 window.confirm。
  const { guard, discardDialog } = useDirtyGuard(channelDirty);

  function closeForm() {
    if (channelDirty && !window.confirm(t.unsavedClose)) return;
    setShowForm(false);
  }

  function startCreate() {
    guard(() => {
      setEditing(null);
      setSlug("");
      setLabels(EMPTY_LABELS);
      setSortOrder("");
      setIsActive(true);
      setIsPublic(true);
      setShowForm(true);
      setErr("");
      setOkMsg("");
    });
  }

  function startEdit(c: ChannelAdmin) {
    guard(() => {
      setEditing(c);
      setSlug(c.slug);
      setLabels({ ...EMPTY_LABELS, ...c.labels });
      setSortOrder(String(c.sortOrder));
      setIsActive(c.isActive);
      setIsPublic(c.isPublic);
      setShowForm(true);
      setErr("");
      setOkMsg("");
    });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!labels.en.trim()) {
      setErr(t.enRequired);
      return;
    }
    if (!editing && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.trim())) {
      setErr(t.slugInvalid);
      return;
    }
    const payload: Record<string, unknown> = {
      labels,
      sort_order: sortOrder === "" ? 0 : Number(sortOrder),
      is_active: isActive,
      is_public: isPublic,
    };
    if (!editing) payload.slug = slug.trim();
    const saved = await run(() =>
      editing
        ? api(`/api/admin/cms-categories/${editing.slug}`, { method: "PATCH", body: JSON.stringify(payload) })
        : api("/api/admin/cms-categories", { method: "POST", body: JSON.stringify(payload) }),
    );
    if (!saved) return;
    setOkMsg(t.saved(editing ? editing.slug : slug.trim()));
    setShowForm(false);
    setEditing(null);
    await load();
  }

  async function remove() {
    if (!confirm) return;
    const done = await run(() =>
      api(`/api/admin/cms-categories/${confirm.slug}`, { method: "DELETE" }),
    );
    setConfirm(null);
    if (!done) return;
    setOkMsg(t.deleted(confirm.slug));
    await load();
  }

  return (
    <div>
      {discardDialog}
      <PageHead
        title={t.title}
        intro={t.intro}
        source="D1 cms_categories（migration-077）"
        actions={<Btn onClick={startCreate}>{t.addChannel}</Btn>}
      />
      {err ? <Err text={err} /> : null}
      {okMsg ? <Ok text={okMsg} /> : null}

      {showForm ? (
        <Section
          title={editing ? t.editTitle(editing.slug) : t.newChannel}
          desc={t.formDesc}
          actions={<Btn kind="ghost" onClick={closeForm}>{t.close}</Btn>}
        >
          <form onSubmit={(e) => void save(e)} className="grid gap-4 p-4 sm:grid-cols-2">
            <Field
              label={t.slugLabel}
              value={slug}
              onChange={setSlug}
              placeholder={t.slugPlaceholder}
              required={!editing}
            />
            <Field
              label={t.sortLabel}
              value={sortOrder}
              onChange={setSortOrder}
              type="number"
              placeholder={t.sortPlaceholder}
            />
            {CHANNEL_LOCALES.map((l) => (
              <Field
                key={l.code}
                label={`${l.label}（${l.code}）${l.code === "en" ? " *" : ""}`}
                value={labels[l.code] ?? ""}
                onChange={(v) => setLabels({ ...labels, [l.code]: v })}
                placeholder={l.code === "en" ? t.enPlaceholder : t.otherPlaceholder}
                required={l.code === "en"}
              />
            ))}
            <div className="flex items-end pb-2">
              <Check label={t.enableLabel} checked={isActive} onChange={setIsActive} />
            </div>
            <div className="flex items-end pb-2">
              <Check label={t.publicLabel} checked={isPublic} onChange={setIsPublic} />
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <Btn type="submit">{t.save}</Btn>
              <Btn kind="ghost" onClick={closeForm}>{t.cancel}</Btn>
            </div>
          </form>
        </Section>
      ) : null}

      <Section
        title={t.listTitle}
        desc={t.listDesc}
      >
        {loadErr ? (
          <ErrorState text={loadErr} onRetry={load} />
        ) : channels === null ? (
          <SkeletonTable rows={5} cols={8} />
        ) : channels.length === 0 ? (
          <EmptyState title={t.emptyTitle} desc={t.emptyDesc} action={<Btn onClick={startCreate}>{t.addChannel}</Btn>} />
        ) : (
          <Table
            headers={[t.colChannel, t.colZhName, t.colEnName, t.colSort, t.colEnabled, t.colPublic, t.colUsage, t.colActions]}
            rows={channels.map((c) => [
              <code key="s" className="text-xs text-[#7cc4ff]">{c.slug}</code>,
              <span key="zh" className="font-medium">{c.labels["zh-CN"] || c.labels["zh-TW"] || "—"}</span>,
              <span key="en">{c.labels.en || "—"}</span>,
              String(c.sortOrder),
              <StatusPill key="a" text={c.isActive ? t.enabled : t.disabled} tone={c.isActive ? "green" : "red"} />,
              <StatusPill key="p" text={c.isPublic ? t.publicOn : t.publicOff} tone={c.isPublic ? "green" : "zinc"} />,
              <span key="u">{c.usageCount > 0 ? t.usedArticles(c.usageCount) : t.unused}</span>,
              <span key="op" className="flex flex-wrap gap-2">
                <Btn kind="subtle" onClick={() => startEdit(c)}>{t.edit}</Btn>
                <Btn
                  kind="danger"
                  disabled={c.usageCount > 0}
                  onClick={() => setConfirm(c)}
                >
                  {t.del}
                </Btn>
              </span>,
            ])}
          />
        )}
      </Section>

      <ConfirmDialog
        open={confirm !== null}
        title={t.confirmTitle(confirm?.slug ?? "")}
        desc={t.confirmDesc}
        confirmLabel={t.confirmLabel}
        onConfirm={() => void remove()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
