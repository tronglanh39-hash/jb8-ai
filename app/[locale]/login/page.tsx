import Link from "next/link";
import { getDictionary } from "@/lib/i18n";
import { asLocale } from "../layout";

// 独立登录页：Google OAuth 与 Telegram 登录按钮。
// 登录入口只出现在这里（及 Header 导航链接），不在首页主视觉放登录表单。
// 真实授权需后端配置，见 docs/OAUTH.md；Google 与 Telegram 账号不自动合并，
// 绑定 / 解绑需用户主动确认。

type Dict = Record<string, unknown>;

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
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  const dict = (await getDictionary(locale)) as unknown as Dict;

  return (
    <div className="mx-auto w-full max-w-md min-w-0 px-4 py-16 sm:px-6">
      <div className="card text-center">
        <p className="text-3xl font-bold text-slate-100">
          JB8.ai{" "}
          <span className="text-[#7cc4ff]" aria-hidden="true">
            ✦
          </span>
        </p>
        <h1 className="mt-4 text-xl font-semibold text-slate-100">{t(dict, "login.title", "登录 JB8.ai")}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          使用以下任一方式登录。真实授权需完成后端配置（见 docs/OAUTH.md）。
        </p>

        <div className="mt-8 flex flex-col gap-3">
          <Link href="/api/auth/google" className="btn-primary w-full">
            {t(dict, "login.google", "使用 Google 登录")}
          </Link>
          <Link href="/api/auth/telegram" className="btn-ghost w-full">
            {t(dict, "login.telegram", "使用 Telegram 登录")}
          </Link>
        </div>

        <p className="mt-6 text-xs leading-relaxed text-slate-500">
          Google 账号与 Telegram 账号不会自动合并；如需绑定同一用户中心账号，
          请登录后在“用户中心 → 账号安全”中主动确认绑定。
        </p>
        <p className="mt-4 text-xs">
          <Link href={`/${locale}`} className="text-[#7cc4ff] hover:underline">
            <span className="dir-arrow" aria-hidden="true">←</span> 返回首页
          </Link>
        </p>
      </div>
    </div>
  );
}
