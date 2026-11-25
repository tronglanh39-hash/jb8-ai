"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, Pager, SelectField, useErr, type PageData } from "../client";
import { PageHead, Section, StatusPill, Table } from "../ui";

interface AdminUser { id: string; email: string; display_name: string; role: string; status: string; created_at: string; last_login_at: string | null }
interface FrontUser { id: string; provider: string; provider_id: string; email: string | null; display_name: string; status: string; created_at: string }

const ROLES = [
  { value: "super_admin", label: "超级管理员" },
  { value: "operator", label: "运营" },
  { value: "ad_operator", label: "广告运营" },
  { value: "editor", label: "编辑" },
  { value: "analyst", label: "分析员（只读）" },
];

/** 用户与登录：管理员账号 CRUD（仅 super_admin）+ 前台注册用户只读/启停。 */
export default function AdminUsersPage() {
  const [tab, setTab] = useState<"admin" | "user">("admin");
  const [admins, setAdmins] = useState<PageData<AdminUser> | null>(null);
  const [users, setUsers] = useState<PageData<FrontUser> | null>(null);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ email: "", display_name: "", password: "", role: "operator" });
  const [showForm, setShowForm] = useState(false);  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();

  const loadAdmins = useCallback(async () => setAdmins(await api<PageData<AdminUser>>(`/api/admin/users?kind=admin&page=${page}&limit=20`)), [page]);
  const loadUsers = useCallback(async () => setUsers(await api<PageData<FrontUser>>(`/api/admin/users?kind=user&page=${page}&limit=20`)), [page]);

  useEffect(() => {
    if (tab === "admin") run(loadAdmins);
    else run(loadUsers);
  }, [tab, loadAdmins, loadUsers, run]);

  async function createAdmin(e: React.FormEvent) {
    e.preventDefault();
    const saved = await run(() => api("/api/admin/users", { method: "POST", body: JSON.stringify(form) }));
    if (!saved) return;
    setOkMsg("管理员账号已创建。");
    setForm({ email: "", display_name: "", password: "", role: "operator" });
    setShowForm(false);
    await loadAdmins();
  }

  async function setRole(u: AdminUser, role: string) {
    await run(async () => {
      await api(`/api/admin/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ role }) });
      setOkMsg(`${u.email} 角色已改为 ${role}。`);
      await loadAdmins();
    });
  }

  async function setStatus(u: AdminUser, status: string) {
    await run(async () => {
      await api(`/api/admin/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      setOkMsg(`${u.email} 已${status === "active" ? "启用" : "禁用"}。`);
      await loadAdmins();
    });
  }

  async function resetPassword(u: AdminUser) {
    const pw = window.prompt(`为 ${u.email} 设置新密码（至少 8 位，含字母与数字）：`);
    if (!pw) return;
    await run(async () => {
      await api(`/api/admin/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ password: pw }) });
      setOkMsg(`${u.email} 密码已重置。`);
    });
  }

  async function deleteAdmin(u: AdminUser) {
    if (!window.confirm(`确定删除管理员 ${u.email} 吗？该操作不可恢复；最后一名超级管理员不可删除。`)) return;
    await run(async () => {
      await api(`/api/admin/users/${u.id}`, { method: "DELETE" });
      setOkMsg("管理员已删除。");
      await loadAdmins();
    });
  }

  async function toggleFrontUser(u: FrontUser) {
    await run(async () => {
      await api(`/api/admin/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ kind: "user", status: u.status === "active" ? "disabled" : "active" }) });
      setOkMsg("用户状态已更新。");
      await loadUsers();
    });
  }

  return (
    <div>
      <PageHead title="用户与登录" intro="管理员账号由超级管理员管理；前台注册用户（Google / Telegram 登录）只读查看与启停。登录按钮只放在独立登录 / 注册页面，不放首页主视觉。" />
      <div className="mt-4 flex gap-2">
        <Btn kind={tab === "admin" ? "primary" : "subtle"} onClick={() => { setTab("admin"); setPage(1); }}>管理员账号</Btn>
        <Btn kind={tab === "user" ? "primary" : "subtle"} onClick={() => { setTab("user"); setPage(1); }}>注册用户</Btn>
      </div>
      <Err text={err} />
      <Ok text={okMsg} />

      {tab === "admin" ? (
        <>
          <div className="mt-6"><Btn onClick={() => setShowForm(true)}>+ 新增管理员</Btn></div>
          {showForm ? (
            <form onSubmit={createAdmin} className="mt-6 grid gap-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:grid-cols-2">
              <Field label="邮箱" value={form.email} onChange={(v) => setForm({ ...form, email: v })} type="email" required />
              <Field label="显示名称" value={form.display_name} onChange={(v) => setForm({ ...form, display_name: v })} required />
              <Field label="初始密码（≥8 位，含字母数字）" value={form.password} onChange={(v) => setForm({ ...form, password: v })} type="password" required />
              <SelectField label="角色" value={form.role} onChange={(v) => setForm({ ...form, role: v })} options={ROLES} />
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">创建</Btn>
                <Btn kind="ghost" onClick={() => setShowForm(false)}>取消</Btn>
              </div>
            </form>
          ) : null}
          <Section title={`管理员（共 ${admins?.total ?? 0} 人）`}>
            {admins && admins.items.length > 0 ? (
              <Table
                headers={["邮箱", "名称", "角色", "状态", "最后登录", "操作"]}
                rows={admins.items.map((u) => [
                  u.email, u.display_name,
                  <select
                    key="r"
                    value={u.role}
                    onChange={(e) => setRole(u, e.target.value)}
                    className="rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1 text-sm text-zinc-100"
                  >
                    {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>,
                  <StatusPill key="s" text={u.status === "active" ? "启用" : "禁用"} />,
                  u.last_login_at ? u.last_login_at.slice(0, 19).replace("T", " ") : "—",
                  <span key="op" className="flex flex-wrap gap-2">
                    <Btn kind="subtle" onClick={() => setStatus(u, u.status === "active" ? "disabled" : "active")}>
                      {u.status === "active" ? "禁用" : "启用"}
                    </Btn>
                    <Btn kind="subtle" onClick={() => resetPassword(u)}>重置密码</Btn>
                    <Btn kind="danger" onClick={() => deleteAdmin(u)}>删除</Btn>
                  </span>,
                ])}
              />
            ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无管理员，或当前账号无权查看（仅超级管理员）。</p>}
          </Section>
          {admins ? <Pager page={admins.page} pages={admins.pages} total={admins.total} onPage={setPage} /> : null}
        </>
      ) : (
        <Section title={`注册用户（共 ${users?.total ?? 0} 人）`}>
          {users && users.items.length > 0 ? (
            <Table
              headers={["用户", "登录方式", "邮箱", "状态", "注册时间", "操作"]}
              rows={users.items.map((u) => [
                u.display_name || u.provider_id, u.provider, u.email || "—",
                <StatusPill key="s" text={u.status === "active" ? "正常" : "禁用"} />,
                u.created_at.slice(0, 19).replace("T", " "),
                <Btn key="op" kind="subtle" onClick={() => toggleFrontUser(u)}>{u.status === "active" ? "禁用" : "启用"}</Btn>,
              ])}
            />
          ) : <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">暂无注册用户。</p>}
          {users ? <Pager page={users.page} pages={users.pages} total={users.total} onPage={setPage} /> : null}
        </Section>
      )}
      <Section title="登录配置状态">
        <Table
          headers={["登录方式", "配置状态", "说明"]}
          rows={[
            ["Google OAuth", <StatusPill key="a" text="见服务端环境变量" />, "需 GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET，见 docs/OAUTH.md"],
            ["Telegram 登录", <StatusPill key="b" text="见服务端环境变量" />, "需 TELEGRAM_BOT_TOKEN / TELEGRAM_BOT_ID，见 docs/OAUTH.md"],
          ]}
        />
      </Section>
      <p className="mt-4 text-sm text-zinc-400">密钥只放服务端环境变量，绝不写入前端代码或提交到仓库。</p>
    </div>
  );
}
