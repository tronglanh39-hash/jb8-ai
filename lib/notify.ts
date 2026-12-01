/**
 * JB8.ai — 站内通知本地化（F2，G7 + N09，2026-11-28）。
 *
 * 背景：此前管理动作通知（封禁/积分/等级/审核/举报/评论）全部在调用处
 * 写死中文标题/正文，非中文用户也收到中文；后台无手动发送入口。
 *
 * 口径（与 lib/user-auth.ts localizedNotifText 的四种系统通知一致）：
 * - 收件人语言取 `users.locale`（注册/登录时记录的最近一次语言；
 *   空 = 未知，按 zh-CN 兜底，与旧行为一致，历史中文通知保持原样）。
 * - 管理动作通知用本文件的 zh/en 双语模板：zh 用户拿中文，en 用户拿
 *   英文；其他 7 种语言暂无模板时回退英文，并在正文末尾标注
 *   "[English version — translation for {locale} is not available yet]"，
 *   绝不悄悄把中文发给非中文用户。ko/ja/ar/th/es/fr 模板待翻译组补齐
 *   后按同一结构追加（本文件即模板唯一来源，调用处不再手写中文）。
 * - 手动发送（POST /api/admin/notifications）由管理员逐语言提供标题/
 *   正文：某语言缺译时同样回退英文并标注；英文本身缺失时不发送该用户，
 *   计入 fallback 统计并在返回中说明。
 * - 每条通知的实际使用语言写进 `notifications.locale`（migration-032；
 *   旧库无该列时回退到无列写入，不阻塞发送）。
 */
import { getDictionary, isLocale, LOCALES, type Locale } from "./i18n";
import { newId, nowIso, type D1Like } from "./d1";

export const NOTIF_LOCALES = LOCALES;

/** 缺译回退英文时追加到正文末尾的标注（英文写就，各语言用户都能看懂）。 */
export function fallbackNote(locale: string): string {
  return `[English version — translation for ${locale} is not available yet]`;
}

export interface LocalizedNotif {
  title: string;
  body: string;
  /** 实际使用的语言。 */
  locale: string;
  /** 是否经过缺译回退（true = 请求语言无译文，用了英文）。 */
  fallback: boolean;
}

/**
 * 从逐语言标题/正文映射里按用户语言取值。
 * 优先级：请求语言 → en（缺译回退，标注）→ zh-CN → 任意已有语言。
 * 要求至少有一种语言的标题与正文，否则返回 null（调用方不发送）。
 */
export function localizeNotifText(
  titles: Record<string, string>,
  bodies: Record<string, string>,
  locale: string,
): LocalizedNotif | null {
  const want = isLocale(locale) ? locale : "zh-CN";
  const pick = (map: Record<string, string>): { text: string; loc: string } | null => {
    if (map[want]?.trim()) return { text: map[want].trim(), loc: want };
    if (map.en?.trim()) return { text: map.en.trim(), loc: "en" };
    if (map["zh-CN"]?.trim()) return { text: map["zh-CN"].trim(), loc: "zh-CN" };
    for (const l of LOCALES) {
      if (map[l]?.trim()) return { text: map[l].trim(), loc: l };
    }
    return null;
  };
  const title = pick(titles);
  const body = pick(bodies);
  if (!title || !body) return null;
  const fallback = title.loc !== want || body.loc !== want;
  const used = title.loc;
  const note = fallback && used === "en" ? `\n${fallbackNote(want)}` : "";
  return { title: title.text, body: body.text + note, locale: used, fallback };
}

/** 读收件人的语言（users.locale；列不存在的旧库返回 ""，调用方按中文兜底）。 */
export async function resolveRecipientLocale(db: D1Like, userId: string): Promise<string> {
  if (!userId) return "";
  try {
    const row = await db
      .prepare("SELECT locale FROM users WHERE id = ?")
      .bind(userId)
      .first<{ locale: string | null }>();
    const loc = (row?.locale ?? "").trim();
    return isLocale(loc) ? loc : "";
  } catch {
    return "";
  }
}

/** 把语言写回 users.locale（注册/登录时调用；列不存在的旧库静默跳过）。 */
export async function rememberUserLocale(db: D1Like, userId: string, locale: string): Promise<void> {
  if (!userId || !isLocale(locale)) return;
  try {
    await db.prepare("UPDATE users SET locale = ? WHERE id = ?").bind(locale, userId).run();
  } catch {
    // 旧库无 locale 列：不阻塞注册/登录。
  }
}

/* ---------------- 管理动作通知模板（zh/en；其余语言回退英文并标注） ---------------- */

export type NotifTemplateKey =
  | "ban"
  | "unban"
  | "points_add"
  | "points_deduct"
  | "level_manual"
  | "level_auto"
  | "level_up"
  | "moderation_approved"
  | "moderation_hidden"
  | "moderation_deleted"
  | "moderation_edited"
  | "recommended"
  | "report_upheld"
  | "comment_new"
  | "deletion_approved"
  | "deletion_rejected";

