"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, Btn, Err, Ok, Field, useDirtyGuard } from "../client";
import { Skeleton } from "../ui";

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
      setErr("两次输入的密码不一致");
      return;
    }
    try {
      await api("/api/admin/setup", {
        method: "POST",
        body: JSON.stringify({ email, display_name: name, password }),
      });
      setDone("超级管理员已创建，请使用该账号登录。");
      setTimeout(() => router.replace("/admin/login"), 1200);
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "创建失败");
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-md px-4" aria-label="正在加载">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="mt-2 h-4 w-full" />
        <Skeleton className="mt-6 h-64" />
      </div>
    );
  }
  if (!needed) {
    return (
      <div className="mx-auto max-w-md px-4">
        <h2 className="text-2xl font-bold">首次建号已关闭</h2>
        <p className="mt-2 text-sm text-zinc-400">已有管理员账号，首次建号入口已关闭。如需新增管理员，请由超级管理员在“用户与登录”中创建。</p>
        <p className="mt-4 text-sm">
          <Link href="/admin/login" className="text-sky-400 underline">前往登录 →</Link>
        </p>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-md px-4">
      <h2 className="text-2xl font-bold">首次建号：创建超级管理员</h2>
      <p className="mt-1 text-sm text-zinc-400">仅在没有任何管理员账号时可用。密码至少 8 位，须同时包含字母与数字；不设默认密码。</p>
      <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:p-6">
        <Field label="邮箱" value={email} onChange={setEmail} type="email" required />
        <Field label="显示名称" value={name} onChange={setName} required />
        <Field label="密码" value={password} onChange={setPassword} type="password" required />
        <Field label="确认密码" value={confirm} onChange={setConfirm} type="password" required />
        <Err text={err} />
        <Ok text={done} />
        <Btn type="submit">创建超级管理员</Btn>
      </form>
    </div>
  );
}
