import { guard, ok, fail, parseBody, asStr, pageParams, pageResult, audit, newId, nowIso, revalidateHome } from "../_lib";

export const dynamic = "force-dynamic";

export const LOCALES = ["zh-CN", "zh-TW", "en", "ko", "ja", "ar", "th", "es", "fr", "ru"] as const;
export const TEXT_PAGES = ["home", "apps", "community", "explorer", "auth", "account", "footer", "common", "brand", "legal", "popup", "search"] as const;

/** 全站文案键注册表（键本身，不是假数据：DB 里没有的行即“未设置”，前台走默认文案）。
 * account:* 75 键 = 字典 account 组全量（F 组 2026-11-26，B 组 G-3）；
 * auth:login_* 4 键 = 登录页 site_texts 覆盖键（同上）；brand:* 9 键 =
 * 品牌页 site_texts 覆盖键（B 组 G-1，前台 brand/page.tsx 经 ov() 取）；
 * legal:other_pages = 法律页「其他法律页面」标题（B 组 G-4）。 */
export const TEXT_CATALOG: Array<{ page: string; key: string; label: string }> = [
  { page: "home", key: "hero_title", label: "首页主标题" },
  { page: "home", key: "hero_subtitle", label: "首页副标题" },
  { page: "home", key: "search_placeholder", label: "首页搜索框提示" },
  { page: "home", key: "partners_title", label: "Partners 模块标题" },
  { page: "home", key: "partners_subtitle", label: "Partners 模块副标题（{count} 模板）" },
  { page: "home", key: "entry_fun", label: "首页入口卡片：趣社区标题" },
  { page: "home", key: "entry_fun_desc", label: "首页入口卡片：趣社区描述" },
  { page: "home", key: "entry_apps", label: "首页入口卡片：Web3 App 标题" },
  { page: "home", key: "entry_apps_desc", label: "首页入口卡片：Web3 App 描述" },
  { page: "home", key: "rewards_title", label: "奖励精选模块标题" },
  { page: "home", key: "prices_title", label: "实时价格模块标题" },
  { page: "home", key: "official_title", label: "资讯精选模块标题" },
  { page: "home", key: "community_title", label: "社区生态模块标题" },
  { page: "home", key: "empty", label: "首页空状态文字" },
  { page: "apps", key: "title", label: "Web3 App 标题" },
  { page: "apps", key: "search_placeholder", label: "Web3 App 搜索框提示" },
  { page: "apps", key: "empty", label: "Web3 App 空状态文字" },
  { page: "community", key: "title", label: "趣社区标题" },
  { page: "community", key: "post_placeholder", label: "发帖框提示" },
  { page: "community", key: "empty", label: "趣社区空状态文字" },
  { page: "explorer", key: "search_placeholder", label: "浏览器搜索框提示" },
  { page: "explorer", key: "empty", label: "浏览器空状态文字" },
  { page: "auth", key: "login_title", label: "登录页标题" },
  { page: "auth", key: "register_title", label: "注册页标题" },
  { page: "account", key: "title", label: "用户中心标题" },
  { page: "footer", key: "copyright", label: "页脚版权" },
  { page: "footer", key: "risk_notice", label: "页脚风险提示" },
  { page: "common", key: "loading", label: "加载中提示" },
  { page: "common", key: "error_retry", label: "错误重试提示" },
  { page: "common", key: "no_data", label: "暂无数据文案" },
  { page: "account", key: "avatarUrl", label: "头像地址" },
  { page: "account", key: "bio", label: "简介" },
  { page: "account", key: "browseHistory", label: "浏览历史（标题）" },
  { page: "account", key: "changeFailed", label: "改密失败提示" },
  { page: "account", key: "changePassword", label: "修改密码（标题）" },
  { page: "account", key: "clearHistory", label: "清空浏览历史" },
  { page: "account", key: "confirmDelete", label: "注销确认勾选文案" },
  { page: "account", key: "confirmPasswordPh", label: "确认新密码输入框提示" },
  { page: "account", key: "createdAt", label: "创建于（模板）" },
  { page: "account", key: "currentPasswordPh", label: "当前密码输入框提示" },
  { page: "account", key: "currentSession", label: "当前会话" },
  { page: "account", key: "deleteAccount", label: "注销账号（标题）" },
  { page: "account", key: "deleteNote", label: "注销说明" },
  { page: "account", key: "deleteSubmitted", label: "注销已提交提示" },
  { page: "account", key: "emailLoginEnabled", label: "邮箱登录已启用" },
  { page: "account", key: "emailLoginTab", label: "邮箱登录标签" },
  { page: "account", key: "emailPh", label: "邮箱输入框提示" },
  { page: "account", key: "emailRegisterTab", label: "邮箱注册标签" },
  { page: "account", key: "favoritesNote", label: "收藏说明" },
  { page: "account", key: "goLogin", label: "去登录" },
  { page: "account", key: "googleLoginUnavailable", label: "Google 登录不可用（状态）" },
  { page: "account", key: "googleUnavailable", label: "Google 登录暂不可用提示" },
  { page: "account", key: "loginBtn", label: "登录按钮" },
  { page: "account", key: "loginRequired", label: "需登录提示" },
  { page: "account", key: "loginSuccess", label: "登录成功提示" },
  { page: "account", key: "logout", label: "退出登录" },
  { page: "account", key: "myComments", label: "我的评论" },
  { page: "account", key: "myFavorites", label: "我的收藏" },
  { page: "account", key: "myPosts", label: "我的帖子" },
  { page: "account", key: "myRatings", label: "我的评分" },
  { page: "account", key: "networkError", label: "网络错误提示" },
  { page: "account", key: "newPasswordPh", label: "新密码输入框提示" },
  { page: "account", key: "nickname", label: "昵称" },
  { page: "account", key: "nicknamePh", label: "昵称输入框提示" },
  { page: "account", key: "noComments", label: "暂无评论" },
  { page: "account", key: "noFavorites", label: "暂无收藏" },
  { page: "account", key: "noHistory", label: "暂无浏览历史" },
  { page: "account", key: "noPosts", label: "暂无帖子" },
  { page: "account", key: "noRatings", label: "暂无评分" },
  { page: "account", key: "notifNote", label: "通知类型说明" },
  { page: "account", key: "notifications", label: "通知（标题）" },
  { page: "account", key: "oauthNote", label: "OAuth 说明" },
  { page: "account", key: "operationFailed", label: "操作失败提示" },
  { page: "account", key: "otherSession", label: "其他会话" },
  { page: "account", key: "passwordChanged", label: "密码已修改提示" },
  { page: "account", key: "passwordMismatch", label: "两次密码不一致提示" },
  { page: "account", key: "passwordPh", label: "密码输入框提示" },
  { page: "account", key: "postStats", label: "帖子统计（模板）" },
  { page: "account", key: "profile", label: "资料（标题）" },
  { page: "account", key: "ratingStars", label: "评分星星（模板）" },
  { page: "account", key: "reasonPh", label: "注销原因输入框提示" },
  { page: "account", key: "recentNotifs", label: "最近通知" },
  { page: "account", key: "registerBtn", label: "注册按钮" },
  { page: "account", key: "registerSuccess", label: "注册成功提示" },
  { page: "account", key: "registeredOn", label: "加入于（模板）" },
  { page: "account", key: "revoke", label: "撤销" },
  { page: "account", key: "revokeAll", label: "撤销其他全部会话" },
  { page: "account", key: "revokeFailed", label: "撤销失败提示" },
  { page: "account", key: "revoked", label: "已撤销" },
  { page: "account", key: "revokedAll", label: "已撤销全部会话提示" },
  { page: "account", key: "saveFailed", label: "保存失败提示" },
  { page: "account", key: "saveProfile", label: "保存资料" },
  { page: "account", key: "saved", label: "已保存提示" },
  { page: "account", key: "security", label: "账号安全（标题）" },
  { page: "account", key: "sessionNote", label: "会话说明" },
  { page: "account", key: "sessions", label: "登录会话（标题）" },
  { page: "account", key: "submitDelete", label: "提交注销申请" },
  { page: "account", key: "submitFailed", label: "提交失败提示" },
  { page: "account", key: "submitting", label: "提交中" },
  { page: "account", key: "telegramLoginUnavailable", label: "Telegram 登录不可用（状态）" },
  { page: "account", key: "telegramUnavailable", label: "Telegram 登录暂不可用提示" },
  { page: "account", key: "title", label: "用户中心标题" },
  { page: "account", key: "toggleFailed", label: "开关保存失败提示" },
  { page: "account", key: "toggleNetworkError", label: "开关网络错误提示" },
  { page: "account", key: "validUntil", label: "有效期至（模板）" },
  { page: "account", key: "googleLoginConfigured", label: "Google 登录已配置（状态）" },
  { page: "account", key: "telegramLoginConfigured", label: "Telegram 登录已配置（状态）" },
  { page: "account", key: "bindGoogle", label: "绑定 Google 账号" },
  { page: "account", key: "bindTelegram", label: "绑定 Telegram 账号" },
  { page: "account", key: "oauthNotConfigured", label: "未配置" },
  { page: "account", key: "oauthAvailable", label: "OAuth 可用说明" },
  { page: "account", key: "oauthPartial", label: "OAuth 部分可用说明（模板）" },
  { page: "account", key: "pointsLevel", label: "积分与等级（标题）" },
  { page: "account", key: "pointsTotal", label: "累计积分" },
  { page: "account", key: "pointsAvailable", label: "可用积分" },
  { page: "account", key: "level", label: "等级" },
  { page: "account", key: "levelLine", label: "等级行（模板）" },
  { page: "account", key: "nextLevel", label: "下一等级（模板）" },
  { page: "account", key: "maxLevel", label: "最高等级提示" },
  { page: "account", key: "checkinStreakLabel", label: "连续签到（标题）" },
  { page: "account", key: "checkinStreak", label: "连续签到天数（模板）" },
  { page: "account", key: "checkedInToday", label: "今日已签到" },
  { page: "account", key: "checkinToday", label: "今日签到" },
  { page: "account", key: "nextCheckinRewardLabel", label: "下次签到奖励（标题）" },
  { page: "account", key: "nextCheckinReward", label: "下次签到奖励（模板）" },
  { page: "account", key: "goCheckin", label: "去签到" },
  { page: "auth", key: "login_intro", label: "登录页说明文字" },
  { page: "auth", key: "oauth_not_configured", label: "OAuth 未配置标注" },
  { page: "auth", key: "login_or_divider", label: "“或使用以下方式”分隔文案" },
  { page: "auth", key: "login_no_merge_note", label: "账号不合并提示" },
  { page: "auth", key: "login_back_home", label: "返回首页" },
  { page: "brand", key: "title", label: "品牌页标题" },
  { page: "brand", key: "intro", label: "品牌页介绍" },
  { page: "brand", key: "ownBrand", label: "自有品牌标题" },
  { page: "brand", key: "ownBrandDesc", label: "自有品牌介绍" },
  { page: "brand", key: "logoDarkAlt", label: "深色横版 Logo 说明" },
  { page: "brand", key: "logoLightAlt", label: "浅色横版 Logo 说明" },
  { page: "brand", key: "logoIconAlt", label: "独立图标说明" },
  { page: "brand", key: "faviconAlt", label: "网站图标说明" },
  { page: "brand", key: "categoryHeading", label: "分类标题（模板）" },
  { page: "legal", key: "other_pages", label: "其他法律页面" },
  { page: "footer", key: "tagline", label: "页脚标语" },
  { page: "footer", key: "legal", label: "法律栏标题" },
  { page: "footer", key: "brand", label: "品牌页链接" },
  { page: "footer", key: "rights", label: "版权所有（© 行后半段）" },
  { page: "footer", key: "legal_about", label: "法律链接：关于我们" },
  { page: "footer", key: "legal_terms", label: "法律链接：服务条款" },
  { page: "footer", key: "legal_privacy", label: "法律链接：隐私政策" },
  { page: "footer", key: "legal_risk", label: "法律链接：风险披露" },
  { page: "footer", key: "legal_cookies", label: "法律链接：Cookie 政策" },
  { page: "footer", key: "legal_affiliate_disclosure", label: "法律链接：联盟披露" },
  { page: "footer", key: "legal_disclaimer", label: "法律链接：免责声明" },
  { page: "common", key: "ad", label: "广告标注（Ad）" },
  { page: "common", key: "sponsored", label: "赞助标注（Sponsored）" },
  { page: "popup", key: "learnMore", label: "广告 CTA：了解更多" },
  { page: "search", key: "placeholder", label: "站内搜索框提示" },
];

