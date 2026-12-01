import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { asLocale } from "../layout";
import Avatar from "@/components/Avatar";
import { getDb } from "@/lib/d1";
import { getSiteTexts } from "@/lib/site-config";
import { getDictionary, type Dictionary } from "@/lib/i18n";
import { brandTitle, pageSeo, pickSeoCopy, seoDict } from "@/lib/seo";
import { getAccountLabels } from "@/lib/account-strings";
import { getOAuthProviderStatus } from "@/lib/oauth-providers";
import { getAccountPointsSummary } from "@/lib/community";
import { fmt } from "@/lib/apps-strings";
import {
  NOTIF_PREFS_COOKIE, getCurrentUser, getMyContent, listNotifications,
  listUserSessions, parseNotifPrefs,
} from "@/lib/user-auth";
import {
  AuthForms, BrowseHistory, DeleteRequestForm, LogoutButton,
  NotificationSettings, PasswordForm, ProfileForm, SessionsList,
} from "./client";

// 用户中心（V3.8 P0-8，E 组）：真实数据，不再是静态占位。
// 我的帖子 / 评论 / 点赞过的帖子（收藏）/ 评分来自 D1；
// 浏览历史读浏览器本地记录（服务端无历史表，不编造）；
// F1（N01）：Google / Telegram 登录与绑定入口按服务端环境变量
// 实时判断——已配置时按钮可用（跳转真实授权地址），未配置时禁用并
// 诚实标注“未配置”；回调仍待实现（见 docs/OAUTH.md，目前返回 501）。
// F1（N02）：积分 / 等级 / 签到区读现有 user_points / user_levels /
// checkins 表与接口（lib/community.ts getAccountPointsSummary）。
// 文案（B 组 B-01/B-02）：全部走字典 account 组 + site_texts 已发布行
// 覆盖（后台「内容编辑 → 全站文案 → account」，键与字典同名），
// 经 getAccountLabels 组装后以 props 传给客户端组件；标题与错误重试
// 的 site_texts 兜底一律英文，site_texts 为空时前台也不得出现中文兜底。

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card">
      <h2 className="text-base font-semibold text-slate-100">{title}</h2>
      {children}
    </section>
  );
}

/** 用户中心元数据（P0-1）：不参与索引；标题取词典 account.title。 */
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
  const d = dict as unknown as Record<string, unknown>;
  const title = pickSeoCopy(
    texts,
    "account",
    "title",
    texts.get("account:title") ?? brandTitle(seoDict(d, "account", "title", "User Center")),
  );
  const description = pickSeoCopy(
    texts,
    "account",
    "description",
    seoDict(d, "seo", "accountDesc", "JB8.ai User Center."),
  );
  return pageSeo({ locale, path: "/account", title, description, indexable: false });
}

function Empty({ text }: { text: string }) {
  return <p className="mt-3 text-sm text-slate-500">{text}</p>;
}

