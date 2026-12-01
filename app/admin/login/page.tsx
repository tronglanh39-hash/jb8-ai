"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, Btn, Err, Field } from "../client";

/** /admin/login — 管理员登录（独立页，不动前台 /[locale]/login）。支持 MFA 第二步。 */
export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [busy, setBusy] = useState(false);
  // MFA 第二步：密码正确且账号已启用 MFA 时进入。
  const [mfaToken, setMfaToken] = useState("");
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);

  useEffect(() => {
    api<{ setupNeeded: boolean }>("/api/admin/setup")
      .then((d) => setSetupNeeded(d.setupNeeded))
      .catch(() => undefined);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const d = await api<{ user?: unknown; mfaRequired?: boolean; mfaToken?: string }>("/api/admin/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if (d.mfaRequired && d.mfaToken) {
        setMfaToken(d.mfaToken);
        setCode("");
      } else {
        router.replace("/admin");
      }
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "登录失败");
    } finally {
      setBusy(false);
    }
  }

  async function submitMfa(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      await api("/api/admin/auth/mfa/verify", {
        method: "POST",
        body: JSON.stringify({ mfaToken, code }),
      });
      router.replace("/admin");
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "验证失败");
    } finally {
      setBusy(false);
    }
  }

  if (mfaToken) {
    return (
      <div className="mx-auto max-w-md px-4">
        <h2 className="text-2xl font-bold">两步验证</h2>
        <p className="mt-1 text-sm text-zinc-400">
          账号 <span className="break-all">{email}</span> 已启用 MFA，请输入 Authenticator App 中的 6 位验证码
          {useRecovery ? "，或使用恢复码登录" : "（或点下方链接改用恢复码）"}。
        </p>
        <form onSubmit={submitMfa} className="mt-6 space-y-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:p-6">
          <Field
            label={useRecovery ? "恢复码（格式 XXXX-XXXXX）" : "6 位验证码"}
            value={code}
            onChange={setCode}
            placeholder={useRecovery ? "XXXXX-XXXXX" : "123456"}
            required
            autoComplete="one-time-code"
          />
          <Err text={err} />
          <Btn type="submit" disabled={busy} className="w-full sm:w-auto">
            {busy ? "验证中…" : "验证并登录"}
          </Btn>
        </form>
        <p className="mt-4 text-sm text-zinc-500">
          <button
            type="button"
            className="text-[#7cc4ff] underline"
            onClick={() => { setUseRecovery(!useRecovery); setCode(""); setErr(""); }}
          >
            {useRecovery ? "← 改用 6 位验证码" : "改用恢复码登录"}
          </button>
          {" · "}
          <button
            type="button"
            className="text-[#7cc4ff] underline"
            onClick={() => { setMfaToken(""); setCode(""); setErr(""); setUseRecovery(false); }}
          >
            返回重新登录
          </button>
        </p>
        <p className="mt-2 text-xs text-zinc-500">验证 token 15 分钟内有效、仅可使用一次；恢复码使用后立即失效。</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4">
      <h2 className="text-2xl font-bold">管理员登录</h2>
      <p className="mt-1 text-sm text-zinc-400">仅管理员可进入后台；登录状态保存 7 天。已启用 MFA 的账号登录后还需输入 6 位验证码。</p>
      <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:p-6">
        <Field label="邮箱" value={email} onChange={setEmail} type="email" required />
        <Field label="密码" value={password} onChange={setPassword} type="password" required />
        <Err text={err} />
        <Btn type="submit" disabled={busy} className="w-full sm:w-auto">
          {busy ? "登录中…" : "登录"}
        </Btn>
      </form>
      {setupNeeded ? (
        <p className="mt-4 text-sm text-amber-200">
          尚未创建管理员账号，请先前往 <Link href="/admin/setup" className="text-[#7cc4ff] underline">首次建号</Link>。
        </p>
      ) : null}
      <p className="mt-4 text-sm text-zinc-500">
        <Link href="/" className="text-[#7cc4ff] underline">← 返回前台</Link>
      </p>
    </div>
  );
}
