import Link from "next/link";
import Logo from "@/components/Logo";
import type { ContentCommunity } from "@/lib/content";
import type { SiteTextMap } from "@/lib/site-config";

// Footer（Server Component）。
// 法律链接全部指向 /{locale}/legal/*。
// V3.2：删掉页脚里重复的社区区（社区入口只留首页 CommunityBar 一处）；
// 法律链接改为 2 列网格，风险提示收紧为 2 行。
// V3.8：文案全部走 locales/*.json（footer.legal_* / footer.brand / footer.tagline /
// footer.risk），兜底用英文，不再写死中文；communities 入参保留（layout 仍可传入），
// 页脚不再渲染社区区。

type Dict = Record<string, unknown>;

function t(dict: Dict | undefined, path: string, fallback: string): string {
  let cur: unknown = dict;
  for (const key of path.split(".")) {
    if (cur && typeof cur === "object") cur = (cur as Dict)[key];
    else return fallback;
  }
  return typeof cur === "string" && cur ? cur : fallback;
}

const LEGAL_LINKS = [
  { slug: "about", fallback: "About us" },
  { slug: "terms", fallback: "Terms of Service" },
  { slug: "privacy", fallback: "Privacy Policy" },
  { slug: "risk", fallback: "Risk Disclosure" },
  { slug: "cookies", fallback: "Cookie Policy" },
  { slug: "affiliate-disclosure", fallback: "Affiliate Disclosure" },
  { slug: "disclaimer", fallback: "Disclaimer" },
] as const;

export default function Footer({
  locale,
  dict,
  siteTexts,
  /** 自定义 Logo 地址（后台品牌主题）：非空时 Logo 用图片替代动态星轨。 */
  logoUrl = null,
  /** F2 N13：layout 传入的法律页标题表（含后台新增的 legal 分类文章）；
   * 未传时回退内置 7 页 + 词典文案。 */
  legalLinks,
}: {
  locale: string;
  dict?: Dict;
  communities?: ContentCommunity[];
  /** 后台文字编辑器已发布文案（layout 每渲染一次查一次 site_texts）。 */
  siteTexts?: SiteTextMap;
  logoUrl?: string | null;
  legalLinks?: { slug: string; title: string }[];
}) {
  const year = new Date().getFullYear();
  // 文案接线（2026-11-26）：
  // - footer.risk_notice → 风险提示段：词典键是 footer.riskText（catalog 键
  //   与词典键名字不同，以页面实际渲染为准），有已发布行时覆盖它；
  // - footer.copyright → 整行版权文案：页面渲染的是 `© {year} JB8.ai
  //   {footer.rights}`，rights 只是其中 "All rights reserved" 一段，
  //   故已发布行存在时整行原文照登（不与 `© … JB8.ai` 拼接，避免重复），
  //   无已发布行时保持原样。
  const riskNotice =
    siteTexts?.get("footer:risk_notice") ??
    t(
      dict,
      "footer.riskText",
      "Risk disclosure: crypto asset prices are highly volatile and you may lose money. Nothing on this site constitutes investment advice.",
    );
  const copyright = siteTexts?.get("footer:copyright");
  // 其余页脚文案（F 组 2026-11-26，G6）：site_texts footer:* 已发布行优先于字典，
  // 后台「内容编辑 → 全站文案 → 页脚」逐条覆盖；legal_affiliate_disclosure
  // 对应词典键 footer.legal_affiliate-disclosure（site_texts 键不允许连字符，
  // 故用下划线版）。无行时走字典。
  const ov = (key: string, dictPath: string, fallback: string): string =>
    siteTexts?.get(`footer:${key}`) ?? t(dict, dictPath, fallback);
  const legalKey = (slug: string): string => `legal_${slug.replace(/-/g, "_")}`;

  return (
    <footer className="w-full border-t border-white/10 bg-[#070d1f]">
      <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-6 md:flex-row md:justify-between">
          <div className="min-w-0 max-w-md">
            {/* B 组 2026-11-25：页脚改用动态星轨 Logo（与页眉/登录页同一组件，
                轨道环绕 + 星芒闪烁 + 悬停发光真实生效）；静态横版 logo.svg
                仍保留在品牌页作资产展示，favicon 仍用静态版。 */}
            <Logo size={40} logoUrl={logoUrl} />
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              {ov(
                "tagline",
                "footer.tagline",
                "Global Web3 portal: platform directory, multi-chain explorer and fun community.",
              )}
            </p>
          </div>

          <nav aria-label={ov("legal", "footer.legal", "Legal")} className="min-w-0">
            <p className="text-sm font-semibold text-slate-200">
              {ov("legal", "footer.legal", "Legal")}
            </p>
            <ul className="mt-3 grid grid-cols-2 gap-x-5 gap-y-2 text-sm">
              {legalLinks ? (
                legalLinks.map((item) => (
                  <li key={item.slug}>
                    <Link
                      href={`/${locale}/legal/${item.slug}`}
                      className="text-slate-400 transition hover:text-white"
                    >
                      {item.title}
                    </Link>
                  </li>
                ))
              ) : (
                LEGAL_LINKS.map((item) => (
                  <li key={item.slug}>
                    <Link
                      href={`/${locale}/legal/${item.slug}`}
                      className="text-slate-400 transition hover:text-white"
                    >
                      {ov(legalKey(item.slug), `footer.legal_${item.slug}`, item.fallback)}
                    </Link>
                  </li>
                ))
              )}
            </ul>
            <p className="mt-3 text-sm">
              <Link
                href={`/${locale}/brand`}
                className="text-slate-400 transition hover:text-white"
              >
                {ov("brand", "footer.brand", "Brand Overview")}
              </Link>
            </p>
          </nav>
        </div>

        <p className="mt-6 line-clamp-2 text-xs leading-relaxed text-slate-400">
          {riskNotice}
        </p>
        <p className="mt-3 text-xs text-slate-400">
          {copyright ?? (
            <>
              © {year} JB8.ai {ov("rights", "footer.rights", "All rights reserved")}
            </>
          )}
        </p>
      </div>
    </footer>
  );
}