function isValidKey(key: string): boolean {
  return /^[a-z0-9_]+$/.test(key) && key.length <= 80;
}

/**
 * GET /api/admin/texts — 文案列表（?page&locale&q&status，分页）。
 * ?format=csv 导出 CSV；?history=1&page&key 返回该条文案的审计历史（回滚用）。
 */
export async function GET(req: Request) {
  const g = await guard("translations");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const page = asStr(sp.get("page"));
  const key = asStr(sp.get("key"));
  const locale = asStr(sp.get("locale"));
  const q = asStr(sp.get("q"));
  const status = asStr(sp.get("status"));
  const format = asStr(sp.get("format"));

  if (sp.get("history") === "1" && page && key) {
    const { results } = await g.db
      .prepare(
        "SELECT id, actor_email, action, entity, entity_id, before_json, after_json, ip, created_at FROM audit_logs WHERE entity = 'site_texts' AND entity_id LIKE ? ORDER BY created_at DESC LIMIT 50",
      )
      .bind(`${page}:${key}:%`)
      .all<Record<string, unknown>>();
    return ok({ items: results });
  }

  const conds: string[] = [];
  const args: unknown[] = [];
  if (page) {
    conds.push("page = ?");
    args.push(page);
  }
  if (locale) {
    conds.push("locale = ?");
    args.push(locale);
  }
  if (status) {
    conds.push("status = ?");
    args.push(status);
  }
  if (q) {
    conds.push("(key LIKE ? OR value LIKE ?)");
    args.push(`%${q}%`, `%${q}%`);
  }
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";
  const { page: p, limit, offset } = pageParams(sp);
  const totalRow = await g.db
    .prepare(`SELECT COUNT(*) AS n FROM site_texts ${where}`)
    .bind(...args)
    .first<{ n: number }>();
  const { results } = await g.db
    .prepare(`SELECT id, page, key, locale, value, status, updated_by, updated_at FROM site_texts ${where} ORDER BY page, key, locale LIMIT ? OFFSET ?`)
    .bind(...args, limit, offset)
    .all<Record<string, unknown>>();

  if (format === "csv") {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = ["page,key,locale,value,status,updated_at", ...results.map((r) => [r.page, r.key, r.locale, r.value, r.status, r.updated_at].map(esc).join(","))].join("\n");
    return new Response(csv, {
      status: 200,
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="site-texts.csv"' },
    });
  }
  return ok({ ...pageResult(results, totalRow?.n ?? 0, p, limit), catalog: TEXT_CATALOG });
}

