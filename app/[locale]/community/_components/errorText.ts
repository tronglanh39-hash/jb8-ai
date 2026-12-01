/**
 * 趣社区文案（C 组 2026-11-26，D-02）。
 *
 * 所有用户可见文案走字典 `community` 组（docs/i18n-patch-c.json，待并入
 * locales/*.json）；服务端父级用 buildCommunityLabels(dict, locale)
 * 取词后经 props 传给客户端组件。本文件不放业务文案，只保留中/英两套
 * fallback 字面量（与全站 t(dict, key, fallback) 的既有约定一致），
 * 字典缺 key 时中文页拿中文、英文页拿英文，永不向非中文用户漏中文。
 *
 * API 错误处理：社区接口返回 { ok:false, error:{ code, message } }，
 * message 是中文原文，绝不原样显示；一律按 error.code 取双语文案
 * （communityErrorMessage），未知 code 或无 code 时用通用失败文案。
 */
import type { Dictionary } from "@/lib/i18n";

export interface CommunityLabels {
  viewImages: string;
  categories: string;
  breadcrumb: string;
  fallback: string;
  adBadge: string;
  adClose: string;
  adImageAlt: string;
  errorDbUnavailable: string;
  errorValidation: string;
  errorUnauthenticated: string;
  errorBanned: string;
  errorIpBanned: string;
  errorRateLimited: string;
  errorNotFound: string;
  errorGeneric: string;
  submitFailed: string;
  submitFailedRetry: string;
  publishFailed: string;
  publishFailedRetry: string;
  actionNotAllowed: string;
  checkinFailed: string;
  checkinFailedRetry: string;
  tagsPlaceholder: string;
  imageTip: string;
  imageLoadFailed: string;
  pageTitle: string;
  pageSubtitle: string;
  official: string;
  newPost: string;
  mine: string;
  latest: string;
  hot: string;
  searchPh: string;
  search: string;
  noPosts: string;
  views: string;
  likes: string;
  comments: string;
  favorites: string;
  shares: string;
  bazaarNote: string;
  all: string;
  sortGroup: string;
  langFilter: string;
  langAll: string;
  langCurrent: string;
  translate: string;
  showOriginal: string;
  translatedFrom: string;
  emptyPostsGuide: string;
  emptyPostsCta: string;
  emptyLikesHint: string;
  emptyCommentsGuide: string;
  backToCommunity: string;
  featured: string;
  myContent: string;
  myPosts: string;
  myFavorites: string;
  myComments: string;
  points: string;
  totalEarned: string;
  nextLevel: string;
  maxLevel: string;
  pendingReview: string;
  published: string;
  nothingHere: string;
  dbUnavailable: string;
  loginToView: string;
  loginToPost: string;
  goLogin: string;
  newPostTitle: string;
  formTitle: string;
  formTitlePh: string;
  formCategory: string;
  formBody: string;
  postBodyPh: string;
  formTags: string;
  formImages: string;
  formPublish: string;
  formSubmittedPending: string;
  homeNotPostable: string;
  checkinTitle: string;
  checkinBtn: string;
  checkinChecked: string;
  checkinStreak: string;
  checkinDays: string;
  checkinNext: string;
  checkinPoints: string;
  checkinLogin: string;
  checkinDone: string;
  actLike: string;
  actFavorite: string;
  actFollow: string;
  actFollowing: string;
  actShare: string;
  actCopied: string;
  actReport: string;
  reportReason: string;
  reported: string;
  loginFirst: string;
  commentPosted: string;
  commentBlocked: string;
  reply: string;
  replyPh: string;
  commentPh: string;
  postComment: string;
  commentsTitle: string;
  noComments: string;
  /** 本地上传文案（A 组）：字典 community 组 upload*，缺 key 时取下方 fallback。 */
  uploadLocal: string;
  uploading: string;
  uploadFailed: string;
  uploadRetry: string;
  uploadTooLarge: string;
  uploadInvalidType: string;
  uploadRemove: string;
  uploadLimit: string;
}