type Template = { title: string; body: string };
type TemplateParams = Record<string, string | number>;

function render(t: string, p: TemplateParams): string {
  return t.replace(/\{(\w+)\}/g, (_, k: string) => String(p[k] ?? ""));
}

/**
 * 模板中文文案与此前调用处手写中文一字不差（现有测试锁定中文标题，
 * 见 tests/community.test.ts），英文为新增翻译。
 * 占位符：reason 原因、expires 到期说明、amount 分值、level 等级、
 * name 等级名、points 累计积分、postTitle 帖子标题、penalty 扣分、
 * commenter 评论者。
 */
export const NOTIF_TEMPLATES: Record<NotifTemplateKey, { zh: Template; en: Template }> = {
  ban: {
    zh: { title: "你的账号已被封禁", body: "封禁原因：{reason}。{expires}如有异议请联系管理员申诉。" },
    en: { title: "Your account has been banned", body: "Ban reason: {reason}. {expires}If you disagree, please contact an administrator to appeal." },
  },
  unban: {
    zh: { title: "你的账号封禁已解除", body: "封禁已解除，你可以重新登录与发帖。" },
    en: { title: "Your account ban has been lifted", body: "The ban has been lifted. You can sign in and post again." },
  },
  points_add: {
    zh: { title: "管理员为你加了 {amount} 积分", body: "原因：{reason}。" },
    en: { title: "An administrator added {amount} points to you", body: "Reason: {reason}." },
  },
  points_deduct: {
    zh: { title: "管理员扣除了 {amount} 积分", body: "原因：{reason}。" },
    en: { title: "An administrator deducted {amount} points from you", body: "Reason: {reason}." },
  },
  level_manual: {
    zh: { title: "你的等级已调整为 V{level}", body: "原因：{reason}。{demotedNote}" },
    en: { title: "Your level has been set to V{level}", body: "Reason: {reason}. {demotedNote}" },
  },
  level_auto: {
    zh: { title: "你的等级已恢复自动", body: "原因：{reason}。当前等级 V{level}（{name}）。" },
    en: { title: "Your level is automatic again", body: "Reason: {reason}. Your current level is V{level} ({name})." },
  },
  level_up: {
    zh: { title: "恭喜升级到 V{level}", body: "你的累计积分已达到 {points}，等级提升为 V{level}（{name}）。" },
    en: { title: "Congratulations — you reached V{level}", body: "Your total points reached {points}, and your level is now V{level} ({name})." },
  },
  moderation_approved: {
    zh: { title: "你的帖子已通过审核", body: "「{postTitle}」已发布。" },
    en: { title: "Your post passed review", body: "“{postTitle}” has been published." },
  },
  moderation_hidden: {
    zh: { title: "你的帖子已被下架", body: "「{postTitle}」因违规被下架，原因：{reason}，已扣 {penalty} 积分。" },
    en: { title: "Your post has been taken down", body: "“{postTitle}” was taken down for a violation. Reason: {reason}. {penalty} points deducted." },
  },
  moderation_deleted: {
    zh: { title: "你的帖子已被删除", body: "「{postTitle}」已被管理员删除，原因：{reason}。" },
    en: { title: "Your post has been deleted", body: "“{postTitle}” was deleted by an administrator. Reason: {reason}." },
  },
  moderation_edited: {
    zh: { title: "你的帖子已被管理员编辑", body: "「{postTitle}」已被管理员编辑，原因：{reason}。" },
    en: { title: "Your post was edited by an administrator", body: "“{postTitle}” was edited by an administrator. Reason: {reason}." },
  },
  recommended: {
    zh: { title: "你的帖子被推荐到首页", body: "「{postTitle}」被推荐到首页，获得 {points} 积分。" },
    en: { title: "Your post was featured on the homepage", body: "“{postTitle}” was featured on the homepage and earned you {points} points." },
  },
  report_upheld: {
    zh: { title: "你的内容被举报成立", body: "「{postTitle}」被举报成立，已扣 {penalty} 积分。" },
    en: { title: "A report against your content was upheld", body: "“{postTitle}” was reported and the report was upheld. {penalty} points deducted." },
  },
  comment_new: {
    zh: { title: "你的帖子有新评论", body: "{commenter} 评论了「{postTitle}」" },
    en: { title: "Your post has a new comment", body: "{commenter} commented on “{postTitle}”" },
  },
  // F2 N16：注销申请处理结果通知。
  deletion_approved: {
    zh: { title: "你的注销申请已通过", body: "你的账号注销申请已通过审核，账号已停用。如有疑问请联系管理员。{note}" },
    en: { title: "Your account deletion request has been approved", body: "Your account deletion request has been approved and your account has been disabled. Contact an administrator if you have any questions. {note}" },
  },
  deletion_rejected: {
    zh: { title: "你的注销申请未通过", body: "你的账号注销申请未通过审核，账号可继续正常使用。{note}" },
    en: { title: "Your account deletion request was not approved", body: "Your account deletion request was not approved. Your account remains active. {note}" },
  },
};

