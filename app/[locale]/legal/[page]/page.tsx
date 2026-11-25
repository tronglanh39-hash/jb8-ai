import Link from "next/link";
import { notFound } from "next/navigation";
import { LOCALES, asLocale } from "../../layout";

// 法律页：about / terms / privacy / risk / cookies /
// affiliate-disclosure / disclaimer，通用正文，含风险提示与博彩年龄限制。
// generateStaticParams：8 语言 × 7 页面 = 56 项。

export async function generateStaticParams() {
  const pages = Object.keys(LEGAL_PAGES);
  return LOCALES.flatMap((locale) => pages.map((page) => ({ locale, page })));
}

const LEGAL_PAGES: Record<string, { title: string; body: string[] }> = {
  about: {
    title: "关于我们",
    body: [
      "JB8.ai 是全球 Web3 综合门户，汇聚 CEX、DEX 与 Crypto Casino 平台导航、多链区块链浏览器、趣站分享与资讯，并提供八大社区入口。",
      "本站致力于提供清晰、可核验的导航与内容服务：平台信息、链接与排序由后台管理，内容来源与更新时间会尽力标注；第三方平台的服务条款、费用与风险由其各自承担。",
      "如需联系我们，请通过后台配置的官方社区渠道或联系方式与我们取得联系。",
    ],
  },
  terms: {
    title: "服务条款",
    body: [
      "使用本站即表示你已阅读并同意本条款。本站提供的导航、搜索、资讯与社区内容仅供参考，不构成投资、法律或税务建议。",
      "你承诺遵守所在国家或地区的法律法规，不将本站服务用于任何非法用途；未成年用户请在监护人指导下使用。",
      "第三方平台与外链网站由其各自运营，本站对其内容、可用性与安全性不承担责任；点击外链前请自行核实域名与资质。",
      "本站可根据运营需要更新本条款，更新后继续使用即视为接受最新版本。",
    ],
  },
  privacy: {
    title: "隐私政策",
    body: [
      "本站仅在提供服务所必需的范围内收集信息，例如你主动提交的投稿内容、语言偏好与登录授权信息；不会出售你的个人信息。",
      "Google 与 Telegram 登录仅用于身份验证，授权范围以你确认的授权页面为准；账号绑定与解绑需你主动确认，不会仅凭昵称或邮箱自动合并账号。",
      "统计数据（如广告曝光、点击）以聚合形式呈现，不会用于识别个人身份。你可以随时联系我们申请查看、更正或删除你的个人信息。",
    ],
  },
  risk: {
    title: "风险披露",
    body: [
      "加密资产价格波动剧烈，可能在短时间内大幅下跌甚至归零；投资加密资产存在亏损全部本金的风险，请根据自身风险承受能力谨慎决策，切勿借贷投资。",
      "本站内容不构成任何投资建议；过往表现不代表未来收益；请在决策前自行研究并咨询持牌专业人士。",
      "Crypto Casino 相关内容仅面向符合当地法律年龄要求的用户：通常须年满 18 周岁，部分地区要求年满 21 周岁；博彩有成瘾风险，请理性参与，遵守所在地区关于博彩的法律法规，未达法定年龄或所在地区禁止者请勿参与。",
      "区块链交易不可逆，请妥善保管私钥与助记词，警惕钓鱼网站与诈骗信息。",
    ],
  },
  cookies: {
    title: "Cookie 政策",
    body: [
      "本站使用 Cookie 及类似技术保存语言偏好、登录状态等必要功能，以及用于聚合统计以改进服务。",
      "你可以通过浏览器设置拒绝或删除 Cookie，但部分功能（如保持登录、语言偏好）可能因此无法正常使用。",
      "第三方服务（如登录提供方、统计工具）可能按其自身政策设置 Cookie，详情请查阅其隐私政策。",
    ],
  },
  "affiliate-disclosure": {
    title: "Affiliate 披露",
    body: [
      "本站部分平台链接为 Affiliate 合作链接：你通过该链接注册或交易时，本站可能获得合作方支付的佣金，你无需为此支付额外费用。",
      "Affiliate 关系不影响平台的排序与介绍内容；点击量与真实注册、充值、佣金分别统计，不把点击量伪装成转化，不伪造佣金收入。",
      "真实注册、充值与佣金数据仅在合作方回传或提供报表时记录；具体合作条款以各平台官方说明为准。",
    ],
  },
  disclaimer: {
    title: "免责声明",
    body: [
      "本站内容按“现状”提供，不对准确性、完整性、及时性或适用性作任何明示或暗示保证；平台信息、价格与数据可能随时变化，请以官方渠道为准。",
      "因使用本站内容、第三方平台或外链服务而产生的任何损失，本站在法律允许的最大范围内不承担责任。",
      "本站不提供任何收益承诺；涉及加密资产与博彩的内容请结合本页“风险披露”与所在地区法律审慎判断。",
    ],
  },
};

export default async function LegalPage({
  params,
}: {
  params: Promise<{ locale: string; page: string }>;
}) {
  const { locale: rawLocale, page } = await params;
  const locale = asLocale(rawLocale);
  const entry = LEGAL_PAGES[page];
  if (!entry) notFound();

  return (
    <div className="mx-auto w-full max-w-3xl min-w-0 px-4 py-8 sm:px-6">
      <nav aria-label="面包屑" className="text-sm text-slate-500">
        <Link href={`/${locale}`} className="hover:text-slate-200">
          首页
        </Link>
        {" / "}
        <span className="text-slate-300">{entry.title}</span>
      </nav>
      <h1 className="mt-6 text-2xl font-bold text-slate-100 sm:text-3xl">
        {entry.title}
      </h1>
      <div className="mt-6 space-y-4 leading-relaxed text-slate-300">
        {entry.body.map((p) => (
          <p key={p.slice(0, 12)}>{p}</p>
        ))}
      </div>
      <div className="mt-10 border-t border-white/10 pt-6">
        <p className="text-sm font-semibold text-slate-200">其他法律页面</p>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          {Object.entries(LEGAL_PAGES).map(([slug, item]) => (
            <li key={slug}>
              <Link
                href={`/${locale}/legal/${slug}`}
                className="text-[#7cc4ff] hover:underline"
              >
                {item.title}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
