"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, Pager, SelectField, useDirtyGuard, useErr, type PageData } from "../client";
import { Card, PageHead, Section, StatusPill, Table, EmptyState, ErrorState } from "../ui";
import { DonutChart, LineChart } from "../charts";

interface AdminUser { id: string; email: string; display_name: string; role: string; status: string; created_at: string; last_login_at: string | null; mfa_enabled?: number | boolean }
interface FrontUser { id: string; provider: string; provider_id: string; email: string | null; display_name: string; status: string; created_at: string }
interface BanRow { id: string; user_id?: string; ip_hash?: string; reason: string; expires_at: string | null; created_by: string; created_at: string; revoked_at: string | null }
interface LoginLog { id: string; actor_email: string; action: string; ip: string; created_at: string }
interface DeletionRequest { id: string; user_id: string; email: string; reason: string; status: string; created_at: string; processed_at: string | null; processed_by: string | null; processed_by_email: string | null; note: string | null; display_name?: string | null; user_status?: string | null }
interface Providers { google: { configured: boolean; env: string[] }; telegram: { configured: boolean; env: string[] }; email: { configured: boolean } }

interface FrontUserStats {
  daily: { date: string; n: number }[];
  byProvider: { provider: string; n: number }[];
  byStatus: { status: string; n: number }[];
}
const PROVIDER_LABEL: Record<string, string> = { google: "Google", telegram: "Telegram", email: "邮箱" };
const ROLES = [
  { value: "super_admin", label: "超级管理员" },
  { value: "operator", label: "运营" },
  { value: "ad_operator", label: "广告运营" },
  { value: "editor", label: "编辑" },
  { value: "analyst", label: "分析员（只读）" },
];

