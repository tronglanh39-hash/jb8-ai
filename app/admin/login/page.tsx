"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, Btn, Err, Field } from "../client";

/** /admin/login — 管理员登录（独立页，不动前台 /[locale]/login）。 */
export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [busy, setBusy] = useState(false);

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
      await api("/api/admin/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      router.replace("/admin");
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "登录失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <h2 className="text-xl font-bold">管理员登录</h2>
      <p className="mt-1 text-sm text-zinc-400">仅管理员可进入后台；登录状态保存 7 天。</p>
      <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5">
        <Field label="邮箱" value={email} onChange={setEmail} type="email" required />
        <Field label="密码" value={password} onChange={setPassword} type="password" required />
        <Err text={err} />
        <Btn type="submit" disabled={busy}>
          {busy ? "登录中…" : "登录"}
        </Btn>
      </form>
      {setupNeeded ? (
        <p className="mt-4 text-sm text-amber-200">
          尚未创建管理员账号，请先前往 <Link href="/admin/setup" className="text-sky-400 underline">首次建号</Link>。
        </p>
      ) : null}
      <p className="mt-4 text-sm text-zinc-500">
        <Link href="/" className="text-sky-400 underline">← 返回前台</Link>
      </p>
    </div>
  );
}