/** 字典缺 key 时的 fallback（中文页中文、英文及其他语言页英文）。 */
const FALLBACKS: Record<keyof CommunityLabels, { zh: string; en: string }> = {
  viewImages: { zh: "查看帖子图片", en: "View post images" },
  categories: { zh: "分类", en: "Categories" },
  breadcrumb: { zh: "面包屑", en: "Breadcrumb" },
  fallback: {
    zh: "趣社区仅提供中文与英文，已为你切换到英文版。",
    en: "Fun Community is available in Chinese and English only. You have been switched to English.",
  },
  adBadge: { zh: "广告", en: "Ad" },
  adClose: { zh: "关闭广告", en: "Close ad" },
  adImageAlt: { zh: "广告图片", en: "Advertisement" },
  errorDbUnavailable: { zh: "数据库未接通，请稍后重试。", en: "Service unavailable. Please try again later." },
  errorValidation: { zh: "提交内容不符合要求，请检查后重试。", en: "Please check your input and try again." },
  errorUnauthenticated: { zh: "请先登录。", en: "Please log in first." },
  errorBanned: { zh: "账号已被封禁，请联系管理员。", en: "Your account is banned. Please contact an administrator." },
  errorIpBanned: { zh: "当前网络已被限制写操作。", en: "Posting from this network is restricted." },
  errorRateLimited: { zh: "操作太频繁，请稍后再试。", en: "Too frequent. Please try again later." },
  errorNotFound: { zh: "内容不存在或已被删除。", en: "This content no longer exists." },
  errorGeneric: { zh: "操作失败，请重试。", en: "Action failed. Please try again." },
  submitFailed: { zh: "提交失败", en: "Failed to submit." },
  submitFailedRetry: { zh: "提交失败，请重试", en: "Failed to submit. Please try again." },
  publishFailed: { zh: "发布失败", en: "Failed to publish." },
  publishFailedRetry: { zh: "发布失败，请重试", en: "Failed to publish. Please try again." },
  actionNotAllowed: { zh: "操作被拒绝", en: "Action not allowed." },
  checkinFailed: { zh: "签到失败", en: "Check-in failed." },
  checkinFailedRetry: { zh: "签到失败，请重试", en: "Check-in failed. Please try again." },
  tagsPlaceholder: { zh: "Web3, 空投", en: "Web3, airdrop" },
  imageTip: {
    zh: "粘贴图片链接后下方即时预览；加载失败的会标红，发布前请移除。张数上限按你的等级，超限时服务端会提示。",
    en: "Paste image links — a preview appears below. Broken links are marked red; remove them before publishing. The image limit depends on your level; the server will tell you if you exceed it.",
  },
  imageLoadFailed: { zh: "无法加载", en: "Failed to load" },
  uploadLocal: { zh: "本地上传", en: "Upload from device" },
  uploading: { zh: "正在上传…", en: "Uploading…" },
  uploadFailed: { zh: "上传失败", en: "Upload failed" },
  uploadRetry: { zh: "重试", en: "Retry" },
  uploadTooLarge: { zh: "文件超过大小上限", en: "File exceeds the size limit" },
  uploadInvalidType: { zh: "仅支持 JPEG/PNG/WebP/GIF 图片", en: "Only JPEG/PNG/WebP/GIF images are supported" },
  uploadRemove: { zh: "移除图片", en: "Remove image" },
  uploadLimit: { zh: "最多 {max} 张", en: "Up to {max} images" },
  pageTitle: { zh: "趣社区", en: "Fun Community" },
  pageSubtitle: { zh: "注册用户发帖交流：Web3 讨论、项目分享、工具推荐、求助交流、日常生活、自由集市与羊毛优惠。", en: "Posts and discussions for registered users: Web3 talk, project sharing, tool recommendations, help, daily life, free bazaar and deals." },
  official: { zh: "官方置顶", en: "Official" },
  newPost: { zh: "发帖", en: "New post" },
  mine: { zh: "我的内容", en: "My content" },
  latest: { zh: "最新", en: "Latest" },
  hot: { zh: "最热", en: "Hottest" },
  searchPh: { zh: "搜索帖子…", en: "Search posts…" },
  search: { zh: "搜索", en: "Search" },
  noPosts: { zh: "暂无帖子。", en: "No posts yet." },
  views: { zh: "浏览", en: "Views" },
  likes: { zh: "点赞", en: "Likes" },
  comments: { zh: "评论", en: "Comments" },
  favorites: { zh: "收藏", en: "Favorites" },
  shares: { zh: "分享", en: "Shares" },
  bazaarNote: { zh: "自由集市只做信息发布，不做担保交易、不接支付。", en: "The Bazaar is for information posts only — no escrow trading or payments." },
  all: { zh: "全部", en: "All" },
  sortGroup: { zh: "排序", en: "Sort" },
  langFilter: { zh: "语言", en: "Language" },
  langAll: { zh: "全部语言", en: "All languages" },
  langCurrent: { zh: "当前语言", en: "Current language" },
  translate: { zh: "翻译", en: "Translate" },
  showOriginal: { zh: "显示原文", en: "Show original" },
  translatedFrom: { zh: "译自 {lang}", en: "Translated from {lang}" },
  emptyPostsGuide: { zh: "这里还没有帖子，来发表第一条吧。", en: "No posts here yet — be the first to post." },
  emptyPostsCta: { zh: "发布第一条帖子", en: "Write the first post" },
  emptyLikesHint: { zh: "还没有点赞，来做第一个点赞的人。", en: "No likes yet — be the first to like this post." },
  emptyCommentsGuide: { zh: "还没有评论，来发表第一条评论吧。", en: "No comments yet — start the discussion." },
  backToCommunity: { zh: "返回趣社区", en: "Back to Fun Community" },
  featured: { zh: "首页推荐", en: "Featured" },
  myContent: { zh: "我的内容", en: "My content" },
  myPosts: { zh: "我的帖子", en: "My posts" },
  myFavorites: { zh: "我的收藏", en: "My favorites" },
  myComments: { zh: "我的评论", en: "My comments" },
  points: { zh: "积分", en: "Points" },
  totalEarned: { zh: "累计", en: "total earned" },
  nextLevel: { zh: "下一级", en: "Next level" },
  maxLevel: { zh: "已满级", en: "Max level" },
  pendingReview: { zh: "待审核", en: "Pending review" },
  published: { zh: "已发布", en: "Published" },
  nothingHere: { zh: "暂无内容。", en: "Nothing here yet." },
  dbUnavailable: { zh: "数据库未接通。", en: "Database unavailable." },
  loginToView: { zh: "请先登录后查看我的内容。", en: "Please log in to view your content." },
  loginToPost: { zh: "请先登录后再发帖。", en: "Please log in to post." },
  goLogin: { zh: "去登录", en: "Log in" },
  newPostTitle: { zh: "发帖", en: "New post" },
  formTitle: { zh: "标题", en: "Title" },
  formTitlePh: { zh: "标题（2–120 字）", en: "Title (2–120 chars)" },
  formCategory: { zh: "分类", en: "Category" },
  formBody: { zh: "正文", en: "Body" },
  postBodyPh: { zh: "写正文…", en: "Write your post…" },
  formTags: { zh: "标签（逗号分隔，最多 5 个）", en: "Tags (comma separated, up to 5)" },
  formImages: { zh: "图片链接（可选，每行一个）", en: "Image URLs (optional, one per line)" },
  formPublish: { zh: "发布", en: "Publish" },
  formSubmittedPending: { zh: "已提交，待审核通过后展示。", en: "Submitted, pending review." },
  homeNotPostable: { zh: "首页推荐为聚合分类，不接受直接投稿，优质帖由管理员推荐。", en: "Home is an aggregated feed and does not accept direct posts." },
  checkinTitle: { zh: "每日签到", en: "Daily Check-in" },
  checkinBtn: { zh: "签到", en: "Check in" },
  checkinChecked: { zh: "今日已签到", en: "Checked in today" },
  checkinStreak: { zh: "连续签到", en: "Streak" },
  checkinDays: { zh: "天", en: "days" },
  checkinNext: { zh: "明日奖励", en: "Tomorrow's reward" },
  checkinPoints: { zh: "积分", en: "pts" },
  checkinLogin: { zh: "登录后参与签到", en: "Log in to check in" },
  checkinDone: { zh: "签到成功", en: "Checked in" },
  actLike: { zh: "点赞", en: "Like" },
  actFavorite: { zh: "收藏", en: "Favorite" },
  actFollow: { zh: "关注", en: "Follow" },
  actFollowing: { zh: "已关注", en: "Following" },
  actShare: { zh: "分享", en: "Share" },
  actCopied: { zh: "已复制链接", en: "Copied" },
  actReport: { zh: "举报", en: "Report" },
  reportReason: { zh: "请填写举报原因：", en: "Reason for reporting:" },
  reported: { zh: "已举报，等待审核。", en: "Reported. Pending review." },
  loginFirst: { zh: "请先登录", en: "Please log in first." },
  commentPosted: { zh: "评论已发布。", en: "Comment posted." },
  commentBlocked: { zh: "含屏蔽词，已进入待审，不公开显示。", en: "Contains blocked words, pending review." },
  reply: { zh: "回复", en: "Reply" },
  replyPh: { zh: "写回复…", en: "Write a reply…" },
  commentPh: { zh: "写评论…", en: "Write a comment…" },
  postComment: { zh: "发表评论", en: "Post comment" },
  commentsTitle: { zh: "评论", en: "Comments" },
  noComments: { zh: "暂无评论。", en: "No comments yet." },
};

