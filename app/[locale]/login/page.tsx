import Link from "next/link";
import type { Metadata } from "next";
import Logo from "@/components/Logo";
import { AuthForms } from "../account/client";
import { getDictionary, type Dictionary } from "@/lib/i18n";
import { getAccountLabels } from "@/lib/account-strings";
import { getDb } from "@/lib/d1";
import { getSiteTexts } from "@/lib/site-config";
import { getOAuthProviderStatus } from "@/lib/oauth-providers";
import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/i18n";
import { getSessionUser } from "@/lib/community";
import { pageSeo, pickSeoCopy } from "@/lib/seo";
import { asLocale } from "../layout";

// 独立登录页：邮箱登录/注册表单 + Google OAuth 与 Telegram 登录按钮。
// F1（N01）：按钮不再写死 disabled——按服务端环境变量实时判断：
// 已配置（GOOGLE_CLIENT_ID+SECRET / TELEGRAM_BOT_TOKEN+BOT_ID 齐全）时
// 按钮可用，点按跳转真实授权地址（/api/auth/google、/api/auth/telegram）；
// 未配置时按钮禁用并诚实标注“未配置”，不模拟成功、不说明密钥细节。
// 回调仍待实现（见 docs/OAUTH.md：目前返回 501），按钮可用只代表
// “已配置到可跳转真实授权页”。Google 与 Telegram 账号不自动合并，
// 绑定 / 解绑需用户主动确认。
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
  const orDivider = ov("auth", "login_or_divider", t(dict, "login.orDivider", "Or use one of the following"));
  const noMergeNote = ov("auth", "login_no_merge_note", t(dict, "login.noMergeNote", "Google and Telegram accounts are not merged automatically. To link them to the same user center account, sign in and confirm the link under “User Center → Account security”."));
  const backHome = ov("auth", "login_back_home", t(dict, "login.backHome", "Back to home"));
  // OAuth 按钮可用性只读服务端环境变量（见 lib/oauth-providers.ts），
  // 不向浏览器暴露任何密钥；未配置时按钮禁用并标注“未配置”。
  const oauth = getOAuthProviderStatus();
  const oauthNotConfigured = ov("auth", "oauth_not_configured", t(dict, "login.oauthNotConfigured", "Not configured"));

  return (
    <div className="mx-auto w-full max-w-md min-w-0 px-4 py-16 sm:px-6">
      <div className="card text-center">
        <div className="flex justify-center">
          <Logo size={44} />
        </div>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">{intro}</p>

        <div className="mt-6 text-left">
          <AuthForms labels={labels} loginTitle={loginTitle} registerTitle={registerTitle} oauth={oauth} />
        </div>

        <div className="my-6 flex items-center gap-3 text-xs text-slate-500">
          <span className="h-px flex-1 bg-white/10" />
          {orDivider}
          <span className="h-px flex-1 bg-white/10" />
        </div>

        <div className="flex flex-col gap-3">
          {oauth.google ? (
            <Link href="/api/auth/google" className="btn-primary min-h-11 w-full">
              {t(dict, "login.google", "Continue with Google")}
            </Link>
          ) : (
            <button type="button" disabled title={oauthNotConfigured} className="btn-primary min-h-11 w-full cursor-not-allowed opacity-50">
              {t(dict, "login.google", "Continue with Google")} · {oauthNotConfigured}
            </button>
          )}
          {oauth.telegram ? (
            <Link href="/api/auth/telegram" className="btn-ghost min-h-11 w-full">
              {t(dict, "login.telegram", "Continue with Telegram")}
            </Link>
          ) : (
            <button type="button" disabled title={oauthNotConfigured} className="btn-ghost min-h-11 w-full cursor-not-allowed opacity-50">
              {t(dict, "login.telegram", "Continue with Telegram")} · {oauthNotConfigured}
            </button>
          )}
        </div>

        <p className="mt-6 text-xs leading-relaxed text-slate-500">{noMergeNote}</p>
        <p className="mt-4 text-xs">
          <Link href={`/${locale}`} className="inline-block py-2 text-[#7cc4ff] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7cc4ff]">
            <span className="dir-arrow" aria-hidden="true">←</span> {backHome}
          </Link>
        </p>
      </div>
    </div>
  );
}
