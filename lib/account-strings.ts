/**
 * JB8.ai — 用户中心客户端文案（B 组，B-01/B-02）。
 *
 * 与 lib/apps-strings.ts 同款模式：服务端页（account/page.tsx、login/page.tsx）
 * 用 `getDictionary` 取词后经 `getAccountLabels` 组装成 labels，以 props
 * 传给客户端组件（account/client.tsx 的 AuthForms / ProfileForm / …）。
 * 缺 key 时用英文兜底，永不回落中文（与 lib/i18n.ts 的回退口径一致）。
 * 第三个参数 texts（可选）是 `getSiteTexts` 的已发布行 Map：`account:<key>`
 * 的行优先于字典——后台「内容编辑 → 全站文案」可逐条覆盖用户中心文案，
 * 发布后前台立即生效（见 2026-11-26 04:04 前后台对应验收）。
 * 通知类型标签复用字典已有的 notifications.type*（审计 B-01：不要重复造轮子）。
 * 认证错误文案复用 lib/auth-errors.ts 的 AUTH_ERROR_MESSAGES（与 API 路由
 * 同一份表，单源头；`docs/i18n-patch-b.json` 不再重复写 errors 组）。
 * `{date}` / `{views}` / `{likes}` / `{rating}` / `{platform}` 为模板占位符，由 `fmt` 替换。
 */
import { fmt } from "./apps-strings";
import { AUTH_ERROR_CODES, AUTH_ERROR_MESSAGES, type AuthErrorCode } from "./auth-errors";
import type { Dictionary, Locale } from "./i18n";
import type { SiteTextMap } from "./site-config";

export interface AccountLabels {
  locale: Locale;
  title: string;
  loginTitle: string;
  registerTitle: string;
  loginRequired: string;
  goLogin: string;
  registeredOn: string;
  profile: string;
  security: string;
  sessions: string;
  notifications: string;
  myPosts: string;
  myComments: string;
  myFavorites: string;
  myRatings: string;
  browseHistory: string;
  deleteAccount: string;
  emailLoginEnabled: string;
  googleLoginUnavailable: string;
  telegramLoginUnavailable: string;
  googleLoginConfigured: string;
  telegramLoginConfigured: string;
  bindGoogle: string;
  bindTelegram: string;
  oauthNotConfigured: string;
  oauthAvailable: string;
  oauthPartial: string;
  /** 积分 / 等级 / 签到（F1，N02）：用户中心新增展示区。 */
  pointsLevel: string;
  pointsTotal: string;
  pointsAvailable: string;
  level: string;
  levelLine: string;
  nextLevel: string;
  maxLevel: string;
  checkinStreakLabel: string;
  checkinStreak: string;
  checkedInToday: string;
  checkinToday: string;
  nextCheckinRewardLabel: string;
  nextCheckinReward: string;
  goCheckin: string;
  sessionNote: string;
  noPosts: string;
  noComments: string;
  noFavorites: string;
  favoritesNote: string;
  noRatings: string;
  deleteNote: string;
  postStats: string;
  ratingStars: string;
  emailLoginTab: string;
  emailRegisterTab: string;
  nicknamePh: string;
  emailPh: string;
  passwordPh: string;
  loginBtn: string;
  registerBtn: string;
  submitting: string;
  googleBtn: string;
  telegramBtn: string;
  googleUnavailable: string;
  telegramUnavailable: string;
  oauthNote: string;
  loginSuccess: string;
  registerSuccess: string;
  operationFailed: string;
  networkError: string;
  nickname: string;
  avatarUrl: string;
  bio: string;
  saveProfile: string;
  saved: string;
  saveFailed: string;
  currentPasswordPh: string;
  newPasswordPh: string;
  confirmPasswordPh: string;
  changePassword: string;
  passwordMismatch: string;
  passwordChanged: string;
  changeFailed: string;
  currentSession: string;
  otherSession: string;
  createdAt: string;
  revoked: string;
  validUntil: string;
  revoke: string;
  revokeAll: string;
  revokedAll: string;
  revokeFailed: string;
  notifNote: string;
  recentNotifs: string;
  markAllRead: string;
  noNotifs: string;
  toggleFailed: string;
  toggleNetworkError: string;
  notifTypes: Record<string, string>;
  reasonPh: string;
  confirmDelete: string;
  submitDelete: string;
  deleteSubmitted: string;
  submitFailed: string;
  logout: string;
  noHistory: string;
  clearHistory: string;
  errors: Record<AuthErrorCode, string>;
}

