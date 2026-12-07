"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, Btn, Err, Field } from "../client";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

/** Cloudflare Turnstile widget 全局类型（与 ReviewSection 同款显式渲染模式）。 */
declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string;
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        },
      ) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

/** /admin/login — 管理员登录（独立页，不动前台 /[locale]/login）。支持 MFA 第二步。 */
export default function AdminLoginPage() {
  const t = getAdminDict(resolveAdminLocale()).login;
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
  // Turnstile 人机验证：仅服务端两 key 配齐时启用，未配置时不渲染、流程不变。
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileBoxRef = useRef<HTMLDivElement>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    api<{ setupNeeded: boolean }>("/api/admin/setup")
      .then((d) => setSetupNeeded(d.setupNeeded))
      .catch(() => undefined);
    api<{ configured: boolean; siteKey: string | null }>("/api/admin/auth/turnstile")
      .then((d) => {
        if (d.configured && d.siteKey) setTurnstileSiteKey(d.siteKey);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!turnstileSiteKey) return;
    const render = () => {
      const w = window.turnstile;
      const box = turnstileBoxRef.current;
      if (!w || !box || turnstileWidgetIdRef.current) return;
      turnstileWidgetIdRef.current = w.render(box, {
        sitekey: turnstileSiteKey,
        callback: (token: string) => setTurnstileToken(token),
        "expired-callback": () => setTurnstileToken(null),
        "error-callback": () => setTurnstileToken(null),
      });
    };
    if (window.turnstile) {
      render();
      return;
    }
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.defer = true;
    s.onload = render;
    document.head.appendChild(s);
    return () => {
      const w = window.turnstile;
      if (w && turnstileWidgetIdRef.current) {
        try {
          w.remove(turnstileWidgetIdRef.current);
        } catch {
          // 卸载失败不阻塞页面。
        }
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [turnstileSiteKey]);

  function resetTurnstile() {
    const w = window.turnstile;
    if (w && turnstileWidgetIdRef.current) {
      try {
        w.reset(turnstileWidgetIdRef.current);
      } catch {
        // 重置失败不阻塞。
      }
    }
    setTurnstileToken(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (turnstileSiteKey && !turnstileToken) {
      setErr(t.humanVerificationRequired);
      return;
    }
    setBusy(true);
    try {
      const d = await api<{ user?: unknown; mfaRequired?: boolean; mfaToken?: string; mfaSetupRequired?: boolean }>("/api/admin/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, ...(turnstileToken ? { turnstileToken } : {}) }),
      });
      if (d.mfaRequired && d.mfaToken) {
        setMfaToken(d.mfaToken);
        setCode("");
      } else if (d.mfaSetupRequired) {
        // 超级管理员未绑定 MFA：会话已建立，去设置页绑定。
        router.replace("/admin/settings");
      } else {
        router.replace("/admin");
      }
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : t.loginFailed);
      resetTurnstile();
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
      setErr(e2 instanceof Error ? e2.message : t.mfaVerifyFailed);
    } finally {
      setBusy(false);
    }
  }

  if (mfaToken) {
    return (
      <div className="mx-auto max-w-md px-4">
        <h2 className="text-2xl font-bold">{t.mfaTitle}</h2>
        <p className="mt-1 text-sm text-zinc-400">
          {t.mfaAccount} <span className="break-all">{email}</span> {t.mfaDescMain}
          {useRecovery ? t.mfaDescRecovery : t.mfaDescCode}
        </p>
        <form onSubmit={submitMfa} className="mt-6 space-y-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:p-6">
          <Field
            label={useRecovery ? t.mfaRecoveryLabel : t.mfaCodeLabel}
            value={code}
            onChange={setCode}
            placeholder={useRecovery ? "XXXXX-XXXXX" : "123456"}
            required
            autoComplete="one-time-code"
          />
          <Err text={err} />
          <Btn type="submit" disabled={busy} className="w-full sm:w-auto">
            {busy ? t.mfaVerifying : t.mfaVerifySubmit}
          </Btn>
        </form>
        <p className="mt-4 text-sm text-zinc-500">
          <button
            type="button"
            className="text-[#7cc4ff] underline"
            onClick={() => { setUseRecovery(!useRecovery); setCode(""); setErr(""); }}
          >
            {useRecovery ? (<>{<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>}{" "}{t.mfaUseCode}</>) : t.mfaUseRecovery}
          </button>
          {" · "}
          <button
            type="button"
            className="text-[#7cc4ff] underline"
            onClick={() => { setMfaToken(""); setCode(""); setErr(""); setUseRecovery(false); }}
          >
            {t.mfaBackToLogin}
          </button>
        </p>
        <p className="mt-2 text-xs text-zinc-500">{t.mfaTokenNote}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4">
      <h2 className="text-2xl font-bold">{t.title}</h2>
      <p className="mt-1 text-sm text-zinc-400">{t.intro}</p>
      <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border border-zinc-800 bg-[#111a30] p-5 sm:p-6">
        <Field label={t.emailLabel} value={email} onChange={setEmail} type="email" required />
        <Field label={t.passwordLabel} value={password} onChange={setPassword} type="password" required />
        {turnstileSiteKey ? (
          <div>
            <div ref={turnstileBoxRef} />
            <p className="mt-1 text-xs text-zinc-500">{t.turnstileHint}</p>
          </div>
        ) : null}
        <Err text={err} />
        <Btn type="submit" disabled={busy} className="w-full sm:w-auto">
          {busy ? t.loginBusy : t.loginSubmit}
        </Btn>
      </form>
      {setupNeeded ? (
        <p className="mt-4 text-sm text-amber-200">
          {t.setupNeededPrefix} <Link href="/admin/setup" className="text-[#7cc4ff] underline">{t.setupLink}</Link>{t.setupNeededSuffix}
        </p>
      ) : null}
      <p className="mt-4 text-sm text-zinc-500">
        <Link href="/" className="text-[#7cc4ff] underline">{<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>}{" "}{t.backToSite}</Link>
      </p>
    </div>
  );
}
