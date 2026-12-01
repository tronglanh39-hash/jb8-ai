"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Check, Err, Field, Ok, useDirtyGuard, useErr } from "../client";
import { ConfirmDialog, EmptyState, ErrorState, PageHead, Section, SkeletonTable, StatusPill, Table } from "../ui";

/**
 * 标签管理（C 组，2026-11-27，migration-016）：
 * 标签增删改（九语言名称、排序、启用/停用）+ 使用计数；
 * 给平台打标签在「平台管理」行内「标签」入口完成（本页只管标签本身）。
 * 有平台在用的标签不可删除（须先取消打标，后端同样拦截并记审计）。
 */

interface TagAdmin {
  id: string;
  slug: string;
  sortOrder: number;
  active: boolean;
  names: Record<string, string>;
  usageCount: number;
  platformSlugs: string[];
}

const TAG_LOCALES: Array<{ code: string; label: string }> = [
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

const EMPTY_NAMES: Record<string, string> = {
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

export default function AdminTagsPage() {
  const [tags, setTags] = useState<TagAdmin[] | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<TagAdmin | null>(null);
  const [slug, setSlug] = useState("");
  const [names, setNames] = useState<Record<string, string>>(EMPTY_NAMES);
  const [sortOrder, setSortOrder] = useState("");
  const [active, setActive] = useState(true);
  const [okMsg, setOkMsg] = useState("");
  const { err, setErr, run } = useErr();
  const [loadErr, setLoadErr] = useState("");
  const [confirm, setConfirm] = useState<TagAdmin | null>(null);

  const load = useCallback(async () => {
    setLoadErr("");
    try {
      const d = await api<{ items: TagAdmin[] }>("/api/admin/tags");
      setTags(d.items);
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    }
  }, []);

  useEffect(() => {
    run(load);
  }, [load, run]);

  /** 未保存离开提醒（E 组）：新增/编辑表单有改动即提醒。 */
  const tagDirty = showForm && (editing
    ? JSON.stringify(names) !== JSON.stringify({ ...EMPTY_NAMES, ...editing.names })
      || sortOrder !== String(editing.sortOrder) || active !== editing.active
    : slug !== "" || JSON.stringify(names) !== JSON.stringify(EMPTY_NAMES)
      || sortOrder !== "" || active !== true);
  // E 组：页内切走（新增/编辑入口）同样守卫，未保存时弹共享确认；关闭/取消表单仍走原 window.confirm。
  const { guard, discardDialog } = useDirtyGuard(tagDirty);

  function closeForm() {
    if (tagDirty && !window.confirm("标签表单有未保存的修改，确定关闭并放弃吗？")) return;
    setShowForm(false);
  }

  function startCreate() {
    guard(() => {
      setEditing(null);
      setSlug("");
      setNames(EMPTY_NAMES);
      setSortOrder("");
      setActive(true);
      setShowForm(true);
      setErr("");
      setOkMsg("");
    });
  }

  function startEdit(t: TagAdmin) {
    guard(() => {
      setEditing(t);
      setSlug(t.slug);
      setNames({ ...EMPTY_NAMES, ...t.names });
      setSortOrder(String(t.sortOrder));
      setActive(t.active);
      setShowForm(true);
      setErr("");
      setOkMsg("");
    });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!names.en.trim()) {
      setErr("英文名称（en）必填，它是前台回退语言。");
      return;
    }
    if (!editing && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.trim())) {
      setErr("slug 须为小写字母、数字或连字符（如 sports-betting）。");
      return;
    }
    const payload: Record<string, unknown> = {
      names,
      sort_order: sortOrder === "" ? 0 : Number(sortOrder),
      active,
    };
    if (!editing) payload.slug = slug.trim();
    const saved = await run(() =>
      editing
        ? api(`/api/admin/tags/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) })
        : api("/api/admin/tags", { method: "POST", body: JSON.stringify(payload) }),
    );
    if (!saved) return;
    setOkMsg(`标签「${editing ? editing.slug : slug.trim()}」已保存（改动已记审计）。`);
    setShowForm(false);
    setEditing(null);
    await load();
  }

  async function remove() {
    if (!confirm) return;
    const done = await run(() =>
      api(`/api/admin/tags/${confirm.id}`, { method: "DELETE" }),
    );
    setConfirm(null);
    if (!done) return;
    setOkMsg(`标签「${confirm.slug}」已删除（已记审计）。`);
    await load();
  }

  return (
    <div>
      {discardDialog}
      <PageHead
        title="标签管理"
        intro="平台标签：九语言名称、排序、启用/停用；标签同时服务 Web3 平台与 Fun Web 站点。改动记审计；前台分类页按标签筛选、卡片与详情页显示标签。"
        source="D1 tags / tag_translations / platform_tags（migration-016）"
        actions={<Btn onClick={startCreate}>+ 新增标签</Btn>}
      />
      {err ? <Err text={err} /> : null}
      {okMsg ? <Ok text={okMsg} /> : null}

      {showForm ? (
        <Section
          title={editing ? `编辑标签：${editing.slug}` : "新增标签"}
          desc="英文名（en）必填——它是前台回退语言；其它语言留空时前台显示英文名并标注“翻译待补”。slug 创建后不可改（URL 参数与打标都用它）。"
          actions={<Btn kind="ghost" onClick={closeForm}>关闭</Btn>}
        >
          <form onSubmit={(e) => void save(e)} className="grid gap-4 p-4 sm:grid-cols-2">
            <Field
              label="slug（小写字母、数字、连字符）"
              value={slug}
              onChange={setSlug}
              placeholder="如 sports-betting"
              required={!editing}
            />
            <Field
              label="排序（数字越小越靠前）"
              value={sortOrder}
              onChange={setSortOrder}
              type="number"
              placeholder="如 90"
            />
            {TAG_LOCALES.map((l) => (
              <Field
                key={l.code}
                label={`${l.label}（${l.code}）${l.code === "en" ? " *" : ""}`}
                value={names[l.code] ?? ""}
                onChange={(v) => setNames({ ...names, [l.code]: v })}
                placeholder={l.code === "en" ? "必填" : "留空 = 前台显示英文"}
                required={l.code === "en"}
              />
            ))}
            <div className="flex items-end pb-2">
              <Check label="启用（停用后前台不再显示该标签）" checked={active} onChange={setActive} />
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <Btn type="submit">保存</Btn>
              <Btn kind="ghost" onClick={closeForm}>取消</Btn>
            </div>
          </form>
        </Section>
      ) : null}

      <Section
        title="全部标签"
        desc="使用数为打标的平台/站点数；有平台在用的标签不可删除，须先到「平台管理」取消打标。"
      >
        {loadErr ? (
          <ErrorState text={loadErr} onRetry={load} />
        ) : tags === null ? (
          <SkeletonTable rows={5} cols={7} />
        ) : tags.length === 0 ? (
          <EmptyState title="暂无标签" desc="还没有任何标签，可点右上角新增。" action={<Btn onClick={startCreate}>+ 新增标签</Btn>} />
        ) : (
          <Table
            headers={["标签", "中文名", "英文名", "排序", "状态", "使用", "操作"]}
            rows={tags.map((t) => [
              <code key="s" className="text-xs text-[#7cc4ff]">{t.slug}</code>,
              <span key="zh" className="font-medium">{t.names["zh-CN"] || t.names["zh-TW"] || "—"}</span>,
              <span key="en">{t.names.en || "—"}</span>,
              String(t.sortOrder),
              <StatusPill key="a" text={t.active ? "启用" : "停用"} tone={t.active ? "green" : "red"} />,
              <span key="u" title={t.platformSlugs.length > 0 ? t.platformSlugs.join("、") : "无"}>
                {t.usageCount > 0 ? `${t.usageCount} 个平台` : "未使用"}
              </span>,
              <span key="op" className="flex flex-wrap gap-2">
                <Btn kind="subtle" onClick={() => startEdit(t)}>编辑</Btn>
                <Btn
                  kind="danger"
                  disabled={t.usageCount > 0}
                  onClick={() => setConfirm(t)}
                >
                  删除
                </Btn>
              </span>,
            ])}
          />
        )}
      </Section>

      <ConfirmDialog
        open={confirm !== null}
        title={`删除标签「${confirm?.slug ?? ""}」？`}
        desc="删除后不可恢复；该标签的全部语言名称一并删除。"
        confirmLabel="确认删除"
        onConfirm={() => void remove()}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