export default async function AccountPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale: rawLocale } = await params;
  const locale = asLocale(rawLocale);
  const db = getDb();
  // 本次渲染只查一次 site_texts（与 layout 共用请求缓存）+ 一次字典。
  const texts = await getSiteTexts(db, locale);
  const dict = (await getDictionary(locale)) as unknown as Dictionary;
  const labels = getAccountLabels(dict, locale, texts);
  const ov = (page: string, key: string, fallback: string): string =>
    texts.get(`${page}:${key}`) ?? fallback;
  const accountTitle = ov("account", "title", labels.title);
  const loginTitle = ov("auth", "login_title", labels.loginTitle);
  const registerTitle = ov("auth", "register_title", labels.registerTitle);

  if (!db) {
    return (
      <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold text-slate-100">{accountTitle}</h1>
        <p className="mt-4 text-sm text-red-300">{ov("common", "error_retry", "Database unavailable. Please try again later.")}</p>
      </div>
    );
  }

  const session = await getCurrentUser(db);
  if (!session) {
    return (
      <div className="mx-auto w-full max-w-md min-w-0 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-bold text-slate-100">{accountTitle}</h1>
        <div role="alert" className="mt-4 rounded-2xl border border-[#7cc4ff]/30 bg-[#7cc4ff]/10 px-4 py-3 text-sm leading-relaxed text-sky-200">
          {labels.loginRequired}
          <Link href={`/${locale}/login`} className="ml-2 font-semibold text-[#7cc4ff] underline">
            {labels.goLogin}
            <span className="dir-arrow" aria-hidden="true"> →</span>
          </Link>
        </div>
        <div className="mt-6">
          <AuthForms labels={labels} loginTitle={loginTitle} registerTitle={registerTitle} oauth={getOAuthProviderStatus()} />
        </div>
      </div>
    );
  }

  const { user } = session;
  const content = await getMyContent(db, user.id, user.display_name);
  const pointsSummary = await getAccountPointsSummary(db, user.id);
  const oauth = getOAuthProviderStatus();
  const store = await cookies();
  const prefs = parseNotifPrefs(store.get(NOTIF_PREFS_COOKIE)?.value);
  const notifs = await listNotifications(db, user.id, { page: 1, limit: 10, prefs });
  const sessions = await listUserSessions(db, user.id, session.sessionId);

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-100">{accountTitle}</h1>
        <LogoutButton labels={labels} />
      </div>

      <div className="mt-6 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Section title={labels.profile}>
          <div className="mt-3 flex items-center gap-3">
            {/* B 组 2026-11-25：头像改用渐变环 Avatar（有真实头像地址时显示图片，
                否则首字母），悬停淡淡发光；不伪造在线状态。 */}
            <Avatar name={user.display_name} src={user.avatar_url} size={48} />
            <div className="min-w-0 text-sm">
              <p className="truncate font-semibold text-slate-100">{user.display_name}</p>
              <p className="truncate text-slate-400">{user.email}</p>
              <p className="text-xs text-slate-500">
                {fmt(labels.registeredOn, { date: new Date(user.created_at).toLocaleDateString(locale) })}
              </p>
            </div>
          </div>
          <ProfileForm labels={labels} displayName={user.display_name} avatarUrl={user.avatar_url} bio={user.bio} />
        </Section>

        <Section title={labels.security}>
          <ul className="mt-3 space-y-1.5 text-sm text-slate-400">
            <li>{labels.emailLoginEnabled}</li>
            {/* F1（N01）：OAuth 状态按服务端环境变量实时判断；已配置时
                显示绑定入口（跳转真实授权地址），未配置时诚实标注“未配置”。
                注意：绑定回调仍待实现（docs/OAUTH.md，目前返回 501），
                绑定流程须回调接通后才能完成；此处只提供入口，不模拟成功。
                绑定不会自动合并账号，须用户主动确认（登录页文案亦同）。 */}
            <li>
              {oauth.google ? labels.googleLoginConfigured : labels.googleLoginUnavailable}
              {oauth.google ? (
                <Link href="/api/auth/google" className="ml-2 font-semibold text-[#7cc4ff] hover:underline">
                  {labels.bindGoogle}
                </Link>
              ) : (
                <span className="ml-2 text-xs text-slate-500">（{labels.oauthNotConfigured}）</span>
              )}
            </li>
            <li>
              {oauth.telegram ? labels.telegramLoginConfigured : labels.telegramLoginUnavailable}
              {oauth.telegram ? (
                <Link href="/api/auth/telegram" className="ml-2 font-semibold text-[#7cc4ff] hover:underline">
                  {labels.bindTelegram}
                </Link>
              ) : (
                <span className="ml-2 text-xs text-slate-500">（{labels.oauthNotConfigured}）</span>
              )}
            </li>
          </ul>
          <PasswordForm labels={labels} />
        </Section>

        <Section title={labels.pointsLevel}>
          <dl className="mt-3 space-y-1.5 text-sm text-slate-300">
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-slate-400">{labels.pointsTotal}</dt>
              <dd className="font-semibold text-slate-100">{pointsSummary.pointsTotal.toLocaleString(locale)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-slate-400">{labels.pointsAvailable}</dt>
              <dd className="font-semibold text-slate-100">{pointsSummary.pointsAvailable.toLocaleString(locale)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-slate-400">{labels.level}</dt>
              <dd className="font-semibold text-slate-100">
                {fmt(labels.levelLine, { level: pointsSummary.level, name: pointsSummary.levelName, badge: pointsSummary.levelBadge })}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-slate-400">{labels.checkinStreakLabel}</dt>
              <dd className="text-slate-100">
                {fmt(labels.checkinStreak, { days: pointsSummary.streak })}
                {" · "}
                {pointsSummary.checkedInToday ? labels.checkedInToday : labels.checkinToday}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-slate-400">{labels.nextCheckinRewardLabel}</dt>
              <dd className="text-slate-100">{fmt(labels.nextCheckinReward, { points: pointsSummary.nextCheckinReward })}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-slate-500">
            {pointsSummary.nextLevel !== null && pointsSummary.nextMinPoints !== null
              ? fmt(labels.nextLevel, { level: pointsSummary.nextLevel, points: pointsSummary.nextMinPoints })
              : labels.maxLevel}
          </p>
          <p className="mt-3 text-xs">
            <Link href={`/${locale}/community`} className="text-[#7cc4ff] hover:underline">
              {labels.goCheckin}
              <span className="dir-arrow" aria-hidden="true"> →</span>
            </Link>
          </p>
        </Section>

        <Section title={labels.sessions}>
          <p className="mt-3 text-xs text-slate-500">{labels.sessionNote}</p>
          <SessionsList labels={labels} initial={sessions} />
        </Section>

        <Section title={labels.notifications}>
          <NotificationSettings
            labels={labels}
            initialPrefs={prefs}
            initialItems={notifs.items.map((n) => ({
              id: String(n.id ?? ""),
              type: String(n.type ?? ""),
              title: String(n.title ?? ""),
              body: String(n.body ?? ""),
              link: String(n.link ?? ""),
              is_read: Number(n.is_read ?? 0),
              created_at: String(n.created_at ?? ""),
            }))}
          />
        </Section>

        <Section title={labels.myPosts}>
          {content.posts.length === 0 ? (
            <Empty text={labels.noPosts} />
          ) : (
            <ul className="mt-3 space-y-1.5 text-sm text-slate-300">
              {content.posts.map((p) => (
                <li key={String(p.id)}>
                  <Link href={`/${locale}/community`} className="break-words hover:underline">
                    {String(p.title)}
                  </Link>
                  <span className="ml-2 text-xs text-slate-500">
                    {String(p.status)} ·{" "}
                    {fmt(labels.postStats, {
                      views: Number(p.views_count ?? 0).toLocaleString(locale),
                      likes: Number(p.likes_count ?? 0).toLocaleString(locale),
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={labels.myComments}>
          {content.comments.length === 0 ? (
            <Empty text={labels.noComments} />
          ) : (
            <ul className="mt-3 space-y-1.5 text-sm text-slate-300">
              {content.comments.map((c) => (
                <li key={String(c.id)}>
                  <span className="break-words">{String(c.body)}</span>
                  <span className="ml-2 text-xs text-slate-500">
                    {String((c as Record<string, unknown>).post_title ?? "")} · {String(c.status)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={labels.myFavorites}>
          {content.likedPosts.length === 0 ? (
            <Empty text={labels.noFavorites} />
          ) : (
            <ul className="mt-3 space-y-1.5 text-sm text-slate-300">
              {content.likedPosts.map((p) => (
                <li key={String(p.id)}>
                  <Link href={`/${locale}/community`} className="break-words hover:underline">
                    {String(p.title)}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-slate-500">{labels.favoritesNote}</p>
        </Section>

        <Section title={labels.myRatings}>
          {content.ratings.length === 0 ? (
            <Empty text={labels.noRatings} />
          ) : (
            <ul className="mt-3 space-y-1.5 text-sm text-slate-300">
              {content.ratings.map((r) => (
                <li key={String(r.id)}>
                  {fmt(labels.ratingStars, { platform: String(r.platform_slug), rating: Number(r.rating) })}
                  <span className="ml-2 text-xs text-slate-500">{String(r.status)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title={labels.browseHistory}>
          <BrowseHistory labels={labels} />
        </Section>

        <Section title={labels.deleteAccount}>
          <p className="mt-3 text-sm text-slate-400">{labels.deleteNote}</p>
          <DeleteRequestForm labels={labels} />
        </Section>
      </div>
    </div>
  );
}
