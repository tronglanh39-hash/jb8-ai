"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, Btn, Err, Ok, Field, useDirtyGuard } from "../client";
import { Skeleton } from "../ui";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

/** /admin/setup — 仅无管理员时可用：创建首个 super_admin，之后入口关闭。 */
export default function AdminSetupPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [needed, setNeeded] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");
  const dirty = email !== "" || name !== "" || password !== "" || confirm !== "";
  const t = getAdminDict(resolveAdminLocale()).setup;
  // 建号表单无页内可丢弃跳转入口（"前往登录"仅在建号已关闭时出现），
  // 故只接 beforeunload 守卫；裸调用与 guard 模式行为一致。
  useDirtyGuard(dirty);

  useEffect(() => {
    api<{ setupNeeded: boolean }>("/api/admin/setup")
      .then((d) => setNeeded(d.setupNeeded))
      .catch((e: Error) => setErr(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setDone("");
    if (password !== confirm) {
      setErr(t.passwordMismatch);
      return;
    }
    try {
      await api("/api/admin/setup", {
        method: "POST",
        body: JSON.stringify({ email, display_name: name, password }),
      });
      setDone(t.created);
      setTimeout(() => router.replace("/admin/login"), 1200);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : t.createFailed);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-md px-4" aria-label={t.loading}>
        <Skeleton className="h-8 w-72" />
        <Skeleton className="mt-2 h-4 w-full" />
        <Skeleton className="mt-6 h-64" />
      </div>
    );
  }
  if (!needed) {
    return (
      <div className="mx-auto max-w-md px-4">
        <h2 className="text-2xl font-bold">{t.closedTitle}</h2>
        <p className="mt-2 text-sm text-zinc-400">{t.closedDesc}</p>
        <p className="mt-4 text-sm">
          <Link href="/admin/login" className="text-sky-400 underline">{t.goLogin}{" "}<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg></Link>
        </p>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-md px-4">
      <h2 className="text-2xl font-bold">{t.title}</h2>
      <p className="mt-1 text-sm text-zinc-400">{t.intro}</p>
      <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:p-6">
        <Field label={t.email} value={email} onChange={setEmail} type="email" required />
        <Field label={t.displayName} value={name} onChange={setName} required />
        <Field label={t.password} value={password} onChange={setPassword} type="password" required />
        <Field label={t.confirmPassword} value={confirm} onChange={setConfirm} type="password" required />
        <Err text={err} />
        <Ok text={done} />
        <Btn type="submit">{t.submit}</Btn>
      </form>
    </div>
  );
}
