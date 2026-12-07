import Link from "next/link";
import type { Metadata } from "next";
import Logo from "@/components/Logo";
import { LUMINOUS_LOGO_URL } from "@/lib/brand-assets";
import { AuthForms } from "../account/client";
import { getDictionary, type Dictionary } from "@/lib/i18n";
import { getAccountLabels } from "@/lib/account-strings";
import { getDb } from "@/lib/d1";
import { getSiteTexts } from "@/lib/site-config";
import { getOAuthLoginStatus } from "@/lib/oauth-providers";
import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/i18n";
import { getSessionUser } from "@/lib/user-auth";
import { pageSeo, pickSeoCopy } from "@/lib/seo";
import { asLocale } from "../layout";

// 独立登录页：邮箱登录/注册表单 + Google OAuth 与 Telegram 登录按钮。
// F1（N01）：按钮不再写死 disabled——按服务端环境变量实时判断。
// 2026-12-02 前端 P1：回调仍返回 501（见 docs/OAUTH.md），登录入口已下线——
// 本页传给 AuthForms 的是 getOAuthLoginStatus（配置 AND 回调就绪），
// 回调接通前 Google/Telegram 按钮不渲染，只留“暂不可用”说明，
// 用户点不到 501 死路；回调落地后 OAUTH_CALLBACK_READY 一翻即恢复。
// Google 与 Telegram 账号不自动合并，绑定 / 解绑需用户主动确认。
// 文案（B 组 B-03）：说明文字、「或使用以下方式」、不合并提示、返回首页
// 全部走字典 login 组新 key（docs/i18n-patch-b.json）；表单标题继续走
// site_texts auth:login_title / auth:register_title（后台可编辑），
// 无行时用字典兜底；表单本身的 labels 由 getAccountLabels 组装后传入。

type Dict = Record<string, unknown>;

/** 登录页元数据（P0-1）：不参与索引；标题与页内登录标题同源（auth:login_title 覆盖优先）。 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  const [dict, texts] = await Promise.all([
    getDictionary(locale),
    getSiteTexts(getDb(), locale),
  ]);
  const d = dict as unknown as Dict;
  const labels = getAccountLabels(d as unknown as Dictionary, locale, texts);
  const title = pickSeoCopy(
    texts,
    "login",
    "title",
    // login.title 本身已含 JB8.ai（如“登录 JB8.ai”），不再另拼品牌后缀。
    texts.get("auth:login_title") ?? labels.loginTitle,
  );
  const description = pickSeoCopy(
    texts,
    "login",
    "description",
    texts.get("auth:login_intro") ?? t(d, "login.intro", "Sign in or sign up with email, or use one of the options below."),
  );
  return pageSeo({ locale, path: "/login", title, description, indexable: false });
}

function t(dict: Dict, path: string, fallback: string): string {
  let cur: unknown = dict;
  for (const key of path.split(".")) {
    if (cur && typeof cur === "object") cur = (cur as Dict)[key];
    else return fallback;
  }
  return typeof cur === "string" && cur ? cur : fallback;
}

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams?: Promise<{ next?: string | string[] }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  // C-1：登录回跳——社区「我的内容 / 发帖」等页对访客重定向到这里时带 ?next=，
  // 登录成功后回到原操作。next 只接受同语言本站前台路径（见 lib/i18n safeNextPath），
  // 拒绝站外/协议/反斜杠/login/admin 自身，避免开放重定向与登录循环。
  // AuthForms 登录成功后 window.location.reload()，重载后本页服务端见到
  // 会话即 redirect(next)；OAuth 回调目前 501，回跳只覆盖邮箱登录。
  const sp = searchParams ? await searchParams : {};
  const nextRaw = Array.isArray(sp.next) ? sp.next[0] : sp.next;
  const nextPath = safeNextPath(nextRaw, locale);
  if (nextPath) {
    const db = getDb();
    const user = db ? await getSessionUser(db) : null;
    if (user) redirect(nextPath);
  }
  const dict = (await getDictionary(locale)) as unknown as Dict;
  // 本次渲染只查一次 site_texts（与 layout 共用请求缓存）。
  const texts = await getSiteTexts(getDb(), locale);
  const labels = getAccountLabels(dict as unknown as Dictionary, locale, texts);
  const ov = (page: string, key: string, fallback: string): string =>
    texts.get(`${page}:${key}`) ?? fallback;
  const loginTitle = ov("auth", "login_title", labels.loginTitle);
  const registerTitle = ov("auth", "register_title", labels.registerTitle);
  // 登录页说明文案同样接受 site_texts 覆盖（后台「内容编辑 → 全站文案 → auth」，
  // 键 login_intro / login_or_divider / login_no_merge_note / login_back_home），
  // 无行时走字典 login 组。
  const intro = ov("auth", "login_intro", t(dict, "login.intro", "Sign in or sign up with email, or use one of the options below."));
  const noMergeNote = ov("auth", "login_no_merge_note", t(dict, "login.noMergeNote", "Google and Telegram accounts are not merged automatically. To link them to the same user center account, sign in and confirm the link under “User Center › Account security”."));
  const backHome = ov("auth", "login_back_home", t(dict, "login.backHome", "Back to home"));
  // OAuth 按钮可用性只读服务端环境变量与回调就绪门（见 lib/oauth-providers.ts），
  // 不向浏览器暴露任何密钥；回调未接通时入口下线，只显示“暂不可用”。
  const oauth = getOAuthLoginStatus();

  return (
    <div className="mx-auto w-full max-w-md min-w-0 px-4 py-16 sm:px-6">
      <div className="card text-center">
        <div className="flex justify-center">
          <Logo size={56} logoUrl={LUMINOUS_LOGO_URL} />
        </div>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">{intro}</p>

        <div className="mt-6 text-left">
          <AuthForms labels={labels} loginTitle={loginTitle} registerTitle={registerTitle} oauth={oauth} />
        </div>

        <p className="mt-6 text-xs leading-relaxed text-slate-500">{noMergeNote}</p>
        <p className="mt-4 text-xs">
          <Link href={`/${locale}`} className="inline-block py-2 text-[#7cc4ff] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc4ff]">
            <span className="dir-arrow" aria-hidden="true">{<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="inline-block align-[-1px]"><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>}</span> {backHome}
          </Link>
        </p>
      </div>
    </div>
  );
}