/** 降级时的附加说明（level_manual 模板的 {demotedNote}，分语言）。 */
const DEMOTED_NOTE: Record<"zh" | "en", string> = {
  zh: "降级后对应特权（含 V5+ 发帖免审）已失去。",
  en: "Privileges for the previous level (including V5+ posting without review) have been removed.",
};

/**
 * 按模板给指定用户发一条本地化通知。
 * 收件人语言未知（users.locale 为空）时按 zh-CN 发（与旧行为一致）；
 * 已知语言无模板时回退英文并标注。返回实际使用的语言与是否回退。
 */
export async function notifyUserTemplated(
  db: D1Like,
  userId: string,
  type: string,
  key: NotifTemplateKey,
  params: TemplateParams,
  link = "",
): Promise<LocalizedNotif | null> {
  if (!userId) return null;
  const locale = (await resolveRecipientLocale(db, userId)) || "zh-CN";
  const tpl = NOTIF_TEMPLATES[key];
  // 降级附加说明与到期说明等语言相关参数须按模板语言分别渲染（不能先按
  // 收件人语言渲染中文再回退英文，否则英文正文里会混入中文）。
  // 调用方可传 `{key}_zh` / `{key}_en` 分别指定两种语言的文案。
  const pZh: TemplateParams = { ...params };
  const pEn: TemplateParams = { ...params };
  for (const [k, v] of Object.entries(params)) {
    if (k.endsWith("_zh")) pZh[k.slice(0, -3)] = v;
    if (k.endsWith("_en")) pEn[k.slice(0, -3)] = v;
  }
  if (key === "level_manual") {
    const demoted = params.demoted === "1" || params.demoted === 1;
    pZh.demotedNote = demoted ? DEMOTED_NOTE.zh : "";
    pEn.demotedNote = demoted ? DEMOTED_NOTE.en : "";
  }
  const titles = { "zh-CN": render(tpl.zh.title, pZh), en: render(tpl.en.title, pEn) };
  const bodies = { "zh-CN": render(tpl.zh.body, pZh), en: render(tpl.en.body, pEn) };
  // 调用方可直接覆盖标题（如降级时中文标题为“已降至”而非“已调整为”）。
  if (typeof params.title_zh === "string" && params.title_zh) titles["zh-CN"] = params.title_zh;
  if (typeof params.title_en === "string" && params.title_en) titles.en = params.title_en;
  const text = localizeNotifText(titles, bodies, locale);
  if (!text) return null;
  await insertNotification(db, { userId, type, title: text.title, body: text.body, link, locale: text.locale });
  return text;
}

/** 写 notifications 行（带 locale；旧库无列时回退无列写入）。 */
export async function insertNotification(
  db: D1Like,
  input: { userId: string; type: string; title: string; body?: string; link?: string; locale?: string },
): Promise<string> {
  const id = newId("notif");
  const locale = input.locale && isLocale(input.locale) ? input.locale : "";
  try {
    await db
      .prepare("INSERT INTO notifications (id, user_id, type, title, body, link, locale, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)")
      .bind(id, input.userId, input.type, input.title, input.body ?? "", input.link ?? "", locale, nowIso())
      .run();
  } catch {
    await db
      .prepare("INSERT INTO notifications (id, user_id, type, title, body, link, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)")
      .bind(id, input.userId, input.type, input.title, input.body ?? "", input.link ?? "", nowIso())
      .run();
  }
  return id;
}

/**
 * 手动发送的标题/正文映射校验：至少须有 zh-CN 或 en；返回清洗后的映射
 *（只保留 9 语言键、去空值）。管理员在后台逐语言填写，缺译语言走回退。
 */
export function cleanLocaleMap(v: unknown): Record<string, string> {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if ((LOCALES as readonly string[]).includes(k) && typeof val === "string" && val.trim()) {
      out[k] = val.trim();
    }
  }
  return out;
}

/** 词典里 notifications.* 十语言是否齐全（供测试与后台自查，不改写词典）。 */
export async function checkNotifDictionary(): Promise<Record<Locale, string[]>> {
  const missing: Record<Locale, string[]> = {} as Record<Locale, string[]>;
  const keys = ["welcomeTitle", "welcomeBody", "newSessionTitle", "newSessionBody", "passwordChangedTitle", "passwordChangedBody", "deleteRequestTitle", "deleteRequestBody"];
  for (const loc of LOCALES) {
    const dict = (await getDictionary(loc)) as unknown as Record<string, Record<string, string> | undefined>;
    const group = dict.notifications ?? {};
    missing[loc] = keys.filter((k) => typeof group[k] !== "string" || !group[k]);
  }
  return missing;
}
