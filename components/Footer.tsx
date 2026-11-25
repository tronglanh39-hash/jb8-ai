import Link from "next/link";
import { COMMUNITIES } from "@/lib/data/communities";
import type { ContentCommunity } from "@/lib/content";

// Footer（Server Component）。
// 法律链接全部指向 /{locale}/legal/*；社区行用文字按钮展示 8 个社区，
// url 为 null（未开通）时渲染为置灰不可点的文字，不伪装成已开通。
// 社区列表由 [locale]/layout 从 D1（lib/content.ts）传入；
// 未传入时回退静态种子（仅作无库兜底，种子只留在 lib/data/*）。

type Community = {
  slug: string;
  name: string;
  url: string | null;
};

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
  { slug: "about", fallback: "关于我们" },
  { slug: "terms", fallback: "服务条款" },
  { slug: "privacy", fallback: "隐私政策" },
  { slug: "risk", fallback: "风险披露" },
  { slug: "cookies", fallback: "Cookie 政策" },
  { slug: "affiliate-disclosure", fallback: "Affiliate 披露" },
  { slug: "disclaimer", fallback: "免责声明" },
] as const;

export default function Footer({
  locale,
  dict,
  communities: communitiesProp,
}: {
  locale: string;
  dict?: Dict;
  communities?: ContentCommunity[];
}) {
  const communities: Community[] =
    communitiesProp ??
    (COMMUNITIES as unknown as Community[]);
  const year = new Date().getFullYear();

  return (
    <footer className="w-full border-t border-white/10 bg-[#070d1f]">
      <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-8 md:flex-row md:justify-between">
          <div className="min-w-0 max-w-md">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo.svg" alt="JB8.ai" className="h-12 w-auto" />
            <p className="mt-2 text-lg font-bold text-slate-100">
              JB8.ai{" "}
              <span className="text-[#7cc4ff]" aria-hidden="true">
                ✦
              </span>
            </p>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              全球 Web3 综合门户：平台导航、多链浏览器、趣站分享与资讯。
            </p>
          </div>

          <nav aria-label="法律信息" className="min-w-0">
            <p className="text-sm font-semibold text-slate-200">
              {t(dict, "footer.legal", "法律信息")}
            </p>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {LEGAL_LINKS.map((item) => (
                <li key={item.slug}>
                  <Link
                    href={`/${locale}/legal/${item.slug}`}
                    className="text-slate-400 transition hover:text-white"
                  >
                    {t(dict, `footer.legal_${item.slug}`, item.fallback)}
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm">
              <Link
                href={`/${locale}/brand`}
                className="text-slate-400 transition hover:text-white"
              >
                品牌总览
              </Link>
            </p>
          </nav>
        </div>

        <div className="mt-8 border-t border-white/5 pt-6">
          <p className="text-sm font-semibold text-slate-200">
            {t(dict, "footer.community", "社区生态")}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {communities.map((c) =>
              c.url ? (
                <a
                  key={c.slug}
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="chip transition hover:border-[#7cc4ff]/60 hover:text-white"
                >
                  {c.name}
                </a>
              ) : (
                <span
                  key={c.slug}
                  className="chip cursor-not-allowed opacity-40"
                  title="未开通"
                >
                  {c.name} · 未开通
                </span>
              ),
            )}
          </div>
        </div>

        <p className="mt-8 text-xs leading-relaxed text-slate-500">
          {t(
            dict,
            "footer.risk",
            "风险提示：加密资产价格波动剧烈，投资有亏损风险，本站内容不构成投资建议；Crypto Casino 相关内容仅面向符合当地法律年龄要求（通常 18 周岁以上，部分地区 21 周岁以上）的用户，请遵守所在地区法律法规，理性参与。",
          )}
        </p>
        <p className="mt-3 text-xs text-slate-500">
          © {year} JB8.ai {t(dict, "footer.rights", "版权所有")}
        </p>
      </div>
    </footer>
  );
}