interface TextInput {
  page: string;
  key: string;
  locale: string;
  value: string;
  status: string;
}

function validateInput(b: Record<string, unknown>): TextInput | { error: string } {
  const page = asStr(b.page);
  const key = asStr(b.key);
  const locale = asStr(b.locale);
  const value = typeof b.value === "string" ? b.value : "";
  const status = asStr(b.status) || "draft";
  if (!(TEXT_PAGES as readonly string[]).includes(page)) return { error: `页面不合法：${page || "（空）"}，可选 ${TEXT_PAGES.join(" / ")}` };
  if (!isValidKey(key)) return { error: "文案键须为小写字母、数字或下划线（不超过 80 字符）" };
  if (!(LOCALES as readonly string[]).includes(locale)) return { error: `语言不合法：${locale || "（空）"}，可选 ${LOCALES.join(" / ")}` };
  if (value.length > 5000) return { error: "文案值不能超过 5000 字符" };
  if (status !== "draft" && status !== "published") return { error: "状态只能是 draft（草稿）或 published（已发布）" };
  return { page, key, locale, value, status };
}

/**
 * POST /api/admin/texts — 保存一条文案（草稿或发布），或批量导入 {items:[...]}。
 * 关键文案（footer.risk_notice、footer.copyright）发布须超级管理员确认：非 super_admin 只能存草稿。
 */
