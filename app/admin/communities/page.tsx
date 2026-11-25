"use client";

import { useEffect, useState } from "react";
import { api, Btn, Err, Ok, useErr } from "../client";
import { PageHead, Section, StatusPill, Table } from "../ui";

interface Community { slug: string; name: string; url: string | null; enabled: number; sort_order: number; icon: string }

/** 社区生态：八大社区入口的链接、启用、排序真实编辑。 */
export default function AdminCommunitiesPage() {
  const [items, setItems] = useState<Community[]>([]);
  const [drafts, setDrafts] = useState<Record<string, { url: string; enabled: boolean; sort_order: string }>>({});
  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();

  const load = async () => {
    const d = await api<{ items: Community[] }>("/api/admin/communities");
    setItems(d.items);
    setDrafts(Object.fromEntries(d.items.map((c) => [c.slug, { url: c.url ?? "", enabled: c.enabled === 1, sort_order: String(c.sort_order) }])));
  };

  useEffect(() => {
    run(load);
  }, [run]);

  async function save(c: Community) {
    const d = drafts[c.slug];
    if (!d) return;
    await run(async () => {
      await api(`/api/admin/communities/${c.slug}`, {
        method: "PATCH",
        body: JSON.stringify({ url: d.url, enabled: d.enabled, sort_order: Number(d.sort_order) || 0 }),
      });
      setOkMsg(`${c.name} 已保存。`);
      await load();
    });
  }

  return (
    <div>
      <PageHead title="社区生态" intro="管理八个社交入口的账号链接、图标、排序与启用状态。启用前须先配置官方社区链接；未配置链接时前台不展示为已开通。" />
      <Err text={err} />
      <Ok text={okMsg} />
      <Section title="八大社区入口">
        <Table
          headers={["社区", "Slug", "官方链接", "排序", "启用", "操作"]}
          rows={items.map((c) => {
            const d = drafts[c.slug] ?? { url: "", enabled: false, sort_order: "0" };
            return [
              c.name,
              <code key="s" className="text-xs text-sky-300">{c.slug}</code>,
              <input
                key="u"
                value={d.url}
                placeholder="https://（留空=未配置）"
                onChange={(e) => setDrafts((x) => ({ ...x, [c.slug]: { ...d, url: e.target.value } }))}
                className="w-64 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100 outline-none focus:border-sky-500"
              />,
              <input
                key="o"
                type="number"
                value={d.sort_order}
                onChange={(e) => setDrafts((x) => ({ ...x, [c.slug]: { ...d, sort_order: e.target.value } }))}
                className="w-16 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100 outline-none focus:border-sky-500"
              />,
              <span key="e" className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={d.enabled}
                  onChange={(e) => setDrafts((x) => ({ ...x, [c.slug]: { ...d, enabled: e.target.checked } }))}
                  className="h-4 w-4 accent-sky-500"
                />
                <StatusPill text={c.enabled === 1 ? "启用" : "停用"} />
              </span>,
              <span key="op" className="flex gap-2">
                <Btn kind="subtle" onClick={() => save(c)}>保存</Btn>
                <span className="text-xs text-zinc-500">{c.url ? "已配置" : "待配置链接"}</span>
              </span>,
            ];
          })}
        />
      </Section>
      <p className="mt-4 text-sm text-zinc-400">官方社区链接由管理员填入，未配置前保持“待配置链接”，不得硬编码未经核实的地址。</p>
    </div>
  );
}
