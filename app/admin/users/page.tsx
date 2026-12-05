"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api, Btn, Err, Field, Ok, Pager, SelectField, useDirtyGuard, useErr, type PageData } from "../client";
import { Card, PageHead, Section, StatusPill, Table, EmptyState, ErrorState } from "../ui";
import { DonutChart, LineChart } from "../charts";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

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
/** 角色枚举值（types.ts / D1 口径）；展示名走词典顶层 roles 区。 */
const ROLE_VALUES = ["super_admin", "operator", "ad_operator", "editor", "analyst"];

/** 用户与登录：管理员账号 CRUD（仅 super_admin）+ 前台注册用户只读/启停 + 封禁记录 + 登录历史 + 注销申请受理（F2 N16）。 */
export default function AdminUsersPage() {
  const adminLocale = resolveAdminLocale();
  // 词典取自模块级常量 ADMIN_I18N，同一语言下引用恒定；useMemo 让 React Compiler
  // 认可 t/roles 的稳定性，否则 useCallback 依赖 t.loadFailed 会报 preserve-manual-memoization。
  const t = useMemo(() => getAdminDict(adminLocale).users, [adminLocale]);
  const roles = useMemo(() => getAdminDict(adminLocale).roles, [adminLocale]);
  const roleLabel = (v: string) => roles[v] ?? v;
  const roleOptions = ROLE_VALUES.map((value) => ({ value, label: roleLabel(value) }));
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
  const { guard, discardDialog } = useDirtyGuard(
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
    if (action === "approve" && !window.confirm(t.confirmApproveDeletion(r.email))) return;
    const saved = await run(() => api(`/api/admin/deletion-requests/${r.id}/resolve`, {
      method: "POST",
      body: JSON.stringify({ action, note: resolveNote.trim() || undefined }),
    }));
    if (!saved) return;
    setOkMsg(action === "approve" ? t.okDeletionApproved(r.email) : t.okDeletionRejected(r.email));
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
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [page, t.loadFailed]);
  const loadUsers = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    setUsers(null);
    try {
      setUsers(await api<PageData<FrontUser>>(`/api/admin/users?kind=user&page=${page}&limit=20`));
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [page, t.loadFailed]);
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
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
      setBans(null);
    } finally {
      setLoading(false);
    }
  }, [t.loadFailed]);
  const loadLoginLogs = useCallback(async () => {
    setLoginLogsErr("");
    try {
      setLoginLogs(await api<PageData<LoginLog>>(`/api/admin/audit?q=admin.login&entity=admin_users&page=1&limit=10`));
    } catch (e) {
      setLoginLogsErr(e instanceof Error ? e.message : t.loadFailed);
      setLoginLogs(null);
    } finally {
      setLoading(false);
    }
  }, [t.loadFailed]);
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
    setOkMsg(t.okAdminCreated);
    setForm({ email: "", display_name: "", password: "", role: "operator" });
    setShowForm(false);
    await loadAdmins();
  }

  async function setRole(u: AdminUser, role: string) {
    if (!window.confirm(t.confirmSetRole(u.email, roleLabel(role)))) return;
    await run(async () => {
      await api(`/api/admin/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ role }) });
      setOkMsg(t.okSetRole(u.email, roleLabel(role)));
      await loadAdmins();
    });
  }

  async function setStatus(u: AdminUser, status: string) {
    if (!window.confirm(status === "active" ? t.confirmEnableAdmin(u.email) : t.confirmDisableAdmin(u.email))) return;
    await run(async () => {
      await api(`/api/admin/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      setOkMsg(t.okSetStatus(u.email, status === "active"));
      await loadAdmins();
    });
  }

  async function submitReset(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    const pw = resetForm.password;
    if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) {
      setErr(t.errPasswordWeak);
      return;
    }
    if (pw !== resetForm.confirm) {
      setErr(t.errPasswordMismatch);
      return;
    }
    await run(async () => {
      await api(`/api/admin/users/${resetTarget.id}`, { method: "PATCH", body: JSON.stringify({ password: pw }) });
      setOkMsg(t.okPasswordReset(resetTarget.email));
      setResetTarget(null);
      setResetForm({ password: "", confirm: "" });
      await loadAdmins();
    });
  }

  async function revokeMfa(u: AdminUser) {
    if (!window.confirm(t.confirmRevokeMfa(u.email))) return;
    await run(async () => {
      await api(`/api/admin/users/${u.id}/mfa/revoke`, { method: "POST", body: JSON.stringify({ confirm: true }) });
      setOkMsg(t.okMfaRevoked(u.email));
      await loadAdmins();
    });
  }

  async function revokeSessions(u: AdminUser) {
    if (!window.confirm(t.confirmRevokeSessions(u.email))) return;
    await run(async () => {
      const d = await api<{ revokedSessions: number }>(`/api/admin/users/${u.id}/sessions/revoke`, { method: "POST" });
      setOkMsg(t.okSessionsRevoked(u.email, d.revokedSessions));
      await loadAdmins();
    });
  }

  async function deleteAdmin(u: AdminUser) {
    if (!window.confirm(t.confirmDeleteAdmin(u.email))) return;
    await run(async () => {
      await api(`/api/admin/users/${u.id}`, { method: "DELETE" });
      setOkMsg(t.okAdminDeleted);
      await loadAdmins();
    });
  }

  async function toggleFrontUser(u: FrontUser) {
    const name = u.display_name || u.email || u.id;
    if (!window.confirm(u.status === "active" ? t.confirmDisableFrontUser(name) : t.confirmEnableFrontUser(name))) return;
    await run(async () => {
      await api(`/api/admin/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ kind: "user", status: u.status === "active" ? "disabled" : "active" }) });
      setOkMsg(t.okFrontUserUpdated);
      await loadUsers();
    });
  }

  return (
    <div>
      <PageHead title={t.pageTitle} intro={t.pageIntro} />
      <div className="mt-4 flex flex-wrap gap-2">
        <Btn kind={tab === "admin" ? "primary" : "subtle"} onClick={() => guard(() => { setTab("admin"); setPage(1); })}>{t.tabAdmin}</Btn>
        <Btn kind={tab === "user" ? "primary" : "subtle"} onClick={() => guard(() => { setTab("user"); setPage(1); })}>{t.tabUser}</Btn>
        <Btn kind={tab === "bans" ? "primary" : "subtle"} onClick={() => guard(() => { setTab("bans"); setPage(1); })}>{t.tabBans}</Btn>
        <Btn kind={tab === "deletion" ? "primary" : "subtle"} onClick={() => guard(() => { setTab("deletion"); setPage(1); })}>{t.tabDeletion}</Btn>
      </div>
      <Err text={err} />
      <Ok text={okMsg} />
      {discardDialog}

      {tab === "admin" ? (
        <>
          <div className="mt-6"><Btn onClick={() => setShowForm(true)}>{t.addAdminBtn}</Btn></div>
          {showForm ? (
            <form onSubmit={createAdmin} className="mt-6 grid gap-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:grid-cols-2">
              <Field label={t.formEmail} value={form.email} onChange={(v) => setForm({ ...form, email: v })} type="email" required />
              <Field label={t.formDisplayName} value={form.display_name} onChange={(v) => setForm({ ...form, display_name: v })} required />
              <Field label={t.formInitPassword} value={form.password} onChange={(v) => setForm({ ...form, password: v })} type="password" required />
              <SelectField label={t.formRole} value={form.role} onChange={(v) => setForm({ ...form, role: v })} options={roleOptions} />
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">{t.createBtn}</Btn>
                <Btn kind="ghost" onClick={() => guard(() => setShowForm(false))}>{t.cancelBtn}</Btn>
              </div>
            </form>
          ) : null}
          {resetTarget ? (
            <form onSubmit={submitReset} className="mt-6 grid gap-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:grid-cols-2">
              <h3 className="text-base font-semibold text-white sm:col-span-2">{t.resetTitle(resetTarget.email)}</h3>
              <Field label={t.resetNewPassword} value={resetForm.password} onChange={(v) => setResetForm({ ...resetForm, password: v })} type="password" required autoComplete="new-password" />
              <Field label={t.resetConfirmPassword} value={resetForm.confirm} onChange={(v) => setResetForm({ ...resetForm, confirm: v })} type="password" required autoComplete="new-password" />
              <p className="text-xs leading-relaxed text-zinc-500 sm:col-span-2">{t.resetNote}</p>
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">{t.confirmResetBtn}</Btn>
                <Btn kind="ghost" onClick={() => guard(() => { setResetTarget(null); setResetForm({ password: "", confirm: "" }); })}>{t.cancelBtn}</Btn>
              </div>
            </form>
          ) : null}
          <Section title={(loading || loadErr) ? t.sectionAdmins : t.sectionAdminsCount(admins?.total ?? 0)}>
            {loading ? (
              <Table headers={[t.formEmail, t.colName, t.formRole, t.colStatus, t.colMfa, t.colLastLogin, t.colActions]} rows={[]} loading />
            ) : loadErr ? (
              <ErrorState text={loadErr} onRetry={() => void loadAdmins()} />
            ) : admins && admins.items.length > 0 ? (
              <Table
                headers={[t.formEmail, t.colName, t.formRole, t.colStatus, t.colMfa, t.colLastLogin, t.colActions]}
                rows={admins.items.map((u) => [
                  u.email, u.display_name,
                  <select
                    key="r"
                    value={u.role}
                    onChange={(e) => setRole(u, e.target.value)}
                    className="rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1 text-sm text-zinc-100"
                  >
                    {roleOptions.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>,
                  <StatusPill key="s" text={u.status === "active" ? t.statusEnabled : t.statusDisabled} />,
                  <StatusPill key="m" text={u.mfa_enabled ? t.mfaBound : t.mfaUnbound} tone={u.mfa_enabled ? "green" : "zinc"} />,
                  u.last_login_at ? u.last_login_at.slice(0, 19).replace("T", " ") : "—",
                  <span key="op" className="flex flex-wrap gap-2">
                    <Btn kind="subtle" onClick={() => setStatus(u, u.status === "active" ? "disabled" : "active")}>
                      {u.status === "active" ? t.statusDisabled : t.statusEnabled}
                    </Btn>
                    <Btn kind="subtle" onClick={() => { setResetTarget(u); setResetForm({ password: "", confirm: "" }); }}>{t.resetPasswordBtn}</Btn>
                    {u.mfa_enabled ? (
                      <Btn kind="subtle" onClick={() => void revokeMfa(u)}>{t.revokeMfaBtn}</Btn>
                    ) : null}
                    <Btn kind="subtle" onClick={() => void revokeSessions(u)}>{t.revokeSessionsBtn}</Btn>
                    <Btn kind="danger" onClick={() => deleteAdmin(u)}>{t.deleteBtn}</Btn>
                  </span>,
                ])}
              />
            ) : <EmptyState title={t.emptyAdminsTitle} desc={t.emptyAdminsDesc} />}
          </Section>
          {admins ? <Pager page={admins.page} pages={admins.pages} total={admins.total} onPage={setPage} /> : null}
        </>
      ) : tab === "user" ? (
        <>
          {users?.stats ? (
            <div className="mt-6 grid gap-4 lg:grid-cols-3">
              <Card className="p-5">
                <h3 className="font-semibold text-white">{t.trendTitle}</h3>
                <p className="mt-0.5 text-xs text-zinc-500">{t.trendSource}</p>
                <div className="mt-4">
                  <LineChart
                    series={[{ label: t.newUsersLabel, values: users.stats.daily.map((d) => d.n), color: "#7C5CFF" }]}
                    labels={users.stats.daily.map((d) => d.date.slice(5))}
                    height={150}
                  />
                </div>
              </Card>
              <Card className="p-5">
                <h3 className="font-semibold text-white">{t.providerTitle}</h3>
                <p className="mt-0.5 text-xs text-zinc-500">{t.providerSource}</p>
                <div className="mt-4">
                  <DonutChart
                    data={users.stats.byProvider.map((p) => ({ label: t.providerLabels[p.provider] ?? p.provider, value: p.n }))}
                    size={160}
                    thickness={24}
                    centerLabel={t.donutCenterUsers}
                  />
                </div>
              </Card>
              <Card className="p-5">
                <h3 className="font-semibold text-white">{t.statusTitle}</h3>
                <p className="mt-0.5 text-xs text-zinc-500">{t.statusSource}</p>
                <div className="mt-4">
                  <DonutChart
                    data={users.stats.byStatus.map((s) => ({ label: s.status === "active" ? t.userStatusNormal : s.status === "disabled" ? t.statusDisabled : s.status, value: s.n }))}
                    size={160}
                    thickness={24}
                    centerLabel={t.donutCenterUsers}
                  />
                </div>
              </Card>
            </div>
          ) : null}
          <Section title={(loading || loadErr) ? t.tabUser : t.sectionUsersCount(users?.total ?? 0)}>
          {loading ? (
            <Table headers={[t.colUser, t.colLoginMethod, t.formEmail, t.colStatus, t.colRegisteredAt, t.colActions]} rows={[]} loading />
          ) : loadErr ? (
            <ErrorState text={loadErr} onRetry={() => void loadUsers()} />
          ) : users && users.items.length > 0 ? (
            <Table
              headers={[t.colUser, t.colLoginMethod, t.formEmail, t.colStatus, t.colRegisteredAt, t.colActions]}
              rows={users.items.map((u) => [
                u.display_name || u.provider_id, u.provider, u.email || "—",
                <StatusPill key="s" text={u.status === "active" ? t.userStatusNormal : t.statusDisabled} />,
                u.created_at.slice(0, 19).replace("T", " "),
                <Btn key="op" kind="subtle" onClick={() => toggleFrontUser(u)}>{u.status === "active" ? t.statusDisabled : t.statusEnabled}</Btn>,
              ])}
            />
          ) : <EmptyState title={t.emptyUsersTitle} desc={t.emptyUsersDesc} />}
          {users ? <Pager page={users.page} pages={users.pages} total={users.total} onPage={setPage} /> : null}
        </Section>
        </>
      ) : null}
      {tab === "admin" ? (
        <>
      <Section title={t.loginConfigTitle} desc={t.loginConfigDesc}>
        <Table
          headers={[t.colLoginMethod, t.colConfigStatus, t.colDesc]}
          rows={[
            [t.googleOAuth, <StatusPill key="a" text={providers?.google.configured ? t.configured : t.notConfigured} tone={providers?.google.configured ? "green" : "zinc"} />, providers?.google.configured ? t.googleConfiguredDesc : t.googleNotConfiguredDesc],
            [t.telegramLogin, <StatusPill key="b" text={providers?.telegram.configured ? t.configured : t.notConfigured} tone={providers?.telegram.configured ? "green" : "zinc"} />, providers?.telegram.configured ? t.telegramConfiguredDesc : t.telegramNotConfiguredDesc],
            [t.emailPassword, <StatusPill key="c" text={t.emailEnabled} />, t.emailDesc],
          ]}
        />
      </Section>
      <Section title={t.loginHistoryTitle} desc={t.loginHistoryDesc}>
        {loginLogsErr ? (
          <ErrorState text={loginLogsErr} onRetry={() => void loadLoginLogs()} />
        ) : loginLogs === null ? (
          <Table headers={[t.colTime, t.colAccount, t.colIp]} rows={[]} loading />
        ) : loginLogs.items.length > 0 ? (
          <Table
            headers={[t.colTime, t.colAccount, t.colIp]}
            rows={loginLogs.items.map((l) => [l.created_at.slice(0, 19).replace("T", " "), l.actor_email, l.ip || "—"])}
          />
        ) : (
          <EmptyState title={t.emptyLoginTitle} desc={t.emptyLoginDesc} />
        )}
      </Section>
        </>
      ) : null}
      {tab === "deletion" ? (
        <>
          <div className="mt-6 flex flex-wrap items-end gap-3">
            <div className="w-44">
              <SelectField label={t.colStatus} value={delStatus} onChange={(v) => { setDelStatus(v); setPage(1); }}
                options={[
                  { value: "pending", label: t.delStatusLabels.pending },
                  { value: "approved", label: t.delStatusLabels.approved },
                  { value: "rejected", label: t.delStatusLabels.rejected },
                ]} />
            </div>
          </div>
          {delErr ? <ErrorState text={delErr} onRetry={() => void loadDeletion()} /> : (
          <Section title={delLoading ? t.tabDeletion : t.sectionDeletionsCount(delReqs?.total ?? 0)} desc={t.sectionDeletionsDesc}>
            {delLoading ? (
              <Table headers={[t.colAppliedAt, t.colUser, t.colDelReason, t.colStatus, t.colProcessed, t.colActions]} rows={[]} loading />
            ) : delReqs && delReqs.items.length > 0 ? (
              <Table
                headers={[t.colAppliedAt, t.colUser, t.colDelReason, t.colStatus, t.colProcessed, t.colActions]}
                rows={delReqs.items.map((r) => [
                  r.created_at.slice(0, 19).replace("T", " "),
                  <span key="u">{r.display_name || "—"}<span className="block text-xs text-zinc-500">{r.email}</span><span className="block text-xs text-zinc-500">{t.accountStatusPrefix}{r.user_status ?? "—"}</span></span>,
                  <span key="r" className="block max-w-64">{r.reason || "—"}</span>,
                  <StatusPill key="s" text={t.delStatusLabels[r.status] ?? r.status} tone={r.status === "pending" ? "gold" : undefined} />,
                  r.status === "pending" ? "—" : <span key="p">{r.processed_at ? r.processed_at.slice(0, 19).replace("T", " ") : "—"}<span className="block text-xs text-zinc-500">{r.processed_by_email || ""}{r.note ? ` · ${r.note}` : ""}</span></span>,
                  r.status === "pending" ? (
                    <Btn key="op" kind="subtle" onClick={() => { setResolving(r); setResolveNote(""); }}>{t.processBtn}</Btn>
                  ) : "—",
                ])}
              />
            ) : delReqs ? <EmptyState title={t.emptyDeletionTitle} desc={t.emptyDeletionDesc} /> : null}
          </Section>
          )}
          {delReqs ? <Pager page={delReqs.page} pages={delReqs.pages} total={delReqs.total} onPage={setPage} /> : null}
          {resolving ? (
            <form onSubmit={(e) => { e.preventDefault(); void resolveDeletion(resolving, "approve"); }} className="mt-6 grid gap-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:grid-cols-2">
              <h3 className="text-base font-semibold text-white sm:col-span-2">{t.resolveTitle(resolving.email)}</h3>
              <p className="text-sm text-zinc-400 sm:col-span-2">{t.resolveReasonPrefix}{resolving.reason || "—"}</p>
              <div className="sm:col-span-2">
                <Field label={t.resolveNoteLabel} value={resolveNote} onChange={setResolveNote} placeholder={t.resolveNotePlaceholder} />
              </div>
              <div className="flex gap-2 sm:col-span-2">
                <Btn type="submit">{t.approveBtn}</Btn>
                <Btn kind="subtle" onClick={() => void resolveDeletion(resolving, "reject")}>{t.rejectBtn}</Btn>
                <Btn kind="ghost" onClick={() => guard(() => { setResolving(null); setResolveNote(""); })}>{t.cancelBtn}</Btn>
              </div>
            </form>
          ) : null}
        </>
      ) : null}
      {tab === "bans" ? (
        <>
          {loading ? (
            <>
              <Section title={t.bansUserTitle} desc={t.bansUserDesc}>
                <Table headers={[t.colUserId, t.colReason, t.colExpires, t.colStatus, t.colOperator]} rows={[]} loading />
              </Section>
              <Section title={t.bansIpTitle} desc={t.bansIpDesc}>
                <Table headers={[t.colIpHash, t.colReason, t.colExpires, t.colStatus, t.colOperator]} rows={[]} loading />
              </Section>
            </>
          ) : loadErr ? (
            <div className="mt-6">
              <ErrorState text={loadErr} onRetry={() => void loadBans()} />
            </div>
          ) : (
            <>
              <Section title={t.bansUserCount(bans?.userBans.length ?? 0)} desc={t.bansUserDesc}>
                {bans && bans.userBans.length > 0 ? (
                  <Table
                    headers={[t.colUserId, t.colReason, t.colExpires, t.colStatus, t.colOperator]}
                    rows={bans.userBans.map((b) => [b.user_id ?? "—", <span key="r" className="block max-w-64 truncate">{b.reason}</span>, b.expires_at ? b.expires_at.slice(0, 19).replace("T", " ") : t.permanent, <StatusPill key="s" text={b.revoked_at ? t.banRevoked : t.banActive} />, b.created_by || "—"])}
                  />
                ) : (
                  <EmptyState title={t.emptyUserBansTitle} desc={t.emptyUserBansDesc} />
                )}
              </Section>
              <Section title={t.bansIpCount(bans?.ipBans.length ?? 0)} desc={t.bansIpDesc}>
                {bans && bans.ipBans.length > 0 ? (
                  <Table
                    headers={[t.colIpHash, t.colReason, t.colExpires, t.colStatus, t.colOperator]}
                    rows={bans.ipBans.map((b) => [String(b.ip_hash ?? "").slice(0, 16) + "…", <span key="r" className="block max-w-64 truncate">{b.reason}</span>, b.expires_at ? b.expires_at.slice(0, 19).replace("T", " ") : t.permanent, <StatusPill key="s" text={b.revoked_at ? t.banRevoked : t.banActive} />, b.created_by || "—"])}
                  />
                ) : (
                  <EmptyState title={t.emptyIpBansTitle} desc={t.emptyIpBansDesc} />
                )}
              </Section>
            </>
          )}
        </>
      ) : null}
      <p className="mt-4 text-sm text-zinc-400">{t.footerNote}</p>
    </div>
  );
}
