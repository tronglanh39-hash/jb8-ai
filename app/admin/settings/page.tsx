"use client";

import { useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, useErr } from "../client";
import { PageHead, Section, Table } from "../ui";

interface Setting { key: string; value: string; updated_at: string }

/** 系统设置：system_settings 键值真实读写（密钥仍只放服务端环境变量）。 */
export default function AdminSettingsPage() {
  const [items, setItems] = useState<Setting[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();

  const load = async () => {
    const d = await api<{ items: Setting[] }>("/api/admin/settings");
    setItems(d.items);
    setDrafts(Object.fromEntries(d.items.map((s) => [s.key, s.value])));
  };

  useEffect(() => {
    run(load);
  }, [run]);

  async function saveAll() {
    await run(async () => {
      await api("/api/admin/settings", { method: "PUT", body: JSON.stringify({ settings: drafts }) });
      setOkMsg("系统设置已保存（已记审计日志）。");
      await load();
    });
  }

  async function addKey(e: React.FormEvent) {
    e.preventDefault();
    await run(async () => {
      await api("/api/admin/settings", { method: "PUT", body: JSON.stringify({ key: newKey.trim(), value: newValue }) });
      setOkMsg(`配置项 ${newKey.trim()} 已保存。`);
      setNewKey("");
      setNewValue("");
      await load();
    });
  }

  return (
    <div>
      <PageHead title="系统设置" intro="站点与环境配置（system_settings）。保存后即时生效并记审计日志；密钥只放服务端环境变量，绝不在此填写。" />
      <Err text={err} />
      <Ok text={okMsg} />
      <Section title="配置项">
        <Table
          headers={["配置项", "当前值", "更新时间"]}
          rows={items.map((s) => [
            <code key="k" className="text-xs text-sky-300">{s.key}</code>,
            <input
              key="v"
              value={drafts[s.key] ?? ""}
              onChange={(e) => setDrafts((x) => ({ ...x, [s.key]: e.target.value }))}
              className="w-full min-w-64 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100 outline-none focus:border-sky-500"
            />,
            s.updated_at ? s.updated_at.slice(0, 19).replace("T", " ") : "—",
          ])}
        />
      </Section>
      <div className="mt-4 flex gap-2">
        <Btn onClick={saveAll}>保存全部修改</Btn>
      </div>
      <form onSubmit={addKey} className="mt-8 grid gap-3 rounded-xl border border-zinc-800 bg-[#111a30] p-4 sm:grid-cols-3">
        <Field label="新增配置键（小写字母/数字/下划线）" value={newKey} onChange={setNewKey} required />
        <Field label="值" value={newValue} onChange={setNewValue} />
        <div className="flex items-end"><Btn type="submit">新增配置项</Btn></div>
      </form>
      <p className="mt-4 text-sm text-zinc-400">
        密钥只放服务端环境变量：SUPABASE_SERVICE_ROLE_KEY、各类 API Key 与 OAuth Secret 绝不写入前端代码或提交到仓库，见 .env.example。
      </p>
    </div>
  );
}