/** 字典取词：缺失或空值时返回英文兜底，永不返回中文。 */
function pick(dict: Dictionary, section: string, key: string, fallback: string): string {
  const value = dict[section]?.[key];
  return typeof value === "string" && value ? value : fallback;
}

export function getAccountLabels(
  dict: Dictionary,
  locale: Locale,
  texts?: SiteTextMap,
): AccountLabels {
  // 后台覆盖（2026-11-26 04:04 前后台对应验收）：site_texts 已发布行
  //（后台「内容编辑 → 全站文案 → account」页，键与字典 account 组同名）
  //优先于字典，改完发布前台立即生效；无行时走字典。login 组标题
  //（loginTitle/registerTitle）由调用方另经 ov("auth", …) 覆盖后以 props 传入。
  const over = (key: string): string | undefined => texts?.get(`account:${key}`);
  const a = (key: string, fallback: string) => over(key) ?? pick(dict, "account", key, fallback);
  const errors = {} as Record<AuthErrorCode, string>;
  for (const code of AUTH_ERROR_CODES) {
    errors[code] = AUTH_ERROR_MESSAGES[code][locale] ?? AUTH_ERROR_MESSAGES[code].en;
  }
  return {
    locale,
    title: a("title", "User Center"),
    loginTitle: pick(dict, "login", "title", "Log in to JB8.ai"),
    registerTitle: pick(dict, "login", "registerTitle", "Register for JB8.ai"),
    loginRequired: a("loginRequired", "Please sign in to view your account data."),
    goLogin: a("goLogin", "Go to sign in"),
    registeredOn: a("registeredOn", "Joined {date}"),
    profile: a("profile", "Profile"),
    security: a("security", "Account security"),
    sessions: a("sessions", "Sign-in sessions"),
    notifications: a("notifications", "Notifications"),
    myPosts: a("myPosts", "My posts"),
    myComments: a("myComments", "My comments"),
    myFavorites: a("myFavorites", "My favorites"),
    myRatings: a("myRatings", "My ratings"),
    browseHistory: a("browseHistory", "Browse history"),
    deleteAccount: a("deleteAccount", "Delete account"),
    emailLoginEnabled: a("emailLoginEnabled", "Email sign-in: enabled"),
    googleLoginUnavailable: a("googleLoginUnavailable", "Google sign-in: unavailable"),
    telegramLoginUnavailable: a("telegramLoginUnavailable", "Telegram sign-in: unavailable"),
    googleLoginConfigured: a("googleLoginConfigured", "Google sign-in: configured"),
    telegramLoginConfigured: a("telegramLoginConfigured", "Telegram sign-in: configured"),
    bindGoogle: a("bindGoogle", "Link Google account"),
    bindTelegram: a("bindTelegram", "Link Telegram account"),
    oauthNotConfigured: a("oauthNotConfigured", "Not configured"),
    oauthAvailable: a("oauthAvailable", "Google / Telegram sign-in is available."),
    oauthPartial: a("oauthPartial", "{available} sign-in is available; {missing} is not configured yet."),
    pointsLevel: a("pointsLevel", "Points & level"),
    pointsTotal: a("pointsTotal", "Total points"),
    pointsAvailable: a("pointsAvailable", "Available points"),
    level: a("level", "Level"),
    levelLine: a("levelLine", "V{level} {name} {badge}"),
    nextLevel: a("nextLevel", "Next level: V{level} ({points} points needed)"),
    maxLevel: a("maxLevel", "Highest level reached"),
    checkinStreakLabel: a("checkinStreakLabel", "Check-in streak"),
    checkinStreak: a("checkinStreak", "Check-in streak: {days} days"),
    checkedInToday: a("checkedInToday", "Checked in today"),
    checkinToday: a("checkinToday", "Not checked in today"),
    nextCheckinRewardLabel: a("nextCheckinRewardLabel", "Next check-in reward"),
    nextCheckinReward: a("nextCheckinReward", "Next check-in reward: {points} points"),
    goCheckin: a("goCheckin", "Go to check in"),
    sessionNote: a("sessionNote", "Sessions last 30 days. Changing your password or a ban revokes all sessions."),
    noPosts: a("noPosts", "No posts yet"),
    noComments: a("noComments", "No comments yet"),
    noFavorites: a("noFavorites", "No favorites yet"),
    favoritesNote: a("favoritesNote", "Favorites are posts you liked."),
    noRatings: a("noRatings", "No ratings yet"),
    deleteNote: a("deleteNote", "After you submit a deletion request, an administrator reviews it. Your account stays usable until the request is processed."),
    postStats: a("postStats", "{views} views · {likes} likes"),
    ratingStars: a("ratingStars", "{platform}: {rating} stars"),
    emailLoginTab: a("emailLoginTab", "Email sign-in"),
    emailRegisterTab: a("emailRegisterTab", "Email sign-up"),
    nicknamePh: a("nicknamePh", "Nickname (1–30 characters)"),
    emailPh: a("emailPh", "Email"),
    passwordPh: a("passwordPh", "Password (at least 8 characters, letters and numbers)"),
    loginBtn: a("loginBtn", "Sign in"),
    registerBtn: a("registerBtn", "Sign up"),
    submitting: a("submitting", "Submitting…"),
    googleBtn: pick(dict, "login", "google", "Continue with Google"),
    telegramBtn: pick(dict, "login", "telegram", "Continue with Telegram"),
    googleUnavailable: a("googleUnavailable", "Google sign-in is not available yet"),
    telegramUnavailable: a("telegramUnavailable", "Telegram sign-in is not available yet"),
    oauthNote: a("oauthNote", "Google / Telegram sign-in is not available yet; email sign-in works. After 5 failed sign-in attempts, sign-in is limited for 10 minutes."),
    loginSuccess: a("loginSuccess", "Signed in. Opening your user center…"),
    registerSuccess: a("registerSuccess", "Signed up. Opening your user center…"),
    operationFailed: a("operationFailed", "Operation failed"),
    networkError: a("networkError", "Network error. Please try again later."),
    nickname: a("nickname", "Nickname"),
    avatarUrl: a("avatarUrl", "Avatar URL (http(s) image link)"),
    bio: a("bio", "Bio (up to 500 characters)"),
    saveProfile: a("saveProfile", "Save profile"),
    saved: a("saved", "Saved"),
    saveFailed: a("saveFailed", "Save failed"),
    currentPasswordPh: a("currentPasswordPh", "Current password"),
    newPasswordPh: a("newPasswordPh", "New password (at least 8 characters, letters and numbers)"),
    confirmPasswordPh: a("confirmPasswordPh", "Confirm new password"),
    changePassword: a("changePassword", "Change password"),
    passwordMismatch: a("passwordMismatch", "The two new passwords don't match."),
    passwordChanged: a("passwordChanged", "Password changed. Sessions on other devices have been revoked."),
    changeFailed: a("changeFailed", "Failed to change password"),
    currentSession: a("currentSession", "Current session"),
    otherSession: a("otherSession", "Other session"),
    createdAt: a("createdAt", "Created {date}"),
    revoked: a("revoked", "Revoked"),
    validUntil: a("validUntil", "Valid until {date}"),
    revoke: a("revoke", "Revoke"),
    revokeAll: a("revokeAll", "Revoke all other sessions"),
    revokedAll: a("revokedAll", "All other sessions revoked"),
    revokeFailed: a("revokeFailed", "Failed to revoke"),
    notifNote: a("notifNote", "Types you turn off stop appearing in the list and in the bell's unread count. This site only sends in-site notifications, never marketing SMS or email."),
    recentNotifs: a("recentNotifs", "Recent notifications"),
    markAllRead: pick(dict, "notifications", "markAllRead", "Mark all read"),
    noNotifs: pick(dict, "notifications", "noNotifications", "No notifications yet"),
    toggleFailed: a("toggleFailed", "Failed to save the switch. Please try again."),
    toggleNetworkError: a("toggleNetworkError", "Network error. The switch was not saved."),
    notifTypes: {
      system: pick(dict, "notifications", "typeSystem", "System notification"),
      reply: pick(dict, "notifications", "typeReply", "Comment reply"),
      moderation: pick(dict, "notifications", "typeModeration", "Moderation result"),
      ban: pick(dict, "notifications", "typeBan", "Ban notice"),
      demotion: pick(dict, "notifications", "typeDemotion", "Demotion notice"),
    },
    reasonPh: a("reasonPh", "Reason for deletion (optional)"),
    confirmDelete: a("confirmDelete", "I confirm I want to submit an account deletion request (reviewed by an administrator; the account is not deleted immediately)"),
    submitDelete: a("submitDelete", "Submit deletion request"),
    deleteSubmitted: a("deleteSubmitted", "Deletion request submitted. An administrator will review it. Your account stays usable until it is processed."),
    submitFailed: a("submitFailed", "Submission failed"),
    logout: a("logout", "Sign out"),
    noHistory: a("noHistory", "No browse history yet"),
    clearHistory: a("clearHistory", "Clear browse history"),
    errors,
  };
}

export { fmt };