/** 英文默认文案（客户端组件未收到服务端 labels 时的兜底，永不 fallback 中文）。 */
export const DEFAULT_COMMUNITY_LABELS_EN: CommunityLabels = Object.fromEntries(
  Object.entries(FALLBACKS).map(([k, v]) => [k, v.en]),
) as unknown as CommunityLabels;

/** 服务端父级取词：字典 community 组优先，缺 key 时按页面语言取 fallback。 */
export function buildCommunityLabels(dict: Dictionary | undefined, locale: string): CommunityLabels {
  const group = dict?.community ?? {};
  const wantZh = locale.startsWith("zh");
  const out = {} as CommunityLabels;
  for (const key of Object.keys(FALLBACKS) as Array<keyof CommunityLabels>) {
    const v = group[key];
    out[key] = typeof v === "string" && v ? v : wantZh ? FALLBACKS[key].zh : FALLBACKS[key].en;
  }
  return out;
}

/** 社区 API 错误码 → 双语文案（只认 code，不读 message）。 */
export function communityErrorText(
  code: string | undefined,
  labels: Pick<
    CommunityLabels,
    | "errorDbUnavailable"
    | "errorValidation"
    | "errorUnauthenticated"
    | "errorBanned"
    | "errorIpBanned"
    | "errorRateLimited"
    | "errorNotFound"
    | "errorGeneric"
  >,
): string {
  switch (code) {
    case "DB_UNAVAILABLE":
      return labels.errorDbUnavailable;
    case "VALIDATION":
      return labels.errorValidation;
    case "UNAUTHENTICATED":
      return labels.errorUnauthenticated;
    case "BANNED":
      return labels.errorBanned;
    case "IP_BANNED":
      return labels.errorIpBanned;
    case "RATE_LIMITED":
      return labels.errorRateLimited;
    case "NOT_FOUND":
      return labels.errorNotFound;
    default:
      return labels.errorGeneric;
  }
}

/** API 错误体 → 展示文案：无 code 或未知 code 时用通用失败文案，绝不原样显示中文 message。 */
export function communityErrorMessage(
  error: { code?: string; message?: string } | undefined,
  labels: Parameters<typeof communityErrorText>[1],
): string {
  if (!error) return labels.errorGeneric;
  return communityErrorText(error.code, labels);
}