export async function POST(req: Request) {
  const g = await guard("translations", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const rawItems = Array.isArray(body.items) ? (body.items as Record<string, unknown>[]) : [body];
  if (rawItems.length === 0 || rawItems.length > 200) return fail("VALIDATION", "批量导入一次 1–200 条", 400);
  const inputs: TextInput[] = [];
  for (const raw of rawItems) {
    const v = validateInput(raw);
    if ("error" in v) return fail("VALIDATION", v.error, 400);
    inputs.push(v);
  }
  const { db, user } = g;
  const isSuper = user.role === "super_admin";
  const saved: Record<string, unknown>[] = [];
  for (const it of inputs) {
    const entityId = `${it.page}:${it.key}:${it.locale}`;
    const before = await db
      .prepare("SELECT id, page, key, locale, value, status FROM site_texts WHERE page = ? AND key = ? AND locale = ?")
      .bind(it.page, it.key, it.locale)
      .first<Record<string, unknown>>();
    // 关键文案发布须超级管理员：普通管理员的发布请求降级为草稿并明确告知。
    let status = it.status;
    let downgraded = false;
    if (status === "published" && !isSuper && it.page === "footer" && (it.key === "risk_notice" || it.key === "copyright")) {
      status = "draft";
      downgraded = true;
    }
    const id = before?.id ? String(before.id) : newId("txt");
    await db
      .prepare(
        "INSERT INTO site_texts (id, page, key, locale, value, status, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(page, key, locale) DO UPDATE SET value = excluded.value, status = excluded.status, updated_by = excluded.updated_by, updated_at = excluded.updated_at",
      )
      .bind(id, it.page, it.key, it.locale, it.value, status, user.email, nowIso())
      .run();
    await audit(db, user, "site_texts.update", "site_texts", entityId, before ?? null, { ...it, status }, req);
    saved.push({ id, ...it, status, downgraded });
  }
  // 已发布的文案改完立即生效：失效各语言首页与布局缓存。
  if (saved.some((s) => s.status === "published")) revalidateHome();
  return ok({ items: saved });
}

/** DELETE /api/admin/texts?page&key&locale — 删除一条文案（记审计）。 */
export async function DELETE(req: Request) {
  const g = await guard("translations", "write");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const page = asStr(sp.get("page"));
  const key = asStr(sp.get("key"));
  const locale = asStr(sp.get("locale"));
  if (!page || !isValidKey(key) || !(LOCALES as readonly string[]).includes(locale)) {
    return fail("VALIDATION", "须提供合法的 page、key、locale", 400);
  }
  const { db, user } = g;
  const before = await db
    .prepare("SELECT id, page, key, locale, value, status FROM site_texts WHERE page = ? AND key = ? AND locale = ?")
    .bind(page, key, locale)
    .first<Record<string, unknown>>();
  if (!before) return fail("NOT_FOUND", "文案不存在", 404);
  await db.prepare("DELETE FROM site_texts WHERE page = ? AND key = ? AND locale = ?").bind(page, key, locale).run();
  await audit(db, user, "site_texts.delete", "site_texts", `${page}:${key}:${locale}`, before, null, req);
  // 删掉已发布行即恢复默认文案，同样立即失效缓存。
  revalidateHome();
  return ok({ deleted: true });
}