/** 用户与登录：管理员账号 CRUD（仅 super_admin）+ 前台注册用户只读/启停 + 封禁记录 + 登录历史 + 注销申请受理（F2 N16）。 */
export default function AdminUsersPage() {
  const [tab, setTab] = useState<"admin" | "user" | "bans" | "deletion">("admin");
  const [admins, setAdmins] = useState<PageData<AdminUser> | null>(null);
  const [users, setUsers] = useState<(PageData<FrontUser> & { stats?: FrontUserStats }) | null>(null);
  const [bans, setBans] = useState<{ userBans: BanRow[]; ipBans: BanRow[] } | null>(null);
  const [loginLogs, setLoginLogs] = useState<PageData<LoginLog> | null>(null);
  const [providers, setProviders] = useState<Providers | null>(null);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ email: "", display_name: "", password: "", role: "operator" });
  const [showForm, setShowForm] = useState(false);  const [okMsg, setOkMsg] = useState("");
  /** 重置密码改为页面内表单（F 组 2026-11-26，G12）：不再用 window.prompt 明文输入。 */
  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [resetForm, setResetForm] = useState({ password: "", confirm: "" });
  const { err, setErr, run } = useErr();
  // F2 N16：注销申请受理（列表/查看/处理/记审计）。处理仅超级管理员。
  const [delStatus, setDelStatus] = useState("pending");
  const [delReqs, setDelReqs] = useState<PageData<DeletionRequest> | null>(null);
  const [delErr, setDelErr] = useState("");
  const [delLoading, setDelLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [loginLogsErr, setLoginLogsErr] = useState("");
  const [resolving, setResolving] = useState<DeletionRequest | null>(null);
  const [resolveNote, setResolveNote] = useState("");
  // F2 G3：未保存离开提醒（新增管理员表单、重置密码表单、注销处理备注）。
  useDirtyGuard(
    (showForm && Boolean(form.email || form.display_name || form.password)) ||
    (resetTarget !== null && Boolean(resetForm.password || resetForm.confirm)) ||
    (resolving !== null && Boolean(resolveNote)),
  );

  const loadDeletion = useCallback(async () => {
    setDelErr("");
    setDelLoading(true);
    try {
      setDelReqs(await api<PageData<DeletionRequest>>(`/api/admin/deletion-requests?status=${delStatus}&page=${page}&limit=20`));
    } catch (e) {
      setDelErr(e instanceof Error ? e.message : String(e));
      setDelReqs(null);
    } finally {
      setDelLoading(false);
    }
  }, [delStatus, page]);

  async function resolveDeletion(r: DeletionRequest, action: "approve" | "reject") {
    if (action === "approve" && !window.confirm(`确定通过 ${r.email} 的注销申请吗？通过后账号立即停用（status=disabled，不物理删号）并吊销全部登录会话，用户会收到通知。`)) return;
    const saved = await run(() => api(`/api/admin/deletion-requests/${r.id}/resolve`, {
      method: "POST",
      body: JSON.stringify({ action, note: resolveNote.trim() || undefined }),
    }));
    if (!saved) return;
    setOkMsg(action === "approve" ? `${r.email} 的注销申请已通过，账号已停用。` : `${r.email} 的注销申请已驳回，账号可继续使用。`);
    setResolving(null);
    setResolveNote("");
    await loadDeletion();
  }

  const loadAdmins = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    setAdmins(null);
    try {
      setAdmins(await api<PageData<AdminUser>>(`/api/admin/users?kind=admin&page=${page}&limit=20`));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [page]);
  const loadUsers = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    setUsers(null);
    try {
      setUsers(await api<PageData<FrontUser>>(`/api/admin/users?kind=user&page=${page}&limit=20`));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, [page]);
  const loadBans = useCallback(async () => {
    setLoadErr("");
    setLoading(true);
    try {
      const [u, i] = await Promise.all([
        api<PageData<BanRow>>("/api/admin/community/bans?kind=user&limit=100"),
        api<PageData<BanRow>>("/api/admin/community/bans?kind=ip&limit=100"),
      ]);
      setBans({ userBans: u.items, ipBans: i.items });
    } catch (e) {
      // /api/admin/community/bans 已交付（GET 导出存在，GET 永不返回 404），404 分支已死，故不再区分。
      setLoadErr(e instanceof Error ? e.message : "加载失败");
      setBans(null);
    } finally {
      setLoading(false);
    }
  }, []);
  const loadLoginLogs = useCallback(async () => {
    setLoginLogsErr("");
    try {
      setLoginLogs(await api<PageData<LoginLog>>("/api/admin/audit?q=admin.login&entity=admin_users&page=1&limit=10"));
    } catch (e) {
      setLoginLogsErr(e instanceof Error ? e.message : "加载失败");
      setLoginLogs(null);
    }
  }, []);
  const loadProviders = useCallback(async () => {
    try {
      setProviders(await api<Providers>("/api/admin/auth/providers"));
    } catch {
      setProviders(null); // 读不到时按未配置显示，不阻塞本页
    }
  }, []);

  useEffect(() => {
    if (tab === "admin") {
      run(loadAdmins);
      run(loadLoginLogs);
      run(loadProviders);
    } else if (tab === "user") run(loadUsers);
    else if (tab === "deletion") run(loadDeletion);
    else run(loadBans);
  }, [tab, loadAdmins, loadUsers, loadBans, loadDeletion, loadLoginLogs, loadProviders, run]);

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

  async function submitReset(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    const pw = resetForm.password;
    if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) {
      setErr("新密码至少 8 位且须同时包含字母与数字。");
      return;
    }
    if (pw !== resetForm.confirm) {
      setErr("两次输入的新密码不一致。");
      return;
    }
    await run(async () => {
      await api(`/api/admin/users/${resetTarget.id}`, { method: "PATCH", body: JSON.stringify({ password: pw }) });
      setOkMsg(`${resetTarget.email} 密码已重置（请通过安全渠道把新密码告知对方，不要在聊天记录里明文发送）。`);
      setResetTarget(null);
      setResetForm({ password: "", confirm: "" });
      await loadAdmins();
    });
  }

  async function revokeMfa(u: AdminUser) {
    if (!window.confirm(`确定撤销 ${u.email} 的 MFA 吗？撤销后该账号恢复仅密码登录，同时吊销其全部会话（对方须重新登录）。该操作记审计日志。`)) return;
    await run(async () => {
      await api(`/api/admin/users/${u.id}/mfa/revoke`, { method: "POST", body: JSON.stringify({ confirm: true }) });
      setOkMsg(`${u.email} 的 MFA 已撤销，恢复仅密码登录；其全部会话已吊销。`);
      await loadAdmins();
    });
  }

  async function revokeSessions(u: AdminUser) {
    if (!window.confirm(`确定撤销 ${u.email} 的全部登录会话吗？对方须重新登录。该操作记审计日志。`)) return;
    await run(async () => {
      const d = await api<{ revokedSessions: number }>(`/api/admin/users/${u.id}/sessions/revoke`, { method: "POST" });
      setOkMsg(`${u.email} 的全部会话已撤销（共 ${d.revokedSessions} 个）。`);
      await loadAdmins();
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
      <div className="mt-4 flex flex-wrap gap-2">
        <Btn kind={tab === "admin" ? "primary" : "subtle"} onClick={() => { setTab("admin"); setPage(1); }}>管理员账号</Btn>
        <Btn kind={tab === "user" ? "primary" : "subtle"} onClick={() => { setTab("user"); setPage(1); }}>注册用户</Btn>
        <Btn kind={tab === "bans" ? "primary" : "subtle"} onClick={() => { setTab("bans"); setPage(1); }}>封禁记录</Btn>
        <Btn kind={tab === "deletion" ? "primary" : "subtle"} onClick={() => { setTab("deletion"); setPage(1); }}>注销申请</Btn>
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
          {resetTarget ? (
            <form onSubmit={submitReset} className="mt-6 grid gap-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:grid-cols-2">
              <h3 className="text-base font-semibold text-white sm:col-span-2">重置密码：{resetTarget.email}</h3>
              <Field label="新密码（≥8 位，含字母数字）" value={resetForm.password} onChange={(v) => setResetForm({ ...resetForm, password: v })} type="password" required autoComplete="new-password" />
              <Field label="再次输入新密码" value={resetForm.confirm} onChange={(v) => setResetForm({ ...resetForm, confirm: v })} type="password" required autoComplete="new-password" />
              <p className="text-xs leading-relaxed text-zinc-500 sm:col-span-2">密码以掩码输入，不在弹窗里明文显示；提交后记审计日志。请通过安全渠道把新密码告知对方，不要在聊天记录里明文发送。</p>
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">确认重置</Btn>
                <Btn kind="ghost" onClick={() => { setResetTarget(null); setResetForm({ password: "", confirm: "" }); }}>取消</Btn>
              </div>
            </form>
          ) : null}
          <Section title={(loading || loadErr) ? "管理员" : `管理员（共 ${admins?.total ?? 0} 人）`}>
            {loading ? (
              <Table headers={["邮箱", "名称", "角色", "状态", "MFA", "最后登录", "操作"]} rows={[]} loading />
            ) : loadErr ? (
              <ErrorState text={loadErr} onRetry={() => void loadAdmins()} />
            ) : admins && admins.items.length > 0 ? (
              <Table
                headers={["邮箱", "名称", "角色", "状态", "MFA", "最后登录", "操作"]}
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
                  <StatusPill key="m" text={u.mfa_enabled ? "已绑定" : "未绑定"} tone={u.mfa_enabled ? "green" : "zinc"} />,
                  u.last_login_at ? u.last_login_at.slice(0, 19).replace("T", " ") : "—",
                  <span key="op" className="flex flex-wrap gap-2">
                    <Btn kind="subtle" onClick={() => setStatus(u, u.status === "active" ? "disabled" : "active")}>
                      {u.status === "active" ? "禁用" : "启用"}
                    </Btn>
                    <Btn kind="subtle" onClick={() => { setResetTarget(u); setResetForm({ password: "", confirm: "" }); }}>重置密码</Btn>
                    {u.mfa_enabled ? (
                      <Btn kind="subtle" onClick={() => void revokeMfa(u)}>撤销 MFA</Btn>
                    ) : null}
                    <Btn kind="subtle" onClick={() => void revokeSessions(u)}>撤销全部会话</Btn>
                    <Btn kind="danger" onClick={() => deleteAdmin(u)}>删除</Btn>
                  </span>,
                ])}
              />
            ) : <EmptyState title="暂无管理员" desc="当前账号无权查看（仅超级管理员），或尚未创建管理员账号。" />}
          </Section>
          {admins ? <Pager page={admins.page} pages={admins.pages} total={admins.total} onPage={setPage} /> : null}
        </>
      ) : tab === "user" ? (
        <>
          {users?.stats ? (
            <div className="mt-6 grid gap-4 lg:grid-cols-3">
              <Card className="p-5">
                <h3 className="font-semibold text-white">近 30 天注册趋势</h3>
                <p className="mt-0.5 text-xs text-zinc-500">来源：users · 按 created_at 按日统计新增</p>
                <div className="mt-4">
                  <LineChart
                    series={[{ label: "新增用户", values: users.stats.daily.map((d) => d.n), color: "#7C5CFF" }]}
                    labels={users.stats.daily.map((d) => d.date.slice(5))}
                    height={150}
                  />
                </div>
              </Card>
              <Card className="p-5">
                <h3 className="font-semibold text-white">注册渠道分布</h3>
                <p className="mt-0.5 text-xs text-zinc-500">来源：users · 按 provider 分组</p>
                <div className="mt-4">
                  <DonutChart
                    data={users.stats.byProvider.map((p) => ({ label: PROVIDER_LABEL[p.provider] ?? p.provider, value: p.n }))}
                    size={160}
                    thickness={24}
                    centerLabel="用户"
                  />
                </div>
              </Card>
              <Card className="p-5">
                <h3 className="font-semibold text-white">账号状态分布</h3>
                <p className="mt-0.5 text-xs text-zinc-500">来源：users · 按 status 分组</p>
                <div className="mt-4">
                  <DonutChart
                    data={users.stats.byStatus.map((s) => ({ label: s.status === "active" ? "正常" : s.status === "disabled" ? "禁用" : s.status, value: s.n }))}
                    size={160}
                    thickness={24}
                    centerLabel="用户"
                  />
                </div>
              </Card>
            </div>
          ) : null}
          <Section title={(loading || loadErr) ? "注册用户" : `注册用户（共 ${users?.total ?? 0} 人）`}>
          {loading ? (
            <Table headers={["用户", "登录方式", "邮箱", "状态", "注册时间", "操作"]} rows={[]} loading />
          ) : loadErr ? (
            <ErrorState text={loadErr} onRetry={() => void loadUsers()} />
          ) : users && users.items.length > 0 ? (
            <Table
              headers={["用户", "登录方式", "邮箱", "状态", "注册时间", "操作"]}
              rows={users.items.map((u) => [
                u.display_name || u.provider_id, u.provider, u.email || "—",
                <StatusPill key="s" text={u.status === "active" ? "正常" : "禁用"} />,
                u.created_at.slice(0, 19).replace("T", " "),
                <Btn key="op" kind="subtle" onClick={() => toggleFrontUser(u)}>{u.status === "active" ? "禁用" : "启用"}</Btn>,
              ])}
            />
          ) : <EmptyState title="暂无注册用户" desc="还没有前台注册用户。" />}
          {users ? <Pager page={users.page} pages={users.pages} total={users.total} onPage={setPage} /> : null}
        </Section>
        </>
      ) : null}
      {tab === "admin" ? (
        <>
      <Section title="登录配置状态" desc="实时读服务端环境变量（只判断是否配置，不展示密钥值）；密钥由用户在服务端环境变量里配置。">
        <Table
          headers={["登录方式", "配置状态", "说明"]}
          rows={[
            ["Google OAuth", <StatusPill key="a" text={providers?.google.configured ? "已配置" : "未配置"} tone={providers?.google.configured ? "green" : "zinc"} />, providers?.google.configured ? "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET 已配置，前台 Google 登录可用。" : "须配置 GOOGLE_CLIENT_ID 与 GOOGLE_CLIENT_SECRET；未配置前入口明确标注“未配置”，不得模拟成功。"],
            ["Telegram 登录", <StatusPill key="b" text={providers?.telegram.configured ? "已配置" : "未配置"} tone={providers?.telegram.configured ? "green" : "zinc"} />, providers?.telegram.configured ? "TELEGRAM_BOT_TOKEN / TELEGRAM_BOT_ID 已配置，前台 Telegram 登录可用。" : "须配置 TELEGRAM_BOT_TOKEN 与 TELEGRAM_BOT_ID；未配置前入口明确标注“未配置”。"],
            ["邮箱密码", <StatusPill key="c" text="已开通" />, "邮箱注册登录已上线（PBKDF2 哈希存储）。"],
          ]}
        />
      </Section>
      <Section title="管理员登录历史（最近 10 条）" desc="来源：audit_logs · action=admin.login，含登录 IP。">
        {loginLogsErr ? (
          <ErrorState text={loginLogsErr} onRetry={() => void loadLoginLogs()} />
        ) : loginLogs === null ? (
          <Table headers={["时间", "账号", "IP"]} rows={[]} loading />
        ) : loginLogs.items.length > 0 ? (
          <Table
            headers={["时间", "账号", "IP"]}
            rows={loginLogs.items.map((l) => [l.created_at.slice(0, 19).replace("T", " "), l.actor_email, l.ip || "—"])}
          />
        ) : (
          <EmptyState title="暂无登录记录" desc="还没有管理员登录记录。" />
        )}
      </Section>
        </>
      ) : null}
      {tab === "deletion" ? (
        <>
          <div className="mt-6 flex flex-wrap items-end gap-3">
            <div className="w-44">
              <SelectField label="状态" value={delStatus} onChange={(v) => { setDelStatus(v); setPage(1); }}
                options={[
                  { value: "pending", label: "待处理" },
                  { value: "approved", label: "已通过" },
                  { value: "rejected", label: "已驳回" },
                ]} />
            </div>
          </div>
          {delErr ? <ErrorState text={delErr} onRetry={() => void loadDeletion()} /> : (
          <Section title={delLoading ? "注销申请" : `注销申请（共 ${delReqs?.total ?? 0} 条）`} desc="用户在用户中心提交注销申请后进入此处。处理仅超级管理员：通过则账号立即停用（status=disabled，不物理删号，保留审计与内容归属）并吊销全部登录会话；驳回则账号可继续使用。两种处理都会按用户语言发通知并记审计。">
            {delLoading ? (
              <Table headers={["申请时间", "用户", "注销原因", "状态", "处理", "操作"]} rows={[]} loading />
            ) : delReqs && delReqs.items.length > 0 ? (
              <Table
                headers={["申请时间", "用户", "注销原因", "状态", "处理", "操作"]}
                rows={delReqs.items.map((r) => [
                  r.created_at.slice(0, 19).replace("T", " "),
                  <span key="u">{r.display_name || "—"}<span className="block text-xs text-zinc-500">{r.email}</span><span className="block text-xs text-zinc-500">账号状态：{r.user_status ?? "—"}</span></span>,
                  <span key="r" className="block max-w-64">{r.reason || "—"}</span>,
                  <StatusPill key="s" text={r.status === "pending" ? "待处理" : r.status === "approved" ? "已通过" : "已驳回"} tone={r.status === "pending" ? "gold" : undefined} />,
                  r.status === "pending" ? "—" : <span key="p">{r.processed_at ? r.processed_at.slice(0, 19).replace("T", " ") : "—"}<span className="block text-xs text-zinc-500">{r.processed_by_email || ""}{r.note ? ` · ${r.note}` : ""}</span></span>,
                  r.status === "pending" ? (
                    <Btn key="op" kind="subtle" onClick={() => { setResolving(r); setResolveNote(""); }}>处理</Btn>
                  ) : "—",
                ])}
              />
            ) : delReqs ? <EmptyState title="暂无注销申请" desc="当前状态下没有注销申请记录；用户提交后会显示在这里。" /> : null}
          </Section>
          )}
          {delReqs ? <Pager page={delReqs.page} pages={delReqs.pages} total={delReqs.total} onPage={setPage} /> : null}
          {resolving ? (
            <form onSubmit={(e) => { e.preventDefault(); void resolveDeletion(resolving, "approve"); }} className="mt-6 grid gap-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:grid-cols-2">
              <h3 className="text-base font-semibold text-white sm:col-span-2">处理注销申请：{resolving.email}</h3>
              <p className="text-sm text-zinc-400 sm:col-span-2">原因：{resolving.reason || "—"}</p>
              <div className="sm:col-span-2">
                <Field label="处理备注（可选，写入申请与通知）" value={resolveNote} onChange={setResolveNote} placeholder="如：已核对身份，通过注销" />
              </div>
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">通过并停用账号</Btn>
                <Btn kind="subtle" onClick={() => void resolveDeletion(resolving, "reject")}>驳回申请</Btn>
                <Btn kind="ghost" onClick={() => { setResolving(null); setResolveNote(""); }}>取消</Btn>
              </div>
            </form>
          ) : null}
        </>
      ) : null}
      {tab === "bans" ? (
        <>
          {loading ? (
            <>
              <Section title="用户封禁" desc="封禁用户时立即吊销其全部登录会话；需填原因与期限，到期自动解封或手动解封。">
                <Table headers={["用户 ID", "原因", "到期", "状态", "操作人"]} rows={[]} loading />
              </Section>
              <Section title="IP 封禁" desc="IP 只存哈希，不在页面展示完整 IP；默认只封写操作，不封只读访问。">
                <Table headers={["IP 哈希", "原因", "到期", "状态", "操作人"]} rows={[]} loading />
              </Section>
            </>
          ) : loadErr ? (
            <div className="mt-6">
              <ErrorState text={loadErr} onRetry={() => void loadBans()} />
            </div>
          ) : (
            <>
              <Section title={`用户封禁（${bans?.userBans.length ?? 0} 条）`} desc="封禁用户时立即吊销其全部登录会话；需填原因与期限，到期自动解封或手动解封。">
                {bans && bans.userBans.length > 0 ? (
                  <Table
                    headers={["用户 ID", "原因", "到期", "状态", "操作人"]}
                    rows={bans.userBans.map((b) => [b.user_id ?? "—", <span key="r" className="block max-w-64 truncate">{b.reason}</span>, b.expires_at ? b.expires_at.slice(0, 19).replace("T", " ") : "永久", <StatusPill key="s" text={b.revoked_at ? "已解封" : "封禁中"} />, b.created_by || "—"])}
                  />
                ) : (
                  <EmptyState title="暂无用户封禁" desc="还没有用户封禁记录；去趣社区管理页执行封禁。" />
                )}
              </Section>
              <Section title={`IP 封禁（${bans?.ipBans.length ?? 0} 条）`} desc="IP 只存哈希，不在页面展示完整 IP；默认只封写操作，不封只读访问。">
                {bans && bans.ipBans.length > 0 ? (
                  <Table
                    headers={["IP 哈希", "原因", "到期", "状态", "操作人"]}
                    rows={bans.ipBans.map((b) => [String(b.ip_hash ?? "").slice(0, 16) + "…", <span key="r" className="block max-w-64 truncate">{b.reason}</span>, b.expires_at ? b.expires_at.slice(0, 19).replace("T", " ") : "永久", <StatusPill key="s" text={b.revoked_at ? "已解封" : "封禁中"} />, b.created_by || "—"])}
                  />
                ) : (
                  <EmptyState title="暂无 IP 封禁" desc="还没有 IP 封禁记录。" />
                )}
              </Section>
            </>
          )}
        </>
      ) : null}
      <p className="mt-4 text-sm text-zinc-400">密钥只放服务端环境变量，绝不写入前端代码或提交到仓库。</p>
    </div>
  );
}
