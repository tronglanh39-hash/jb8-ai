import Link from "next/link";
import { asLocale } from "../layout";

// 用户中心：资料 / 安全 / 收藏 / 投稿 / 评论 / 浏览记录 / 语言偏好各一卡片。
// 未登录提示“请先登录”；以下为静态占位内容并标注演示数据，
// 真实数据待后端鉴权与用户数据接口接通后替换。

const DEMO = {
  profile: { name: "演示用户", email: "demo@example.com", joined: "2026-01-01" },
  favorites: ["Binance", "Uniswap", "BC.GAME"],
  submissions: [{ title: "演示趣站投稿", status: "审核中" }],
  comments: [{ text: "这是一条演示评论。", target: "演示资讯" }],
  history: ["Binance", "演示趣站", "演示资讯"],
};

const CARDS = [
  {
    key: "profile",
    title: "个人资料",
    lines: [`昵称：${DEMO.profile.name}`, `邮箱：${DEMO.profile.email}`, `注册：${DEMO.profile.joined}`],
  },
  {
    key: "security",
    title: "账号安全",
    lines: ["Google 登录：未绑定", "Telegram 登录：未绑定", "绑定 / 解绑需主动确认，不自动合并账号"],
  },
  {
    key: "favorites",
    title: "我的收藏",
    lines: DEMO.favorites.map((f) => `· ${f}`),
  },
  {
    key: "submissions",
    title: "我的投稿",
    lines: DEMO.submissions.map((s) => `· ${s.title}（${s.status}）`),
  },
  {
    key: "comments",
    title: "我的评论",
    lines: DEMO.comments.map((c) => `· ${c.text} —— ${c.target}`),
  },
  {
    key: "history",
    title: "浏览记录",
    lines: DEMO.history.map((h) => `· ${h}`),
  },
  {
    key: "language",
    title: "语言偏好",
    lines: ["当前语言：跟随页面语言", "可在顶部导航切换 9 种语言"],
  },
] as const;

export default async function AccountPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-100">用户中心</h1>

      <div
        role="alert"
        className="mt-4 rounded-2xl border border-[#7cc4ff]/30 bg-[#7cc4ff]/10 px-4 py-3 text-sm text-sky-200"
      >
        请先登录后查看你的真实用户数据。
        <Link href={`/${locale}/login`} className="ml-2 font-semibold underline">
          去登录
          <span className="dir-arrow" aria-hidden="true"> →</span>
        </Link>
      </div>
      <p className="mt-3 text-xs text-slate-500">
        以下卡片为静态占位内容（演示数据），待后端鉴权接通后替换为真实数据。
      </p>

      <div className="mt-6 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {CARDS.map((card) => (
          <section key={card.key} className="card">
            <h2 className="text-base font-semibold text-slate-100">
              {card.title}
            </h2>
            <span className="chip mt-2">演示数据</span>
            <ul className="mt-3 space-y-1.5 text-sm text-slate-400">
              {card.lines.map((line) => (
                <li key={line} className="break-words">
                  {line}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
